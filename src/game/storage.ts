import type { GameState } from './game';
import { type Stats, emptyStats } from './stats';

const PREFIX = 'thaw:v1:';
const memory = new Map<string, string>();

function get(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function set(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    memory.set(key, value);
  }
}

function json<T>(key: string, fallback: T): T {
  const raw = get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const loadGame = (n: number): GameState | null => json<GameState | null>(`game:${n}`, null);
export const saveGame = (s: GameState): void => set(`game:${s.number}`, JSON.stringify(s));
export const loadGameKey = (key: string): GameState | null => json<GameState | null>(`game:${key}`, null);
export const saveGameKey = (key: string, s: GameState | null): void => set(`game:${key}`, JSON.stringify(s));
export const getJSON = <T>(key: string, fallback: T): T => json<T>(key, fallback);
export const setJSON = (key: string, value: unknown): void => set(key, JSON.stringify(value));
export const loadStats = (): Stats => ({ ...emptyStats(), ...json<Partial<Stats>>('stats', {}) });
export const saveStats = (s: Stats): void => set('stats', JSON.stringify(s));

export interface Settings {
  reduced: boolean | null;
  muted?: boolean;
}
export const loadSettings = (): Settings => ({ reduced: null, muted: false, ...json<Partial<Settings>>('settings', {}) });
export const saveSettings = (s: Settings): void => set('settings', JSON.stringify(s));
const INTRO_COOKIE = 'thaw_intro_seen';

/** First-visit flag: a first-party cookie plus localStorage, so either one surviving counts. */
export const isOnboarded = (): boolean => {
  if (get('onboarded') === '1') return true;
  try {
    return document.cookie.split('; ').some((c) => c === `${INTRO_COOKIE}=1`);
  } catch {
    return false;
  }
};
export const setOnboarded = (): void => {
  set('onboarded', '1');
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${INTRO_COOKIE}=1; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* cookies disabled: localStorage still remembers */
  }
};
