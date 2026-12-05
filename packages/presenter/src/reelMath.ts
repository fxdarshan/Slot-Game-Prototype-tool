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
