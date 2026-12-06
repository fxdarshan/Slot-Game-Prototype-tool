import { describe, expect, it } from "vitest";
import { compileGame, mustParseConfig } from "@sgpt/schema";
import { createSession, forceTriggerGrid, playRound, type HoldAndWinRun } from "@sgpt/engine";
import { holdWin5x3 } from "@sgpt/templates";
import { buildFeatures, holdAndWin } from "./index";

const cfg = mustParseConfig(holdWin5x3);
const game = compileGame(cfg);
const features = buildFeatures(game);
const hw = holdAndWin.schema.parse(cfg.features[0]!.config);

const force = (seed: number, cheat?: unknown) =>
  playRound(game, {
    seed,
    totalBet: 1,
    forcedGrid: forceTriggerGrid(game, "CASH", hw.trigger, seed),
    features,
    cheat: cheat ? { featureId: "holdAndWin", data: cheat } : undefined,
  });

describe("Hold & Win", () => {
  it("cash symbols show values in the base game, and 6 start the feature", () => {
    const r = force(11);
    const values = r.base.events.filter((e) => e.t === "cellValues" && e.kind === "cash");
    expect(values.flatMap((e) => (e as { cells: unknown[] }).cells)).toHaveLength(6);
    expect(r.feature?.kind).toBe("holdAndWin");
  });

  it("starts from the trigger cells with the values they showed", () => {
    for (let seed = 1; seed < 20; seed++) {
      const r = force(seed);
      const run = r.feature!.data as HoldAndWinRun;
      const shown = r.base.events
        .filter((e) => e.t === "cellValues" && e.kind === "cash")
        .flatMap((e) => (e as { cells: { reel: number; row: number; value: number }[] }).cells);
      expect(run.start.map((c) => [c.reel, c.row, c.value]).sort()).toEqual(
        shown.map((c) => [c.reel, c.row, c.value]).sort(),
      );
    }
  });

  it("respins reset to the full count when cash lands, and count down otherwise", () => {
    for (let seed = 1; seed < 60; seed++) {
      const run = force(seed).feature!.data as HoldAndWinRun;
      let left = run.respins;
      for (const s of run.steps) {
        left = s.landed.length ? run.respins : left - 1;
        expect(s.left).toBe(left);
      }
      expect(run.full || left === 0).toBe(true);
    }
  });

  it("pays every locked value (× bet) plus the full-grid prize", () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = force(seed);
      const run = r.feature!.data as HoldAndWinRun;
      const all = [...run.start, ...run.steps.flatMap((s) => s.landed)];
      const x = all.reduce((a, c) => a + c.value, 0) + run.fullPrize;
      expect(r.feature!.totalWin).toBeCloseTo(Math.min(x, 5000 - r.base.totalWin), 2);
      expect(new Set(all.map((c) => `${c.reel}:${c.row}`)).size).toBe(all.length);
    }
  });

  it("jump to state: nearly full with 1 respin left", () => {
    const r = force(3, { missing: 2, left: 1 });
    const run = r.feature!.data as HoldAndWinRun;
    expect(run.start).toHaveLength(13);
    expect(run.steps[0]!.left === 0 || run.steps[0]!.landed.length > 0).toBe(true);
  });

  it("a full grid wins the Grand", () => {
    let found = false;
    for (let seed = 1; seed < 400 && !found; seed++) {
      const r = force(seed, { missing: 1, left: 3 });
      const run = r.feature!.data as HoldAndWinRun;
      if (!run.full) continue;
      found = true;
      expect(run.fullJackpot).toBe("GRAND");
      expect(run.fullPrize).toBe(1000);
    }
    expect(found).toBe(true);
  });

  it("forced rounds through a session keep the cheat", () => {
    const s = createSession(game, { seed: 4, balance: 100, features });
    const r = s.play(1, {
      forcedGrid: forceTriggerGrid(game, "CASH", 6, 4),
      cheat: { featureId: "holdAndWin", data: { missing: 2, left: 1 } },
    });
    expect((r.feature!.data as HoldAndWinRun).start).toHaveLength(13);
  });
});
