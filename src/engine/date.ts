const DAY = 86_400_000;
export const LAUNCH = { y: 2026, m: 11, d: 1 }; // Dec 1, 2026 is puzzle #1
const LAUNCH_UTC = Date.UTC(LAUNCH.y, LAUNCH.m, LAUNCH.d);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Puzzle number for the local calendar date of `now`. DST-safe: uses date components only. */
export function puzzleNumberFor(now: Date): number {
  const utc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return 1 + Math.round((utc - LAUNCH_UTC) / DAY);
}

export interface DayInfo {
  y: number;
  m: number;
  d: number;
  weekday: number;
}

export function dayForNumber(n: number): DayInfo {
  const dt = new Date(LAUNCH_UTC + (n - 1) * DAY);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate(), weekday: dt.getUTCDay() };
}

export function formatDay(n: number): string {
  const { m, d } = dayForNumber(n);
  return `${MONTHS[m]} ${d}`;
}

export function msUntilLocalMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}
