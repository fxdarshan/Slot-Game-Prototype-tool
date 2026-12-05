import { describe, expect, it } from "vitest";
import { compileGame, mustParseConfig } from "@sgpt/schema";
import { runSpin } from "@sgpt/engine";
import { TEMPLATES } from "@sgpt/templates";

/**
 * Golden spins (implementation_plan.md P1-WP2-T9): (template, seed) → events.
 * Any change to engine logic shows up here as a snapshot diff to review.
 * If a change is intended, update with `pnpm test -u` and explain it in the commit.
 */
describe.each(TEMPLATES.map((t) => [t.id, t] as const))("golden spins: %s", (_, t) => {
  const game = compileGame(mustParseConfig(t.config));
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))("seed %i", (seed) => {
    const r = runSpin(game, { totalBet: 1, seed });
    expect({ grid: r.grid, totalWin: r.totalWin, events: r.events }).toMatchSnapshot();
  });
});
