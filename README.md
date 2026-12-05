# Slot Game Prototype Tool

A no-code studio that turns a slot game setup (grid, symbols, pay table, spin type, features and a little maths) into a **playable demo with placeholder art**. The team can see the game working, and tweak it, before production begins. It is built for artists and animators, not as a coding tool.

> **Status:** Phase 0 complete (setup and decisions). The studio opens as an empty shell; the first playable game arrives in Phase 1.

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
pnpm check          # lint + typecheck + test + build
```

The first time you run end-to-end tests, install the browser with `pnpm exec playwright install chromium`. To use a Chromium that's already installed, set `PW_CHROMIUM_PATH` to its path.

## Repository layout

```
apps/
  studio/        Editor: setup panels around a live game stage (React + Tailwind)
  player/        Standalone player, built to ONE html file for sharing
packages/
  schema/        GameConfig schemas, defaults, migrations, validation      (Phase 1)
  engine/        Pure TS slot engine: RNG, evaluators, spin pipeline       (Phase 1)
  presenter/     Timeline player, PixiJS stage, placeholders, asset swap   (Phase 1)
  templates/     Starter games                                             (Phase 1)
  features/      Feature modules: free spins, wilds, Hold & Win…           (Phase 2+)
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
