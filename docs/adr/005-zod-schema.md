# ADR 005: Zod schema as the config authority

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** `docs/architecture.md` §19

## Context
The `GameConfig` is edited by the UI, saved to files, migrated between versions and read by the engine. It must be validated at runtime with friendly messages.

## Decision
Define the config in **Zod**. Infer the TypeScript types from it. Defaults, validation and migrations live in `packages/schema`.

## Alternatives considered
- JSON Schema: less ergonomic in TypeScript.
- TypeScript types only: no runtime validation of loaded files.

## Consequences
One definition gives types, defaults and validation. Error paths map to panel fields for plain-language warnings.
