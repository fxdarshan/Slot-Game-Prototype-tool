/**
 * @sgpt/templates — starter game configs (architecture.md §10.3).
 */
import type { GameConfigInput } from "@sgpt/schema";
import { classic5x3Lines, ways243 } from "./templates";

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  config: GameConfigInput;
  /** Shown in the gallery but not playable yet. */
  comingInPhase?: number;
}

export const TEMPLATES: readonly TemplateInfo[] = [
  {
    id: "classic-5x3-lines",
    name: "Classic 5×3 · 20 lines",
    description:
      "Five reels, three rows, 20 fixed paylines. Wilds on reels 2–4, scatters pay anywhere.",
    config: classic5x3Lines,
  },
  {
    id: "ways-243",
    name: "243 Ways 5×3",
    description: "Matching symbols on adjacent reels pay in any row, from the left.",
    config: ways243,
  },
];

export function getTemplate(id: string): TemplateInfo {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown template: ${id}`);
  return t;
}

export { classic5x3Lines, ways243 } from "./templates";
export { STANDARD_SYMBOLS, LINES_5X3_20, STANDARD_BET_LEVELS } from "./shared";

export const packageInfo = {
  name: "@sgpt/templates",
  implementedInPhase: 1,
} as const;
