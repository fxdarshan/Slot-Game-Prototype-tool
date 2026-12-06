/** Dev tool: write sample configs that exercise Phase 3 modules to /tmp/cfg (for visual checks). */
import fs from "node:fs";
import { classic5x3Lines, tumble6x5, ways243 } from "@sgpt/templates";

const out: Record<string, unknown> = {
  exp: {
    ...classic5x3Lines,
    meta: { ...classic5x3Lines.meta, name: "Expanding + sticky" },
    features: [
      { id: "ex", type: "expandingWild", config: { symbol: "WILD", when: "always" } },
      { id: "st", type: "stickyWild", config: { symbol: "WILD", spins: 2, scope: "all" } },
    ],
  },
  rw: {
    ...ways243,
    meta: { ...ways243.meta, name: "Random wilds" },
    features: [
      { id: "rw", type: "randomWilds", config: { symbol: "WILD", chance: 1, counts: { "3": 1 } } },
    ],
  },
  ms: {
    ...tumble6x5,
    meta: { ...tumble6x5.meta, name: "Multiplier symbols" },
    symbols: [
      ...tumble6x5.symbols,
      {
        id: "MULT",
        name: "Multiplier",
        tier: "special",
        kind: "multiplier",
        placeholder: { shape: "circle", color: "#22D3EE" },
      },
    ],
    reels: {
      mode: "weights",
      weights: (tumble6x5.reels.weights as Record<string, number>[]).map((w) => ({
        ...w,
        MULT: 6,
      })),
    },
    features: [
      { id: "ms", type: "multiplierSymbol", config: { symbol: "MULT", applies: "total" } },
    ],
  },
  sp: {
    ...tumble6x5,
    meta: { ...tumble6x5.meta, name: "Multiplier spots" },
    features: [{ id: "sp", type: "multiplierPositions", config: { keep: "spin" } }],
  },
};
fs.mkdirSync("/tmp/cfg", { recursive: true });
for (const [k, v] of Object.entries(out)) fs.writeFileSync(`/tmp/cfg/${k}.json`, JSON.stringify(v));
console.log(Object.keys(out).join(" "));
