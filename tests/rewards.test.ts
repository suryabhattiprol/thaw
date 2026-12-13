import { describe, expect, it } from 'vitest';
import { generateLevel } from '../src/engine/generate';
import type { GameState } from '../src/game/game';
import { levelFor, multiplierFor, scoreSolve, xpForLevel } from '../src/game/rewards';

const p = generateLevel(1);
const game = (melts: number, probes: number, startedAt = 0): GameState => ({
  number: 1,
  placed: p.embers,
  probes: Array.from({ length: probes }, (_, i) => i),
  attempts: Array.from({ length: melts }, () => ({ embers: p.embers, off: 0 })),
  status: 'won',
  startedAt,
});

describe('rewards', () => {
  it('awards flawless bonuses for a first-melt, no-probe, quick solve', () => {
    const r = scoreSolve(game(1, 0, 0), p, 10_000);
    expect(r.headline).toBe('FLAWLESS!');
    expect(r.bonuses.map((b) => b.label)).toEqual(['Perfect melt', 'No probes', 'Quick thaw']);
  });
  it('calls a fourth-melt win clutch and skips the quick bonus when slow', () => {
    const r = scoreSolve(game(4, 2, 0), p, 120_000);
    expect(r.headline).toBe('CLUTCH!');
    expect(r.bonuses.map((b) => b.label)).toEqual(['Clutch save']);
  });
  it('ramps the combo multiplier and the level curve', () => {
    expect([1, 2, 3, 4, 5, 9].map(multiplierFor)).toEqual([1, 1.5, 2, 2.5, 3, 3]);
    expect(xpForLevel(1)).toBe(0);
    expect(levelFor(0)).toBe(1);
    expect(levelFor(299)).toBe(1);
    expect(levelFor(300)).toBe(2);
    expect(levelFor(900)).toBe(3);
  });
});
