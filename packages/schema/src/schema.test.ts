import { describe, expect, it } from "vitest";
import { classic5x3Lines, ways243 } from "@sgpt/templates";
import {
  betUnit,
  compileGame,
  migrate,
  mustParseConfig,
  parseConfig,
  SCHEMA_VERSION,
  waysCount,
  type GameConfigInput,
} from "./index";

const clone = (c: GameConfigInput): GameConfigInput => structuredClone(c);

describe("defaults", () => {
  it("fills spin and presentation defaults", () => {
    const c = mustParseConfig(classic5x3Lines);
    expect(c.spin.mode).toBe("normal");
    expect(c.presentation.look).toBe("greybox");
    expect(c.presentation.timing.reelStopStaggerMs).toBe(180);
    expect(c.bet.multiplierMode).toBe("multiply");
  });

  it("both templates are valid with no errors", () => {
    for (const t of [classic5x3Lines, ways243]) {
      const r = parseConfig(t);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.issues.filter((i) => i.severity === "error")).toEqual([]);
    }
  });
});

describe("validation messages are plain language", () => {
  it("catches a line that leaves the grid", () => {
    const c = clone(classic5x3Lines);
    if (c.paySystem.type === "lines") c.paySystem.lines[6] = [0, 1, 2, 3, 0];
    const r = parseConfig(c);
    expect(r.ok).toBe(false);
    expect(r.issues[0]?.message).toBe("Line 7 goes to row 4 on reel 4, outside a 3-row grid.");
    expect(r.issues[0]?.path).toEqual(["paySystem", "lines", 6, 3]);
  });

  it("catches weights for the wrong number of reels", () => {
    const c = clone(classic5x3Lines);
    c.reels.weights.pop();
    const r = parseConfig(c);
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.message)).toContain(
      "Weights are set for 4 reels, but the grid has 5.",
    );
  });

  it("catches duplicate symbol IDs and unknown paytable symbols", () => {
    const c = clone(classic5x3Lines);
    c.symbols[1] = { ...c.symbols[1]!, id: "L1" };
    c.paytable.push({ symbolId: "H9", pays: { "3": 1 } });
    const r = parseConfig(c);
    const msgs = r.issues.map((i) => i.message);
    expect(msgs).toContain("Two symbols are called L1. Each symbol needs its own ID.");
    expect(msgs).toContain("The paytable has a row for H9, which isn't a symbol.");
  });

  it("catches a pay count bigger than the grid", () => {
    const c = clone(classic5x3Lines);
    c.paytable[0] = { symbolId: "L1", pays: { "6": 10 } };
    const r = parseConfig(c);
    expect(r.issues.map((i) => i.message)).toContain(
      "L1 pays for 6 of a kind, but the grid only allows up to 5.",
    );
  });

  it("reports schema errors with a field path", () => {
    const c = clone(classic5x3Lines);
    c.grid.reels = 12;
    const r = parseConfig(c);
    expect(r.ok).toBe(false);
    expect(r.issues[0]?.path).toEqual(["grid", "reels"]);
  });

  it("warns, without blocking, when a regular symbol never pays", () => {
    const c = clone(classic5x3Lines);
    c.paytable = c.paytable.filter((e) => e.symbolId !== "L1");
    const r = parseConfig(c);
    expect(r.ok).toBe(true);
    expect(r.issues).toEqual([
      {
        path: ["symbols", 0],
        severity: "warning",
        message: "L1 has no paytable row, so it never pays.",
      },
    ]);
  });
});

describe("compiler", () => {
  const g = compileGame(mustParseConfig(classic5x3Lines));

  it("builds weighted tables per reel, leaving out zero weights", () => {
    expect(g.reelTables).toHaveLength(5);
    const wild = g.symbolIndex.get("WILD")!;
    expect(Array.from(g.reelTables[0]!.symbols)).not.toContain(wild);
    expect(Array.from(g.reelTables[1]!.symbols)).toContain(wild);
    const t = g.reelTables[1]!;
    expect(t.cumulative[t.cumulative.length - 1]).toBe(t.total);
  });

  it("indexes pays and minimum pay counts", () => {
    const h1 = g.symbolIndex.get("H1")!;
    expect(g.pays[h1]![5]).toBe(1500);
    expect(g.minPayCount[h1]).toBe(3);
  });

  it("wild substitutes for regular symbols only", () => {
    const w = g.symbolIndex.get("WILD")!;
    expect(g.subs[w]![g.symbolIndex.get("H1")!]).toBe(true);
    expect(g.subs[w]![g.symbolIndex.get("SCAT")!]).toBe(false);
    expect(g.subs[w]![w]).toBe(false);
  });

  it("computes the bet unit per pay basis", () => {
    expect(betUnit(g, 1)).toBeCloseTo(0.05); // 1 / 20 lines
    const ways = compileGame(mustParseConfig(ways243));
    expect(betUnit(ways, 1)).toBeCloseTo(0.04); // 1 / 25 virtual lines
    expect(waysCount(ways)).toBe(243);
  });
});

describe("migrations", () => {
  it("stamps the current schema version on v1 configs", () => {
    const m = migrate({ ...classic5x3Lines }) as { schemaVersion: number };
    expect(m.schemaVersion).toBe(SCHEMA_VERSION);
  });

  it("refuses configs from a newer tool", () => {
    expect(() => migrate({ schemaVersion: 99 })).toThrow(/newer version/);
  });
});
