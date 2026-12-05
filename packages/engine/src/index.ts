/**
 * @sgpt/engine — pure TypeScript slot engine (architecture.md §7, ADR 002).
 * No DOM, timers or rendering: it returns SpinResults made of ordered events.
 */
export * from "./types";
export * from "./rng";
export * from "./evaluate";
export * from "./pipeline";
export * from "./session";
export * from "./round";
export * from "./cheats";

export const packageInfo = {
  name: "@sgpt/engine",
  implementedInPhase: 2,
} as const;
