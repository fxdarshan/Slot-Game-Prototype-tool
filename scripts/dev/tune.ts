/** Dev tool: measure a template's demo maths. Usage: node scripts/dev/tune.mjs <templateId> [rounds] */
import { compileGame, mustParseConfig } from "@sgpt/schema";
import { buildFeatures } from "@sgpt/features";
import { getTemplate } from "@sgpt/templates";
import { simulate, summarise } from "@sgpt/simulator";

const id = process.argv[2] ?? "cluster-7x7";
const n = Number(process.argv[3] ?? 200000);
const seed = Number(process.argv[4] ?? 1);
const game = compileGame(mustParseConfig(getTemplate(id).config));
const s = summarise(simulate(game, buildFeatures(game), n, seed));
console.log(
  JSON.stringify({
    id,
    n,
    ms: undefined,
    rtp: +s.rtp.toFixed(2),
    base: +s.baseRtp.toFixed(2),
    hit: +s.hitRate.toFixed(2),
    sd: +s.sd.toFixed(1),
    vol: s.volatility,
    max: +s.max.toFixed(1),
    features: s.features.map((f) => ({
      id: f.id,
      every: Math.round(f.every),
      rtp: +f.rtp.toFixed(1),
      avg: +f.average.toFixed(1),
    })),
  }),
);
