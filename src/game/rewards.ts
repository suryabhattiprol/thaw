import type { Puzzle } from '../engine/generate';
import { maskCount } from '../engine/grid';
import type { GameState } from './game';
import { getJSON, setJSON } from './storage';

export type Tone = 'gold' | 'ice' | 'fire' | 'green';

export interface Bonus {
  label: string;
  points: number;
  tone: Tone;
}

export interface Reward {
  headline: string;
  tone: Tone;
  cells: number;
  cellPoints: number;
  base: number;
  bonuses: Bonus[];
  combo: number;
  multiplier: number;
  /** the daily challenge pays triple */
  dailyBoost: number;
  total: number;
  xpBefore: number;
  xpAfter: number;
  levelBefore: number;
  levelAfter: number;
}

interface Progress {
  xp: number;
  combo: number;
  bestCombo: number;
}

export const CELL_POINTS = 10;
/** Daily puzzles are worth three times a level or endless board. */
export const DAILY_BOOST = 3;
const load = (): Progress => ({ xp: 0, combo: 0, bestCombo: 0, ...getJSON<Partial<Progress>>('rewards', {}) });
const save = (p: Progress) => setJSON('rewards', p);

/** XP needed to reach a level: 0, 300, 900, 1800, 3000, ... */
export const xpForLevel = (level: number) => 150 * level * (level - 1);

export function levelFor(xp: number): number {
  let L = 1;
  while (xpForLevel(L + 1) <= xp) L++;
  return L;
}

export function multiplierFor(combo: number): number {
  return combo >= 5 ? 3 : combo >= 4 ? 2.5 : combo >= 3 ? 2 : combo >= 2 ? 1.5 : 1;
}

export const getProgress = () => {
  const p = load();
  return { ...p, level: levelFor(p.xp), multiplier: multiplierFor(p.combo) };
};

/** Pure scoring of a solved board: base, per-cell points and bonuses (no multiplier yet). */
export function scoreSolve(s: GameState, p: Puzzle, now = Date.now()) {
  const cells = maskCount(p.target);
  const base = 50 * p.k + 10 * p.hours;
  const bonuses: Bonus[] = [];
  const melts = s.attempts.length;
  if (melts === 1) bonuses.push({ label: 'First try', points: 200, tone: 'gold' });
  if (s.probes.length === 0) bonuses.push({ label: 'No clues', points: 100, tone: 'ice' });
  if (now - s.startedAt < 45_000) bonuses.push({ label: 'Quick thaw', points: 75, tone: 'fire' });
  if (melts === 4) bonuses.push({ label: 'Clutch save', points: 120, tone: 'green' });
  if (p.mode === 'daily') bonuses.push({ label: 'Daily challenge', points: 300, tone: 'gold' });
  if (p.twist) bonuses.push({ label: `Twist: ${p.twist.name}`, points: 150, tone: 'ice' });
  const headline =
    melts === 1 && s.probes.length === 0 ? 'FLAWLESS!' : melts === 1 ? 'PERFECT!' : melts === 4 ? 'CLUTCH!' : melts === 2 ? 'GREAT!' : 'THAWED!';
  const tone: Tone = melts === 1 ? 'gold' : melts === 4 ? 'green' : 'fire';
  return { cells, cellPoints: cells * CELL_POINTS, base, bonuses, headline, tone };
}

/** Record a win: extend the combo, apply the multiplier, add XP. */
export function applyWin(s: GameState, p: Puzzle, now = Date.now()): Reward {
  const prog = load();
  const sc = scoreSolve(s, p, now);
  const combo = prog.combo + 1;
  const multiplier = multiplierFor(combo);
  const raw = sc.base + sc.cellPoints + sc.bonuses.reduce((a, b) => a + b.points, 0);
  const dailyBoost = p.mode === 'daily' ? DAILY_BOOST : 1;
  const total = Math.round(raw * multiplier * dailyBoost);
  const xpBefore = prog.xp;
  const xpAfter = xpBefore + total;
  save({ xp: xpAfter, combo, bestCombo: Math.max(prog.bestCombo, combo) });
  return { ...sc, combo, multiplier, dailyBoost, total, xpBefore, xpAfter, levelBefore: levelFor(xpBefore), levelAfter: levelFor(xpAfter) };
}

/** Record a loss: the combo breaks. Returns the combo that was lost. */
export function applyLoss(): number {
  const prog = load();
  const lost = prog.combo;
  save({ ...prog, combo: 0 });
  return lost;
}
