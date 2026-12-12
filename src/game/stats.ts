export interface Stats {
  played: number;
  wins: number;
  streak: number;
  maxStreak: number;
  lastWon: number;
  lastPlayed: number;
  /** score -> count of wins */
  hist: Record<string, number>;
}

export const emptyStats = (): Stats => ({ played: 0, wins: 0, streak: 0, maxStreak: 0, lastWon: 0, lastPlayed: 0, hist: {} });

/** Record a finished daily. Archive games must not call this. Idempotent per puzzle number. */
export function recordDaily(st: Stats, number: number, won: boolean, score: number): Stats {
  if (st.lastPlayed >= number) return st;
  const next: Stats = { ...st, hist: { ...st.hist }, played: st.played + 1, lastPlayed: number };
  if (won) {
    next.wins += 1;
    next.streak = st.lastWon === number - 1 ? st.streak + 1 : 1;
    next.maxStreak = Math.max(next.maxStreak, next.streak);
    next.lastWon = number;
    const key = String(Math.min(score, 10));
    next.hist[key] = (next.hist[key] ?? 0) + 1;
  } else {
    next.streak = 0;
  }
  return next;
}

/** The streak shown today: broken if the last win is older than yesterday. */
export function liveStreak(st: Stats, today: number): number {
  return st.lastWon >= today - 1 ? st.streak : 0;
}
