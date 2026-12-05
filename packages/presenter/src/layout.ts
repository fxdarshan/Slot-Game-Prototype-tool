/** Layout maths for the stage, in design units (architecture.md §9.2). Pure, so it's unit-tested. */
import { DEFAULT_LAYOUT, type LayoutZones, type ZoneRect } from "@sgpt/schema";

export type Orientation = "landscape" | "portrait";

export const DESIGNS: Record<Orientation, { w: number; h: number }> = {
  landscape: { w: 1920, h: 1080 },
  portrait: { w: 1080, h: 1920 },
};
/** Kept for Phase 1 callers. */
export const DESIGN = DESIGNS.landscape;

export type Rect = ZoneRect;

export interface StageLayout {
  orientation: Orientation;
  design: { w: number; h: number };
  cell: number;
  gap: number;
  /** cell + gap */
  pitch: number;
  /** Top-left of reel 0, row 0 of the tallest reel. */
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  /** Per reel: x and top y (shorter reels are centred vertically). */
  reelX: number[];
  reelY: number[];
  frame: Rect;
  logo: Rect;
  reelZone: Rect;
  background: Rect;
}

/** Fit the grid inside the reel zone, keeping square cells. */
export function computeLayout(
  rowsOf: number[],
  zones: LayoutZones = DEFAULT_LAYOUT.landscape,
  orientation: Orientation = "landscape",
): StageLayout {
  const design = DESIGNS[orientation];
  const reels = rowsOf.length;
  const rows = Math.max(...rowsOf);
  const zone = zones.reels;
  const gapRatio = 0.08;
  const cell = Math.max(
    8,
    Math.floor(
      Math.min(
        zone.w / (reels + (reels - 1) * gapRatio),
        zone.h / (rows + (rows - 1) * gapRatio),
        240,
      ),
    ),
  );
  const gap = Math.round(cell * gapRatio);
  const pitch = cell + gap;
  const gridW = reels * pitch - gap;
  const gridH = rows * pitch - gap;
  const gridX = Math.round(zone.x + (zone.w - gridW) / 2);
  const gridY = Math.round(zone.y + (zone.h - gridH) / 2);
  const pad = Math.round(cell * 0.14);
  return {
    orientation,
    design,
    cell,
    gap,
    pitch,
    gridX,
    gridY,
    gridW,
    gridH,
    reelX: rowsOf.map((_, r) => gridX + r * pitch),
    reelY: rowsOf.map((n) => gridY + ((rows - n) * pitch) / 2),
    frame: { x: gridX - pad, y: gridY - pad, w: gridW + pad * 2, h: gridH + pad * 2 },
    logo: zones.logo,
    reelZone: zone,
    background: { x: 0, y: 0, w: design.w, h: design.h },
  };
}

/** Scale and offset that letterbox the design area into a w×h viewport. */
export function fitToViewport(
  w: number,
  h: number,
  design: { w: number; h: number } = DESIGN,
): { scale: number; x: number; y: number } {
  const scale = Math.min(w / design.w, h / design.h);
  return { scale, x: (w - design.w * scale) / 2, y: (h - design.h * scale) / 2 };
}

/** The part of the design a phone shows when the game fills the screen (cover fit). */
export function phoneVisibleArea(orientation: Orientation): Rect {
  const d = DESIGNS[orientation];
  const ratio = orientation === "landscape" ? 19.5 / 9 : 9 / 19.5;
  if (d.w / d.h < ratio) {
    const h = d.w / ratio;
    return { x: 0, y: (d.h - h) / 2, w: d.w, h };
  }
  const w = d.h * ratio;
  return { x: (d.w - w) / 2, y: 0, w, h: d.h };
}
