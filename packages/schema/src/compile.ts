import type { GameConfig, ReelWeights, SymbolDef } from "./config";
import { rowsOf } from "./validate";

/**
 * CompiledGame: precomputed lookups so the engine never reads the raw config while spinning
 * (architecture.md §6.2). Symbols are referred to by index everywhere in the engine.
 */
export interface CompiledGame {
  config: GameConfig;
  reels: number;
  /** Tallest reel. */
  rows: number;
  /** Rows on each reel (irregular grids). */
  rowsOf: number[];
  /** Total cells on the grid. */
  cells: number;
  symbols: SymbolDef[];
  symbolIndex: Map<string, number>;
  /** Per reel: symbol indexes with weight > 0 and their cumulative weights. */
  reelTables: ReelTable[];
  /** pays[symbol][count] = multiple of the bet unit (0 = no pay). */
  pays: Float64Array[];
  /** Smallest count that pays, per symbol (Infinity if none). */
  minPayCount: number[];
  isWild: boolean[];
  isScatter: boolean[];
  /** subs[wild][symbol] = the wild can stand in for that symbol. */
  subs: boolean[][];
  /** Lines: row index per reel for each line. Empty for ways. */
  lines: Int32Array[];
  bothWays: boolean;
  paySystem: GameConfig["paySystem"]["type"];
  spinMode: GameConfig["spin"]["mode"];
}

export interface ReelTable {
  symbols: Int32Array;
  cumulative: Float64Array;
  total: number;
}

export interface CompileOverrides {
  /** Different reel weights (e.g. for free spins). */
  weights?: ReelWeights;
  /** Paytable rows that replace the base rows for the same symbol. */
  paytable?: GameConfig["paytable"];
}

export function compileGame(config: GameConfig, overrides: CompileOverrides = {}): CompiledGame {
  const { reels, rows } = config.grid;
  const rowCounts = rowsOf(config);
  const cells = rowCounts.reduce((a, b) => a + b, 0);
  const symbols = config.symbols;
  const symbolIndex = new Map(symbols.map((s, i) => [s.id, i]));
  const n = symbols.length;

  const weights = overrides.weights ?? config.reels.weights;
  const reelTables = weights.map((w) => {
    const syms: number[] = [];
    const cum: number[] = [];
    let total = 0;
    symbols.forEach((s, i) => {
      const v = w[s.id] ?? 0;
      if (v > 0) {
        total += v;
        syms.push(i);
        cum.push(total);
      }
    });
    return { symbols: Int32Array.from(syms), cumulative: Float64Array.from(cum), total };
  });

  const paytable = new Map(config.paytable.map((e) => [e.symbolId, e]));
  for (const e of overrides.paytable ?? []) paytable.set(e.symbolId, e);

  const maxCount = Math.max(reels, cells);
  const pays = symbols.map(() => new Float64Array(maxCount + 1));
  const minPayCount = symbols.map(() => Infinity);
  for (const e of paytable.values()) {
    const si = symbolIndex.get(e.symbolId);
    if (si === undefined) continue;
    for (const [k, v] of Object.entries(e.pays)) {
      const c = Number(k);
      if (c <= maxCount && v > 0) {
        pays[si]![c] = v;
        minPayCount[si] = Math.min(minPayCount[si]!, c);
      }
    }
  }

  const isWild = symbols.map((s) => s.kind === "wild");
  const isScatter = symbols.map((s) => s.kind === "scatter");
  const subs = symbols.map((s) => {
    const row = new Array<boolean>(n).fill(false);
    if (s.kind !== "wild") return row;
    symbols.forEach((t, j) => {
      if (j === symbolIndex.get(s.id) || t.kind !== "regular") return;
      row[j] =
        s.substitutes === undefined || s.substitutes === "all" || s.substitutes.includes(t.id);
    });
    return row;
  });

  const ps = config.paySystem;
  return {
    config,
    reels,
    rows,
    rowsOf: rowCounts,
    cells,
    symbols,
    symbolIndex,
    reelTables,
    pays,
    minPayCount,
    isWild,
    isScatter,
    subs,
    lines: ps.type === "lines" ? ps.lines.map((l) => Int32Array.from(l)) : [],
    bothWays: ps.type === "lines" ? ps.bothWays : false,
    paySystem: ps.type,
    spinMode: config.spin.mode,
  };
}

/** Bet unit that paytable values multiply, for a given total bet. */
export function betUnit(game: CompiledGame, totalBet: number): number {
  const b = game.config.bet;
  switch (b.payBasis) {
    case "totalBet":
      return totalBet;
    case "virtualLineBet":
      return totalBet / b.virtualLines;
    case "lineBet":
      return game.paySystem === "lines" ? totalBet / game.lines.length : totalBet / b.virtualLines;
  }
}

/** Number of ways on a full grid (product of rows per reel) — shown in the UI for ways games. */
export function waysCount(game: Pick<CompiledGame, "rowsOf">): number {
  return game.rowsOf.reduce((a, b) => a * b, 1);
}
