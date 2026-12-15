import { type Board } from './grid';

export const INF = 1_000_000;

/** Hours for heat to enter cell v from neighbour u under the board's rules, or INF if it cannot. */
export function stepCost(board: Board, u: number, v: number): number {
  const r = board.rules;
  const h = board.hardness[v]!;
  let c: number;
  if (h === 0) c = r?.rockCost ?? INF;
  else if (h === 3 && r?.thickBlocks) c = INF;
  else c = h;
  if (c >= INF || !r?.wind) return c;
  const n = board.size;
  const dr = Math.sign(Math.floor(v / n) - Math.floor(u / n));
  const dc = Math.sign((v % n) - (u % n));
  const [wr, wc] = r.wind === 'E' ? [0, 1] : r.wind === 'W' ? [0, -1] : r.wind === 'S' ? [1, 0] : [-1, 0];
  const along = dr * wr + dc * wc;
  return along > 0 ? Math.max(1, c - 1) : along < 0 ? c + 1 : c;
}

/** Whether a fire can burn on this cell at all under the board's rules. */
export function canIgnite(board: Board, i: number): boolean {
  const h = board.hardness[i]!;
  return h !== 0 && !(h === 3 && board.rules?.thickBlocks);
}

function heatNeighbours(board: Board, i: number): number[] {
  const n = board.size;
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  const diag = !!board.rules?.diagonal;
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      if (dr && dc && !diag) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
    }
  return out;
}

/**
 * Weighted distance from `source` to every cell. Entering a cell costs its
 * hardness; rocks (hardness 0) are impassable unless a twist says otherwise.
 * O(n^2) selection is ideal for n <= 64.
 */
export function distanceMap(board: Board, source: number): Int32Array {
  const n = board.size * board.size;
  const dist = new Int32Array(n).fill(INF);
  const done = new Uint8Array(n);
  if (!canIgnite(board, source)) return dist;
  dist[source] = 0;
  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let best = INF;
    for (let i = 0; i < n; i++) {
      if (!done[i] && dist[i]! < best) {
        best = dist[i]!;
        u = i;
      }
    }
    if (u < 0) break;
    done[u] = 1;
    for (const v of heatNeighbours(board, u)) {
      if (done[v]) continue;
      const c = stepCost(board, u, v);
      if (c >= INF) continue;
      const nd = best + c;
      if (nd < dist[v]!) dist[v] = nd;
    }
  }
  return dist;
}

/** One distance map per cell (cells that cannot burn get an all-INF map). */
export function allDistanceMaps(board: Board): Int32Array[] {
  const n = board.size * board.size;
  const maps: Int32Array[] = [];
  for (let i = 0; i < n; i++) maps.push(distanceMap(board, i));
  return maps;
}
