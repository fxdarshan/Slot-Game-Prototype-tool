import type { GameConfigInput } from "@sgpt/schema";
import { LINES_5X3_20, STANDARD_BET_LEVELS, STANDARD_SYMBOLS } from "./shared";

/**
 * Starter games, tuned for a believable demo feel. Measured over 1M spins (Dec 2026):
 * Classic lines ≈ 92.5% RTP, a win 1 spin in 3.0; 243 Ways ≈ 94% RTP, a win 1 spin in 3.1.
 * This is demo maths, not certified maths.
 */

/** Per-reel weights: wilds only on reels 2–4, scatters on every reel. */
function weights(
  base: Record<string, number>,
  wild: number,
  scat: number,
): Record<string, number>[] {
  return [0, 1, 2, 3, 4].map((r) => ({
    ...base,
    WILD: r >= 1 && r <= 3 ? wild : 0,
    SCAT: scat,
  }));
}

const LINE_PAYS: GameConfigInput["paytable"] = [
  { symbolId: "L1", pays: { "3": 15, "4": 40, "5": 150 } },
  { symbolId: "L2", pays: { "3": 15, "4": 40, "5": 150 } },
  { symbolId: "L3", pays: { "3": 15, "4": 50, "5": 200 } },
  { symbolId: "L4", pays: { "3": 15, "4": 50, "5": 200 } },
  { symbolId: "L5", pays: { "3": 25, "4": 75, "5": 250 } },
  { symbolId: "H4", pays: { "3": 40, "4": 120, "5": 400 } },
  { symbolId: "H3", pays: { "3": 60, "4": 180, "5": 600 } },
  { symbolId: "H2", pays: { "3": 80, "4": 250, "5": 800 } },
  { symbolId: "H1", pays: { "3": 120, "4": 400, "5": 1500 } },
  { symbolId: "WILD", pays: { "3": 150, "4": 600, "5": 3000 } },
  { symbolId: "SCAT", pays: { "3": 2, "4": 10, "5": 50 } },
];

const WAYS_PAYS: GameConfigInput["paytable"] = [
  { symbolId: "L1", pays: { "3": 8, "4": 25, "5": 85 } },
  { symbolId: "L2", pays: { "3": 8, "4": 25, "5": 85 } },
  { symbolId: "L3", pays: { "3": 8, "4": 35, "5": 125 } },
  { symbolId: "L4", pays: { "3": 8, "4": 35, "5": 125 } },
  { symbolId: "L5", pays: { "3": 15, "4": 40, "5": 170 } },
  { symbolId: "H4", pays: { "3": 25, "4": 70, "5": 250 } },
  { symbolId: "H3", pays: { "3": 35, "4": 100, "5": 350 } },
  { symbolId: "H2", pays: { "3": 40, "4": 135, "5": 500 } },
  { symbolId: "H1", pays: { "3": 70, "4": 200, "5": 850 } },
  { symbolId: "SCAT", pays: { "3": 2, "4": 10, "5": 50 } },
];

export const classic5x3Lines: GameConfigInput = {
  schemaVersion: 1,
  meta: { id: "classic-5x3-lines", name: "Classic 5×3 · 20 lines", orientation: "landscape" },
  bet: { levels: STANDARD_BET_LEVELS, defaultLevel: 2, payBasis: "lineBet", maxWinX: 5000 },
  grid: { reels: 5, rows: 3 },
  paySystem: { type: "lines", lines: LINES_5X3_20, bothWays: false },
  symbols: STANDARD_SYMBOLS,
  paytable: LINE_PAYS,
  reels: {
    mode: "weights",
    weights: weights(
      { L1: 20, L2: 20, L3: 18, L4: 18, L5: 16, H4: 10, H3: 9, H2: 8, H1: 6 },
      6.5,
      3,
    ),
  },
};

export const ways243: GameConfigInput = {
  schemaVersion: 1,
  meta: { id: "ways-243", name: "243 Ways 5×3", orientation: "landscape" },
  bet: {
    levels: STANDARD_BET_LEVELS,
    defaultLevel: 2,
    payBasis: "virtualLineBet",
    virtualLines: 25,
    maxWinX: 5000,
  },
  grid: { reels: 5, rows: 3 },
  paySystem: { type: "ways" },
  symbols: STANDARD_SYMBOLS,
  // Wilds substitute but don't pay on their own in ways games.
  paytable: WAYS_PAYS,
  reels: {
    mode: "weights",
    weights: weights(
      { L1: 22, L2: 22, L3: 20, L4: 20, L5: 18, H4: 12, H3: 10, H2: 9, H1: 7 },
      3.2,
      3,
    ),
  },
};
