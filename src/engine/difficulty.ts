export interface Profile {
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
