export interface Profile {
  /** board side length (default 7) */
  size?: number;
  k: number;
  hours: [number, number];
  rocks: [number, number];
  label: string;
}

/** Indexed by JS weekday: 0 = Sunday ... 6 = Saturday. */
export const PROFILES: readonly Profile[] = [
  { k: 3, hours: [4, 5], rocks: [2, 4], label: 'hard' },
  { k: 2, hours: [3, 4], rocks: [2, 3], label: 'gentle' },
  { k: 2, hours: [4, 5], rocks: [2, 4], label: 'easy' },
  { k: 2, hours: [5, 6], rocks: [3, 4], label: 'medium' },
  { k: 3, hours: [3, 4], rocks: [2, 4], label: 'medium' },
  { k: 3, hours: [4, 5], rocks: [3, 5], label: 'hard' },
  { k: 3, hours: [5, 6], rocks: [3, 5], label: 'hardest' },
];

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** Campaign ramp: small boards with one ember first, ending on hard 7x7 three-ember boards. */
export function levelProfile(level: number): Profile {
  const L = Math.max(1, Math.min(50, Math.round(level)));
  if (L <= 5) return { size: 5, k: 1, hours: [2, 3], rocks: [0, 1], label: 'easy' };
  if (L <= 10) return { size: 5, k: 1, hours: [3, 4], rocks: [1, 2], label: 'easy' };
  if (L <= 15) return { size: 6, k: 2, hours: [2, 3], rocks: [0, 2], label: 'gentle' };
  if (L <= 20) return { size: 6, k: 2, hours: [3, 4], rocks: [1, 2], label: 'gentle' };
  if (L <= 25) return { size: 6, k: 2, hours: [4, 5], rocks: [2, 3], label: 'medium' };
  if (L <= 30) return { size: 7, k: 2, hours: [4, 5], rocks: [2, 4], label: 'medium' };
  if (L <= 35) return { size: 7, k: 3, hours: [3, 4], rocks: [2, 4], label: 'hard' };
  if (L <= 40) return { size: 7, k: 3, hours: [4, 5], rocks: [3, 4], label: 'hard' };
  if (L <= 45) return { size: 7, k: 3, hours: [5, 6], rocks: [3, 5], label: 'hardest' };
  return { size: 7, k: 3, hours: [5, 6], rocks: [4, 5], label: 'hardest' };
}

/** Endless ramps quickly through the campaign curve and then stays at the top. */
export function endlessProfile(index: number): Profile {
  return levelProfile(Math.min(50, 4 + index * 4));
}
