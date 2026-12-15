/**
 * Weekly themes and the daily twist. From TWIST_START on, every daily puzzle has one twist:
 * a rule change that the generator, solver and melt replay all obey, so each board stays
 * uniquely solvable under its own rule. Earlier dailies keep the classic rules.
 */
import type { Rules } from './grid';

export const TWIST_START = 14; // Mon Dec 14, 2026

export type TwistId = 'diagonal' | 'windE' | 'windW' | 'windN' | 'windS' | 'cracked' | 'freeze' | 'twoTests' | 'noClues';

export interface Twist {
  id: TwistId;
  name: string;
  icon: string;
  /** one short sentence: what is different today */
  rule: string;
  /** a second sentence: what it means for your thinking */
  tip: string;
  rules?: Rules;
  /** tests allowed today (normal is 4) */
  tests?: number;
  /** clues disabled today */
  noClues?: boolean;
}

export const TWISTS: Record<TwistId, Twist> = {
  diagonal: {
    id: 'diagonal',
    name: 'Diagonal Heat',
    icon: '✳️',
    rule: 'Heat also spreads diagonally, to all 8 blocks around it.',
    tip: 'Corners are no longer safe: a fire reaches diagonal blocks as fast as side blocks.',
    rules: { diagonal: true },
  },
  windE: {
    id: 'windE',
    name: 'East Wind',
    icon: '➡️',
    rule: 'Wind blows east →. Heat moving east is 1 hour faster, heat moving west is 1 hour slower.',
    tip: 'Melt stretches to the right of each fire, so look for fires left of the melted area.',
    rules: { wind: 'E' },
  },
  windW: {
    id: 'windW',
    name: 'West Wind',
    icon: '⬅️',
    rule: 'Wind blows west ←. Heat moving west is 1 hour faster, heat moving east is 1 hour slower.',
    tip: 'Melt stretches to the left of each fire, so look for fires right of the melted area.',
    rules: { wind: 'W' },
  },
  windN: {
    id: 'windN',
    name: 'North Wind',
    icon: '⬆️',
    rule: 'Wind blows north ↑. Heat moving up is 1 hour faster, heat moving down is 1 hour slower.',
    tip: 'Melt stretches upward, so look for fires near the bottom of each melted area.',
    rules: { wind: 'N' },
  },
  windS: {
    id: 'windS',
    name: 'South Wind',
    icon: '⬇️',
    rule: 'Wind blows south ↓. Heat moving down is 1 hour faster, heat moving up is 1 hour slower.',
    tip: 'Melt stretches downward, so look for fires near the top of each melted area.',
    rules: { wind: 'S' },
  },
  cracked: {
    id: 'cracked',
    name: 'Cracked Rocks',
    icon: '🪨',
    rule: 'Rocks are cracked today: heat can pass through a rock, but it takes 4 hours.',
    tip: 'Rocks still never melt themselves, but water can appear on their far side.',
    rules: { rockCost: 4 },
  },
  freeze: {
    id: 'freeze',
    name: 'Flash Freeze',
    icon: '🧊',
    rule: 'Thick ice (3 dots) is frozen solid today: it blocks heat like a rock.',
    tip: 'Fires cannot start on thick ice, and heat has to go around it.',
    rules: { thickBlocks: true },
  },
  twoTests: {
    id: 'twoTests',
    name: 'Two Tests',
    icon: '✌️',
    rule: 'Only 2 tests today instead of 4.',
    tip: 'Use clues first and test only when you are sure.',
    tests: 2,
  },
  noClues: {
    id: 'noClues',
    name: 'No Clues',
    icon: '🙈',
    rule: 'Clues are switched off today. Pure deduction.',
    tip: 'Read the shape of the melt and the ice hardness to work backwards.',
    noClues: true,
  },
};

export interface Theme {
  name: string;
  icon: string;
  color: string;
  blurb: string;
  /** twist for each day of the week, Monday first */
  week: TwistId[];
}

export const THEMES: readonly Theme[] = [
  { name: 'Gale Week', icon: '💨', color: '#5fe0cf', blurb: 'Winds push the heat around all week.', week: ['windE', 'diagonal', 'windN', 'noClues', 'windW', 'cracked', 'windS'] },
  { name: 'Deep Freeze Week', icon: '🧊', color: '#7fd3ff', blurb: 'The cold fights back.', week: ['freeze', 'twoTests', 'diagonal', 'freeze', 'noClues', 'windE', 'cracked'] },
  { name: 'Wildfire Week', icon: '🔥', color: '#ff8a5c', blurb: 'Heat finds every gap.', week: ['diagonal', 'cracked', 'windS', 'diagonal', 'twoTests', 'windW', 'noClues'] },
  { name: 'Aurora Week', icon: '🌌', color: '#b48cff', blurb: 'Strange lights, strange rules.', week: ['cracked', 'windN', 'freeze', 'windE', 'diagonal', 'noClues', 'twoTests'] },
];

/** The weekly theme for a daily puzzle number, or null before twists began. */
export function themeFor(number: number): Theme | null {
  if (number < TWIST_START) return null;
  return THEMES[Math.floor((number - TWIST_START) / 7) % THEMES.length]!;
}

/** Today's twist for a daily puzzle number, or null before twists began. */
export function twistFor(number: number): Twist | null {
  const th = themeFor(number);
  if (!th) return null;
  return TWISTS[th.week[(number - TWIST_START) % 7]!];
}
