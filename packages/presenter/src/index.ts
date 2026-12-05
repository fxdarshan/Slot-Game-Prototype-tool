/**
 * @sgpt/presenter — turns engine events into motion on a PixiJS stage (architecture.md §9).
 * Phase 1: placeholder symbols, reels, timeline player, win presentation, timing profile.
 */
export * from "./layout";
export * from "./timeline";
export * from "./reelMath";
export { createPresenter, type Presenter, type PresenterOptions, type Overlays } from "./presenter";
export * from "./assets";
export { placeholderFill, type Look } from "./placeholders";

export const packageInfo = {
  name: "@sgpt/presenter",
  implementedInPhase: 2,
} as const;
