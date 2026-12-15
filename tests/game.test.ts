import { describe, expect, it } from 'vitest';
import { generatePuzzle } from '../src/engine/generate';
import { maskHas } from '../src/engine/grid';
import { type GameState, isRejection, melt, newGame, probe, score, toggleEmber } from '../src/game/game';
import { shareText } from '../src/game/share';
import { emptyStats, liveStreak, recordDaily } from '../src/game/stats';

const p = generatePuzzle(16);
const rock = p.board.hardness.findIndex((h) => h === 0);
const ice = p.board.hardness.findIndex((h, i) => h !== 0 && !maskHas(p.target, i));
const wrong = p.board.hardness.map((_h, i) => i).filter((i) => p.board.hardness[i] !== 0 && !p.embers.includes(i));

function place(s: GameState, cells: number[]): GameState {
  for (const c of cells) {
    const r = toggleEmber(s, p, c);
    if (isRejection(r)) throw new Error(r);
    s = r;
  }
  return s;
}

describe('game rules', () => {
  it('rejects embers on rock and beyond k', () => {
    const s = newGame(16, 0);
    expect(toggleEmber(s, p, rock)).toBe('rock');
    const full = place(s, wrong.slice(0, p.k));
    expect(toggleEmber(full, p, wrong[p.k]!)).toBe('full');
  });
  it('cannot melt with fewer than k embers', () => {
    expect(melt(place(newGame(16, 0), wrong.slice(0, p.k - 1)), p)).toBe('needEmbers');
  });
  it('rejects probes on ice and records probes on water once', () => {
    const s = newGame(16, 0);
    expect(probe(s, p, ice)).toBe('ice');
    const s1 = probe(s, p, p.embers[0]!) as GameState;
    const s2 = probe(s1, p, p.embers[0]!) as GameState;
    expect(s2.probes).toEqual([p.embers[0]]);
  });
  it('wins when the placement matches and scores probes plus melts', () => {
    let s = probe(newGame(16, 0), p, p.embers[0]!) as GameState;
    s = place(s, p.embers);
    const r = melt(s, p, 5);
    if (isRejection(r)) throw new Error(r);
    expect(r.won).toBe(true);
    expect(r.marks.size).toBe(0);
    expect(r.state.status).toBe('won');
    expect(score(r.state)).toBe(2);
  });
  it('loses after four wrong melts', () => {
    let s = place(newGame(16, 0), wrong.slice(0, p.k));
    for (let i = 0; i < 4; i++) {
      const r = melt(s, p);
      if (isRejection(r)) throw new Error(r);
      expect(r.won).toBe(false);
      s = r.state;
    }
    expect(s.status).toBe('lost');
    expect(melt(s, p)).toBe('over');
  });
});

describe('share text', () => {
  it('formats a win without spoilers', () => {
    const s: GameState = { number: 16, placed: [3, 40], probes: [12, 33], attempts: [{ embers: [1, 2], off: 4 }, { embers: [3, 40], off: 0 }], status: 'won', startedAt: 0 };
    const t = shareText(s);
    expect(t).toBe('THAW #16 🔥\nTwist: ⬆️ North Wind\n🧊💧  2 tests  🌡️ 2 clues\nScore 4\nsuryabhattiprol.github.io/thaw');
    expect(t).not.toMatch(/40|33|12/);
  });
  it('formats a loss', () => {
    const s: GameState = { number: 9, placed: [], probes: [], attempts: Array.from({ length: 4 }, () => ({ embers: [1, 2], off: 3 })), status: 'lost', startedAt: 0 };
    expect(shareText(s)).toBe('THAW #9 🧊\n🧊🧊🧊🧊  4 tests  🌡️ 0 clues\nScore 4 (frozen after 4)\nsuryabhattiprol.github.io/thaw');
  });
});

describe('stats', () => {
  it('extends streaks on consecutive days and breaks on gaps', () => {
    let st = recordDaily(emptyStats(), 10, true, 3);
    st = recordDaily(st, 11, true, 2);
    expect(st.streak).toBe(2);
    st = recordDaily(st, 13, true, 4);
    expect(st.streak).toBe(1);
    expect(st.maxStreak).toBe(2);
    st = recordDaily(st, 14, false, 4);
    expect(st.streak).toBe(0);
    expect(st.played).toBe(4);
    expect(st.wins).toBe(3);
  });
  it('is idempotent per puzzle and shows a broken streak as 0', () => {
    const st = recordDaily(emptyStats(), 10, true, 3);
    expect(recordDaily(st, 10, true, 3)).toBe(st);
    expect(liveStreak(st, 11)).toBe(1);
    expect(liveStreak(st, 12)).toBe(0);
  });
});
