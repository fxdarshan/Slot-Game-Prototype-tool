import { SCHEMA_VERSION } from "./config";

/**
 * Upgrades a saved config, step by step, to the current schemaVersion (architecture.md §13).
 * Each step takes version N and returns version N + 1.
 */
type Raw = Record<string, unknown>;
type Step = (raw: Raw) => Raw;

const STEPS: Record<number, Step> = {
  // v1 → v2: new sections (features, spin options, tiers, layout) are optional and get defaults.
  1: (raw) => ({ ...raw, schemaVersion: 2 }),
};

export function migrate(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  let cfg: Raw = { ...(raw as Raw) };
  let v = typeof cfg.schemaVersion === "number" ? cfg.schemaVersion : 1;
  if (v > SCHEMA_VERSION) {
    throw new Error(
      `This game was saved by a newer version of MockD (schema ${v}). Please update MockD.`,
    );
  }
  while (v < SCHEMA_VERSION) {
    const step = STEPS[v];
    if (!step) throw new Error(`No migration from schema ${v}.`);
    cfg = step(cfg);
    v += 1;
  }
  cfg.schemaVersion = SCHEMA_VERSION;
  return cfg;
}
