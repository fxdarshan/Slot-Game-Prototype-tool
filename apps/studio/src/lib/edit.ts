import { rowsOf, type GameConfig, type Issue, type SymbolDef } from "@sgpt/schema";

/**
 * Editing helpers: each takes a draft config (already cloned) and keeps every related part
 * consistent, so artists can change one thing without breaking another.
 */

/** Change reels/rows, resizing weights and lines to match. */
export function resizeGrid(
  c: GameConfig,
  reels: number,
  rows: number,
  rowsPerReel?: number[],
): void {
  const old = c.grid.reels;
  c.grid = {
    reels,
    rows,
    ...(rowsPerReel
      ? { rowsPerReel: rowsPerReel.slice(0, reels).map((n) => Math.min(n, rows)) }
      : {}),
  };
  if (c.grid.rowsPerReel) while (c.grid.rowsPerReel.length < reels) c.grid.rowsPerReel.push(rows);
  const resizeWeights = (w: Record<string, number>[]) => {
    const out = w.slice(0, reels);
    while (out.length < reels) out.push({ ...(w[Math.min(old, w.length) - 1] ?? {}) });
    return out;
  };
  c.reels.weights = resizeWeights(c.reels.weights);
  for (const f of c.features) {
    const w = f.config.weights as Record<string, number>[] | undefined;
    if (Array.isArray(w)) f.config.weights = resizeWeights(w);
  }
  if (c.paySystem.type === "megaways" && c.paySystem.heightWeights) {
    const hw = resizeWeights(c.paySystem.heightWeights);
    c.paySystem.heightWeights = hw.map((w) => {
      const out: Record<string, number> = {};
      for (let h = 1; h <= rows; h++)
        if (w[String(h)] !== undefined) out[String(h)] = w[String(h)]!;
      return out;
    });
  }
  if (c.paySystem.type === "lines") {
    const counts = rowsOf(c);
    const changed =
      old !== reels || c.paySystem.lines.some((l) => l.some((r, i) => r >= (counts[i] ?? rows)));
    if (changed) c.paySystem.lines = generateLines(counts, c.paySystem.lines.length);
  }
}

/** A sensible set of paylines for any grid: straight rows, then Vs, zig-zags and steps. */
export function generateLines(counts: number[], want: number): number[][] {
  const reels = counts.length;
  const rows = Math.max(...counts);
  const clampTo = (line: number[]) => line.map((r, i) => Math.max(0, Math.min(r, counts[i]! - 1)));
  const key = (l: number[]) => l.join(",");
  const out: number[][] = [];
  const seen = new Set<string>();
  const add = (l: number[]) => {
    const c = clampTo(l);
    if (!seen.has(key(c)) && out.length < want) {
      seen.add(key(c));
      out.push(c);
    }
  };
  const mid = Math.floor((rows - 1) / 2);
  // Middle row first, then the others outwards.
  const order = [mid, ...Array.from({ length: rows }, (_, i) => i).filter((r) => r !== mid)];
  for (const r of order) add(Array(reels).fill(r));
  const half = (reels - 1) / 2;
  for (let top = 0; top < rows; top++) {
    for (let bottom = 0; bottom < rows; bottom++) {
      if (top === bottom) continue;
      // V shapes and inverted Vs
      add(
        Array.from({ length: reels }, (_, i) =>
          Math.round(top + ((bottom - top) * (half - Math.abs(i - half))) / Math.max(1, half)),
        ),
      );
    }
  }
  for (let a = 0; a < rows; a++) {
    for (let b = 0; b < rows; b++) {
      if (a === b) continue;
      add(Array.from({ length: reels }, (_, i) => (i % 2 === 0 ? a : b))); // zig-zag
      add(Array.from({ length: reels }, (_, i) => (i < reels / 2 ? a : b))); // step
      add(Array.from({ length: reels }, (_, i) => (i === 0 || i === reels - 1 ? a : b))); // U
    }
  }
  // Fill any remainder with seeded pseudo-random lines.
  let s = 12345;
  for (let guard = 0; out.length < want && guard < 5000; guard++) {
    add(
      Array.from({ length: reels }, () => {
        s = (s * 1103515245 + 12345) >>> 0;
        return s % rows;
      }),
    );
  }
  return out;
}

/** Rename a symbol everywhere it's referenced. */
export function renameSymbol(c: GameConfig, from: string, to: string): void {
  if (from === to) return;
  for (const s of c.symbols) {
    if (s.id === from) s.id = to;
    if (Array.isArray(s.substitutes))
      s.substitutes = s.substitutes.map((x) => (x === from ? to : x));
  }
  for (const e of c.paytable) if (e.symbolId === from) e.symbolId = to;
  const fix = (w: Record<string, number>) => {
    if (from in w) {
      w[to] = w[from]!;
      delete w[from];
    }
  };
  c.reels.weights.forEach(fix);
  for (const f of c.features) {
    for (const k of SYMBOL_FIELDS) if (f.config[k] === from) f.config[k] = to;
    for (const k of SYMBOL_LIST_FIELDS) {
      const v = f.config[k];
      if (Array.isArray(v)) f.config[k] = v.map((x) => (x === from ? to : x));
    }
    if (Array.isArray(f.config.weights))
      (f.config.weights as Record<string, number>[]).forEach(fix);
  }
}

/** Feature config fields that hold a symbol id (renamed with the symbol). */
const SYMBOL_FIELDS = ["symbol", "triggerSymbol", "cashSymbol", "collectSymbol"];
const SYMBOL_LIST_FIELDS = ["symbols"];

const PALETTE_LOW = ["#5B7CFA", "#3FA7E0", "#2FBFAE", "#6CC070", "#8C9EFF", "#4CC9F0"];
const PALETTE_HIGH = ["#F0544F", "#F2994A", "#E9C46A", "#C77DFF", "#FF7AB6", "#FB923C"];

export function nextSymbolId(c: GameConfig, tier: "low" | "high" | "special"): string {
  const prefix = tier === "low" ? "L" : tier === "high" ? "H" : "S";
  for (let i = 1; i < 100; i++)
    if (!c.symbols.some((s) => s.id === `${prefix}${i}`)) return `${prefix}${i}`;
  return `${prefix}${Date.now() % 1000}`;
}

/** Add a symbol with a paytable row and a weight on every reel. */
export function addSymbol(c: GameConfig, tier: "low" | "high"): SymbolDef {
  const id = nextSymbolId(c, tier);
  const count = c.symbols.filter((s) => s.tier === tier).length;
  const def: SymbolDef = {
    id,
    name: `${tier === "low" ? "Low" : "High"} ${id.slice(1)}`,
    tier,
    kind: "regular",
    placeholder: { shape: "box", color: (tier === "low" ? PALETTE_LOW : PALETTE_HIGH)[count % 6]! },
  };
  // Keep lows before highs before specials.
  const order = { low: 0, high: 1, special: 2 };
  const at = c.symbols.findIndex((s) => order[s.tier] > order[tier]);
  if (at === -1) c.symbols.push(def);
  else c.symbols.splice(at, 0, def);
  const pays: Record<string, number> = {};
  const reels = c.grid.reels;
  for (let n = 3; n <= reels; n++) pays[String(n)] = (tier === "low" ? 5 : 20) * (n - 2) * (n - 2);
  c.paytable.push({ symbolId: id, pays });
  for (const w of c.reels.weights) w[id] = tier === "low" ? 18 : 8;
  return def;
}

export type SpecialKind = "wild" | "scatter" | "multiplier" | "cash" | "jackpot" | "collect";

const SPECIALS: Record<
  SpecialKind,
  {
    id: string;
    name: string;
    shape: SymbolDef["placeholder"]["shape"];
    color: string;
    weight: number;
  }
> = {
  wild: { id: "WILD", name: "Wild", shape: "star", color: "#FFD43B", weight: 4 },
  scatter: { id: "SCAT", name: "Scatter", shape: "diamond", color: "#E64980", weight: 3 },
  multiplier: { id: "MULT", name: "Multiplier", shape: "circle", color: "#22D3EE", weight: 1.5 },
  cash: { id: "CASH", name: "Cash", shape: "hex", color: "#F59E0B", weight: 3 },
  jackpot: { id: "JP", name: "Jackpot", shape: "hex", color: "#EF4444", weight: 0.3 },
  collect: { id: "COLL", name: "Collect", shape: "circle", color: "#10B981", weight: 1 },
};

/** Add a special symbol with sensible weights (and pays, for scatters). */
export function addSpecial(c: GameConfig, kind: SpecialKind): SymbolDef {
  const d = SPECIALS[kind];
  const id = c.symbols.some((s) => s.id === d.id) ? nextSymbolId(c, "special") : d.id;
  const def: SymbolDef = {
    id,
    name: d.name,
    tier: "special",
    kind,
    ...(kind === "wild" ? { substitutes: "all" as const } : {}),
    placeholder: { shape: d.shape, color: d.color },
  };
  c.symbols.push(def);
  if (kind === "scatter") c.paytable.push({ symbolId: id, pays: { "3": 2, "4": 10, "5": 50 } });
  c.reels.weights.forEach(
    (w, r) => (w[id] = kind === "wild" ? (r > 0 && r < c.grid.reels - 1 ? d.weight : 0) : d.weight),
  );
  return def;
}

export function removeSymbol(c: GameConfig, id: string): void {
  c.symbols = c.symbols.filter((s) => s.id !== id);
  for (const s of c.symbols)
    if (Array.isArray(s.substitutes)) s.substitutes = s.substitutes.filter((x) => x !== id);
  c.paytable = c.paytable.filter((e) => e.symbolId !== id);
  for (const w of c.reels.weights) delete w[id];
  for (const f of c.features)
    if (Array.isArray(f.config.weights))
      for (const w of f.config.weights as Record<string, number>[]) delete w[id];
}

/** Volatility starting points: shift weight between low symbols and high symbols/wilds/scatters. */
export function applyVolatility(c: GameConfig, level: "low" | "medium" | "high"): void {
  const k = {
    low: { low: 1.2, high: 0.8, wild: 1.25, scat: 0.85 },
    medium: { low: 1, high: 1, wild: 1, scat: 1 },
    high: { low: 0.88, high: 1.15, wild: 0.8, scat: 1.3 },
  }[level];
  const byId = new Map(c.symbols.map((s) => [s.id, s]));
  for (const w of c.reels.weights) {
    for (const id of Object.keys(w)) {
      const s = byId.get(id);
      if (!s) continue;
      const f =
        s.kind === "wild"
          ? k.wild
          : s.kind === "scatter"
            ? k.scat
            : s.tier === "high"
              ? k.high
              : k.low;
      w[id] = Math.round(w[id]! * f * 10) / 10;
    }
  }
}

/** Which panel a config path belongs to (for issue badges). */
export function sectionOf(path: Issue["path"]): string {
  const [a, b] = path;
  if (a === "meta" || a === "bet") return "basics";
  if (a === "grid" || a === "paySystem") return "grid";
  if (a === "symbols") return "symbols";
  if (a === "paytable") return "paytable";
  if (a === "reels") return "maths";
  if (a === "spin") return "spin";
  if (a === "features" || a === "bonusHierarchy") return "features";
  if (a === "presentation") return b === "timing" ? "spin" : "look";
  return "basics";
}

export type PayType = GameConfig["paySystem"]["type"];

/** Cluster size bands used when a game switches to cluster pays. */
export const CLUSTER_BANDS = [5, 7, 9, 11, 13, 15];

/**
 * Switch the pay system and keep the rest of the game playable: bet basis, paytable columns
 * (counts for lines/ways, size bands for clusters) and grid rules (MegaWays needs one height).
 * Pays are rescaled roughly; tune them in the Paytable panel or the Maths panel.
 */
export function switchPaySystem(c: GameConfig, to: PayType): void {
  const from = c.paySystem.type;
  if (from === to) return;
  const regular = c.symbols.filter((s) => s.kind === "regular");
  const top = (id: string) => {
    const e = c.paytable.find((x) => x.symbolId === id);
    return e ? Math.max(0, ...Object.values(e.pays)) : 0;
  };
  const lowest = Math.max(0.0001, Math.min(...regular.map((s) => top(s.id) || Infinity)));
  // Relative value of each symbol, from its best pay today (1 = the cheapest symbol).
  const rel = new Map(regular.map((s) => [s.id, Math.max(1, (top(s.id) || lowest) / lowest)]));
  const isSpecial = (id: string) => c.symbols.find((s) => s.id === id)?.kind !== "regular";
  const keepSpecial = c.paytable.filter((e) => isSpecial(e.symbolId));

  if (to === "lines") {
    const counts = rowsOf(c);
    const want = c.grid.reels === 5 && c.grid.rows === 3 ? 20 : Math.min(25, c.grid.rows * 5);
    c.paySystem = { type: "lines", lines: generateLines(counts, want), bothWays: false };
    c.bet.payBasis = "lineBet";
  } else if (to === "ways") {
    c.paySystem = { type: "ways" };
    c.bet.payBasis = "virtualLineBet";
    c.bet.virtualLines = 25;
  } else if (to === "cluster") {
    c.paySystem = { type: "cluster" };
    c.bet.payBasis = "totalBet";
    if (c.grid.rowsPerReel) delete c.grid.rowsPerReel;
  } else {
    c.paySystem = { type: "megaways", minHeight: 2 };
    c.bet.payBasis = "virtualLineBet";
    c.bet.virtualLines = 20;
    if (c.grid.rowsPerReel) delete c.grid.rowsPerReel;
    if (c.grid.rows < 4) c.grid.rows = Math.max(c.grid.rows, 6);
  }

  // Rebuild regular-symbol pays when the columns change meaning (counts ↔ cluster sizes).
  const crossing =
    (from === "cluster") !== (to === "cluster") || to === "megaways" || from === "megaways";
  if (crossing) {
    const reels = c.grid.reels;
    c.paytable = [
      ...regular.map((s) => {
        const k = rel.get(s.id) ?? 1;
        const pays: Record<string, number> = {};
        if (to === "cluster") {
          const cells = rowsOf(c).reduce((a, b) => a + b, 0);
          CLUSTER_BANDS.filter((b) => b <= cells).forEach((b, i) => {
            pays[String(b)] = round2(0.25 * k * [1, 2, 4, 10, 25, 80][i]!);
          });
        } else {
          for (let n = 3; n <= reels; n++) {
            const base = to === "lines" ? [5, 15, 50, 150, 500, 1500] : [0.25, 0.6, 1.5, 4, 10, 30];
            pays[String(n)] = round2(base[n - 3]! * k);
          }
        }
        return { symbolId: s.id, pays };
      }),
      ...keepSpecial.filter((e) => {
        const sym = c.symbols.find((s) => s.id === e.symbolId);
        // Wilds don't pay on their own in ways, cluster or MegaWays games.
        return sym?.kind !== "wild" || to === "lines";
      }),
    ];
  } else if (to !== "lines") {
    c.paytable = c.paytable.filter(
      (e) => c.symbols.find((s) => s.id === e.symbolId)?.kind !== "wild",
    );
  }
}

const round2 = (x: number) => Math.round(x * 100) / 100;
