/** Layout maths for the stage, in design units (architecture.md §9.2). Pure, so it's unit-tested. */

export const DESIGN = { w: 1920, h: 1080 } as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StageLayout {
  cell: number;
  gap: number;
  /** cell + gap */
  pitch: number;
  /** Top-left of reel 0, row 0. */
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  frame: Rect;
  logo: Rect;
  background: Rect;
}

/** Fit the grid inside the reel zone, keeping square cells. */
export function computeLayout(reels: number, rows: number): StageLayout {
  const zone = { x: 300, y: 190, w: 1320, h: 760 };
  const gapRatio = 0.08;
  const cell = Math.floor(
    Math.min(
      zone.w / (reels + (reels - 1) * gapRatio),
      zone.h / (rows + (rows - 1) * gapRatio),
      240,
    ),
  );
  const gap = Math.round(cell * gapRatio);
  const pitch = cell + gap;
  const gridW = reels * pitch - gap;
  const gridH = rows * pitch - gap;
  const gridX = Math.round(DESIGN.w / 2 - gridW / 2);
  const gridY = Math.round(zone.y + (zone.h - gridH) / 2);
  const pad = Math.round(cell * 0.14);
  return {
    cell,
    gap,
    pitch,
    gridX,
    gridY,
    gridW,
    gridH,
    frame: { x: gridX - pad, y: gridY - pad, w: gridW + pad * 2, h: gridH + pad * 2 },
    logo: { x: DESIGN.w / 2 - 230, y: 48, w: 460, h: 100 },
    background: { x: 0, y: 0, w: DESIGN.w, h: DESIGN.h },
  };
}

/** Scale and offset that letterbox the design area into a w×h viewport. */
export function fitToViewport(w: number, h: number): { scale: number; x: number; y: number } {
  const scale = Math.min(w / DESIGN.w, h / DESIGN.h);
  return { scale, x: (w - DESIGN.w * scale) / 2, y: (h - DESIGN.h * scale) / 2 };
}
