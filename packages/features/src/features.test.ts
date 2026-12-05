import { describe, expect, it } from "vitest";
import { compileGame, mustParseConfig, type GameConfigInput } from "@sgpt/schema";
import { playRound, spinSeed, nearMissGrid } from "@sgpt/engine";
import { classic5x3Lines, PLAYABLE_TEMPLATES } from "@sgpt/templates";
import {
  buildFeatures,
  freeSpins,
  validateFeatures,
  FEATURE_MODULES,
  PLANNED_FEATURES,
} from "./index";

const cfg = mustParseConfig(classic5x3Lines);
const game = compileGame(cfg);
const features = buildFeatures(game);
const fsCfg = freeSpins.schema.parse(cfg.features[0]!.config);

describe("registry", () => {
  it("has free spins as the first built module and lists planned ones", () => {
    expect(FEATURE_MODULES.map((m) => m.type)).toEqual(["freeSpins"]);
    expect(PLANNED_FEATURES.find((p) => p.type === "holdAndWin")?.phase).toBe(3);
  });
  it("builds runtimes in bonus-hierarchy order and skips disabled ones", () => {
    const c = structuredClone(classic5x3Lines) as GameConfigInput;
    c.features = [
      { id: "a", type: "freeSpins", config: { ...fsCfg, title: "A" } },
      { id: "b", type: "freeSpins", config: { ...fsCfg, title: "B" } },
      { id: "c", type: "freeSpins", enabled: false, config: fsCfg },
    ];
    c.bonusHierarchy = ["b"];
    const built = buildFeatures(compileGame(mustParseConfig(c)));
    expect(built.map((f) => f.id)).toEqual(["b", "a"]);
  });
});

describe("validation", () => {
  it("reports module schema errors with full paths", () => {
    const c = mustParseConfig({
      ...classic5x3Lines,
      features: [{ id: "fs", type: "freeSpins", config: { triggerSymbol: "SCAT" } }],
    });
    const issues = validateFeatures(c);
    expect(issues[0]?.path.slice(0, 4)).toEqual(["features", 0, "config", "awards"]);
    expect(issues[0]?.message).toMatch(/^Free spins:/);
  });
  it("reports a missing trigger symbol and impossible counts in plain language", () => {
    const c = mustParseConfig({
      ...classic5x3Lines,
      features: [
        { id: "fs", type: "freeSpins", config: { triggerSymbol: "BONUS", awards: { "16": 10 } } },
      ],
    });
    const msgs = validateFeatures(c).map((i) => i.message);
    expect(msgs).toContain("Free spins: Trigger symbol BONUS doesn't exist.");
    expect(msgs).toContain("Free spins: 16 trigger symbols can't fit on a 15-cell grid.");
  });
  it("flags unknown feature types", () => {
    const c = mustParseConfig({
      ...classic5x3Lines,
      features: [{ id: "x", type: "teleport", config: {} }],
    });
    expect(validateFeatures(c)[0]?.message).toBe("Unknown feature type: teleport.");
  });
  it("all templates are valid", () => {
    for (const t of PLAYABLE_TEMPLATES) {
      const errors = validateFeatures(mustParseConfig(t.config)).filter(
        (i) => i.severity === "error",
      );
      expect(errors).toEqual([]);
    }
  });
});

describe("free spins", () => {
  const force = (seed: number) => freeSpins.cheats[0]!.makeGrid(fsCfg, game, seed);

  it("the force cheat always triggers, awarding 10 spins at ×2", () => {
    for (let seed = 1; seed < 30; seed++) {
      const r = playRound(game, { seed, totalBet: 1, forcedGrid: force(seed), features });
      expect(r.feature).toBeDefined();
      expect(r.feature!.awarded).toBe(10);
      expect(r.feature!.multiplier).toBe(2);
      expect(r.feature!.trigger.cells).toHaveLength(3);
      expect(r.feature!.spins.length).toBeGreaterThanOrEqual(10);
    }
  });

  it("free-spin wins carry the ×2 multiplier and add up to the feature total", () => {
    const r = playRound(game, { seed: 5, totalBet: 1, forcedGrid: force(5), features });
    let sum = 0;
    for (const s of r.feature!.spins) {
      for (const w of s.result.wins) expect(w.multiplier).toBe(2);
      sum += s.result.totalWin;
      expect(s.runningWin).toBeCloseTo(sum, 2);
    }
    expect(r.totalWin).toBeCloseTo(r.base.totalWin + r.feature!.totalWin, 2);
  });

  it("retriggers add spins and spin counts stay consistent", () => {
    let seen = false;
    for (let seed = 1; seed < 400 && !seen; seed++) {
      const r = playRound(game, { seed, totalBet: 1, forcedGrid: force(seed), features });
      const re = r.feature!.spins.find((s) => s.retrigger);
      if (re) {
        seen = true;
        expect(re.total).toBe(10 + re.retrigger!.added);
        expect(r.feature!.spins.length).toBe(r.feature!.spins.at(-1)!.total);
      }
    }
    expect(seen).toBe(true);
  });

  it("near miss never triggers", () => {
    for (let seed = 1; seed < 50; seed++) {
      const r = playRound(game, {
        seed,
        totalBet: 1,
        forcedGrid: nearMissGrid(game, "SCAT", 3, seed),
        features,
      });
      expect(r.feature).toBeUndefined();
    }
  });

  it("respects the max win across the whole round", () => {
    const c = structuredClone(classic5x3Lines) as GameConfigInput;
    c.bet.maxWinX = 20;
    const capped = compileGame(mustParseConfig(c));
    const fs = buildFeatures(capped);
    for (let seed = 1; seed < 60; seed++) {
      const r = playRound(capped, { seed, totalBet: 1, forcedGrid: force(seed), features: fs });
      expect(r.totalWin).toBeLessThanOrEqual(20);
    }
  });

  it("rounds replay exactly from their seed", () => {
    const a = playRound(game, { seed: 99, totalBet: 1, forcedGrid: force(99), features });
    const b = playRound(game, { seed: 99, totalBet: 1, forcedGrid: force(99), features });
    expect(b).toEqual(a);
  });

  it("lists the assets it needs", () => {
    expect(freeSpins.assets(fsCfg, cfg).map((a) => a.id)).toContain("fs.intro");
  });
});

describe("demo maths stays in a believable band (full rounds, 100k each)", () => {
  it.each(PLAYABLE_TEMPLATES.map((t) => [t.name, t] as const))(
    "%s",
    (_, t) => {
      const g = compileGame(mustParseConfig(t.config));
      const f = buildFeatures(g);
      let won = 0;
      let hits = 0;
      const N = 100_000;
      for (let i = 0; i < N; i++) {
        const r = playRound(g, { totalBet: 1, seed: spinSeed(31337, i), features: f });
        won += r.totalWin;
        if (r.totalWin > 0) hits++;
      }
      expect(won / N).toBeGreaterThan(0.86);
      expect(won / N).toBeLessThan(1.0);
      expect(N / hits).toBeGreaterThan(1.5);
      expect(N / hits).toBeLessThan(5);
    },
    60_000,
  );
});
