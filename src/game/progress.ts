import { LEVEL_COUNT } from '../engine/generate';
import { getJSON, setJSON } from './storage';

// ---------- levels ----------

export interface LevelProgress {
  /** level number -> best stars (1..3) */
  stars: Record<string, number>;
}

/** 3 stars: solved on the first melt with at most one probe. 2 stars: score 4 or less. */
export function starsFor(score: number): number {
  return score <= 2 ? 3 : score <= 4 ? 2 : 1;
}

// v2: the 200-level town journey replaced the original 50 levels, so progress starts fresh
export const loadLevels = (): LevelProgress => getJSON<LevelProgress>('levels:v2', { stars: {} });

export function recordLevel(level: number, score: number): { stars: number; improved: boolean; progress: LevelProgress } {
  const p = loadLevels();
  const stars = starsFor(score);
  const prev = p.stars[String(level)] ?? 0;
  const improved = stars > prev;
  if (improved) p.stars[String(level)] = stars;
  setJSON('levels:v2', p);
  return { stars, improved, progress: p };
}

export const totalStars = (p: LevelProgress) => Object.values(p.stars).reduce((a, b) => a + b, 0);
export const clearedCount = (p: LevelProgress) => Object.keys(p.stars).length;

/** Highest level the player may open: one past the furthest cleared level. */
export function unlockedUpTo(p: LevelProgress): number {
  let max = 0;
  for (const k of Object.keys(p.stars)) max = Math.max(max, Number(k));
  return Math.min(LEVEL_COUNT, max + 1);
}

// ---------- endless ----------

export interface EndlessRun {
  seed: number;
  index: number;
  solved: number;
  score: number;
}

export interface EndlessBest {
  solved: number;
  score: number;
}

export const loadRun = (): EndlessRun | null => getJSON<EndlessRun | null>('endless:run', null);
export const saveRun = (r: EndlessRun | null): void => setJSON('endless:run', r);
export const loadBest = (): EndlessBest => getJSON<EndlessBest>('endless:best', { solved: 0, score: 0 });

export function newRun(): EndlessRun {
  const seed = (Math.random() * 0xffffffff) >>> 0;
  const run = { seed, index: 0, solved: 0, score: 0 };
  saveRun(run);
  return run;
}

/** Returns true when this run beat the stored best. */
export function finishRun(run: EndlessRun): boolean {
  const best = loadBest();
  const better = run.solved > best.solved || (run.solved === best.solved && run.solved > 0 && run.score < best.score);
  if (better) setJSON('endless:best', { solved: run.solved, score: run.score });
  saveRun(null);
  return better;
}
