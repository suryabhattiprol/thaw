/** The level journey: 10 towns of 20 levels each, from a quiet village to the frozen summit. */
export interface Town {
  name: string;
  emoji: string;
  tagline: string;
  color: string;
}

export const LEVELS_PER_TOWN = 20;

export const TOWNS: readonly Town[] = [
  { name: 'Frostford', emoji: '🏘️', tagline: 'A quiet village where every thaw begins.', color: '#7fd3ff' },
  { name: 'Snowmere', emoji: '🛶', tagline: 'Lake town. Rocks start blocking the heat.', color: '#9db4ff' },
  { name: 'Icicle Bay', emoji: '⚓', tagline: 'Two hidden fires on every board.', color: '#5fe0cf' },
  { name: 'Pinecrest', emoji: '🌲', tagline: 'Longer burns through the forest ice.', color: '#7ee0a0' },
  { name: 'Glacier Point', emoji: '🏔️', tagline: 'Thick ice and wide sculptures.', color: '#c3e6ff' },
  { name: 'Northwind', emoji: '🌬️', tagline: 'Big 7×7 fields and scattered rock.', color: '#b48cff' },
  { name: 'Aurora Hollow', emoji: '🌌', tagline: 'Three fires burn under the lights.', color: '#ff8adf' },
  { name: 'Polaris', emoji: '🧭', tagline: 'Three fires, longer nights.', color: '#ffc857' },
  { name: 'Permafrost Keep', emoji: '🏰', tagline: 'Six-hour burns behind stone walls.', color: '#ff9a5c' },
  { name: 'The Frozen Crown', emoji: '👑', tagline: 'The summit. Only the sharpest thaw it.', color: '#ff5e7a' },
];

export const townIndex = (level: number) => Math.min(TOWNS.length - 1, Math.floor((Math.max(1, level) - 1) / LEVELS_PER_TOWN));
export const townOf = (level: number) => TOWNS[townIndex(level)]!;
/** 1-based position of a level inside its town */
export const stepInTown = (level: number) => ((Math.max(1, level) - 1) % LEVELS_PER_TOWN) + 1;
export const firstLevelOf = (town: number) => town * LEVELS_PER_TOWN + 1;
