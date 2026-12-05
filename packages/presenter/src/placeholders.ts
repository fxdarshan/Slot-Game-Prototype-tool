import { Container, Graphics, Text, type Renderer, type Texture } from "pixi.js";
import type { SymbolDef } from "@sgpt/schema";

/**
 * Placeholder symbol textures (docs/design/placeholder-style-sheet.html). The shape shows the
 * symbol's kind, the label its ID. Two looks: greybox and colour-coded.
 */
export type Look = "greybox" | "colour";

const GREY = { low: 0x4a515e, high: 0x7d8697, special: 0xd9dde5 } as const;

export function placeholderFill(def: SymbolDef, look: Look): number {
  if (look === "colour") return parseInt(def.placeholder.color.slice(1), 16);
  if (def.kind === "blocker") return 0x2b313b;
  return GREY[def.tier];
}

function luminance(c: number): number {
  return (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
}

function shapePoints(shape: string, s: number): number[] | null {
  const c = s / 2;
  const R = s * 0.45;
  if (shape === "diamond") return [c, c - R, c + R, c, c, c + R, c - R, c];
  if (shape === "hex") {
    const pts: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3; // pointy top
      pts.push(c + R * Math.cos(a), c + R * Math.sin(a));
    }
    return pts;
  }
  if (shape === "star") {
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? R : R * 0.46;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(c + r * Math.cos(a), c + r * Math.sin(a) + s * 0.03);
    }
    return pts;
  }
  return null;
}

export function drawPlaceholder(def: SymbolDef, look: Look, size: number): Container {
  const root = new Container();
  const g = new Graphics();
  // Full-cell transparent box keeps every texture the same size, whatever its shape.
  g.rect(0, 0, size, size).fill({ color: 0x000000, alpha: 0 });

  const fill = placeholderFill(def, look);
  const edge = look === "greybox" ? 0x20252e : 0x000000;
  const edgeAlpha = look === "greybox" ? 1 : 0.35;
  const stroke = { width: Math.max(2, size * 0.03), color: edge, alpha: edgeAlpha };
  const inset = size * 0.06;
  const shape = def.placeholder.shape;

  if (shape === "circle") {
    g.circle(size / 2, size / 2, size / 2 - inset)
      .fill(fill)
      .stroke(stroke);
  } else {
    const pts = shapePoints(shape, size);
    if (pts)
      g.poly(pts)
        .fill(fill)
        .stroke({ ...stroke, join: "round" });
    else
      g.roundRect(inset, inset, size - inset * 2, size - inset * 2, size * 0.16)
        .fill(fill)
        .stroke(stroke);
  }

  const ink = luminance(fill) > 0.6 ? 0x1b1f27 : 0xf6f7fa;
  if (def.tier === "high" && (shape === "box" || !shapePoints(shape, size))) {
    const r = size * 0.15;
    g.roundRect(r, r, size - r * 2, size - r * 2, size * 0.11).stroke({
      width: Math.max(1.5, size * 0.02),
      color: ink,
      alpha: 0.35,
    });
  }
  root.addChild(g);

  const label = def.placeholder.label ?? def.id;
  const small = shape === "star" || shape === "diamond";
  const fontSize = size * (shape === "star" ? 0.12 : small ? 0.14 : label.length > 3 ? 0.17 : 0.24);
  const text = new Text({
    text: label,
    style: {
      fontFamily: "Inter, Segoe UI, system-ui, sans-serif",
      fontSize,
      fontWeight: "700",
      fill: ink,
    },
  });
  text.anchor.set(0.5);
  text.position.set(size / 2, size / 2 + (shape === "star" ? size * 0.06 : 0));
  root.addChild(text);
  return root;
}

export function makeSymbolTextures(
  renderer: Renderer,
  symbols: SymbolDef[],
  look: Look,
  size: number,
): Map<string, Texture> {
  const out = new Map<string, Texture>();
  for (const def of symbols) {
    const c = drawPlaceholder(def, look, size);
    out.set(def.id, renderer.generateTexture({ target: c, resolution: 2, antialias: true }));
    c.destroy({ children: true });
  }
  return out;
}
