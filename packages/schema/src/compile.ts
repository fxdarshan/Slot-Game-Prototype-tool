import type { GameConfig, SymbolDef } from "./config";

/**
 * CompiledGame: precomputed lookups so the engine never reads the raw config while spinning
 * (architecture.md §6.2). Symbols are referred to by index everywhere in the engine.
 */
export interface CompiledGame {
  config: GameConfig;
  reels: number;
  rows: number;
  symbols: SymbolDef[];
  symbolIndex: Map<string, number>;
  /** Per reel: symbol indexes with weight > 0 and their cumulative weights. */
  reelTables: { symbols: Int32Array; cumulative: Float64Array; total: number }[];
  /** pays[symbol][count] = multiple of the bet unit (0 = no pay). Length per symbol = maxCount + 1. */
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
}

export function compileGame(config: GameConfig): CompiledGame {
  const { reels, rows } = config.grid;
  const symbols = config.symbols;
  const symbolIndex = new Map(symbols.map((s, i) => [s.id, i]));
  const n = symbols.length;

  const reelTables = config.reels.weights.map((w) => {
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

  const maxCount = Math.max(reels, reels * rows);
  const pays = symbols.map(() => new Float64Array(maxCount + 1));
  const minPayCount = symbols.map(() => Infinity);
  for (const e of config.paytable) {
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

/** Number of ways on a full grid (rows ^ reels) — shown in the UI for ways games. */
export function waysCount(game: CompiledGame): number {
  return game.rows ** game.reels;
}
