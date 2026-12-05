/**
 * @sgpt/features — feature modules (architecture.md §8, ADR 003).
 * The registry drives the feature gallery, the cheat list and the asset list.
 */
import type { CompiledGame, GameConfig, Issue } from "@sgpt/schema";
import type { FeatureRuntime } from "@sgpt/engine";
import type { FeatureModule, PlannedFeature } from "./contract";
import { freeSpins } from "./freeSpins";

export * from "./contract";
export { freeSpins, FreeSpinsConfig } from "./freeSpins";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const FEATURE_MODULES: readonly FeatureModule<any>[] = [freeSpins];

/** Modules still to come, shown in the gallery with their phase (implementation_plan.md §6–7). */
export const PLANNED_FEATURES: readonly PlannedFeature[] = [
  {
    type: "expandingWild",
    label: "Expanding wilds",
    category: "modifier",
    phase: 3,
    description: "Wilds grow to fill their reel.",
  },
  {
    type: "stickyWild",
    label: "Sticky wilds",
    category: "modifier",
    phase: 3,
    description: "Wilds stay for a number of spins.",
  },
  {
    type: "randomWilds",
    label: "Random wilds",
    category: "modifier",
    phase: 3,
    description: "Wilds are dropped onto the reels at random.",
  },
  {
    type: "multiplierSymbol",
    label: "Multiplier symbols",
    category: "modifier",
    phase: 3,
    description: "Symbols that multiply the wins they're part of.",
  },
  {
    type: "multiplierPositions",
    label: "Multiplier spots",
    category: "modifier",
    phase: 3,
    description: "Cells that hold multipliers and can grow.",
  },
  {
    type: "holdAndWin",
    label: "Hold & Win",
    category: "bonus",
    phase: 3,
    description: "Cash symbols lock in place; respins reset when new ones land.",
  },
  {
    type: "pickBonus",
    label: "Pick bonus",
    category: "bonus",
    phase: 3,
    description: "Pick X of Y prizes, over one or more stages.",
  },
  {
    type: "wheelBonus",
    label: "Wheel bonus",
    category: "bonus",
    phase: 3,
    description: "Spin a prize wheel, with one or more pointers.",
  },
  {
    type: "buyFeature",
    label: "Buy feature",
    category: "bonus",
    phase: 3,
    description: "Buy straight into a feature for a price.",
  },
  {
    type: "jackpots",
    label: "Jackpots",
    category: "jackpot",
    phase: 4,
    description: "One or more growing jackpots.",
  },
  {
    type: "clusterSpecials",
    label: "Cluster specials",
    category: "cluster",
    phase: 4,
    description: "Explosions, alterations and more for cluster games.",
  },
];

export function getModule(type: string): FeatureModule<unknown> | undefined {
  return FEATURE_MODULES.find((m) => m.type === type) as FeatureModule<unknown> | undefined;
}

/** Validate every feature's config with its module. Paths are full config paths. */
export function validateFeatures(config: GameConfig): Issue[] {
  const out: Issue[] = [];
  config.features.forEach((f, i) => {
    const m = getModule(f.type);
    if (!m) {
      out.push({
        path: ["features", i, "type"],
        severity: "error",
        message: `Unknown feature type: ${f.type}.`,
      });
      return;
    }
    if (!f.enabled) return;
    const parsed = m.schema.safeParse(f.config);
    if (!parsed.success) {
      for (const iss of parsed.error.issues) {
        out.push({
          path: [
            "features",
            i,
            "config",
            ...iss.path.filter((p): p is string | number => typeof p !== "symbol"),
          ],
          severity: "error",
          message: `${m.label}: ${iss.message}`,
        });
      }
      return;
    }
    for (const iss of m.validate(parsed.data, config)) {
      out.push({
        ...iss,
        path: ["features", i, "config", ...iss.path],
        message: `${m.label}: ${iss.message}`,
      });
    }
  });
  return out;
}

/** Engine runtimes for the enabled features, in bonus-hierarchy order. Assumes a validated config. */
export function buildFeatures(game: CompiledGame): FeatureRuntime[] {
  const { features, bonusHierarchy } = game.config;
  const order = (id: string) => {
    const i = bonusHierarchy.indexOf(id);
    return i === -1 ? bonusHierarchy.length + features.findIndex((f) => f.id === id) : i;
  };
  return features
    .filter((f) => f.enabled)
    .slice()
    .sort((a, b) => order(a.id) - order(b.id))
    .flatMap((f) => {
      const m = getModule(f.type);
      if (!m) return [];
      return [m.create(f.id, m.schema.parse(f.config), game)];
    });
}

export const packageInfo = {
  name: "@sgpt/features",
  implementedInPhase: 2,
} as const;
