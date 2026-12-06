import type { CompiledGame } from "@sgpt/schema";
import { money } from "./evaluate";
import { runSpin, type HookMap } from "./pipeline";
import type { Carry, Cell, SpinResult } from "./types";

/**
 * A round = one paid spin plus any feature it triggers (architecture.md §7.5).
 * Feature behaviour comes from feature modules (ADR 003) through the FeatureRuntime interface,
 * so the engine never needs to know about free spins, Hold & Win, etc.
 */
export interface Trigger {
  cells: Cell[];
  /** Spins, picks or respins awarded. */
  awarded: number;
}

export interface FeatureSpin {
  result: SpinResult;
  /** 1-based spin number. */
  index: number;
  /** Spins awarded so far (grows on retriggers). */
  total: number;
  retrigger?: { added: number; cells: Cell[] };
  /** Feature win including this spin. */
  runningWin: number;
}

export interface FeatureRun {
  /** How the presenter plays it. Omitted = "spins" (free spins). */
  kind?: "spins" | "holdAndWin" | "pick" | "wheel";
  title: string;
  /** Spins, respins or picks awarded at the start. */
  awarded: number;
  multiplier: number;
  /** Free spins played (empty for other kinds). */
  spins: FeatureSpin[];
  /** Kind-specific detail (HoldAndWinRun, PickRun, WheelRun…). */
  data?: unknown;
  totalWin: number;
  capped: boolean;
}

/** A cash value on a cell (Hold & Win), as a multiple of the total bet. */
export interface CashCell {
  reel: number;
  row: number;
  /** × total bet (jackpots use their prize). */
  value: number;
  /** Jackpot name, when this cell is a jackpot. */
  jackpot?: string;
}

export interface HoldAndWinRun {
  reels: number;
  rows: number;
  respins: number;
  /** Cells locked when the feature starts. */
  start: CashCell[];
  /** Each respin: what landed and how many respins are left after it. */
  steps: { landed: CashCell[]; left: number }[];
  full: boolean;
  /** × total bet, added when the grid is full. */
  fullPrize: number;
  /** Jackpot won for a full grid, if set. */
  fullJackpot?: string;
}

export interface FeatureRunContext {
  seed: number;
  totalBet: number;
  /** Most the feature may still pay before the max win is reached (currency). Infinity = no cap. */
  capLeft: number;
  /** Modifier hooks (wilds, multipliers) that also apply to spins inside the feature. */
  hooks: HookMap;
  /** Cheat data for this feature's run (e.g. Hold & Win "jump to state"). */
  cheat?: unknown;
}

export interface FeatureRuntime {
  id: string;
  type: string;
  title: string;
  /** For anticipation and near-miss: the trigger symbol and how many trigger the feature. */
  anticipation?: { symbolId: string; needed: number };
  /** Extra hooks this feature adds to every base-game spin. */
  baseHooks?: HookMap;
  /** Hooks for every spin, base and feature (modifiers check ctx.mode themselves). */
  spinHooks?: HookMap;
  /** Modifiers never trigger a feature of their own. */
  modifier?: boolean;
  checkTrigger(base: SpinResult): Trigger | null;
  run(trigger: Trigger, ctx: FeatureRunContext): FeatureRun;
}

/** Concatenate hook maps, stage by stage, in order. */
export function mergeHooks(...maps: (HookMap | undefined)[]): HookMap {
  const out: HookMap = {};
  for (const m of maps) {
    for (const [stage, list] of Object.entries(m ?? {})) {
      const k = stage as keyof HookMap;
      out[k] = [...(out[k] ?? []), ...(list ?? [])];
    }
  }
  return out;
}

export interface RoundResult {
  seed: number;
  totalBet: number;
  /** State this round started from (replays need it) and the state it leaves for the next. */
  carryIn: Carry;
  carryOut: Carry;
  base: SpinResult;
  feature?: FeatureRun & { id: string; type: string; trigger: Trigger };
  totalWin: number;
  x: number;
  capped: boolean;
}

export interface RoundOptions {
  seed: number;
  totalBet: number;
  forcedGrid?: string[][];
  /** Active features in bonus-hierarchy order: the first one that triggers wins. */
  features?: FeatureRuntime[];
  hooks?: HookMap;
  carry?: Carry;
  /** Cheat data passed to one feature's run. */
  cheat?: { featureId: string; data: unknown };
}

export function playRound(game: CompiledGame, opts: RoundOptions): RoundResult {
  const features = opts.features ?? [];
  const spinHooks = mergeHooks(...features.map((f) => f.spinHooks));
  const hooks = mergeHooks(opts.hooks, ...features.map((f) => f.baseHooks), spinHooks);
  const carryIn = opts.carry ?? {};
  const base = runSpin(game, {
    seed: opts.seed,
    totalBet: opts.totalBet,
    forcedGrid: opts.forcedGrid,
    hooks,
    carry: carryIn,
  });
  const capX = game.config.bet.maxWinX;
  const cap = capX > 0 ? capX * opts.totalBet : Infinity;

  let feature: RoundResult["feature"];
  if (!base.capped) {
    for (const f of features) {
      if (f.modifier) continue;
      const trigger = f.checkTrigger(base);
      if (!trigger) continue;
      const run = f.run(trigger, {
        seed: opts.seed,
        totalBet: opts.totalBet,
        capLeft: cap - base.totalWin,
        hooks: spinHooks,
        cheat: opts.cheat?.featureId === f.id ? opts.cheat.data : undefined,
      });
      feature = { ...run, id: f.id, type: f.type, trigger };
      break;
    }
  }
  let total = money(base.totalWin + (feature?.totalWin ?? 0));
  let capped = base.capped || (feature?.capped ?? false);
  if (total > cap) {
    total = money(cap);
    capped = true;
  }
  return {
    seed: opts.seed,
    totalBet: opts.totalBet,
    carryIn,
    carryOut: base.carry,
    base,
    feature,
    totalWin: total,
    x: total / opts.totalBet,
    capped,
  };
}

/** Count a symbol on a result's final grid. */
export function findSymbol(result: SpinResult, symbolId: string): Cell[] {
  const out: Cell[] = [];
  result.grid.forEach((col, r) => col.forEach((s, row) => s === symbolId && out.push([r, row])));
  return out;
}
