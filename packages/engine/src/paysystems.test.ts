import { describe, expect, it } from "vitest";
import { averageWays, compileGame, mustParseConfig, type GameConfigInput } from "@sgpt/schema";
import { cluster7x7, megaways6 } from "@sgpt/templates";
import { evaluateGrid, runSpin, spinSeed, toIndexGrid, type Win } from "./index";

/** Grids as they look on screen (rows, top to bottom); returns [reel][row]. */
function g(...rows: string[]): string[][] {
  const cells = rows.map((r) => r.trim().split(/\s+/));
  return cells[0]!.map((_, reel) => cells.map((row) => row[reel]!));
}

// A small 5×5 cluster game with easy numbers: pays ×1 for 5–6, ×2 for 7+ (total bet basis).
const clusterCfg: GameConfigInput = {
  ...cluster7x7,
  features: [],
  grid: { reels: 5, rows: 5 },
  reels: {
    mode: "weights",
    weights: Array.from({ length: 5 }, () => ({ L1: 1, L2: 1, H1: 1, WILD: 1, SCAT: 1 })),
  },
  paytable: [
    { symbolId: "L1", pays: { "5": 1, "7": 2 } },
    { symbolId: "L2", pays: { "5": 1, "7": 2 } },
    { symbolId: "H1", pays: { "5": 10 } },
    { symbolId: "SCAT", pays: { "3": 1 } },
  ],
  spin: { mode: "normal" },
};
const cl = compileGame(mustParseConfig(clusterCfg));
const evalC = (grid: string[][]) =>
  evaluateGrid(cl, toIndexGrid(cl, grid), 1).filter((w) => w.kind === "cluster");
const sizes = (wins: Win[]) => wins.map((w) => `${w.symbolId}:${w.count}`).sort();

describe("cluster evaluator (4-way flood fill)", () => {
  it("pays a group of 5 touching symbols, not diagonals", () => {
    const wins = evalC(
      g("L1 L1 L1 L2 H1", "L1 L2 H1 L2 L2", "L1 H1 L2 H1 L2", "H1 L2 H1 L1 H1", "L2 H1 L1 H1 L1"),
    );
    // L1 group: (0,0)(1,0)(2,0)(0,1)(0,2) = 5. Diagonal L1s don't join.
    expect(sizes(wins)).toEqual(["L1:5"]);
    expect(wins[0]!.amount).toBe(1);
  });

  it("uses size bands: 6 pays the 5 value, 7 pays the 7 value", () => {
    const six = evalC(
      g("L1 L1 L1 L1 L1", "L1 H1 L2 H1 L2", "H1 L2 H1 L2 H1", "L2 H1 L2 H1 L2", "H1 L2 H1 L2 H1"),
    );
    expect(sizes(six)).toEqual(["L1:6"]);
    expect(six[0]!.amount).toBe(1);
    const seven = evalC(
      g("L1 L1 L1 L1 L1", "L1 H1 L2 H1 L1", "H1 L2 H1 L2 H1", "L2 H1 L2 H1 L2", "H1 L2 H1 L2 H1"),
    );
    expect(sizes(seven)).toEqual(["L1:7"]);
    expect(seven[0]!.amount).toBe(2);
  });

  it("wilds join groups, and one wild can join two different groups", () => {
    const wins = evalC(
      g("L1 L1 WILD L2 L2", "L1 L1 H1 L2 L2", "H1 L2 H1 L1 H1", "L2 H1 L2 H1 L2", "H1 L2 H1 L2 H1"),
    );
    // L1: 4 + wild = 5; L2: 4 + the same wild = 5.
    expect(sizes(wins)).toEqual(["L1:5", "L2:5"]);
  });

  it("wilds alone never pay", () => {
    // A row of wilds with only non-paying symbols around it.
    const wins = evalC(
      g(
        "WILD WILD WILD WILD WILD",
        "SCAT SCAT SCAT SCAT SCAT",
        "H1 L2 H1 L2 H1",
        "L2 H1 L2 H1 L2",
        "H1 L2 H1 L2 H1",
      ),
    );
    expect(wins).toEqual([]);
  });

  it("two separate groups of the same symbol pay separately", () => {
    const wins = evalC(
      g("L1 L1 L1 H1 L1", "L1 L1 H1 L2 L1", "H1 L2 H1 L1 L1", "L2 H1 L2 L1 L1", "H1 L2 H1 L2 H1"),
    );
    expect(sizes(wins)).toEqual(["L1:5", "L1:6"]);
  });

  it("6 scatters pay the 3-scatter value (scatter pays are bands too)", () => {
    const grid = g(
      "SCAT SCAT SCAT L1 L2",
      "SCAT SCAT SCAT L2 L1",
      "L1 L2 H1 L1 L2",
      "L2 L1 L2 H1 L1",
      "H1 L2 L1 L2 H1",
    );
    const sc = evaluateGrid(cl, toIndexGrid(cl, grid), 1).filter((w) => w.kind === "scatter");
    expect(sc).toHaveLength(1);
    expect(sc[0]!.count).toBe(6);
    expect(sc[0]!.amount).toBe(1);
  });

  it("matches an independent brute-force reference on random grids", () => {
    const game = compileGame(mustParseConfig({ ...cluster7x7, features: [] }));
    for (let i = 0; i < 300; i++) {
      const r = runSpin(game, { totalBet: 1, seed: spinSeed(99, i) });
      // First-landing grid comes from the reelStop events.
      const grid = r.events
        .filter((e) => e.t === "reelStop")
        .map((e) => (e as { symbols: string[] }).symbols);
      const got = evaluateGrid(game, toIndexGrid(game, grid), 1).filter(
        (w) => w.kind === "cluster",
      );
      expect(sizes(got)).toEqual(sizes(reference(game.config.symbols, grid, game)));
    }
  });
});

/** Slow, obviously-correct reference: BFS over cell keys, wild-aware. */
function reference(
  symbols: { id: string; kind: string }[],
  grid: string[][],
  game: ReturnType<typeof compileGame>,
): Win[] {
  const out: Win[] = [];
  const isWild = (id: string) => symbols.find((s) => s.id === id)?.kind === "wild";
  for (const s of symbols) {
    if (s.kind !== "regular") continue;
    const si = game.symbolIndex.get(s.id)!;
    if (game.minPayCount[si] === Infinity) continue;
    const used = new Set<string>();
    grid.forEach((col, r) =>
      col.forEach((id, y) => {
        const k0 = `${r},${y}`;
        if (id !== s.id || used.has(k0)) return;
        const group = new Set([k0]);
        const queue = [[r, y]];
        while (queue.length) {
          const [a, b] = queue.shift()!;
          for (const [na, nb] of [
            [a! + 1, b!],
            [a! - 1, b!],
            [a!, b! + 1],
            [a!, b! - 1],
          ]) {
            const v = grid[na!]?.[nb!];
            const k = `${na},${nb}`;
            if (v === undefined || group.has(k)) continue;
            if (v === s.id || isWild(v)) {
              group.add(k);
              queue.push([na!, nb!]);
            }
          }
        }
        for (const k of group)
          if (grid[+k.split(",")[0]!]![+k.split(",")[1]!] === s.id) used.add(k);
        const payX = game.pays[si]![Math.min(group.size, game.pays[si]!.length - 1)] ?? 0;
        if (payX > 0)
          out.push({
            kind: "cluster",
            symbolId: s.id,
            count: group.size,
            positions: [],
            payX,
            amount: 0,
          });
      }),
    );
  }
  return out;
}

describe("MegaWays", () => {
  const mw = compileGame(mustParseConfig({ ...megaways6, features: [] }));

  it("every reel lands with a height between the smallest and the tallest", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const r = runSpin(mw, { totalBet: 1, seed: spinSeed(5, i) });
      const first = r.events
        .filter((e) => e.t === "reelStop")
        .map((e) => (e as { symbols: string[] }).symbols);
      for (const col of first) {
        expect(col.length).toBeGreaterThanOrEqual(2);
        expect(col.length).toBeLessThanOrEqual(7);
        seen.add(col.length);
      }
    }
    expect([...seen].sort()).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it("ways are the product of the heights on matching reels", () => {
    const grid = [
      ["H1", "L1"],
      ["L2", "H1", "H1"],
      ["H1", "L3", "L4", "L5"],
      ["L1", "L2"],
      ["L3", "L4", "L5"],
      ["L1", "L2", "L3", "L4", "L5", "L1", "L2"],
    ];
    const w = evaluateGrid(mw, toIndexGrid(mw, grid), 1).find((x) => x.symbolId === "H1")!;
    expect(w.count).toBe(3);
    expect(w.ways).toBe(1 * 2 * 1);
  });

  it("height odds shape the heights that land", () => {
    const tall = compileGame(
      mustParseConfig({
        ...megaways6,
        features: [],
        paySystem: {
          type: "megaways",
          minHeight: 2,
          heightWeights: Array.from({ length: 6 }, () => ({ "7": 1 })),
        },
      }),
    );
    const r = runSpin(tall, { totalBet: 1, seed: 3 });
    expect(r.grid.every((c) => c.length === 7)).toBe(true);
    expect(averageWays(tall)).toBe(117649);
  });

  it("forced grids may use any height in range, but not outside it", () => {
    expect(() =>
      toIndexGrid(mw, [
        ["L1"],
        ["L1", "L2"],
        ["L1", "L2"],
        ["L1", "L2"],
        ["L1", "L2"],
        ["L1", "L2"],
      ]),
    ).toThrow(/2–7 rows/);
    expect(() =>
      toIndexGrid(
        mw,
        Array.from({ length: 6 }, () => ["L1", "L2", "L3"]),
      ),
    ).not.toThrow();
  });

  it("tumbles keep each reel's height", () => {
    for (let i = 0; i < 200; i++) {
      const r = runSpin(mw, { totalBet: 1, seed: spinSeed(8, i) });
      const first = r.events
        .filter((e) => e.t === "reelStop")
        .map((e) => (e as { symbols: string[] }).symbols.length);
      expect(r.grid.map((c) => c.length)).toEqual(first);
    }
  });
});
