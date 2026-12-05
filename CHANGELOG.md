# Changelog

All notable changes to MockD (the slot game prototype tool). Dates are in IST.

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
