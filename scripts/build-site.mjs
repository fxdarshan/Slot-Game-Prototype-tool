// Assembles the public GitHub Pages site in site-dist/ from the built apps and design pages.
// Run `pnpm build` first (or use `pnpm build:site`, which does both).
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "site-dist");
const need = ["apps/studio/dist/index.html", "apps/player/dist/index.html"];
for (const f of need) {
  if (!existsSync(join(root, f))) throw new Error(`Missing ${f}. Run \`pnpm build\` first.`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, "site/index.html"), join(out, "index.html"));
cpSync(join(root, "apps/studio/dist"), join(out, "studio"), { recursive: true });
mkdirSync(join(out, "player"));
cpSync(join(root, "apps/player/dist/index.html"), join(out, "player/index.html"));
mkdirSync(join(out, "design"));
for (const f of ["visual-directions.html", "placeholder-style-sheet.html"]) {
  cpSync(join(root, "docs/design", f), join(out, "design", f));
}
// Serve files as-is (no Jekyll processing on GitHub Pages).
writeFileSync(join(out, ".nojekyll"), "");
console.log("Site ready in site-dist/");
