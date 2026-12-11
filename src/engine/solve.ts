import { type Board, type Mask, EMPTY, maskEq, maskOr, maskSubset, maskXorCount } from './grid';
import { maskFromTimes } from './sim';

/** Melted set produced by a single ember at each cell (EMPTY for rocks). */
export function soloMasks(board: Board, hours: number, maps: Int32Array[]): Mask[] {
  return maps.map((d, i) => (board.hardness[i] === 0 ? EMPTY : maskFromTimes(d, hours)));
}

/** Calls fn for every k-combination of items (k <= 4). Return true from fn to stop early. */
export function forEachCombo(items: readonly number[], k: number, fn: (combo: number[]) => boolean | void): void {
  const combo: number[] = [];
  const rec = (start: number): boolean => {
    if (combo.length === k) return fn(combo.slice()) === true;
    for (let i = start; i <= items.length - (k - combo.length); i++) {
      combo.push(items[i]!);
      if (rec(i + 1)) return true;
      combo.pop();
    }
    return false;
  };
  rec(0);
}

function orAll(solo: Mask[], cells: readonly number[]): Mask {
  let m = EMPTY;
  for (const c of cells) m = maskOr(m, solo[c]!);
  return m;
}

export interface SolveResult {
  count: number;
  solutions: number[][];
}

/** Count k-placements whose melted set equals target, stopping after `cap`. */
export function solve(board: Board, solo: Mask[], k: number, target: Mask, cap = 2): SolveResult {
  const candidates: number[] = [];
  for (let i = 0; i < solo.length; i++) {
    if (board.hardness[i] !== 0 && maskSubset(solo[i]!, target)) candidates.push(i);
  }
  const solutions: number[][] = [];
  forEachCombo(candidates, k, (combo) => {
    if (maskEq(orAll(solo, combo), target)) solutions.push(combo);
    return solutions.length >= cap;
  });
  return { count: solutions.length, solutions };
}

/** Every ember is needed: dropping any one changes the melted set. */
export function everyEmberNecessary(solo: Mask[], embers: readonly number[], target: Mask): boolean {
  for (let skip = 0; skip < embers.length; skip++) {
    const rest = embers.filter((_, j) => j !== skip);
    if (maskEq(orAll(solo, rest), target)) return false;
  }
  return true;
}

/** Placements whose melted set is within 1..maxDiff cells of the target. */
export function nearMissCount(board: Board, solo: Mask[], k: number, target: Mask, maxDiff = 3, cap = 50): number {
  const cells: number[] = [];
  for (let i = 0; i < solo.length; i++) if (board.hardness[i] !== 0) cells.push(i);
  let count = 0;
  forEachCombo(cells, k, (combo) => {
    const d = maskXorCount(orAll(solo, combo), target);
    if (d >= 1 && d <= maxDiff) count++;
    return count >= cap;
  });
  return count;
}

export { orAll };
