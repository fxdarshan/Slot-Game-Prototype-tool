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
  presentation: { timing: { reelStopStaggerMs: 40 } },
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

/** Cluster pays: size bands. Keys are the smallest size in each band (×bet). */
const CLUSTER_PAYS: GameConfigInput["paytable"] = [
  {
    symbolId: "L1",
    pays: { "5": 0.76, "7": 1.9, "9": 3.81, "11": 7.62, "13": 19.04, "15": 76.16 },
  },
  {
    symbolId: "L2",
    pays: { "5": 0.76, "7": 1.9, "9": 3.81, "11": 7.62, "13": 19.04, "15": 76.16 },
  },
  {
    symbolId: "L3",
    pays: { "5": 1.14, "7": 2.28, "9": 5.71, "11": 11.42, "13": 30.46, "15": 114.24 },
  },
  {
    symbolId: "L4",
    pays: { "5": 1.14, "7": 2.28, "9": 5.71, "11": 11.42, "13": 30.46, "15": 114.24 },
  },
  {
    symbolId: "H4",
    pays: { "5": 1.9, "7": 3.81, "9": 9.52, "11": 19.04, "13": 57.12, "15": 190.4 },
  },
  {
    symbolId: "H3",
    pays: { "5": 3.05, "7": 5.71, "9": 15.23, "11": 30.46, "13": 95.2, "15": 304.64 },
  },
  {
    symbolId: "H2",
    pays: { "5": 3.81, "7": 9.52, "9": 22.85, "11": 45.7, "13": 152.32, "15": 476 },
  },
  {
    symbolId: "H1",
    pays: { "5": 7.62, "7": 19.04, "9": 38.08, "11": 95.2, "13": 285.6, "15": 952 },
  },
  { symbolId: "SCAT", pays: { "3": 1, "4": 3, "5": 10 } },
];

/** 7×7 cluster pays with tumbles. Groups of 5+ touching symbols pay; wilds join any group. */
export const cluster7x7: GameConfigInput = {
  schemaVersion: 2,
  meta: { id: "cluster-7x7", name: "Cluster 7×7 · Tumble", orientation: "landscape" },
  bet: { levels: STANDARD_BET_LEVELS, defaultLevel: 2, payBasis: "totalBet", maxWinX: 5000 },
  grid: { reels: 7, rows: 7 },
  paySystem: { type: "cluster" },
  symbols: STANDARD_SYMBOLS.filter((s) => s.id !== "L5"),
  paytable: CLUSTER_PAYS,
  reels: {
    mode: "weights",
    weights: Array.from({ length: 7 }, () => ({
      L1: 26,
      L2: 26,
      L3: 24,
      L4: 24,
      H4: 14,
      H3: 12,
      H2: 10,
      H1: 8,
      WILD: 1.5,
      SCAT: 0.8,
    })),
  },
  spin: { mode: "tumble", tumble: { maxCascades: 30, multiplierLadder: [1, 2, 3, 4, 5] } },
  presentation: { timing: { reelStopStaggerMs: 40 } },
  features: [
    {
      id: "freeSpins",
      type: "freeSpins",
      config: {
        title: "FREE SPINS",
        triggerSymbol: "SCAT",
        awards: { "3": 10, "4": 12, "5": 15 },
        retrigger: true,
        maxSpins: 60,
        multiplier: 3,
      },
    },
  ],
};

/** MegaWays-style: 6 reels of 2–7 symbols, up to 117,649 ways, with tumbles. */
export const megaways6: GameConfigInput = {
  schemaVersion: 2,
  meta: { id: "megaways-6", name: "MegaWays 6 reels · Tumble", orientation: "landscape" },
  bet: {
    levels: STANDARD_BET_LEVELS,
    defaultLevel: 2,
    payBasis: "virtualLineBet",
    virtualLines: 20,
    maxWinX: 10000,
  },
  grid: { reels: 6, rows: 7 },
  paySystem: {
    type: "megaways",
    minHeight: 2,
    heightWeights: Array.from({ length: 6 }, () => ({
      "2": 8,
      "3": 14,
      "4": 18,
      "5": 16,
      "6": 10,
      "7": 6,
    })),
  },
  symbols: STANDARD_SYMBOLS,
  paytable: [
    { symbolId: "L1", pays: { "3": 0.72, "4": 1.8, "5": 3.6, "6": 7.19 } },
    { symbolId: "L2", pays: { "3": 0.72, "4": 1.8, "5": 3.6, "6": 7.19 } },
    { symbolId: "L3", pays: { "3": 0.72, "4": 2.16, "5": 4.32, "6": 8.99 } },
    { symbolId: "L4", pays: { "3": 1.08, "4": 2.16, "5": 5.4, "6": 10.79 } },
    { symbolId: "L5", pays: { "3": 1.08, "4": 2.88, "5": 5.4, "6": 14.39 } },
    { symbolId: "H4", pays: { "3": 1.8, "4": 3.6, "5": 8.99, "6": 21.58 } },
    { symbolId: "H3", pays: { "3": 2.16, "4": 5.4, "5": 10.79, "6": 28.78 } },
    { symbolId: "H2", pays: { "2": 0.72, "3": 3.6, "4": 7.19, "5": 17.99, "6": 43.16 } },
    { symbolId: "H1", pays: { "2": 0.72, "3": 5.4, "4": 10.79, "5": 28.78, "6": 89.93 } },
    { symbolId: "SCAT", pays: { "4": 2, "5": 10, "6": 50 } },
  ],
  reels: {
    mode: "weights",
    weights: weights(
      { L1: 22, L2: 22, L3: 20, L4: 20, L5: 18, H4: 11, H3: 9, H2: 8, H1: 6 },
      2,
      2.6,
      6,
      [1, 2, 3, 4],
    ),
  },
  spin: { mode: "tumble", tumble: { maxCascades: 20, multiplierLadder: [] } },
  presentation: { timing: { reelStopStaggerMs: 60 } },
  features: [
    {
      id: "freeSpins",
      type: "freeSpins",
      config: {
        title: "FREE SPINS",
        triggerSymbol: "SCAT",
        awards: { "4": 12, "5": 15, "6": 20 },
        retrigger: true,
        maxSpins: 60,
        multiplier: 2,
      },
    },
  ],
};

const HW_PAY_SCALE = 1.15;

/** Hold & Win 5×3: 20 lines; 6+ cash symbols lock and award 3 respins that reset. */
export const holdWin5x3: GameConfigInput = {
  ...classic5x3Lines,
  meta: { id: "hold-win-5x3", name: "Hold & Win 5×3", orientation: "landscape" },
  symbols: [
    ...STANDARD_SYMBOLS.filter((s) => s.id !== "SCAT"),
    {
      id: "CASH",
      name: "Cash",
      tier: "special",
      kind: "cash",
      placeholder: { shape: "hex", color: "#F59E0B" },
    },
  ],
  paytable: LINE_PAYS.filter((e) => e.symbolId !== "SCAT").map((e) => ({
    symbolId: e.symbolId,
    pays: Object.fromEntries(
      Object.entries(e.pays).map(([k, v]) => [k, Math.round(v * HW_PAY_SCALE)]),
    ),
  })),
  reels: {
    mode: "weights",
    weights: Array.from({ length: 5 }, (_, r) => ({
      L1: 20,
      L2: 20,
      L3: 18,
      L4: 18,
      L5: 16,
      H4: 10,
      H3: 9,
      H2: 8,
      H1: 6,
      WILD: r >= 1 && r <= 3 ? 5 : 0,
      CASH: 14,
    })),
  },
  features: [
    {
      id: "holdAndWin",
      type: "holdAndWin",
      config: {
        title: "HOLD & WIN",
        cashSymbol: "CASH",
        trigger: 6,
        respins: 3,
        landChance: 0.115,
        values: { "1": 40, "2": 25, "3": 15, "5": 10, "10": 6, "25": 3, MINI: 1.5, MINOR: 0.5 },
        jackpots: { MINI: 20, MINOR: 50, MAJOR: 200, GRAND: 1000 },
        fullGrid: { jackpot: "GRAND", bonusX: 0 },
      },
    },
  ],
};
