# Changelog

All notable changes to MockD (the slot game prototype tool). Dates are in IST.

## [0.3.0-alpha.1] — 2026-12-06 · Phase 3, part 1: new mechanics

### Added
- **Cluster pays**: groups of 5+ touching symbols pay by size band; wilds join any group. Outlines and size tags on wins.
- **MegaWays**: reels land with 2–7 symbols each spin (height odds per reel); live ways counter; symbols rescale per reel.
- **Wild modules**: expanding wilds (on win or always), sticky wilds (stay N spins, never tumbled away), random wilds (chance, count odds, reels, no-win only).
- **Multiplier modules**: multiplier symbols (multiply the whole spin win, or wilds that multiply their own wins) and multiplier spots (cells that grow where wins pop).
- **Hold & Win**: cash values and jackpot labels, respins that reset, own grid size, full-grid Grand, collect sequence; cheats "Force Hold & Win" and "nearly full, 1 respin".
- Templates: **Cluster 7×7 · Tumble**, **MegaWays 6 reels**, **Hold & Win 5×3** (all 94–97% demo RTP).
- Simulator core package (chunked, mergeable stats with a win histogram and volatility index).
- Each modifier can act in the base game, free spins, or both.

### Changed
- Scatter pays are now bands: 6 scatters pay the "5" value when there's no "6".
- Reels land on the generated grid; modifiers then change it on screen (events after landing).

## [0.2.2] — 2026-12-06 · Tumble new spin, as in real tumble games

### Changed
- **Tumble games: new spin now clears the screen.** On every new spin, all symbols fall off the bottom of the screen reel by reel. The reels stay empty for a moment (35 ms ≈ 2 frames by default), then all the new symbols fall in from the top, reel by reel. This replaces the 0.2.1 "stack" drop, which never emptied the screen.
- The new symbols enter already moving, so they're visible from their first frame. The empty moment is exactly what the slider says.
- Spin panel → Drop timing: **Old symbols fall off**, **Empty screen**, **New symbols fall in**, **Delay between rows**, plus Delay between reels (Tumble 6×5 template: 40 ms).

## [0.2.1] — 2026-12-06 · Tumble spin fix

### Fixed
- **Tumble games: no more blank reels on a new spin.** A tumble game's new spin used the classic spinning-strip motion. The old symbols scrolled off, and for a moment the reels showed nothing before the new symbols arrived. Tumble games now use a **drop** spin: each reel's new column sits directly on top of the old one, and the whole stack falls together. Old symbols leave through the bottom while new ones fill in from above, reel by reel, so a reel is never empty.

### Added
- Spin panel → **New spin style**: Auto (drop for tumble games, spinning reels otherwise), Spin reels, or Drop. Drop has its own timing: delay between reels, drop time, and delay between symbols.

## [0.2.0] — 2026-12-06 · Phase 2: MVP, "See it spin"

### Added
- **Everything is editable**: Basics, Grid (irregular reels, line editor), Symbols, Paytable, Maths (weights, volatility presets, quick estimate), Spin (normal/tumble, stop order, anticipation, all timings), Features, Look (highlight, win tiers, layout zones, portrait), Assets.
- **Tumbling spins** with a multiplier ladder; **free spins** module with retriggers, multiplier and its own reels; **Big/Mega/Epic** celebrations; anticipation.
- **Art swap**: drop images and sprite sheets onto symbols, backgrounds, frame and logo.
- **Cheats**: force free spins, near miss, big/mega win, paint a grid; pause; turbo; safe-area and phone overlays.
- **Projects**: first-run wizard, templates (Classic, 243 Ways, Tumble 6×5, Blank), autosave in the browser, recent projects, `.slotproj` files, duplicate as variation, undo/redo.
- **Share**: export one HTML file (reviewer or clean) that plays offline.
- Schema v2 (with automatic upgrade of v1 games), feature module contract (`packages/features`).

### Changed
- Templates re-tuned with features included: 93–95% demo RTP over 1M rounds each.

## [0.1.0] — 2026-12-06 · Phase 1: Foundations, "It spins"

### Added
- **Playable greybox game in the studio**: Classic 5×3 · 20 lines and 243 Ways templates.
- Engine: seeded RNG, weighted reels, lines / ways / scatter evaluators, spin pipeline with hooks, max-win cap, replayable sessions.
- Presenter: PixiJS stage with placeholder symbols, spinning reels with staggered bouncy stops, win lines, frames, count-up and win cycling.
- Studio: play controls (space bar spins, press again to hurry, auto), replay last spin, speed ¼×–2×, greybox / colour-coded looks, live timing sliders, event timeline, session stats, read-only setup panels, quick RTP estimate.
- Tests: 92 unit, engine and golden tests; 3 browser tests including 200 auto-spins.

### Changed
- The tool is now called **MockD** (D13).
- Direction A · Midnight Studio confirmed as the studio look (D8).
- Public site on GitHub Pages (https://fxdarshan.github.io/Slot-Game-Prototype-tool/), republished on every push to main (D14).

## [0.0.1] — 2026-12-06 · Phase 0: Setup and decisions

### Added
- pnpm monorepo: `apps/studio`, `apps/player`, and packages `schema`, `engine`, `features`, `presenter`, `simulator`, `manifest`, `templates`.
- Tooling: TypeScript (strict), ESLint (with engine purity rules: no DOM, timers or `Math.random`), Prettier, Vitest, Playwright.
- GitHub Actions CI: lint → type-check → unit tests → build → end-to-end, with the builds uploaded as artifacts.
- Studio shell with the final layout (top bar, setup rail, panel drawer, stage, test panel, event timeline), themed with Direction A tokens.
- Standalone player that builds to a single HTML file.
- Design: three visual directions to compare, a placeholder style sheet, and design tokens.
- Docs: decisions log (D1–D10), ADRs 001–007, README, progress log. Project docs moved into `docs/`.
