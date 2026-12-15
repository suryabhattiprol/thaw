/**
 * Sample leaderboard rows, shown only while a board has few real entries. They are always
 * labelled "Sample" in the UI, never ranked among real players, and vanish once 5 real
 * scores exist. Deterministic per board so they do not shuffle between visits.
 */
import { hash32, mulberry32 } from '../engine/rng';
import type { BoardMode } from './api';

export interface SampleRow {
  username: string;
  score: number;
  sub: string;
}

const NAMES = ['FrostByte', 'IcePick', 'Thawsome', 'EmberQueen', 'SnowPlow', 'Glacia', 'MeltDown', 'Kindle', 'Permafrosty', 'Slushie'];
export const SAMPLE_FILL_UNTIL = 5;

export function sampleRows(mode: BoardMode, key: string, count: number): SampleRow[] {
  const rng = mulberry32(hash32(mode.length * 7919 + key.length, Number(key) || 4242));
  const names = NAMES.slice().sort(() => rng.next() - 0.5).slice(0, count);
  const rows = names.map((username) => {
    if (mode === 'daily') return { username, score: rng.int(1, 6), sub: 'score' };
    if (mode === 'levels') {
      const cleared = rng.int(6, 48);
      return { username, score: cleared * 2 + rng.int(0, cleared), sub: `${cleared} levels` };
    }
    return { username, score: rng.int(3, 18), sub: `run score ${rng.int(20, 90)}` };
  });
  // daily: lower is better; levels and endless: higher is better
  return rows.sort((a, b) => (mode === 'daily' ? a.score - b.score : b.score - a.score));
}
