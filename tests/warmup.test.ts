import { describe, expect, it } from 'vitest';
import { allDistanceMaps } from '../src/engine/dijkstra';
import { soloMasks, solve } from '../src/engine/solve';
import { WARMUP } from '../src/engine/warmup';

describe('warm-up board', () => {
  it('has exactly one solution', () => {
    const maps = allDistanceMaps(WARMUP.board);
    const solo = soloMasks(WARMUP.board, WARMUP.hours, maps);
    const res = solve(WARMUP.board, solo, 1, solo[WARMUP.ember]!, 3);
    expect(res.count).toBe(1);
    expect(res.solutions[0]).toEqual([WARMUP.ember]);
  });
});
