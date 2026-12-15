import { allDistanceMaps } from './dijkstra';
import { PROFILES, type Profile, endlessProfile, levelProfile } from './difficulty';
import { dayForNumber } from './date';
import { type Board, type Hardness, type Mask, type Rules, colOf, idx, maskCount, neighbours, rowOf } from './grid';
import { canIgnite } from './dijkstra';
import { type Twist, twistFor } from './twists';
import { hash32, mulberry32, type Rng } from './rng';
import { maskFromTimes, meltTimes } from './sim';
import { everyEmberNecessary, nearMissCount, soloMasks, solve } from './solve';

export const SIZE = 7;
const STRICT_RETRIES = 400;
const MIN_NEAR_MISSES = 3;

export type Mode = 'daily' | 'level' | 'endless' | 'tutorial';

export interface Puzzle {
  mode: Mode;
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
  /** today's twist (daily puzzles from TWIST_START on) */
  twist: Twist | null;
}

type Axis = 'v' | 'h';

function mirror(n: number, i: number, axis: Axis): number {
  const r = rowOf(n, i);
  const c = colOf(n, i);
  return axis === 'v' ? idx(n, r, n - 1 - c) : idx(n, n - 1 - r, c);
}

function inHalf(n: number, i: number, axis: Axis): boolean {
  const mid = (n - 1) / 2;
  return axis === 'v' ? colOf(n, i) <= mid : rowOf(n, i) <= mid;
}

function makeHardness(rng: Rng, axis: Axis, size: number): Hardness[] {
  const n = size * size;
  const h = new Array<number>(n).fill(1);
  for (let i = 0; i < n; i++) {
    if (!inHalf(size, i, axis)) continue;
    const roll = rng.int(0, 99);
    h[i] = roll < 36 ? 1 : roll < 68 ? 2 : 3;
  }
  for (let i = 0; i < n; i++) if (!inHalf(size, i, axis)) h[i] = h[mirror(size, i, axis)]!;
  // Integer smoothing so hardness forms veins and pockets.
  for (let pass = 0; pass < 1; pass++) {
    const next = h.slice();
    for (let i = 0; i < n; i++) {
      if (!inHalf(size, i, axis) || !rng.chance(0.3)) continue;
      const nb = neighbours(size, i);
      let sum = 0;
      for (const j of nb) sum += h[j]!;
      next[i] = Math.floor((2 * sum + nb.length) / (2 * nb.length));
    }
    for (let i = 0; i < n; i++) if (!inHalf(size, i, axis)) next[i] = next[mirror(size, i, axis)]!;
    for (let i = 0; i < n; i++) h[i] = next[i]!;
  }
  return h as Hardness[];
}

function placeRocks(rng: Rng, h: Hardness[], axis: Axis, count: number, size: number): void {
  const n = size * size;
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < 200) {
    const i = rng.int(0, n - 1);
    if (h[i] === 0) continue;
    const m = mirror(size, i, axis);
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
      if (!canIgnite(board, i) || out.includes(i)) continue;
      const s = board.size;
      const ok = out.every((j) => Math.abs(rowOf(s, i) - rowOf(s, j)) + Math.abs(colOf(s, i) - colOf(s, j)) >= 3);
      if (ok) out.push(i);
    }
    if (out.length === k) return out.sort((a, b) => a - b);
  }
  return null;
}

interface Spec {
  mode: Mode;
  number: number;
  seed: (retry: number) => number;
  profile: Profile;
  weekday: number;
  twist?: Twist | null;
}

function tryBuild(spec: Spec, retry: number, relaxed: boolean): Puzzle | null {
  const { profile, number, weekday } = spec;
  const size = profile.size ?? SIZE;
  const rng = mulberry32(spec.seed(retry));
  const axis: Axis = rng.chance(0.6) ? 'v' : 'h';
  const hardness = makeHardness(rng, axis, size);
  placeRocks(rng, hardness, axis, rng.int(profile.rocks[0], profile.rocks[1]), size);
  const rules: Rules | undefined = spec.twist?.rules;
  const board: Board = rules ? { size, hardness, rules } : { size, hardness };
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
    mode: spec.mode,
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
    twist: spec.twist ?? null,
  };
}

function build(spec: Spec): Puzzle {
  for (let retry = 0; retry < STRICT_RETRIES; retry++) {
    const p = tryBuild(spec, retry, false);
    if (p) return p;
  }
  for (let retry = STRICT_RETRIES; retry < STRICT_RETRIES * 4; retry++) {
    const p = tryBuild(spec, retry, true);
    if (p) return p;
  }
  throw new Error(`Could not generate ${spec.mode} #${spec.number}`);
}

/** Daily puzzle. Frozen by tests/golden.json: never change what this produces. */
export function generatePuzzle(number: number): Puzzle {
  const { weekday } = dayForNumber(number);
  const twist = twistFor(number);
  return build({ mode: 'daily', number, weekday, profile: PROFILES[weekday]!, seed: (r) => hash32(number, r), twist });
}

export const LEVEL_COUNT = 200;

/** Campaign level 1..200, easy to hard across 10 towns. */
export function generateLevel(level: number): Puzzle {
  const profile = levelProfile(level);
  return build({ mode: 'level', number: level, weekday: -1, profile, seed: (r) => hash32(hash32(0x1e7e1, level), r) });
}

/** Endless puzzle `index` (0-based) of the run identified by `runSeed`. */
export function generateEndless(runSeed: number, index: number): Puzzle {
  const profile = endlessProfile(index);
  return build({ mode: 'endless', number: index + 1, weekday: -1, profile, seed: (r) => hash32(hash32(runSeed >>> 0, index + 0x5eed), r) });
}

const levelCache = new Map<number, Puzzle>();
export function getLevel(level: number): Puzzle {
  let p = levelCache.get(level);
  if (!p) {
    p = generateLevel(level);
    levelCache.set(level, p);
  }
  return p;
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
