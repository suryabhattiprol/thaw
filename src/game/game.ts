import type { Puzzle } from '../engine/generate';
import { type Mask, maskEq, maskHas } from '../engine/grid';
import { meltMask } from '../engine/sim';
import { canIgnite } from '../engine/dijkstra';

export const MAX_ATTEMPTS = 4;

export interface Attempt {
  embers: number[];
  /** number of mismatched cells */
  off: number;
}

export interface GameState {
  number: number;
  placed: number[];
  probes: number[];
  attempts: Attempt[];
  status: 'playing' | 'won' | 'lost';
  startedAt: number;
  finishedAt?: number;
}

export type Rejection = 'rock' | 'full' | 'ice' | 'over' | 'needEmbers' | 'frozen' | 'noClues';

/** Tests allowed for this puzzle (a twist can lower it). */
export const maxTests = (p: Puzzle) => p.twist?.tests ?? MAX_ATTEMPTS;

export function newGame(number: number, now = Date.now()): GameState {
  return { number, placed: [], probes: [], attempts: [], status: 'playing', startedAt: now };
}

export const score = (s: GameState) => s.probes.length + s.attempts.length;

export function toggleEmber(s: GameState, p: Puzzle, cell: number): GameState | Rejection {
  if (s.status !== 'playing') return 'over';
  if (p.board.hardness[cell] === 0) return 'rock';
  if (!canIgnite(p.board, cell) && !s.placed.includes(cell)) return 'frozen';
  if (s.placed.includes(cell)) return { ...s, placed: s.placed.filter((c) => c !== cell) };
  if (s.placed.length >= p.k) return 'full';
  return { ...s, placed: [...s.placed, cell].sort((a, b) => a - b) };
}

export function probe(s: GameState, p: Puzzle, cell: number): GameState | Rejection {
  if (s.status !== 'playing') return 'over';
  if (p.twist?.noClues) return 'noClues';
  if (p.board.hardness[cell] === 0) return 'rock';
  if (!maskHas(p.target, cell)) return 'ice';
  if (s.probes.includes(cell)) return s;
  return { ...s, probes: [...s.probes, cell] };
}

export function diffMarks(p: Puzzle, player: Mask): Map<number, 'melt' | 'ice'> {
  const marks = new Map<number, 'melt' | 'ice'>();
  const n = p.board.size * p.board.size;
  for (let i = 0; i < n; i++) {
    if (p.board.hardness[i] === 0) continue;
    const t = maskHas(p.target, i);
    const m = maskHas(player, i);
    if (t && !m) marks.set(i, 'melt');
    else if (!t && m) marks.set(i, 'ice');
  }
  return marks;
}

export interface MeltResult {
  state: GameState;
  player: Mask;
  marks: Map<number, 'melt' | 'ice'>;
  won: boolean;
}

export function melt(s: GameState, p: Puzzle, now = Date.now()): MeltResult | Rejection {
  if (s.status !== 'playing') return 'over';
  if (s.placed.length !== p.k) return 'needEmbers';
  const player = meltMask(p.board, s.placed, p.hours);
  const marks = diffMarks(p, player);
  const won = maskEq(player, p.target);
  const attempts = [...s.attempts, { embers: s.placed.slice(), off: marks.size }];
  const status = won ? 'won' : attempts.length >= maxTests(p) ? 'lost' : 'playing';
  const state: GameState = { ...s, attempts, status, ...(status !== 'playing' ? { finishedAt: now } : {}) };
  return { state, player, marks, won };
}

export const isRejection = (x: unknown): x is Rejection => typeof x === 'string';
