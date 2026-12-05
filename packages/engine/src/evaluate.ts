import { betUnit, type CompiledGame } from "@sgpt/schema";
import type { Cell, Grid, Win } from "./types";

/** Round to cents so wins never show floating-point noise. */
export const money = (x: number): number => Math.round(x * 100) / 100;

/** Pay-system evaluators (architecture.md §7.4). Each returns wins for one grid. */
export function evaluateGrid(game: CompiledGame, grid: Grid, totalBet: number): Win[] {
  return evaluatePays(game, grid, totalBet).concat(evaluateScatters(game, grid, totalBet));
}

/** Line or ways wins only (no scatters). */
export function evaluatePays(game: CompiledGame, grid: Grid, totalBet: number): Win[] {
  const unit = betUnit(game, totalBet);
  return game.paySystem === "lines"
    ? evaluateLines(game, grid, unit)
    : evaluateWays(game, grid, unit);
}

// ---------- Lines ----------

export function evaluateLines(game: CompiledGame, grid: Grid, unit: number): Win[] {
  const wins: Win[] = [];
  game.lines.forEach((line, li) => {
    const ltr = lineWin(game, grid, line, li, "ltr", unit);
    if (ltr) wins.push(ltr);
    if (game.bothWays && (!ltr || ltr.count < game.reels)) {
      const rtl = lineWin(game, grid, line, li, "rtl", unit);
      if (rtl) wins.push(rtl);
    }
  });
  return wins;
}

function lineWin(
  game: CompiledGame,
  grid: Grid,
  line: Int32Array,
  lineIndex: number,
  direction: "ltr" | "rtl",
  unit: number,
): Win | null {
  const n = game.reels;
  const cellAt = (i: number): Cell => {
    const reel = direction === "ltr" ? i : n - 1 - i;
    return [reel, line[reel]!];
  };
  const symAt = (i: number): number => {
    const [r, row] = cellAt(i);
    return grid[r]![row]!;
  };

  const first = symAt(0);
  if (game.isScatter[first]) return null;

  // Candidate 1: a run of wilds paying as wilds.
  let wildRun = 0;
  while (wildRun < n && game.isWild[symAt(wildRun)]) wildRun++;
  const wildSym = game.isWild[first] ? first : -1;
  const wildPay = wildSym >= 0 ? (game.pays[wildSym]![wildRun] ?? 0) : 0;

  // Candidate 2: the first non-wild symbol, extended by substituting wilds.
  let sym = -1;
  let count = 0;
  if (wildRun < n) {
    const s = symAt(wildRun);
    if (!game.isScatter[s] && !game.isWild[s]) {
      sym = s;
      while (count < n) {
        const c = symAt(count);
        if (c === s || (game.isWild[c] && game.subs[c]![s])) count++;
        else break;
      }
      if (count <= wildRun) count = 0; // a leading wild that can't stand in for s breaks the line
    }
  }
  const symPay = sym >= 0 && count > 0 ? (game.pays[sym]![count] ?? 0) : 0;

  let winSym: number;
  let winCount: number;
  let payX: number;
  if (symPay > 0 && symPay >= wildPay) {
    winSym = sym;
    winCount = count;
    payX = symPay;
  } else if (wildPay > 0) {
    winSym = wildSym;
    winCount = wildRun;
    payX = wildPay;
  } else return null;

  return {
    kind: "line",
    symbolId: game.symbols[winSym]!.id,
    count: winCount,
    positions: Array.from({ length: winCount }, (_, i) => cellAt(i)),
    lineIndex,
    direction,
    payX,
    amount: money(payX * unit),
  };
}

// ---------- Ways ----------

/**
 * Left-to-right ways. A combination needs at least one real symbol (wilds alone don't pay
 * in ways games), then counts matching cells on each adjacent reel; ways = product of counts.
 */
export function evaluateWays(game: CompiledGame, grid: Grid, unit: number): Win[] {
  const wins: Win[] = [];
  game.symbols.forEach((def, s) => {
    if (def.kind !== "regular" || game.minPayCount[s] === Infinity) return;
    let ways = 1;
    let len = 0;
    let real = 0;
    const positions: Cell[] = [];
    for (let r = 0; r < game.reels; r++) {
      let m = 0;
      grid[r]!.forEach((c, row) => {
        if (c === s || (game.isWild[c] && game.subs[c]![s])) {
          m++;
          positions.push([r, row]);
          if (c === s) real++;
        }
      });
      if (m === 0) break;
      ways *= m;
      len++;
    }
    const payX = game.pays[s]![len] ?? 0;
    if (payX > 0 && real > 0) {
      wins.push({
        kind: "ways",
        symbolId: def.id,
        count: len,
        positions,
        ways,
        payX,
        amount: money(payX * ways * unit),
      });
    }
  });
  return wins;
}

// ---------- Scatters ----------

/** Scatters pay anywhere on the grid, as multiples of the total bet. */
export function evaluateScatters(game: CompiledGame, grid: Grid, totalBet: number): Win[] {
  const wins: Win[] = [];
  game.symbols.forEach((def, s) => {
    if (!game.isScatter[s]) return;
    const positions: Cell[] = [];
    grid.forEach((col, r) => col.forEach((c, row) => c === s && positions.push([r, row])));
    const payX = game.pays[s]![positions.length] ?? 0;
    if (payX > 0) {
      wins.push({
        kind: "scatter",
        symbolId: def.id,
        count: positions.length,
        positions,
        payX,
        amount: money(payX * totalBet),
      });
    }
  });
  return wins;
}
