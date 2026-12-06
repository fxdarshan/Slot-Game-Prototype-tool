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
  /** MegaWays: per reel, the possible heights and their odds. Undefined for fixed grids. */
  heightTables?: ReelTable[];
  /** Smallest number of symbols a reel can land with (MegaWays), else the reel's rows. */
  minRowsOf: number[];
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
  const cluster = config.paySystem.type === "cluster";
  for (const e of paytable.values()) {
    const si = symbolIndex.get(e.symbolId);
    if (si === undefined) continue;
    const isScatter = symbols[si]!.kind === "scatter";
    const entries = Object.entries(e.pays)
      .map(([k, v]) => [Number(k), v] as const)
      .filter(([c, v]) => c <= maxCount && v > 0)
      .sort((a, b) => a[0] - b[0]);
    for (const [c, v] of entries) {
      pays[si]![c] = v;
      minPayCount[si] = Math.min(minPayCount[si]!, c);
    }
    // Cluster and scatter pays are bands: each count pays the value of the largest key at or
    // below it (6 scatters pay the "5" value when there's no "6").
    if ((cluster || isScatter) && entries.length) {
      let cur = 0;
      for (let c = entries[0]![0]; c <= maxCount; c++) {
        const hit = entries.find(([k]) => k === c);
        if (hit) cur = hit[1];
        pays[si]![c] = cur;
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
  let heightTables: ReelTable[] | undefined;
  let minRowsOf = rowCounts.slice();
  if (ps.type === "megaways") {
    const lo = Math.min(ps.minHeight, rows);
    minRowsOf = rowCounts.map(() => lo);
    heightTables = rowCounts.map((_, r) => {
      const w = ps.heightWeights?.[r];
      const hs: number[] = [];
      const cum: number[] = [];
      let total = 0;
      for (let h = lo; h <= rows; h++) {
        const v = w ? (w[String(h)] ?? 0) : 1;
        if (v > 0) {
          total += v;
          hs.push(h);
          cum.push(total);
        }
      }
      if (total === 0) {
        hs.push(rows);
        cum.push(1);
        total = 1;
      }
      return { symbols: Int32Array.from(hs), cumulative: Float64Array.from(cum), total };
    });
  }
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
    heightTables,
    minRowsOf,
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

/** Average ways per spin for a MegaWays game (product of each reel's average height). */
export function averageWays(game: Pick<CompiledGame, "rowsOf" | "heightTables">): number {
  if (!game.heightTables) return waysCount(game);
  return game.heightTables.reduce((acc, t) => {
    let prev = 0;
    let mean = 0;
    t.symbols.forEach((h, i) => {
      mean += (h * (t.cumulative[i]! - prev)) / t.total;
      prev = t.cumulative[i]!;
    });
    return acc * mean;
  }, 1);
}

/** Number of ways on a full grid (product of rows per reel) — shown in the UI for ways games. */
export function waysCount(game: Pick<CompiledGame, "rowsOf">): number {
  return game.rowsOf.reduce((a, b) => a * b, 1);
}
