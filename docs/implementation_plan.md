# MockD — Implementation Plan

| | |
|---|---|
| **Document** | Phase-by-phase implementation plan, v0.1 |
| **Date** | 5 December 2026 |
| **Based on** | [`problems_statement.md`](./problems_statement.md) v0.1 · [`architecture.md`](./architecture.md) v0.1 |
| **Repo** | `fxdarshan/Slot-Game-Prototype-tool` |

---

## 1. How to read this plan

The build is split into **five phases**. Every phase ends with something **playable** that the art team can open, use and give feedback on.

| Phase | Name | Outcome you can see | Rough effort* |
|---|---|---|---|
| **0** | Setup & decisions | Repo skeleton, design look agreed, open questions answered | 2–3 days |
| **1** | Foundations ("It spins") | A greybox 5×3 lines game that spins and pays, inside the studio shell | 1.5–2 weeks |
| **2** | MVP ("See it spin") | Artists build their own game from a template: grid, symbols, pay table, normal or tumble spins, free spins, timings, art swap, cheats, save and export | 3–4 weeks |
| **3** | Features | Cluster, MegaWays, wild and multiplier modifiers, Hold & Win, pick and wheel bonuses, simulator, asset list, slow motion, recording | 4–5 weeks |
| **4** | Depth | Reel strips, jackpots, nudge, cluster specials, horizontal reel, advanced free spins and Hold & Win, Spine and Lottie, A/B compare | 4–6 weeks |

\* *Effort assumes one person building with AI assistance in focused sessions. Treat it as relative sizing, not a deadline.*

Each phase below has these sections:
- **Goal**
- **Work packages (WP)**, with tasks
- **Deliverables**
- **Acceptance criteria**, meaning "done when…"
- **Demo checkpoint**, what to show and who should see it
- **Risks**

Task IDs (for example `P2-WP3-T4`) are used in commit messages and the progress log.

---

## 2. Ways of working (all phases)

### 2.1 Branching and commits
- `main` is always playable. Work happens on short branches named `p<phase>/<wp>-<slug>`, for example `p2/wp3-paytable-editor`, and merges back when its tests pass.
- Commit messages start with the task ID: `P2-WP3-T4: weight sliders with live frequency bar`.
- Every merge to `main` updates **`CHANGELOG.md`** and the **progress log** (§9).

### 2.2 Documentation sync (after every change)
1. Update the affected docs: `architecture.md` if the design changed, `README.md` for usage, and the panel help text.
2. Rebuild the **single-file player** (from Phase 2) and the studio build.
3. Push to GitHub.
4. Copy the docs and builds to the local folder `C:\Users\DARSHAN\Documents\BitbyBit\AI\Slot Game Prototype tool`.

### 2.3 Definition of done (every task)
- Works in the latest Chrome and Edge. Safari is checked at each phase end.
- Has tests where the logic matters: anything in the engine, schema or evaluators.
- No raw JSON, code or engine jargon visible in the UI.
- Help text or a tooltip has been written for any new setting.
- No console errors, and 60 fps holds on the reference templates.

### 2.4 Review rhythm
- **Weekly:** a 15-minute playable demo to Darshan, with feedback logged as issues.
- **Phase end:** a 30–45-minute session with 2–3 artists and animators using the tool themselves, plus a short feedback form.

---

## 3. Phase 0 — Setup and decisions (2–3 days)

> **Status:** complete (6 Dec 2026).

### Goal
Settle the choices that change the build, so Phase 1 runs without rework.

### WP1: Answer the open questions (`problems_statement.md` §13, `architecture.md` §20)

| # | Decision | Default if not answered |
|---|---|---|
| D1 | Which templates first? | Classic 5×3 lines (20 lines), 243 Ways, Cluster 7×7 tumble |
| D2 | Art formats at MVP | PNG, WebP and sprite sheets; Spine and Lottie in Phase 4 |
| D3 | Sound placeholders? | Simple optional cues in Phase 3 |
| D4 | A/B compare at MVP? | No, Phase 4 |
| D5 | Branding on exports? | Neutral; the studio name can be set in settings |
| D6 | Internal only, or client-facing? | Internal first; a "clean client export" option in Phase 2 |
| D7 | First real test game | *The Lost Gold Train* (if its GDD and pay table are available) |

### WP2: Visual direction
- T1: Moodboard of three studio UI directions (dark charcoal/navy game-editor style), produced as a static mock-up.
- T2: Pick one. Lock the colour tokens, type scale, corner radius, icon set and feature-category colours.
- T3: Greybox placeholder style sheet: tile shapes, tier colours and label font, in both **Greybox** and **Colour-coded** looks.

### WP3: Repo skeleton
- T1: pnpm monorepo: `apps/studio`, `apps/player`, `packages/{schema,engine,features,presenter,simulator,manifest,templates}`.
- T2: TypeScript strict mode, ESLint, Prettier, Vitest and Playwright configured.
- T3: GitHub Actions: lint → type-check → test → build, with the build attached as an artifact.
- T4: `README.md` (how to run), `CHANGELOG.md`, `docs/adr/` with ADR 001–007 from the architecture document.
- T5: Move `problems_statement.md`, `architecture.md` and this plan into `docs/`, with root links kept.

### Deliverables
Decisions log (`docs/decisions.md`), visual direction mock-up, a working empty repo with CI passing.

### Acceptance criteria
- `pnpm dev` opens an empty studio shell page; `pnpm test` and `pnpm build` pass in CI.
- All D1–D7 are recorded with an owner and a date.

---

## 4. Phase 1 — Foundations: "It spins" (1.5–2 weeks)

> **Status:** complete and signed off (6 Dec 2026).

### Goal
Prove the core architecture from start to finish: config → engine → events → presenter → screen. The result is a greybox 5×3 lines game that spins, pays and shows wins, running inside the studio shell. There is no editing yet.

### WP1: Schema v1 (`packages/schema`)
- T1: Zod schemas for `meta`, `bet`, `grid` (fixed reels × rows), `paySystem` (lines and ways), `symbols` (regular, wild, scatter), `paytable`, `reels` (weights mode), `spin` (normal), `presentation` (timing profile v1).
- T2: `applyDefaults()` and a `schemaVersion` field. Migration framework with a no-op v1.
- T3: Cross-rule validator returning `Issue { path, severity, message }` in plain language.
- T4: Compiler → `CompiledGame` (weighted tables, line index maps, way counts).
- T5: Unit tests for defaults, validation and the compiler.

### WP2: Engine core (`packages/engine`)
- T1: Seeded RNG (`xoshiro128**`) with a seed per session and a sub-seed per spin.
- T2: Grid generation from weights.
- T3: **Lines evaluator**: patterns, left to right, wild substitution, best pay per line.
- T4: **Ways evaluator** (243 or 1024 style).
- T5: **Scatter evaluator**: pays plus a trigger flag (the trigger only emits an event in this phase).
- T6: Spin pipeline skeleton with all nine stages and the hook registry (`architecture.md` §7.3); only the core stages are active.
- T7: `SpinResult` and `GameEvent` types: `reelsStart`, `reelStop`, `win`, `totalWin`.
- T8: Balance and bet handling; max-win cap.
- T9: Golden tests: `(template, seed)` → event snapshot, for 20 seeds per template.

### WP3: Presenter and renderer (`packages/presenter`)
- T1: Pixi v8 application, design resolution 1920×1080, letterbox scaling.
- T2: Scene graph: Background, ReelFrame, masked ReelArea, WinLayer and HUD layers (`architecture.md` §9.2).
- T3: **Placeholder generator**: tile textures from `SymbolDef.placeholder`, in both looks.
- T4: Reel view: strip scroll, stop easing with bounce, stop stagger, and symbol pooling.
- T5: GSAP timeline player: event handlers for `reelsStart`, `reelStop`, `win` (line path plus pulsing symbols, cycling) and `totalWin` (count-up).
- T6: Timing profile v1 applied: spin duration, stagger, bounce, win cycle speed, count-up duration.
- T7: Asset resolver stub, which returns placeholders only.

### WP4: Studio shell (`apps/studio`)
- T1: App layout: top bar, left setup nav (all items present, most showing "coming soon"), centre stage, right test panel, bottom timeline strip.
- T2: Theme from Phase 0 WP2, plus a base UI kit: Button, Card, Slider, Stepper, Toggle, Tooltip, Drawer.
- T3: Zustand store with `project.config` loaded from the hard-coded "Classic 5×3" template.
- T4: HUD: Spin, bet −/+, balance, win; spacebar spins.
- T5: Test panel v0: seed display, "replay last spin", and a speed selector (0.5×, 1×, 2×).

### Deliverables
Studio runs locally and plays a 5×3, 20-line greybox game, plus a 243-ways variant selected from a dropdown.

### Acceptance criteria
- 1,000 consecutive auto-spins with no errors; 60 fps on a mid-range laptop.
- Replaying a seed shows the identical spin.
- All golden and unit tests pass in CI.
- Win lines and amounts match a hand-checked sheet of 10 sample grids.

### Demo checkpoint
Darshan plays it and confirms the **feel of the reels and wins** (speeds and easing) and the **look of the studio shell** before panel work begins.

### Risks
| Risk | Mitigation |
|---|---|
| Pixi or GSAP integration costs time | Spike it on day 1 with a single reel and stop easing before building more. |
| The studio look drifts toward a "coding tool" | Lock the UI kit tokens in Phase 0; review screenshots at each checkpoint. |

---

## 5. Phase 2 — MVP: "See it spin" (3–4 weeks)

> **Status (6 Dec 2026):** built and tested; awaiting the artist hands-on session. See [`progress.md`](./progress.md).

### Goal
A non-technical artist can **build their own game in under 10 minutes**, play it, tweak the timings, drop in art, force features, save it and share it as a single HTML file. Scope follows `problems_statement.md` §10 "MVP".

### WP1: Templates and onboarding
- T1: `packages/templates`: Classic 5×3 lines, 243 Ways, Cluster 7×7 tumble (playable once cluster pays land in Phase 3; shown as "coming soon" until then), plus "Blank".
- T2: Template gallery with thumbnails (auto-captured from the stage).
- T3: Three-step first-run wizard: **Template → Grid & pay system → Spin type**, which ends on a playable game.

### WP2: Basics and Grid panels
- T1: **Basics**: name, orientation, bet levels, pay basis (line, total or virtual line bet), max win cap, multiplier mode (add or multiply).
- T2: **Grid**: reels × rows steppers **plus drag handles on the stage**; irregular row counts per reel (for example 3-4-5-4-3).
- T3: **Pay system**: Lines (count, pay both ways) or Ways.
- T4: **Line drawer**: click cells on the stage to draw or edit a line; pick from a pattern library; line list with colour swatches; "show all lines" overlay.
- T5: Live validation messages next to each field, for example "Line 7 goes outside a 4-row reel."

### WP3: Symbols and Paytable panels
- T1: **Symbol cards**: add, remove, reorder; name, tier, kind (regular, wild or scatter at MVP); placeholder shape and colour; label.
- T2: Wild rules: what it substitutes for (all or a selection); whether it can appear on every reel.
- T3: **Paytable matrix**: rows are symbols, columns are 3/4/5(/6) of a kind; steppers; values shown as multiples of the chosen bet basis.
- T4: Scatter row: pays and "N scatters → X free spins (with ×M multiplier)".
- T5: Pay-table preview card, styled like an in-game pay table page.

### WP4: Reels and maths (light)
- T1: **Weights per reel** with sliders and a live "appears ~1 in N positions" bar.
- T2: **Volatility preset** (low, medium or high), which sets suggested weights for non-maths users.
- T3: Quick estimate: a 10k-spin worker run showing RTP and hit rate, labelled *demo maths*. The full simulator comes in Phase 3.

### WP5: Spin types
- T1: **Normal spin** settings: spin time, stop order (left to right, all at once or random), stagger, bounce, **anticipation** (on or off; length; triggered by scatter count).
- T2: **Tumble mode (engine)**: remove winners, refill from above, re-evaluate, maximum cascades, optional cascade multiplier ladder (for example x1 → x2 → x3 → x5).
- T3: **Tumble presentation**: explode or fade the winners, drop with gravity easing, land squash; timing sliders for each step.
- T4: Golden tests for tumble chains (including the maximum-cascade cap).

### WP6: Free spins (first feature module)
- T1: Build the **feature module contract** (`architecture.md` §8.1) and registry, with free spins as the reference module.
- T2: Engine: scatter trigger → free spins mode (count, retrigger, maximum spins, global multiplier); state machine with intro and outro; return to the base game.
- T3: Overrides for free spins: separate weights and optional pay-table overrides.
- T4: Presentation: trigger highlight → intro placeholder screen ("FREE SPINS ×10") → spins-remaining counter → total win → outro screen.
- T5: Settings panel and "Add feature" gallery (showing free spins only at MVP; other cards marked "Phase 3").

### WP7: Win presentation and Look & Feel panel
- T1: Win highlight styles: line paths, symbol frame or dim non-winners; cycle speed; "show all then cycle".
- T2: **Big, Mega and Epic win** tiers: thresholds as multiples of the bet, celebration durations, and count-up curve. Placeholders are large animated text plus a coin-shower made of simple shapes.
- T3: **Layout zones**: background, reel frame, logo and HUD as labelled rectangles you can drag and resize on the stage. Saved for each orientation.
- T4: Toggle between the Greybox and Colour-coded looks; option to show cell coordinates.
- T5: Portrait (9:16) layout with its own zone set; toggle the preview orientation.

### WP8: Art swap (Assets panel v1)
- T1: Drag a PNG or WebP onto a symbol card or the stage → bind it to `sym.<ID>`.
- T2: Sprite-sheet import (grid-based or JSON atlas) mapped to states: idle, land, win.
- T3: Background, frame and logo image import into their zones.
- T4: Asset resolver order: exact state → base image with a generic tween → placeholder; hot-swaps on the live stage.
- T5: "Revert to placeholder" for each asset.

### WP9: Test panel (cheats and review v1)
- T1: Cheats: **force grid** (paint cells), **force free spins**, **force near miss**, **force big win** (seed search in a worker), **replay seed**.
- T2: Speed: 0.25×, 0.5×, 1×, 2×, turbo; pause and resume.
- T3: Event timeline strip: one block per event with its duration in milliseconds; click a block to replay from it.
- T4: Safe-area overlay plus device frames (16:9, 9:16, a common phone).

### WP10: Save, load and export
- T1: Autosave to IndexedDB (debounced 2 s); recent projects list with thumbnails.
- T2: `.slotproj` (ZIP) save, open and "Save As"; **Duplicate as variation**.
- T3: Undo and redo (Ctrl+Z / Ctrl+Y) with merged slider changes.
- T4: `apps/player`, a minimal runtime built as **one HTML file** (`vite-plugin-singlefile`).
- T5: **Export playable HTML**: inject the config and assets; choose a **reviewer** version (with cheats) or a **clean** version.
- T6: Storage fallback (in-memory with a warning) if IndexedDB is blocked.

### WP11: Hardening and documentation
- T1: Playwright end-to-end: wizard → edit grid → add symbol → force free spins → export → open the export and spin.
- T2: Help text for every setting; a short "Getting started" page inside the app.
- T3: `README.md` user guide with screenshots.
- T4: Performance pass: 60 fps at 6×5 tumble with 10+ cascades.

### Deliverables
Studio MVP build; single-file player export; three templates; user guide.

### Acceptance criteria (from `problems_statement.md` §12)
- An artist who has never used the tool goes from a template to a playable custom 5×3 lines game with free spins in **under 10 minutes**, without help.
- Switching between normal and tumble spins, or changing the grid size, updates the demo in **under 2 s**, with no broken state.
- Free spins, near miss and big win can each be forced and replayed at 0.25× speed.
- An exported HTML file opens in Chrome, Edge and Safari (desktop and mobile) and plays offline.
- No JSON or code is visible anywhere in the normal UI.

### Demo checkpoint
A **hands-on session with 2–3 artists and animators**. Each builds a game from a template, swaps in at least one real symbol image, and exports it. Collect feedback on panel clarity, timing controls and what's missing for their workflow.

### Risks
| Risk | Mitigation |
|---|---|
| Line drawer and grid drag handles take longer than planned | Fall back to the pattern library plus steppers first; add direct manipulation after. |
| Tumble timing feels wrong in placeholder form | Expose every sub-timing as a slider; get feedback from animators early (week 2). |
| Single-file export grows too large with art | Compress images (WebP) on import; show the export size before saving. |

---

## 6. Phase 3 — Features (4–5 weeks)

### Goal
Cover the mechanics most common in current slots, and add the **artist production tools**: the asset list, the simulator, slow motion and step-through, and recording.

### WP1: Pay systems
- T1: **Cluster evaluator**: 4-way flood fill, wilds joining clusters, minimum size, pay bands by size (for example 5–6, 7–8, 9–10, 11+).
- T2: Cluster presentation: outlines around clusters and cluster-size labels; works with tumble.
- T3: **MegaWays**: reel height options with odds for each reel; live way count display; variable symbol scale on each reel.
- T4: Activate the Cluster 7×7 tumble template; add a MegaWays 6-reel template.
- T5: Golden tests for both.

### WP2: Wild modules
- T1: `expandingWild`: expands to fill the reel when part of a win (or always), with an expand animation slot.
- T2: `stickyWild` (timed): stays for X spins; counter badge on the cell.
- T3: `randomWilds`: odds for how many land; reels allowed; can or can't cover scatters or other random wilds; in all spins or no-win spins only.
- T4: Interaction rules: sticky wilds with tumble; expanding wilds with ways.

### WP3: Multiplier modules
- T1: `multiplierSymbol`: multiplies the wins it is part of, or the total win; value odds; add or multiply rule.
- T2: `multiplierPositions`: random cells with multipliers, triggered by a winning symbol (cash symbols arrive with WP4); multipliers can grow, with odds.
- T3: Presentation: multiplier badges, fly-to-win and stacking animations as placeholders.

### WP4: Hold & Win (core)
- T1: Cash symbols with value odds (multiples of the bet); jackpot symbols (Mini, Minor, Major, Grand as fixed values in this phase).
- T2: Trigger: N or more cash symbols (pay-table defined); optional cash win on trigger.
- T3: Mode: custom grid size, respin count, **reset on new landing**, locked cells, "grand prize for a full grid".
- T4: Presentation: lock frames, respin counter, collect sequence (values fly to the total), full-grid celebration.
- T5: Cheats: force a trigger; **jump to state** (for example 13 of 15 filled with 1 respin left).

### WP5: Pick and wheel bonuses
- T1: `pickBonus`: prize list, number of picks, repeats allowed, multi-stage; interactive tiles on the stage.
- T2: `wheelBonus`: segments and prizes, order editor (drag around a wheel preview), number of spins, multiple pointers and their spacing, multi-stage.
- T3: Shared bonus intro and outro placeholders; results feed into the total win.

### WP6: Buy feature and bonus hierarchy
- T1: `buyFeature`: price as a multiple of the bet for each feature; HUD button; confirmation placeholder.
- T2: **Bonus hierarchy** resolver: drag to order features; when several trigger at once, the first one in the order wins.

### WP7: Simulator (full)
- T1: Worker pool (Comlink), chunked runs, streamed partial results, cancel.
- T2: Stats: RTP split by base, free spins, bonuses and jackpots; hit rate; how often each feature triggers ("1 in N"); average and maximum win per feature; win distribution histogram; volatility index.
- T3: Maths panel UI: run 100k / 1M spins, progress bar, charts, a persistent "demo maths, estimate" banner.
- T4: Volatility helper loop: nudge weights toward a target profile, with an undoable "apply".
- T5: Performance: at least 100k spins in under 10 s (5×3 lines).

### WP8: Asset and animation list
- T1: `packages/manifest`: core rules (symbol states, backgrounds per mode, win tiers, UI) plus `assets()` declarations from each module.
- T2: Size hints from the design resolution and cell size; **duration hints** from the timing profile.
- T3: Assets panel checklist: grouped list, status (placeholder, partial or done), progress bar; click an item to highlight it on the stage.
- T4: Export as CSV and Markdown.
- T5: Validate against the art team's hand-made list for one game (target: at least 90% coverage).

### WP9: Review tools v2
- T1: Slow motion down to 0.1×; **step by event** (next or previous); timeline scrubbing.
- T2: Recording: WebM/MP4 via `captureStream` + MediaRecorder; GIF for clips under 10 s; "record the next forced sequence".
- T3: Optional placeholder sound cues (spin loop, reel stop, win, feature stinger) using Howler, if D3 says yes.
- T4: Game summary export: grid, symbol sheet, pay table, features and simulator stats on one page (HTML, printable to PDF).

### WP10: Hardening
- T1: Interaction-rule validator messages across all Phase 3 modules.
- T2: End-to-end tests for Hold & Win, pick, wheel and cluster tumble flows.
- T3: Performance pass with all modules enabled on a 7×7 cluster game.
- T4: Docs: feature pages with short GIFs recorded by the tool itself.

### Deliverables
All Phase 3 modules, simulator, asset list, recording, summary export, updated templates (adding Cluster, MegaWays and Hold & Win).

### Acceptance criteria
- Every Phase 3 feature can be switched on, configured, forced, replayed in slow motion and recorded.
- The asset list for a sample game reaches at least 90% of the art team's hand-made list.
- The simulator meets its speed target, and its RTP stays within ±0.5% across repeated 1M-spin runs with different seeds.
- No unhandled conflicts: every incompatible feature combination shows a plain-language warning.

### Demo checkpoint
Rebuild a real game (D7, for example *The Lost Gold Train*) in the tool. Have the art team plan production from the exported asset list and recordings, then report on what was missing or wrong.

### Risks
| Risk | Mitigation |
|---|---|
| Hold & Win scope creep (the reference tree lists 20+ options) | Core only in this phase; extensions are listed in Phase 4. |
| Feature interactions create bugs | Golden tests for each combination in the templates; the interaction rules are required for every module. |
| Recording performance on low-end machines | Record at 30 fps as a fallback; offer a lower resolution. |

---

## 7. Phase 4 — Depth (4–6 weeks)

### Goal
Fill out the rest of the reference feature tree and the advanced artist workflows. Work packages can be done **in any order**, based on what the art team needs most after Phase 3 feedback.

### WP1: Advanced reels and maths
- T1: **Reel strips** mode: a visual strip editor (scrolling symbol column), generate strips from weights, import from CSV.
- T2: **Multiple reel sets** with selection odds, for the base game and free spins separately.
- T3: Simulator support for strips; compare weights against strips.

### WP2: Jackpots and collection
- T1: `jackpots`: multiple pools; seed; contribution percentage per spin; triggers (random, pay table or collection); live ticker HUD placeholder.
- T2: `collectionMeter`: collect symbols toward a meter that triggers free spins, a bonus or a jackpot; meter UI placeholder.

### WP3: Spin modifiers
- T1: `nudge`: nudges per reel, number of reels at once, no-win or better-win mode, in the main game, free spins or both.
- T2: `roamingWilds`: symbol odds per reel; whether they cover scatters, jackpot or collection symbols.
- T3: `randomStickyMultipliers`: on or off the reels; summed; special rule when all values are the same.
- T4: `bigSymbols`: 2×2, 3×3, 3×2, 4×4; generation and evaluation rules; scale-up presentation.

### WP4: Cluster specials
- T1: Square-becomes-multiplier; incision; alteration; implosion; explosion; demolition. Each is triggered randomly (with odds) or after X collapses (`architecture.md` §8.2).
- T2: A placeholder animation set for each special, plus cheats.

### WP5: Horizontal reel
- T1: Horizontal reel above or below the grid: length, position, multiple sets with odds.
- T2: Horizontal reel transformation (matching symbols on the grid turn into symbol X), with odds.

### WP6: Advanced free spins
- T1: Free spins with their own grid size, lines and symbol set; sticky symbol rules (whether covered scatters pay, whether covered collection symbols collect).
- T2: `climbingMultiplier` (starts at ×1 and grows each spin or on each win).
- T3: `fsModeChange` (fishing style): collect a symbol or cash → upgrade the mode, add spins, new multiplier; chain several upgrades.
- T4: Multiple independent free spins modes, plus a "choose your free spins" pick screen.
- T5: Free spins multiplier positions: random each spin, random then static, or static from the triggering scatters; hatching; growth.

### WP7: Advanced Hold & Win
- T1: Extra triggers: cash on a multiplier position, collect symbol in the base game (optionally sticky), random, "cash not collected" at X%; whether it can trigger during free spins.
- T2: Collect, multiplier and transforming symbols inside Hold & Win; empty and blocker symbols.
- T3: Second-chance respin (with odds); boosted mode values; multipliers on every position.

### WP8: Art pipeline v2
- T1: **Spine 2D** import (`pixi-spine`, lazy-loaded): map animation names to states.
- T2: **Lottie** import (After Effects) for celebrations and transitions.
- T3: Per-state preview in the Assets panel (play each state in a loop at the target duration).

### WP9: Compare and collaborate
- T1: **A/B compare**: two variations side by side, using the same seed, with synchronised spins.
- T2: Diff view: "what changed between variations", in plain language.
- T3: Optional: a review-notes layer (pin comments on the stage at a timeline moment), saved in the project.

### Deliverables
Coverage of the full reference feature tree, Spine and Lottie support, A/B compare.

### Acceptance criteria
- Every item in the reference feature tree maps to a working module or a documented decision not to build it.
- Spine and Lottie assets play in the correct state slots and keep to the timing profile.
- A/B compare stays frame-synchronised for 100 spins.

### Demo checkpoint
A full production kickoff using the tool: the producer, an art lead, an animator and the maths person review a new concept entirely from the prototype.

---

## 8. Cross-phase tracks

| Track | Phase 1 | Phase 2 | Phase 3 | Phase 4 |
|---|---|---|---|---|
| **UX and visual polish** | Shell and UI kit | Panel designs, wizard, help | Feature panels, timeline v2 | Compare, notes |
| **Testing** | Golden tests for lines and ways | Tumble, free spins, end-to-end export | Cluster, MegaWays, Hold & Win, bonus end-to-end; simulator statistics | Full module combinations; visual regression |
| **Performance** | 60 fps on a 5×3 grid | 6×5 tumble with 10 cascades | 7×7 with all modules; simulator target | Big symbols, Spine-heavy scenes |
| **Docs** | README (development) | User guide, in-app help | Feature pages with GIFs | Advanced guides, ADR updates |
| **Templates** | Classic 5×3, 243 Ways | + Blank, wizard | + Cluster, MegaWays, Hold & Win, *Lost Gold Train* | + Jackpot, horizontal reel, big-symbol showcase |

---

## 9. Tracking and progress log

- **GitHub Issues**: one issue per work package, with checklists for its tasks, labelled `phase-N` and by category (`engine`, `ui`, `feature`, `art`, `docs`).
- **GitHub Project board**: Backlog → In progress → Review → Done.
- **`docs/progress.md`**: a dated log, with one line per merged task and a link to the commit.
- **Phase-end report**: what shipped, the acceptance results, feedback received, and changes to the next phase's scope.

---

## 10. Dependency map

```mermaid
flowchart LR
    P0[Phase 0<br/>Setup & decisions] --> P1W1[Schema v1]
    P1W1 --> P1W2[Engine core]
    P1W2 --> P1W3[Presenter]
    P0 --> P1W4[Studio shell]
    P1W3 --> P2[Phase 2 MVP]
    P1W4 --> P2
    P2W6[Feature module contract<br/>P2-WP6-T1] --> P3[All Phase 3 modules]
    P2 --> P2W6
    P3W7[Simulator] --> P4W1[Reel strips & sets]
    P3W8[Asset list] --> P4W8[Art pipeline v2]
    P3W4[Hold & Win core] --> P4W7[Advanced Hold & Win]
    P2 --> P3
    P3 --> P4[Phase 4 · any order]
```

**Critical path:** schema → engine → presenter → feature module contract. Everything after the contract can run in parallel, one module at a time.

---

## 11. Immediate next steps

1. Answer decisions **D1–D7** (§3, Phase 0 WP1), or accept the defaults.
2. Approve one of the three studio visual directions (Phase 0 WP2).
3. Share *The Lost Gold Train* GDD and pay table, if it should be the first real test game.
4. Start **Phase 0 WP3** (repo skeleton and CI), then the Phase 1 **day-1 spike**: one reel spinning and stopping on the Pixi stage.
