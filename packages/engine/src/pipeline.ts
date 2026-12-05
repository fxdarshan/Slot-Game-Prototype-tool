import type { CompiledGame } from "@sgpt/schema";
import { evaluateGrid, money } from "./evaluate";
import { createRng, type Rng } from "./rng";
import type { GameEvent, Grid, SpinResult, Win } from "./types";

/**
 * The spin pipeline (architecture.md §7.3). Every spin runs the same nine stages in order.
 * The core does its work for a stage first, then any hooks registered for that stage run.
 * Phase 1 uses the core stages only; feature modules add hooks from Phase 2.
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
  wins: Win[];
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
  hooks?: HookMap;
}

const CORE: Record<Stage, Hook> = {
  preSpin: (ctx) => {
    ctx.events.push({ t: "reelsStart" });
  },
  generateGrid: (ctx) => {
    ctx.grid = ctx.game.reelTables.map((table) =>
      Array.from({ length: ctx.game.rows }, () => pickWeighted(ctx.rng, table)),
    );
  },
  modifyGrid: () => {},
  evaluate: (ctx) => {
    ctx.grid.forEach((col, reel) =>
      ctx.events.push({ t: "reelStop", reel, symbols: col.map((s) => ctx.game.symbols[s]!.id) }),
    );
    ctx.wins = evaluateGrid(ctx.game, ctx.grid, ctx.totalBet);
  },
  modifyWins: () => {},
  cascade: () => {},
  noWin: () => {},
  triggers: () => {},
  settle: (ctx) => {
    let total = money(ctx.wins.reduce((a, w) => a + w.amount, 0));
    const capX = ctx.game.config.bet.maxWinX;
    if (capX > 0 && total > capX * ctx.totalBet) {
      total = money(capX * ctx.totalBet);
      ctx.capped = true;
    }
    for (const win of ctx.wins) ctx.events.push({ t: "win", win });
    if (ctx.capped) ctx.events.push({ t: "maxWinReached", capX });
    ctx.totalWin = total;
    ctx.events.push({ t: "totalWin", amount: total, x: total / ctx.totalBet });
  },
};

function pickWeighted(rng: Rng, table: CompiledGame["reelTables"][number]): number {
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
  if (ids.length !== game.reels || ids.some((c) => c.length !== game.rows)) {
    throw new Error(`Forced grid must be ${game.reels} reels × ${game.rows} rows.`);
  }
  return ids.map((col) =>
    col.map((id) => {
      const i = game.symbolIndex.get(id);
      if (i === undefined) throw new Error(`Unknown symbol in forced grid: ${id}`);
      return i;
    }),
  );
}
