import { type Board, type Mask, EMPTY, maskFromCells, maskHas } from '../engine/grid';
import { hash32 } from '../engine/rng';
import { EASE_IN, EASE_INOUT, EASE_OUT, SPRING_SNAPPY, anim, reducedMotion, wait } from '../fx/motion';
import { Particles } from '../fx/particles';
import { Timeline } from '../fx/timeline';
import { sfx } from '../fx/sound';
import { DROP_MARK, FLAKE_MARK } from './icons';
import { FLAME_HTML, ROCK_INNER, iceInner } from './cell-parts';
import { hourColor, hourInk } from './hours';
import { ICE_VARIANTS, jaggedShape } from '../fx/textures';

export interface CellEls {
  root: HTMLButtonElement;
  ice: HTMLElement;
  ember: HTMLElement;
  heat: HTMLElement;
  ring: HTMLElement;
  probe: HTMLElement;
  mark: HTMLElement;
}

export type BoardMode = 'placing' | 'probing' | 'sim' | 'review' | 'done' | 'preview';

const h = (tag: string, cls: string, html = ''): HTMLElement => {
  const el = document.createElement(tag);
  el.className = cls;
  if (html) el.innerHTML = html;
  return el;
};

const MELT_KF: Keyframe[] = [
  { transform: 'translateY(0) scale(1)', opacity: 1 },
  { transform: 'translateY(3%) scale(0.97)', opacity: 0.9, offset: 0.3 },
  { transform: 'translateY(14%) scale(0.86)', opacity: 0 },
];
const FREEZE_KF: Keyframe[] = [
  { transform: 'translateY(-10%) scale(1.06)', opacity: 0 },
  { transform: 'translateY(1.5%) scale(0.99)', opacity: 1, offset: 0.65 },
  { transform: 'translateY(0) scale(1)', opacity: 1 },
];
const MELT_EASE = 'cubic-bezier(0.45, 0, 0.55, 1)';

export class BoardView {
  readonly stage: HTMLDivElement;
  readonly tray: HTMLDivElement;
  readonly el: HTMLDivElement;
  readonly cells: CellEls[] = [];
  readonly particles: Particles;
  private contour: SVGSVGElement;
  private contourPath: SVGPathElement;
  private contourMask: Mask | null = null;
  private sweep: HTMLElement;
  private skipHint: HTMLElement;
  private water: Mask = EMPTY;
  private embers = new Set<number>();
  private probes = new Map<number, number>();
  private focusIdx = 0;
  private tl: Timeline | null = null;
  private banner!: HTMLElement;
  private hourTags: HTMLElement[] = [];
  private times: ArrayLike<number> | null = null;
  private skipTaps = 0;
  private ro: ResizeObserver;
  onCell: ((i: number) => void) | null = null;

  private shapeSeed: number;

  constructor(readonly board: Board) {
    this.shapeSeed = board.hardness.reduce((a, v, k) => hash32(a ^ (v + k * 4), 0x51ce) , board.size);
    const n = board.size;
    this.stage = h('div', 'stage') as HTMLDivElement;
    this.tray = h('div', 'tray') as HTMLDivElement;
    this.stage.appendChild(this.tray);
    this.el = h('div', 'board') as HTMLDivElement;
    this.el.style.setProperty('--n', String(n));
    this.el.setAttribute('role', 'grid');
    this.el.setAttribute('aria-label', 'Ice board');
    for (let i = 0; i < n * n; i++) this.cells.push(this.makeCell(i));
    const rows: HTMLElement[] = [];
    for (let r = 0; r < n; r++) {
      const row = h('div', '');
      row.setAttribute('role', 'row');
      row.style.display = 'contents';
      for (let c = 0; c < n; c++) row.appendChild(this.cells[r * n + c]!.root);
      rows.push(row);
    }
    this.el.append(...rows);

    this.contour = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.contour.classList.add('contour');
    this.contour.setAttribute('aria-hidden', 'true');
    this.contourPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this.contour.appendChild(this.contourPath);
    this.el.appendChild(this.contour);

    const clip = h('div', 'fx-clip');
    this.sweep = h('div', 'sweep');
    clip.appendChild(this.sweep);
    this.el.appendChild(clip);

    const canvas = document.createElement('canvas');
    canvas.className = 'particles';
    this.skipHint = h('div', 'skip-hint', 'Tap to speed up');
    this.banner = h('div', 'hour-banner');
    this.banner.setAttribute('aria-hidden', 'true');
    this.tray.append(this.el, canvas, this.skipHint, this.banner);
    this.particles = new Particles(canvas);

    this.el.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.cell');
      if (this.tl) {
        this.skip();
        return;
      }
      if (!btn) return;
      const i = Number(btn.dataset.i);
      this.focusIdx = i;
      this.onCell?.(i);
    });
    this.el.addEventListener('keydown', (e) => this.onKey(e));
    this.ro = new ResizeObserver(() => {
      this.particles.resize();
      if (this.contourMask) this.drawContour(this.contourMask);
    });
    this.ro.observe(this.el);
    this.cells[0]!.root.tabIndex = 0;
    this.installTilt();
  }

  // ---------- 3D tilt with eased pointer parallax ----------

  private tiltRaf = 0;
  private tiltCur = { x: 0, y: 0 };
  private tiltTarget = { x: 0, y: 0 };

  private installTilt(): void {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    this.stage.addEventListener('pointermove', (e) => {
      if (reducedMotion()) return;
      const r = this.stage.getBoundingClientRect();
      this.tiltTarget = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 };
      this.kickTilt();
    });
    this.stage.addEventListener('pointerleave', () => {
      this.tiltTarget = { x: 0, y: 0 };
      this.kickTilt();
    });
  }

  private kickTilt(): void {
    if (this.tiltRaf) return;
    const step = () => {
      const c = this.tiltCur;
      const t = this.tiltTarget;
      c.x += (t.x - c.x) * 0.12;
      c.y += (t.y - c.y) * 0.12;
      const rx = 7 - c.y * 3;
      const ry = c.x * 4;
      this.tray.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      if (Math.abs(t.x - c.x) + Math.abs(t.y - c.y) > 0.002) this.tiltRaf = requestAnimationFrame(step);
      else this.tiltRaf = 0;
    };
    this.tiltRaf = requestAnimationFrame(step);
  }

  /** Animate one cell's ice in or out on the compositor. The class flips at once; the animation bridges. */
  private animIce(i: number, toWater: boolean, delay = 0, duration?: number): void {
    const c = this.cells[i]!;
    c.ice.getAnimations().forEach((a) => a.cancel());
    c.root.classList.toggle('is-water', toWater);
    const reduced = reducedMotion();
    const a = c.ice.animate(reduced ? [{ opacity: toWater ? 1 : 0 }, { opacity: toWater ? 0 : 1 }] : toWater ? MELT_KF : FREEZE_KF, {
      duration: reduced ? 140 : (duration ?? (toWater ? 520 : 400)),
      delay: reduced ? 0 : delay,
      easing: toWater ? MELT_EASE : 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'backwards',
    });
    if (this.tl) a.playbackRate = this.tl.speed;
  }

  destroy(): void {
    this.ro.disconnect();
    this.tl?.flush();
  }

  private makeCell(i: number): CellEls {
    const hard = this.board.hardness[i]!;
    const root = document.createElement('button');
    root.type = 'button';
    root.className = 'cell';
    root.dataset.i = String(i);
    root.dataset.h = String(hard);
    root.tabIndex = -1;
    root.setAttribute('role', 'gridcell');
    const seed = hash32(i, this.shapeSeed);
    root.style.setProperty('--shape', jaggedShape(seed, hard === 0 ? 0.12 : 0.08));
    const well = h('div', 'cell__well');
    const ice = h('div', 'cell__ice', hard ? iceInner(hard) : '');
    if (hard) {
      root.style.setProperty('--face-tex', `var(--tex-ice-${hard}-${seed % ICE_VARIANTS})`);
      root.style.setProperty('--tex-pos', `${seed % 61}% ${(seed >>> 8) % 61}%`);
    }
    const heat = h('div', 'cell__heat');
    const ember = h('div', 'cell__ember', FLAME_HTML);
    ember.style.setProperty('--phase', `${-((hash32(i, 7) % 2400) / 1000)}s`);
    const ring = h('div', 'cell__ring');
    const mark = h('div', 'cell__mark');
    const probe = h('div', 'cell__probe');
    if (hard === 0) {
      root.classList.add('is-rock');
      root.dataset.chip = String(hash32(i, 3) % 4);
      root.style.setProperty('--rock-tex', `var(--tex-rock-${seed % 2})`);
      root.append(h('div', 'cell__rock', ROCK_INNER));
    } else {
      root.append(well, ice, heat, ember, ring, mark, probe);
    }
    this.label(root, i);
    return { root, ice, ember, heat, ring, probe, mark };
  }

  private label(root: HTMLElement, i: number): void {
    const n = this.board.size;
    const hard = this.board.hardness[i]!;
    const r = Math.floor(i / n) + 1;
    const c = (i % n) + 1;
    let s = `Row ${r}, column ${c}, `;
    if (hard === 0) s += 'rock';
    else s += maskHas(this.water, i) ? 'melted' : `ice, hardness ${hard}`;
    if (this.embers.has(i)) s += ', ember';
    const pr = this.probes.get(i);
    if (pr !== undefined) s += `, melted at hour ${pr}`;
    const mk = root.dataset.mark;
    if (mk === 'melt') s += ', should have melted';
    if (mk === 'ice') s += ', should have stayed ice';
    root.setAttribute('aria-label', s);
  }

  private relabel(): void {
    this.cells.forEach((c, i) => this.label(c.root, i));
  }

  private colFrac(i: number): number {
    const n = this.board.size;
    return n > 1 ? (i % n) / (n - 1) : 0.5;
  }

  /** center of a cell relative to the tray, in CSS px */
  center(i: number): { x: number; y: number } {
    const c = this.cells[i]!.root;
    return {
      x: this.el.offsetLeft + c.offsetLeft + c.offsetWidth / 2,
      y: this.el.offsetTop + c.offsetTop + c.offsetHeight / 2,
    };
  }

  setMode(mode: BoardMode): void {
    const cl = this.el.classList;
    cl.toggle('is-placing', mode === 'placing' || mode === 'probing');
    cl.toggle('is-probing', mode === 'probing');
    cl.toggle('is-review', mode === 'review');
    cl.toggle('is-sim', mode === 'sim');
  }

  // ---------- state setters ----------

  setWater(mask: Mask, opts: { stagger?: (i: number) => number } = {}): void {
    this.water = mask;
    this.cells.forEach((c, i) => {
      if (this.board.hardness[i] === 0) return;
      const want = maskHas(mask, i);
      if (c.root.classList.contains('is-water') === want) return;
      if (opts.stagger) this.animIce(i, want, opts.stagger(i));
      else {
        c.ice.getAnimations().forEach((a) => a.cancel());
        c.root.classList.toggle('is-water', want);
      }
    });
    this.relabel();
  }

  setEmbers(list: readonly number[], animate = true): void {
    const next = new Set(list);
    for (const i of this.embers) {
      if (!next.has(i)) {
        this.cells[i]!.root.classList.remove('has-ember');
        if (animate) {
          const p = this.center(i);
          this.particles.steam(p.x, p.y, 3);
          sfx.remove(this.colFrac(i));
        }
      }
    }
    for (const i of next) {
      if (!this.embers.has(i)) {
        this.cells[i]!.root.classList.add('has-ember');
        if (animate) {
          const p = this.center(i);
          sfx.place(this.colFrac(i));
          this.particles.sparks(p.x, p.y, 7, 0.8);
          anim(this.cells[i]!.ring, [
            { transform: 'scale(.35)', opacity: 0.7 },
            { transform: 'scale(1.15)', opacity: 0 },
          ], { duration: 460, easing: EASE_OUT });
        }
      }
    }
    this.embers = next;
    this.relabel();
  }

  setAnswer(list: readonly number[]): void {
    this.cells.forEach((c, i) => c.root.classList.toggle('is-answer', list.includes(i)));
  }

  setProbe(i: number, value: number, animate = true): void {
    const c = this.cells[i]!;
    this.probes.set(i, value);
    c.probe.textContent = `${value}h`;
    c.probe.style.setProperty('--hc', hourColor(value));
    c.probe.style.setProperty('--hi', hourInk(value));
    c.root.classList.add('is-probed');
    if (animate) {
      const p = this.center(i);
      sfx.probe(this.colFrac(i));
      this.particles.glow(p.x, p.y, 34);
      anim(c.probe, [{ filter: 'brightness(2.2)' }, { filter: 'brightness(1)' }], { duration: 500, easing: EASE_OUT });
    }
    this.label(c.root, i);
  }

  clearProbes(): void {
    this.probes.clear();
    this.cells.forEach((c) => c.root.classList.remove('is-probed'));
  }

  setMarks(marks: Map<number, 'melt' | 'ice'> | null, animate = false): void {
    const n = this.board.size;
    const mid = (n - 1) / 2;
    this.cells.forEach((c, i) => {
      const m = marks?.get(i);
      if (!m) {
        delete c.root.dataset.mark;
        c.mark.innerHTML = '';
        return;
      }
      c.mark.innerHTML = m === 'melt' ? DROP_MARK : FLAKE_MARK;
      if (animate && !reducedMotion()) {
        const d = Math.hypot(Math.floor(i / n) - mid, (i % n) - mid);
        c.mark.style.transitionDelay = `${Math.round(d * 40)}ms`;
        setTimeout(() => (c.mark.style.transitionDelay = ''), 600);
      }
      c.root.dataset.mark = m;
    });
    this.relabel();
  }

  // ---------- target contour ----------

  drawContour(mask: Mask): void {
    this.contourMask = mask;
    const n = this.board.size;
    const W = this.el.clientWidth;
    if (!W) return;
    const cs = this.cells[0]!.root.offsetWidth;
    const gap = n > 1 ? (W - n * cs) / (n - 1) : 0;
    const pitch = cs + gap;
    const out = 2;
    const coord = (k: number) => (k === 0 ? -out : k === n ? W + out : k * pitch - gap / 2);
    const inside = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && maskHas(mask, r * n + c);
    type Pt = [number, number];
    const edges = new Map<string, Pt[]>();
    const key = (p: Pt) => `${p[0]},${p[1]}`;
    const add = (a: Pt, b: Pt) => {
      const k = key(a);
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k)!.push(b);
    };
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        if (!inside(r, c)) continue;
        if (!inside(r - 1, c)) add([r, c], [r, c + 1]);
        if (!inside(r, c + 1)) add([r, c + 1], [r + 1, c + 1]);
        if (!inside(r + 1, c)) add([r + 1, c + 1], [r + 1, c]);
        if (!inside(r, c - 1)) add([r + 1, c], [r, c]);
      }
    const loops: Pt[][] = [];
    for (const [k0, list] of edges) {
      while (list.length) {
        const start = k0.split(',').map(Number) as Pt;
        const loop: Pt[] = [start];
        let cur = list.shift()!;
        let guard = 0;
        while (key(cur) !== k0 && guard++ < 400) {
          loop.push(cur);
          const nxt = edges.get(key(cur));
          if (!nxt || !nxt.length) break;
          cur = nxt.shift()!;
        }
        loops.push(loop);
      }
    }
    const rad = Math.min(cs * 0.28, 10);
    let d = '';
    for (const loop of loops) {
      // drop collinear points
      const pts = loop.filter((p, i) => {
        const a = loop[(i - 1 + loop.length) % loop.length]!;
        const b = loop[(i + 1) % loop.length]!;
        return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
      });
      if (pts.length < 3) continue;
      const xy = pts.map(([r, c]) => [coord(c), coord(r)] as [number, number]);
      const m = xy.length;
      for (let i = 0; i < m; i++) {
        const p = xy[i]!;
        const a = xy[(i - 1 + m) % m]!;
        const b = xy[(i + 1) % m]!;
        const toward = (q: [number, number]) => {
          const dx = q[0] - p[0];
          const dy = q[1] - p[1];
          const len = Math.hypot(dx, dy) || 1;
          const t = Math.min(rad, len / 2) / len;
          return [p[0] + dx * t, p[1] + dy * t];
        };
        const p1 = toward(a);
        const p2 = toward(b);
        d += `${i === 0 ? 'M' : 'L'}${p1[0]!.toFixed(1)},${p1[1]!.toFixed(1)} Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${p2[0]!.toFixed(1)},${p2[1]!.toFixed(1)} `;
      }
      d += 'Z ';
    }
    this.contour.setAttribute('viewBox', `0 0 ${W} ${W}`);
    this.contourPath.setAttribute('d', d.trim());
  }

  showContour(on: boolean, success = false): void {
    this.contour.classList.toggle('is-on', on);
    this.contour.classList.toggle('is-success', success);
  }

  // ---------- melt choreography ----------

  /** Refreeze the board, then melt it hour by hour from the given embers. */
  async playMelt(
    embers: readonly number[],
    times: ArrayLike<number>,
    hours: number,
    hooks: { onHour?: (h: number) => void } = {},
  ): Promise<void> {
    const reduced = reducedMotion();
    const n = this.board.size;
    const tl = new Timeline();
    this.tl = tl;
    this.times = times;
    this.skipTaps = 0;
    tl.onSpeed = (s) => this.el.getAnimations({ subtree: true }).forEach((a) => (a.playbackRate = s));

    // 1. refreeze (ice returns top to bottom, scheduled on the compositor)
    const frozen: number[] = [];
    this.cells.forEach((c, i) => {
      if (this.board.hardness[i] !== 0 && c.root.classList.contains('is-water')) frozen.push(i);
    });
    tl.at(0, () => {
      this.showContour(true);
      for (const i of frozen) this.animIce(i, false, Math.floor(i / n) * 22 + (i % n) * 4, 380);
      if (frozen.length) sfx.whoosh();
    });

    const T0 = frozen.length ? 520 : 140;
    // slow, readable hours: roughly 0.7s each, and never rushed below half a second
    const step = reduced ? 320 : Math.max(520, Math.min(760, Math.round(3800 / (hours + 1))));

    // 2. ignite
    tl.at(T0, () => {
      sfx.ignite();
      for (const e of embers) {
        anim(this.cells[e]!.ember, [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], {
          duration: 380,
          easing: EASE_INOUT,
        });
        const p = this.center(e);
        this.particles.sparks(p.x, p.y, 10, 1);
        this.particles.glow(p.x, p.y, 50);
      }
    });

    // 3. hour steps
    const melting: number[] = [];
    for (let i = 0; i < n * n; i++) if (this.board.hardness[i] !== 0 && times[i]! <= hours) melting.push(i);
    const steamBudget = Math.max(1, Math.round(90 / Math.max(1, melting.length)));
    for (const i of melting) {
      const t = times[i]!;
      const jitter = reduced ? 0 : hash32(i, t) % 46;
      tl.at(T0 + t * step + jitter, () => this.meltCell(i, reduced, Math.min(4, steamBudget + 1)));
    }
    for (let hr = 0; hr <= hours; hr++)
      tl.at(T0 + hr * step, () => {
        hooks.onHour?.(hr);
        this.showBanner(hr, hours);
        if (hr > 0) sfx.hour(hr);
      });

    // 4. settle shimmer on what survived
    const end = T0 + hours * step + 420;
    tl.at(end, () => {
      if (reduced) return;
      sfx.settle();
      let k = 0;
      this.cells.forEach((c, i) => {
        if (this.board.hardness[i] === 0 || c.root.classList.contains('is-water')) return;
        c.root.style.setProperty('--delay', `${(k++ % 12) * 12}ms`);
        c.root.classList.add('shimmer');
      });
      setTimeout(() => this.cells.forEach((c) => c.root.classList.remove('shimmer')), 900);
    });

    const hintTimer = setTimeout(() => this.skipHint.classList.add('is-on'), 700);
    await tl.play();
    clearTimeout(hintTimer);
    this.skipHint.classList.remove('is-on');
    this.tl = null;
    this.hideBanner();
    this.clearHourTags();
    this.water = maskFromCells(melting);
    this.relabel();
    if (this.skipTaps < 2) await wait(reduced ? 60 : 240);
  }

  private showBanner(hr: number, hours: number): void {
    const b = this.banner;
    const col = hourColor(hr);
    b.style.setProperty('--hc', col);
    b.style.setProperty('--hi', hourInk(hr));
    b.innerHTML = hr === 0 ? '<b>Fires lit</b><span>hour 0</span>' : `<b>Hour ${hr}</b><span>of ${hours}</span>`;
    b.classList.add('is-on');
    if (!reducedMotion())
      b.animate([{ transform: 'translate(-50%, -50%) scale(.7)' }, { transform: 'translate(-50%, -50%) scale(1.12)', offset: 0.5 }, { transform: 'translate(-50%, -50%) scale(1)' }], {
        duration: 360,
        easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.3)',
      });
  }

  private hideBanner(): void {
    this.banner.classList.remove('is-on');
  }

  private addHourTag(i: number, hr: number): void {
    const p = this.center(i);
    const t = document.createElement('div');
    t.className = 'hour-tag';
    t.textContent = `${hr}h`;
    t.style.left = `${p.x}px`;
    t.style.top = `${p.y}px`;
    t.style.setProperty('--hc', hourColor(hr));
    t.style.setProperty('--hi', hourInk(hr));
    this.tray.appendChild(t);
    this.hourTags.push(t);
    if (!reducedMotion())
      t.animate([{ transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.2)', opacity: 1, offset: 0.6 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], {
        duration: 320,
        easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.3)',
      });
  }

  private clearHourTags(): void {
    const tags = this.hourTags;
    this.hourTags = [];
    for (const t of tags) {
      const a = t.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: 500, fill: 'forwards' });
      a.onfinish = () => t.remove();
    }
  }

  private meltCell(i: number, reduced: boolean, steam: number): void {
    const c = this.cells[i]!;
    this.animIce(i, true);
    this.addHourTag(i, this.times?.[i] ?? 0);
    if (reduced) return;
    sfx.drip(this.times?.[i] ?? 0, this.colFrac(i));
    anim(c.heat, [{ opacity: 0 }, { opacity: 0.75, offset: 0.35 }, { opacity: 0 }], { duration: 300, easing: 'ease-out' });
    anim(c.ring, [
      { transform: 'scale(.35)', opacity: 0.6 },
      { transform: 'scale(1.25)', opacity: 0 },
    ], { duration: 540, easing: EASE_OUT });
    if (this.tl && this.tl.speed > 1) return;
    const p = this.center(i);
    this.particles.steam(p.x, p.y - 4, steam);
  }

  skip(): void {
    const tl = this.tl;
    if (!tl) return;
    this.skipTaps++;
    if (this.skipTaps === 1) {
      tl.setSpeed(4);
    } else {
      tl.flush();
      this.el.getAnimations({ subtree: true }).forEach((a) => {
        if (a.effect?.getTiming().iterations !== Infinity) a.finish();
      });
    }
  }

  get simulating(): boolean {
    return this.tl !== null;
  }

  // ---------- flourishes ----------

  async winFx(embers: readonly number[], times: ArrayLike<number>, hours: number): Promise<void> {
    this.showContour(true, true);
    if (reducedMotion()) return;
    anim(this.sweep, [{ transform: 'translateX(-120%)' }, { transform: 'translateX(120%)' }], { duration: 950, easing: EASE_INOUT });
    const order: number[] = [];
    for (let i = 0; i < times.length; i++) if (this.board.hardness[i] !== 0 && times[i]! <= hours) order.push(i);
    order.sort((a, b) => times[a]! - times[b]!);
    order.forEach((i, k) =>
      anim(this.cells[i]!.root, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], {
        duration: 420,
        delay: 120 + k * 22,
        easing: EASE_INOUT,
      }),
    );
    await wait(260);
    for (const e of embers) {
      const c = this.cells[e]!;
      anim(c.ember, [{ transform: 'scale(1)' }, { transform: 'scale(1.5)', offset: 0.3 }, { transform: 'scale(1)' }], {
        duration: 700,
        easing: EASE_OUT,
      });
      const p = this.center(e);
      this.particles.sparks(p.x, p.y, 26, 1.5);
      this.particles.glow(p.x, p.y, 90);
      this.particles.steam(p.x, p.y, 6);
    }
    await wait(900);
  }

  /**
   * Block Blast style payoff: every melted cell pops in turn with a bright glow, a rising chime
   * and a floating +points label. Ordered by melt time so it ripples out from the embers.
   */
  async cascadeFx(times: ArrayLike<number>, hours: number, points: number): Promise<void> {
    const order: number[] = [];
    for (let i = 0; i < times.length; i++) if (this.board.hardness[i] !== 0 && times[i]! <= hours) order.push(i);
    order.sort((a, b) => times[a]! - times[b]! || a - b);
    const reduced = reducedMotion();
    const step = reduced ? 0 : Math.max(28, Math.min(60, 1100 / Math.max(1, order.length)));
    for (let k = 0; k < order.length; k++) {
      const i = order[k]!;
      const c = this.cells[i]!;
      sfx.cascade(k, this.colFrac(i));
      if (!reduced) {
        c.root.classList.add('is-pop');
        anim(c.root, [{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 380, easing: EASE_OUT });
        setTimeout(() => c.root.classList.remove('is-pop'), 520);
        const p = this.center(i);
        this.particles.sparks(p.x, p.y, 4, 0.7);
        const f = document.createElement('div');
        f.className = 'float-pts';
        f.textContent = `+${points}`;
        f.style.left = `${p.x}px`;
        f.style.top = `${p.y}px`;
        this.tray.appendChild(f);
        f.animate(
          [
            { transform: 'translate(-50%, -50%) scale(.5)', opacity: 0 },
            { transform: 'translate(-50%, -110%) scale(1.15)', opacity: 1, offset: 0.25 },
            { transform: 'translate(-50%, -230%) scale(1)', opacity: 0 },
          ],
          { duration: 760, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
        ).onfinish = () => f.remove();
        await wait(step);
      }
    }
    if (!reduced) await wait(260);
  }

  async lossFx(answer: readonly number[], target: Mask, times: ArrayLike<number>): Promise<void> {
    this.tray.classList.add('is-frozen');
    this.setEmbers([], !reducedMotion());
    this.setMarks(null);
    const reduced = reducedMotion();
    if (!reduced) await wait(350);
    for (const e of answer) {
      this.setEmbers([...this.embers, e], false);
      sfx.reveal(this.colFrac(e));
      if (!reduced) {
        const p = this.center(e);
        this.particles.sparks(p.x, p.y, 12, 1);
        anim(this.cells[e]!.ring, [{ transform: 'scale(.35)', opacity: 0.8 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 600, easing: EASE_OUT });
        await wait(300);
      }
    }
    this.setAnswer(answer);
    this.setWater(target, { stagger: (i) => 80 + (times[i] ?? 0) * 70 });
    this.showContour(false);
    if (!reduced) await wait(700);
  }

  shake(): void {
    if (reducedMotion()) return;
    anim(this.stage, [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-4px)' },
      { transform: 'translateX(3px)' },
      { transform: 'translateX(-2px)' },
      { transform: 'translateX(0)' },
    ], { duration: 300, easing: EASE_IN });
  }

  nudge(i: number): void {
    anim(this.cells[i]!.root, [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-4px)' },
      { transform: 'translateX(4px)' },
      { transform: 'translateX(-2px)' },
      { transform: 'translateX(0)' },
    ], { duration: 260, easing: EASE_INOUT });
  }

  pop(i: number): void {
    anim(this.cells[i]!.root, [{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], {
      duration: SPRING_SNAPPY.duration,
      easing: SPRING_SNAPPY.easing,
    });
  }

  // ---------- keyboard ----------

  private onKey(e: KeyboardEvent): void {
    if (this.tl && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      this.skip();
      return;
    }
    const n = this.board.size;
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n };
    const dlt = moves[e.key];
    if (dlt === undefined) return;
    e.preventDefault();
    const cur = this.focusIdx;
    const r = Math.floor(cur / n);
    const c = cur % n;
    let next = cur + dlt;
    if ((e.key === 'ArrowLeft' && c === 0) || (e.key === 'ArrowRight' && c === n - 1)) next = cur;
    if (next < 0 || next >= n * n || (e.key.startsWith('ArrowU') && r === 0)) next = cur;
    this.cells[cur]!.root.tabIndex = -1;
    this.cells[next]!.root.tabIndex = 0;
    this.cells[next]!.root.focus();
    this.focusIdx = next;
  }
}
