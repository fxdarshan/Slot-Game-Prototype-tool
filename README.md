# MockD

**MockD** (short for *mock demo*) is a no-code slot prototype studio that turns a slot game setup (grid, symbols, pay table, spin type, features and a little maths) into a **playable demo with placeholder art**. The team can see the game working, and tweak it, before production begins. It is built for artists and animators, not as a coding tool.

> **Status:** Phase 2 (MVP) complete, awaiting the artist hands-on session. Build a game from a template, edit everything, add free spins and tumbles, drop in art, force outcomes, and export a playable HTML file.

## Try it

**Live demo: [https://fxdarshan.github.io/Slot-Game-Prototype-tool/](https://fxdarshan.github.io/Slot-Game-Prototype-tool/)** (studio at [/studio/](https://fxdarshan.github.io/Slot-Game-Prototype-tool/studio/)). It rebuilds automatically on every push to `main`.


- First visit: the wizard picks a template, grid and spin type, and lands on a playable game.
- **Left panels** edit the game live: Basics, Grid, Symbols, Paytable, Maths, Spin, Features, Look, Assets.
- **Spin** or press the **space bar**; press again to hurry. **Auto** keeps spinning.
- **Test & review** (right): force free spins, a near miss or a big win; paint a grid; replay; ¼× to Turbo; pause; safe-area and phone overlays.
- **Project menu** (game name, top left): save or open `.slotproj` files, duplicate as a variation, recent projects. Work also saves itself in the browser.
- **Share / Export**: one HTML file that plays offline (reviewer version with cheats, or clean).
- Undo and redo with Ctrl+Z / Ctrl+Y. Add `?speed=4` to the address to start faster.

## Documents

| Document | What it covers |
|---|---|
| [Problem statement](docs/problems_statement.md) | Why the tool exists, who it's for, scope and success criteria |
| [Architecture](docs/architecture.md) | How it's built: config → engine → events → presenter |
| [Implementation plan](docs/implementation_plan.md) | Phases 0–4, work packages, acceptance criteria |
| [Decisions log](docs/decisions.md) | Open and settled decisions (D1–D10) |
| [Design tokens](docs/design/design-tokens.md) | Colours, type, shape, layout and placeholder rules |
| [Visual directions](docs/design/visual-directions.html) | Three studio looks to choose from (open in a browser) |
| [Placeholder style sheet](docs/design/placeholder-style-sheet.html) | Greybox and colour-coded symbols and animation states |
| [ADRs](docs/adr/README.md) | Architecture decision records 001–007 |
| [Progress log](docs/progress.md) · [Changelog](CHANGELOG.md) | What has been done |

## Run it locally

You need **Node 22+** and **pnpm 10** (`npm install -g pnpm`, or `corepack enable`).

```bash
pnpm install        # once
pnpm dev            # studio at http://localhost:5173
pnpm dev:player     # standalone player
```

## Checks

```bash
pnpm lint           # ESLint
pnpm typecheck      # TypeScript (strict)
pnpm test           # Vitest unit tests
pnpm build          # studio + single-file player
pnpm e2e            # Playwright end-to-end (run `pnpm build` first)
pnpm build:site     # public site (landing page + studio + design pages) in site-dist/
pnpm check          # lint + typecheck + test + build
```

The first time you run end-to-end tests, install the browser with `pnpm exec playwright install chromium`. To use a Chromium that's already installed, set `PW_CHROMIUM_PATH` to its path.

## Repository layout

```
apps/
  studio/        Editor: setup panels around a live game stage (React + Tailwind)
  player/        Standalone player, built to ONE html file for sharing
packages/
  schema/        GameConfig schemas, defaults, migrations, validation      ✅ Phase 1
  engine/        Pure TS slot engine: RNG, evaluators, spin pipeline       ✅ Phase 1
  presenter/     Timeline player, PixiJS stage, placeholders, asset swap   ✅ Phase 1
  templates/     Starter games                                             ✅ Phase 1
  features/      Feature modules: free spins ✅, wilds, Hold & Win…        ✅ Phase 2 (contract + free spins)
  simulator/     Web Worker stats runner (demo maths)                      (Phase 2+)
  manifest/      Asset & animation list generator                          (Phase 3)
docs/            Problem statement, architecture, plan, decisions, design, ADRs
tests/
  engine/        Golden spin tests
  e2e/           Playwright flows
```

## Working rules
- `main` is always playable. Work happens on `p<phase>/<wp>-<slug>` branches.
- Commit messages start with the task ID, for example `P1-WP2-T3: lines evaluator`.
- After every change: update the docs, rebuild, push, and copy the docs and builds to the local project folder.
