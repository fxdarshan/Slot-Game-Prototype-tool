# Decisions log

Decisions that change what gets built. **Provisional** means the default from the implementation plan is in use until Darshan confirms or changes it. Changing a provisional decision is cheap until the phase listed under "Affects" starts.

| # | Decision | Choice | Status | Owner | Date | Affects |
|---|---|---|---|---|---|---|
| D1 | Templates first | Classic 5×3 lines (20 lines), 243 Ways, Cluster 7×7 tumble | Provisional (default) | Darshan | 2026-12-06 | Phase 1–2 |
| D2 | Art formats at MVP | PNG, WebP and sprite sheets; Spine 2D and Lottie in Phase 4 | Provisional (default) | Darshan | 2026-12-06 | Phase 2 |
| D3 | Sound placeholders | Simple optional cues (spin, stop, win, feature) in Phase 3 | Provisional (default) | Darshan | 2026-12-06 | Phase 3 |
| D4 | A/B compare at MVP | No; Phase 4 | Provisional (default) | Darshan | 2026-12-06 | Phase 2/4 |
| D5 | Branding on exports | Neutral; studio name can be set in settings | Provisional (default) | Darshan | 2026-12-06 | Phase 2 |
| D6 | Audience for shared demos | Internal first; a "clean client export" option in Phase 2 | Provisional (default) | Darshan | 2026-12-06 | Phase 2 |
| D7 | First real test game | *The Lost Gold Train*, once its GDD and pay table are shared | Provisional (default) | Darshan | 2026-12-06 | Phase 3 |
| D8 | Studio visual direction | A · Midnight Studio (see `design/visual-directions.html`) | Provisional (recommended) | Darshan | 2026-12-06 | Phase 1 |
| D9 | Repo layout | pnpm monorepo: `apps/` (studio, player) + `packages/` (schema, engine, features, presenter, simulator, manifest, templates) | Decided | Claude | 2026-12-06 | All |
| D10 | Tooling versions | Node 22+, pnpm 10, TypeScript 5.9, Vite 7, React 19, Tailwind 4, Vitest 4, Playwright | Decided | Claude | 2026-12-06 | All |

## How to change a decision
1. Edit the row: new choice, status `Confirmed` or `Changed`, and today's date.
2. Add a line to [`progress.md`](./progress.md).
3. If it affects the architecture, add or update an ADR in [`adr/`](./adr/).
