import type { GameConfigInput } from "@sgpt/schema";

type SymbolInput = GameConfigInput["symbols"][number];

/** The standard placeholder symbol set (docs/design/placeholder-style-sheet.html). */
export const STANDARD_SYMBOLS: SymbolInput[] = [
  { id: "L1", name: "Low 1 (10)", tier: "low", placeholder: { shape: "box", color: "#5B7CFA" } },
  { id: "L2", name: "Low 2 (J)", tier: "low", placeholder: { shape: "box", color: "#3FA7E0" } },
  { id: "L3", name: "Low 3 (Q)", tier: "low", placeholder: { shape: "box", color: "#2FBFAE" } },
  { id: "L4", name: "Low 4 (K)", tier: "low", placeholder: { shape: "box", color: "#6CC070" } },
  { id: "L5", name: "Low 5 (A)", tier: "low", placeholder: { shape: "box", color: "#8C9EFF" } },
  { id: "H4", name: "High 4", tier: "high", placeholder: { shape: "box", color: "#C77DFF" } },
  { id: "H3", name: "High 3", tier: "high", placeholder: { shape: "box", color: "#E9C46A" } },
  { id: "H2", name: "High 2", tier: "high", placeholder: { shape: "box", color: "#F2994A" } },
  { id: "H1", name: "High 1 (top)", tier: "high", placeholder: { shape: "box", color: "#F0544F" } },
  {
    id: "WILD",
    name: "Wild",
    tier: "special",
    kind: "wild",
    substitutes: "all",
    placeholder: { shape: "star", color: "#FFD43B" },
  },
  {
    id: "SCAT",
    name: "Scatter",
    tier: "special",
    kind: "scatter",
    placeholder: { shape: "diamond", color: "#E64980" },
  },
];

/** The 20 most common 5×3 paylines. Row 0 is the top row. */
export const LINES_5X3_20: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1],
  [0, 1, 0, 1, 0],
  [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1],
  [1, 1, 2, 1, 1],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [0, 2, 0, 2, 0],
  [2, 0, 2, 0, 2],
  [0, 0, 2, 0, 0],
];

export const STANDARD_BET_LEVELS = [0.2, 0.5, 1, 2, 5, 10];
