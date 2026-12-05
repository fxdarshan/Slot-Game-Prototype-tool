# ADR 007: Single-file HTML export

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** `docs/architecture.md` §19

## Context
Demos must be shareable with anyone, offline, with no server, accounts or installs, and must keep work private by default.

## Decision
`apps/player` builds to one self-contained HTML file (`vite-plugin-singlefile`). The exporter injects the game config and assets as data into that file.

## Alternatives considered
- Hosted links: needs a backend; conflicts with offline use and privacy.

## Consequences
Double-click to play anywhere. File size grows with art, so images are compressed on import and the export size is shown before saving.
