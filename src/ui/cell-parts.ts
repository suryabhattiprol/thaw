/** Shared inner markup for ice floes, rocks and flames (board cells and the help minis). */
export const FLAME_HTML =
  '<div class="flame"><i class="flame__coal"></i><div class="flame__clip"><i class="flame__strip"></i><i class="flame__strip flame__strip--b"></i></div></div>';

export const iceInner = (h: number) => `<div class="ice__side"></div><div class="ice__face"><div class="cell__dots">${'<i></i>'.repeat(h)}</div></div>`;

export const ROCK_INNER = '<div class="rock__side"></div><div class="rock__face"></div>';
