import type { CompiledGame } from "@sgpt/schema";
import { money } from "./evaluate";
import { runSpin, type HookMap } from "./pipeline";
import { spinSeed } from "./rng";
import type { SpinResult } from "./types";

/**
 * A play session: balance, bet and spin history. Spin N always uses spinSeed(sessionSeed, N),
 * so a whole session is reproducible from its seed.
 */
export interface Session {
  readonly sessionSeed: number;
  readonly balance: number;
  readonly spinCount: number;
  readonly last: SpinResult | null;
  /** Pay the bet, spin, add the win. Throws if the balance is too low. */
  spin(totalBet: number, opts?: { forcedGrid?: string[][] }): SpinResult;
  /** Re-run a spin from its seed without touching the balance (for review). */
  replay(seed: number, totalBet: number, opts?: { forcedGrid?: string[][] }): SpinResult;
  setBalance(value: number): void;
}

export function createSession(
  game: CompiledGame,
  init: { seed: number; balance: number; hooks?: HookMap },
): Session {
  let balance = init.balance;
  let index = 0;
  let last: SpinResult | null = null;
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
    spin(totalBet, opts) {
      if (totalBet <= 0) throw new Error("Bet must be above 0.");
      if (balance < totalBet - 1e-9) throw new Error("Not enough balance for this bet.");
      const seed = spinSeed(init.seed, index++);
      balance = money(balance - totalBet);
      const r = runSpin(game, { totalBet, seed, forcedGrid: opts?.forcedGrid, hooks: init.hooks });
      balance = money(balance + r.totalWin);
      last = r;
      return r;
    },
    replay(seed, totalBet, opts) {
      return runSpin(game, { totalBet, seed, forcedGrid: opts?.forcedGrid, hooks: init.hooks });
    },
    setBalance(value) {
      balance = money(value);
    },
  };
}
