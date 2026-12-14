import { LEVEL_COUNT, getLevel } from '../engine/generate';
import { LEVELS_PER_TOWN, TOWNS, firstLevelOf, townIndex } from '../engine/towns';
import { clearedCount, loadLevels, totalStars, unlockedUpTo } from '../game/progress';
import { loadGameKey } from '../game/storage';
import { EASE_OUT, anim, reducedMotion } from '../fx/motion';
import { sfx } from '../fx/sound';
import { ICON } from './icons';
import { chipButton, nav } from './nav';
import { starsHtml } from './sheets';
import { toast } from './toast';

const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

const COLS = 4;

/** The level journey: ten towns, each a winding trail of twenty levels. */
export class LevelsScreen {
  readonly root: HTMLElement;
  private ro: ResizeObserver;
  private trails: { trail: HTMLElement; svg: SVGSVGElement; nodes: HTMLElement[] }[] = [];

  constructor() {
    const lv = loadLevels();
    const open = unlockedUpTo(lv);
    const currentTown = townIndex(open);
    const stars = totalStars(lv);
    this.root = el(`<main class="page journey">
      <div class="page__head">
        <div><h2>The Journey</h2><p>${clearedCount(lv)} of ${LEVEL_COUNT} levels · <span class="star is-on">${ICON.star}</span> ${stars} / ${LEVEL_COUNT * 3}</p></div>
      </div>
      <div class="towns-bar" aria-hidden="true"></div>
    </main>`);
    this.root.querySelector('.page__head')!.prepend(chipButton('‹ Home', nav.home));

    const bar = this.root.querySelector('.towns-bar')!;
    TOWNS.forEach((t, ti) => {
      const done = this.townCleared(lv.stars, ti);
      const pip = el(`<button class="towns-bar__pip ${done ? 'is-done' : ''} ${ti === currentTown ? 'is-current' : ''} ${ti > currentTown ? 'is-locked' : ''}" title="${t.name}"><span>${t.emoji}</span></button>`);
      pip.style.setProperty('--tc', t.color);
      pip.addEventListener('click', () => this.root.querySelector(`#town-${ti}`)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }));
      bar.appendChild(pip);
    });

    TOWNS.forEach((town, ti) => {
      const first = firstLevelOf(ti);
      const last = first + LEVELS_PER_TOWN - 1;
      const locked = first > open;
      let townStars = 0;
      let cleared = 0;
      for (let L = first; L <= last; L++) {
        const s = lv.stars[String(L)] ?? 0;
        townStars += s;
        if (s) cleared++;
      }
      const sample = getLevel(first);
      const prev = TOWNS[ti - 1];
      const sec = el(`<section class="town ${locked ? 'is-locked' : ''} ${ti === currentTown ? 'is-current' : ''} ${cleared === LEVELS_PER_TOWN ? 'is-done' : ''}" id="town-${ti}">
        <header class="town__banner">
          <span class="town__emoji">${town.emoji}</span>
          <div class="town__info">
            <small>Town ${ti + 1} · Levels ${first} to ${last}</small>
            <h3></h3>
            <p class="town__tag"></p>
          </div>
          <div class="town__stats">
            ${locked ? `${ICON.lock}` : `<b><span class="star is-on">${ICON.star}</span>${townStars}</b><small>/ ${LEVELS_PER_TOWN * 3}</small>`}
          </div>
        </header>
        <div class="town__meta"></div>
        <div class="trail"><svg class="trail__path" aria-hidden="true"><path class="trail__bg"/><path class="trail__fg"/></svg></div>
      </section>`);
      sec.style.setProperty('--tc', town.color);
      sec.querySelector('h3')!.textContent = town.name;
      sec.querySelector('.town__tag')!.textContent = town.tagline;
      const meta = sec.querySelector('.town__meta')!;
      meta.textContent = locked
        ? `Locked. Clear ${prev ? prev.name : 'the previous town'} to travel here.`
        : `${cleared} of ${LEVELS_PER_TOWN} cleared · ${sample.board.size}×${sample.board.size} boards · ${sample.k} fire${sample.k === 1 ? '' : 's'}`;

      const trail = sec.querySelector<HTMLElement>('.trail')!;
      const nodes: HTMLElement[] = [];
      for (let L = first; L <= last; L++) {
        const k = L - first;
        const row = Math.floor(k / COLS);
        const col = row % 2 === 0 ? k % COLS : COLS - 1 - (k % COLS);
        const s = lv.stars[String(L)] ?? 0;
        const lockedNode = L > open;
        const isNext = L === open && !s;
        const milestone = k === LEVELS_PER_TOWN - 1;
        const inProgress = !s && !!loadGameKey(`L2-${L}`)?.attempts.length;
        const n = el(`<button class="node ${s ? 'is-done' : ''} ${lockedNode ? 'is-locked' : ''} ${isNext ? 'is-next' : ''} ${milestone ? 'is-boss' : ''}">
          ${isNext ? '<span class="node__you">YOU</span>' : ''}
          <span class="node__disc">${lockedNode ? ICON.lock : milestone ? `<em>${town.emoji}</em>` : L}</span>
          <span class="node__stars">${lockedNode ? '' : starsHtml(s)}</span>
        </button>`);
        n.style.gridRow = String(row + 1);
        n.style.gridColumn = String(col + 1);
        n.setAttribute(
          'aria-label',
          `Level ${L}${milestone ? `, ${town.name} finale` : ''}${lockedNode ? ', locked' : s ? `, ${s} stars` : inProgress ? ', in progress' : ''}`,
        );
        n.addEventListener('click', () => {
          if (lockedNode) {
            sfx.invalid();
            toast(`Clear level ${open} to unlock more`);
            return;
          }
          sfx.tap();
          nav.level(L);
        });
        nodes.push(n);
        trail.appendChild(n);
      }
      this.trails.push({ trail, svg: trail.querySelector('svg')!, nodes });
      this.root.appendChild(sec);
    });

    this.ro = new ResizeObserver(() => this.drawPaths(lv.stars));
    this.trails.forEach((t) => this.ro.observe(t.trail));

    requestAnimationFrame(() => {
      this.drawPaths(lv.stars);
      const target = this.root.querySelector<HTMLElement>('.node.is-next') ?? this.root.querySelector<HTMLElement>(`#town-${currentTown}`);
      target?.scrollIntoView({ block: 'center' });
      const cur = this.trails[currentTown];
      if (cur && !reducedMotion())
        cur.nodes.forEach((n, i) =>
          anim(n, [{ opacity: 0, transform: 'translateY(10px) scale(.85)' }, { opacity: 1, transform: 'none' }], {
            duration: 380,
            delay: 80 + i * 22,
            easing: EASE_OUT,
            fill: 'backwards',
          }),
        );
    });
  }

  destroy(): void {
    this.ro.disconnect();
  }

  private townCleared(stars: Record<string, number>, ti: number): boolean {
    const first = firstLevelOf(ti);
    for (let L = first; L < first + LEVELS_PER_TOWN; L++) if (!stars[String(L)]) return false;
    return true;
  }

  /** Draw a smooth trail through the node centres; the travelled part is lit in the town colour. */
  private drawPaths(stars: Record<string, number>): void {
    for (const { trail, svg, nodes } of this.trails) {
      const W = trail.clientWidth;
      const H = trail.clientHeight;
      if (!W) continue;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const pts = nodes.map((n) => {
        const disc = n.querySelector<HTMLElement>('.node__disc')!;
        return [n.offsetLeft + disc.offsetLeft + disc.offsetWidth / 2, n.offsetTop + disc.offsetTop + disc.offsetHeight / 2] as const;
      });
      const path = (upto: number) => {
        let d = '';
        for (let i = 0; i <= upto && i < pts.length; i++) {
          const [x, y] = pts[i]!;
          if (i === 0) d += `M${x.toFixed(1)},${y.toFixed(1)}`;
          else {
            const [px, py] = pts[i - 1]!;
            if (Math.abs(py - y) < 2) d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
            else {
              const bend = (W / COLS) * 0.55 * (px > W / 2 ? 1 : -1);
              d += ` C${(px + bend).toFixed(1)},${py.toFixed(1)} ${(x + bend).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
            }
          }
        }
        return d;
      };
      let doneUpto = -1;
      nodes.forEach((n, i) => {
        if (n.classList.contains('is-done') && (i === 0 || doneUpto === i - 1)) doneUpto = i;
      });
      void stars;
      svg.querySelector('.trail__bg')!.setAttribute('d', path(pts.length - 1));
      svg.querySelector('.trail__fg')!.setAttribute('d', doneUpto >= 0 ? path(Math.min(pts.length - 1, doneUpto + 1)) : '');
    }
  }
}
