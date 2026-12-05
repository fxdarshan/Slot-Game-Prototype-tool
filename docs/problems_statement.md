# Slot Game Prototype Tool — Problem Statement

| | |
|---|---|
| **Project** | Slot Game Prototype Tool |
| **Owner** | Darshan (Senior Animation Manager, Marketing Art) |
| **Document** | Problem statement and scope, v0.1 |
| **Date** | 5 December 2026 |
| **Repo** | `fxdarshan/Slot-Game-Prototype-tool` |

---

## 1. Summary

Slot games are designed on paper (a game design document, a pay table, a feature list and a maths sheet) long before anyone sees them move. Art, animation and design teams only see the game working once development has built it. That is the most expensive point at which to discover that the grid feels cramped, the tumble is too slow, a feature is confusing, or a win celebration is pacing badly.

We want a **visual, no-code prototype tool**. A designer or artist fills in the game's key details: grid size, pay system, symbols, special symbols, spin type (normal or tumbling), features and a little bit of maths. The tool instantly produces a **working, playable demo** using placeholder art (labelled boxes or simple shapes). The team can then play it, tweak it and agree on it **before production begins**.

The tool must feel like a **game-design studio for artists**, not like a coding tool or a spreadsheet.

---

## 2. Background

- Our team produces art and animation for slot game content. Today, feedback on the *feel* of a game arrives late: after engineering has built a build with real art.
- Paper specs don't communicate motion, timing, layout density or feature flow. Two people can read the same GDD and imagine two different games.
- An experienced slot designer shared a reference **feature tree** ("Playable Demo Features v1.0"). It lists the configuration options a serious prototype tool should cover: grid and lines, pay systems (Lines, Ways, MegaWays, Cluster), many symbol types, pay tables, reel sets, jackpots, collapsing spins, nudges, special wilds, multiplier mechanics, cluster features, horizontal reels, free spins modes, pick, wheel and Hold & Win bonuses, and bonus hierarchy. That reference is **maths-first**: it helps a mathematician see whether features are relevant to their maths projects. **Our angle is presentation-first**: the same configurable engine, used to show artists, animators and stakeholders how the game looks, flows and feels.

---

## 3. The problem

1. **There is no fast way to see a slot concept in motion.** Turning a concept into something playable today needs a developer and days or weeks.
2. **Artists are designing without the game in front of them.** Symbol sizes, reel spacing, frame layout, safe areas, win line readability and animation durations are guessed from static mock-ups.
3. **Feature flow is hard to judge on paper.** For example: how a free spins trigger transitions in, how a Hold & Win respin counter reads, or how long a 6-step tumble chain takes. These are timing and readability questions. They are best answered by playing.
4. **Iteration is slow and costly late in the pipeline.** Changes to grid size, symbol count or feature order after art production starts cause rework across art, animation and development.
5. **Existing tools don't fit artists.** Maths tools and engine editors are built for maths people and engineers. They are full of tables, code and jargon, and they don't present the game visually.
6. **There is no shared reference build.** Producers, designers, artists and clients each hold a different picture of the game, with no single playable source of truth.

---

## 4. Who it is for

| User | What they need from the tool |
|---|---|
| **Artists and animators** (primary) | See the game's layout, symbol scale, reel motion and feature flow. Judge timings. Know exactly which assets and animations are needed. Swap placeholders for real art as it arrives. |
| **Game designers** | Set up mechanics quickly, try variations (5×3 vs 6×5, lines vs ways, normal vs tumble), and play the result. |
| **Producers and art leads** | Agree on scope early. Get an automatic asset and animation list for planning and estimates. Share a playable link with stakeholders. |
| **Mathematicians** (secondary) | A rough sense of how features behave with demo maths. This is **not** a certified maths tool. |
| **Clients and stakeholders** | Play a clickable demo of a concept before committing budget. |

---

## 5. Goals

1. **Configure, don't code.** All setup happens through visual forms, toggles, sliders, drag-and-drop and live previews. No JSON, scripts or formulas are needed.
2. **Instant playable demo.** Every change updates a live demo that spins, evaluates wins, runs features and presents results.
3. **Placeholder-first visuals.** Default art is clean, labelled placeholders (grey or black-and-white boxes, simple shapes and colour-coded tiers). It can be swapped for real art by dropping in images or animations.
4. **Built for artists.** Animation-timing controls, slow motion, step-through, safe-area and aspect-ratio overlays, and an auto-generated asset and animation list.
5. **Enough maths to feel real.** Symbol weights or reel strips, a pay table, feature trigger odds and a quick simulation (RTP, hit rate and feature frequency) so the demo behaves believably. These are explicitly labelled as demo maths.
6. **Save, load and share.** Save games as projects, start new games from templates, duplicate variations, and export a standalone playable build that anyone can open in a browser.

## 6. Non-goals (for now)

- Certified or regulatory-grade maths, real-money play, or compliance testing.
- Production-ready game code. The demo is a reference, not the shipping build.
- Full final-art rendering pipelines (particles, shaders, Spine runtime parity). Simple imports are in scope; production FX are not.
- Multiplayer, backend servers, wallets or accounts.
- Replacing the maths team's own tools.

---

## 7. Experience principles

- **It should look like a game studio, not an IDE.** The interface is dark and polished, has the game at its centre, and has friendly language ("Grid", "Symbols", "Features", "Look & Feel"). Configuration sits in side panels around a live game stage.
- **See it as you set it.** The grid, symbols and lines are shown visually while you edit them: you draw paylines on the grid, you set grid size by dragging, and symbols appear as cards.
- **Sensible defaults and templates.** Start from presets such as "Classic 5×3 lines", "243 Ways", "Cluster 7×7 tumble", "MegaWays" or "Hold & Win". A working game exists from the first click.
- **Progressive disclosure.** Basic options are visible; advanced options (odds, per-reel weights, edge cases) sit behind "Advanced" toggles.
- **Plain-language help.** Every option has a short tooltip or example. Where it helps, a mini animation shows what the feature does.
- **Forgiving.** Undo and redo, autosave, and clear warnings when a setup is invalid (for example, "the scatter can't land 3 times on a 3-reel grid").

---

## 8. What the user sets up (inputs)

### 8.1 Game basics
- Game name, theme notes and target orientation (landscape desktop, portrait mobile, or both).
- Bet setup: bet levels, coin value, and whether pay values are multiples of line bet, total bet or virtual line bet.
- Max win cap (for example, 5,000× bet). The game stops and the win is capped when it is reached.
- Multiplier rule: multipliers **add** or **multiply** together.

### 8.2 Grid
- Reels × rows (for example, 5×3, 5×4, 6×5, 7×7), set visually.
- Irregular grids (for example, 3-4-5-4-3) and MegaWays variable reel heights, with odds for each height.
- Optional horizontal reel (above or below the grid), with its length, position and odds.

### 8.3 Pay system
- **Lines** (set the count, draw or pick the patterns, see them on the grid; optional pay both ways).
- **Ways** (243, 1024 or calculated from the grid).
- **MegaWays**.
- **Cluster** (minimum cluster size; adjacency rules).
- **Scatter pays** (anywhere on the grid).

### 8.4 Symbols
- The number of low, high and special symbols. Each symbol gets a name, tier, colour or shape placeholder, and an optional image.
- Special symbol types:
  - Wild, expanding wild, sticky wild (for X spins), walking or roaming wild
  - Scatter or feature trigger
  - Multiplier symbol (multiplies wins it is part of, or the total win)
  - Cash or money symbol and cash collect symbol
  - Jackpot symbol
  - Collection symbol (collects toward a meter that triggers free spins, a bonus or a jackpot)
  - Transforming or mystery symbol
  - Big symbols (2×2, 3×3, 3×2, …)
  - Blocker or empty (for Hold & Win)

### 8.5 Pay table
- Visual pay-table editor: one row per symbol, with pays for 3, 4, 5 (or 6+) of a kind, or cluster-size ranges.
- Trigger entries: N scatters trigger X free spins, a bonus or a jackpot, optionally with a multiplier.

### 8.6 Spin type
- **Normal spin** (reels spin and stop, with configurable stop order, stagger and anticipation on near-miss reels).
- **Tumbling, cascading or collapsing** (winning symbols are removed and new ones drop in; optional maximum number of tumbles; optional multiplier that grows with each tumble).
- **Respin** (hold some reels and respin the others).
- Optional **nudge** (number of nudges per reel and reels nudged at once; only on no win, or to improve a win; in the main game, free spins or both).

### 8.7 Light maths
- Simple mode: give each symbol a **weight** (how often it appears) on each reel.
- Advanced mode: **reel strips**, either typed or generated from weights, with multiple reel sets and odds for choosing each set.
- Odds for random features (for example, "random wilds 1 in 40 spins").
- **Quick simulator**: run 100k–1M spins in the browser and see RTP, hit frequency, feature trigger rate, average feature win and a win distribution. Clearly labelled *estimate, demo maths*.
- A "Target feel" helper (low, medium or high volatility presets) that suggests weights for non-maths users.

### 8.8 Features (modular, can be switched on or off)
Each feature is a module with its own settings panel. Features are grouped as in the reference tree.

**Main game modifiers**
- Random wilds (count odds, reels allowed, can or can't cover scatters).
- Roaming or walking wilds.
- Sticky wilds (timed).
- Random multipliers (on or off the reels; summed or multiplied).
- Multiplier positions (cells that hold multipliers, triggered by wins or cash symbols, and able to grow).
- Symbol transformation and mystery reveal.
- Cluster specials: square becomes a multiplier, alteration (one symbol becomes another), explosion, implosion and demolition, each triggered randomly or after X collapses.
- Horizontal reel transformation.
- Jackpots: one or many, with seed, contribution per spin, and trigger (random, pay table or collection).

**Free spins**
- Number of spins, retriggers and maximum spins.
- Its own grid size, lines, reel set, symbols and pay-table overrides.
- Sticky symbols and wilds, and copies of main-game wild features.
- Climbing or progressive multiplier.
- Mode changes inside free spins (collect X symbols to upgrade the mode, add spins or raise the multiplier).
- Multiple free spins modes (for example, a "choose your free spins" selection).

**Bonuses**
- **Pick X of Y** (prizes, number of picks, repeats allowed, multi-stage).
- **Wheel** (segments and prizes, order, number of spins, multiple pointers, multi-stage).
- **Hold & Win** (triggers, respin count and reset, grid size, cash, jackpot, multiplier, collect and transforming symbols, grand prize for a full grid, second-chance respin, boosts and multiplier positions).
- **Buy feature** (price per feature).
- **Bonus hierarchy**: when several bonuses could trigger at once, a priority order decides which one plays.

### 8.9 Presentation and timing (artist controls)
- Spin speed, spin duration, reel stop stagger, bounce, and anticipation length.
- Tumble removal, drop and land timings.
- Win presentation: line or way highlight style, cycle speed, total-win count-up duration.
- Big, Mega and Epic win tiers (thresholds as multiples of the bet, and the duration of each celebration).
- Feature transition placeholders (intro and outro screen lengths).
- Background, frame and logo zones as labelled placeholders, with drag-to-resize.

---

## 9. What the tool produces (outputs)

1. **Live playable demo.** Spin, auto-spin, turbo, bet change, balance, win display, features and bonuses, all working.
2. **Placeholder visual system.** Every symbol is a clean, labelled tile, for example `H1`, `WILD` or `SCAT`, with colour coding by tier. It looks tidy enough to show stakeholders and is clearly not final.
3. **Art swap.** Drag in PNG, WebP or sprite sheets (and later Spine or Lottie) for any symbol, background, frame or logo. The demo updates immediately.
4. **Asset and animation list (auto-generated).** From the config, the tool lists every required asset and animation state. For example: each symbol × (idle, win, land, anticipation); the wild expand; the free spins intro, outro and counter; each Hold & Win cash symbol × value states; Big, Mega and Epic win sequences; transitions; UI pieces. It can be exported as CSV or Markdown for planning.
5. **Testing controls ("cheats").** Force outcomes, such as a specific win, a feature trigger, a near miss, a max win or a long tumble chain. Artists can then review any sequence on demand instead of waiting for it to happen.
6. **Review tools.** Slow motion (0.25×, 0.5×), pause, step frame by frame or event by event, an event timeline, and safe-area and device-frame overlays (16:9, 9:16, 4:3, common phones).
7. **Recording.** Capture a spin or feature sequence as video or GIF for reviews and storyboards.
8. **Save and export.**
   - A project file (game config plus any imported art) to save, load or duplicate as a variation.
   - A standalone single-file HTML playable build to share or host.
   - A game summary sheet (grid, pay table, features, simulated stats) as a one-page reference.

---

## 10. Scope and phasing (proposal)

| Phase | Scope |
|---|---|
| **MVP: "See it spin"** | Templates; grid setup; Lines and Ways; regular symbols plus wild and scatter; visual pay-table editor; symbol weights; normal **and** tumbling spins; free spins (count, retrigger, multiplier); win presentation with Big and Mega win tiers; timing controls; placeholder art plus image swap; cheats; save and load; single-file export. |
| **Phase 2: "Features"** | Cluster pays; MegaWays; expanding, sticky and random wilds; multiplier symbols and multiplier positions; Hold & Win (core); pick and wheel bonuses; buy feature; auto asset and animation list; quick simulator; slow motion and step-through; safe-area overlays; recording. |
| **Phase 3: "Depth"** | Reel strips and multiple reel sets; jackpots; nudges; roaming wilds; cluster specials (explosion and so on); horizontal reel; free spins mode changes and multiple modes; full Hold & Win options; bonus hierarchy; big symbols; Spine and Lottie import; side-by-side comparison of variations. |

---

## 11. Constraints and assumptions

- **Runs in the browser**, offline, with no install and no backend. It should also work as one self-contained HTML file for sharing.
- **Projects are stored locally** (download or upload of project files, plus browser autosave). The GitHub repo holds the tool source and docs.
- **Engine is data-driven.** The game is defined entirely by a config object generated by the UI. The same config drives the demo, simulator, asset list and exports.
- **Performance:** steady 60 fps on a mid-range laptop and a recent phone for grids up to 8×8. The simulator runs 100k spins in under 10 seconds.
- **The maths is for demos.** Every stat screen shows a "demo maths, not certified" label.
- **Desktop-first editor; the demo itself is responsive** for desktop and mobile previews.

---

## 12. Success criteria

1. A non-technical artist can go from a blank start to a playable 5×3 lines game with free spins in **under 10 minutes**, without help.
2. Switching between normal and tumble spins, or changing the grid size, updates the demo in **under 2 seconds**, with no broken state.
3. Any feature in scope can be **forced on demand** and replayed in slow motion.
4. The auto-generated asset list matches what the art team would list by hand for the same game. Target: at least 90% coverage at first review.
5. A shared standalone build opens and plays in Chrome, Edge and Safari (desktop and mobile) with no setup.
6. Feedback from the art team: "this looks like a game tool, not a coding tool."

---

## 13. Risks and open questions

**Risks**
- **Feature explosion.** The reference tree is very broad. Mitigation: modular features, strict phasing, and the MVP first.
- **Feature interactions.** For example, sticky wilds with tumbles, or multipliers with Hold & Win. Mitigation: a clear rule set for how modules interact, validation warnings, and test presets.
- **Demo maths looking "official".** Mitigation: clear labelling, and no RTP claims in exports without a disclaimer.
- **Over-engineering visuals.** Mitigation: placeholders first; the art swap stays simple.

**Open questions**
1. Which **templates** matter most for our pipeline (for example, lines 5×3, ways, cluster tumble, Hold & Win)?
2. Which **art formats** must be importable at MVP: PNG only, sprite sheets, Spine 2D, After Effects (Lottie)?
3. Should **sound placeholders** (spin, stop, win and feature stingers) be included for timing reviews?
4. Do we need **side-by-side variations** (A/B two configs) in the MVP?
5. Should exports carry **studio branding**, or stay neutral?
6. Is the shared demo **internal only**, or will it go to clients (affecting polish and disclaimers)?
7. Should any existing game, such as *The Lost Gold Train*, be used as the **first test case**?

---

## 14. Glossary

| Term | Meaning |
|---|---|
| **Grid / reels × rows** | The visible symbol area, e.g. 5 reels × 3 rows. |
| **Lines / paylines** | Fixed patterns across reels on which matching symbols pay. |
| **Ways** | Pays for matching symbols on adjacent reels in any row (e.g. 243 ways on 5×3). |
| **MegaWays** | Reels whose heights change every spin, giving a variable number of ways. |
| **Cluster pays** | Pays for groups of touching identical symbols. |
| **Tumble / cascade / collapse** | Winning symbols are removed and new ones fall in, possibly giving chain wins. |
| **Scatter** | A symbol that pays or triggers anywhere on the grid. |
| **Hold & Win** | A respin bonus where cash symbols lock in place and respins reset when new ones land. |
| **Reel strip / weights** | The sequence or frequency of symbols on each reel; this drives the maths. |
| **RTP** | Return to player: the long-run percentage of bets paid back. |
| **Hit frequency** | How often a spin produces any win. |
| **Volatility** | How spread out wins are (frequent small wins vs rare big wins). |
| **Anticipation** | A slowed reel and effects when a feature trigger is one symbol away. |
