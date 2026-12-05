import { z } from "zod";

/**
 * A MockD project: the game config plus the art dropped into it (architecture.md §13).
 * Saved as `.slotproj` (a zip) or autosaved in the browser; injected into exported players.
 */
export const AssetBinding = z.object({
  /** Original file name, for the asset list. */
  name: z.string().max(200),
  /** Image as a data URL (PNG, WebP, JPEG). */
  src: z.string().startsWith("data:image/"),
  width: z.number().positive(),
  height: z.number().positive(),
  /** Sprite sheets: number of frames, laid out in `cols` columns, left to right, top to bottom. */
  frames: z.number().int().min(1).max(256).default(1),
  cols: z.number().int().min(1).max(256).optional(),
  fps: z.number().min(1).max(60).default(12),
});
export type AssetBinding = z.infer<typeof AssetBinding>;
export type AssetBindings = Record<string, AssetBinding>;

/**
 * Asset IDs the presenter understands:
 * - `sym.<ID>`            symbol image (replaces the placeholder)
 * - `sym.<ID>.<state>`    sprite sheet for a state: `land` or `win`
 * - `bg.base`, `bg.freeSpins`  backgrounds
 * - `ui.frame`, `ui.logo`      reel frame and logo
 */
export const ASSET_STATES = ["land", "win"] as const;

export const ProjectFile = z.object({
  format: z.literal("mockd-project"),
  version: z.literal(1),
  savedAt: z.string(),
  config: z.unknown(),
  assets: z.record(z.string(), AssetBinding).default({}),
});
export type ProjectFile = z.infer<typeof ProjectFile>;
