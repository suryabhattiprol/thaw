import { allDistanceMaps } from './dijkstra';
import { PROFILES, type Profile } from './difficulty';
import { dayForNumber } from './date';
import { type Board, type Hardness, type Mask, colOf, idx, maskCount, neighbours, rowOf } from './grid';
import { hash32, mulberry32, type Rng } from './rng';
import { maskFromTimes, meltTimes } from './sim';
import { everyEmberNecessary, nearMissCount, soloMasks, solve } from './solve';

export const SIZE = 7;
const STRICT_RETRIES = 400;
const MIN_NEAR_MISSES = 3;

export interface Puzzle {
  number: number;
  board: Board;
  k: number;
  hours: number;
  embers: number[];
  target: Mask;
  /** melt time of every cell from the hidden embers (probe readings) */
  times: number[];
  weekday: number;
  label: string;
  retries: number;
  relaxed: boolean;
}

type Axis = 'v' | 'h';

function mirror(i: number, axis: Axis): number {
  const r = rowOf(SIZE, i);
  const c = colOf(SIZE, i);
  return axis === 'v' ? idx(SIZE, r, SIZE - 1 - c) : idx(SIZE, SIZE - 1 - r, c);
}

function inHalf(i: number, axis: Axis): boolean {
  const mid = (SIZE - 1) / 2;
  return axis === 'v' ? colOf(SIZE, i) <= mid : rowOf(SIZE, i) <= mid;
}

function makeHardness(rng: Rng, axis: Axis): Hardness[] {
  const n = SIZE * SIZE;
  const h = new Array<number>(n).fill(1);
  for (let i = 0; i < n; i++) {
    if (!inHalf(i, axis)) continue;
    const roll = rng.int(0, 99);
    h[i] = roll < 36 ? 1 : roll < 68 ? 2 : 3;
  }
  for (let i = 0; i < n; i++) if (!inHalf(i, axis)) h[i] = h[mirror(i, axis)]!;
  // Integer smoothing so hardness forms veins and pockets.
  for (let pass = 0; pass < 1; pass++) {
    const next = h.slice();
    for (let i = 0; i < n; i++) {
      if (!inHalf(i, axis) || !rng.chance(0.3)) continue;
      const nb = neighbours(SIZE, i);
      let sum = 0;
      for (const j of nb) sum += h[j]!;
      next[i] = Math.floor((2 * sum + nb.length) / (2 * nb.length));
    }
    for (let i = 0; i < n; i++) if (!inHalf(i, axis)) next[i] = next[mirror(i, axis)]!;
    for (let i = 0; i < n; i++) h[i] = next[i]!;
  }
  return h as Hardness[];
}

function placeRocks(rng: Rng, h: Hardness[], axis: Axis, count: number): void {
  const n = SIZE * SIZE;
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < 200) {
    const i = rng.int(0, n - 1);
    if (h[i] === 0) continue;
    const m = mirror(i, axis);
    if (m === i) {
      if (count - placed === 1 || rng.chance(0.25)) {
        h[i] = 0;
        placed += 1;
      }
    } else if (count - placed >= 2) {
      h[i] = 0;
      h[m] = 0;
      placed += 2;
    }
  }
}

function connected(board: Board): boolean {
  const n = board.size * board.size;
  const start = board.hardness.findIndex((v) => v !== 0);
  if (start < 0) return false;
  const seen = new Uint8Array(n);
  const stack = [start];
  seen[start] = 1;
  let count = 1;
  while (stack.length) {
    const u = stack.pop()!;
    for (const v of neighbours(board.size, u)) {
      if (board.hardness[v] !== 0 && !seen[v]) {
        seen[v] = 1;
        count++;
        stack.push(v);
      }
    }
  }
  return count === board.hardness.filter((v) => v !== 0).length;
}

function pickEmbers(rng: Rng, board: Board, k: number): number[] | null {
  const n = board.size * board.size;
  for (let attempt = 0; attempt < 60; attempt++) {
    const out: number[] = [];
    let guard = 0;
    while (out.length < k && guard++ < 100) {
      const i = rng.int(0, n - 1);
      if (board.hardness[i] === 0 || out.includes(i)) continue;
      const ok = out.every(
        (j) => Math.abs(rowOf(SIZE, i) - rowOf(SIZE, j)) + Math.abs(colOf(SIZE, i) - colOf(SIZE, j)) >= 3,
      );
      if (ok) out.push(i);
    }
    if (out.length === k) return out.sort((a, b) => a - b);
  }
  return null;
}

function tryBuild(number: number, retry: number, profile: Profile, weekday: number, relaxed: boolean): Puzzle | null {
  const rng = mulberry32(hash32(number, retry));
  const axis: Axis = rng.chance(0.6) ? 'v' : 'h';
  const hardness = makeHardness(rng, axis);
  placeRocks(rng, hardness, axis, rng.int(profile.rocks[0], profile.rocks[1]));
  const board: Board = { size: SIZE, hardness };
  if (!connected(board)) return null;
  const embers = pickEmbers(rng, board, profile.k);
  if (!embers) return null;
  const hours = rng.int(profile.hours[0], profile.hours[1]);
  const maps = allDistanceMaps(board);
  const times = meltTimes(board, embers, maps);
  const target = maskFromTimes(times, hours);
  const open = hardness.filter((v) => v !== 0).length;
  const iceShare = (open - maskCount(target)) / open;
  if (iceShare < 0.35 || iceShare > 0.65) return null;
  const solo = soloMasks(board, hours, maps);
  if (solve(board, solo, profile.k, target, 2).count !== 1) return null;
  if (!everyEmberNecessary(solo, embers, target)) return null;
  if (!relaxed && nearMissCount(board, solo, profile.k, target, 3, MIN_NEAR_MISSES) < MIN_NEAR_MISSES) return null;
  return {
    number,
    board,
    k: profile.k,
    hours,
    embers,
    target,
    times: Array.from(times),
    weekday,
    label: profile.label,
    retries: retry,
    relaxed,
  };
}

export function generatePuzzle(number: number): Puzzle {
  const { weekday } = dayForNumber(number);
  const profile = PROFILES[weekday]!;
  for (let retry = 0; retry < STRICT_RETRIES; retry++) {
    const p = tryBuild(number, retry, profile, weekday, false);
    if (p) return p;
  }
  for (let retry = STRICT_RETRIES; retry < STRICT_RETRIES * 4; retry++) {
    const p = tryBuild(number, retry, profile, weekday, true);
    if (p) return p;
  }
  throw new Error(`Could not generate puzzle #${number}`);
}

const cache = new Map<number, Puzzle>();
export function getPuzzle(number: number): Puzzle {
  let p = cache.get(number);
  if (!p) {
    p = generatePuzzle(number);
    cache.set(number, p);
  }
  return p;
}

/** Stable serialization used by the golden test. */
export function serializePuzzle(p: Puzzle): string {
  return JSON.stringify([p.number, p.board.hardness.join(''), p.k, p.hours, p.embers, p.target.lo, p.target.hi]);
}
