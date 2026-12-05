/**
 * @sgpt/schema — GameConfig schemas, defaults, validation and compilation.
 * See architecture.md §6.
 */
export * from "./config";
export * from "./validate";
export * from "./compile";
export * from "./migrate";

export const packageInfo = {
  name: "@sgpt/schema",
  implementedInPhase: 1,
} as const;
