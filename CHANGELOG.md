# Changelog

All notable changes to the Slot Game Prototype Tool. Dates are in IST.

## [0.0.1] — 2026-12-06 · Phase 0: Setup and decisions

### Added
- pnpm monorepo: `apps/studio`, `apps/player`, and packages `schema`, `engine`, `features`, `presenter`, `simulator`, `manifest`, `templates`.
- Tooling: TypeScript (strict), ESLint (with engine purity rules: no DOM, timers or `Math.random`), Prettier, Vitest, Playwright.
- GitHub Actions CI: lint → type-check → unit tests → build → end-to-end, with the builds uploaded as artifacts.
- Studio shell with the final layout (top bar, setup rail, panel drawer, stage, test panel, event timeline), themed with Direction A tokens.
- Standalone player that builds to a single HTML file.
- Design: three visual directions to compare, a placeholder style sheet, and design tokens.
- Docs: decisions log (D1–D10), ADRs 001–007, README, progress log. Project docs moved into `docs/`.
