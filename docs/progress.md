# Progress log

One line per merged task. Newest first.

## Phase 1 — Foundations: "It spins"

| Date | Task | Notes |
|---|---|---|
| 2026-12-06 | — | Renamed to MockD. Public site on GitHub Pages with a landing page, studio and design pages; auto-published on push to main. |
| 2026-12-06 | P1-WP4-T1–T5 | Studio plays the game: HUD (balance, bet ±, spin/hurry, win, auto; space bar), test panel (last spin + replay, speed ¼–2×, look, session stats, new session), event timeline strip with playhead, template switcher. Setup panels show the game read-only; timings and look can be tried live. |
| 2026-12-06 | P1-WP3-T1–T7 | Presenter: Pixi v8 stage at 1920×1080 with letterbox, greybox/colour placeholder textures, pooled masked reels with wind-up, constant-speed spin, staggered stops with bounce and land squash, GSAP timeline (global time scale = slow motion), wins: lines, frames, dimming, pulsing, total count-up, cycling labels. |
| 2026-12-06 | P1-WP2-T1–T9 | Engine: xoshiro128** RNG, weighted grids, lines (incl. both ways, wild-vs-symbol best pay), ways, scatters, 9-stage pipeline with hooks, forced-grid cheat stage, max-win cap, sessions with replay. 10 hand-checked grids, 5,000-grid cross-check against an independent reference, 40 golden spins. |
| 2026-12-06 | P1-WP1-T1–T5 | Schema v1 (Zod): config, defaults, plain-language cross-rules with field paths, compiler, migration framework. Two templates: Classic 5×3 · 20 lines and 243 Ways. |

### Phase 1 acceptance

| Criterion | Result |
|---|---|
| 1,000 consecutive auto-spins with no errors | ✅ engine: 1,000-spin sessions on both templates; browser: 100 auto-spins per template, no console errors |
| 60 fps on a mid-range laptop | ⏳ needs a check on a real machine (headless test browsers render in software) |
| Replaying a seed shows the identical spin | ✅ engine test + browser test |
| Golden and unit tests pass in CI | ✅ 92 tests |
| Wins match a hand-checked sheet of 10 grids | ✅ `packages/engine/src/engine.test.ts` |
| Demo checkpoint: Darshan confirms reel and win feel | ⏳ awaiting review |

## Phase 0 — Setup and decisions

| Date | Task | Notes |
|---|---|---|
| 2026-12-06 | P0-WP3-T1–T5 | Monorepo, tooling, CI, README, CHANGELOG, ADRs 001–007; docs moved to `docs/`. Studio shell and single-file player build. Lint, type-check, unit tests, build and e2e pass. |
| 2026-12-06 | P0-WP2-T1–T3 | Three visual directions (`design/visual-directions.html`), placeholder style sheet, design tokens. Direction A applied provisionally. |
| 2026-12-06 | P0-WP1 | Decisions D1–D7 recorded with plan defaults (provisional); D8–D10 added. |
| 2026-12-05 | — | Problem statement, architecture and implementation plan written. |

## Phase 0 acceptance

| Criterion | Result |
|---|---|
| `pnpm dev` opens an empty studio shell page | ✅ |
| `pnpm test` and `pnpm build` pass (CI) | ✅ locally; CI runs on push |
| D1–D7 recorded with owner and date | ✅ provisional, awaiting confirmation |
| Visual direction chosen | ✅ Direction A · Midnight Studio (D8) |
