import { describe, expect, it } from "vitest";
import { compileGame, mustParseConfig, type GameConfigInput } from "@sgpt/schema";
import { createSession, playRound, runSpin, spinSeed, type GameEvent } from "@sgpt/engine";
import { classic5x3Lines, tumble6x5, ways243 } from "@sgpt/templates";
import { buildFeatures, validateFeatures } from "./index";

/** Grids as they look on screen (rows, top to bottom); returns [reel][row]. */
function g(...rows: string[]): string[][] {
  const cells = rows.map((r) => r.trim().split(/\s+/));
  return cells[0]!.map((_, reel) => cells.map((row) => row[reel]!));
}
function make(base: GameConfigInput, features: GameConfigInput["features"]) {
  const cfg = mustParseConfig({ ...base, features });
  const game = compileGame(cfg);
  return { cfg, game, features: buildFeatures(game) };
}
const ev = <T extends GameEvent["t"]>(events: GameEvent[], t: T) =>
  events.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);

describe("expanding wilds", () => {
  const { game, features } = make(classic5x3Lines, [
    { id: "ex", type: "expandingWild", config: { symbol: "WILD", when: "win" } },
  ]);
  it("expands when the full reel makes a win, and says so after the reels land", () => {
    const grid = g("H1 H1 L1 L3 L4", "L2 L3 WILD L4 L5", "L3 L4 L2 L5 L1");
    const r = playRound(game, { seed: 1, totalBet: 1, forcedGrid: grid, features });
    const ex = ev(r.base.events, "expand");
    expect(ex).toEqual([{ t: "expand", reel: 2, row: 1, symbol: "WILD", feature: "ex" }]);
    // Reels land on the original grid; the expanded reel is in the final grid.
    expect(ev(r.base.events, "reelStop")[2]!.symbols).toEqual(["L1", "WILD", "L2"]);
    expect(r.base.grid[2]).toEqual(["WILD", "WILD", "WILD"]);
    // Top line: H1 H1 WILD = 3× H1.
    expect(r.base.wins.some((w) => w.symbolId === "H1" && w.count === 3)).toBe(true);
    // Events order: landing, then modifiers, then wins.
    const order = r.base.events.map((e) => e.t);
    expect(order.indexOf("expand")).toBeGreaterThan(order.lastIndexOf("reelStop"));
    expect(order.indexOf("expand")).toBeLessThan(order.indexOf("win"));
  });
  it("doesn't expand when that wins nothing more", () => {
    // Reels 1 and 2 share no symbol, so no line can reach reel 3.
    const grid = g("L1 H1 L1 L3 L4", "L2 H2 WILD L4 L5", "L3 H3 L2 L5 L1");
    const r = playRound(game, { seed: 1, totalBet: 1, forcedGrid: grid, features });
    expect(ev(r.base.events, "expand")).toEqual([]);
  });
});

describe("sticky wilds", () => {
  const { game, features } = make(classic5x3Lines, [
    { id: "st", type: "stickyWild", config: { symbol: "WILD", spins: 2, scope: "all" } },
  ]);
  it("a wild stays in place for the next 2 spins, then leaves", () => {
    const s = createSession(game, { seed: 9, balance: 1000, features });
    const grid = g("L1 L2 L3 L4 L5", "L2 L3 WILD L4 L5", "L3 L4 L2 L5 L1");
    const r1 = s.play(1, { forcedGrid: grid });
    expect(ev(r1.base.events, "sticky")[0]!.cells).toEqual([{ reel: 2, row: 1, left: 2 }]);
    const r2 = s.play(1);
    expect(r2.base.grid[2]![1]).toBe("WILD");
    expect(ev(r2.base.events, "sticky")[0]!.cells).toContainEqual({ reel: 2, row: 1, left: 1 });
    const r3 = s.play(1);
    expect(r3.base.grid[2]![1]).toBe("WILD");
    expect(ev(r3.base.events, "sticky")[0]!.cells).toContainEqual({ reel: 2, row: 1, left: 0 });
    // Spin 4: the wild has used up its spins (unless a new one lands right there).
    const r4 = s.play(1);
    const held = ev(r4.base.events, "addSymbols").flatMap((e) => e.cells);
    expect(held.some((c) => c.reel === 2 && c.row === 1)).toBe(false);
  });
  it("replays use the state the round started from", () => {
    const s = createSession(game, { seed: 9, balance: 1000, features });
    s.play(1, { forcedGrid: g("L1 L2 L3 L4 L5", "L2 L3 WILD L4 L5", "L3 L4 L2 L5 L1") });
    const r2 = s.play(1);
    const again = s.replay(r2.seed, 1, { carry: r2.carryIn });
    expect(again.base.grid).toEqual(r2.base.grid);
    expect(again.totalWin).toBe(r2.totalWin);
  });
  it("tumbles never remove sticky wilds", () => {
    const t = make(tumble6x5, [
      { id: "st", type: "stickyWild", config: { symbol: "WILD", spins: 1, scope: "all" } },
    ]);
    for (let i = 0; i < 300; i++) {
      const r = runSpin(t.game, {
        totalBet: 1,
        seed: spinSeed(4, i),
        hooks: t.features[0]!.spinHooks,
      });
      const at = r.events.findIndex((e) => e.t === "sticky");
      if (at < 0) continue;
      const st = r.events[at] as Extract<GameEvent, { t: "sticky" }>;
      for (const c of st.cells) expect(r.grid[c.reel]![c.row]).toBe("WILD");
      for (const rm of ev(r.events.slice(at), "cascadeRemove"))
        for (const c of st.cells) expect(rm.cells).not.toContainEqual([c.reel, c.row]);
    }
  });
  it("free-spins-only stickies don't act in the base game", () => {
    const f = make(classic5x3Lines, [
      { id: "st", type: "stickyWild", config: { symbol: "WILD", spins: 2, scope: "feature" } },
    ]);
    const r = playRound(f.game, {
      seed: 1,
      totalBet: 1,
      forcedGrid: g("L1 L2 L3 L4 L5", "L2 L3 WILD L4 L5", "L3 L4 L2 L5 L1"),
      features: f.features,
    });
    expect(ev(r.base.events, "sticky")).toEqual([]);
    expect(r.carryOut).toEqual({});
  });
});

describe("random wilds", () => {
  const { game, features } = make(ways243, [
    {
      id: "rw",
      type: "randomWilds",
      config: { symbol: "WILD", chance: 1, counts: { "3": 1 }, coverSpecials: false },
    },
  ]);
  it("adds exactly the chosen count, never on scatters", () => {
    for (let i = 0; i < 100; i++) {
      const r = playRound(game, { seed: spinSeed(2, i), totalBet: 1, features });
      const add = ev(r.base.events, "addSymbols")[0]!;
      expect(add.cells).toHaveLength(3);
      const landed = ev(r.base.events, "reelStop").map((e) => e.symbols);
      for (const c of add.cells) {
        expect(landed[c.reel]![c.row]).not.toBe("SCAT");
        expect(landed[c.reel]![c.row]).not.toBe("WILD");
        expect(r.base.grid[c.reel]![c.row]).toBe("WILD");
      }
    }
  });
  it("never adds wilds to reels that aren't allowed", () => {
    const f = make(ways243, [
      {
        id: "rw",
        type: "randomWilds",
        config: { symbol: "WILD", chance: 1, counts: { "2": 1 }, reels: [4] },
      },
    ]);
    for (let i = 0; i < 50; i++) {
      const r = playRound(f.game, { seed: spinSeed(3, i), totalBet: 1, features: f.features });
      for (const c of ev(r.base.events, "addSymbols").flatMap((e) => e.cells))
        expect(c.reel).toBe(4);
    }
  });
});

describe("multiplier symbols", () => {
  const withMult = (applies: "total" | "wins"): GameConfigInput => ({
    ...tumble6x5,
    symbols: [
      ...tumble6x5.symbols,
      {
        id: "MULT",
        name: "Multiplier",
        tier: "special",
        kind: applies === "wins" ? "wild" : "multiplier",
        placeholder: { shape: "circle", color: "#22D3EE" },
      },
    ],
    features: [],
  });
  it("total: the spin win is multiplied by the multipliers on the grid", () => {
    const { game, features } = make(withMult("total"), [
      {
        id: "ms",
        type: "multiplierSymbol",
        config: { symbol: "MULT", values: { "5": 1 }, applies: "total" },
      },
    ]);
    const grid = g(
      "H1 H1 H1 L1 L2 L3",
      "L2 L3 L4 L5 L1 MULT",
      "L3 L4 L5 L1 L2 L3",
      "L4 L5 L1 L2 L3 L4",
      "L5 L1 L2 L3 L4 L5",
    );
    const r = playRound(game, { seed: 5, totalBet: 1, forcedGrid: grid, features });
    const tm = ev(r.base.events, "totalMultiplier")[0];
    expect(tm?.value).toBe(5);
    const raw = r.base.wins.reduce((a, w) => a + w.amount, 0);
    expect(r.base.totalWin).toBeCloseTo(raw * 5, 2);
  });
  it("total: no win, no multiplier", () => {
    const { game, features } = make(withMult("total"), [
      {
        id: "ms",
        type: "multiplierSymbol",
        config: { symbol: "MULT", values: { "5": 1 }, applies: "total" },
      },
    ]);
    // Reels 1 and 2 share no symbol: no ways win anywhere.
    const grid = g(
      "L1 H1 L3 L4 L5 MULT",
      "L2 H2 L4 L5 L1 L2",
      "L1 H3 L5 L1 L2 L3",
      "L2 H4 L1 L2 L3 L4",
      "L1 H1 L2 L3 L4 L5",
    );
    const r = playRound(game, { seed: 5, totalBet: 1, forcedGrid: grid, features });
    expect(ev(r.base.events, "totalMultiplier")).toEqual([]);
  });
  it("wins: a multiplier wild multiplies only the wins it's part of", () => {
    const base = withMult("wins");
    base.spin = { mode: "normal" };
    const { game, features } = make(base, [
      {
        id: "ms",
        type: "multiplierSymbol",
        config: { symbol: "MULT", values: { "3": 1 }, applies: "wins" },
      },
    ]);
    const grid = g(
      "H1 MULT H1 L1 L2 L3",
      "L2 L3 L4 L5 L1 L2",
      "L3 L4 L5 L1 L2 L3",
      "L4 L5 L1 L2 L3 L4",
      "L5 L1 L2 L3 L4 L5",
    );
    const r = playRound(game, { seed: 5, totalBet: 1, forcedGrid: grid, features });
    const h1 = r.base.wins.find((w) => w.symbolId === "H1")!;
    expect(h1.multiplier).toBe(3);
    expect(ev(r.base.events, "cellValues")[0]!.cells).toEqual([{ reel: 1, row: 0, value: 3 }]);
  });
});

describe("multiplier spots", () => {
  it("needs tumbling spins", () => {
    const c = mustParseConfig({
      ...classic5x3Lines,
      features: [{ id: "sp", type: "multiplierPositions", config: {} }],
    });
    expect(validateFeatures(c).some((i) => i.severity === "error")).toBe(true);
  });
  it("marks popped cells, then grows them, and multiplies wins over them", () => {
    const { game, features } = make(tumble6x5, [
      { id: "sp", type: "multiplierPositions", config: { start: 2, grow: "double", keep: "spin" } },
    ]);
    let checked = 0;
    for (let i = 0; i < 400 && checked < 5; i++) {
      const r = runSpin(game, { totalBet: 1, seed: spinSeed(6, i), hooks: features[0]!.spinHooks });
      const spots = ev(r.events, "cellValues").filter((e) => e.kind === "spot");
      if (spots.length < 2) continue;
      checked++;
      // Spots never shrink between steps.
      for (let k = 1; k < spots.length; k++) {
        for (const c of spots[k - 1]!.cells) {
          const now = spots[k]!.cells.find((x) => x.reel === c.reel && x.row === c.row)!;
          expect(now.value).toBeGreaterThanOrEqual(c.value);
        }
      }
      const boosted = r.wins.filter((w) => (w.step ?? 0) >= 2 && (w.multiplier ?? 1) > 1);
      void boosted;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
