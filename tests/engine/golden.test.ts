import { describe, expect, it } from "vitest";
import { compileGame, mustParseConfig } from "@sgpt/schema";
import { playRound } from "@sgpt/engine";
import { buildFeatures } from "@sgpt/features";
import { PLAYABLE_TEMPLATES } from "@sgpt/templates";

/**
 * Golden rounds (implementation_plan.md P1-WP2-T9): (template, seed) → base events + feature summary.
 * Any change to engine logic shows up here as a snapshot diff to review.
 * If a change is intended, update with `pnpm test -u` and explain it in the commit.
 */
describe.each(PLAYABLE_TEMPLATES.map((t) => [t.id, t] as const))("golden rounds: %s", (_, t) => {
  const game = compileGame(mustParseConfig(t.config));
  const features = buildFeatures(game);
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))("seed %i", (seed) => {
    const r = playRound(game, { totalBet: 1, seed, features });
    expect({
      grid: r.base.grid,
      totalWin: r.totalWin,
      events: r.base.events,
      feature: r.feature && {
        awarded: r.feature.awarded,
        spins: r.feature.spins.length,
        totalWin: r.feature.totalWin,
      },
    }).toMatchSnapshot();
  });
});
