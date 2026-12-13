import { describe, expect, it } from 'vitest';
import { allDistanceMaps } from '../src/engine/dijkstra';
import { generateEndless, generateLevel, serializePuzzle } from '../src/engine/generate';
import { soloMasks, solve } from '../src/engine/solve';

describe('levels and endless', () => {
  it('ramps from small one-ember boards to large three-ember boards', () => {
    expect(generateLevel(1).board.size).toBe(5);
    expect(generateLevel(1).k).toBe(1);
    expect(generateLevel(50).board.size).toBe(7);
    expect(generateLevel(50).k).toBe(3);
  });
  it('every level has exactly one solution', () => {
    for (const L of [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]) {
      const p = generateLevel(L);
      const solo = soloMasks(p.board, p.hours, allDistanceMaps(p.board));
      expect(solve(p.board, solo, p.k, p.target, 3).count).toBe(1);
    }
  });
  it('endless is deterministic per run seed and differs between runs', () => {
    expect(serializePuzzle(generateEndless(7, 3))).toBe(serializePuzzle(generateEndless(7, 3)));
    expect(serializePuzzle(generateEndless(7, 3))).not.toBe(serializePuzzle(generateEndless(8, 3)));
  });
});
