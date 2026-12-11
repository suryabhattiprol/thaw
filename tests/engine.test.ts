import { describe, expect, it } from 'vitest';
import { INF, allDistanceMaps, distanceMap } from '../src/engine/dijkstra';
import { type Board, maskEq, maskFromCells, maskCount, maskHas } from '../src/engine/grid';
import { mulberry32 } from '../src/engine/rng';
import { meltMask, meltTimes, hourBuckets } from '../src/engine/sim';
import { forEachCombo, orAll, soloMasks } from '../src/engine/solve';

const b4: Board = { size: 4, hardness: [1, 2, 3, 0, 1, 1, 2, 3, 2, 1, 0, 2, 3, 2, 1, 1] };

describe('dijkstra', () => {
  it('matches a hand-computed 4x4 case', () => {
    const d = distanceMap(b4, 0);
    // row 0: 0, 2, 5, rock
    expect(d[0]).toBe(0);
    expect(d[1]).toBe(2);
    expect(d[2]).toBe(5);
    expect(d[3]).toBe(INF);
    // (1,0)=1, (1,1)=2, (2,1)=3, (2,0)=3, (3,2) via (3,1)? 0->4(1)->5(2)->9(3)->13(5)->14(6)
    expect(d[4]).toBe(1);
    expect(d[5]).toBe(2);
    expect(d[9]).toBe(3);
    expect(d[14]).toBe(6);
    expect(d[10]).toBe(INF);
  });
  it('treats rock sources as unreachable', () => {
    expect(Array.from(distanceMap(b4, 3)).every((v) => v === INF)).toBe(true);
  });
});

describe('masks', () => {
  it('OR of solo masks equals brute-force min distance, 200 random placements', () => {
    const rng = mulberry32(42);
    const board: Board = { size: 7, hardness: Array.from({ length: 49 }, () => rng.int(0, 9) === 0 ? 0 : rng.int(1, 3)) as Board['hardness'] };
    const maps = allDistanceMaps(board);
    for (let t = 0; t < 200; t++) {
      const hours = rng.int(2, 6);
      const embers = [rng.int(0, 48), rng.int(0, 48), rng.int(0, 48)].filter((e) => board.hardness[e] !== 0);
      const solo = soloMasks(board, hours, maps);
      expect(maskEq(orAll(solo, embers), meltMask(board, embers, hours))).toBe(true);
    }
  });
  it('handles bits above 32', () => {
    const m = maskFromCells([0, 31, 32, 48]);
    expect(maskCount(m)).toBe(4);
    expect(maskHas(m, 48)).toBe(true);
    expect(maskHas(m, 47)).toBe(false);
  });
});

describe('sim helpers', () => {
  it('buckets cells by melt hour', () => {
    const times = meltTimes(b4, [0]);
    const buckets = hourBuckets(times, 3);
    expect(buckets[0]).toEqual([0]);
    expect(buckets[1]).toEqual([4]);
    expect(buckets[2]!.sort()).toEqual([1, 5]);
  });
  it('enumerates combinations', () => {
    let n = 0;
    forEachCombo([1, 2, 3, 4, 5], 3, () => void n++);
    expect(n).toBe(10);
  });
});
