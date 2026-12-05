import JSZip from "jszip";
import { ProjectFile, type AssetBinding, type AssetBindings, type GameConfig } from "@sgpt/schema";

/** File helpers: downloads, image import, `.slotproj` archives and the playable export. */

export function download(name: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const safeName = (s: string) =>
  s
    .replace(/[^\p{L}\p{N} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim() || "game";

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function imageSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () =>
      reject(new Error("That file isn't an image MockD can read (use PNG, WebP or JPEG)."));
    img.src = src;
  });
}

/** Read a dropped image. Large images are scaled down so projects and exports stay small. */
export async function readImage(file: File, maxSide = 2048): Promise<AssetBinding> {
  if (!/^image\/(png|webp|jpeg|gif)$/.test(file.type)) {
    throw new Error(`${file.name} isn't a PNG, WebP or JPEG image.`);
  }
  let src = await readAsDataUrl(file);
  let { width, height } = await imageSize(src);
  const scale = Math.min(1, maxSide / Math.max(width, height));
  if (scale < 1) {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    src = canvas.toDataURL("image/webp", 0.9);
    width = canvas.width;
    height = canvas.height;
  }
  return { name: file.name, src, width, height, frames: 1, fps: 12 };
}

const extOf = (dataUrl: string) =>
  (dataUrl.match(/^data:image\/(\w+)/)?.[1] ?? "png").replace("jpeg", "jpg");

/** `.slotproj`: a zip with project.json and one file per asset. */
export async function writeSlotproj(config: GameConfig, assets: AssetBindings): Promise<Blob> {
  const zip = new JSZip();
  const manifest: Record<string, Omit<AssetBinding, "src"> & { file: string }> = {};
  for (const [id, a] of Object.entries(assets)) {
    const file = `assets/${id}.${extOf(a.src)}`;
    zip.file(file, a.src.split(",")[1]!, { base64: true });
    const { src: _src, ...meta } = a;
    manifest[id] = { ...meta, file };
  }
  zip.file(
    "project.json",
    JSON.stringify(
      {
        format: "mockd-project",
        version: 1,
        savedAt: new Date().toISOString(),
        config,
        assets: manifest,
      },
      null,
      2,
    ),
  );
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

export async function readSlotproj(
  file: Blob,
): Promise<{ config: unknown; assets: AssetBindings }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error("This file isn't a MockD project (.slotproj).");
  }
  const json = await zip.file("project.json")?.async("string");
  if (!json) throw new Error("This .slotproj has no project.json inside.");
  const raw = JSON.parse(json) as {
    format?: string;
    config?: unknown;
    assets?: Record<string, AssetBinding & { file?: string }>;
  };
  if (raw.format !== "mockd-project") throw new Error("This file isn't a MockD project.");
  const assets: AssetBindings = {};
  for (const [id, meta] of Object.entries(raw.assets ?? {})) {
    const f = meta.file ? zip.file(meta.file) : null;
    if (!f) continue;
    const b64 = await f.async("base64");
    const mime = meta.file!.endsWith(".jpg") ? "jpeg" : meta.file!.split(".").pop();
    const { file: _f, ...rest } = meta;
    assets[id] = { ...rest, src: `data:image/${mime};base64,${b64}` };
  }
  // Validate shape (the config itself is validated by the store).
  ProjectFile.parse({
    format: "mockd-project",
    version: 1,
    savedAt: "",
    config: raw.config,
    assets,
  });
  return { config: raw.config, assets };
}

/** The built single-file player, bundled into the studio at build time (loaded on demand). */
const playerTemplates = import.meta.glob("../../../player/dist/index.html", {
  query: "?raw",
  import: "default",
}) as Record<string, () => Promise<string>>;
export const playerAvailable = Object.keys(playerTemplates).length > 0;
let playerTemplate: string | null = null;
export async function loadPlayerTemplate(): Promise<string | null> {
  if (playerTemplate) return playerTemplate;
  const load = Object.values(playerTemplates)[0];
  playerTemplate = load ? await load() : null;
  return playerTemplate;
}

export interface ExportOptions {
  mode: "reviewer" | "clean";
}

/** Inject the game into the player template: one HTML file that plays offline. */
export function buildPlayableHtml(
  playerTemplate: string,
  config: GameConfig,
  assets: AssetBindings,
  opts: ExportOptions,
): string {
  const data = JSON.stringify({
    config,
    assets,
    mode: opts.mode,
    exportedAt: new Date().toISOString(),
    tool: "MockD",
  })
    .replace(/</g, "\\u003c")
    .replace(new RegExp(String.fromCharCode(0x2028), "g"), "\\u2028")
    .replace(new RegExp(String.fromCharCode(0x2029), "g"), "\\u2029");
  const marker = /<script type="application\/json" id="game-data">[\s\S]*?<\/script>/;
  if (!marker.test(playerTemplate))
    throw new Error("The player template is missing its game-data slot.");
  return playerTemplate
    .replace(marker, () => `<script type="application/json" id="game-data">${data}</script>`)
    .replace(
      /<title>[^<]*<\/title>/,
      () => `<title>${escapeHtml(config.meta.name)} · MockD</title>`,
    );
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

export const formatBytes = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1024 * 1024
      ? `${(n / 1024).toFixed(0)} KB`
      : `${(n / 1024 / 1024).toFixed(1)} MB`;
