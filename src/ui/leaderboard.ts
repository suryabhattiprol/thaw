import { formatDay } from '../engine/date';
import { getMe } from '../game/account';
import { EASE_OUT, anim } from '../fx/motion';
import { sfx } from '../fx/sound';
import { type BoardMode, type Row, api } from '../net/api';
import { SAMPLE_FILL_UNTIL, sampleRows } from '../net/sample';
import { openAccount } from './account-sheets';
import { ICON } from './icons';
import { type BoardTab, chipButton, nav, today } from './nav';

const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

const TABS: { id: BoardTab; label: string; blurb: () => string }[] = [
  { id: 'daily', label: 'Daily', blurb: () => `Today's sculpture (#${today()}, ${formatDay(today())}). Lowest score wins.` },
  { id: 'levels', label: 'Levels', blurb: () => 'Most stars across the 200 levels.' },
  { id: 'endless', label: 'Endless', blurb: () => 'Longest endless run. Lower run score breaks ties.' },
];

function scoreLabel(mode: BoardMode, r: Row): string {
  const v = Number(r.score) || 0;
  return mode === 'levels' ? `${v}★` : `${v}`;
}

function scoreSub(mode: BoardMode, r: Row): string {
  if (mode === 'levels') return `${Number(r.detail?.cleared) || 0} levels`;
  if (mode === 'endless') return `run score ${Number(r.detail?.score) || 0}`;
  return 'score';
}

export class LeaderboardScreen {
  readonly root: HTMLElement;
  private list: HTMLElement;
  private blurb: HTMLElement;
  private tabBtns = new Map<BoardTab, HTMLButtonElement>();
  private seq = 0;

  constructor(private tab: BoardTab) {
    this.root = el(`<main class="page">
      <div class="page__head"><div><h2>Leaderboard</h2><p class="lb__blurb"></p></div></div>
      <div class="seg" role="tablist"></div>
      <ol class="lb" aria-live="polite"></ol>
      <div class="lb__foot"></div>
    </main>`);
    this.root.querySelector('.page__head')!.prepend(chipButton('‹ Home', nav.home));
    this.list = this.root.querySelector('.lb')!;
    this.blurb = this.root.querySelector('.lb__blurb')!;
    const seg = this.root.querySelector('.seg')!;
    for (const t of TABS) {
      const b = el(`<button class="seg__btn" role="tab">${t.label}</button>`) as HTMLButtonElement;
      b.addEventListener('click', () => {
        if (t.id === this.tab) return;
        sfx.tap();
        history.replaceState(null, '', `#/leaderboard/${t.id}`);
        this.select(t.id);
      });
      this.tabBtns.set(t.id, b);
      seg.appendChild(b);
    }
    const foot = this.root.querySelector('.lb__foot')!;
    if (!getMe()) {
      const n = el(`<button class="nudge">${ICON.trophy}<span><b>Want your name here?</b> Sign up with just a username.</span></button>`);
      n.addEventListener('click', openAccount);
      foot.appendChild(n);
    }
    this.select(tab);
  }

  destroy(): void {}

  /** Clearly labelled sample rows while the board is still quiet. */
  private appendSamples(mode: BoardMode, key: string, real: number): void {
    if (real >= SAMPLE_FILL_UNTIL) return;
    this.list.appendChild(el(`<li class="lb__divider">Sample scores · not real players · they disappear once ${SAMPLE_FILL_UNTIL} people play</li>`));
    sampleRows(mode, key, SAMPLE_FILL_UNTIL - real).forEach((r) => {
      const li = el(`<li class="lb__row is-sample"><span class="medal">·</span><span class="lb__name"></span><span class="lb__score"><b class="mono">${mode === 'levels' ? `${r.score}★` : r.score}</b><small></small></span></li>`);
      li.querySelector('.lb__name')!.textContent = r.username;
      li.querySelector('.lb__name')!.append(el(`<em class="tag-sample">Sample</em>`));
      li.querySelector('small')!.textContent = r.sub;
      this.list.appendChild(li);
    });
  }

  private async select(tab: BoardTab): Promise<void> {
    this.tab = tab;
    this.tabBtns.forEach((b, id) => {
      b.classList.toggle('is-on', id === tab);
      b.setAttribute('aria-selected', String(id === tab));
    });
    this.blurb.textContent = TABS.find((t) => t.id === tab)!.blurb();
    const my = ++this.seq;
    this.list.replaceChildren(...Array.from({ length: 6 }, () => el(`<li class="lb__row is-skel"><i></i><i></i><i></i></li>`)));
    const mode: BoardMode = tab;
    const key = tab === 'daily' ? String(today()) : 'best';
    try {
      const rows = await api.leaderboard(mode, key, 50);
      if (my !== this.seq) return;
      const me = getMe();
      this.list.replaceChildren();
      if (!rows.length) this.list.appendChild(el(`<li class="lb__empty">No real scores yet. Be the first on the board.</li>`));
      rows.forEach((r, i) => {
        const li = el(`<li class="lb__row"><span class="medal medal--${Number(r.rank) || 0}">${Number(r.rank) || 0}</span><span class="lb__name"></span><span class="lb__score"><b class="mono">${scoreLabel(mode, r)}</b><small>${scoreSub(mode, r)}</small></span></li>`);
        li.querySelector('.lb__name')!.textContent = r.username;
        if (me && me.username === r.username) {
          li.classList.add('is-me');
          li.querySelector('.lb__name')!.append(el(`<em>you</em>`));
        }
        this.list.appendChild(li);
        anim(li, [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], {
          duration: 320,
          delay: i * 30,
          easing: EASE_OUT,
          fill: 'backwards',
        });
      });
      this.appendSamples(mode, key, rows.length);
    } catch {
      if (my !== this.seq) return;
      const retry = el(`<li class="lb__empty">Couldn't reach the leaderboard. <button class="linkbtn">Try again</button></li>`);
      retry.querySelector('button')!.addEventListener('click', () => void this.select(this.tab));
      this.list.replaceChildren(retry);
    }
  }
}
