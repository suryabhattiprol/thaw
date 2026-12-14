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

/** Campaign ramp across 200 levels: each town has an early and a late profile. */
const TOWN_RAMP: [Profile, Profile][] = [
  [
    { size: 5, k: 1, hours: [2, 3], rocks: [0, 1], label: 'easy' },
    { size: 5, k: 1, hours: [3, 3], rocks: [0, 2], label: 'easy' },
  ],
  [
    { size: 5, k: 1, hours: [3, 3], rocks: [1, 2], label: 'easy' },
    { size: 5, k: 1, hours: [3, 4], rocks: [2, 3], label: 'easy' },
  ],
  [
    { size: 6, k: 2, hours: [2, 2], rocks: [0, 2], label: 'gentle' },
    { size: 6, k: 2, hours: [2, 3], rocks: [1, 2], label: 'gentle' },
  ],
  [
    { size: 6, k: 2, hours: [3, 3], rocks: [1, 2], label: 'gentle' },
    { size: 6, k: 2, hours: [3, 4], rocks: [2, 3], label: 'gentle' },
  ],
  [
    { size: 6, k: 2, hours: [4, 4], rocks: [2, 3], label: 'medium' },
    { size: 6, k: 2, hours: [4, 5], rocks: [2, 4], label: 'medium' },
  ],
  [
    { size: 7, k: 2, hours: [4, 4], rocks: [2, 4], label: 'medium' },
    { size: 7, k: 2, hours: [4, 6], rocks: [3, 4], label: 'medium' },
  ],
  [
    { size: 7, k: 3, hours: [3, 3], rocks: [2, 3], label: 'hard' },
    { size: 7, k: 3, hours: [3, 4], rocks: [2, 4], label: 'hard' },
  ],
  [
    { size: 7, k: 3, hours: [4, 4], rocks: [3, 4], label: 'hard' },
    { size: 7, k: 3, hours: [4, 5], rocks: [3, 5], label: 'hard' },
  ],
  [
    { size: 7, k: 3, hours: [5, 5], rocks: [3, 5], label: 'hardest' },
    { size: 7, k: 3, hours: [5, 6], rocks: [3, 5], label: 'hardest' },
  ],
  [
    { size: 7, k: 3, hours: [5, 6], rocks: [4, 5], label: 'hardest' },
    { size: 7, k: 3, hours: [6, 6], rocks: [4, 5], label: 'hardest' },
  ],
];

export function levelProfile(level: number): Profile {
  const L = Math.max(1, Math.min(200, Math.round(level)));
  const town = Math.floor((L - 1) / 20);
  const step = (L - 1) % 20;
  return TOWN_RAMP[town]![step < 10 ? 0 : 1]!;
}

/** Endless ramps quickly up the campaign curve and then stays at the top. */
export function endlessProfile(index: number): Profile {
  return levelProfile(Math.min(200, 8 + index * 16));
}
