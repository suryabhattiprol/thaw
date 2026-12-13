import { WEEKDAYS } from '../engine/difficulty';
import { dayForNumber, formatDay } from '../engine/date';
import { generateEndless, getLevel, getPuzzle, LEVEL_COUNT } from '../engine/generate';
import { submit } from '../game/account';
import { type GameState, score } from '../game/game';
import { type EndlessRun, clearedCount, finishRun, loadBest, loadLevels, recordLevel, saveRun, totalStars } from '../game/progress';
import { recordDaily } from '../game/stats';
import { loadGame, loadGameKey, loadStats, saveGame, saveGameKey, saveStats } from '../game/storage';
import type { ModeAdapter } from './game-screen';
import { chipButton, nav, today } from './nav';
import { openArchive, openEndlessResult, openLevelResult, openResult } from './sheets';

const homeChip = () => chipButton('‹ Home', nav.home);

export function dailyMode(n: number): ModeAdapter {
  const t = today();
  const isToday = n === t;
  const p = getPuzzle(n);
  const { weekday } = dayForNumber(n);
  const results = (s: GameState) =>
    openResult(s, p.label, loadStats(), t, {
      onArchive: () => openArchive(t, n, (x) => nav.daily(x)),
      onLeaderboard: () => nav.leaderboard('daily'),
    });
  return {
    puzzle: p,
    load: () => loadGame(n),
    save: saveGame,
    title: isToday ? `Daily #${n}` : `Archive #${n}`,
    subtitle: `${WEEKDAYS[weekday]!.slice(0, 3)}, ${formatDay(n)}`,
    leadChips: () => [homeChip()],
    countdown: isToday,
    resultsOnRestore: isToday,
    onFinish(s) {
      if (isToday) {
        saveStats(recordDaily(loadStats(), n, s.status === 'won', score(s)));
        if (s.status === 'won') void submit('daily', String(n), score(s));
      }
      results(s);
    },
    onResults: results,
  };
}

export function levelMode(level: number): ModeAdapter {
  const p = getLevel(level);
  const key = `L${level}`;
  let last: { stars: number; improved: boolean } | null = null;
  const results = (s: GameState) =>
    openLevelResult(s, level, last?.stars ?? loadLevels().stars[String(level)] ?? 0, {
      next: level < LEVEL_COUNT ? () => nav.level(level + 1) : null,
      retry: () => {
        saveGameKey(key, null);
        nav.level(level);
      },
      map: nav.levels,
    });
  return {
    puzzle: p,
    load: () => loadGameKey(key),
    save: (s) => saveGameKey(key, s),
    title: `Level ${level}`,
    subtitle: `${p.board.size}×${p.board.size} · ${p.k} ember${p.k === 1 ? '' : 's'}`,
    leadChips: () => [chipButton('‹ Levels', nav.levels)],
    onFinish(s) {
      if (s.status === 'won') {
        last = recordLevel(level, score(s));
        const lv = loadLevels();
        void submit('levels', 'best', totalStars(lv), { cleared: clearedCount(lv) });
      }
      results(s);
    },
    onResults: results,
    doneLabel: (s) => (s.status === 'won' ? (level < LEVEL_COUNT ? 'Next level' : 'All levels done') : 'Try again'),
  };
}

export function endlessMode(run: EndlessRun): ModeAdapter {
  const p = generateEndless(run.seed, run.index);
  const key = `E:${run.seed}:${run.index}`;
  const best = loadBest();
  let finished: { run: EndlessRun; better: boolean } | null = null;
  const results = (s: GameState) => {
    if (s.status === 'won') openEndlessResult(s, { ...run }, null, { next: nav.endless, home: nav.home });
    else if (finished) openEndlessResult(s, finished.run, finished.better, { next: nav.endless, home: nav.home, board: () => nav.leaderboard('endless') });
  };
  return {
    puzzle: p,
    load: () => loadGameKey(key),
    save: (s) => saveGameKey(key, s),
    title: 'Endless',
    subtitle: `Sculpture ${run.index + 1} · ${run.solved} thawed`,
    leadChips: () => [homeChip(), chipButton(`Best ${best.solved}`, () => nav.leaderboard('endless'), 'chip')],
    onFinish(s) {
      saveGameKey(key, null);
      if (s.status === 'won') {
        run.solved += 1;
        run.score += score(s);
        run.index += 1;
        saveRun(run);
      } else {
        const ended = { ...run };
        const better = finishRun(run);
        if (better) void submit('endless', 'best', ended.solved, { score: ended.score });
        finished = { run: ended, better };
      }
      results(s);
    },
    onResults: results,
    doneLabel: (s) => (s.status === 'won' ? 'Next sculpture' : 'Run over'),
  };
}
