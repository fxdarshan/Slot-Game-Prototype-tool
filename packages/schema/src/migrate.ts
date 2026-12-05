import { SCHEMA_VERSION } from "./config";

/**
 * Upgrades a saved config, step by step, to the current schemaVersion (architecture.md §13).
 * Each step takes version N and returns version N + 1. v1 is the first version, so there are
 * no steps yet; add one here whenever the schema changes shape.
 */
type Step = (raw: Record<string, unknown>) => Record<string, unknown>;
const STEPS: Record<number, Step> = {
  // 1: (raw) => ({ ...raw, schemaVersion: 2, ... }),
};

export function migrate(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  let cfg = { ...(raw as Record<string, unknown>) };
  let v = typeof cfg.schemaVersion === "number" ? cfg.schemaVersion : 1;
  if (v > SCHEMA_VERSION) {
    throw new Error(
      `This game was saved by a newer version of the tool (schema ${v}). Please update the tool.`,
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
