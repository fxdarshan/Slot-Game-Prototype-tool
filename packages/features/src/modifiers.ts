import { z } from "zod";
import type { CompiledGame, GameConfig, Issue } from "@sgpt/schema";
import {
  combineMultipliers,
  createRng,
  evaluatePays,
  money,
  plantSymbol,
  randomGrid,
  type Cell,
  type FeatureRuntime,
  type HookMap,
  type PipelineContext,
  type Rng,
  type Win,
} from "@sgpt/engine";
import type { AssetRequirement, FeatureModule } from "./contract";

/**
 * Modifier modules (implementation_plan.md P3-WP2/WP3): wilds and multipliers that change a spin
 * but never trigger a feature of their own. They hook into every spin (base and feature) and
 * decide from `scope` whether to act. Every change they make is announced as an event, so the
 * presenter can show it after the reels land.
 */

export const Scope = z.enum(["all", "base", "feature"]).default("all");
export type Scope = z.infer<typeof Scope>;
export const SCOPE_LABELS: Record<Scope, string> = {
  all: "Base game and free spins",
  base: "Base game only",
  feature: "Free spins only",
};

const Odds = z.record(z.string().regex(/^\d+(\.\d+)?$/), z.number().min(0));

const key = (r: number, row: number) => `${r}:${row}`;
const active = (scope: Scope, ctx: PipelineContext) =>
  scope === "all" || (scope === "base" ? ctx.mode === "base" : ctx.mode === "feature");
const symIndex = (game: CompiledGame, id: string) => game.symbolIndex.get(id) ?? -1;

function pickOdds(rng: Rng, odds: Record<string, number>): number {
  const entries = Object.entries(odds).filter(([, w]) => w > 0);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  if (total <= 0) return 0;
  let r = rng.next() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return Number(k);
  }
  return Number(entries[entries.length - 1]![0]);
}

function modifierRuntime(
  id: string,
  title: string,
  type: string,
  spinHooks: HookMap,
): FeatureRuntime {
  return {
    id,
    type,
    title,
    modifier: true,
    spinHooks,
    checkTrigger: () => null,
    run: () => {
      throw new Error(`${title} is a modifier and has no feature run.`);
    },
  };
}

function symbolIssue(game: GameConfig, id: string, want: string[], label: string): Issue[] {
  const s = game.symbols.find((x) => x.id === id);
  if (!s)
    return [{ path: ["symbol"], severity: "error", message: `${label} ${id} doesn't exist.` }];
  if (!want.includes(s.kind))
    return [
      {
        path: ["symbol"],
        severity: "error",
        message: `${id} is a ${s.kind} symbol; this needs a ${want.join(" or ")} symbol.`,
      },
    ];
  return [];
}

const reelsIssue = (reels: number[] | undefined, game: GameConfig): Issue[] =>
  (reels ?? [])
    .filter((r) => r < 0 || r >= game.grid.reels)
    .map((r) => ({
      path: ["reels"],
      severity: "error" as const,
      message: `Reel ${r + 1} isn't on the grid (it has ${game.grid.reels} reels).`,
    }));

const firstWild = (game: GameConfig) => game.symbols.find((s) => s.kind === "wild")?.id;

// ---------------------------------------------------------------------------------------------
// Expanding wilds
// ---------------------------------------------------------------------------------------------

export const ExpandingWildConfig = z.object({
  symbol: z.string().min(1),
  /** "win": expand only when the full reel makes or improves a win. "always": every time. */
  when: z.enum(["win", "always"]).default("win"),
  /** Reels (0-based) where the wild can expand. Omit = all reels. */
  reels: z.array(z.number().int().min(0)).optional(),
  scope: Scope,
});
export type ExpandingWildConfig = z.infer<typeof ExpandingWildConfig>;

const winsOnReel = (wins: Win[], reel: number) =>
  wins.some((w) => w.positions.some(([r]) => r === reel));

export const expandingWild: FeatureModule<ExpandingWildConfig> = {
  type: "expandingWild",
  label: "Expanding wilds",
  description: "A wild that lands grows to fill its whole reel — when that makes a win, or always.",
  category: "modifier",
  phase: 3,
  schema: ExpandingWildConfig,
  defaults: (game) => ({ symbol: firstWild(game) ?? "WILD", when: "win", scope: "all" }),
  validate(cfg, game) {
    const out = [
      ...symbolIssue(game, cfg.symbol, ["wild"], "Wild"),
      ...reelsIssue(cfg.reels, game),
    ];
    if (game.paySystem.type === "cluster")
      out.push({
        path: ["when"],
        severity: "warning",
        message:
          "Expanding wilds are made for lines and ways; in cluster games they just add wilds.",
      });
    return out;
  },
  create(id, cfg, game) {
    const w = symIndex(game, cfg.symbol);
    const allowed = (r: number) => !cfg.reels || cfg.reels.includes(r);
    return modifierRuntime(id, "Expanding wilds", "expandingWild", {
      modifyGrid: [
        (ctx) => {
          if (w < 0 || !active(cfg.scope, ctx)) return;
          ctx.grid.forEach((col, r) => {
            const row = col.indexOf(w);
            if (row < 0 || !allowed(r) || col.every((s) => s === w)) return;
            const expanded = ctx.grid.map((c, i) => (i === r ? c.map(() => w) : c));
            if (cfg.when === "win") {
              const before = evaluatePays(ctx.game, ctx.grid, ctx.totalBet);
              const after = evaluatePays(ctx.game, expanded, ctx.totalBet);
              const sum = (ws: Win[]) => ws.reduce((a, x) => a + x.amount, 0);
              if (!winsOnReel(after, r) || sum(after) <= sum(before)) return;
            }
            ctx.grid = expanded;
            ctx.events.push({ t: "expand", reel: r, row, symbol: cfg.symbol, feature: id });
          });
        },
      ],
    });
  },
  assets: (cfg) => [
    {
      id: `sym.${cfg.symbol}.expand`,
      group: "Symbols",
      states: ["expand", "expanded idle", "win"],
      note: "Full-reel wild (one reel tall)",
      usedBy: ["expandingWild"],
    },
  ],
  cheats: [
    {
      id: "land",
      label: "Land a wild",
      description: "Puts one wild on a reel where it can expand.",
      makeGrid: (cfg, game, seed) =>
        plantSymbol(game, randomGrid(game, seed), cfg.symbol, 1, createRng(seed ^ 0xe1), cfg.reels),
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Sticky wilds
// ---------------------------------------------------------------------------------------------

export const StickyWildConfig = z.object({
  symbol: z.string().min(1),
  /** How many more spins a landed wild stays in place. */
  spins: z.number().int().min(1).max(50).default(3),
  scope: Scope,
});
export type StickyWildConfig = z.infer<typeof StickyWildConfig>;

interface StickyCell {
  reel: number;
  row: number;
  left: number;
}

export const stickyWild: FeatureModule<StickyWildConfig> = {
  type: "stickyWild",
  label: "Sticky wilds",
  description: "Wilds that land stay in place for a number of spins. Tumbles never remove them.",
  category: "modifier",
  phase: 3,
  schema: StickyWildConfig,
  defaults: (game) => ({ symbol: firstWild(game) ?? "WILD", spins: 3, scope: "feature" }),
  validate: (cfg, game) => symbolIssue(game, cfg.symbol, ["wild"], "Wild"),
  create(id, cfg, game) {
    const w = symIndex(game, cfg.symbol);
    return modifierRuntime(id, "Sticky wilds", "stickyWild", {
      modifyGrid: [
        (ctx) => {
          if (w < 0 || !active(cfg.scope, ctx)) return;
          const prev = ((ctx.carry[id] as StickyCell[] | undefined) ?? []).filter(
            (c) => c.row < (ctx.grid[c.reel]?.length ?? 0),
          );
          const cells = new Map<string, StickyCell>();
          // Wilds carried from earlier spins go back in their place…
          const placed: { reel: number; row: number; symbol: string }[] = [];
          for (const c of prev) {
            if (ctx.grid[c.reel]![c.row] !== w) {
              ctx.grid[c.reel]![c.row] = w;
              placed.push({ reel: c.reel, row: c.row, symbol: cfg.symbol });
            }
            cells.set(key(c.reel, c.row), { ...c, left: c.left - 1 });
          }
          if (placed.length)
            ctx.events.push({ t: "addSymbols", reason: "sticky", cells: placed, feature: id });
          // …and wilds that land now stick for the full count.
          ctx.grid.forEach((col, r) =>
            col.forEach((s, row) => {
              if (s === w) {
                const k = key(r, row);
                const had = cells.get(k);
                if (!had || prev.every((p) => key(p.reel, p.row) !== k))
                  cells.set(k, { reel: r, row, left: cfg.spins });
              }
            }),
          );
          for (const c of cells.values()) ctx.locked.add(key(c.reel, c.row));
          if (cells.size) ctx.events.push({ t: "sticky", cells: [...cells.values()], feature: id });
          ctx.carry[id] = [...cells.values()];
          // Wilds that tumble in later in this spin stick too.
          ctx.refillHooks.push((c2, _removed, added) => {
            const now = (c2.carry[id] as StickyCell[]) ?? [];
            const fresh = added
              .filter(([r, row]) => c2.grid[r]![row] === w)
              .map(([r, row]) => ({ reel: r, row, left: cfg.spins }));
            if (!fresh.length) return;
            for (const f of fresh) c2.locked.add(key(f.reel, f.row));
            c2.carry[id] = [...now, ...fresh];
            c2.events.push({ t: "sticky", cells: c2.carry[id] as StickyCell[], feature: id });
          });
        },
      ],
      settle: [
        (ctx) => {
          if (!active(cfg.scope, ctx)) return;
          const left = ((ctx.carry[id] as StickyCell[] | undefined) ?? []).filter(
            (c) => c.left > 0,
          );
          if (left.length) ctx.carry[id] = left;
          else delete ctx.carry[id];
        },
      ],
    });
  },
  assets: (cfg) => [
    {
      id: `sym.${cfg.symbol}.sticky`,
      group: "Symbols",
      states: ["lock", "sticky idle", "release"],
      note: "Wild held in place, with a spins-left counter",
      usedBy: ["stickyWild"],
    },
    {
      id: "ui.stickyCounter",
      group: "Frame & UI",
      states: ["count", "tick"],
      usedBy: ["stickyWild"],
    },
  ],
  cheats: [
    {
      id: "land",
      label: "Land 2 wilds",
      description: "Puts two wilds on the grid; they stay for the next spins.",
      makeGrid: (cfg, game, seed) =>
        plantSymbol(game, randomGrid(game, seed), cfg.symbol, 2, createRng(seed ^ 0x5d)),
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Random wilds
// ---------------------------------------------------------------------------------------------

export const RandomWildsConfig = z.object({
  symbol: z.string().min(1),
  /** Chance per spin (0–1). */
  chance: z.number().min(0).max(1).default(0.1),
  /** How many wilds are added → odds. */
  counts: Odds.default({ "1": 5, "2": 3, "3": 2 }),
  /** Reels (0-based) that can get wilds. Omit = all. */
  reels: z.array(z.number().int().min(0)).optional(),
  /** May a random wild cover scatters and other special symbols? */
  coverSpecials: z.boolean().default(false),
  /** "noWin": only on spins that would otherwise not win. */
  when: z.enum(["all", "noWin"]).default("all"),
  scope: Scope,
});
export type RandomWildsConfig = z.infer<typeof RandomWildsConfig>;

export const randomWilds: FeatureModule<RandomWildsConfig> = {
  type: "randomWilds",
  label: "Random wilds",
  description: "Now and then, wilds are dropped onto the reels after they land.",
  category: "modifier",
  phase: 3,
  schema: RandomWildsConfig,
  defaults: (game) => ({
    symbol: firstWild(game) ?? "WILD",
    chance: 0.1,
    counts: { "1": 5, "2": 3, "3": 2 },
    coverSpecials: false,
    when: "all",
    scope: "all",
  }),
  validate(cfg, game) {
    const out = [
      ...symbolIssue(game, cfg.symbol, ["wild"], "Wild"),
      ...reelsIssue(cfg.reels, game),
    ];
    const counts = Object.entries(cfg.counts).filter(([, w]) => w > 0);
    if (!counts.length)
      out.push({
        path: ["counts"],
        severity: "error",
        message: "Give at least one count some odds.",
      });
    if (counts.some(([n]) => Number(n) < 1))
      out.push({ path: ["counts"], severity: "error", message: "Counts start at 1 wild." });
    return out;
  },
  create(id, cfg, game) {
    const w = symIndex(game, cfg.symbol);
    const regular = game.symbols.map((s) => s.kind === "regular");
    return modifierRuntime(id, "Random wilds", "randomWilds", {
      modifyGrid: [
        (ctx) => {
          if (w < 0 || !active(cfg.scope, ctx)) return;
          if (ctx.rng.next() >= cfg.chance) return;
          if (cfg.when === "noWin" && evaluatePays(ctx.game, ctx.grid, ctx.totalBet).length) return;
          const n = pickOdds(ctx.rng, cfg.counts);
          const free: Cell[] = [];
          ctx.grid.forEach((col, r) => {
            if (cfg.reels && !cfg.reels.includes(r)) return;
            col.forEach((s, row) => {
              if (s === w || ctx.locked.has(key(r, row))) return;
              if (!cfg.coverSpecials && !regular[s]) return;
              free.push([r, row]);
            });
          });
          const cells: { reel: number; row: number; symbol: string }[] = [];
          for (let i = 0; i < n && free.length; i++) {
            const [r, row] = free.splice(ctx.rng.int(free.length), 1)[0]!;
            ctx.grid[r]![row] = w;
            cells.push({ reel: r, row, symbol: cfg.symbol });
          }
          if (cells.length)
            ctx.events.push({ t: "addSymbols", reason: "randomWilds", cells, feature: id });
        },
      ],
    });
  },
  assets: (cfg) => [
    {
      id: "fx.randomWild",
      group: "Features",
      states: ["incoming", "land"],
      note: `Something that drops ${cfg.symbol} onto the reels`,
      usedBy: ["randomWilds"],
    },
  ],
  cheats: [],
};

// ---------------------------------------------------------------------------------------------
// Multiplier symbols
// ---------------------------------------------------------------------------------------------

export const MultiplierSymbolConfig = z.object({
  symbol: z.string().min(1),
  /** Multiplier value → odds. */
  values: Odds.default({ "2": 40, "3": 25, "5": 15, "10": 10, "25": 6, "50": 3, "100": 1 }),
  /**
   * "total": multiplies the whole spin win (after all tumbles) when the spin wins.
   * "wins": a wild that multiplies the wins it's part of.
   */
  applies: z.enum(["total", "wins"]).default("total"),
  scope: Scope,
});
export type MultiplierSymbolConfig = z.infer<typeof MultiplierSymbolConfig>;

export const multiplierSymbol: FeatureModule<MultiplierSymbolConfig> = {
  type: "multiplierSymbol",
  label: "Multiplier symbols",
  description:
    "Symbols that land with a multiplier: they multiply the whole spin win, or (as wilds) the wins they're in.",
  category: "modifier",
  phase: 3,
  schema: MultiplierSymbolConfig,
  defaults: (game) => {
    const m = game.symbols.find((s) => s.kind === "multiplier");
    return {
      symbol: m?.id ?? firstWild(game) ?? "WILD",
      values: { "2": 40, "3": 25, "5": 15, "10": 10, "25": 6, "50": 3, "100": 1 },
      applies: m ? "total" : "wins",
      scope: "all",
    };
  },
  validate(cfg, game) {
    const out =
      cfg.applies === "wins"
        ? symbolIssue(game, cfg.symbol, ["wild"], "Wild")
        : symbolIssue(game, cfg.symbol, ["multiplier", "wild", "scatter"], "Symbol");
    const vals = Object.entries(cfg.values).filter(([, w]) => w > 0);
    if (!vals.length)
      out.push({
        path: ["values"],
        severity: "error",
        message: "Give at least one value some odds.",
      });
    if (vals.some(([v]) => Number(v) < 1))
      out.push({ path: ["values"], severity: "error", message: "Multiplier values start at ×1." });
    const onReels = game.reels.weights.some((w) => (w[cfg.symbol] ?? 0) > 0);
    if (!onReels && !out.length)
      out.push({
        path: ["symbol"],
        severity: "warning",
        message: `${cfg.symbol} has no weight on any reel, so it never lands. Add it in Maths.`,
      });
    return out;
  },
  create(id, cfg, game) {
    const m = symIndex(game, cfg.symbol);
    const mode = game.config.bet.multiplierMode;
    const assign = (ctx: PipelineContext, cells: Cell[]) => {
      const shown: { reel: number; row: number; value: number }[] = [];
      for (const [r, row] of cells) {
        if (ctx.grid[r]![row] !== m || ctx.cellValues.has(key(r, row))) continue;
        const v = pickOdds(ctx.rng, cfg.values);
        ctx.cellValues.set(key(r, row), v);
        shown.push({ reel: r, row, value: v });
      }
      if (shown.length)
        ctx.events.push({ t: "cellValues", kind: "symbol", cells: shown, feature: id });
    };
    const all = (ctx: PipelineContext): Cell[] =>
      ctx.grid.flatMap((col, r) => col.map((_, row) => [r, row] as Cell));
    return modifierRuntime(id, "Multiplier symbols", "multiplierSymbol", {
      modifyGrid: [
        (ctx) => {
          if (m < 0 || !active(cfg.scope, ctx)) return;
          // Values run after other modifiers have changed the grid (hooks run in feature order).
          assign(ctx, all(ctx));
          ctx.refillHooks.push((c2, _rm, added) => assign(c2, added));
          if (cfg.applies === "wins") {
            ctx.evalHooks.push((c2, wins) =>
              wins.map((win) => {
                const vals = win.positions
                  .filter(([r, row]) => c2.grid[r]![row] === m)
                  .map(([r, row]) => c2.cellValues.get(key(r, row)) ?? 1);
                if (!vals.length) return win;
                const k = combineMultipliers(mode, vals);
                return {
                  ...win,
                  multiplier: combineMultipliers("multiply", [win.multiplier ?? 1, k]),
                  amount: money(win.amount * k),
                };
              }),
            );
          }
        },
      ],
      triggers: [
        (ctx) => {
          if (m < 0 || cfg.applies !== "total" || !active(cfg.scope, ctx)) return;
          if (!ctx.wins.some((w) => w.amount > 0)) return;
          const from = all(ctx).filter(([r, row]) => ctx.grid[r]![row] === m);
          if (!from.length) return;
          const value = combineMultipliers(
            mode,
            from.map(([r, row]) => ctx.cellValues.get(key(r, row)) ?? 1),
          );
          if (value <= 1) return;
          ctx.totalMultiplier *= value;
          ctx.events.push({ t: "totalMultiplier", value, from, feature: id });
        },
      ],
    });
  },
  assets: (cfg) => [
    {
      id: `sym.${cfg.symbol}.multiplier`,
      group: "Symbols",
      states: ["land", "value reveal", "collect"],
      note: `Values: ${Object.keys(cfg.values)
        .map((v) => `×${v}`)
        .join(", ")}`,
      usedBy: ["multiplierSymbol"],
    },
    {
      id: "fx.multiplierFly",
      group: "Features",
      states: ["fly", "hit"],
      note: "Multiplier flying to the win",
      usedBy: ["multiplierSymbol"],
    },
  ],
  cheats: [
    {
      id: "land",
      label: "Land 2 multipliers",
      description: "Puts two multiplier symbols on the grid.",
      makeGrid: (cfg, game, seed) =>
        plantSymbol(game, randomGrid(game, seed), cfg.symbol, 2, createRng(seed ^ 0x3c)),
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Multiplier spots (cells that hold multipliers and grow)
// ---------------------------------------------------------------------------------------------

export const MultiplierSpotsConfig = z.object({
  /** Value a spot gets the second time a win pops there (the first time only marks it). */
  start: z.number().min(2).max(100).default(2),
  /** How a spot grows each further time: doubles, or adds `start` again. */
  grow: z.enum(["double", "add"]).default("double"),
  max: z.number().min(2).max(10000).default(128),
  /** "spin": spots clear every spin. "feature": in free spins they stay until the feature ends. */
  keep: z.enum(["spin", "feature"]).default("feature"),
  scope: Scope,
});
export type MultiplierSpotsConfig = z.infer<typeof MultiplierSpotsConfig>;

export const multiplierPositions: FeatureModule<MultiplierSpotsConfig> = {
  type: "multiplierPositions",
  label: "Multiplier spots",
  description:
    "Where winning symbols pop, the cell is marked; more wins there turn it into a multiplier that grows.",
  category: "modifier",
  phase: 3,
  schema: MultiplierSpotsConfig,
  defaults: () => ({ start: 2, grow: "double", max: 128, keep: "feature", scope: "all" }),
  validate(cfg, game) {
    const out: Issue[] = [];
    if (game.spin.mode !== "tumble")
      out.push({
        path: ["scope"],
        severity: "error",
        message:
          "Multiplier spots grow where symbols pop, so they need tumbling spins (Spin panel).",
      });
    if (cfg.max < cfg.start)
      out.push({
        path: ["max"],
        severity: "error",
        message: "The largest value is below the start value.",
      });
    return out;
  },
  create(id, cfg, game) {
    void game;
    const grow = (v: number) =>
      v <= 1 ? cfg.start : Math.min(cfg.max, cfg.grow === "double" ? v * 2 : v + cfg.start);
    return modifierRuntime(id, "Multiplier spots", "multiplierPositions", {
      modifyGrid: [
        (ctx) => {
          if (!active(cfg.scope, ctx)) return;
          const keep = cfg.keep === "feature" && ctx.mode === "feature";
          const spots = new Map<string, number>(
            keep ? Object.entries((ctx.carry[id] as Record<string, number> | undefined) ?? {}) : [],
          );
          const show = () =>
            ctx.events.push({
              t: "cellValues",
              kind: "spot",
              cells: [...spots].map(([k, value]) => {
                const [reel, row] = k.split(":").map(Number);
                return { reel: reel!, row: row!, value };
              }),
              feature: id,
            });
          if (spots.size) show();
          ctx.evalHooks.push((_c, wins) =>
            wins.map((win) => {
              const vals = win.positions
                .map(([r, row]) => spots.get(key(r, row)) ?? 0)
                .filter((v) => v > 1);
              if (!vals.length) return win;
              const k = vals.reduce((a, b) => a + b, 0);
              return {
                ...win,
                multiplier: combineMultipliers("multiply", [win.multiplier ?? 1, k]),
                amount: money(win.amount * k),
              };
            }),
          );
          ctx.refillHooks.push((_c, removed) => {
            for (const [r, row] of removed)
              spots.set(key(r, row), grow(spots.get(key(r, row)) ?? 0));
            show();
          });
          ctx.carry[id] = spots;
        },
      ],
      settle: [
        (ctx) => {
          const spots = ctx.carry[id] as Map<string, number> | undefined;
          if (spots && cfg.keep === "feature" && ctx.mode === "feature")
            ctx.carry[id] = Object.fromEntries(spots);
          else delete ctx.carry[id];
        },
      ],
    });
  },
  assets: () => [
    {
      id: "fx.spot",
      group: "Features",
      states: ["mark", "activate", "grow", "idle"],
      note: "Cell marker and multiplier tile under the symbols",
      usedBy: ["multiplierPositions"],
    },
  ],
  cheats: [],
};

export const MODIFIER_MODULES = [
  expandingWild,
  stickyWild,
  randomWilds,
  multiplierSymbol,
  multiplierPositions,
] as const;

export type { AssetRequirement };
