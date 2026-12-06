import { describe, expect, it } from "vitest";
import { compileGame, mustParseConfig, TimingProfile, DEFAULT_LAYOUT } from "@sgpt/schema";
import { playRound, runSpin, forceTriggerGrid, nearMissGrid } from "@sgpt/engine";
import { buildFeatures } from "@sgpt/features";
import { classic5x3Lines, tumble6x5 } from "@sgpt/templates";
import {
  cellY,
  computeLayout,
  dropLandMs,
  dropOutTotalMs,
  DESIGN,
  DESIGNS,
  fitToViewport,
  phoneVisibleArea,
  planRound,
  planSpin,
  stopOrderFor,
  stopTarget,
  stopTravelMs,
  tierFor,
  visibleCells,
  type PlanInfo,
} from "./index";

const timing = TimingProfile.parse({});
const info = (over: Partial<PlanInfo> = {}): PlanInfo => ({
  rowsOf: [3, 3, 3, 3, 3],
  timing,
  stopOrder: "ltr",
  tumble: false,
  tiers: { big: { x: 10, ms: 2500 }, mega: { x: 25, ms: 4000 }, epic: { x: 50, ms: 6000 } },
  ...over,
});

describe("layout", () => {
  it("fits a 5×3 grid inside the reel zone, centred", () => {
    const L = computeLayout([3, 3, 3, 3, 3]);
    const z = DEFAULT_LAYOUT.landscape.reels;
    expect(L.gridX + L.gridW / 2).toBeCloseTo(z.x + z.w / 2, 0);
    expect(L.frame.y + L.frame.h).toBeLessThan(DESIGN.h);
    expect(L.pitch).toBe(L.cell + L.gap);
  });
  it("centres short reels vertically on irregular grids", () => {
    const L = computeLayout([3, 4, 5, 4, 3]);
    expect(L.reelY[0]! - L.reelY[2]!).toBeCloseTo(L.pitch, 5);
    expect(L.reelY[1]! - L.reelY[2]!).toBeCloseTo(L.pitch / 2, 5);
  });
  it("follows a moved reel zone and portrait designs", () => {
    const L = computeLayout([3, 3, 3], {
      reels: { x: 100, y: 100, w: 300, h: 300 },
      logo: DEFAULT_LAYOUT.landscape.logo,
    });
    expect(L.gridX).toBeGreaterThanOrEqual(100);
    expect(L.gridX + L.gridW).toBeLessThanOrEqual(400);
    const P = computeLayout([3, 3, 3, 3, 3], DEFAULT_LAYOUT.portrait, "portrait");
    expect(P.design).toEqual(DESIGNS.portrait);
  });
  it("letterboxes into any viewport", () => {
    expect(fitToViewport(960, 540)).toEqual({ scale: 0.5, x: 0, y: 0 });
    expect(fitToViewport(960, 1000).y).toBeGreaterThan(0);
  });
  it("shows the area a 19.5:9 phone crops", () => {
    const v = phoneVisibleArea("landscape");
    expect(v.w).toBe(1920);
    expect(v.h).toBeCloseTo(1920 / (19.5 / 9), 3);
  });
});

describe("reel strip maths", () => {
  it("at rest, shows exactly `rows` cells top to bottom", () => {
    expect(visibleCells(1000, 100, 3)).toEqual([10, 9, 8]);
    expect(cellY(10, 1000, 100)).toBe(0);
  });
  it("stops so the final symbols enter from above, never already visible", () => {
    const m = stopTarget(1050, 100, 3);
    for (const n of [m, m - 1, m - 2]) expect(visibleCells(1050, 100, 3)).not.toContain(n);
  });
});

describe("spin plans", () => {
  const game = compileGame(mustParseConfig({ ...classic5x3Lines, features: [] }));

  it("staggers reel stops left to right, or stops together", () => {
    const r = runSpin(game, { totalBet: 1, seed: 1 });
    const p = planSpin(r, info());
    expect(p.stopStartMs[1]! - p.stopStartMs[0]!).toBe(timing.reelStopStaggerMs);
    expect(p.landMs[4]).toBe(p.stopStartMs[4]! + stopTravelMs(3, timing));
    const t = planSpin(r, info({ stopOrder: "together" }));
    expect(new Set(t.stopStartMs).size).toBe(1);
  });

  it("random stop order is a seeded shuffle, the same on replay", () => {
    expect(stopOrderFor(5, "random", 42)).toEqual(stopOrderFor(5, "random", 42));
    expect([...stopOrderFor(5, "random", 42)].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("anticipation holds the remaining reels once a feature is one symbol away", () => {
    const r = runSpin(game, { totalBet: 1, seed: 3, forcedGrid: nearMissGrid(game, "SCAT", 3, 3) });
    const p = planSpin(r, info({ anticipation: { symbolId: "SCAT", needed: 3 } }));
    expect(p.anticipating.length).toBeGreaterThan(0);
    expect(p.anticipating).toContain(4);
    const last = p.anticipating.at(-1)!;
    const prev = p.order[p.order.indexOf(last) - 1]!;
    expect(p.stopStartMs[last]! - p.stopStartMs[prev]!).toBeGreaterThanOrEqual(
      timing.anticipationMs,
    );
    expect(p.segments[1]!.kind).toBe("anticipation");
  });

  it("tumble steps add time and a segment", () => {
    const t = compileGame(mustParseConfig({ ...tumble6x5, features: [] }));
    for (let seed = 1; seed < 200; seed++) {
      const r = runSpin(t, { totalBet: 1, seed });
      const steps = r.events.filter((e) => e.t === "cascadeRemove").length;
      if (steps >= 2) {
        const p = planSpin(r, info({ rowsOf: t.rowsOf, tumble: true }));
        expect(p.tumbleSteps).toBe(steps);
        expect(p.segments.find((s) => s.kind === "tumble")?.label).toBe(`Tumbles ×${steps}`);
        return;
      }
    }
    throw new Error("no multi-step tumble found");
  });
});

describe("round plans", () => {
  const game = compileGame(mustParseConfig(classic5x3Lines));
  const features = buildFeatures(game);

  it("adds intro, free spins and outro segments when a feature triggers", () => {
    const round = playRound(game, {
      seed: 7,
      totalBet: 1,
      features,
      forcedGrid: forceTriggerGrid(game, "SCAT", 3, 7),
    });
    const p = planRound(round, info({ anticipation: { symbolId: "SCAT", needed: 3 } }));
    const ids = p.segments.map((s) => s.id);
    expect(ids).toContain("fs-intro");
    expect(ids).toContain("fs-spins");
    expect(ids).toContain("fs-outro");
    expect(p.readyMs).toBeGreaterThan(
      p.winsStartMs + timing.featureIntroMs + timing.featureOutroMs,
    );
  });

  it("picks the win tier from the round total", () => {
    const tiers = info().tiers;
    expect(tierFor(5, tiers)).toBe(null);
    expect(tierFor(12, tiers)).toBe("big");
    expect(tierFor(30, tiers)).toBe("mega");
    expect(tierFor(80, tiers)).toBe("epic");
  });
});

describe("drop-style spins (tumble games)", () => {
  const t = compileGame(mustParseConfig({ ...tumble6x5, features: [] }));
  const r = runSpin(t, { totalBet: 1, seed: 4 });
  const p = planSpin(r, info({ rowsOf: t.rowsOf, tumble: true, style: "drop" }));
  const outEnd = (reel: number) => p.outStartMs[reel]! + dropOutTotalMs(5, timing);

  it("old symbols start falling off at once, reel by reel", () => {
    expect(p.outStartMs[0]).toBe(0);
    expect(p.outStartMs[1]! - p.outStartMs[0]!).toBe(timing.reelStopStaggerMs);
    expect(p.segments[0]!.label).toBe("Symbols fall off · blank");
  });

  it("the whole screen is empty for dropBlankMs before any new symbol falls in", () => {
    const allGone = Math.max(...[0, 1, 2, 3, 4, 5].map(outEnd));
    expect(Math.min(...p.stopStartMs)).toBe(allGone + timing.dropBlankMs);
  });

  it("new symbols fall in reel by reel and land", () => {
    expect(p.stopStartMs[1]! - p.stopStartMs[0]!).toBe(timing.reelStopStaggerMs);
    expect(p.landMs[0]! - p.stopStartMs[0]!).toBe(dropLandMs(5, timing));
  });

  it("anticipation holds the last reels empty a little longer", () => {
    const g = compileGame(mustParseConfig({ ...classic5x3Lines, features: [] }));
    const nm = runSpin(g, { totalBet: 1, seed: 3, forcedGrid: nearMissGrid(g, "SCAT", 3, 3) });
    const q = planSpin(nm, info({ style: "drop", anticipation: { symbolId: "SCAT", needed: 3 } }));
    expect(q.anticipating.length).toBeGreaterThan(0);
    const reel = q.anticipating[0]!;
    const before = q.order[q.order.indexOf(reel) - 1]!;
    expect(q.stopStartMs[reel]! - q.stopStartMs[before]!).toBeGreaterThanOrEqual(
      timing.anticipationMs,
    );
  });
});
