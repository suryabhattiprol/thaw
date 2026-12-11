import { describe, expect, it } from 'vitest';
import { allDistanceMaps } from '../src/engine/dijkstra';
import { generatePuzzle, serializePuzzle } from '../src/engine/generate';
import { maskEq } from '../src/engine/grid';
import { meltMask } from '../src/engine/sim';
import { soloMasks, solve } from '../src/engine/solve';
import golden from './golden.json';

describe('generator', () => {
  it('is deterministic', () => {
    expect(serializePuzzle(generatePuzzle(16))).toBe(serializePuzzle(generatePuzzle(16)));
  });
  it('produces unique, consistent puzzles for the first 40 days', () => {
    for (let n = 1; n <= 40; n++) {
      const p = generatePuzzle(n);
      const maps = allDistanceMaps(p.board);
      expect(maskEq(meltMask(p.board, p.embers, p.hours, maps), p.target)).toBe(true);
      expect(solve(p.board, soloMasks(p.board, p.hours, maps), p.k, p.target, 3).count).toBe(1);
      expect(p.relaxed).toBe(false);
    }
  });
  it('matches the golden freeze for #1 to #60', () => {
    const now = Array.from({ length: 60 }, (_, i) => serializePuzzle(generatePuzzle(i + 1)));
    expect(now).toEqual(golden);
  });
});
