# ADR 002: The engine emits events; the presenter decides timing

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** `docs/architecture.md` §19

## Context
The same spin logic must run in the live demo, in a headless simulator (millions of spins), in tests, in cheats and in replays.

## Decision
The engine is pure TypeScript and returns a `SpinResult` with an ordered list of `GameEvent`s. It never touches time, the DOM or rendering. The presenter turns events into a GSAP timeline using the timing profile.

## Alternatives considered
- The engine drives animation directly: blocks the simulator and replays, and mixes timing into maths.

## Consequences
Slow motion, step-through, timeline scrubbing and recording become straightforward. Every visible change must have an event, which modules must remember to emit (enforced by review and golden tests). ESLint blocks DOM and timer globals inside `packages/engine`.
