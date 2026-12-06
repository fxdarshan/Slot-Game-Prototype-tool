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
| D8 | Studio visual direction | A · Midnight Studio (see `design/visual-directions.html`) | Confirmed | Darshan | 2026-12-06 | Phase 1 |
| D9 | Repo layout | pnpm monorepo: `apps/` (studio, player) + `packages/` (schema, engine, features, presenter, simulator, manifest, templates) | Decided | Claude | 2026-12-06 | All |
| D11 | Phase 1 HUD | The player HUD (balance, bet, spin, win, auto) is React under the stage, not drawn in Pixi. The standalone player gets its own HUD in Phase 2. | Decided | Claude | 2026-12-06 | Phase 1–2 |
| D12 | Starter template maths | Classic lines ≈ 92.5% RTP, a win 1 spin in 3.0; 243 Ways ≈ 94%, 1 in 3.1 (1M spins). Demo maths only. | Decided | Claude | 2026-12-06 | Phase 1 |
| D13 | Product name | **MockD** (repo name unchanged; internal package scope stays `@sgpt/*`) | Confirmed | Darshan | 2026-12-06 | All |
| D14 | Public test link | GitHub Pages from the `gh-pages` branch, rebuilt by `.github/workflows/pages.yml` on every push to main: https://fxdarshan.github.io/Slot-Game-Prototype-tool/ | Confirmed | Darshan | 2026-12-06 | All |
| D15 | Feature settings panels | Feature modules (`packages/features`) stay UI-free; each module's settings panel lives in the studio, keyed by module type. Same contract otherwise (architecture §8.1). | Decided | Claude | 2026-12-06 | Phase 2+ |
| D16 | Player HUD | The exported player uses a small plain-DOM HUD (no React) to stay light: 795 KB single file. | Decided | Claude | 2026-12-06 | Phase 2 |
| D17 | Grid handles on the stage | Grid size is set with steppers in the Grid panel; dragging grid handles on the stage is deferred (plan risk fallback). Layout zones *are* draggable on the stage. | Decided | Claude | 2026-12-06 | Phase 2 |
| D18 | Projects storage | Autosave in the browser (IndexedDB) plus `.slotproj` zip files; nothing leaves the computer unless exported. | Decided | Claude | 2026-12-06 | Phase 2 |
| D19 | New-spin motion for tumble games | "Drop" spin as in real tumble games: all symbols fall off the screen, the reels stay empty for `dropBlankMs` (default 35 ms ≈ 2 frames), then the new symbols fall in from the top. `spin.style` = auto/reels/drop; auto picks drop for tumble games. | Confirmed | Darshan | 2026-12-06 | 0.2.2 (0.2.1 tried a no-gap stack drop; changed at Darshan's request) |
| D10 | Tooling versions | Node 22+, pnpm 10, TypeScript 5.9, Vite 7, React 19, Tailwind 4, Vitest 4, Playwright | Decided | Claude | 2026-12-06 | All |

## How to change a decision
1. Edit the row: new choice, status `Confirmed` or `Changed`, and today's date.
2. Add a line to [`progress.md`](./progress.md).
3. If it affects the architecture, add or update an ADR in [`adr/`](./adr/).
