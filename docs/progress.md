# Progress log

One line per merged task. Newest first.

## Phase 2 — MVP: "See it spin"

| Date | Task | Notes |
|---|---|---|
| 2026-12-06 | Fix 0.2.2 | Darshan clarified the genre behaviour: on a new spin all symbols fall off, the screen is blank for 1–2 frames, then the new symbols fall from the top. Drop spin is now drop-out → empty → drop-in, both timed from the spin start. New symbols enter already moving. Measured from captured frames: the grid is fully empty for about 2–3 frames. |
| 2026-12-06 | Fix 0.2.1 | Darshan reported that tumble spins left the reels blank for a frame or two before new symbols dropped. Added a drop spin (old and new symbols fall as one stack per reel) plus a spin style setting and drop timings (D19). Checked with a frame-by-frame capture: no column is ever empty. |
| 2026-12-06 | P2-WP11 | 4 browser tests: shell; MVP flow (wizard → edit grid → add symbol → force free spins → export → play the export); tumble + near miss + big win + art drop; autosave + .slotproj round trip. Help dialog. |
| 2026-12-06 | P2-WP10 | Autosave to IndexedDB (waits for commit), recent projects, `.slotproj` zip save/open, duplicate as variation, undo/redo (Ctrl+Z/Y, slider drags merged), single-file playable export (reviewer/clean) with size shown; storage-off fallback message. |
| 2026-12-06 | P2-WP9 | Cheats: force free spins (module cheat), near miss, big win and mega win (seed search), paint a grid; replay; speed ¼×–Turbo; pause; safe-area and phone-crop overlays. |
| 2026-12-06 | P2-WP8 | Assets panel: drop PNG/WebP/JPEG onto symbols, land/win sprite sheets (frames, columns, fps), backgrounds (base and free spins), frame and logo; live swap; revert. |
| 2026-12-06 | P2-WP7 | Look panel: greybox/colour, highlight toggles (lines, frames, dim, cycle), Big/Mega/Epic tiers with celebrations, drag-and-resize layout zones per orientation, portrait preview. |
| 2026-12-06 | P2-WP6 | Feature module contract + registry (`packages/features`); free spins module: awards table, retriggers, max spins, multiplier, own reel weights, paytable overrides; intro → counter → retrigger banner → outro presentation; feature gallery with Phase 3/4 cards; bonus order. |
| 2026-12-06 | P2-WP5 | Tumble engine (remove, drop, refill, re-evaluate, cap, multiplier ladder) and presentation (step wins, pop, gravity drop, ×N badge); stop order (left→right, together, seeded random); anticipation. |
| 2026-12-06 | P2-WP4 | Weights per reel with live frequency bars, base/free-spin reel sets, copy to all reels, volatility presets, 20k-round quick estimate with features. |
| 2026-12-06 | P2-WP3 | Symbols: add/remove, rename everywhere, kind, wild substitutions, shape, colour, label. Paytable matrix with live in-game preview. |
| 2026-12-06 | P2-WP2 | Basics (name, orientation, bet levels, pay basis, max win, multiplier rule) and Grid (reels/rows steppers, irregular reels, lines/ways, line library, click-to-draw line editor, both ways); plain-language problems shown per field, per panel and in the top bar. |
| 2026-12-06 | P2-WP1 | Templates: Classic 5×3, 243 Ways, Tumble 6×5, Blank, Cluster 7×7 (Phase 3 preview); 3-step wizard on first run and from New game. |
| 2026-12-06 | — | Schema v2 with v1 → v2 migration; engine rounds (base + feature), cheat helpers; all templates re-tuned to 93–95% demo RTP over 1M rounds (D12). |

### Phase 2 acceptance

| Criterion | Result |
|---|---|
| A new artist builds a playable custom 5×3 lines game with free spins in under 10 minutes, without help | ⏳ needs your artists — the wizard gets to a playable game in 3 clicks |
| Switching normal ↔ tumble or changing grid size updates the demo in under 2 s | ✅ measured 1.0–1.2 s in a software-rendered test browser |
| Free spins, near miss and big win can each be forced and replayed at 0.25× | ✅ |
| Exported HTML opens and plays offline (Chrome, Edge, Safari desktop and mobile) | ✅ Chromium (browser test opens the downloaded file); ⏳ Safari and mobile need a manual check |
| No JSON or code visible in the normal UI | ✅ |
| Performance: 60 fps at 6×5 tumble with 10+ cascades | ⏳ needs a real machine |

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
