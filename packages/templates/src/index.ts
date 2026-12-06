/**
 * @sgpt/templates — starter game configs (architecture.md §10.3).
 */
import type { GameConfigInput } from "@sgpt/schema";
import {
  blank5x3,
  classic5x3Lines,
  cluster7x7,
  holdWin5x3,
  megaways6,
  tumble6x5,
  ways243,
} from "./templates";

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  /** Short facts for the gallery card. */
  tags: string[];
  config: GameConfigInput;
  /** Shown in the gallery but not playable yet. */
  comingInPhase?: number;
}

export const TEMPLATES: readonly TemplateInfo[] = [
  {
    id: "classic-5x3-lines",
    name: "Classic 5×3 · 20 lines",
    description:
      "Five reels, three rows, 20 fixed paylines. Wilds on reels 2–4; three scatters start 10 free spins at ×2.",
    tags: ["Lines", "Normal spin", "Free spins ×2"],
    config: classic5x3Lines,
  },
  {
    id: "ways-243",
    name: "243 Ways 5×3",
    description:
      "Matching symbols on adjacent reels pay in any row. Free spins use richer reels with more wilds.",
    tags: ["243 ways", "Normal spin", "Free spins"],
    config: ways243,
  },
  {
    id: "tumble-6x5",
    name: "Tumble 6×5 · Ways",
    description:
      "15,625 ways. Winning symbols tumble away and new ones fall in; the multiplier climbs ×1, ×2, ×3, ×5.",
    tags: ["15,625 ways", "Tumble", "Multiplier ladder"],
    config: tumble6x5,
  },
  {
    id: "hold-win-5x3",
    name: "Hold & Win 5×3",
    description:
      "20 lines. Six or more cash symbols lock in place and award 3 respins; each new one resets them. Mini and Minor jackpots, Grand for a full grid.",
    tags: ["Lines", "Hold & Win", "Jackpots"],
    config: holdWin5x3,
  },
  {
    id: "blank",
    name: "Blank 5×3",
    description:
      "A plain starting point: 10 lines, five symbols and a wild. Build your own game from here.",
    tags: ["Lines", "Starter"],
    config: blank5x3,
  },
  {
    id: "cluster-7x7",
    name: "Cluster 7×7 · Tumble",
    description:
      "Groups of 5 or more touching symbols pay, then tumble away. Wilds join any group; the multiplier climbs to ×5.",
    tags: ["Cluster pays", "Tumble", "Multiplier ladder"],
    config: cluster7x7,
  },
  {
    id: "megaways-6",
    name: "MegaWays 6 reels",
    description:
      "Every reel lands with 2–7 symbols, for up to 117,649 ways. Tumbles, and free spins at ×2.",
    tags: ["Up to 117,649 ways", "Tumble", "Free spins ×2"],
    config: megaways6,
  },
];

export const PLAYABLE_TEMPLATES = TEMPLATES.filter((t) => !t.comingInPhase);

export function getTemplate(id: string): TemplateInfo {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown template: ${id}`);
  return t;
}

export {
  classic5x3Lines,
  ways243,
  tumble6x5,
  blank5x3,
  cluster7x7,
  megaways6,
  holdWin5x3,
} from "./templates";
export { STANDARD_SYMBOLS, LINES_5X3_20, STANDARD_BET_LEVELS } from "./shared";

export const packageInfo = {
  name: "@sgpt/templates",
  implementedInPhase: 2,
} as const;
