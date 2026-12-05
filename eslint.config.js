import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "site-dist/**",
      "site/**",
      "**/node_modules/**",
      "docs/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: { ...globals.node } },
  },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" },
      ],
    },
  },
  {
    // The engine must stay pure: no DOM, no timers, no rendering (architecture.md P2).
    files: ["packages/engine/src/**/*.ts", "packages/schema/src/**/*.ts"],
    languageOptions: { globals: {} },
    rules: {
      "no-restricted-globals": [
        "error",
        "window",
        "document",
        "setTimeout",
        "setInterval",
        "requestAnimationFrame",
      ],
      // All randomness must come from the seeded RNG (architecture.md §7.2).
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use the seeded RNG instead." },
      ],
    },
  },
);
