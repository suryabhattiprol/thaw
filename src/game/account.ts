import { type BoardMode, type Me, api } from '../net/api';
import { puzzleNumberFor } from '../engine/date';
import { clearedCount, loadBest, loadLevels, totalStars } from './progress';
import { getJSON, loadGame, setJSON } from './storage';
import { score } from './game';

type Listener = (me: Me | null) => void;
const listeners = new Set<Listener>();

export const getMe = (): Me | null => getJSON<Me | null>('profile', null);

export function setMe(me: Me | null): void {
  setJSON('profile', me);
  listeners.forEach((l) => l(me));
}

export function onMe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Fire-and-forget score upload. Silently skipped when signed out or offline. */
export async function submit(mode: BoardMode, key: string, value: number, detail: Record<string, number> = {}): Promise<boolean> {
  const me = getMe();
  if (!me) return false;
  try {
    await api.submit(me.token, mode, key, value, detail);
    return true;
  } catch {
    return false;
  }
}

/** Push every local best to the server (after sign-up or sign-in). */
export async function syncAll(): Promise<void> {
  const today = puzzleNumberFor(new Date());
  const g = loadGame(today);
  const jobs: Promise<boolean>[] = [];
  if (g?.status === 'won') jobs.push(submit('daily', String(today), score(g)));
  const lv = loadLevels();
  if (clearedCount(lv)) jobs.push(submit('levels', 'best', totalStars(lv), { cleared: clearedCount(lv) }));
  const best = loadBest();
  if (best.solved) jobs.push(submit('endless', 'best', best.solved, { score: best.score }));
  await Promise.all(jobs);
}
