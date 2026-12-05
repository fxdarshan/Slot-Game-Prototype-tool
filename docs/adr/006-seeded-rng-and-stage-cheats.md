# ADR 006: Seeded RNG and stage-override cheats

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** `docs/architecture.md` §19

## Context
Artists need to see specific outcomes on demand (free spins, near miss, big win) that behave exactly like real play, and any spin must be reproducible for review and bug reports.

## Decision
All randomness comes from a seeded RNG (`xoshiro128**`), with a sub-seed per spin. Cheats replace one pipeline stage (for example, the generated grid) or search seeds for a wanted result; every later stage runs normally. ESLint blocks `Math.random` in the engine and schema packages.

## Alternatives considered
- Fake outcome tables: easy, but diverge from real behaviour as features interact.

## Consequences
Any spin replays from `(config, seed)`. Forced outcomes stay honest.
