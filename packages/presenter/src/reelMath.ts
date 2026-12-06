/**
 * Reel strip maths (pure). A reel is an endless strip of cells; cell n sits at
 * y = p − n·pitch, where p grows while spinning. At rest p = m·pitch, so row r (0 = top)
 * shows cell m − r. New cells enter from the top.
 */
export function visibleCells(p: number, pitch: number, rows: number): number[] {
  const nMax = Math.ceil(p / pitch + 1) - 1;
  const nMin = Math.floor(p / pitch - rows) + 1;
  const out: number[] = [];
  for (let n = nMax; n >= nMin; n--) out.push(n);
  return out;
}

export function cellY(n: number, p: number, pitch: number): number {
  return p - n * pitch;
}

/**
 * Where to stop so the final symbols enter from above: the first rest index whose cells are
 * all still hidden. Returns m; row r will show cell m − r.
 */
export function stopTarget(p: number, pitch: number, rows: number): number {
  return Math.floor(p / pitch) + rows + 1;
}

/**
 * Tumble gravity for one column (matches the engine's cascade): removed rows empty, held rows
 * (sticky) stay, every other survivor falls into the lowest free slot keeping its order.
 * Returns old row → new row for survivors and the rows left free at the top for new symbols.
 */
export function tumbleMap(
  rows: number,
  removed: readonly number[],
  held: readonly number[] = [],
): { moves: Map<number, number>; fresh: number[] } {
  const gone = new Set(removed);
  const stay = new Set(held);
  const falling: number[] = [];
  for (let r = 0; r < rows; r++) if (!gone.has(r) && !stay.has(r)) falling.push(r);
  const moves = new Map<number, number>();
  for (const r of stay) if (!gone.has(r)) moves.set(r, r);
  const fresh: number[] = [];
  let f = falling.length - 1;
  for (let r = rows - 1; r >= 0; r--) {
    if (stay.has(r) && !gone.has(r)) continue;
    if (f >= 0) moves.set(falling[f--]!, r);
    else fresh.push(r);
  }
  fresh.sort((a, b) => a - b);
  return { moves, fresh };
}
