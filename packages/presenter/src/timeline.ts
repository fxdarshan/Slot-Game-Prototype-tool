import type { TimingProfile } from "@sgpt/schema";
import type { HoldAndWinRun, RoundResult, SpinResult } from "@sgpt/engine";

/**
 * The plan for presenting a spin or a round (architecture.md §9.1). The presenter uses these
 * numbers to drive the animation, and the studio draws the same numbers as the event timeline.
 */
export interface TimelineSegment {
  id: string;
  label: string;
  detail: string;
  startMs: number;
  durationMs: number;
  kind: "spin" | "stop" | "anticipation" | "tumble" | "win" | "feature" | "tier" | "cycle" | "idle";
  /** Cycling wins repeat until the next spin. */
  loops?: boolean;
}

export interface PlanInfo {
  rowsOf: number[];
  timing: TimingProfile;
  stopOrder: "ltr" | "together" | "random";
  /** "reels": spinning strips; "drop": old symbols fall out, new ones fall in. Default "reels". */
  style?: "reels" | "drop";
  /** Trigger symbol and count for anticipation (off when undefined). */
  anticipation?: { symbolId: string; needed: number };
  tumble: boolean;
  tiers?: {
    big: { x: number; ms: number };
    mega: { x: number; ms: number };
    epic: { x: number; ms: number };
  };
}

export interface SpinPlan {
  /** Reels in the order they stop. */
  order: number[];
  /** Drop style, per reel: when its old symbols start to fall off screen. 0 for spinning reels. */
  outStartMs: number[];
  /** Per reel (by reel index): when it begins to stop (drop style: when its new symbols start to fall in) and when it has landed. */
  stopStartMs: number[];
  landMs: number[];
  /** Reels that spin on in anticipation of a feature. */
  anticipating: number[];
  winsStartMs: number;
  tumbleSteps: number;
  /** When the next spin may start (or the feature begins). */
  readyMs: number;
  segments: TimelineSegment[];
}

export interface RoundPlan extends SpinPlan {
  tier: "big" | "mega" | "epic" | null;
}

/** Time for a stopping reel to travel in its final symbols and settle. */
export function stopTravelMs(rows: number, t: TimingProfile): number {
  return ((rows + 1) / t.spinSpeed) * 1000 + settleMs(t);
}

export function settleMs(t: TimingProfile): number {
  return 160 + t.stopBounce * 220;
}

/** The grid as it first lands (before any tumbles), from the reelStop events. */
export function landedGrid(result: Pick<SpinResult, "events" | "grid">): string[][] {
  const stops = result.events.filter(
    (e): e is Extract<typeof e, { t: "reelStop" }> => e.t === "reelStop",
  );
  return stops.length ? stops.map((e) => e.symbols) : result.grid;
}

/** Stop order for a spin. Random order is seeded by the spin, so replays match. */
export function stopOrderFor(reels: number, order: PlanInfo["stopOrder"], seed: number): number[] {
  const list = Array.from({ length: reels }, (_, i) => i);
  if (order !== "random") return list;
  let s = seed >>> 0 || 1;
  for (let i = list.length - 1; i > 0; i--) {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    const j = s % (i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** Drop style: time for a reel's old symbols to fall off screen. */
export function dropOutTotalMs(rows: number, t: TimingProfile): number {
  return t.dropOutMs + (rows - 1) * t.dropRowStaggerMs;
}

/** Drop style: time from a reel's new symbols starting to fall until they have landed. */
export function dropLandMs(rows: number, t: TimingProfile): number {
  return t.dropInMs + (rows - 1) * t.dropRowStaggerMs + 120;
}

export function tumbleStepMs(t: TimingProfile): number {
  return t.tumbleWinMs + t.tumbleRemoveMs + t.tumbleDropMs;
}

export function planSpin(
  result: Pick<SpinResult, "wins" | "totalWin" | "events" | "grid" | "seed">,
  info: PlanInfo,
  opts: { quick?: boolean } = {},
): SpinPlan {
  const t = info.timing;
  const reels = info.rowsOf.length;
  const grid = landedGrid(result);
  const order = stopOrderFor(reels, info.stopOrder, result.seed);
  const drop = info.style === "drop";
  const stagger = (k: number) => (info.stopOrder === "together" ? 0 : k * t.reelStopStaggerMs);
  // Drop style: every reel's old symbols fall off screen (reel by reel), the screen stays empty
  // for dropBlankMs, then the new symbols fall in reel by reel.
  const outStartMs = new Array<number>(reels).fill(0);
  let base = t.windUpMs + t.spinDurationMs;
  if (drop) {
    order.forEach((reel, k) => (outStartMs[reel] = stagger(k)));
    base =
      Math.max(...outStartMs.map((s, r) => s + dropOutTotalMs(info.rowsOf[r]!, t))) + t.dropBlankMs;
  }
  const stopStartMs = new Array<number>(reels).fill(0);
  const anticipating: number[] = [];
  let seen = 0;
  let prev = 0;
  order.forEach((reel, k) => {
    let start = base + stagger(k);
    const a = info.anticipation;
    if (a && a.needed >= 2 && seen >= a.needed - 1 && k > 0) {
      anticipating.push(reel);
      start = Math.max(start, prev + t.anticipationMs);
    }
    stopStartMs[reel] = start;
    prev = start;
    if (a) seen += grid[reel]?.filter((s) => s === a.symbolId).length ?? 0;
  });
  const landMs = stopStartMs.map(
    (s, r) => s + (drop ? dropLandMs(info.rowsOf[r]!, t) : stopTravelMs(info.rowsOf[r]!, t)),
  );
  const winsStartMs = Math.max(...landMs);
  const tumbleSteps = result.events.filter((e) => e.t === "cascadeRemove").length;
  const tumbleMs = tumbleSteps * tumbleStepMs(t);
  const showAll =
    result.wins.length > 0
      ? opts.quick
        ? Math.min(t.winShowAllMs, 900)
        : Math.max(t.winShowAllMs, t.countUpMs)
      : 0;
  const readyMs = winsStartMs + tumbleMs + showAll;

  const first = Math.min(...stopStartMs);
  const order_ = `${info.stopOrder === "together" ? "together" : `${t.reelStopStaggerMs} ms stagger`}${
    info.stopOrder === "random" ? " · random order" : ""
  }`;
  const reach: TimelineSegment = {
    id: "stop",
    label: drop ? `New symbols fall in ×${reels}` : `Reels stop ×${reels}`,
    detail: `${Math.round(winsStartMs - first)} ms · ${order_}`,
    startMs: first,
    durationMs: winsStartMs - first,
    kind: anticipating.length ? "anticipation" : "stop",
  };
  if (anticipating.length) {
    reach.label = `${drop ? "Drops" : "Stops"} + anticipation ×${anticipating.length}`;
  }
  const segments: TimelineSegment[] = [
    {
      id: "spin",
      label: drop ? "Symbols fall off · blank" : "Reels spin",
      detail: drop
        ? `${Math.round(first)} ms · ${t.dropBlankMs} ms empty`
        : `${Math.round(first)} ms`,
      startMs: 0,
      durationMs: first,
      kind: "spin",
    },
    reach,
  ];
  if (tumbleSteps > 0) {
    segments.push({
      id: "tumble",
      label: `Tumbles ×${tumbleSteps}`,
      detail: `${Math.round(tumbleStepMs(t))} ms each`,
      startMs: winsStartMs,
      durationMs: tumbleMs,
      kind: "tumble",
    });
  }
  if (result.wins.length > 0) {
    segments.push({
      id: "win",
      label: "Win",
      detail: `${Math.round(showAll)} ms · count-up ${t.countUpMs} ms`,
      startMs: winsStartMs + tumbleMs,
      durationMs: showAll,
      kind: "win",
    });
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
  return {
    order,
    outStartMs,
    stopStartMs,
    landMs,
    anticipating,
    winsStartMs,
    tumbleSteps,
    readyMs,
    segments,
  };
}

export function tierFor(x: number, tiers: PlanInfo["tiers"]): RoundPlan["tier"] {
  if (!tiers) return null;
  if (x >= tiers.epic.x) return "epic";
  if (x >= tiers.mega.x) return "mega";
  if (x >= tiers.big.x) return "big";
  return null;
}

/** Celebration length: the tiers reached play back to back. */
export function tierMs(tier: RoundPlan["tier"], tiers: PlanInfo["tiers"]): number {
  if (!tier || !tiers) return 0;
  const order = ["big", "mega", "epic"] as const;
  return order.slice(0, order.indexOf(tier) + 1).reduce((a, k) => a + tiers[k].ms, 0);
}

export const TRIGGER_MS = 1300;
/** Hold & Win: one cash symbol locking in, and the full-grid moment. */
export const LOCK_MS = 140;
export const FULL_GRID_MS = 2200;
export const RETRIGGER_MS = 1200;

export function planRound(round: RoundResult, info: PlanInfo): RoundPlan {
  const base = planSpin(round.base, info);
  const segments = base.segments.slice();
  let t = base.readyMs;
  const f = round.feature;
  if (f) {
    const intro = TRIGGER_MS + info.timing.featureIntroMs;
    segments.push({
      id: "fs-intro",
      label: `${title(f.title)} intro`,
      detail: `${Math.round(intro)} ms`,
      startMs: t,
      durationMs: intro,
      kind: "feature",
    });
    t += intro;
    let spinsMs = 0;
    let what = `${title(f.title)} ×${f.spins.length}`;
    if ((f.kind ?? "spins") === "spins") {
      for (const s of f.spins) {
        spinsMs += planSpin(
          s.result,
          { ...info, anticipation: undefined },
          { quick: true },
        ).readyMs;
        if (s.retrigger) spinsMs += RETRIGGER_MS;
      }
    } else {
      const m = bonusMs(f, info.timing);
      spinsMs = m.ms;
      what = m.label;
    }
    segments.push({
      id: "fs-spins",
      label: what,
      detail: `${(spinsMs / 1000).toFixed(1)} s`,
      startMs: t,
      durationMs: spinsMs,
      kind: "feature",
    });
    t += spinsMs;
    segments.push({
      id: "fs-outro",
      label: "Feature win",
      detail: `${info.timing.featureOutroMs} ms`,
      startMs: t,
      durationMs: info.timing.featureOutroMs,
      kind: "feature",
    });
    t += info.timing.featureOutroMs;
  }
  const tier = tierFor(round.x, info.tiers);
  if (tier) {
    const ms = tierMs(tier, info.tiers);
    segments.push({
      id: "tier",
      label: `${tier[0]!.toUpperCase()}${tier.slice(1)} win`,
      detail: `${ms} ms`,
      startMs: t,
      durationMs: ms,
      kind: "tier",
    });
    t += ms;
  }
  if (!f && !info.tumble && round.base.wins.length > 0) {
    segments.push({
      id: "cycle",
      label: "Cycle wins",
      detail: `${info.timing.winCycleMs} ms each · loops`,
      startMs: t,
      durationMs: round.base.wins.length * info.timing.winCycleMs,
      kind: "cycle",
      loops: true,
    });
  }
  return { ...base, readyMs: t, segments, tier };
}

function title(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

/** Time for a non-spin feature's middle part (respins, picks, wheel spins). */
export function bonusMs(
  f: { kind?: string; title: string; data?: unknown },
  t: TimingProfile,
): { ms: number; label: string } {
  if (f.kind === "holdAndWin") {
    const d = f.data as HoldAndWinRun;
    const landed = d.steps.reduce((a, s) => a + s.landed.length, 0);
    const cells = d.start.length + landed;
    const ms =
      d.start.length * LOCK_MS +
      d.steps.length * t.respinMs +
      landed * LOCK_MS +
      cells * t.collectStepMs +
      (d.full ? FULL_GRID_MS : 0);
    return { ms, label: `${title(f.title)} · ${d.steps.length} respins` };
  }
  const d = f.data as { picks?: unknown[]; spins?: unknown[] } | undefined;
  if (f.kind === "pick") {
    const n = d?.picks?.length ?? 0;
    return { ms: n * (t.pickRevealMs + 400), label: `${title(f.title)} · ${n} picks` };
  }
  if (f.kind === "wheel") {
    const n = d?.spins?.length ?? 1;
    return {
      ms: n * (t.wheelSpinMs + 900),
      label: `${title(f.title)} · ${n} spin${n === 1 ? "" : "s"}`,
    };
  }
  return { ms: 0, label: title(f.title) };
}
