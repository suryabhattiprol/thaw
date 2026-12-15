import { INF, distanceMap } from './dijkstra';
import { type Board, type Mask, EMPTY, maskWith } from './grid';

/** Melt time per cell: min over embers of weighted distance. INF for unreachable or rock. */
export function meltTimes(board: Board, embers: readonly number[], maps?: Int32Array[]): Int32Array {
  const n = board.size * board.size;
  const out = new Int32Array(n).fill(INF);
  for (const e of embers) {
    const d = maps?.[e] ?? distanceMap(board, e);
    for (let i = 0; i < n; i++) if (d[i]! < out[i]!) out[i] = d[i]!;
  }
  // rocks never melt, even when a twist lets heat pass through them
  for (let i = 0; i < n; i++) if (board.hardness[i] === 0) out[i] = INF;
  return out;
}

export function maskFromTimes(times: Int32Array, hours: number): Mask {
  let m = EMPTY;
  for (let i = 0; i < times.length; i++) if (times[i]! <= hours) m = maskWith(m, i);
  return m;
}

export function meltMask(board: Board, embers: readonly number[], hours: number, maps?: Int32Array[]): Mask {
  return maskFromTimes(meltTimes(board, embers, maps), hours);
}

/** Cells grouped by the hour they melt, for 0..hours. */
export function hourBuckets(times: Int32Array, hours: number): number[][] {
  const buckets: number[][] = Array.from({ length: hours + 1 }, () => []);
  for (let i = 0; i < times.length; i++) {
    const t = times[i]!;
    if (t <= hours) buckets[t]!.push(i);
  }
  return buckets;
}
