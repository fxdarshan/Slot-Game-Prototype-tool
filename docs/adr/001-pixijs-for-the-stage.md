# ADR 001: PixiJS for the game stage

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** `docs/architecture.md` §19

## Context
The demo must hold 60 fps with spinning reels, long tumble chains, glows and masks, on laptops and phones. It must also host imported art (images, sprite sheets, and later Spine and Lottie).

## Decision
Use **PixiJS v8** (WebGL, with WebGPU where available) for the stage. The editor UI stays in React and is not drawn on the canvas.

## Alternatives considered
- Phaser: a full game framework with physics, scenes and input we don't need; heavier, and its scene model fights our event-driven presenter.
- Plain Canvas 2D or DOM: simpler, but too slow for cascades and effects at 60 fps on mobile.

## Consequences
Mature sprite batching, masks and filters; `pixi-spine` exists for Phase 4. The team must learn the Pixi scene graph. Rendering code is confined to `packages/presenter`.
