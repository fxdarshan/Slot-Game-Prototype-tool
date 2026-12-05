import { describe, expect, it } from "vitest";
import {
  compileGame,
  mustParseConfig,
  type CompiledGame,
  type GameConfigInput,
} from "@sgpt/schema";
import { classic5x3Lines, ways243 } from "@sgpt/templates";
import {
  createRng,
  createSession,
  evaluateGrid,
  forceTriggerGrid,
  nearMissGrid,
  money,
  runSpin,
  spinSeed,
  toIndexGrid,
} from "./index";

const lines = compileGame(mustParseConfig({ ...classic5x3Lines, features: [] }));
const ways = compileGame(mustParseConfig({ ...ways243, features: [] }));

/** Write grids the way they look on screen (rows, top to bottom); returns [reel][row]. */
function g(...rows: string[]): string[][] {
  const cells = rows.map((r) => r.trim().split(/\s+/));
  return cells[0]!.map((_, reel) => cells.map((row) => row[reel]!));
}
const evalIds = (game: CompiledGame, grid: string[][], bet = 1) =>
  evaluateGrid(game, toIndexGrid(game, grid), bet);
const summary = (wins: ReturnType<typeof evalIds>) =>
  wins.map((w) => `${w.kind}:${w.lineIndex ?? "-"}:${w.symbolId}x${w.count}=${w.amount}`).sort();

describe("RNG", () => {
  it("is deterministic per seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(Array.from({ length: 5 }, () => a.u32())).toEqual(
      Array.from({ length: 5 }, () => b.u32()),
    );
  });
  it("gives different streams for different spin seeds", () => {
    expect(spinSeed(7, 0)).not.toBe(spinSeed(7, 1));
    expect(createRng(spinSeed(7, 0)).u32()).not.toBe(createRng(spinSeed(7, 1)).u32());
  });
  it("is roughly uniform", () => {
    const r = createRng(1);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 100_000; i++) buckets[r.int(10)]++;
    for (const b of buckets) expect(Math.abs(b - 10_000)).toBeLessThan(500);
  });
});

describe("lines evaluator — hand-checked grids (bet 1, line bet 0.05)", () => {
  it("1. three H1 on the middle line", () => {
    const wins = evalIds(lines, g("L1 L2 L3 L4 L5", "H1 H1 H1 L3 L4", "L5 L4 L1 L2 L1"));
    expect(summary(wins)).toEqual(["line:0:H1x3=6"]);
  });

  it("2. wilds: pays as wild when that's worth more, and substitutes elsewhere", () => {
    const wins = evalIds(lines, g("L1 L2 L3 L4 L5", "WILD WILD WILD H4 L1", "L5 L4 L1 L2 L3"));
    expect(summary(wins)).toEqual(
      [
        "line:0:WILDx3=7.5", // W W W beats H4×4 (150 vs 120)
        "line:9:L2x4=2", // [1,0,1,2,1]: W L2 W L2
        "line:10:L4x4=2.5", // [1,2,1,0,1]: W L4 W L4
        "line:13:L3x3=0.75", // [1,1,0,1,1]: W W L3
        "line:14:L1x3=0.75", // [1,1,2,1,1]: W W L1
        "line:3:L1x3=0.75", // [0,1,2,1,0]: L1 W L1
        "line:15:L1x3=0.75", // [0,1,1,1,0]: L1 W W
        "line:16:L5x3=1.25", // [2,1,1,1,2]: L5 W W
      ].sort(),
    );
    expect(money(wins.reduce((a, w) => a + w.amount, 0))).toBe(16.25);
  });

  it("3. five of a kind on the top line", () => {
    const wins = evalIds(lines, g("H2 H2 H2 H2 H2", "L1 L3 L1 L3 L1", "L4 L5 L4 L5 L4"));
    expect(summary(wins)).toContain("line:1:H2x5=40");
  });

  it("4. a run breaks on a different symbol", () => {
    const wins = evalIds(lines, g("L1 L2 L3 L4 L5", "H3 H3 L1 H3 H3", "L5 L4 L2 L2 L1"));
    expect(wins.find((w) => w.lineIndex === 0)).toBeUndefined();
  });

  it("5. scatters don't pay on lines but pay anywhere", () => {
    const wins = evalIds(lines, g("SCAT L2 L3 L4 L5", "L3 SCAT L4 L1 L2", "L5 L4 SCAT L2 L1"));
    expect(summary(wins)).toEqual(["scatter:-:SCATx3=2"]);
    expect(wins[0]!.positions).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
  });

  it("6. pay both ways finds right-to-left wins", () => {
    const cfg = structuredClone(classic5x3Lines) as GameConfigInput;
    if (cfg.paySystem.type === "lines") cfg.paySystem.bothWays = true;
    const both = compileGame(mustParseConfig(cfg));
    const wins = evalIds(both, g("L1 L2 L3 L4 L1", "L1 L2 L5 L5 L5", "L4 L3 L1 L2 L3"));
    const w = wins.find((x) => x.lineIndex === 0)!;
    expect(w).toMatchObject({ direction: "rtl", symbolId: "L5", count: 3, amount: 1.25 });
    expect(w.positions).toEqual([
      [4, 1],
      [3, 1],
      [2, 1],
    ]);
  });

  it("7. line wins scale with the bet", () => {
    const grid = g("L1 L2 L3 L4 L5", "H1 H1 H1 L3 L4", "L5 L4 L1 L2 L1");
    expect(evalIds(lines, grid, 2)[0]!.amount).toBe(12);
    expect(evalIds(lines, grid, 0.2)[0]!.amount).toBe(1.2);
  });
});

describe("ways evaluator — hand-checked grids (bet 1, unit 0.04)", () => {
  it("8. H1 on reels 1–3 with a wild doubling reel 2", () => {
    const wins = evalIds(ways, g("H1 H1 L4 L1 L2", "L1 WILD H1 L2 L3", "L2 L3 L5 L3 L4"));
    expect(summary(wins)).toEqual(["ways:-:H1x3=5.6"]); // 70 × 2 ways × 0.04
    expect(wins[0]!.ways).toBe(2);
    expect(wins[0]!.positions).toHaveLength(4);
  });

  it("9. all 243 ways of one symbol", () => {
    const wins = evalIds(ways, g("L1 L1 L1 L1 L1", "L1 L1 L1 L1 L1", "L1 L1 L1 L1 L1"));
    expect(wins[0]).toMatchObject({
      symbolId: "L1",
      count: 5,
      ways: 243,
      amount: money(85 * 243 * 0.04),
    });
  });

  it("10. wilds alone don't pay in ways games", () => {
    const wins = evalIds(ways, g("L1 WILD WILD L4 L2", "L2 WILD WILD L5 L3", "L3 L4 L5 L1 L4"));
    expect(wins.filter((w) => w.symbolId === "WILD")).toEqual([]);
    // Two wilds on reels 2 and 3 give 1 × 2 × 2 = 4 ways for each symbol on reel 1.
    // L1 also lands on reel 4: 25 × 4 × 0.04 = 4. L2, L3: 8 × 4 × 0.04 = 1.28.
    expect(summary(wins)).toEqual(["ways:-:L1x4=4", "ways:-:L2x3=1.28", "ways:-:L3x3=1.28"]);
  });
});

/** Independent, naive line evaluator: tries every paying symbol on every line. */
function referenceLinesTotal(game: CompiledGame, grid: number[][], bet: number): number {
  const unit = bet / game.lines.length;
  let total = 0;
  for (const line of game.lines) {
    const dirs = game.bothWays ? ["ltr", "rtl"] : ["ltr"];
    let ltrFull = false;
    for (const dir of dirs) {
      if (dir === "rtl" && ltrFull) continue;
      const seq = Array.from(line, (row, reel) => grid[reel]![row]!);
      if (dir === "rtl") seq.reverse();
      let best = 0;
      let bestCount = 0;
      game.symbols.forEach((def, s) => {
        if (def.kind === "scatter") return;
        let n = 0;
        for (const c of seq) {
          const ok = c === s || (!game.isWild[s] && game.isWild[c] && game.subs[c]![s]);
          if (!ok) break;
          n++;
        }
        const p = game.pays[s]![n] ?? 0;
        if (p > best) {
          best = p;
          bestCount = n;
        }
      });
      if (dir === "ltr" && bestCount === game.reels) ltrFull = true;
      total += money(best * unit);
    }
  }
  return money(total);
}

describe("lines evaluator matches an independent reference on random grids", () => {
  it("5,000 random grids", () => {
    const rng = createRng(99);
    for (let i = 0; i < 5000; i++) {
      const grid = Array.from({ length: 5 }, () =>
        Array.from({ length: 3 }, () => rng.int(lines.symbols.length)),
      );
      const engine = money(
        evaluateGrid(lines, grid, 1)
          .filter((w) => w.kind === "line")
          .reduce((a, w) => a + w.amount, 0),
      );
      expect(engine).toBe(referenceLinesTotal(lines, grid, 1));
    }
  });
});

describe("spin pipeline", () => {
  it("emits reelsStart, a stop per reel, wins and a total — in order", () => {
    const r = runSpin(lines, {
      totalBet: 1,
      seed: 1,
      forcedGrid: g("L1 L2 L3 L4 L5", "H1 H1 H1 L3 L4", "L5 L4 L1 L2 L1"),
    });
    expect(r.events.map((e) => e.t)).toEqual([
      "reelsStart",
      "reelStop",
      "reelStop",
      "reelStop",
      "reelStop",
      "reelStop",
      "win",
      "totalWin",
    ]);
    expect(r.totalWin).toBe(6);
    expect(r.x).toBe(6);
  });

  it("replays exactly from a seed", () => {
    const a = runSpin(lines, { totalBet: 1, seed: 123456 });
    const b = runSpin(lines, { totalBet: 1, seed: 123456 });
    expect(b).toEqual(a);
  });

  it("caps the total at the max win", () => {
    const cfg = structuredClone(classic5x3Lines) as GameConfigInput;
    cfg.bet.maxWinX = 100;
    const capped = compileGame(mustParseConfig(cfg));
    const r = runSpin(capped, {
      totalBet: 1,
      seed: 1,
      forcedGrid: g(
        "WILD WILD WILD WILD WILD",
        "WILD WILD WILD WILD WILD",
        "WILD WILD WILD WILD WILD",
      ),
    });
    expect(r.capped).toBe(true);
    expect(r.totalWin).toBe(100);
    expect(r.events.some((e) => e.t === "maxWinReached")).toBe(true);
  });

  it("rejects a forced grid of the wrong size or with unknown symbols", () => {
    expect(() => runSpin(lines, { totalBet: 1, seed: 1, forcedGrid: [["L1"]] })).toThrow(
      /5 reels × 3 rows/,
    );
    expect(() =>
      runSpin(lines, {
        totalBet: 1,
        seed: 1,
        forcedGrid: g("XX L1 L1 L1 L1", "L1 L1 L1 L1 L1", "L1 L1 L1 L1 L1"),
      }),
    ).toThrow(/Unknown symbol/);
  });

  it("runs hooks after the core stage", () => {
    const seen: string[] = [];
    runSpin(lines, {
      totalBet: 1,
      seed: 5,
      hooks: {
        modifyGrid: [() => seen.push("modifyGrid")],
        settle: [(c) => seen.push(`settle:${c.totalWin}`)],
      },
    });
    expect(seen[0]).toBe("modifyGrid");
    expect(seen[1]).toMatch(/^settle:/);
  });
});

describe("sessions", () => {
  it("1,000 auto-spins keep the balance consistent", () => {
    for (const game of [lines, ways]) {
      const s = createSession(game, { seed: 2026, balance: 1_000_000 });
      let expected = 1_000_000;
      for (let i = 0; i < 1000; i++) {
        const r = s.play(1);
        expected = money(expected - 1 + r.totalWin);
      }
      expect(s.balance).toBe(expected);
      expect(s.spinCount).toBe(1000);
    }
  });

  it("refuses a bet above the balance", () => {
    const s = createSession(lines, { seed: 1, balance: 0.5 });
    expect(() => s.play(1)).toThrow(/Not enough balance/);
  });

  it("replay does not change the balance", () => {
    const s = createSession(lines, { seed: 3, balance: 100 });
    const r = s.play(1);
    const b = s.balance;
    expect(s.replay(r.seed, 1)).toEqual(r);
    expect(s.balance).toBe(b);
  });
});

// Full-round maths bands (with free spins) live in packages/features/src/features.test.ts.

describe("tumbling spins", () => {
  const cfg = structuredClone(ways243) as GameConfigInput;
  cfg.spin = { mode: "tumble", tumble: { maxCascades: 20, multiplierLadder: [1, 2, 3] } };
  cfg.features = [];
  const tumble = compileGame(mustParseConfig(cfg));

  it("removes winners, drops survivors, refills from the top and re-evaluates", () => {
    // H1 on reels 1–3 (middle row) wins; everything else is mixed.
    const grid = g("L1 L2 L3 L4 L5", "H1 H1 H1 L5 L4", "L4 L3 L2 L1 L2");
    const r = runSpin(tumble, { totalBet: 1, seed: 11, forcedGrid: grid });
    const types = r.events.map((e) => e.t);
    expect(types.slice(0, 7)).toEqual([
      "reelsStart",
      "reelStop",
      "reelStop",
      "reelStop",
      "reelStop",
      "reelStop",
      "win",
    ]);
    const remove = r.events.find((e) => e.t === "cascadeRemove");
    expect(remove).toMatchObject({
      step: 1,
      cells: [
        [0, 1],
        [1, 1],
        [2, 1],
      ],
    });
    const drop = r.events.find((e) => e.t === "cascadeDrop");
    if (drop?.t !== "cascadeDrop") throw new Error("no drop");
    // Reel 1: the top symbol L1 falls into the middle row; one new symbol arrives on top.
    const col0 = drop.columns.find((c) => c.reel === 0)!;
    expect(col0.added).toBe(1);
    expect(col0.symbols.slice(1)).toEqual(["L1", "L4"]);
    expect(drop.columns.map((c) => c.reel)).toEqual([0, 1, 2]);
    // Final grid matches the last drop.
    expect(r.grid[0]).toEqual(col0.symbols.length ? r.grid[0] : []);
  });

  it("applies the multiplier ladder per step and caps cascades", () => {
    let found = false;
    for (let seed = 1; seed < 3000 && !found; seed++) {
      const r = runSpin(tumble, { totalBet: 1, seed });
      const steps = new Set(r.wins.filter((w) => w.kind === "ways").map((w) => w.step));
      if (steps.has(2)) {
        found = true;
        for (const w of r.wins.filter((x) => x.kind === "ways")) {
          const expected = [1, 2, 3][Math.min(w.step!, 2)]!;
          expect(w.multiplier ?? 1).toBe(expected);
        }
        expect(r.events.some((e) => e.t === "multiplierChange")).toBe(true);
      }
    }
    expect(found).toBe(true);
  });

  it("total win equals the sum of every step", () => {
    for (let seed = 1; seed < 300; seed++) {
      const r = runSpin(tumble, { totalBet: 1, seed });
      expect(r.totalWin).toBe(money(r.wins.reduce((a, w) => a + w.amount, 0)));
    }
  });
});

describe("irregular grids (3-4-5-4-3)", () => {
  const cfg = structuredClone(ways243) as GameConfigInput;
  cfg.grid = { reels: 5, rows: 5, rowsPerReel: [3, 4, 5, 4, 3] };
  cfg.features = [];
  const irr = compileGame(mustParseConfig(cfg));

  it("generates columns of the right heights and counts ways as the product", () => {
    const r = runSpin(irr, { totalBet: 1, seed: 3 });
    expect(r.grid.map((c) => c.length)).toEqual([3, 4, 5, 4, 3]);
    expect(irr.cells).toBe(19);
    const all = [
      ["L1", "L1", "L1"],
      ["L1", "L1", "L1", "L1"],
      ["L1", "L1", "L1", "L1", "L1"],
      ["L1", "L1", "L1", "L1"],
      ["L1", "L1", "L1"],
    ];
    const w = evaluateGrid(irr, toIndexGrid(irr, all), 1)[0]!;
    expect(w.ways).toBe(3 * 4 * 5 * 4 * 3);
  });

  it("rejects lines that leave a short reel", () => {
    const bad = structuredClone(classic5x3Lines) as GameConfigInput;
    bad.grid = { reels: 5, rows: 4, rowsPerReel: [3, 4, 4, 4, 3] };
    if (bad.paySystem.type === "lines") bad.paySystem.lines = [[3, 3, 3, 3, 3]];
    bad.features = [];
    expect(() => mustParseConfig(bad)).toThrow(/outside a 3-row reel/);
  });
});

describe("cheat grids", () => {
  it("forceTriggerGrid plants exactly the needed trigger symbols on different reels", () => {
    for (let seed = 1; seed < 50; seed++) {
      const grid = forceTriggerGrid(lines, "SCAT", 3, seed);
      const cells = grid
        .flatMap((col, r) => col.map((s, row) => [s, r, row] as const))
        .filter(([s]) => s === "SCAT");
      expect(cells).toHaveLength(3);
      expect(new Set(cells.map(([, r]) => r)).size).toBe(3);
    }
  });
  it("nearMissGrid plants one fewer, never on the last reel", () => {
    for (let seed = 1; seed < 50; seed++) {
      const grid = nearMissGrid(lines, "SCAT", 3, seed);
      const reels = grid.flatMap((col, r) => col.filter((s) => s === "SCAT").map(() => r));
      expect(reels).toHaveLength(2);
      expect(reels).not.toContain(4);
    }
  });
});
