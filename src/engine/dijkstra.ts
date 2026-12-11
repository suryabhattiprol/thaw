import { type Board, neighbours } from './grid';

export const INF = 1_000_000;

/**
 * Weighted distance from `source` to every cell. Entering a cell costs its
 * hardness; rocks (hardness 0) are impassable. O(n^2) selection is ideal for n <= 64.
 */
export function distanceMap(board: Board, source: number): Int32Array {
  const n = board.size * board.size;
  const dist = new Int32Array(n).fill(INF);
  const done = new Uint8Array(n);
  if (board.hardness[source] === 0) return dist;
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
    for (const v of neighbours(board.size, u)) {
      const h = board.hardness[v]!;
      if (h === 0 || done[v]) continue;
      const nd = best + h;
      if (nd < dist[v]!) dist[v] = nd;
    }
  }
  return dist;
}

/** One distance map per cell (rocks get an all-INF map). */
export function allDistanceMaps(board: Board): Int32Array[] {
  const n = board.size * board.size;
  const maps: Int32Array[] = [];
  for (let i = 0; i < n; i++) maps.push(distanceMap(board, i));
  return maps;
}
