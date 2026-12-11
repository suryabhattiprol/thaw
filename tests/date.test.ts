import { describe, expect, it } from 'vitest';
import { dayForNumber, formatDay, msUntilLocalMidnight, puzzleNumberFor } from '../src/engine/date';

describe('date math', () => {
  it('numbers puzzles from Dec 1, 2026', () => {
    expect(puzzleNumberFor(new Date(2026, 11, 1, 0, 0, 1))).toBe(1);
    expect(puzzleNumberFor(new Date(2026, 11, 16, 23, 59))).toBe(16);
    expect(puzzleNumberFor(new Date(2027, 0, 1, 12))).toBe(32);
  });
  it('survives DST boundaries', () => {
    expect(puzzleNumberFor(new Date(2027, 2, 14, 12)) - puzzleNumberFor(new Date(2027, 2, 13, 12))).toBe(1);
    expect(puzzleNumberFor(new Date(2027, 10, 7, 12)) - puzzleNumberFor(new Date(2027, 10, 6, 12))).toBe(1);
  });
  it('maps numbers back to dates and weekdays', () => {
    expect(dayForNumber(16)).toEqual({ y: 2026, m: 11, d: 16, weekday: 3 });
    expect(formatDay(14)).toBe('Dec 14');
  });
  it('counts down to local midnight', () => {
    expect(msUntilLocalMidnight(new Date(2026, 11, 14, 23, 0, 0))).toBe(3_600_000);
  });
});
