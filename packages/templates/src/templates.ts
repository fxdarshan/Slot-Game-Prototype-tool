import type { GameConfigInput } from "@sgpt/schema";
import { LINES_5X3_20, STANDARD_BET_LEVELS, STANDARD_SYMBOLS } from "./shared";

/**
 * Starter games, tuned for a believable demo feel (see packages/features tests for measured
 * RTP and hit rates, decision D12). This is demo maths, not certified maths.
 */

/** Per-reel weights: wilds only on the given reels, scatters on every reel. */
function weights(
  base: Record<string, number>,
  wild: number,
  scat: number,
  reels = 5,
  wildReels: number[] = [1, 2, 3],
): Record<string, number>[] {
  return Array.from({ length: reels }, (_, r) => ({
    ...base,
    WILD: wildReels.includes(r) ? wild : 0,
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
  schemaVersion: 2,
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
      5.6,
      3,
    ),
  },
  features: [
    {
      id: "freeSpins",
      type: "freeSpins",
      config: {
        title: "FREE SPINS",
        triggerSymbol: "SCAT",
        awards: { "3": 10, "4": 15, "5": 20 },
        retrigger: true,
        maxSpins: 100,
        multiplier: 2,
      },
    },
  ],
};

export const ways243: GameConfigInput = {
  schemaVersion: 2,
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
      2.8,
      3,
    ),
  },
  features: [
    {
      id: "freeSpins",
      type: "freeSpins",
      config: {
        title: "FREE SPINS",
        triggerSymbol: "SCAT",
        awards: { "3": 8, "4": 12, "5": 20 },
        retrigger: true,
        maxSpins: 60,
        multiplier: 1,
        // Free spins use richer reels: more wilds and fewer low symbols.
        weights: weights(
          { L1: 16, L2: 16, L3: 16, L4: 16, L5: 14, H4: 12, H3: 11, H2: 10, H1: 9 },
          7,
          3,
        ),
      },
    },
  ],
};

const TUMBLE_PAYS: GameConfigInput["paytable"] = [
  { symbolId: "L1", pays: { "4": 2, "5": 4, "6": 8 } },
  { symbolId: "L2", pays: { "4": 2, "5": 4, "6": 8 } },
  { symbolId: "L3", pays: { "4": 3, "5": 5, "6": 10 } },
  { symbolId: "L4", pays: { "4": 3, "5": 5, "6": 10 } },
  { symbolId: "L5", pays: { "3": 2, "4": 4, "5": 8, "6": 15 } },
  { symbolId: "H4", pays: { "3": 3, "4": 6, "5": 12, "6": 25 } },
  { symbolId: "H3", pays: { "3": 4, "4": 8, "5": 16, "6": 35 } },
  { symbolId: "H2", pays: { "3": 5, "4": 10, "5": 25, "6": 50 } },
  { symbolId: "H1", pays: { "3": 8, "4": 15, "5": 40, "6": 100 } },
  { symbolId: "SCAT", pays: { "4": 3, "5": 10, "6": 50 } },
];

/** 6 reels × 5 rows, 15,625 ways, tumbling with a growing multiplier. */
export const tumble6x5: GameConfigInput = {
  schemaVersion: 2,
  meta: { id: "tumble-6x5", name: "Tumble 6×5 · Ways", orientation: "landscape" },
  bet: {
    levels: STANDARD_BET_LEVELS,
    defaultLevel: 2,
    payBasis: "virtualLineBet",
    virtualLines: 48,
    maxWinX: 5000,
  },
  grid: { reels: 6, rows: 5 },
  paySystem: { type: "ways" },
  symbols: STANDARD_SYMBOLS,
  paytable: TUMBLE_PAYS,
  reels: {
    mode: "weights",
    weights: weights(
      { L1: 24, L2: 24, L3: 22, L4: 22, L5: 20, H4: 12, H3: 10, H2: 9, H1: 7 },
      1.2,
      2.4,
      6,
      [1, 2, 3, 4],
    ),
  },
  spin: { mode: "tumble", tumble: { maxCascades: 20, multiplierLadder: [1, 2, 3, 5] } },
  // Tumble games drop reel by reel, quicker than classic reels stop.
  presentation: { timing: { reelStopStaggerMs: 70 } },
  features: [
    {
      id: "freeSpins",
      type: "freeSpins",
      config: {
        title: "FREE SPINS",
        triggerSymbol: "SCAT",
        awards: { "4": 10, "5": 12, "6": 15 },
        retrigger: true,
        maxSpins: 60,
        multiplier: 1,
      },
    },
  ],
};

/** A small, plain starting point: 5×3, 10 lines, five symbols and a wild. */
export const blank5x3: GameConfigInput = {
  schemaVersion: 2,
  meta: { id: "blank", name: "Untitled game", orientation: "landscape" },
  bet: { levels: STANDARD_BET_LEVELS, defaultLevel: 2, payBasis: "lineBet", maxWinX: 5000 },
  grid: { reels: 5, rows: 3 },
  paySystem: { type: "lines", lines: LINES_5X3_20.slice(0, 10), bothWays: false },
  symbols: STANDARD_SYMBOLS.filter((s) => ["L1", "L2", "L3", "H2", "H1", "WILD"].includes(s.id)),
  paytable: [
    { symbolId: "L1", pays: { "3": 5, "4": 15, "5": 60 } },
    { symbolId: "L2", pays: { "3": 5, "4": 15, "5": 60 } },
    { symbolId: "L3", pays: { "3": 8, "4": 25, "5": 90 } },
    { symbolId: "H2", pays: { "3": 20, "4": 60, "5": 250 } },
    { symbolId: "H1", pays: { "3": 30, "4": 120, "5": 600 } },
    { symbolId: "WILD", pays: { "3": 60, "4": 250, "5": 1200 } },
  ],
  reels: {
    mode: "weights",
    weights: [0, 1, 2, 3, 4].map((r) => ({
      L1: 22,
      L2: 22,
      L3: 20,
      H2: 10,
      H1: 7,
      WILD: r >= 1 && r <= 3 ? 2 : 0,
    })),
  },
};

/** Phase 3 preview (cluster pays arrive then). Shown in the gallery, not playable yet. */
export const cluster7x7Preview: GameConfigInput = {
  ...tumble6x5,
  meta: { id: "cluster-7x7", name: "Cluster 7×7 tumble", orientation: "landscape" },
};
