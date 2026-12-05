import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Builds the standalone player into ONE self-contained HTML file (architecture.md §14, ADR 007).
export default defineConfig({
  plugins: [viteSingleFile()],
  base: "./",
});
