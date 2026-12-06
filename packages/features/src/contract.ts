import type { ZodType } from "zod";
import type { CompiledGame, GameConfig, Issue } from "@sgpt/schema";
import type { FeatureRuntime } from "@sgpt/engine";

/**
 * The feature module contract (architecture.md §8.1, ADR 003).
 * A module brings its own config schema, validation, engine behaviour, asset needs and cheats.
 * Its settings panel lives in the studio (keyed by `type`) so this package stays free of UI code.
 */
export type FeatureCategory = "core" | "modifier" | "freeSpins" | "bonus" | "jackpot" | "cluster";

export interface AssetRequirement {
  id: string;
  group: "Symbols" | "Backgrounds" | "Frame & UI" | "Features" | "Celebrations" | "Transitions";
  states: string[];
  note?: string;
  usedBy: string[];
}

export interface CheatDefinition<C> {
  id: string;
  label: string;
  description: string;
  /** Build the base-game grid that produces this outcome. */
  makeGrid(cfg: C, game: CompiledGame, seed: number): string[][];
  /** Optional data for the feature's run (e.g. start Hold & Win nearly full). */
  runCheat?: (cfg: C) => unknown;
}

export interface FeatureModule<C = unknown> {
  type: string;
  label: string;
  description: string;
  category: FeatureCategory;
  /** Implementation plan phase in which this module ships. */
  phase: number;
  schema: ZodType<C>;
  /** Sensible starting settings for this game (used when the feature is added). */
  defaults(game: GameConfig): C;
  /** Cross-checks against the rest of the game, in plain language. Paths are relative to the config. */
  validate(cfg: C, game: GameConfig): Issue[];
  /** Build the engine runtime for a validated config. */
  create(id: string, cfg: C, game: CompiledGame): FeatureRuntime;
  assets(cfg: C, game: GameConfig): AssetRequirement[];
  cheats: CheatDefinition<C>[];
}

/** Gallery entry for a module that isn't built yet. */
export interface PlannedFeature {
  type: string;
  label: string;
  description: string;
  category: FeatureCategory;
  phase: number;
}
