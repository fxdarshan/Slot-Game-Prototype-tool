import { z } from "zod";
import { rowsOf, type Issue } from "@sgpt/schema";
import {
  createRng,
  forceTriggerGrid,
  money,
  type CashCell,
  type FeatureRuntime,
  type HoldAndWinRun,
  type PipelineContext,
  type Rng,
} from "@sgpt/engine";
import type { FeatureModule } from "./contract";

/**
 * Hold & Win, core (implementation_plan.md P3-WP4).
 * Cash symbols land with values (multiples of the total bet) or jackpot labels. N or more start
 * the feature: they lock, and the player gets a number of respins. Any new cash symbol locks and
 * resets the respins. When respins run out (or the grid is full) every value is collected.
 * Respins use a simple model: each empty cell lands a cash symbol with a fixed chance.
 */
export const JACKPOT_NAMES = ["MINI", "MINOR", "MAJOR", "GRAND"] as const;

export const HoldAndWinConfig = z.object({
  title: z.string().min(1).max(24).default("HOLD & WIN"),
  cashSymbol: z.string().min(1),
  /** How many cash symbols start the feature. */
  trigger: z.number().int().min(2).max(64).default(6),
  /** Value (× total bet) or jackpot name → odds, for each cash symbol that lands. */
  values: z
    .record(z.string(), z.number().min(0))
    .default({ "1": 40, "2": 25, "3": 15, "5": 10, "10": 6, "25": 3, MINI: 1.5, MINOR: 0.5 }),
  /** Jackpot prizes (× total bet). Fixed in this phase. */
  jackpots: z
    .object({
      MINI: z.number().min(0).default(20),
      MINOR: z.number().min(0).default(50),
      MAJOR: z.number().min(0).default(200),
      GRAND: z.number().min(0).default(1000),
    })
    .default({ MINI: 20, MINOR: 50, MAJOR: 200, GRAND: 1000 }),
  respins: z.number().int().min(1).max(10).default(3),
  /** Chance that an empty cell lands a cash symbol on each respin. */
  landChance: z.number().min(0.001).max(0.9).default(0.06),
  /** Feature grid: the base grid, or its own size. */
  grid: z
    .union([
      z.literal("base"),
      z.object({ reels: z.number().int().min(3).max(8), rows: z.number().int().min(2).max(8) }),
    ])
    .default("base"),
  /** Prize for filling every cell: a jackpot, a multiple of the bet, or nothing. */
  fullGrid: z
    .object({
      jackpot: z.enum(["none", ...JACKPOT_NAMES]).default("GRAND"),
      bonusX: z.number().min(0).default(0),
    })
    .default({ jackpot: "GRAND", bonusX: 0 }),
});
export type HoldAndWinConfig = z.infer<typeof HoldAndWinConfig>;

const key = (r: number, row: number) => `${r}:${row}`;

function pickValue(rng: Rng, cfg: HoldAndWinConfig): { value: number; jackpot?: string } {
  const entries = Object.entries(cfg.values).filter(([, w]) => w > 0);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let r = rng.next() * total;
  let pick = entries[entries.length - 1]![0];
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) {
      pick = k;
      break;
    }
  }
  if ((JACKPOT_NAMES as readonly string[]).includes(pick))
    return { value: cfg.jackpots[pick as keyof HoldAndWinConfig["jackpots"]], jackpot: pick };
  return { value: Number(pick) };
}

export const holdAndWin: FeatureModule<HoldAndWinConfig> = {
  type: "holdAndWin",
  label: "Hold & Win",
  description:
    "Cash symbols lock in place and award respins; every new one resets them. Collect all values at the end.",
  category: "bonus",
  phase: 3,
  schema: HoldAndWinConfig,

  defaults(game) {
    const cash = game.symbols.find((s) => s.kind === "cash");
    const cells = rowsOf(game).reduce((a, b) => a + b, 0);
    return HoldAndWinConfig.parse({
      cashSymbol: cash?.id ?? "CASH",
      trigger: Math.max(3, Math.min(6, Math.round(cells * 0.4))),
    });
  },

  validate(cfg, game) {
    const out: Issue[] = [];
    const sym = game.symbols.find((s) => s.id === cfg.cashSymbol);
    if (!sym)
      out.push({
        path: ["cashSymbol"],
        severity: "error",
        message: `Cash symbol ${cfg.cashSymbol} doesn't exist.`,
      });
    else if (sym.kind !== "cash")
      out.push({
        path: ["cashSymbol"],
        severity: "warning",
        message: `${sym.id} isn't a cash symbol; set its kind to Cash in Symbols so it shows values.`,
      });
    const cells = rowsOf(game).reduce((a, b) => a + b, 0);
    if (cfg.trigger > cells)
      out.push({
        path: ["trigger"],
        severity: "error",
        message: `${cfg.trigger} cash symbols can't fit on ${cells} cells.`,
      });
    const vals = Object.entries(cfg.values).filter(([, w]) => w > 0);
    if (!vals.length)
      out.push({
        path: ["values"],
        severity: "error",
        message: "Give at least one cash value some odds.",
      });
    for (const [k] of vals)
      if (!(JACKPOT_NAMES as readonly string[]).includes(k) && !(Number(k) > 0))
        out.push({
          path: ["values", k],
          severity: "error",
          message: `${k} isn't a value or a jackpot name.`,
        });
    if (game.spin.mode === "tumble")
      out.push({
        path: ["cashSymbol"],
        severity: "warning",
        message:
          "Cash symbols don't pay, so tumbles never remove them; they're counted on the final grid.",
      });
    const onReels = game.reels.weights.filter((w) => (w[cfg.cashSymbol] ?? 0) > 0).length;
    if (sym && onReels === 0)
      out.push({
        path: ["cashSymbol"],
        severity: "warning",
        message: `${cfg.cashSymbol} has no weight on any reel, so it never lands. Add it in Maths.`,
      });
    return out;
  },

  create(id, cfg, game) {
    const cashIdx = game.symbolIndex.get(cfg.cashSymbol) ?? -1;
    const valuesOf = (events: { t: string }[]) => {
      const map = new Map<string, CashCell>();
      for (const e of events as {
        t: string;
        kind?: string;
        feature?: string;
        cells?: CashCell[];
      }[]) {
        if (e.t !== "cellValues" || e.kind !== "cash" || e.feature !== id) continue;
        for (const c of e.cells ?? []) map.set(key(c.reel, c.row), c);
      }
      return map;
    };
    // Cash symbols show their value as they land, in every base spin.
    const assign = (ctx: PipelineContext, cells: [number, number][]) => {
      const shown: (CashCell & { label?: string })[] = [];
      for (const [r, row] of cells) {
        if (ctx.grid[r]![row] !== cashIdx || ctx.cellValues.has(key(r, row))) continue;
        const v = pickValue(ctx.rng, cfg);
        ctx.cellValues.set(key(r, row), v.value);
        shown.push({ reel: r, row, value: v.value, jackpot: v.jackpot, label: v.jackpot });
      }
      if (shown.length)
        ctx.events.push({ t: "cellValues", kind: "cash", cells: shown, feature: id });
    };
    const runtime: FeatureRuntime = {
      id,
      type: "holdAndWin",
      title: cfg.title,
      anticipation: { symbolId: cfg.cashSymbol, needed: cfg.trigger },
      baseHooks: {
        modifyGrid: [
          (ctx) => {
            if (cashIdx < 0) return;
            assign(
              ctx,
              ctx.grid.flatMap((col, r) => col.map((_, row) => [r, row] as [number, number])),
            );
            ctx.refillHooks.push((c2, _rm, added) => assign(c2, added as [number, number][]));
          },
        ],
      },
      checkTrigger(base) {
        const cells: [number, number][] = [];
        base.grid.forEach((col, r) =>
          col.forEach((s, row) => s === cfg.cashSymbol && cells.push([r, row])),
        );
        return cells.length >= cfg.trigger ? { cells, awarded: cfg.respins } : null;
      },
      run(trigger, ctx) {
        const rng = createRng((ctx.seed ^ 0x4a11) >>> 0);
        const dims = cfg.grid === "base" ? null : cfg.grid;
        const reels = dims?.reels ?? game.reels;
        const rowCounts = dims ? Array.from({ length: reels }, () => dims.rows) : game.rowsOf;
        const rows = Math.max(...rowCounts);
        const cells = rowCounts.reduce((a, b) => a + b, 0);
        const inside = (r: number, row: number) => r < reels && row < rowCounts[r]!;
        const locked = new Map<string, CashCell>();
        // Start from the trigger symbols, with the values they showed in the base game.
        const shown = new Map<string, CashCell>();
        for (const [r, row] of trigger.cells) {
          const fromBase = (trigger as { values?: Map<string, CashCell> }).values?.get(key(r, row));
          const v = fromBase ?? { reel: r, row, ...pickValue(rng, cfg) };
          shown.set(key(r, row), { ...v, reel: r, row });
        }
        const empty = () => {
          const out: [number, number][] = [];
          for (let r = 0; r < reels; r++)
            for (let row = 0; row < rowCounts[r]!; row++)
              if (!locked.has(key(r, row))) out.push([r, row]);
          return out;
        };
        for (const c of shown.values()) {
          if (inside(c.reel, c.row)) locked.set(key(c.reel, c.row), c);
          else {
            // A different-sized feature grid: move it to a random free cell.
            const free = empty();
            const [r, row] = free[rng.int(free.length)]!;
            locked.set(key(r, row), { ...c, reel: r, row });
          }
        }
        const start = [...locked.values()];
        let left = cfg.respins;
        // Cheat: jump to a state (e.g. nearly full with 1 respin left).
        const jump = ctx.cheat as { missing?: number; left?: number } | undefined;
        if (jump?.missing !== undefined) {
          const target = Math.max(locked.size, cells - Math.max(1, jump.missing));
          while (locked.size < target) {
            const free = empty();
            const [r, row] = free[rng.int(free.length)]!;
            locked.set(key(r, row), { reel: r, row, ...pickValue(rng, cfg) });
            start.push(locked.get(key(r, row))!);
          }
          left = jump.left ?? 1;
        }
        const steps: HoldAndWinRun["steps"] = [];
        while (left > 0 && locked.size < cells) {
          const landed: CashCell[] = [];
          for (const [r, row] of empty()) {
            if (rng.next() < cfg.landChance) {
              const c = { reel: r, row, ...pickValue(rng, cfg) };
              locked.set(key(r, row), c);
              landed.push(c);
            }
          }
          left = landed.length ? cfg.respins : left - 1;
          steps.push({ landed, left });
        }
        const full = locked.size >= cells;
        const fullJackpot =
          full && cfg.fullGrid.jackpot !== "none" ? cfg.fullGrid.jackpot : undefined;
        const fullPrize = full
          ? cfg.fullGrid.bonusX +
            (fullJackpot ? cfg.jackpots[fullJackpot as keyof typeof cfg.jackpots] : 0)
          : 0;
        const x = [...locked.values()].reduce((a, c) => a + c.value, 0) + fullPrize;
        let totalWin = money(x * ctx.totalBet);
        let capped = false;
        if (totalWin >= ctx.capLeft) {
          totalWin = money(ctx.capLeft);
          capped = true;
        }
        const data: HoldAndWinRun = {
          reels,
          rows,
          respins: cfg.respins,
          start,
          steps,
          full,
          fullPrize,
          fullJackpot,
        };
        return {
          kind: "holdAndWin",
          title: cfg.title,
          awarded: cfg.respins,
          multiplier: 1,
          spins: [],
          data,
          totalWin,
          capped,
        };
      },
    };
    // Trigger cells need the values shown in the base spin: wrap checkTrigger to attach them.
    const check = runtime.checkTrigger;
    runtime.checkTrigger = (base) => {
      const t = check(base);
      if (!t) return null;
      return Object.assign(t, { values: valuesOf(base.events) });
    };
    return runtime;
  },

  assets(cfg) {
    return [
      {
        id: `sym.${cfg.cashSymbol}`,
        group: "Symbols",
        states: ["land", "lock", "collect"],
        note: "Cash symbol with a value on it (base game and respins)",
        usedBy: ["holdAndWin"],
      },
      ...Object.keys(cfg.values)
        .filter((k) => (JACKPOT_NAMES as readonly string[]).includes(k))
        .concat(cfg.fullGrid.jackpot !== "none" ? [cfg.fullGrid.jackpot] : [])
        .filter((v, i, a) => a.indexOf(v) === i)
        .map((j) => ({
          id: `hw.jackpot.${j}`,
          group: "Features" as const,
          states: ["label", "win"],
          note: `${j} jackpot (${cfg.jackpots[j as keyof typeof cfg.jackpots]}× bet)`,
          usedBy: ["holdAndWin"],
        })),
      {
        id: "hw.intro",
        group: "Transitions",
        states: ["in", "loop", "out"],
        note: `${cfg.title} intro`,
        usedBy: ["holdAndWin"],
      },
      {
        id: "hw.respins",
        group: "Features",
        states: ["count", "reset"],
        note: "Respins counter",
        usedBy: ["holdAndWin"],
      },
      {
        id: "hw.cell",
        group: "Features",
        states: ["empty", "spin", "lock"],
        note: "Respin cell frame",
        usedBy: ["holdAndWin"],
      },
      {
        id: "hw.collect",
        group: "Features",
        states: ["fly", "hit"],
        note: "Values flying to the total",
        usedBy: ["holdAndWin"],
      },
      {
        id: "hw.full",
        group: "Celebrations",
        states: ["play"],
        note: "Full grid celebration",
        usedBy: ["holdAndWin"],
      },
      {
        id: "hw.outro",
        group: "Transitions",
        states: ["in", "countup", "out"],
        note: "Total win screen",
        usedBy: ["holdAndWin"],
      },
      { id: "bg.holdAndWin", group: "Backgrounds", states: ["static"], usedBy: ["holdAndWin"] },
    ];
  },

  cheats: [
    {
      id: "force",
      label: "Force Hold & Win",
      description: "Lands exactly enough cash symbols to start Hold & Win.",
      makeGrid: (cfg, game, seed) => forceTriggerGrid(game, cfg.cashSymbol, cfg.trigger, seed),
    },
    {
      id: "nearlyFull",
      label: "Hold & Win: nearly full, 1 respin",
      description: "Starts Hold & Win with all cells but two filled and one respin left.",
      makeGrid: (cfg, game, seed) => forceTriggerGrid(game, cfg.cashSymbol, cfg.trigger, seed),
      runCheat: () => ({ missing: 2, left: 1 }),
    },
  ],
};
