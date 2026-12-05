import { describe, expect, it } from "vitest";
import { TimingProfile } from "@sgpt/schema";
import {
  cellY,
  computeLayout,
  DESIGN,
  fitToViewport,
  planSpin,
  stopTarget,
  stopTravelMs,
  visibleCells,
} from "./index";

const timing = TimingProfile.parse({});

describe("layout", () => {
  it("fits a 5×3 grid inside the design area, centred", () => {
    const L = computeLayout(5, 3);
    expect(L.gridX + L.gridW / 2).toBeCloseTo(DESIGN.w / 2, 0);
    expect(L.frame.x).toBeGreaterThan(0);
    expect(L.frame.y + L.frame.h).toBeLessThan(DESIGN.h);
    expect(L.pitch).toBe(L.cell + L.gap);
  });
  it("shrinks cells for bigger grids", () => {
    expect(computeLayout(8, 8).cell).toBeLessThan(computeLayout(5, 3).cell);
  });
  it("letterboxes into any viewport", () => {
    expect(fitToViewport(960, 540)).toEqual({ scale: 0.5, x: 0, y: 0 });
    const tall = fitToViewport(960, 1000);
    expect(tall.scale).toBe(0.5);
    expect(tall.y).toBeGreaterThan(0);
  });
});

describe("reel strip maths", () => {
  it("at rest, shows exactly `rows` cells top to bottom", () => {
    const pitch = 100;
    expect(visibleCells(10 * pitch, pitch, 3)).toEqual([10, 9, 8]);
    expect(cellY(10, 10 * pitch, pitch)).toBe(0); // top row
    expect(cellY(8, 10 * pitch, pitch)).toBe(200); // bottom row
  });
  it("mid-spin, shows a partial cell at the top", () => {
    expect(visibleCells(1050, 100, 3)).toEqual([11, 10, 9, 8]);
  });
  it("stops so the final symbols enter from above, never already visible", () => {
    const p = 1050;
    const m = stopTarget(p, 100, 3);
    const visibleNow = visibleCells(p, 100, 3);
    const finals = [m, m - 1, m - 2];
    for (const n of finals) expect(visibleNow).not.toContain(n);
  });
});

describe("spin plan", () => {
  it("staggers reel stops and lands the last reel before wins", () => {
    const plan = planSpin({ wins: [{} as never], totalWin: 5 }, 5, 3, timing);
    expect(plan.stopStartMs[1]! - plan.stopStartMs[0]!).toBe(timing.reelStopStaggerMs);
    expect(plan.landMs[4]).toBe(plan.stopStartMs[4]! + stopTravelMs(3, timing));
    expect(plan.winsStartMs).toBe(plan.landMs[4]);
    expect(plan.readyMs).toBe(plan.winsStartMs + Math.max(timing.winShowAllMs, timing.countUpMs));
    expect(plan.segments.map((s) => s.kind)).toEqual(["spin", "stop", "win", "cycle"]);
  });
  it("is ready right after landing when nothing wins", () => {
    const plan = planSpin({ wins: [], totalWin: 0 }, 5, 3, timing);
    expect(plan.readyMs).toBe(plan.winsStartMs);
    expect(plan.segments.at(-1)?.kind).toBe("idle");
  });
});
