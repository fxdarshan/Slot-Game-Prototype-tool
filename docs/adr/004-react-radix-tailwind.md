# ADR 004: React + Radix + Tailwind for the editor

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** `docs/architecture.md` §19

## Context
The editor is mostly panels, forms, sliders, drawers and tooltips. It must look like a polished game studio, not a stock admin theme, and be accessible.

## Decision
React 19 with Radix UI primitives (unstyled, accessible) and Tailwind CSS v4, themed with our own tokens (`docs/design/design-tokens.md`).

## Alternatives considered
- Svelte: smaller bundles, but fewer accessible headless primitives.
- A canvas-only UI: poor for forms and accessibility.

## Consequences
Large ecosystem; full control of the look. Tokens live in one `@theme` block.
