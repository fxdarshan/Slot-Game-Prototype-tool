import type { CompiledGame, ReelTable } from "@sgpt/schema";
import { evaluatePays, evaluateScatters, money } from "./evaluate";
import { createRng, type Rng } from "./rng";
import type { Cell, GameEvent, Grid, SpinResult, Win } from "./types";

/**
 * The spin pipeline (architecture.md §7.3). Every spin runs the same nine stages in order.
 * The core does its work for a stage first, then any hooks registered for that stage run.
 */
export const STAGES = [
  "preSpin",
  "generateGrid",
  "modifyGrid",
  "evaluate",
  "modifyWins",
  "cascade",
  "noWin",
  "triggers",
  "settle",
] as const;
export type Stage = (typeof STAGES)[number];

export interface PipelineContext {
  game: CompiledGame;
  rng: Rng;
  seed: number;
  totalBet: number;
  grid: Grid;
  /** All wins so far, every step. */
  wins: Win[];
  /** Wins from the latest evaluation (one cascade step). */
  stepWins: Win[];
  step: number;
  /** Feature multiplier (e.g. free spins ×2). */
  winMultiplier: number;
  events: GameEvent[];
  totalWin: number;
  capped: boolean;
}
export type Hook = (ctx: PipelineContext) => void;
export type HookMap = Partial<Record<Stage, Hook[]>>;

export interface SpinOptions {
  totalBet: number;
  seed: number;
  /**
   * Cheat: replace the generated grid (stage 2) with this one, as symbol IDs [reel][row].
   * Everything after stage 2 still runs normally (ADR 006).
   */
  forcedGrid?: string[][];
  /** Multiplies every win in this spin (free spins multiplier). */
  winMultiplier?: number;
  hooks?: HookMap;
}

/** Combine multipliers using the game's rule: add (2 + 3 = ×5) or multiply (2 × 3 = ×6). */
export function combineMultipliers(mode: "add" | "multiply", values: number[]): number {
  const m = values.filter((v) => v !== 1);
  if (m.length === 0) return 1;
  return mode === "add" ? m.reduce((a, b) => a + b, 0) : m.reduce((a, b) => a * b, 1);
}

function ladderAt(game: CompiledGame, step: number): number {
  const ladder = game.config.spin.tumble.multiplierLadder;
  if (game.spinMode !== "tumble" || ladder.length === 0) return 1;
  return ladder[Math.min(step, ladder.length - 1)]!;
}

function applyMultiplier(ctx: PipelineContext, wins: Win[]): Win[] {
  const m = combineMultipliers(ctx.game.config.bet.multiplierMode, [
    ctx.winMultiplier,
    ladderAt(ctx.game, ctx.step),
  ]);
  if (m === 1) return wins;
  return wins.map((w) => ({ ...w, multiplier: m, amount: money(w.amount * m) }));
}

function evaluateStep(ctx: PipelineContext): void {
  const tumble = ctx.game.spinMode === "tumble";
  let wins = applyMultiplier(ctx, evaluatePays(ctx.game, ctx.grid, ctx.totalBet));
  if (tumble) wins = wins.map((w) => ({ ...w, step: ctx.step }));
  ctx.stepWins = wins;
  ctx.wins.push(...wins);
  for (const win of wins) ctx.events.push({ t: "win", win });
}

function scatterWins(ctx: PipelineContext): void {
  const m = ctx.winMultiplier;
  const wins = evaluateScatters(ctx.game, ctx.grid, ctx.totalBet).map((w) =>
    m === 1 ? w : { ...w, multiplier: m, amount: money(w.amount * m) },
  );
  ctx.wins.push(...wins);
  for (const win of wins) ctx.events.push({ t: "win", win });
}

const CORE: Record<Stage, Hook> = {
  preSpin: (ctx) => {
    ctx.events.push({ t: "reelsStart" });
  },
  generateGrid: (ctx) => {
    const heights = ctx.game.heightTables;
    ctx.grid = ctx.game.reelTables.map((table, r) => {
      // MegaWays: each reel lands with its own height this spin.
      const h = heights ? pickWeighted(ctx.rng, heights[r]!) : ctx.game.rowsOf[r]!;
      return Array.from({ length: h }, () => pickWeighted(ctx.rng, table));
    });
  },
  modifyGrid: () => {},
  evaluate: (ctx) => {
    ctx.grid.forEach((col, reel) =>
      ctx.events.push({ t: "reelStop", reel, symbols: col.map((s) => ctx.game.symbols[s]!.id) }),
    );
    evaluateStep(ctx);
    // Normal spins pay scatters straight away; tumbles count them on the final grid.
    if (ctx.game.spinMode !== "tumble") scatterWins(ctx);
  },
  modifyWins: () => {},
  cascade: (ctx) => {
    if (ctx.game.spinMode !== "tumble") return;
    const max = ctx.game.config.spin.tumble.maxCascades;
    while (ctx.stepWins.length > 0 && ctx.step < max) {
      const remove = new Set<string>();
      const cells: Cell[] = [];
      for (const w of ctx.stepWins) {
        for (const [r, row] of w.positions) {
          const k = `${r}:${row}`;
          if (!remove.has(k)) {
            remove.add(k);
            cells.push([r, row]);
          }
        }
      }
      ctx.step += 1;
      ctx.events.push({ t: "cascadeRemove", step: ctx.step, cells });
      const columns: { reel: number; symbols: string[]; added: number }[] = [];
      ctx.grid = ctx.grid.map((col, r) => {
        const kept = col.filter((_, row) => !remove.has(`${r}:${row}`));
        const added = col.length - kept.length;
        if (added === 0) return col;
        const fresh = Array.from({ length: added }, () =>
          pickWeighted(ctx.rng, ctx.game.reelTables[r]!),
        );
        const next = fresh.concat(kept);
        columns.push({ reel: r, symbols: next.map((s) => ctx.game.symbols[s]!.id), added });
        return next;
      });
      ctx.events.push({ t: "cascadeDrop", step: ctx.step, columns });
      const before = ladderAt(ctx.game, ctx.step - 1);
      const now = ladderAt(ctx.game, ctx.step);
      if (now !== before)
        ctx.events.push({ t: "multiplierChange", scope: "cascade", step: ctx.step, value: now });
      evaluateStep(ctx);
    }
    scatterWins(ctx);
  },
  noWin: () => {},
  triggers: () => {},
  settle: (ctx) => {
    let total = money(ctx.wins.reduce((a, w) => a + w.amount, 0));
    const capX = ctx.game.config.bet.maxWinX;
    if (capX > 0 && total > capX * ctx.totalBet) {
      total = money(capX * ctx.totalBet);
      ctx.capped = true;
    }
    if (ctx.capped) ctx.events.push({ t: "maxWinReached", capX });
    ctx.totalWin = total;
    ctx.events.push({ t: "totalWin", amount: total, x: total / ctx.totalBet });
  },
};

export function pickWeighted(rng: Rng, table: ReelTable): number {
  const r = rng.next() * table.total;
  let lo = 0;
  let hi = table.cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (r < table.cumulative[mid]!) hi = mid;
    else lo = mid + 1;
  }
  return table.symbols[lo]!;
}

export function runSpin(game: CompiledGame, opts: SpinOptions): SpinResult {
  const ctx: PipelineContext = {
    game,
    rng: createRng(opts.seed),
    seed: opts.seed,
    totalBet: opts.totalBet,
    grid: [],
    wins: [],
    stepWins: [],
    step: 0,
    winMultiplier: opts.winMultiplier ?? 1,
    events: [],
    totalWin: 0,
    capped: false,
  };
  for (const stage of STAGES) {
    if (stage === "generateGrid" && opts.forcedGrid) {
      ctx.grid = toIndexGrid(game, opts.forcedGrid);
    } else {
      CORE[stage](ctx);
    }
    for (const hook of opts.hooks?.[stage] ?? []) hook(ctx);
  }
  return {
    seed: opts.seed,
    totalBet: opts.totalBet,
    grid: ctx.grid.map((col) => col.map((s) => game.symbols[s]!.id)),
    wins: ctx.wins,
    totalWin: ctx.totalWin,
    x: ctx.totalWin / ctx.totalBet,
    capped: ctx.capped,
    events: ctx.events,
  };
}

export function toIndexGrid(game: CompiledGame, ids: string[][]): Grid {
  const badHeight = (len: number, r: number) =>
    game.heightTables ? len < game.minRowsOf[r]! || len > game.rowsOf[r]! : len !== game.rowsOf[r];
  if (ids.length !== game.reels || ids.some((c, r) => badHeight(c.length, r))) {
    const shape = game.heightTables
      ? `${game.reels} reels of ${game.minRowsOf[0]}–${game.rows} rows`
      : game.rowsOf.every((n) => n === game.rows)
        ? `${game.reels} reels × ${game.rows} rows`
        : `${game.reels} reels with ${game.rowsOf.join("-")} rows`;
    throw new Error(`Forced grid must be ${shape}.`);
  }
  return ids.map((col) =>
    col.map((id) => {
      const i = game.symbolIndex.get(id);
      if (i === undefined) throw new Error(`Unknown symbol in forced grid: ${id}`);
      return i;
    }),
  );
}
