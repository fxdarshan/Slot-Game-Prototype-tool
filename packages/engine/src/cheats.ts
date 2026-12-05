import type { CompiledGame } from "@sgpt/schema";
import { pickWeighted } from "./pipeline";
import { createRng, type Rng } from "./rng";
import { playRound, type RoundOptions, type RoundResult } from "./round";

/**
 * Cheat helpers (architecture.md §7.7, ADR 006). Cheats build a grid and feed it to the
 * pipeline's grid stage; every later stage runs normally, so forced outcomes behave honestly.
 */

/** A random grid exactly as the engine would generate it. */
export function randomGrid(game: CompiledGame, seed: number): string[][] {
  const rng = createRng(seed);
  return game.reelTables.map((t, r) =>
    Array.from({ length: game.rowsOf[r]! }, () => game.symbols[pickWeighted(rng, t)]!.id),
  );
}

/** A symbol that can safely fill a cell without creating trigger symbols. */
function filler(game: CompiledGame, rng: Rng, reel: number, avoid: string): string {
  const options = game.symbols.filter((s) => s.kind === "regular" && s.id !== avoid);
  const pool = options.length ? options : game.symbols.filter((s) => s.id !== avoid);
  // Prefer symbols that really appear on this reel.
  const onReel = pool.filter((s) => (game.config.reels.weights[reel]?.[s.id] ?? 0) > 0);
  const list = onReel.length ? onReel : pool;
  return list[rng.int(list.length)]!.id;
}

/**
 * Put exactly `count` of `symbolId` on the grid, on different reels.
 * `reels` limits which reels may hold it (default: any).
 */
export function plantSymbol(
  game: CompiledGame,
  grid: string[][],
  symbolId: string,
  count: number,
  rng: Rng,
  reels?: number[],
): string[][] {
  const out = grid.map((col, r) =>
    col.map((s) => (s === symbolId ? filler(game, rng, r, symbolId) : s)),
  );
  const allowed = (reels ?? out.map((_, r) => r)).slice();
  // Shuffle the allowed reels, then use the first `count`.
  for (let i = allowed.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [allowed[i], allowed[j]] = [allowed[j]!, allowed[i]!];
  }
  const chosen = allowed.slice(0, Math.min(count, allowed.length)).sort((a, b) => a - b);
  let left = count;
  for (const r of chosen) {
    out[r]![rng.int(out[r]!.length)] = symbolId;
    left--;
  }
  // More symbols than reels: stack the rest on random free cells.
  for (let guard = 0; left > 0 && guard < 500; guard++) {
    const r = rng.int(out.length);
    const row = rng.int(out[r]!.length);
    if (out[r]![row] !== symbolId) {
      out[r]![row] = symbolId;
      left--;
    }
  }
  return out;
}

/** Exactly enough trigger symbols to start a feature. */
export function forceTriggerGrid(
  game: CompiledGame,
  symbolId: string,
  needed: number,
  seed: number,
): string[][] {
  const rng = createRng(seed ^ 0x51f7);
  return plantSymbol(game, randomGrid(game, seed), symbolId, needed, rng);
}

/** One trigger symbol short, with the missing one due on the last reel — anticipation, then no feature. */
export function nearMissGrid(
  game: CompiledGame,
  symbolId: string,
  needed: number,
  seed: number,
): string[][] {
  const rng = createRng(seed ^ 0x9e37);
  const lastReel = game.reels - 1;
  const early = Array.from({ length: lastReel }, (_, r) => r);
  return plantSymbol(game, randomGrid(game, seed), symbolId, Math.max(0, needed - 1), rng, early);
}

/**
 * Search seeds for a round that matches (e.g. a win of 50×–100×). Returns null if none found
 * within `limit` tries. Runs synchronously: keep limits modest, or call from a worker.
 */
export function findRound(
  game: CompiledGame,
  opts: Omit<RoundOptions, "seed">,
  match: (r: RoundResult) => boolean,
  startSeed: number,
  limit = 20_000,
): RoundResult | null {
  for (let i = 0; i < limit; i++) {
    const seed = (startSeed + Math.imul(i, 0x9e3779b1)) >>> 0;
    const r = playRound(game, { ...opts, seed });
    if (match(r)) return r;
  }
  return null;
}
