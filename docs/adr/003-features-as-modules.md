# ADR 003: Features as registered modules with pipeline hooks

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** `docs/architecture.md` §19

## Context
The reference feature tree lists 40+ mechanics. They must be added one at a time without destabilising the core.

## Decision
Each mechanic is a `FeatureModule`: schema, validation, engine hooks on named pipeline stages, settings panel, presentation handlers, asset declarations, cheats and interaction rules. A registry builds the feature gallery, cheat list and asset list.

## Alternatives considered
- One large engine with feature flags: fast at first, but becomes unmanageable as interactions multiply.

## Consequences
New features show up everywhere automatically. Needs a clear contract (built in Phase 2, with free spins as the reference module) and declared interaction rules.
