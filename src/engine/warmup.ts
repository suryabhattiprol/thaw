import type { Board } from './grid';

/** Hand-authored Day 0 board: 4x4, one ember, heat ran 3 hours. Unique (see tests/warmup.test.ts). */
export const WARMUP = {
  board: { size: 4, hardness: [1, 2, 3, 3, 1, 1, 2, 3, 2, 1, 2, 2, 3, 2, 1, 1] } as Board,
  k: 1,
  hours: 3,
  ember: 9,
} as const;
