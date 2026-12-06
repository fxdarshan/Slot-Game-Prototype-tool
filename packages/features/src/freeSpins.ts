import { z } from "zod";
import { compileGame, ReelWeights, PaytableEntry, rowsOf, type Issue } from "@sgpt/schema";
import {
  findSymbol,
  money,
  runSpin,
  spinSeed,
  forceTriggerGrid,
  type FeatureSpin,
} from "@sgpt/engine";
import type { FeatureModule } from "./contract";

/**
 * Free spins — the reference feature module (implementation_plan.md P2-WP6).
 * N or more trigger symbols award spins; spins can retrigger; wins can carry a multiplier;
 * free spins can use their own reel weights and paytable overrides.
 */
export const FreeSpinsConfig = z.object({
  title: z.string().min(1).max(24).default("FREE SPINS"),
  triggerSymbol: z.string().min(1),
  /** Trigger count → spins awarded, e.g. { "3": 10, "4": 15, "5": 20 }. */
  awards: z.record(z.string().regex(/^\d+$/), z.number().int().min(1).max(500)),
  retrigger: z.boolean().default(true),
  maxSpins: z.number().int().min(1).max(1000).default(100),
  /** Multiplier on every free-spin win. */
  multiplier: z.number().min(1).max(1000).default(1),
  /** Optional reel weights used during free spins. */
  weights: ReelWeights.optional(),
  /** Optional paytable rows that replace the base rows during free spins. */
  paytable: z.array(PaytableEntry).optional(),
});
export type FreeSpinsConfig = z.infer<typeof FreeSpinsConfig>;

const minAward = (cfg: FreeSpinsConfig) =>
  Math.min(
    ...Object.keys(cfg.awards)
      .map(Number)
      .filter((n) => n > 0),
  );

const awardFor = (cfg: FreeSpinsConfig, count: number): number => {
  let best = 0;
  for (const [k, v] of Object.entries(cfg.awards))
    if (count >= Number(k) && Number(k) > 0) best = v;
  return best;
};

export const freeSpins: FeatureModule<FreeSpinsConfig> = {
  type: "freeSpins",
  label: "Free spins",
  description:
    "Trigger symbols award free spins, with retriggers, a win multiplier and optional free-spin reels.",
  category: "freeSpins",
  phase: 2,
  schema: FreeSpinsConfig,

  defaults(game) {
    const scatter =
      game.symbols.find((s) => s.kind === "scatter") ?? game.symbols[game.symbols.length - 1]!;
    return {
      title: "FREE SPINS",
      triggerSymbol: scatter.id,
      awards: { "3": 10, "4": 15, "5": 20 },
      retrigger: true,
      maxSpins: 100,
      multiplier: 1,
    };
  },

  validate(cfg, game) {
    const out: Issue[] = [];
    const sym = game.symbols.find((s) => s.id === cfg.triggerSymbol);
    if (!sym)
      out.push({
        path: ["triggerSymbol"],
        severity: "error",
        message: `Trigger symbol ${cfg.triggerSymbol} doesn't exist.`,
      });
    else if (sym.kind !== "scatter")
      out.push({
        path: ["triggerSymbol"],
        severity: "warning",
        message: `${sym.id} isn't a scatter; free spins usually trigger on scatters.`,
      });
    const cells = rowsOf(game).reduce((a, b) => a + b, 0);
    const counts = Object.keys(cfg.awards).map(Number);
    if (counts.length === 0)
      out.push({ path: ["awards"], severity: "error", message: "Add at least one trigger count." });
    for (const n of counts) {
      if (n < 1 || n > cells)
        out.push({
          path: ["awards", String(n)],
          severity: "error",
          message: `${n} trigger symbols can't fit on a ${cells}-cell grid.`,
        });
    }
    const onReels = game.reels.weights.filter((w) => (w[cfg.triggerSymbol] ?? 0) > 0).length;
    if (sym && counts.length && onReels < Math.min(...counts) && onReels < cells)
      out.push({
        path: ["triggerSymbol"],
        severity: "warning",
        message: `${cfg.triggerSymbol} only appears on ${onReels} reel${onReels === 1 ? "" : "s"}, so ${Math.min(...counts)} can rarely land.`,
      });
    if (cfg.weights && cfg.weights.length !== game.grid.reels)
      out.push({
        path: ["weights"],
        severity: "error",
        message: `Free-spin weights are set for ${cfg.weights.length} reels, but the grid has ${game.grid.reels}.`,
      });
    return out;
  },

  create(id, cfg, game) {
    const fsGame =
      cfg.weights || cfg.paytable
        ? compileGame(game.config, { weights: cfg.weights, paytable: cfg.paytable })
        : game;
    const needed = minAward(cfg);
    return {
      id,
      type: "freeSpins",
      title: cfg.title,
      anticipation: { symbolId: cfg.triggerSymbol, needed },
      checkTrigger(base) {
        const cells = findSymbol(base, cfg.triggerSymbol);
        const awarded = awardFor(cfg, cells.length);
        return awarded > 0 ? { cells, awarded } : null;
      },
      run(trigger, ctx) {
        let total = Math.min(trigger.awarded, cfg.maxSpins);
        let win = 0;
        let capped = false;
        const spins: FeatureSpin[] = [];
        let carry = {};
        for (let i = 0; i < total; i++) {
          const result = runSpin(fsGame, {
            seed: spinSeed(ctx.seed ^ 0x0f5e, i),
            totalBet: ctx.totalBet,
            winMultiplier: cfg.multiplier,
            hooks: ctx.hooks,
            mode: "feature",
            carry,
          });
          carry = result.carry;
          win = money(win + result.totalWin);
          let retrigger: FeatureSpin["retrigger"];
          if (cfg.retrigger) {
            const cells = findSymbol(result, cfg.triggerSymbol);
            const added = Math.min(awardFor(cfg, cells.length), cfg.maxSpins - total);
            if (added > 0) {
              total += added;
              retrigger = { added, cells };
            }
          }
          spins.push({ result, index: i + 1, total, retrigger, runningWin: win });
          if (win >= ctx.capLeft) {
            win = money(ctx.capLeft);
            capped = true;
            break;
          }
        }
        return {
          title: cfg.title,
          awarded: trigger.awarded,
          multiplier: cfg.multiplier,
          spins,
          totalWin: win,
          capped,
        };
      },
    };
  },

  assets(cfg) {
    return [
      {
        id: "fs.intro",
        group: "Transitions",
        states: ["in", "loop", "out"],
        note: `${cfg.title} intro screen`,
        usedBy: ["freeSpins"],
      },
      {
        id: "fs.outro",
        group: "Transitions",
        states: ["in", "countup", "out"],
        note: "Total win screen",
        usedBy: ["freeSpins"],
      },
      {
        id: "fs.counter",
        group: "Features",
        states: ["idle", "change"],
        note: "Spins remaining",
        usedBy: ["freeSpins"],
      },
      {
        id: "fs.retrigger",
        group: "Features",
        states: ["play"],
        note: "+N spins banner",
        usedBy: ["freeSpins"],
      },
      { id: "bg.freeSpins", group: "Backgrounds", states: ["static"], usedBy: ["freeSpins"] },
      {
        id: `sym.${cfg.triggerSymbol}`,
        group: "Symbols",
        states: ["anticipation", "trigger"],
        usedBy: ["freeSpins"],
      },
    ];
  },

  cheats: [
    {
      id: "force",
      label: "Force free spins",
      description: "Lands exactly enough trigger symbols to start free spins.",
      makeGrid: (cfg, game, seed) => forceTriggerGrid(game, cfg.triggerSymbol, minAward(cfg), seed),
    },
  ],
};
