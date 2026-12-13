import { LEVEL_COUNT, getLevel } from '../engine/generate';
import { clearedCount, loadLevels, totalStars, unlockedUpTo } from '../game/progress';
import { loadGameKey } from '../game/storage';
import { EASE_OUT, anim } from '../fx/motion';
import { sfx } from '../fx/sound';
import { ICON } from './icons';
import { chipButton, nav } from './nav';
import { starsHtml } from './sheets';
import { toast } from './toast';

const CHAPTERS = ['Thin Ice', 'Hard Frost', 'Deep Freeze', 'Glacier', 'Permafrost'];

const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

export class LevelsScreen {
  readonly root: HTMLElement;

  constructor() {
    const lv = loadLevels();
    const open = unlockedUpTo(lv);
    this.root = el(`<main class="page">
      <div class="page__head">
        <div><h2>Levels</h2><p>${clearedCount(lv)} of ${LEVEL_COUNT} cleared · <span class="star is-on">${ICON.star}</span> ${totalStars(lv)} / 150</p></div>
      </div>
    </main>`);
    this.root.querySelector('.page__head')!.prepend(chipButton('‹ Home', nav.home));
    let k = 0;
    for (let c = 0; c < 5; c++) {
      const sec = el(`<section class="chapter"><h3><span>${c + 1}</span>${CHAPTERS[c]}</h3><div class="level-grid"></div></section>`);
      const grid = sec.querySelector('.level-grid')!;
      for (let L = c * 10 + 1; L <= c * 10 + 10; L++) {
        const stars = lv.stars[String(L)] ?? 0;
        const locked = L > open;
        const inProgress = !stars && !!loadGameKey(`L${L}`)?.attempts.length;
        const p = getLevel(L);
        const t = el(`<button class="ltile ${stars ? 'is-done' : ''} ${locked ? 'is-locked' : ''} ${L === open && !stars ? 'is-next' : ''}">
          <b>${locked ? ICON.lock : L}</b>
          <span class="ltile__stars">${locked ? `<small>${p.board.size}×${p.board.size}</small>` : starsHtml(stars)}</span>
        </button>`);
        t.setAttribute('aria-label', `Level ${L}${locked ? ', locked' : stars ? `, ${stars} stars` : inProgress ? ', in progress' : ''}`);
        t.addEventListener('click', () => {
          if (locked) {
            sfx.invalid();
            toast(`Clear level ${open} to unlock more`);
            return;
          }
          nav.level(L);
        });
        grid.appendChild(t);
        anim(t, [{ opacity: 0, transform: 'translateY(10px) scale(.96)' }, { opacity: 1, transform: 'none' }], {
          duration: 380,
          delay: 60 + k++ * 12,
          easing: EASE_OUT,
          fill: 'backwards',
        });
      }
      this.root.appendChild(sec);
    }
  }

  destroy(): void {}
}
