/** Engine data types (architecture.md §7). Symbols are indexes inside the engine, IDs outside it. */

/** grid[reel][row], row 0 = top. Symbol indexes. */
export type Grid = number[][];
export type Cell = readonly [reel: number, row: number];

export interface Win {
  kind: "line" | "ways" | "scatter" | "cluster";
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
  /** Tumble: which cascade step this win came from (0 = first landing). */
  step?: number;
  /** Multiplier applied to this win, when not ×1. */
  multiplier?: number;
  /** Win in currency. */
  amount: number;
}

export type GameEvent =
  | { t: "reelsStart" }
  | { t: "reelStop"; reel: number; symbols: string[] }
  | { t: "win"; win: Win }
  /** Tumble: winning symbols are removed… */
  | { t: "cascadeRemove"; step: number; cells: Cell[] }
  /** …then each changed reel settles to its new column (top to bottom); `added` new symbols fall in from above. */
  | {
      t: "cascadeDrop";
      step: number;
      columns: { reel: number; symbols: string[]; added: number }[];
    }
  | { t: "multiplierChange"; scope: "cascade"; step: number; value: number }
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
