# MockD — Architecture

| | |
|---|---|
| **Document** | Technical architecture, v0.1 |
| **Date** | 5 December 2026 |
| **Based on** | [`problems_statement.md`](./problems_statement.md) v0.1 |
| **Repo** | `fxdarshan/Slot-Game-Prototype-tool` |

---

## 1. Purpose

This document describes how the MockD is built. It explains:

- how a user's visual setup becomes a **game config**
- how one **engine** turns that config into spin results
- how a **presenter** plays those results as a game artists can review
- how the same config also drives the **simulator**, the **asset list** and the **exports**

It is written for the people building the tool. Product goals, users and scope are in the problem statement and are not repeated here.

---

## 2. Architectural principles

| # | Principle | What it means in practice |
|---|---|---|
| P1 | **Config is the single source of truth** | The whole game is one versioned, serialisable `GameConfig` object. The UI edits it; everything else reads it. Nothing about the game lives only in UI state or code. |
| P2 | **Logic and presentation are separate** | The **engine** is pure TypeScript with no rendering, timers or DOM. It returns a `SpinResult` made of ordered **events**. The **presenter** turns those events into motion. The same engine runs in the demo, the simulator (in a Web Worker) and the tests. |
| P3 | **Features are plug-in modules** | Each mechanic (free spins, random wilds, Hold & Win, …) is a self-contained module. It brings its own config schema, settings panel, engine hooks, presentation steps and asset declarations. Adding a feature never means editing the core. |
| P4 | **Deterministic and replayable** | All randomness comes from a seeded RNG. Any spin can be replayed exactly from `(config, seed)`. This powers cheats, slow-motion review, bug reports and recordings. |
| P5 | **Placeholder-first, art-swappable** | Every visual is requested by **asset ID** (for example `sym.H1.win`). A resolver returns the imported art if it exists, or a generated placeholder if not. Art can be swapped at any time with no other changes. |
| P6 | **Offline, no backend** | Everything runs in the browser. Storage is local. The shareable build is a single HTML file. |
| P7 | **Artist-facing, not developer-facing** | The UI never exposes JSON, code or engine terms. Debug views exist but are hidden behind a developer toggle. |

---

## 3. High-level system view

```mermaid
flowchart LR
    subgraph Editor["Editor (React UI)"]
        Panels["Setup panels<br/>Grid · Symbols · Paytable · Maths · Features · Look & Feel"]
        TestPanel["Test panel<br/>cheats · speed · overlays · record"]
        AssetPanel["Assets panel<br/>import · asset list"]
    end

    Store[("Project store<br/>GameConfig + Assets<br/>(Zustand + undo history)")]

    subgraph Core["Core (pure TS)"]
        Schema["Config schema<br/>validate · migrate · defaults"]
        Engine["Slot engine<br/>spin pipeline + feature modules"]
        Manifest["Asset manifest<br/>generator"]
    end

    subgraph Runtime["Demo runtime"]
        Presenter["Presenter<br/>timeline player"]
        Renderer["Renderer<br/>PixiJS stage"]
        Resolver["Asset resolver<br/>real art ↔ placeholders"]
    end

    Sim["Simulator<br/>(Web Worker × N)"]
    Persist[("Persistence<br/>IndexedDB autosave<br/>.slotproj files")]
    Export["Exporters<br/>standalone HTML · summary · asset CSV"]

    Panels --> Store
    AssetPanel --> Store
    Store --> Schema
    Schema --> Engine
    Schema --> Manifest
    TestPanel --> Engine
    Engine -- SpinResult events --> Presenter
    Presenter --> Renderer
    Resolver --> Renderer
    Store --> Resolver
    Schema --> Sim
    Store <--> Persist
    Store --> Export
    Manifest --> AssetPanel
```

**Main flow:**
1. The user edits a panel.
2. The store updates the `GameConfig`.
3. The schema validates it.
4. The demo hot-reloads with the new config.
5. The user presses Spin.
6. The engine returns a `SpinResult`.
7. The presenter plays its events on the PixiJS stage, using the current timing profile and assets.

---

## 4. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** (strict) | One typed model shared by the UI, engine, worker and exports. |
| Build | **Vite** + `vite-plugin-singlefile` | Fast development server, and it can bundle the standalone player into one HTML file. |
| Editor UI | **React 19** + **Radix UI** primitives + **Tailwind CSS** | Accessible building blocks for the panels, styled to a custom dark "game studio" look, not a stock admin theme. |
| State | **Zustand** + **Immer** + a custom undo/redo middleware | Simple global store with patch-based history. |
| Schema | **Zod** | Runtime validation, defaults and type inference from one definition. |
| Rendering | **PixiJS v8** (WebGL / WebGPU) | 60 fps sprites, masks, filters and text. Good mobile support. |
| Motion | **GSAP** (timeline-based) | Precise, scalable timing; slow motion through a global `timeScale`; easy step and seek. |
| Optional art runtimes | `pixi-spine` (Spine 2D), `lottie-web` (After Effects) | Phase 3 imports, loaded on demand. |
| Audio (optional) | **Howler.js** | Placeholder sound cues for timing reviews (open question 3). |
| Storage | **IndexedDB** (via `idb`), **JSZip** | Autosave and project archives with embedded art. |
| Recording | `canvas.captureStream()` + **MediaRecorder**; `gif.js` for GIF | Records in the browser with no server. |
| Simulation | **Web Workers** + **Comlink** | Runs millions of spins without freezing the UI. |
| Testing | **Vitest** (unit and engine), **Playwright** (end-to-end and visual) | |
| Lint and format | ESLint, Prettier | |

---

## 5. Repository layout

The repo is a pnpm monorepo, so the engine can be used without the editor (for example, by the simulator, tests or the exported player).

```
slot-game-prototype-tool/
├── apps/
│   ├── studio/                 # The editor app (React + Pixi demo stage)
│   │   ├── src/
│   │   │   ├── app/            # Shell, routing, layout, theme
│   │   │   ├── panels/         # Setup panels (Basics, Grid, Symbols, Paytable, Maths, Spin, Features, LookFeel, Assets)
│   │   │   ├── test-panel/     # Cheats, speed, overlays, recorder, event timeline
│   │   │   ├── components/     # Studio UI kit (cards, steppers, sliders, grid painter, line drawer…)
│   │   │   ├── store/          # Zustand project store, history, selectors
│   │   │   └── persistence/    # IndexedDB autosave, .slotproj import/export
│   │   └── index.html
│   └── player/                 # Minimal standalone player (no editor) → single-file export target
├── packages/
│   ├── schema/                 # GameConfig Zod schemas, defaults, migrations, validation rules
│   ├── engine/                 # Pure TS slot engine: RNG, grid gen, evaluators, pipeline, state machine
│   ├── features/               # Feature modules (one folder each) — engine + UI + presentation + assets
│   ├── presenter/              # Timeline player, Pixi scene graph, placeholder generator, asset resolver
│   ├── simulator/              # Worker entry, stats aggregation
│   ├── manifest/               # Asset & animation list generator, CSV/MD writers
│   └── templates/              # Starter game configs (Classic 5×3, 243 Ways, Cluster 7×7 tumble…)
├── docs/
│   ├── problems_statement.md
│   ├── architecture.md
│   └── adr/                    # Architecture decision records
└── tests/
    ├── engine/                 # Golden spin fixtures (config + seed → expected result)
    └── e2e/                    # Playwright flows
```

> Set up in Phase 0. Design references live in `docs/design/`, decisions in `docs/decisions.md`.

---

## 6. Data model: `GameConfig`

One versioned object describes a whole game. Below is a summary; the Zod schemas in `packages/schema` are the authority.

```ts
interface GameConfig {
  schemaVersion: number;              // for migrations
  meta: { id: string; name: string; themeNotes?: string; orientation: 'landscape' | 'portrait' | 'both' };

  bet: {
    levels: number[];                 // total bet values
    payBasis: 'lineBet' | 'totalBet' | 'virtualLineBet';
    maxWinX?: number;                 // cap as multiple of total bet
    multiplierMode: 'add' | 'multiply';
  };

  grid: GridConfig;                   // reels, rows (fixed / per-reel / MegaWays ranges + odds), horizontal reel
  paySystem: PaySystemConfig;         // lines | ways | megaways | cluster (+ bothWays, minCluster, line patterns)
  symbols: SymbolDef[];               // id, name, tier, kind, placeholder style, flags (wild substitutes, big size…)
  paytable: PaytableEntry[];          // symbol → pays by count / cluster size; scatter triggers
  reels: ReelsConfig;                 // mode: 'weights' | 'strips'; reel sets + selection odds

  spin: {
    mode: 'normal' | 'tumble';
    tumble?: { maxCascades?: number; multiplierLadder?: number[] };
    nudge?: NudgeConfig;
  };

  features: FeatureInstance[];        // ordered list of { type, id, enabled, config } — each validated by its module
  bonusHierarchy: string[];           // feature ids in trigger priority order

  presentation: PresentationConfig;   // timing profile, win tiers, highlight style, layout zones, audio cues
  assets: AssetBindings;              // assetId → imported asset ref (absent = placeholder)
}
```

### 6.1 Symbol definition

```ts
interface SymbolDef {
  id: string;                         // 'H1', 'L3', 'WILD', 'SCAT', 'CASH'…
  name: string;
  tier: 'low' | 'high' | 'special';
  kind: 'regular' | 'wild' | 'scatter' | 'multiplier' | 'cash' | 'collect'
      | 'jackpot' | 'collection' | 'mystery' | 'blocker';
  size?: { w: number; h: number };    // big symbols (2×2, 3×3…)
  substitutes?: string[] | 'all';     // wilds
  values?: WeightedValue[];           // cash / multiplier values with odds
  placeholder: { shape: 'box' | 'circle' | 'diamond' | 'hex' | 'star'; color: string; label: string };
}
```

### 6.2 Config lifecycle

```mermaid
flowchart LR
    T[Template or blank] --> D[applyDefaults]
    F[.slotproj file] --> M[migrate to current schemaVersion] --> D
    D --> V{validate<br/>schema + cross-rules}
    V -- errors --> W[Panel warnings<br/>plain language]
    V -- ok --> C[CompiledGame<br/>precomputed lookups]
    C --> E[Engine / Simulator / Manifest]
```

- **Schema validation** checks shapes and ranges.
- **Cross-rules** check logic. For example, a scatter trigger count must not exceed the number of reels the scatter can land on; line patterns must fit the grid; a wild can't substitute for itself.
- Each error is linked to the field it concerns, so the panel can highlight that field with a friendly message.
- **Compilation** precomputes data for speed: weighted tables, way counts, line index maps and the cluster adjacency graph. The engine never reads the raw config while spinning.

---

## 7. Engine

### 7.1 Responsibilities
- Generate grids from weights or reel strips using a seeded RNG.
- Run the **spin pipeline**, including feature hooks.
- Evaluate wins for each pay system.
- Manage the **game state machine** (base game, free spins, bonuses).
- Emit a `SpinResult`: final numbers plus an ordered list of `GameEvent`s for presentation.

The engine has **no** knowledge of timing, rendering or assets.

### 7.2 RNG
- `mulberry32` or `xoshiro128**` for speed, with a seed per session and a sub-seed per spin.
- A spin can be reproduced from `{ configHash, seed, spinIndex, stateSnapshot }`.
- Cheats never change the RNG algorithm. They **override pipeline stages** (see §7.7), so all other behaviour stays authentic.

### 7.3 Spin pipeline

Every spin, in any game mode, goes through the same staged pipeline. Feature modules attach to named hook points.

```mermaid
flowchart TD
    A[1 · preSpin<br/>choose reel set · MegaWays heights · carry sticky symbols · climb multipliers] --> B
    B[2 · generateGrid<br/>strips/weights → symbol grid · big symbols · horizontal reel] --> C
    C[3 · modifyGrid<br/>random/roaming wilds · mystery reveal · multiplier positions · transforms] --> D
    D[4 · evaluate<br/>pay-system evaluator → wins] --> E
    E[5 · modifyWins<br/>expanding wilds · multiplier symbols · position multipliers] --> F
    F{6 · tumble mode<br/>and wins > 0?}
    F -- yes --> G[remove winners · refill · cascade multiplier] --> D
    F -- no wins --> H[7 · noWin hooks<br/>nudge · explosion/implosion/demolition · second chance]
    H -- grid changed --> D
    F -- no --> I
    H -- unchanged --> I[8 · collect & triggers<br/>scatters · cash/collect · collection meters · jackpots<br/>→ resolved by bonus hierarchy]
    I --> J[9 · cap & settle<br/>max-win cap · totals · state transition]
    J --> K[SpinResult + events]
```

Hook signature:

```ts
interface PipelineContext {
  rng: Rng; compiled: CompiledGame; mode: GameMode;
  grid: Grid; wins: Win[]; events: GameEvent[];
  state: SessionState;                // sticky symbols, meters, multipliers, remaining spins…
  totalWin: number;
}
type Hook = (ctx: PipelineContext) => void;
```

Modules **only** change state through `ctx`, and must push an event for every visible change. That rule is what keeps presentation and logic in sync.

### 7.4 Pay system evaluators

| Evaluator | Approach |
|---|---|
| **Lines** | Pre-indexed line patterns; scans left to right (and right to left if pays go both ways); resolves wild substitution; pays the best combination per line. |
| **Ways** | Counts matching symbols per reel from reel 1; ways = product of the counts; wilds count for any substituted symbol. |
| **MegaWays** | Same as Ways, using the variable reel heights from that spin. |
| **Cluster** | Flood-fill on the precomputed adjacency graph (4-direction); wilds join neighbouring clusters; checks the minimum size; pays by size band. |
| **Scatter** | Counts symbols anywhere; pays and/or triggers. |

Every evaluator returns `Win { symbolId, positions[], count|size, ways?, lineId?, baseAmount, multipliers[], amount }`. The `positions` are what the presenter highlights.

### 7.5 Game state machine

```mermaid
stateDiagram-v2
    [*] --> BaseGame
    BaseGame --> FeatureIntro: trigger (after hierarchy)
    FeatureIntro --> FreeSpins
    FeatureIntro --> HoldAndWin
    FeatureIntro --> PickBonus
    FeatureIntro --> WheelBonus
    FreeSpins --> FreeSpins: spin / retrigger / mode change
    FreeSpins --> FeatureIntro: nested bonus (if allowed)
    HoldAndWin --> HoldAndWin: respin (reset on land)
    FreeSpins --> FeatureOutro: spins exhausted / max win
    HoldAndWin --> FeatureOutro: respins exhausted / grid full
    PickBonus --> FeatureOutro
    WheelBonus --> FeatureOutro
    FeatureOutro --> BaseGame
    FeatureOutro --> FreeSpins: return to parent feature
```

- The state machine keeps a **stack**, so features can nest (for example, a bonus triggered inside free spins) and then return to the parent.
- Each mode can override the grid, pay system, symbols, pay table and reel sets. The compiler builds a `CompiledMode` for each mode, so switching mode is instant.
- `SessionState` (balance, stack, meters, sticky symbols, jackpot pools) can be saved as a snapshot. The test panel can then jump straight into a mid-feature state.

### 7.6 Events

The engine describes *what happened*, not *how to show it*:

```ts
type GameEvent =
  | { t: 'reelsStart' }
  | { t: 'reelStop'; reel: number; symbols: string[]; anticipation?: boolean }
  | { t: 'symbolsTransform'; cells: Cell[]; to: string; cause: string }
  | { t: 'wildAdded'; cells: Cell[]; kind: 'random' | 'roaming' | 'sticky' | 'expanding' }
  | { t: 'win'; win: Win }
  | { t: 'cascadeRemove'; cells: Cell[] } | { t: 'cascadeRefill'; drops: Drop[] }
  | { t: 'multiplierChange'; scope: 'global' | 'cell' | 'cascade'; cell?: Cell; from: number; to: number }
  | { t: 'cashLand'; cell: Cell; value: number } | { t: 'cashCollect'; from: Cell[]; to: Cell; total: number }
  | { t: 'meterUpdate'; meterId: string; value: number; target: number }
  | { t: 'featureTrigger'; featureId: string; cause: Cell[] }
  | { t: 'featureEnter' | 'featureExit'; featureId: string; summary?: unknown }
  | { t: 'spinsRemaining'; value: number; added?: number }
  | { t: 'jackpotWin'; jackpotId: string; amount: number }
  | { t: 'maxWinReached' }
  | { t: 'totalWin'; amount: number; tier?: 'big' | 'mega' | 'epic' };
```

Feature modules may declare their own event types (namespaced, for example `hw.boost`) along with presentation handlers for them.

### 7.7 Cheats (forced outcomes)

Cheats are **stage overrides**. They are not fake results:

| Cheat | Override |
|---|---|
| Force grid | Replace stage 2 output with a painted grid. |
| Force feature trigger | Plant the minimum trigger symbols in valid positions; everything else is still random. |
| Near miss | Plant (trigger − 1) symbols with the last one on the final reel, which turns on anticipation. |
| Force win size | Search seeds in a worker until the result falls in the requested win band (for example, 50–100×), then replay that seed. |
| Long cascade | Seed search for at least N cascades. |
| Jump to state | Load a `SessionState` preset (for example, Hold & Win with 13 of 15 cells filled). |

Because each cheat only replaces one stage, every later stage, including other features, behaves exactly as it would in real play.

---

## 8. Feature modules

### 8.1 Module contract

```ts
interface FeatureModule<C> {
  type: string;                                 // 'freeSpins', 'randomWilds', 'holdAndWin'…
  label: string; category: 'modifier' | 'freeSpins' | 'bonus' | 'jackpot' | 'cluster';
  phase: 1 | 2 | 3;

  schema: ZodType<C>;                           // config shape + defaults
  validate?(cfg: C, game: GameConfig): Issue[]; // cross-rules
  compile?(cfg: C, game: CompiledGame): unknown;

  hooks: Partial<Record<PipelineStage, Hook>>;  // engine behaviour
  modes?: ModeDefinition[];                     // new game modes (free spins, H&W…)
  triggers?: TriggerDefinition[];               // what can start it (scatter, cash count, random, collection…)

  Panel: React.FC<PanelProps<C>>;               // settings UI
  presentation: Record<string, EventHandler>;   // how its events animate
  assets(cfg: C, game: GameConfig): AssetRequirement[]; // for the asset list
  cheats?: CheatDefinition[];                   // appear automatically in the test panel
  interactions?: InteractionRule[];             // declared compatibilities / ordering constraints
}
```

> **Phase 2 note (D15):** modules stay UI-free; their settings panels live in the studio (`apps/studio/src/panels/FeaturesPanel.tsx`), keyed by `type`. The engine sees modules only through the `FeatureRuntime` interface (`packages/engine/src/round.ts`): `checkTrigger` and `run`, plus optional base-game hooks and anticipation info.

All modules are registered in `packages/features/index.ts`. The editor's "Add feature" gallery, the test panel's cheat list and the asset list are all built **from the registry**, so a new module shows up everywhere automatically.

### 8.2 Feature catalogue and phasing

The catalogue below maps the reference feature tree to modules. Phases follow the problem statement, §10.

| Module | Category | Main hooks | Phase |
|---|---|---|---|
| `wild` (substitution), `scatter` | core symbol | evaluate, triggers | MVP |
| `freeSpins` (count, retrigger, multiplier, mode overrides) | freeSpins | triggers, preSpin, mode | MVP |
| `tumble` (core spin mode) | core | cascade loop | MVP |
| `expandingWild` | modifier | modifyWins | 2 |
| `stickyWild` (timed) | modifier | preSpin, modifyGrid | 2 |
| `randomWilds` | modifier | modifyGrid | 2 |
| `multiplierSymbol` | modifier | modifyWins | 2 |
| `multiplierPositions` (random cells, triggered and growing) | modifier | modifyGrid, modifyWins | 2 |
| `holdAndWin` (core: triggers, respins, cash, grand prize) | bonus | triggers, mode | 2 |
| `pickBonus` | bonus | mode (interactive) | 2 |
| `wheelBonus` | bonus | mode (interactive) | 2 |
| `buyFeature` | meta | entry point | 2 |
| `clusterPays` evaluator, `megaways` evaluator | core | evaluate, preSpin | 2 |
| `roamingWilds` | modifier | modifyGrid | 3 |
| `nudge` | modifier | noWin | 3 |
| `jackpots` (seed, contribution, random, pay-table or collection triggers) | jackpot | preSpin, triggers | 3 |
| `collectionMeter` | modifier | triggers | 3 |
| `bigSymbols` | core | generateGrid | 3 |
| `horizontalReel` (+ transformation) | modifier | generateGrid, modifyGrid | 3 |
| `clusterSpecials`: square→multiplier, incision, alteration, implosion, explosion, demolition | cluster | modifyGrid, noWin | 3 |
| `randomStickyMultipliers` | modifier | preSpin, modifyWins | 3 |
| `climbingMultiplier` | freeSpins | preSpin | 3 |
| `fsModeChange` (fishing-style upgrades), multiple free spins modes | freeSpins | triggers, mode | 3 |
| `holdAndWin` extensions: second chance, boosts, position multipliers, collect symbols, transforming symbols | bonus | mode hooks | 3 |
| `bonusHierarchy` (core resolver) | core | triggers | 2 |

### 8.3 Interaction rules
Some features affect each other, for example sticky wilds with tumbling, or multiplier positions with cash symbols. Modules declare:
- **Order**: `runsAfter` / `runsBefore` within a pipeline stage.
- **Exclusions**: for example, `bigSymbols` cannot be combined with `cluster` at MVP.
- **Shared state keys**: so two modules never write the same `SessionState` field without knowing about each other.

The validator turns any conflict into a plain-language warning in the Features panel.

---

## 9. Presenter and renderer

### 9.1 Timeline player
The presenter turns `GameEvent[]` into a **GSAP master timeline**:

```mermaid
flowchart LR
    E[GameEvent list] --> H[Event handlers<br/>core + module]
    P[TimingProfile] --> H
    H --> TL[GSAP master timeline<br/>labelled per event]
    TL --> S[Pixi scene updates]
    TL --> UI[Timeline scrubber in Test panel]
```

- Each event handler adds a labelled segment, whose duration comes from the **timing profile** (for example, `reelStopStagger`, `tumbleDropTime` or `bigWinDuration`).
- Global `timeScale` drives **slow motion** (0.1× to 4×, plus turbo).
- Labels enable **step by event**, **pause** and **seek**. The bottom timeline shows each event as a coloured block with its duration in milliseconds, which makes it easy to read the pacing.
- Changing a timing slider during playback rebuilds the remaining timeline, so changes show instantly.

### 9.2 Scene graph (PixiJS)

```
Stage
├── LayoutRoot  (scaled to design resolution; letterboxed per aspect)
│   ├── Background          [zone: bg]
│   ├── ReelFrame           [zone: frame]
│   ├── ReelArea (masked)
│   │   ├── Reel[0..n] → SymbolView[] (pooled)
│   │   ├── HorizontalReel?
│   │   └── CellOverlays (multiplier positions, sticky markers, H&W locks)
│   ├── WinLayer (line paths, way/cluster outlines, payout labels)
│   ├── FeatureLayer (meters, counters, pick/wheel scenes, H&W HUD)
│   ├── Logo                [zone: logo]
│   └── CelebrationLayer (Big/Mega/Epic, transitions)
├── HUD (balance, bet, win, spin/auto/turbo buttons)
└── DevOverlays (safe areas, device frames, grid coordinates, FPS)
```

- **Phase 1 note:** the HUD is React, laid under the stage (decision D11). The standalone player gets its own HUD in Phase 2.
- **Design resolution**: 1920×1080 landscape and 1080×1920 portrait. Each layout zone is defined as a rectangle in design units and can be dragged in the *Look & Feel* panel.
- **Symbol pooling** keeps garbage collection low during fast spins and long tumble chains.
- **Reel motion**: a strip scrolls with motion blur placeholders; stops use configurable easing, bounce, stagger and anticipation slowdown.

### 9.3 Placeholder generator
Each placeholder is generated at runtime as a texture from `SymbolDef.placeholder`:
- A rounded tile in the tier's colour and shape, with a bold label (`H1`, `WILD`) and a small kind icon. Cash symbols display their value.
- **Animation states as motion, not art**: placeholder `win` = pulse plus outline glow, `land` = squash, `anticipation` = shimmer, `expand` = vertical stretch. Artists can see the timing slot each future animation must fill.
- Two looks are available: **Greybox** (neutral greys, black-and-white) and **Colour-coded** (tier colours). They can be switched in the Look & Feel panel.

### 9.4 Asset resolver

```ts
resolve(assetId: string, state?: string): DisplayObjectFactory
// 'sym.H1' + 'win' → Spine anim 'win' | sprite-sheet anim | static PNG + generic tween | placeholder
```

The resolver tries sources in this order: an **imported asset for that exact state**, then the **imported base image with a generic tween**, then a **placeholder**. It is **reactive**: dropping art into the Assets panel hot-swaps textures on the live stage.

---

## 10. Editor (Studio) UI

### 10.1 Layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Top bar: project name · template · undo/redo · save · share/export      │
├────────────┬───────────────────────────────────────────┬─────────────────┤
│ Setup nav  │                                           │  Inspector /    │
│ ─ Basics   │            LIVE GAME STAGE                │  Test panel     │
│ ─ Grid     │        (always playable, centred)         │  cheats · speed │
│ ─ Symbols  │                                           │  overlays · rec │
│ ─ Paytable │                                           │  stats          │
│ ─ Reels &  │                                           │                 │
│   Maths    │                                           │                 │
│ ─ Spin     │                                           │                 │
│ ─ Features │                                           │                 │
│ ─ Look &   │                                           │                 │
│   Feel     │                                           │                 │
│ ─ Assets   │                                           │                 │
├────────────┴───────────────────────────────────────────┴─────────────────┤
│  Event timeline (blocks per event, durations, scrubber)                  │
└──────────────────────────────────────────────────────────────────────────┘
```

- Selecting a setup section opens its panel as a slide-over drawer. The stage stays visible and playable.
- **Direct manipulation on the stage**: drag grid handles to change reels and rows; click cells to draw paylines; drag layout zones; drop images onto symbols.
- **Studio UI kit** (in `components/`): symbol cards, a pay-table matrix with steppers, weight sliders with a live frequency bar, an odds input that accepts "1 in 40" or "2.5%", a grid painter, a line drawer, and timing sliders with a millisecond readout.
- **Visual language**: dark charcoal and deep navy, accent colours per feature category, large type and rounded cards. It should feel like a game editor, not a form.

### 10.2 State management
- One Zustand store: `{ project: { config, assets }, ui: {...}, session: {...} }`.
- **Undo and redo** use Immer patches. Each panel edit is one history entry; slider drags are merged into one entry.
- Config edits are debounced (150 ms), then validated, compiled and **hot-reloaded** into the demo:
  - Safe changes (timing, visuals) apply mid-spin.
  - Structural changes (grid, symbols, pay system) reset the session to the base game, and a toast confirms it.
- Derived data (compiled game, asset manifest, issues) is computed in memoised selectors.

### 10.3 Templates and onboarding
- The template gallery comes from `packages/templates`. Each template is a complete `GameConfig` with a thumbnail.
- First run opens a three-step wizard: **Template → Grid & pay system → Spin type**. After that, the user lands on a playable game.

---

## 11. Simulator

```mermaid
sequenceDiagram
    participant UI as Maths panel
    participant Pool as Worker pool (navigator.hardwareConcurrency − 1)
    participant W as Worker (engine)
    UI->>Pool: run(compiledConfig, spins=1M, seed)
    Pool->>W: chunk (e.g. 50k spins, sub-seed)
    W-->>Pool: partial stats (streaming)
    Pool-->>UI: merged progress + live charts
    UI-->>UI: RTP · hit freq · feature freq · avg feature win · max win · win distribution
```

- Runs the **same engine** headless, with events disabled for speed (`emitEvents: false`).
- Uses streaming aggregates: counts, sums and histogram buckets. Memory stays flat.
- Reports: total RTP split into base, free spins, bonuses and jackpots; hit rate; how often each feature triggers ("1 in N"); average and maximum win per feature; win distribution histogram; a volatility index estimate.
- The output is always labelled **"Demo maths — estimate, not certified"**.
- The **volatility helper** uses the simulator in a loop to nudge symbol weights toward a low, medium or high volatility profile.

Performance target: at least 100k spins in under 10 seconds for a 5×3 lines game on a mid-range laptop (problem statement, §11).

---

## 12. Asset and animation manifest

`packages/manifest` walks the compiled config and the registered modules:

```ts
interface AssetRequirement {
  id: string;                 // 'sym.WILD'
  group: 'Symbols' | 'Backgrounds' | 'Frame & UI' | 'Features' | 'Celebrations' | 'Transitions' | 'Audio';
  states: string[];           // ['idle','land','win','anticipation','expand']
  sizeHint?: { w: number; h: number };   // from design resolution & cell size
  loop?: boolean; durationHintMs?: number; // from timing profile
  usedBy: string[];           // features that need it
  status: 'placeholder' | 'partial' | 'done';
}
```

- **Core rules**: every symbol needs `idle`, `land` and `win`, and also `anticipation` if it can trigger something. Backgrounds are needed per mode; win tiers need Big, Mega and Epic.
- Each module adds its own items. For example, Hold & Win adds the respin counter, the lock frame, cash value variants and the grand-prize celebration.
- **Duration hints** come from the timing profile, so animators know the exact time slot each animation must fill.
- Views: an in-app checklist with a progress bar, and exports as **CSV** (for production tracking) and **Markdown**.

---

## 13. Persistence and project files

| Store | Contents | When |
|---|---|---|
| **IndexedDB `projects`** | Config plus asset blobs, keyed by project ID | Autosave (debounced 2 s) and explicit save |
| **IndexedDB `recent`** | Recent projects list and thumbnails | On save |
| **`.slotproj` file** | A ZIP: `config.json`, `assets/…`, `thumbnail.png`, `manifest.json` | Save As / Download |
| **`localStorage`** | UI preferences only (panel widths, theme) | On change |

- All storage reads and writes are wrapped in try/catch. If IndexedDB is unavailable, the tool falls back to in-memory storage and shows a warning.
- On load, `schemaVersion` triggers **migrations** that upgrade older projects step by step.
- **Duplicate as variation** copies a project and links it to its parent (`meta.parentId`) for future A/B comparison.

---

## 14. Exports

| Export | How it's built |
|---|---|
| **Standalone playable (single HTML)** | `apps/player` is a prebuilt single-file bundle containing the engine, presenter and HUD only. The exporter injects `config.json` and assets as base64 into a `<script type="application/json">` block and returns one `.html` file. It works offline by double-clicking it. The test panel is optional (a reviewer version with cheats, or a clean client version). |
| **Game summary** | A one-page HTML/PDF: grid diagram, symbol sheet, pay table, feature list and the latest simulator stats, with the demo-maths disclaimer. |
| **Asset list** | CSV and Markdown from the manifest. |
| **Recording** | WebM/MP4 from `canvas.captureStream(60)` + MediaRecorder; GIF via `gif.js` for short clips. Recording can be started from a forced cheat, so specific sequences are captured on demand. |
| **Config JSON** | For developers handing the setup over to production (hidden behind the developer toggle). |

---

## 15. Performance and quality targets

| Area | Target |
|---|---|
| Demo frame rate | 60 fps on a mid-range laptop and a recent phone, grids up to 8×8, cascades of 10 or more |
| Config change → demo updated | Under 2 s for structural changes; under 100 ms for timing and visual changes |
| Simulator | At least 100k spins in under 10 s (5×3 lines), with the UI responsive throughout |
| Initial load (studio) | Under 3 s on broadband; Spine and Lottie runtimes lazy-loaded |
| Standalone export size | Under 1.5 MB plus imported art |
| Browsers | Latest Chrome, Edge and Safari (desktop and iOS), and Firefox |

---

## 16. Testing strategy

| Level | What | Tooling |
|---|---|---|
| **Schema** | Defaults, validation, cross-rules, migrations (every past version upgrades cleanly) | Vitest |
| **Evaluators** | Hand-built grids → expected wins for lines (both ways), ways, MegaWays, cluster and scatter, including wild edge cases | Vitest |
| **Engine golden tests** | `(template config, seed)` → snapshot of `SpinResult` events. Any logic change shows up as a reviewable diff | Vitest snapshots |
| **Feature modules** | Each module ships tests for its hooks and its interaction rules | Vitest |
| **Statistical** | Simulator RTP for reference configs stays within tolerance of known values | Vitest (nightly, long run) |
| **Presenter** | Event → timeline durations match the timing profile | Vitest + headless Pixi |
| **End-to-end** | Wizard → play → force free spins → export → open export and play | Playwright |
| **Visual regression** | Screenshots of placeholder stages per template and aspect ratio | Playwright |

Continuous integration (GitHub Actions) runs lint, type-check, unit and engine tests, and the end-to-end smoke tests on every push. It also builds the studio and the single-file player and attaches them as artifacts.

---

## 17. Security and privacy
- No network calls at runtime. All projects and art stay on the user's machine unless the user exports them.
- Imported files are treated as untrusted. Images are decoded through the browser; Spine and Lottie JSON is parsed, never evaluated. SVG is sanitised or rasterised.
- The exported HTML contains only the player runtime and the user's data. No analytics or tracking.

---

## 18. Delivery plan (aligned with problem statement §10)

| Milestone | Deliverables |
|---|---|
| **M0: Foundations** | Monorepo, schema v1, seeded RNG, lines and ways evaluators, base-game pipeline, Pixi stage with placeholders, studio shell and theme, CI |
| **M1: MVP "See it spin"** | Templates and wizard; Grid, Symbols, Paytable, Weights, Spin (normal and tumble) and Look & Feel panels; wild and scatter; free spins; win presentation and Big/Mega tiers; timing profile; image swap; core cheats; autosave and `.slotproj`; standalone HTML export |
| **M2: "Features"** | Cluster and MegaWays; expanding, sticky and random wilds; multiplier symbols and positions; Hold & Win (core); pick and wheel; buy feature; bonus hierarchy; simulator; asset manifest; slow motion and step; overlays; recording |
| **M3: "Depth"** | Reel strips and reel sets; jackpots; nudge; roaming wilds; cluster specials; horizontal reel; free spins mode changes and multiple modes; Hold & Win extensions; big symbols; Spine and Lottie; A/B variation compare |

---

## 19. Key decisions (ADR summary)

| ADR | Decision | Alternatives considered |
|---|---|---|
| 001 | **PixiJS** for the stage | Phaser (more game framework than needed, heavier); plain Canvas/DOM (too slow for cascades and effects) |
| 002 | **Engine emits events; the presenter decides timing** | Engine drives animation directly (would block the simulator, cheats and replays) |
| 003 | **Features as registered modules with pipeline hooks** | One large engine with feature flags (hard to grow to the 40+ mechanics in the reference tree) |
| 004 | **React + Radix + Tailwind for the editor** | Svelte (smaller, but fewer accessible component primitives); a canvas-only UI (poor for forms) |
| 005 | **Zod schema as the config authority** | JSON Schema (less ergonomic in TS); TS types only (no runtime validation) |
| 006 | **Seeded RNG and stage-override cheats** | Fake outcome tables (would diverge from real behaviour) |
| 007 | **Single-file HTML export** | Hosted links (needs a backend; conflicts with offline and privacy) |

---

## 20. Open questions affecting architecture

These follow problem statement §13:

1. **Art formats at MVP.** Supporting Spine or Lottie at MVP would move `pixi-spine` and `lottie-web` from lazy Phase 3 imports into M1, and the resolver would need state-mapping UI earlier.
2. **Sound placeholders.** If included, add an `audio` group to the manifest, Howler.js, and cue events in the presenter.
3. **A/B comparison at MVP.** This would need two stages with synchronised seeds, and a store that can hold two configs side by side.
4. **Client-facing exports.** This decides whether the player has a branded skin and how prominently the demo-maths disclaimer is shown.
5. **First test game** (for example, *The Lost Gold Train*). Its config would become the first golden-test fixture and template.
