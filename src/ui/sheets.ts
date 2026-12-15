import { PROFILES, WEEKDAYS } from '../engine/difficulty';
import { dayForNumber, formatDay, msUntilLocalMidnight } from '../engine/date';
import { anim, EASE_OUT, reducedMotion, setReducedOverride } from '../fx/motion';
import { type GameState, score } from '../game/game';
import { share, shareText } from '../game/share';
import { type Stats, liveStreak } from '../game/stats';
import { loadGame, loadSettings, saveSettings } from '../game/storage';
import { ICON } from './icons';
import { FLAME_HTML, ROCK_INNER, iceInner } from './cell-parts';
import { type Reward, levelFor, xpForLevel } from '../game/rewards';
import { burst, confetti } from '../fx/celebrate';
import { sfx } from '../fx/sound';
import { countUp, openSheet } from './sheet';
import { toast } from './toast';

export const DIFF_COLOR: Record<string, string> = {
  gentle: '#7cffb2',
  easy: '#b4f58c',
  medium: '#ffd36b',
  hard: '#ff9a3c',
  hardest: '#ff5f5f',
};

const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

export function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function statsRow(st: Stats, today: number): HTMLElement {
  const row = el(`<div class="stats-row">
    <div class="stat"><b data-k="played">0</b><span>Played</span></div>
    <div class="stat"><b data-k="win">0</b><span>Win %</span></div>
    <div class="stat"><b data-k="streak" class="flame">0</b><span>Streak</span></div>
    <div class="stat"><b data-k="best">0</b><span>Best</span></div>
  </div>`);
  const set = (k: string, v: number, suf = '') => countUp(row.querySelector<HTMLElement>(`[data-k="${k}"]`)!, v, 650, suf);
  requestAnimationFrame(() => {
    set('played', st.played);
    set('win', st.played ? Math.round((100 * st.wins) / st.played) : 0);
    set('streak', liveStreak(st, today));
    set('best', st.maxStreak);
  });
  return row;
}

export function openResult(
  s: GameState,
  label: string,
  st: Stats,
  today: number,
  opts: { onArchive: () => void; onLeaderboard: () => void; reward?: Reward | null },
): void {
  const won = s.status === 'won';
  const isDaily = s.number === today;
  const body = el(`<div class="result ${won ? 'is-won' : 'is-lost'}">
    <div class="result__badge">${won ? ICON.fire : ICON.close}</div>
    <h3>${won ? 'Thawed!' : 'Failed'}</h3>
    <p class="result__sub"></p>
    <div class="scorecard">
      <div class="scorecard__big">${score(s)}</div>
      <div class="scorecard__parts"><div><b>${s.probes.length}</b> clue${s.probes.length === 1 ? '' : 's'}</div><div><b>${s.attempts.length}</b> test${s.attempts.length === 1 ? '' : 's'}</div><div>lower is better</div></div>
    </div>
    <div class="sheet-actions">
      <button class="btn btn-primary" data-act="share">${ICON.share}<span>Share result</span></button>
      <div class="sheet-actions__row">
        <button class="btn" data-act="board">${ICON.trophy}<span>Leaderboard</span></button>
        <button class="btn" data-act="archive">${ICON.archive}<span>Past dailies</span></button>
      </div>
    </div>
    <div class="countdown">${isDaily ? 'Next THAW in' : 'Today\'s THAW is waiting'}<b class="mono"></b></div>
  </div>`);
  const { weekday } = dayForNumber(s.number);
  body.querySelector('.result__sub')!.textContent = won
    ? `Puzzle #${s.number} · ${WEEKDAYS[weekday]}, ${label}. You found every fire.`
    : `You ran out of tests on puzzle #${s.number}. The hidden fires are shown on the board.`;
  if (opts.reward) body.querySelector('.scorecard')!.after(rewardPanel(opts.reward));
  if (isDaily) body.insertBefore(statsRow(st, today), body.querySelector('.sheet-actions'));
  const cd = body.querySelector<HTMLElement>('.countdown b')!;
  const tick = () => (cd.textContent = isDaily ? fmtCountdown(msUntilLocalMidnight(new Date())) : '');
  tick();
  const timer = setInterval(tick, 1000);
  const sheet = openSheet('', body, { onClose: () => clearInterval(timer), label: won ? 'Puzzle solved' : 'Puzzle failed' });
  body.querySelector('[data-act="share"]')!.addEventListener('click', async () => {
    const r = await share(shareText(s));
    if (r === 'copied') toast('Copied to clipboard');
    else if (r === 'failed') toast('Could not copy. Try again.');
  });
  body.querySelector('[data-act="archive"]')!.addEventListener('click', async () => {
    await sheet.close();
    opts.onArchive();
  });
  body.querySelector('[data-act="board"]')!.addEventListener('click', async () => {
    await sheet.close();
    opts.onLeaderboard();
  });
  if (isDaily && won) addSignupNudge(body, sheet.close);
  if (!reducedMotion()) {
    anim(body.querySelector('.result__badge'), [{ transform: 'scale(.4) rotate(-20deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
      duration: 600,
      delay: 120,
      easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      fill: 'backwards',
    });
    anim(body.querySelector('h3'), [{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
      duration: 420,
      delay: 220,
      easing: EASE_OUT,
      fill: 'backwards',
    });
  }
}

export function openStats(st: Stats, today: number): void {
  const body = document.createElement('div');
  body.appendChild(statsRow(st, today));
  const max = Math.max(1, ...Object.values(st.hist));
  const hist = el(`<div><div class="hud__label" style="margin-bottom:8px">Winning scores</div><div class="hist"></div></div>`);
  const wrap = hist.querySelector('.hist')!;
  for (let k = 1; k <= 10; k++) {
    const v = st.hist[String(k)] ?? 0;
    const row = el(`<div class="hist__row"><span>${k === 10 ? '10+' : k}</span><div class="hist__bar">${v}</div></div>`);
    const bar = row.querySelector<HTMLElement>('.hist__bar')!;
    bar.style.width = `${Math.max(8, (100 * v) / max)}%`;
    if (v === max && v > 0) bar.classList.add('is-hi');
    anim(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 520, delay: 80 + k * 30, easing: EASE_OUT, fill: 'backwards' });
    wrap.appendChild(row);
  }
  body.appendChild(hist);
  if (!st.played) body.appendChild(el(`<p style="color:var(--text-muted);text-align:center;margin:14px 0 0">Finish today's puzzle to start your streak.</p>`));
  openSheet('Statistics', body);
}

export function openArchive(today: number, current: number, go: (n: number) => void): void {
  const grid = el(`<div class="archive"></div>`);
  for (let n = today; n >= 1; n--) {
    const g = loadGame(n);
    const { weekday } = dayForNumber(n);
    const label = PROFILES[weekday]!.label;
    const status = g?.status === 'won' ? `${score(g)}` : g?.status === 'lost' ? '✕' : g?.attempts.length || g?.probes.length ? '•' : '';
    const t = el(`<button class="atile"><i class="dot"></i><span class="status"></span><b>${n}</b><small>${formatDay(n)}</small></button>`);
    t.style.setProperty('--diff', DIFF_COLOR[label]!);
    t.querySelector('.status')!.textContent = status;
    t.setAttribute('aria-label', `Puzzle ${n}, ${formatDay(n)}, ${WEEKDAYS[weekday]} ${label}${g?.status === 'won' ? `, solved with score ${score(g)}` : g?.status === 'lost' ? ', frozen' : ''}`);
    if (g?.status === 'won') t.classList.add('is-won');
    if (g?.status === 'lost') t.classList.add('is-lost');
    if (n === current) t.classList.add('is-current');
    t.addEventListener('click', async () => {
      await sheet.close();
      go(n);
    });
    grid.appendChild(t);
  }
  const body = document.createElement('div');
  body.appendChild(el(`<p style="margin:-6px 0 14px;color:var(--text-muted);font-size:.9rem">Every day since launch. Past puzzles never touch your streak.</p>`));
  body.appendChild(grid);
  const sheet = openSheet('Archive', body);
}

const mini = (cells: string[], cols: 2 | 3) =>
  `<div class="mini mini--${cols}">${cells.join('')}</div>`;
const ice = (hd: number, extra = '') =>
  `<div class="cell ${extra}" data-h="${hd}"><div class="cell__well"></div><div class="cell__ice">${iceInner(hd)}</div><div class="cell__heat"></div><div class="cell__ember">${FLAME_HTML}</div><div class="cell__mark"></div><div class="cell__probe"></div></div>`;
const water = (extra = '') => ice(1, `is-water ${extra}`);
const rock = () => `<div class="cell is-rock" data-h="0"><div class="cell__rock">${ROCK_INNER}</div></div>`;

export function openHelp(onWarmup: () => void, onReduced: () => void): void {
  const body = el(`<div>
    <div class="help-row">${mini([ice(1), ice(2), ice(3)], 3)}<p><b>The goal:</b> hidden fires burned for a few hours and melted the water inside the dashed line. Find where each fire started.</p></div>
    <div class="help-row">${mini([water(), water('has-ember'), water(), ice(2), water(), ice(1)], 3)}<p><b>Heat spreads one block per hour.</b> Each dot on a block is one more hour to melt through. Rocks block heat.</p></div>
    <div class="help-row">${mini([water('is-probed'), ice(2), rock(), water()], 2)}<p><b>Clue:</b> tap a water spot to see the hour it melted. 0h means a fire started there. Each clue costs 1 point.</p></div>
    <div class="help-row">${mini([ice(2, 'mk-melt'), water('mk-ice')], 2)}<p><b>Test fires</b> to burn from your spots. <span style="color:var(--miss-melt)">Red</span> cells should have melted, <span style="color:var(--frost)">cyan</span> ones should have stayed ice. You get 4 tests.</p></div>
    <div class="help-foot"><b>Score = clues + tests.</b> Lower is better. A new sculpture freezes every midnight.
      <div class="ramp"></div></div>
    <div class="setting"><span>Reduce motion</span><button class="switch" role="switch" aria-label="Reduce motion"></button></div>
    <div class="setting"><span>New here?</span><button class="linkbtn" data-act="warmup">Replay the warm-up</button></div>
  </div>`);
  body.querySelectorAll<HTMLElement>('.is-probed .cell__probe').forEach((p) => (p.textContent = '2h'));
  const mk = (cls: string, mark: 'melt' | 'ice') =>
    body.querySelectorAll<HTMLElement>(`.${cls}`).forEach((c) => {
      c.dataset.mark = mark;
      c.querySelector('.cell__mark')!.innerHTML = mark === 'melt' ? DROP : FLAKE;
    });
  mk('mk-melt', 'melt');
  mk('mk-ice', 'ice');
  const ramp = body.querySelector('.ramp')!;
  [1, 2, 3, 4, 5, 6, 0].forEach((wd) => {
    const p = PROFILES[wd]!;
    const r = el(`<div>${WEEKDAYS[wd]!.slice(0, 3)}<i></i></div>`);
    r.querySelector('i')!.setAttribute('style', `--diff:${DIFF_COLOR[p.label]}`);
    r.title = `${p.k} fires, ${p.label}`;
    ramp.appendChild(r);
  });
  const sw = body.querySelector<HTMLButtonElement>('.switch')!;
  sw.setAttribute('aria-checked', String(reducedMotion()));
  sw.addEventListener('click', () => {
    const v = !reducedMotion();
    setReducedOverride(v);
    saveSettings({ ...loadSettings(), reduced: v });
    sw.setAttribute('aria-checked', String(v));
    onReduced();
  });
  body.querySelector('[data-act="warmup"]')!.addEventListener('click', async () => {
    await sheet.close();
    onWarmup();
  });
  const sheet = openSheet('How to play', body);
}

import { DROP_MARK as DROP, FLAKE_MARK as FLAKE } from './icons';

// ---------- shared result pieces ----------

let signupOpener: (() => void) | null = null;
let meGetter: () => boolean = () => false;
/** main.ts registers how to open sign-up and how to tell if we're signed in (avoids an import cycle). */
export function registerAccountHooks(open: () => void, signedIn: () => boolean): void {
  signupOpener = open;
  meGetter = signedIn;
}

function addSignupNudge(body: HTMLElement, close: () => Promise<void>): void {
  if (meGetter() || !signupOpener) return;
  const n = el(`<button class="nudge">${ICON.trophy}<span><b>Get on the leaderboard.</b> Pick a username, no email needed.</span></button>`);
  n.addEventListener('click', async () => {
    await close();
    signupOpener?.();
  });
  body.querySelector('.sheet-actions')!.after(n);
}

function badge(won: boolean): string {
  return `<div class="result__badge">${won ? ICON.fire : ICON.close}</div>`;
}

function popIn(body: HTMLElement): void {
  if (reducedMotion()) return;
  anim(body.querySelector('.result__badge'), [{ transform: 'scale(.4) rotate(-20deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
    duration: 600,
    delay: 120,
    easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    fill: 'backwards',
  });
  body.querySelectorAll<HTMLElement>('.star').forEach((st, i) =>
    anim(st, [{ transform: 'scale(0) rotate(-40deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
      duration: 520,
      delay: 380 + i * 160,
      easing: 'cubic-bezier(0.34, 1.7, 0.64, 1)',
      fill: 'backwards',
    }),
  );
}

export function starsHtml(n: number, max = 3): string {
  let out = '';
  for (let i = 0; i < max; i++) out += `<span class="star ${i < n ? 'is-on' : ''}">${ICON.star}</span>`;
  return out;
}

export function openLevelResult(
  s: GameState,
  level: number,
  stars: number,
  reward: Reward | null,
  act: { next: (() => void) | null; nextLabel?: string; town?: string; retry: () => void; map: () => void },
): void {
  const won = s.status === 'won';
  const body = el(`<div class="result ${won ? 'is-won' : 'is-lost'}">
    ${badge(won)}
    <h3>${won ? `Level ${level} cleared` : `Level ${level} failed`}</h3>
    ${won ? `<div class="stars">${starsHtml(stars)}</div>` : ''}
    <p class="result__sub"></p>
    <div class="sheet-actions">
      ${won && act.next ? `<button class="btn btn-primary" data-act="next">${ICON.play}<span class="next-label"></span></button>` : ''}
      ${!won ? `<button class="btn btn-primary" data-act="retry">${ICON.undo}<span>Try again</span></button>` : ''}
      <div class="sheet-actions__row">
        ${won ? `<button class="btn" data-act="retry">${ICON.undo}<span>Replay</span></button>` : ''}
        <button class="btn" data-act="map">${ICON.grid}<span>Journey map</span></button>
      </div>
    </div>
  </div>`);
  body.querySelector('.result__sub')!.textContent = won
    ? `Score ${score(s)} (${s.probes.length} clue${s.probes.length === 1 ? '' : 's'}, ${s.attempts.length} test${s.attempts.length === 1 ? '' : 's'}). ${stars < 3 ? 'Solve it on the first test with at most one clue for 3 stars.' : 'Perfect thaw.'}`
    : `You used all ${s.attempts.length} tests. The hidden fires are shown on the board. Try again.`;
  const nl = body.querySelector('.next-label');
  if (nl) nl.textContent = act.nextLabel ?? 'Next level';
  if (act.town) {
    const t = el(`<div class="result__town"></div>`);
    t.textContent = act.town;
    body.querySelector('h3')!.before(t);
  }
  if (reward) body.querySelector('.result__sub')!.after(rewardPanel(reward));
  const sheet = openSheet('', body, { label: won ? 'Level cleared' : 'Level failed' });
  const wire = (a: string, fn: (() => void) | null) =>
    body.querySelectorAll(`[data-act="${a}"]`).forEach((b) =>
      b.addEventListener('click', async () => {
        await sheet.close();
        fn?.();
      }),
    );
  wire('next', act.next);
  wire('retry', act.retry);
  wire('map', act.map);
  popIn(body);
}

export function openEndlessResult(
  s: GameState,
  run: { solved: number; score: number; index: number },
  better: boolean | null,
  reward: Reward | null,
  act: { next: () => void; home: () => void; board?: () => void },
): void {
  const won = s.status === 'won';
  const body = el(`<div class="result ${won ? 'is-won' : 'is-lost'}">
    ${badge(won)}
    <h3>${won ? 'Thawed!' : 'Run failed'}</h3>
    <p class="result__sub"></p>
    <div class="scorecard">
      <div class="scorecard__big">${run.solved}</div>
      <div class="scorecard__parts"><div><b>sculpture${run.solved === 1 ? '' : 's'}</b> thawed</div><div>run score <b>${run.score}</b></div><div>${won ? 'they get harder' : better ? '<b style="color:var(--success)">new best!</b>' : 'lower score breaks ties'}</div></div>
    </div>
    <div class="sheet-actions">
      <button class="btn btn-primary" data-act="next">${ICON.play}<span>${won ? 'Next sculpture' : 'New run'}</span></button>
      <div class="sheet-actions__row">
        ${!won && act.board ? `<button class="btn" data-act="board">${ICON.trophy}<span>Leaderboard</span></button>` : ''}
        <button class="btn" data-act="home">${ICON.home}<span>Home</span></button>
      </div>
    </div>
  </div>`);
  body.querySelector('.result__sub')!.textContent = won
    ? `Sculpture ${run.index} solved with score ${score(s)}. Keep the run going.`
    : `Out of tests on sculpture ${run.index + 1}. The answer is on the board.`;
  if (reward) body.querySelector('.scorecard')!.after(rewardPanel(reward));
  const sheet = openSheet('', body, { label: won ? 'Sculpture solved' : 'Run over' });
  const wire = (a: string, fn?: () => void) =>
    body.querySelector(`[data-act="${a}"]`)?.addEventListener('click', async () => {
      await sheet.close();
      fn?.();
    });
  wire('next', act.next);
  wire('home', act.home);
  wire('board', act.board);
  if (!won) addSignupNudge(body, sheet.close);
  popIn(body);
}

// ---------- reward panel: count-up total, popping bonus chips, XP bar ----------

function xpPct(xp: number): number {
  const L = levelFor(xp);
  const lo = xpForLevel(L);
  const hi = xpForLevel(L + 1);
  return (xp - lo) / (hi - lo);
}

export function rewardPanel(r: Reward): HTMLElement {
  const mult = Number.isInteger(r.multiplier) ? String(r.multiplier) : r.multiplier.toFixed(1);
  const p = el(`<div class="reward">
    <div class="reward__top">
      <div class="reward__total"><b class="reward__num">0</b><small>points</small></div>
      ${r.dailyBoost > 1 ? `<div class="reward__mult reward__mult--daily"><span>x${r.dailyBoost}</span><small>daily</small></div>` : ''}
      ${r.combo >= 2 ? `<div class="reward__mult">${ICON.flame}<span>x${mult}</span><small>${r.combo} streak</small></div>` : ''}
    </div>
    <div class="reward__chips"></div>
    <div class="xp">
      <div class="xp__head"><span class="xp__lvl">Level ${r.levelBefore}</span><span class="xp__num mono">${r.xpAfter.toLocaleString()} XP</span></div>
      <div class="xp__bar"><i style="--p:${xpPct(r.xpBefore).toFixed(3)}"></i></div>
    </div>
  </div>`);
  const chips = p.querySelector('.reward__chips')!;
  const all = [{ label: `${r.cells} cells thawed`, points: r.cellPoints, tone: 'fire' as const }, ...r.bonuses];
  all.forEach((b) => {
    const c = el(`<span class="rchip rchip--${b.tone}"><span></span><b>+${b.points}</b></span>`);
    c.querySelector('span')!.textContent = b.label;
    chips.appendChild(c);
  });
  const reduced = reducedMotion();
  const num = p.querySelector<HTMLElement>('.reward__num')!;
  const bar = p.querySelector<HTMLElement>('.xp__bar i')!;
  const lvl = p.querySelector<HTMLElement>('.xp__lvl')!;
  if (reduced) {
    num.textContent = r.total.toLocaleString();
    bar.style.setProperty('--p', xpPct(r.xpAfter).toFixed(3));
    lvl.textContent = `Level ${r.levelAfter}`;
    return p;
  }
  const chipEls = Array.from(chips.children) as HTMLElement[];
  chipEls.forEach((c) => (c.style.opacity = '0'));
  const start = 450;
  chipEls.forEach((c, i) =>
    setTimeout(() => {
      c.style.opacity = '';
      sfx.coin(i);
      c.animate([{ transform: 'scale(.3) translateY(8px)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], {
        duration: 380,
        easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.3)',
      });
    }, start + i * 170),
  );
  const countStart = start + chipEls.length * 170;
  setTimeout(() => {
    const t0 = performance.now();
    const ms = 900;
    let lastTick = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      num.textContent = Math.round(r.total * e).toLocaleString();
      if (now - lastTick > 55 && k < 1) {
        sfx.tick();
        lastTick = now;
      }
      if (k < 1) requestAnimationFrame(step);
      else {
        num.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.4)' });
        fillXp();
      }
    };
    requestAnimationFrame(step);
  }, countStart);
  const fillXp = () => {
    const leveled = r.levelAfter > r.levelBefore;
    const target = leveled ? 1 : xpPct(r.xpAfter);
    bar.style.transition = 'transform 800ms cubic-bezier(0.22, 1, 0.36, 1)';
    requestAnimationFrame(() => bar.style.setProperty('--p', target.toFixed(3)));
    if (leveled)
      setTimeout(() => {
        lvl.textContent = `Level ${r.levelAfter}`;
        bar.style.transition = 'none';
        bar.style.setProperty('--p', '0');
        requestAnimationFrame(() => {
          bar.style.transition = 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)';
          bar.style.setProperty('--p', xpPct(r.xpAfter).toFixed(3));
        });
        lvl.animate([{ transform: 'scale(1.5)', color: '#7cffb2' }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.4)' });
        sfx.levelUp();
        confetti(120);
        void burst('LEVEL UP!', 'green', { sub: `Level ${r.levelAfter}`, hold: 900 });
      }, 850);
  };
  return p;
}
