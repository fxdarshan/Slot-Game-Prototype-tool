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
      columns: {
        reel: number;
        symbols: string[];
        added: number;
        /** Rows that keep their symbol in place (sticky cells); omitted when none. */
        held?: number[];
      }[];
    }
  | { t: "multiplierChange"; scope: "cascade"; step: number; value: number }
  /** Modifiers (after the reels land, before wins). */
  | { t: "expand"; reel: number; row: number; symbol: string; feature: string }
  | {
      t: "addSymbols";
      reason: "randomWilds" | "sticky";
      cells: { reel: number; row: number; symbol: string }[];
      feature: string;
    }
  /** Sticky cells and how many more spins each stays. */
  | { t: "sticky"; cells: { reel: number; row: number; left: number }[]; feature: string }
  /** Multiplier values shown on cells (multiplier symbols or multiplier spots). */
  | {
      t: "cellValues";
      /** symbol: multiplier symbols · spot: multiplier spots · cash: cash values (× total bet). */
      kind: "symbol" | "spot" | "cash";
      /** `label` replaces the value on screen (jackpot names). */
      cells: { reel: number; row: number; value: number; label?: string }[];
      feature: string;
    }
  /** A multiplier applied to the whole spin win (e.g. multiplier symbols at the end of tumbles). */
  | { t: "totalMultiplier"; value: number; from: Cell[]; feature: string }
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
  /** State carried to the next spin (sticky wilds…). Empty when nothing carries. */
  carry: Carry;
}

/** State that modules carry from one spin to the next, keyed by feature id. */
export type Carry = Record<string, unknown>;
