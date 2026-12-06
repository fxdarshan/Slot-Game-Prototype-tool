import type { CompiledGame } from "@sgpt/schema";
import { money } from "./evaluate";
import type { HookMap } from "./pipeline";
import { spinSeed } from "./rng";
import { playRound, type FeatureRuntime, type RoundResult } from "./round";
import type { Carry } from "./types";

/**
 * A play session: balance and round history. Round N uses spinSeed(sessionSeed, N), so a whole
 * session is reproducible from its seed. Free spins inside a round are paid for by the round's bet.
 */
export interface PlayOptions {
  forcedGrid?: string[][];
  /** Play this exact seed instead of the next one (e.g. a seed found by a cheat search). */
  seed?: number;
  /** Cheat data for one feature's run (e.g. Hold & Win "jump to state"). */
  cheat?: { featureId: string; data: unknown };
}

export interface Session {
  readonly sessionSeed: number;
  readonly balance: number;
  readonly spinCount: number;
  readonly last: RoundResult | null;
  /** Pay the bet, play a round, add the win. Throws if the balance is too low. */
  play(totalBet: number, opts?: PlayOptions): RoundResult;
  /** Re-run a round from its seed without touching the balance (for review). */
  replay(
    seed: number,
    totalBet: number,
    opts?: { forcedGrid?: string[][]; carry?: Carry },
  ): RoundResult;
  setBalance(value: number): void;
}

export function createSession(
  game: CompiledGame,
  init: { seed: number; balance: number; features?: FeatureRuntime[]; hooks?: HookMap },
): Session {
  let balance = init.balance;
  let index = 0;
  let last: RoundResult | null = null;
  // Sticky wilds and other carried state follow the session from round to round.
  let carry: Carry = {};
  const round = (
    seed: number,
    totalBet: number,
    forcedGrid?: string[][],
    from: Carry = carry,
    cheat?: PlayOptions["cheat"],
  ) =>
    playRound(game, {
      seed,
      totalBet,
      forcedGrid,
      features: init.features,
      hooks: init.hooks,
      carry: from,
      cheat,
    });
  return {
    sessionSeed: init.seed,
    get balance() {
      return balance;
    },
    get spinCount() {
      return index;
    },
    get last() {
      return last;
    },
    play(totalBet, opts) {
      if (totalBet <= 0) throw new Error("Bet must be above 0.");
      if (balance < totalBet - 1e-9) throw new Error("Not enough balance for this bet.");
      const seed = opts?.seed ?? spinSeed(init.seed, index);
      index++;
      balance = money(balance - totalBet);
      const r = round(seed, totalBet, opts?.forcedGrid, carry, opts?.cheat);
      balance = money(balance + r.totalWin);
      carry = r.carryOut;
      last = r;
      return r;
    },
    replay(seed, totalBet, opts) {
      return round(seed, totalBet, opts?.forcedGrid, opts?.carry ?? {});
    },
    setBalance(value) {
      balance = money(value);
    },
  };
}
