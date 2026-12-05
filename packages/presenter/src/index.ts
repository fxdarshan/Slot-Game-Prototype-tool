/**
 * @sgpt/presenter — turns engine events into motion on a PixiJS stage (architecture.md §9).
 * Phase 1: placeholder symbols, reels, timeline player, win presentation, timing profile.
 */
export * from "./layout";
export * from "./timeline";
export * from "./reelMath";
export { createPresenter, type Presenter, type PresenterOptions } from "./presenter";
export { placeholderFill, type Look } from "./placeholders";

export const packageInfo = {
  name: "@sgpt/presenter",
  implementedInPhase: 1,
} as const;
