import { Rectangle, Texture } from "pixi.js";
import type { AssetBindings } from "@sgpt/schema";

/**
 * Asset resolver (architecture.md §9.4): imported art first, placeholder otherwise.
 * Sprite sheets are cut into frame textures; frame timing is driven by GSAP so slow motion applies.
 */
export interface LoadedAssets {
  /** `sym.ID`, `bg.base`, `ui.logo`… → first frame. */
  images: Map<string, Texture>;
  /** `sym.ID.win`, `sym.ID.land` → frames, with their fps. */
  sheets: Map<string, { frames: Texture[]; fps: number }>;
}

export const emptyAssets = (): LoadedAssets => ({ images: new Map(), sheets: new Map() });

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't read this image."));
    img.src = src;
  });
}

export async function loadAssets(bindings: AssetBindings): Promise<LoadedAssets> {
  const out = emptyAssets();
  await Promise.all(
    Object.entries(bindings).map(async ([id, b]) => {
      try {
        const img = await loadImage(b.src);
        const base = Texture.from(img);
        const frames = b.frames ?? 1;
        if (frames <= 1) {
          out.images.set(id, base);
          return;
        }
        const cols = b.cols ?? frames;
        const rows = Math.ceil(frames / cols);
        const fw = img.naturalWidth / cols;
        const fh = img.naturalHeight / rows;
        const list: Texture[] = [];
        for (let i = 0; i < frames; i++) {
          const frame = new Rectangle((i % cols) * fw, Math.floor(i / cols) * fh, fw, fh);
          list.push(new Texture({ source: base.source, frame }));
        }
        out.sheets.set(id, { frames: list, fps: b.fps ?? 12 });
        out.images.set(id, list[0]!);
      } catch {
        // A broken image falls back to the placeholder.
      }
    }),
  );
  return out;
}

export function destroyAssets(a: LoadedAssets): void {
  const sources = new Set<unknown>();
  for (const t of a.images.values()) sources.add(t.source);
  for (const s of a.sheets.values()) for (const t of s.frames) sources.add(t.source);
  for (const s of sources) (s as { destroy?: () => void }).destroy?.();
}
