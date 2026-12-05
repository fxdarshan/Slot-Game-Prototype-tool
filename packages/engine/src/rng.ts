/**
 * Seeded random numbers (ADR 006). xoshiro128** seeded through splitmix32.
 * Every random draw in the engine comes from here, so any spin replays exactly from its seed.
 */
export interface Rng {
  /** Unsigned 32-bit integer. */
  u32(): number;
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [0, n). */
  int(n: number): number;
}

function splitmix32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
}

export function createRng(seed: number): Rng {
  const sm = splitmix32(seed);
  let a = sm(),
    b = sm(),
    c = sm(),
    d = sm();
  if ((a | b | c | d) === 0) a = 1;

  const u32 = (): number => {
    const result = Math.imul(rotl(Math.imul(b, 5) >>> 0, 7), 9) >>> 0;
    const t = (b << 9) >>> 0;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = rotl(d, 11);
    return result;
  };
  return {
    u32,
    next: () => u32() / 4294967296,
    int: (n) => Math.floor((u32() / 4294967296) * n),
  };
}

function rotl(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/** Derive the seed for spin number `index` of a session, so spins are independent and replayable. */
export function spinSeed(sessionSeed: number, index: number): number {
  return splitmix32((sessionSeed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0)();
}

/** A fresh session seed. Uses the platform's crypto source when available (outside the engine core). */
export function randomSeed(): number {
  const g = globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } };
  if (g.crypto?.getRandomValues) return g.crypto.getRandomValues(new Uint32Array(1))[0]!;
  return (Date.now() ^ 0x5bd1e995) >>> 0;
}
