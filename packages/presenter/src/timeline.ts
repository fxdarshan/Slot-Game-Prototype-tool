import type { TimingProfile } from "@sgpt/schema";
import type { SpinResult } from "@sgpt/engine";

/**
 * The plan for presenting one spin (architecture.md §9.1). The presenter uses these numbers to
 * drive the animation, and the studio draws the same numbers as the event timeline strip.
 */
export interface TimelineSegment {
  id: string;
  label: string;
  detail: string;
  startMs: number;
  durationMs: number;
  kind: "spin" | "stop" | "win" | "countup" | "cycle" | "idle";
  /** Cycling wins repeat until the next spin. */
  loops?: boolean;
}

export interface SpinPlan {
  /** When each reel begins to stop. */
  stopStartMs: number[];
  /** When each reel has landed (approximate: the reel's position in its cycle varies a little). */
  landMs: number[];
  winsStartMs: number;
  /** When the next spin may start. */
  readyMs: number;
  segments: TimelineSegment[];
}

/** Time for a stopping reel to travel in its final symbols and settle. */
export function stopTravelMs(rows: number, t: TimingProfile): number {
  const travelCells = rows + 1;
  return (travelCells / t.spinSpeed) * 1000 + settleMs(t);
}

export function settleMs(t: TimingProfile): number {
  return 160 + t.stopBounce * 220;
}

export function planSpin(
  result: Pick<SpinResult, "wins" | "totalWin">,
  reels: number,
  rows: number,
  t: TimingProfile,
): SpinPlan {
  const travel = stopTravelMs(rows, t);
  const stopStartMs = Array.from(
    { length: reels },
    (_, i) => t.windUpMs + t.spinDurationMs + i * t.reelStopStaggerMs,
  );
  const landMs = stopStartMs.map((s) => s + travel);
  const winsStartMs = landMs[landMs.length - 1]!;
  const n = result.wins.length;
  const showAll = n > 0 ? Math.max(t.winShowAllMs, t.countUpMs) : 0;
  const readyMs = winsStartMs + showAll;

  const segments: TimelineSegment[] = [
    {
      id: "spin",
      label: "Reels spin",
      detail: `${Math.round(t.windUpMs + t.spinDurationMs)} ms`,
      startMs: 0,
      durationMs: stopStartMs[0]!,
      kind: "spin",
    },
    {
      id: "stop",
      label: `Reels stop ×${reels}`,
      detail: `${Math.round(winsStartMs - stopStartMs[0]!)} ms · ${t.reelStopStaggerMs} ms stagger`,
      startMs: stopStartMs[0]!,
      durationMs: winsStartMs - stopStartMs[0]!,
      kind: "stop",
    },
  ];
  if (n > 0) {
    segments.push(
      {
        id: "win",
        label: n === 1 ? "Win" : `All wins ×${n}`,
        detail: `${Math.round(showAll)} ms · count-up ${t.countUpMs} ms`,
        startMs: winsStartMs,
        durationMs: showAll,
        kind: "win",
      },
      {
        id: "cycle",
        label: "Cycle wins",
        detail: `${t.winCycleMs} ms each · loops`,
        startMs: readyMs,
        durationMs: n * t.winCycleMs,
        kind: "cycle",
        loops: true,
      },
    );
  } else {
    segments.push({
      id: "idle",
      label: "No win",
      detail: "ready",
      startMs: winsStartMs,
      durationMs: 300,
      kind: "idle",
    });
  }
  return { stopStartMs, landMs, winsStartMs, readyMs, segments };
}
