import { WEEKDAYS } from '../engine/difficulty';
import { dayForNumber, msUntilLocalMidnight } from '../engine/date';
import { type Puzzle, getPuzzle, LEVEL_COUNT } from '../engine/generate';
import { maskHas } from '../engine/grid';
import { getMe, onMe } from '../game/account';
import { score } from '../game/game';
import { clearedCount, loadBest, loadLevels, loadRun, totalStars, unlockedUpTo } from '../game/progress';
import { liveStreak } from '../game/stats';
import { LEVELS_PER_TOWN, TOWNS, stepInTown, townIndex } from '../engine/towns';
import { getProgress, xpForLevel } from '../game/rewards';
import { loadGame, loadStats } from '../game/storage';
import { EASE_OUT, anim } from '../fx/motion';
import { api } from '../net/api';
import { openAccount } from './account-sheets';
import { ICON } from './icons';
import { SAMPLE_FILL_UNTIL, sampleRows } from '../net/sample';
import { themeFor, twistFor } from '../engine/twists';
import { DAILY_BOOST } from '../game/rewards';
import { nav, today } from './nav';
import { fmtCountdown, openArchive, openStats } from './sheets';

const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

/** A tiny static 3D-ish rendering of a puzzle's sculpture for card art. */
export function miniBoard(p: Puzzle, cls = 'mini-board'): HTMLElement {
  const n = p.board.size;
  const wrap = el(`<div class="${cls}" style="--n:${n}" aria-hidden="true"></div>`);
  for (let i = 0; i < n * n; i++) {
    const h = p.board.hardness[i]!;
    const t = document.createElement('i');
    t.className = h === 0 ? 'mb mb--rock' : maskHas(p.target, i) ? 'mb mb--water' : `mb mb--ice mb--h${h}`;
    wrap.appendChild(t);
  }
  return wrap;
}

export class HomeScreen {
  readonly root: HTMLElement;
  private timers: number[] = [];
  private offMe: () => void;

  constructor() {
    this.root = el(`<main class="home"></main>`);
    this.render();
    this.offMe = onMe(() => this.render());
  }

  destroy(): void {
    this.timers.forEach((t) => clearInterval(t));
    this.offMe();
  }

  private render(): void {
    this.timers.forEach((t) => clearInterval(t));
    this.timers = [];
    const t = today();
    const me = getMe();
    const p = getPuzzle(t);
    const g = loadGame(t);
    const st = loadStats();
    const streak = liveStreak(st, t);
    const lv = loadLevels();
    const best = loadBest();
    const run = loadRun();
    const nextLevel = Math.min(LEVEL_COUNT, unlockedUpTo(lv));
    const allClear = clearedCount(lv) >= LEVEL_COUNT;
    const { weekday } = dayForNumber(t);

    const hero = el(`<section class="hero">
      <h2 class="hero__title">A daily meltdown, <span>played in reverse.</span></h2>
      <div class="hero__xp"></div>
      <div class="hero__cta"></div>
    </section>`);
    const prog = getProgress();
    const lo = xpForLevel(prog.level);
    const pct = (prog.xp - lo) / (xpForLevel(prog.level + 1) - lo);
    const xp = hero.querySelector('.hero__xp')!;
    xp.innerHTML = `<span class="xp__badge">Lv ${prog.level}</span><div class="xp__bar"><i style="--p:${pct.toFixed(3)}"></i></div><span class="mono xp__amt">${prog.xp.toLocaleString()} XP</span>`;
    if (prog.combo >= 2) xp.insertAdjacentHTML('beforeend', `<span class="chip chip--combo">${ICON.flame}<b>${prog.combo}</b><span>x${prog.multiplier}</span></span>`);
    const cta = hero.querySelector('.hero__cta')!;
    if (!me) {
      const b = el(`<button class="pill pill--warm">${ICON.user}<span>Sign up to save your scores</span></button>`);
      b.addEventListener('click', openAccount);
      cta.appendChild(b);
    } else if (streak > 0) {
      cta.appendChild(el(`<span class="pill">${ICON.flame}<span><b>${streak}</b> day streak</span></span>`));
    }
    const intro = el(`<button class="pill pill--intro" aria-label="Play the intro again">${ICON.play}<span>Play intro</span></button>`);
    intro.addEventListener('click', nav.intro);
    cta.appendChild(intro);

    // daily
    const status = !g || (g.status === 'playing' && !g.attempts.length && !g.probes.length) ? 'new' : g.status;
    const daily = el(`<article class="card card--daily">
      <div class="card__art"></div>
      <div class="card__body">
        <div class="card__kicker">${ICON.flame}<span>Today's daily · #${t}</span><em class="boost">x${DAILY_BOOST} points</em></div>
        <h3>${WEEKDAYS[weekday]}, ${p.label}</h3>
        <div class="daily-theme"></div>
        <p class="card__text"></p>
        <div class="card__actions">
          <button class="btn btn-primary" data-act="play"></button>
          <div class="card__links"><button class="linkbtn" data-act="past">Past dailies</button><button class="linkbtn" data-act="stats">Stats</button></div>
        </div>
      </div>
    </article>`);
    daily.querySelector('.card__art')!.appendChild(miniBoard(p));
    const th = themeFor(t);
    const tw = twistFor(t);
    if (th && tw) {
      const box = daily.querySelector<HTMLElement>('.daily-theme')!;
      box.style.setProperty('--tw', th.color);
      const dayOfWeek = (t - 14) % 7;
      box.innerHTML = `<div class="daily-theme__week"><span>${th.icon}</span><b></b><span class="daily-theme__dots">${Array.from({ length: 7 }, (_, i) => `<i class="${i < dayOfWeek ? 'is-past' : i === dayOfWeek ? 'is-today' : ''}"></i>`).join('')}</span></div>
        <div class="daily-theme__twist"><span class="daily-theme__icon">${tw.icon}</span><div><small>Today's twist</small><b></b><p></p></div></div>`;
      box.querySelector('.daily-theme__week b')!.textContent = th.name;
      box.querySelector('.daily-theme__twist b')!.textContent = tw.name;
      box.querySelector('.daily-theme__twist p')!.textContent = tw.rule;
    }
    const txt = daily.querySelector<HTMLElement>('.card__text')!;
    const play = daily.querySelector<HTMLButtonElement>('[data-act="play"]')!;
    if (status === 'won' || status === 'lost') {
      txt.innerHTML = `${status === 'won' ? `Solved with score <b>${score(g!)}</b>.` : 'Frozen today.'} Next sculpture in <b class="mono" data-cd></b>`;
      play.innerHTML = `${ICON.trophy}<span>View result</span>`;
      const cd = txt.querySelector<HTMLElement>('[data-cd]')!;
      const tick = () => (cd.textContent = fmtCountdown(msUntilLocalMidnight(new Date())));
      tick();
      this.timers.push(window.setInterval(tick, 1000));
    } else {
      txt.textContent = `Find the ${p.k} hidden fires that burned for ${p.hours} hours. Same puzzle for everyone today.`;
      play.innerHTML = `${ICON.play}<span>${status === 'playing' ? 'Continue' : 'Play today'}</span>`;
    }
    play.addEventListener('click', () => nav.daily());
    daily.querySelector('[data-act="past"]')!.addEventListener('click', () => openArchive(t, t, (n) => nav.daily(n)));
    daily.querySelector('[data-act="stats"]')!.addEventListener('click', () => openStats(loadStats(), t));

    // levels: the town journey
    const stars = totalStars(lv);
    const ti = townIndex(nextLevel);
    const town = TOWNS[ti]!;
    const step = stepInTown(nextLevel);
    const levels = el(`<article class="card card--levels">
      <div class="card__kicker">${ICON.grid}<span>Journey · town ${ti + 1} of ${TOWNS.length}</span></div>
      <h3 class="card__town"><span class="card__town-emoji">${town.emoji}</span><span class="card__town-name"></span></h3>
      <div class="meter" role="img" aria-label="${step - 1} of ${LEVELS_PER_TOWN} levels in this town"><i style="--p:${((step - 1) / LEVELS_PER_TOWN).toFixed(3)}"></i></div>
      <p class="card__text">Level ${step} of ${LEVELS_PER_TOWN} here · ${clearedCount(lv)} of ${LEVEL_COUNT} overall · <span class="star is-on">${ICON.star}</span> ${stars}</p>
      <div class="card__actions"><button class="btn btn-primary btn-map" data-act="map">${ICON.map}<span>Open journey map</span></button><small class="card__next">${allClear ? 'Every town thawed. Replay any level from the map.' : `Next up: level ${nextLevel}`}</small></div>
    </article>`);
    levels.style.setProperty('--tc', town.color);
    levels.querySelector('.card__town-name')!.textContent = town.name;
    levels.querySelector('[data-act="map"]')!.addEventListener('click', nav.levels);
    levels.querySelector('h3')!.addEventListener('click', nav.levels);

    // endless
    const endless = el(`<article class="card card--endless">
      <div class="card__kicker">${ICON.infinity}<span>Endless</span></div>
      <h3>${best.solved} <small>best run</small></h3>
      <p class="card__text">Sculptures keep coming and keep getting harder. One frozen board ends the run.</p>
      <div class="card__actions"><button class="btn" data-act="go">${run ? `Resume · sculpture ${run.index + 1}` : 'Start a run'}</button></div>
    </article>`);
    endless.querySelector('[data-act="go"]')!.addEventListener('click', nav.endless);

    // leaderboard
    const board = el(`<article class="card card--board">
      <div class="card__kicker">${ICON.trophy}<span>Leaderboard · today</span></div>
      <ol class="podium"><li class="podium__empty">Loading...</li></ol>
      <div class="card__actions"><button class="btn" data-act="go">View leaderboard</button></div>
    </article>`);
    board.querySelector('[data-act="go"]')!.addEventListener('click', () => nav.leaderboard('daily'));
    const pod = board.querySelector('.podium')!;
    api
      .leaderboard('daily', String(t), 3)
      .then((rows) => {
        pod.replaceChildren();
        rows.forEach((r) => {
          const li = el(`<li><span class="medal medal--${Number(r.rank) || 0}">${Number(r.rank) || 0}</span><span class="podium__name"></span><b class="mono">${Number(r.score) || 0}</b></li>`);
          li.querySelector('.podium__name')!.textContent = r.username;
          if (me && r.username === me.username) li.classList.add('is-me');
          pod.appendChild(li);
        });
        if (rows.length < 3) {
          pod.appendChild(el(`<li class="podium__divider">Sample scores, not real players</li>`));
          sampleRows('daily', String(t), Math.min(3, SAMPLE_FILL_UNTIL) - rows.length).forEach((r) => {
            const li = el(`<li class="is-sample"><span class="medal">·</span><span class="podium__name"></span><b class="mono">${r.score}</b></li>`);
            li.querySelector('.podium__name')!.textContent = r.username;
            li.querySelector('.podium__name')!.append(el(`<em class="tag-sample">Sample</em>`));
            pod.appendChild(li);
          });
        }
      })
      .catch(() => pod.replaceChildren(el(`<li class="podium__empty">Leaderboard is offline right now.</li>`)));

    daily.classList.add('card--hero');
    const more = el(`<h3 class="cards__more">More ways to play</h3>`);
    const grid = el(`<section class="cards cards--more"></section>`);
    grid.append(levels, endless, board);
    const credits = el(`<footer class="home__credits">Made by Surya with AI assistance (Claude) · Font: Fredoka (SIL OFL) · <a href="https://github.com/suryabhattiprol/thaw#credits" target="_blank" rel="noopener">Credits and source</a></footer>`);
    this.root.replaceChildren(hero, daily, more, grid, credits);
    [hero, daily, levels, endless, board].forEach((c, i) =>
      anim(c, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], {
        duration: 460,
        delay: 40 + i * 60,
        easing: EASE_OUT,
        fill: 'backwards',
      }),
    );
  }
}
