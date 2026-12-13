import { puzzleNumberFor } from '../engine/date';

export const today = () => puzzleNumberFor(new Date());

function go(hash: string): void {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

export type BoardTab = 'daily' | 'levels' | 'endless';

export const nav = {
  home: () => go('#/'),
  daily: (n?: number) => go(n && n !== today() ? `#/daily/${n}` : '#/daily'),
  levels: () => go('#/levels'),
  level: (n: number) => go(`#/level/${n}`),
  endless: () => go('#/endless'),
  leaderboard: (tab: BoardTab = 'daily') => go(`#/leaderboard/${tab}`),
  intro: () => go('#/intro'),
};

export function chipButton(label: string, onClick: () => void, cls = 'chip chip--link'): HTMLElement {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}
