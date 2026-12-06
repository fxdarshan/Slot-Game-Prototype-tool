/**
 * @sgpt/simulator — plays many rounds and aggregates statistics (architecture.md §11).
 * Demo maths, not certified. The core here is pure and chunkable, so the studio can run it in a
 * Web Worker and stream partial results (P3-WP7).
 */
import type { CompiledGame } from "@sgpt/schema";
import { playRound, spinSeed, type FeatureRuntime, type RoundResult } from "@sgpt/engine";

/** Win-size buckets as multiples of the total bet (lower bounds). */
export const BUCKETS = [0, 0.000001, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 5000] as const;
export const BUCKET_LABELS = [
  "No win",
  "< 1×",
  "1–2×",
  "2–5×",
  "5–10×",
  "10–25×",
  "25–50×",
  "50–100×",
  "100–250×",
  "250–500×",
  "500–1,000×",
  "1,000–5,000×",
  "5,000×+",
] as const;

export interface FeatureStats {
  id: string;
  title: string;
  triggers: number;
  /** Total won inside the feature (multiples of the bet, summed). */
  won: number;
  max: number;
}

export interface SimStats {
  rounds: number;
  /** Everything below is in multiples of the total bet (bet = 1). */
  won: number;
  baseWon: number;
  sumSq: number;
  hits: number;
  max: number;
  maxSeed: number;
  capped: number;
  buckets: number[];
  features: Record<string, FeatureStats>;
  ms: number;
}

export function emptyStats(features: FeatureRuntime[] = []): SimStats {
  return {
    rounds: 0,
    won: 0,
    baseWon: 0,
    sumSq: 0,
    hits: 0,
    max: 0,
    maxSeed: 0,
    capped: 0,
    buckets: BUCKETS.map(() => 0),
    features: Object.fromEntries(
      features.map((f) => [f.id, { id: f.id, title: f.title, triggers: 0, won: 0, max: 0 }]),
    ),
    ms: 0,
  };
}

export function bucketOf(x: number): number {
  let b = 0;
  for (let i = 0; i < BUCKETS.length; i++) if (x >= BUCKETS[i]!) b = i;
  return b;
}

/** Add one round (played at total bet 1) to the stats. */
export function addRound(s: SimStats, r: RoundResult): void {
  const x = r.totalWin / r.totalBet;
  s.rounds++;
  s.won += x;
  s.baseWon += r.base.totalWin / r.totalBet;
  s.sumSq += x * x;
  if (x > 0) s.hits++;
  if (x > s.max) {
    s.max = x;
    s.maxSeed = r.seed;
  }
  if (r.capped) s.capped++;
  s.buckets[bucketOf(x)]!++;
  if (r.feature) {
    const f = (s.features[r.feature.id] ??= {
      id: r.feature.id,
      title: r.feature.title,
      triggers: 0,
      won: 0,
      max: 0,
    });
    const fx = (r.totalWin - r.base.totalWin) / r.totalBet;
    f.triggers++;
    f.won += fx;
    f.max = Math.max(f.max, fx);
  }
}

export function mergeStats(a: SimStats, b: SimStats): SimStats {
  const out: SimStats = {
    rounds: a.rounds + b.rounds,
    won: a.won + b.won,
    baseWon: a.baseWon + b.baseWon,
    sumSq: a.sumSq + b.sumSq,
    hits: a.hits + b.hits,
    max: Math.max(a.max, b.max),
    maxSeed: a.max >= b.max ? a.maxSeed : b.maxSeed,
    capped: a.capped + b.capped,
    buckets: a.buckets.map((v, i) => v + (b.buckets[i] ?? 0)),
    features: { ...a.features },
    ms: a.ms + b.ms,
  };
  for (const [id, f] of Object.entries(b.features)) {
    const g = out.features[id];
    out.features[id] = g
      ? { ...g, triggers: g.triggers + f.triggers, won: g.won + f.won, max: Math.max(g.max, f.max) }
      : { ...f };
  }
  return out;
}

export interface ChunkOptions {
  seed: number;
  /** Index of the first round in this chunk (rounds use spinSeed(seed, index)). */
  start: number;
  count: number;
}

/** Play rounds [start, start + count) at total bet 1. Deterministic for a seed. */
export function runChunk(
  game: CompiledGame,
  features: FeatureRuntime[],
  opts: ChunkOptions,
): SimStats {
  const s = emptyStats(features);
  const t0 = performance.now();
  let carry = {};
  for (let i = opts.start; i < opts.start + opts.count; i++) {
    const r = playRound(game, { totalBet: 1, seed: spinSeed(opts.seed, i), features, carry });
    carry = r.carryOut;
    addRound(s, r);
  }
  s.ms = performance.now() - t0;
  return s;
}

/** Convenience: play n rounds in one go. */
export function simulate(
  game: CompiledGame,
  features: FeatureRuntime[],
  n: number,
  seed = 1,
): SimStats {
  return runChunk(game, features, { seed, start: 0, count: n });
}

export interface Summary {
  rounds: number;
  rtp: number;
  baseRtp: number;
  hitRate: number;
  /** Standard deviation of the round win (× bet): the volatility index. */
  sd: number;
  volatility: "Low" | "Medium" | "High" | "Very high";
  max: number;
  features: (FeatureStats & { every: number; rtp: number; average: number })[];
  buckets: { label: string; count: number; share: number }[];
}

export function summarise(s: SimStats): Summary {
  const n = Math.max(1, s.rounds);
  const mean = s.won / n;
  const sd = Math.sqrt(Math.max(0, s.sumSq / n - mean * mean));
  const volatility = sd < 4 ? "Low" : sd < 9 ? "Medium" : sd < 18 ? "High" : "Very high";
  return {
    rounds: s.rounds,
    rtp: mean * 100,
    baseRtp: (s.baseWon / n) * 100,
    hitRate: s.hits ? n / s.hits : Infinity,
    sd,
    volatility,
    max: s.max,
    features: Object.values(s.features).map((f) => ({
      ...f,
      every: f.triggers ? n / f.triggers : Infinity,
      rtp: (f.won / n) * 100,
      average: f.triggers ? f.won / f.triggers : 0,
    })),
    buckets: s.buckets.map((count, i) => ({ label: BUCKET_LABELS[i]!, count, share: count / n })),
  };
}

export const packageInfo = {
  name: "@sgpt/simulator",
  implementedInPhase: 3,
} as const;
