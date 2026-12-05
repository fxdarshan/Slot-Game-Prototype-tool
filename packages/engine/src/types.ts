/** Engine data types (architecture.md §7). Symbols are indexes inside the engine, IDs outside it. */

/** grid[reel][row], row 0 = top. Symbol indexes. */
export type Grid = number[][];
export type Cell = readonly [reel: number, row: number];

export interface Win {
  kind: "line" | "ways" | "scatter";
  symbolId: string;
  /** N of a kind (line/ways: reels matched; scatter: symbols on the grid). */
  count: number;
  /** Cells to highlight. */
  positions: Cell[];
  /** Lines only: 0-based line index and direction. */
  lineIndex?: number;
  direction?: "ltr" | "rtl";
  /** Ways only: number of ways. */
  ways?: number;
  /** Paytable value used. */
  payX: number;
  /** Win in currency. */
  amount: number;
}

export type GameEvent =
  | { t: "reelsStart" }
  | { t: "reelStop"; reel: number; symbols: string[] }
  | { t: "win"; win: Win }
  | { t: "totalWin"; amount: number; x: number }
  | { t: "maxWinReached"; capX: number };

export interface SpinResult {
  /** Seed that reproduces this spin. */
  seed: number;
  totalBet: number;
  /** grid[reel][row] as symbol IDs. */
  grid: string[][];
  wins: Win[];
  totalWin: number;
  /** Total win as a multiple of the total bet. */
  x: number;
  capped: boolean;
  events: GameEvent[];
}
