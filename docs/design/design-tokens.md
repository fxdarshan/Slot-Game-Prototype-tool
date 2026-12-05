# Design tokens

> **Status: provisional.** Direction A "Midnight Studio" is applied until a direction is chosen (decision D8 in [`../decisions.md`](../decisions.md)). Compare the directions in [`visual-directions.html`](./visual-directions.html).
>
> Code copy: `apps/studio/src/app/theme.css` (Tailwind v4 `@theme`). Change a value here first, then in the code.

## Colour

### Surfaces and text

| Token | Value | Use |
|---|---|---|
| `bg` | `#0B0F17` | App background |
| `surface` | `#121826` | Top bar, rails, panels |
| `surface-2` | `#1A2233` | Inputs, cards inside panels |
| `surface-3` | `#232D42` | Selected or raised items, stepper buttons |
| `border` | `#2A3550` | All 1 px borders |
| `stage` | `#070A10` | Behind the game; the darkest area, so the game reads brightest |
| `text` | `#E6ECF5` | Primary text |
| `muted` | `#8A96AD` | Secondary text, labels |
| `dim` | `#5D6880` | Disabled items, hints on the stage |

### Accents and status

| Token | Value | Use |
|---|---|---|
| `accent` | `#3DD6F5` | Primary actions, selected state, the spin button, win highlight in greybox |
| `accent-strong` | `#1FB8DA` | Hover or pressed accent |
| `accent-ink` | `#04222B` | Text on the accent |
| `accent-2` | `#7C8CFF` | Secondary highlight, gradients |
| `success` | `#4ADE80` | Valid, done |
| `warning` | `#FBBF24` | Validation warnings |
| `danger` | `#F87171` | Errors, recording |

### Feature categories
Used for feature cards, cheat buttons, timeline blocks and badges, so each kind of mechanic is recognisable everywhere.

| Category | Token | Value |
|---|---|---|
| Core (spin, wins) | `cat-core` | `#94A3B8` |
| Modifiers (wilds, multipliers) | `cat-modifier` | `#A78BFA` |
| Free spins | `cat-freespins` | `#38BDF8` |
| Bonuses (pick, wheel, Hold & Win) | `cat-bonus` | `#F472B6` |
| Jackpots | `cat-jackpot` | `#FACC15` |
| Cluster features | `cat-cluster` | `#34D399` |

## Type

- Font: `Inter`, falling back to `Segoe UI`, then `system-ui`. No web font is downloaded, so the tool works offline.
- Scale (px): 12 · 13 · **14 (body)** · 16 · 20 · 24 · 32.
- Weights: 400 body, 500 labels, 600 headings and buttons, 800 only in the logo mark.
- Section labels: 12 px, uppercase, letter-spacing 0.06–0.08 em, `muted`.

## Shape and depth

| Token | Value | Use |
|---|---|---|
| `radius-sm` | 6 px | Buttons, inputs, chips |
| `radius-md` | 10 px | Cards, placeholder tiles |
| `radius-lg` | 14 px | Panels, dialogs |
| `radius-xl` | 20 px | Large feature cards |
| `shadow-glow` | 1 px accent ring + soft accent shadow | Selected nav item, focused stage element, spin button |

No heavy drop shadows: depth comes from the surface steps (`surface` → `surface-2` → `surface-3`).

## Layout

| Area | Size |
|---|---|
| Top bar | 56 px tall |
| Icon rail | 64 px wide |
| Panel drawer | 300 px wide |
| Test panel | 280 px wide |
| Event timeline | 112–120 px tall |
| Stage | Fills the rest; the game is scaled from its design resolution (1920×1080 or 1080×1920) |

## Placeholder art

Shapes, greybox greys, tier colours and animation states are defined in [`placeholder-style-sheet.html`](./placeholder-style-sheet.html). Summary:

| Kind | Shape | Greybox | Colour-coded |
|---|---|---|---|
| Low pay | Rounded box | `#4A515E` | Cool family: `#5B7CFA` `#3FA7E0` `#2FBFAE` `#6CC070` `#8C9EFF` |
| High pay | Rounded box with inner ring | `#7D8697` | Warm family: `#F0544F` `#F2994A` `#E9C46A` `#C77DFF` |
| Wild | Star | `#D9DDE5` | `#FFD43B` |
| Scatter | Diamond | `#D9DDE5` | `#E64980` |
| Cash | Circle + value | `#D9DDE5` | `#2FB344` |
| Collect | Hexagon | `#D9DDE5` | `#12B886` |
| Multiplier | Hexagon + ×value | `#D9DDE5` | `#FD7E14` |
| Jackpot | Star + tier | `#D9DDE5` | `#FAB005` |
| Mystery | Rounded box + "?" | `#D9DDE5` | `#868E96` |
| Blocker | Rounded box | `#2B313B` | `#343A40` |

Asset IDs follow `sym.<ID>.<state>`; the states are `idle`, `land`, `win`, `anticipation`, `expand`, `remove` and `lock`.
