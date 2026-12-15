import { WEEKDAYS } from '../engine/difficulty';
import { dayForNumber, formatDay } from '../engine/date';
import { generateEndless, getLevel, getPuzzle, LEVEL_COUNT } from '../engine/generate';
import { submit } from '../game/account';
import { type GameState, score } from '../game/game';
import { type EndlessRun, clearedCount, finishRun, loadBest, loadLevels, recordLevel, saveRun, totalStars } from '../game/progress';
import { recordDaily } from '../game/stats';
import type { Reward } from '../game/rewards';
import { LEVELS_PER_TOWN, TOWNS, stepInTown, townIndex } from '../engine/towns';
import { burst, confetti } from '../fx/celebrate';
import { sfx } from '../fx/sound';
import { loadGame, loadGameKey, loadStats, saveGame, saveGameKey, saveStats } from '../game/storage';
import type { ModeAdapter } from './game-screen';
import { chipButton, nav, today } from './nav';
import { journeyFocus } from './journey/journey';
import { openArchive, openEndlessResult, openLevelResult, openResult } from './sheets';

const homeChip = () => chipButton('‹ Home', nav.home);

export function dailyMode(n: number): ModeAdapter {
  const t = today();
  const isToday = n === t;
  const p = getPuzzle(n);
  const { weekday } = dayForNumber(n);
  const results = (s: GameState, reward: Reward | null = null) =>
    openResult(s, p.label, loadStats(), t, {
      onArchive: () => openArchive(t, n, (x) => nav.daily(x)),
      onLeaderboard: () => nav.leaderboard('daily'),
      reward,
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
    onFinish(s, reward) {
      if (isToday) {
        saveStats(recordDaily(loadStats(), n, s.status === 'won', score(s)));
        if (s.status === 'won') void submit('daily', String(n), score(s));
      }
      results(s, reward);
    },
    onResults: (s) => results(s),
  };
}

export function levelMode(level: number): ModeAdapter {
  const p = getLevel(level);
  const key = `L2-${level}`;
  let last: { stars: number; improved: boolean } | null = null;
  /** true once this play cleared the level for the first time and so opened the next one */
  let unlockedNext = false;
  const toMap = (L: number, unlocked = false) => {
    journeyFocus(L, unlocked);
    nav.levels();
  };
  const ti = townIndex(level);
  const town = TOWNS[ti]!;
  const nextTown = stepInTown(level) === LEVELS_PER_TOWN ? TOWNS[ti + 1] : undefined;
  const results = (s: GameState, reward: Reward | null = null) =>
    openLevelResult(s, level, last?.stars ?? loadLevels().stars[String(level)] ?? 0, reward, {
      next: level < LEVEL_COUNT ? () => toMap(level + 1, unlockedNext) : null,
      nextLabel: nextTown ? `Travel to ${nextTown.name}` : unlockedNext ? `Unlock level ${level + 1}` : `Next: level ${level + 1}`,
      town: `${town.emoji} ${town.name} · level ${stepInTown(level)} of ${LEVELS_PER_TOWN}`,
      retry: () => {
        saveGameKey(key, null);
        nav.level(level);
      },
      map: () => toMap(s.status === 'won' && level < LEVEL_COUNT ? level + 1 : level, s.status === 'won' && unlockedNext),
    });
  return {
    puzzle: p,
    load: () => loadGameKey(key),
    save: (s) => saveGameKey(key, s),
    title: `Level ${level}`,
    subtitle: `${town.emoji} ${town.name} · ${stepInTown(level)}/${LEVELS_PER_TOWN}`,
    leadChips: () => [chipButton('‹ Map', () => toMap(level))],
    onFinish(s, reward) {
      if (s.status === 'won') {
        const firstClear = !(loadLevels().stars[String(level)] ?? 0);
        unlockedNext = firstClear && level < LEVEL_COUNT;
        last = recordLevel(level, score(s));
        const lv = loadLevels();
        void submit('levels', 'best', totalStars(lv), { cleared: clearedCount(lv) });
        const first = ti * LEVELS_PER_TOWN + 1;
        let townDone = true;
        for (let L = first; L < first + LEVELS_PER_TOWN; L++) if (!lv.stars[String(L)]) townDone = false;
        if (firstClear && townDone) {
          // the whole town just got cleared: celebrate before the results
          sfx.levelUp();
          confetti(180);
          void burst('TOWN COMPLETE!', 'gold', { sub: nextTown ? `${town.name} thawed · ${nextTown.name} unlocked` : `${town.name} thawed · journey complete`, hold: 1400 }).then(() =>
            results(s, reward),
          );
          return;
        }
      }
      results(s, reward);
    },
    onResults: (s) => results(s),
    doneLabel: (s) => (s.status === 'won' ? (level < LEVEL_COUNT ? (nextTown ? `Travel to ${nextTown.name}` : 'Next level') : 'Journey complete') : 'Try again'),
  };
}

export function endlessMode(run: EndlessRun): ModeAdapter {
  const p = generateEndless(run.seed, run.index);
  const key = `E:${run.seed}:${run.index}`;
  const best = loadBest();
  let finished: { run: EndlessRun; better: boolean } | null = null;
  const results = (s: GameState, reward: Reward | null = null) => {
    if (s.status === 'won') openEndlessResult(s, { ...run }, null, reward, { next: nav.endless, home: nav.home });
    else if (finished) openEndlessResult(s, finished.run, finished.better, null, { next: nav.endless, home: nav.home, board: () => nav.leaderboard('endless') });
  };
  return {
    puzzle: p,
    load: () => loadGameKey(key),
    save: (s) => saveGameKey(key, s),
    title: 'Endless',
    subtitle: `Sculpture ${run.index + 1} · ${run.solved} thawed`,
    leadChips: () => [homeChip(), chipButton(`Best ${best.solved}`, () => nav.leaderboard('endless'), 'chip')],
    onFinish(s, reward) {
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
      results(s, reward);
    },
    onResults: (s) => results(s),
    doneLabel: (s) => (s.status === 'won' ? 'Next sculpture' : 'Run over'),
  };
}
