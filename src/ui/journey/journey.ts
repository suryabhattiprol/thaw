/**
 * The Journey: all 200 levels on one horizontally scrolling, living canvas world.
 * Ten towns of TW world units each sit side by side on one winding road; the viewport is
 * sized so about one town fills the screen. Each town is a TownScene (./towns/tN.ts) that
 * places and animates its own props; this engine owns the camera, sky, mountains, ground,
 * road, particles, snow, level nodes, locks and input.
 */
import { mulberry32 } from '../../engine/rng';
import { LEVEL_COUNT, getLevel } from '../../engine/generate';
import { LEVELS_PER_TOWN, TOWNS, firstLevelOf, stepInTown, townIndex } from '../../engine/towns';
import { clearedCount, loadLevels, totalStars, unlockedUpTo } from '../../game/progress';
import { sfx } from '../../fx/sound';
import { isLowFx, onQuality } from '../../fx/quality';
import { loadGameKey } from '../../game/storage';
import { ICON } from '../icons';
import { starsHtml } from '../sheets';
import { chipButton, nav } from '../nav';
import { toast } from '../toast';
import { SCENES } from './towns';
import { HORIZON, NODES_PER_TOWN, TW, WH, type Drawable, type G, type ParticleInit, type Pt, type TownApi, type TownScene } from './types';
import { TAU, sparkle } from './lib';

const NT = TOWNS.length;
const WORLD_W = NT * TW;
const MAX_PARTICLES = 900;
const FONT = '"Fredoka Variable", Fredoka, system-ui, sans-serif';

// ---------------------------------------------------------------- road geometry (global)
const NODE_PTS: Pt[] = [];
for (let ti = 0; ti < NT; ti++)
  for (let k = 0; k < NODES_PER_TOWN; k++) {
    const gi = ti * NODES_PER_TOWN + k;
    NODE_PTS.push({
      x: ti * TW + 90 + (k * (TW - 180)) / (NODES_PER_TOWN - 1),
      y: 455 + 82 * Math.sin(gi * 0.55 + 0.6) + 20 * Math.sin(gi * 1.37),
    });
  }
const CTRL: Pt[] = [{ x: -300, y: NODE_PTS[0]!.y }, ...NODE_PTS, { x: WORLD_W + 300, y: NODE_PTS[NODE_PTS.length - 1]!.y }];
const RS: Pt[] = []; // road samples
const RL: number[] = []; // cumulative length
for (let i = 0; i < CTRL.length - 1; i++) {
  const p0 = CTRL[Math.max(0, i - 1)]!;
  const p1 = CTRL[i]!;
  const p2 = CTRL[i + 1]!;
  const p3 = CTRL[Math.min(CTRL.length - 1, i + 2)]!;
  for (let k = 0; k < 14; k++) {
    const t = k / 14;
    const t2 = t * t;
    const t3 = t2 * t;
    RS.push({
      x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    });
  }
}
RS.push(CTRL[CTRL.length - 1]!);
RL.push(0);
for (let i = 1; i < RS.length; i++) RL.push(RL[i - 1]! + Math.hypot(RS[i]!.x - RS[i - 1]!.x, RS[i]!.y - RS[i - 1]!.y));

function roadAtGlobal(d: number): Pt & { a: number } {
  d = Math.max(0, Math.min(RL[RL.length - 1]!, d));
  let lo = 0;
  let hi = RL.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (RL[m]! < d) lo = m;
    else hi = m;
  }
  const t = (d - RL[lo]!) / Math.max(1e-6, RL[hi]! - RL[lo]!);
  const a = RS[lo]!;
  const b = RS[hi]!;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
}
/** index of the first road sample at or right of world x */
function sampleAtX(x: number): number {
  let lo = 0;
  let hi = RS.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (RS[m]!.x < x) lo = m;
    else hi = m;
  }
  return hi;
}
const NODE_D = NODE_PTS.map((n) => RL[sampleAtX(n.x)]!);

// ---------------------------------------------------------------- colour helpers
const rgbCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let c = rgbCache.get(hex);
  if (!c) {
    const h = hex.replace('#', '');
    const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    c = [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
    rgbCache.set(hex, c);
  }
  return c;
}
function mix(a: string, b: string, u: number): string {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const A = rgb(a);
  const B = rgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * u)},${Math.round(A[1] + (B[1] - A[1]) * u)},${Math.round(A[2] + (B[2] - A[2]) * u)})`;
}
const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
/** For a camera centre in world x: the two towns to blend and how far between them. */
function blendAt(cx: number): [number, number, number] {
  const pos = cx / TW - 0.5;
  const a = Math.max(0, Math.min(NT - 1, Math.floor(pos)));
  const b = Math.min(NT - 1, a + 1);
  const u = pos < 0 ? 0 : smooth((pos - Math.floor(pos) - 0.3) / 0.4);
  return [a, b, u];
}

// ---------------------------------------------------------------- particles
interface Particle extends ParticleInit {
  life: number;
}

// ---------------------------------------------------------------- per-town context
class TownCtx implements TownApi {
  readonly rnd;
  readonly nodes: Pt[];
  readonly roadLength: number;
  readonly ox: number;
  private d0: number;
  private s0: number;
  private s1: number;
  private reserved: { x: number; y: number; r: number }[] = [];
  ready = false;

  constructor(
    readonly index: number,
    private engine: JourneyScreen,
  ) {
    this.rnd = mulberry32(0x7a3e + index * 7919);
    this.ox = index * TW;
    this.nodes = NODE_PTS.slice(index * NODES_PER_TOWN, (index + 1) * NODES_PER_TOWN).map((p) => ({ x: p.x - this.ox, y: p.y }));
    const i0 = sampleAtX(this.ox);
    const i1 = sampleAtX(this.ox + TW);
    this.d0 = RL[i0]!;
    this.roadLength = RL[i1]! - this.d0;
    this.s0 = sampleAtX(this.ox - 80);
    this.s1 = sampleAtX(this.ox + TW + 80);
  }
  get wind(): number {
    return this.engine.wind;
  }
  roadAt(d: number): Pt & { a: number } {
    const p = roadAtGlobal(this.d0 + Math.max(0, Math.min(this.roadLength, d)));
    return { x: p.x - this.ox, y: p.y, a: p.a };
  }
  distToRoad(x: number, y: number): number {
    let m = Infinity;
    const wx = x + this.ox;
    for (let i = this.s0; i <= this.s1; i++) {
      const p = RS[i]!;
      const dx = p.x - wx;
      if (dx > m || -dx > m) continue;
      const d = Math.hypot(dx, p.y - y);
      if (d < m) m = d;
    }
    return m;
  }
  reserve(x: number, y: number, r: number): void {
    this.reserved.push({ x, y, r });
  }
  isFree(x: number, y: number, margin = 48): boolean {
    if (y < HORIZON + 14 || y > WH - 4 || x < 12 || x > TW - 12) return false;
    if (this.distToRoad(x, y) < margin) return false;
    for (const n of this.nodes) if (Math.hypot(n.x - x, n.y - y) < 50) return false;
    for (const r of this.reserved) if (Math.hypot(r.x - x, r.y - y) < r.r) return false;
    return true;
  }
  scatter(n: number, minGap: number, yMin = HORIZON + 40, yMax = WH - 12): Pt[] {
    const out: Pt[] = [];
    for (let tries = 0; tries < n * 60 && out.length < n; tries++) {
      const x = 20 + this.rnd.next() * (TW - 40);
      const y = yMin + this.rnd.next() * (yMax - yMin);
      if (!this.isFree(x, y)) continue;
      if (out.some((p) => Math.hypot(p.x - x, p.y - y) < minGap)) continue;
      out.push({ x, y });
    }
    for (const p of out) this.reserve(p.x, p.y, minGap * 0.5);
    return out.sort((a, b) => a.y - b.y);
  }
  place(r: number, xMin = r * 0.6, xMax = TW - r * 0.6, yMin = HORIZON + 50, yMax = WH - 30): Pt {
    let best: Pt = { x: (xMin + xMax) / 2, y: (yMin + yMax) / 2 };
    let bestC = -Infinity;
    for (let i = 0; i < 500; i++) {
      const x = xMin + this.rnd.next() * (xMax - xMin);
      const y = yMin + this.rnd.next() * (yMax - yMin);
      let c = this.distToRoad(x, y);
      for (const n of this.nodes) c = Math.min(c, Math.hypot(n.x - x, n.y - y));
      for (const q of this.reserved) c = Math.min(c, Math.hypot(q.x - x, q.y - y) - q.r);
      if (c > bestC) {
        bestC = c;
        best = { x, y };
        if (c >= r) break;
      }
    }
    this.reserve(best.x, best.y, r);
    return best;
  }
  emit(p: ParticleInit): void {
    this.engine.emit({ ...p, x: p.x + this.ox });
  }
}

// ---------------------------------------------------------------- focus handoff
let focusNext: { level: number; unlocked: boolean } | null = null;
/** Ask the next journey map to select a level; with unlocked, it plays the unlock animation into it. */
export function journeyFocus(level: number, unlocked = false): void {
  focusNext = { level: Math.max(1, Math.min(LEVEL_COUNT, level)), unlocked };
}

// ---------------------------------------------------------------- screen
const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

interface Peak {
  x: number;
  w: number;
  h: number;
}

export class JourneyScreen {
  readonly root: HTMLElement;
  wind = 0;
  private canvas: HTMLCanvasElement;
  private g: G;
  private skyG: G;
  private skyW = 1;
  private raf = 0;
  private last = 0;
  private t = 0;
  private dpr = 1;
  private vw = 0;
  private vh = 0;
  private s = 1; // world to CSS px
  private offY = 0; // CSS px of extra sky above the world
  private camX = 0;
  private vel = 0;
  private glideTo: number | null = null;
  private drag: { x: number; camX: number; lastX: number; lastT: number; moved: number; id: number } | null = null;
  private ctx: TownCtx[];
  private particles: Particle[] = [];
  private flakes: { x: number; y: number; r: number; sp: number; ph: number; depth: number }[] = [];
  private peaks: [Peak[], Peak[]];
  private stars: Record<string, number>;
  private open: number;
  private bannerTown = -1;
  /** selected level shown in the sidebar */
  private sel = 1;
  /** the open level as currently drawn (lags behind this.open during the unlock animation) */
  private shownOpen = 1;
  private unlock: { from: number; to: number; t0: number; done: boolean } | null = null;
  private popAt = -10;
  private veilFade = new Map<number, number>();
  private side!: HTMLElement;
  private offQuality: () => void = () => {};
  private banner: HTMLElement;
  private pips: HTMLElement[] = [];
  private ro: ResizeObserver;
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') this.glide(this.camX + this.viewW() * 0.8);
    else if (e.key === 'ArrowLeft') this.glide(this.camX - this.viewW() * 0.8);
  };

  constructor() {
    const lv = loadLevels();
    this.stars = lv.stars;
    this.open = unlockedUpTo(lv);
    this.shownOpen = this.open;
    this.sel = this.open;
    const f = focusNext;
    focusNext = null;
    if (f) {
      this.sel = Math.min(f.level, this.open);
      if (f.unlocked && f.level === this.open && f.level > 1) {
        this.shownOpen = f.level - 1;
        this.unlock = { from: f.level - 1, to: f.level, t0: -1, done: false };
      }
    }
    this.root = el(`<main class="jr">
      <canvas class="jr__canvas" aria-label="Level map. Drag or use the arrows to travel, tap a level to play."></canvas>
      <div class="jr__top">
        <div class="jr__title"><b>The Journey</b><small>${clearedCount(lv)} / ${LEVEL_COUNT} cleared · ★ ${totalStars(lv)} / ${LEVEL_COUNT * 3}</small></div>
      </div>
      <div class="jr__banner"></div>
      <div class="jr__pips"></div>
      <button class="jr__arrow jr__arrow--l" aria-label="Previous town">‹</button>
      <button class="jr__arrow jr__arrow--r" aria-label="Next town">›</button>
      <aside class="jr__side" aria-live="polite"></aside>
    </main>`);
    this.root.querySelector('.jr__top')!.prepend(chipButton('‹ Home', nav.home));
    this.banner = this.root.querySelector('.jr__banner')!;
    const pipBox = this.root.querySelector('.jr__pips')!;
    TOWNS.forEach((town, ti) => {
      const locked = firstLevelOf(ti) > this.open;
      const done = this.townCleared(ti);
      const pip = el(`<button class="jr__pip ${locked ? 'is-locked' : ''} ${done ? 'is-done' : ''}" aria-label="${town.name}${locked ? ', locked' : ''}"><span>${town.emoji}</span></button>`);
      pip.style.setProperty('--tc', town.color);
      pip.addEventListener('click', () => {
        sfx.tap();
        this.glide(ti * TW + TW / 2 - this.viewW() / 2);
      });
      pipBox.appendChild(pip);
      this.pips.push(pip);
    });
    this.root.querySelector('.jr__arrow--l')!.addEventListener('click', () => this.stepTown(-1));
    this.root.querySelector('.jr__arrow--r')!.addEventListener('click', () => this.stepTown(1));
    this.side = this.root.querySelector('.jr__side')!;
    this.renderSide();

    this.canvas = this.root.querySelector('canvas')!;
    this.g = this.canvas.getContext('2d', { alpha: false })!;
    // sky layers draw through this wrapper, so any globalAlpha a town sets is scaled by its fade
    const real = this.g;
    const bound = new Map<PropertyKey, unknown>();
    this.skyG = new Proxy(real, {
      get: (tg, k) => {
        if (k === 'globalAlpha') return tg.globalAlpha / Math.max(1e-3, this.skyW);
        const v = Reflect.get(tg, k, tg) as unknown;
        if (typeof v !== 'function') return v;
        let b = bound.get(k);
        if (!b) bound.set(k, (b = (v as (...a: unknown[]) => unknown).bind(tg)));
        return b;
      },
      set: (tg, k, v) => {
        if (k === 'globalAlpha') tg.globalAlpha = (v as number) * this.skyW;
        else Reflect.set(tg, k, v, tg);
        return true;
      },
    });
    this.ctx = Array.from({ length: NT }, (_, i) => new TownCtx(i, this));

    const pr = mulberry32(99173);
    const mk = (f: number, gap: number, hmin: number, hmax: number): Peak[] => {
      const out: Peak[] = [];
      for (let x = -200; x < WORLD_W * f + 3000; x += gap * (0.6 + pr.next() * 0.8)) out.push({ x, w: gap * (0.9 + pr.next() * 0.9), h: hmin + pr.next() * (hmax - hmin) });
      return out;
    };
    this.peaks = [mk(0.3, 170, 90, 175), mk(0.55, 150, 55, 120)];
    for (let i = 0; i < 170; i++) {
      const depth = i % 3;
      this.flakes.push({ x: pr.next(), y: pr.next(), r: [1, 1.7, 2.6][depth]!, sp: [18, 34, 58][depth]!, ph: pr.next() * TAU, depth });
    }

    this.bindInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.offQuality = onQuality(() => this.resize());
    this.ro.observe(this.root);
    addEventListener('keydown', this.onKey);

    requestAnimationFrame(() => {
      this.resize();
      if (this.unlock) {
        const a = NODE_PTS[this.unlock.from - 1]!.x;
        const b = NODE_PTS[this.unlock.to - 1]!.x;
        this.camX = this.clampCam(this.focusCam((a + b) / 2));
      } else {
        const target = this.focusCam(NODE_PTS[this.sel - 1]!.x);
        this.camX = this.clampCam(target - Math.min(600, this.viewW() * 0.4));
        this.glide(target);
      }
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    });
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.offQuality();
    removeEventListener('keydown', this.onKey);
  }

  emit(p: ParticleInit): void {
    if (this.particles.length >= (isLowFx() ? 220 : MAX_PARTICLES)) return;
    this.particles.push({ ...p, life: 0 });
  }

  // ---------------------------------------------------------------- layout and camera
  private viewW(): number {
    return this.vw / this.s;
  }
  private clampCam(x: number): number {
    return Math.max(0, Math.min(WORLD_W - this.viewW(), x));
  }
  private glide(x: number): void {
    this.glideTo = this.clampCam(x);
    this.vel = 0;
  }
  private stepTown(dir: number): void {
    sfx.tap();
    const cx = this.camX + this.viewW() / 2;
    const ti = Math.max(0, Math.min(NT - 1, Math.round((cx - TW / 2) / TW) + dir));
    this.glide(ti * TW + TW / 2 - this.viewW() / 2);
  }
  private resize(): void {
    const top = (document.querySelector('.topbar') as HTMLElement | null)?.getBoundingClientRect().bottom ?? 0;
    this.root.style.top = `${Math.max(0, Math.round(top))}px`;
    const r = this.root.getBoundingClientRect();
    this.vw = Math.max(1, r.width);
    this.vh = Math.max(1, r.height);
    // about one town across: zoom until the ground fills the height, but never past 80% of a town
    const vh = this.vh - this.bottomReserve();
    let s = Math.max(this.vw / TW, Math.min(vh / WH, this.vw / (TW * 0.8)));
    if (WH * s > vh) s = vh / WH;
    // phones in portrait: zoom in so the land fills most of the height instead of a thin strip
    if (this.vw < 700) s = Math.min((vh * 0.84) / WH, 1.05);
    else if (s < 0.62) s = Math.min(0.62, vh / WH);
    this.s = s;
    this.offY = Math.max(0, vh - WH * s);
    this.dpr = isLowFx() ? 0.85 : Math.min(window.devicePixelRatio || 1, this.vw > 1400 ? 1.25 : 1.6);
    this.canvas.width = Math.round(this.vw * this.dpr);
    this.canvas.height = Math.round(this.vh * this.dpr);
    this.camX = this.clampCam(this.camX);
  }

  // ---------------------------------------------------------------- input
  private bindInput(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, camX: this.camX, lastX: e.clientX, lastT: performance.now(), moved: 0, id: e.pointerId };
      this.vel = 0;
      this.glideTo = null;
    });
    c.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      d.moved = Math.max(d.moved, Math.abs(e.clientX - d.x));
      this.camX = this.clampCam(d.camX - (e.clientX - d.x) / this.s);
      const now = performance.now();
      const dt = Math.max(1, now - d.lastT);
      this.vel = (-(e.clientX - d.lastX) / this.s / dt) * 1000;
      d.lastX = e.clientX;
      d.lastT = now;
    });
    const end = (e: PointerEvent) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      if (performance.now() - d.lastT > 90) this.vel = 0;
      if (d.moved < 7) {
        this.vel = 0;
        this.tap(e.clientX, e.clientY);
      }
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.glideTo = null;
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        this.camX = this.clampCam(this.camX + (d * 1.2) / this.s);
        this.vel = 0;
      },
      { passive: false },
    );
    c.addEventListener('pointermove', (e) => {
      if (this.drag) return;
      c.style.cursor = this.hit(e.clientX, e.clientY) !== null ? 'pointer' : 'grab';
    });
  }
  private hit(cx: number, cy: number): number | null {
    const r = this.canvas.getBoundingClientRect();
    const wx = this.camX + (cx - r.left) / this.s;
    const wy = (cy - r.top - this.offY) / this.s;
    let best: number | null = null;
    let bd = 40;
    const i0 = Math.max(0, Math.floor((wx - 200) / (TW / NODES_PER_TOWN)) - 2);
    for (let i = i0; i < Math.min(LEVEL_COUNT, i0 + 8); i++) {
      const n = NODE_PTS[i]!;
      const d = Math.hypot(n.x - wx, n.y - 8 - wy);
      if (d < bd) {
        bd = d;
        best = i + 1;
      }
    }
    return best;
  }
  private tap(cx: number, cy: number): void {
    const L = this.hit(cx, cy);
    if (L === null) return;
    if (L > this.open) {
      sfx.invalid();
      toast(`Clear level ${this.open} to unlock more`);
      return;
    }
    if (L === this.sel && !this.unlock) return this.play();
    this.select(L);
  }

  // ---------------------------------------------------------------- selection and sidebar
  private isMobile(): boolean {
    return this.vw < 700;
  }
  private bottomReserve(): number {
    return this.isMobile() ? 132 : 0;
  }
  /** CSS px of the map covered by the sidebar on the right */
  private sideCover(): number {
    return this.isMobile() ? 0 : 330;
  }
  /** camera x that puts world x in the middle of the uncovered part of the screen */
  private focusCam(x: number): number {
    return x - (this.vw - this.sideCover()) / 2 / this.s;
  }
  private select(L: number, glide = true): void {
    if (L < 1 || L > this.open) return;
    sfx.tap();
    this.sel = L;
    this.renderSide();
    if (glide) {
      const x = NODE_PTS[L - 1]!.x;
      const left = this.camX + 80 / this.s;
      const right = this.camX + (this.vw - this.sideCover() - 80) / this.s;
      if (x < left || x > right) this.glide(this.focusCam(x));
    }
  }
  private play(): void {
    if (this.sel > this.open) return;
    sfx.tap();
    nav.level(this.sel);
  }
  private renderSide(): void {
    const L = this.sel;
    const ti = townIndex(L);
    const town = TOWNS[ti]!;
    const step = stepInTown(L);
    const st = this.stars[String(L)] ?? 0;
    const locked = L > this.shownOpen;
    const p = getLevel(L);
    const inProgress = !st && !!loadGameKey(`L2-${L}`)?.attempts.length;
    const finale = step === LEVELS_PER_TOWN;
    const status = locked ? 'Unlocking…' : st ? `Best: ${st} star${st === 1 ? '' : 's'}` : inProgress ? 'In progress' : 'Not cleared yet';
    this.side.style.setProperty('--tc', town.color);
    this.side.innerHTML = `
      <div class="jr__side-town"><span>${town.emoji}</span><small>Town ${ti + 1} · ${step} of ${LEVELS_PER_TOWN}</small></div>
      <div class="jr__side-head">
        <button class="jr__side-step" data-step="-1" aria-label="Previous level" ${L <= 1 ? 'disabled' : ''}>‹</button>
        <div class="jr__side-level"><small>${finale ? 'Town finale' : 'Level'}</small><b>${L}</b></div>
        <button class="jr__side-step" data-step="1" aria-label="Next level" ${L >= this.open ? 'disabled' : ''}>›</button>
      </div>
      <div class="jr__side-stars">${starsHtml(st)}</div>
      <p class="jr__side-status"></p>
      <ul class="jr__side-facts">
        <li><b>${p.board.size}×${p.board.size}</b><span>ice</span></li>
        <li><b>${p.k}</b><span>hidden fire${p.k === 1 ? '' : 's'}</span></li>
        <li><b>${p.hours}h</b><span>burn</span></li>
      </ul>
      <button class="btn btn-primary jr__play" ${locked ? 'disabled' : ''}>${ICON.play}<span>${st ? 'Play again' : inProgress ? 'Continue' : 'Play'}</span></button>`;
    this.side.querySelector('.jr__side-status')!.textContent = `${town.name} · ${status}`;
    this.side.querySelector('.jr__play')!.addEventListener('click', () => this.play());
    this.side.querySelectorAll<HTMLButtonElement>('.jr__side-step').forEach((b) => b.addEventListener('click', () => this.select(this.sel + Number(b.dataset.step))));
  }
  private townCleared(ti: number): boolean {
    const first = firstLevelOf(ti);
    for (let L = first; L < first + LEVELS_PER_TOWN; L++) if (!this.stars[String(L)]) return false;
    return true;
  }

  // ---------------------------------------------------------------- frame
  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.t += dt;
    const t = this.t;
    this.wind = Math.sin(t * 0.13) * 0.6 + Math.sin(t * 0.37 + 1) * 0.3;
    this.stepUnlock(t);

    // camera
    if (this.glideTo !== null) {
      const d = this.glideTo - this.camX;
      this.camX += d * Math.min(1, dt * 3.2);
      if (Math.abs(d) < 0.5) this.glideTo = null;
    } else if (!this.drag && Math.abs(this.vel) > 1) {
      this.camX = this.clampCam(this.camX + this.vel * dt);
      this.vel *= Math.pow(0.04, dt);
      if (this.camX <= 0 || this.camX >= WORLD_W - this.viewW()) this.vel = 0;
    }
    const vwW = this.viewW();
    const cx = this.camX + vwW / 2;
    const tiA = Math.max(0, Math.floor((this.camX - 250) / TW));
    const tiB = Math.min(NT - 1, Math.floor((this.camX + vwW + 250) / TW));
    for (let ti = tiA; ti <= tiB; ti++) {
      const c = this.ctx[ti]!;
      if (!c.ready) {
        SCENES[ti]!.init(c);
        c.ready = true;
      }
      SCENES[ti]!.update?.(t, dt, c);
    }

    // particles
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]!;
      p.life += dt;
      if (p.life >= p.max) {
        ps[i] = ps[ps.length - 1]!;
        ps.pop();
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r = Math.max(0.2, p.r + p.grow * dt);
    }

    this.draw(t, cx, tiA, tiB);
    this.updateBanner(cx);
  };

  /** After a win: the progress light runs to the next level, its lock shatters and it becomes the one to play. */
  private stepUnlock(t: number): void {
    const u = this.unlock;
    if (!u) return;
    if (u.t0 < 0) u.t0 = t + 0.45;
    const e = t - u.t0;
    if (!u.done && e >= 1.1) {
      u.done = true;
      this.shownOpen = u.to;
      this.popAt = t;
      const n = NODE_PTS[u.to - 1]!;
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * TAU;
        const sp = 90 + Math.random() * 140;
        this.emit({ x: n.x, y: n.y - 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, max: 0.7 + Math.random() * 0.5, r: 2 + Math.random() * 2.5, grow: -2, color: i % 3 ? '210,240,255' : '255,214,102', g: 260, kind: i % 3 ? 'flake' : 'glow' });
      }
      const tiTo = townIndex(u.to);
      if (tiTo !== townIndex(u.from)) this.veilFade.set(tiTo, t);
      sfx.levelUp();
      this.sel = u.to;
      this.renderSide();
      this.side.animate([{ transform: 'scale(.96)', filter: 'brightness(1.4)' }, { transform: 'none', filter: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      this.side.querySelector('.jr__play')?.classList.add('is-ready');
      this.bannerTown = -1;
    }
    if (e >= 1.8) this.unlock = null;
  }

  private updateBanner(cx: number): void {
    const ti = Math.max(0, Math.min(NT - 1, Math.floor(cx / TW)));
    if (ti === this.bannerTown) return;
    this.bannerTown = ti;
    const town = TOWNS[ti]!;
    const first = firstLevelOf(ti);
    let st = 0;
    let cl = 0;
    for (let L = first; L < first + LEVELS_PER_TOWN; L++) {
      const s = this.stars[String(L)] ?? 0;
      st += s;
      if (s) cl++;
    }
    const locked = first > this.shownOpen;
    this.banner.style.setProperty('--tc', town.color);
    this.banner.innerHTML = `<span class="jr__emoji">${town.emoji}</span><div><small>Town ${ti + 1} · Levels ${first}–${first + LEVELS_PER_TOWN - 1}</small><b></b><p></p></div><span class="jr__count">${locked ? '🔒' : `★ ${st}<i>/${LEVELS_PER_TOWN * 3}</i>`}</span>`;
    this.banner.querySelector('b')!.textContent = town.name;
    this.banner.querySelector('p')!.textContent = locked ? `Clear ${TOWNS[ti - 1]?.name ?? 'the last town'} to travel here` : `${cl} of ${LEVELS_PER_TOWN} cleared · ${town.tagline}`;
    this.banner.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    this.pips.forEach((p, i) => p.classList.toggle('is-here', i === ti));
  }

  // ---------------------------------------------------------------- drawing
  private worldTf(ox = 0, parallax = 1): void {
    const k = this.s * this.dpr;
    this.g.setTransform(k, 0, 0, k, (ox - this.camX * parallax) * k, this.offY * this.dpr);
  }

  private draw(t: number, cx: number, tiA: number, tiB: number): void {
    const g = this.g;
    const dpr = this.dpr;
    const W = this.vw;
    const H = this.vh;
    const vwW = this.viewW();
    const [ba, bb, bu] = blendAt(cx);
    const A = SCENES[ba]!;
    const B = SCENES[bb]!;
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    // sky (screen space)
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const horizonY = this.offY + HORIZON * this.s;
    const sky = g.createLinearGradient(0, 0, 0, horizonY + 40);
    sky.addColorStop(0, mix(A.sky[0], B.sky[0], bu));
    sky.addColorStop(0.55, mix(A.sky[1], B.sky[1], bu));
    sky.addColorStop(1, mix(A.sky[2], B.sky[2], bu));
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // sun or moon
    const cel = (kind: TownScene['celestial'], a: number) => {
      if (kind === 'none' || a <= 0.02) return;
      const x = W * 0.78;
      const y = Math.max(40, horizonY * 0.32);
      g.globalAlpha = a;
      if (kind === 'sun') {
        const rg = g.createRadialGradient(x, y, 10, x, y, 120);
        rg.addColorStop(0, 'rgba(255,240,190,.75)');
        rg.addColorStop(1, 'rgba(255,240,190,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, 120, 0, TAU);
        g.fill();
        g.save();
        g.translate(x, y);
        g.rotate(t * 0.08);
        g.fillStyle = 'rgba(255,245,200,.22)';
        for (let i = 0; i < 12; i++) {
          g.rotate(TAU / 12);
          g.beginPath();
          g.moveTo(-6, 34);
          g.lineTo(6, 34);
          g.lineTo(0, 88 + Math.sin(t * 2 + i) * 8);
          g.fill();
        }
        g.restore();
        g.fillStyle = '#fff6cf';
        g.beginPath();
        g.arc(x, y, 30, 0, TAU);
        g.fill();
      } else {
        const rg = g.createRadialGradient(x, y, 8, x, y, 90);
        rg.addColorStop(0, 'rgba(220,235,255,.5)');
        rg.addColorStop(1, 'rgba(220,235,255,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, 90, 0, TAU);
        g.fill();
        g.fillStyle = '#f1f6ff';
        g.beginPath();
        g.arc(x, y, 24, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(180,195,230,.5)';
        g.beginPath();
        g.arc(x - 7, y - 5, 5, 0, TAU);
        g.arc(x + 8, y + 6, 3.5, 0, TAU);
        g.fill();
        // twinkling stars
        for (let i = 0; i < 40; i++) {
          const sx = (((i * 97) % 100) / 100) * W;
          const sy = (((i * 53) % 100) / 100) * horizonY * 0.85;
          sparkle(g, sx, sy, 1.6 + (i % 3) * 0.6, (0.4 + Math.sin(t * 2 + i) * 0.4) * a, '255,255,255');
        }
      }
      g.globalAlpha = 1;
    };
    if (A.celestial === B.celestial) cel(A.celestial, 1);
    else {
      cel(A.celestial, 1 - bu);
      cel(B.celestial, bu);
    }

    // mountains (parallax, world y)
    const ranges: [number, 'far' | 'mid', number][] = [
      [0.3, 'far', 0],
      [0.55, 'mid', 1],
    ];
    for (const [f, key, li] of ranges) {
      this.worldTf(0, f);
      const left = this.camX * f - 200;
      const right = left + vwW + 400;
      for (const p of this.peaks[li]!) {
        if (p.x + p.w < left || p.x - p.w > right) continue;
        const centre = (p.x - vwW / 2) / f + vwW / 2;
        const [pa, pb, pu] = blendAt(centre);
        const m = SCENES[pa]!.mountains;
        const n = SCENES[pb]!.mountains;
        const lit = mix(m[key][0], n[key][0], pu);
        const shade = mix(m[key][1], n[key][1], pu);
        const cap = mix(m.cap, n.cap, pu);
        const base = HORIZON + (li ? 22 : 12);
        const top = base - p.h;
        g.fillStyle = lit;
        g.beginPath();
        g.moveTo(p.x - p.w, base);
        g.lineTo(p.x, top);
        g.lineTo(p.x, base);
        g.fill();
        g.fillStyle = shade;
        g.beginPath();
        g.moveTo(p.x, top);
        g.lineTo(p.x + p.w, base);
        g.lineTo(p.x, base);
        g.fill();
        const ch = p.h * 0.28;
        const cw = (p.w * ch) / p.h;
        g.fillStyle = cap;
        g.beginPath();
        g.moveTo(p.x - cw, top + ch);
        g.lineTo(p.x, top);
        g.lineTo(p.x + cw, top + ch);
        g.lineTo(p.x + cw * 0.4, top + ch * 0.75);
        g.lineTo(p.x, top + ch * 1.05);
        g.lineTo(p.x - cw * 0.45, top + ch * 0.7);
        g.fill();
      }
    }

    // town sky layers (slower parallax, anchored to each town's centre)
    for (let ti = tiA; ti <= tiB; ti++) {
      const sc = SCENES[ti]!;
      if (!sc.drawSky) continue;
      const k = this.s * this.dpr;
      const ox = ti * TW - this.camX + (cx - (ti * TW + TW / 2)) * 0.3;
      // a town's sky belongs to that town: fade it out as the camera leaves and clip it near its width
      const w = smooth((0.95 - Math.abs(cx - (ti * TW + TW / 2)) / TW) / 0.35);
      if (w <= 0.01) continue;
      g.setTransform(k, 0, 0, k, ox * k, this.offY * dpr);
      g.save();
      g.beginPath();
      g.rect(-200, -2000, TW + 400, HORIZON + 2040);
      g.clip();
      this.skyW = w;
      g.globalAlpha = w;
      sc.drawSky(this.skyG, t, this.ctx[ti]!);
      g.restore();
    }

    // ground per town, with blended seams
    const groundTop = HORIZON;
    const groundH = WH - HORIZON + 400;
    this.worldTf();
    for (let ti = tiA; ti <= tiB; ti++) {
      const sc = SCENES[ti]!;
      const gr = g.createLinearGradient(0, groundTop, 0, WH);
      gr.addColorStop(0, sc.ground[0]);
      gr.addColorStop(1, sc.ground[1]);
      g.fillStyle = gr;
      g.fillRect(ti * TW - 1, groundTop, TW + 2, groundH);
    }
    for (let ti = Math.max(1, tiA); ti <= tiB + 1 && ti < NT; ti++) {
      const bx = ti * TW;
      const L = SCENES[ti - 1]!.ground;
      const R = SCENES[ti]!.ground;
      const SL = 12;
      const span = 360;
      for (let i = 0; i < SL; i++) {
        const u = (i + 0.5) / SL;
        const gr = g.createLinearGradient(0, groundTop, 0, WH);
        gr.addColorStop(0, mix(L[0], R[0], smooth(u)));
        gr.addColorStop(1, mix(L[1], R[1], smooth(u)));
        g.fillStyle = gr;
        g.fillRect(bx - span / 2 + (i * span) / SL - 0.5, groundTop, span / SL + 1, groundH);
      }
    }
    // soft horizon haze
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(this.camX - 10, groundTop, vwW + 20, 3);

    // ground features
    for (let ti = tiA; ti <= tiB; ti++) {
      const sc = SCENES[ti]!;
      if (!sc.drawGround) continue;
      this.worldTf(ti * TW);
      g.save();
      sc.drawGround(g, t, this.ctx[ti]!);
      g.restore();
    }

    // road
    this.drawRoad(t, tiA, tiB);

    // actors, depth sorted across visible towns
    const list: { d: Drawable; ti: number }[] = [];
    for (let ti = tiA; ti <= tiB; ti++) for (const d of SCENES[ti]!.actors(t, this.ctx[ti]!)) list.push({ d, ti });
    list.sort((a, b) => a.d.y - b.d.y);
    for (const { d, ti } of list) {
      this.worldTf(ti * TW);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      d.draw(g);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    // particles
    this.worldTf();
    for (const p of this.particles) {
      if (p.x < this.camX - 40 || p.x > this.camX + vwW + 40) continue;
      const u = p.life / p.max;
      let a: number;
      if (p.kind === 'smoke') a = Math.sin(Math.PI * u) * 0.55;
      else a = 1 - u;
      g.globalCompositeOperation = p.kind === 'glow' ? 'lighter' : 'source-over';
      g.fillStyle = `rgba(${p.color},${a.toFixed(2)})`;
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';

    // front layer
    for (let ti = tiA; ti <= tiB; ti++) {
      const sc = SCENES[ti]!;
      if (!sc.drawFront) continue;
      this.worldTf(ti * TW);
      g.save();
      sc.drawFront(g, t, this.ctx[ti]!);
      g.restore();
    }

    // nodes
    this.worldTf();
    const iA = Math.max(0, tiA * NODES_PER_TOWN);
    const iB = Math.min(LEVEL_COUNT - 1, (tiB + 1) * NODES_PER_TOWN - 1);
    for (let i = iA; i <= iB; i++) this.drawNode(i, t);

    // locked town veils
    for (let ti = tiA; ti <= tiB; ti++) {
      // unlocked towns have no veil, except while one fades out right after being unlocked
      let va = 1;
      if (firstLevelOf(ti) <= this.shownOpen) {
        const fadeAt = this.veilFade.get(ti);
        if (fadeAt === undefined) continue;
        va = 1 - Math.min(1, (t - fadeAt) / 0.9);
        if (va <= 0) continue;
      }
      this.worldTf();
      g.globalAlpha = va;
      const x0 = ti * TW;
      const gr = g.createLinearGradient(x0 - 120, 0, x0 + 160, 0);
      gr.addColorStop(0, 'rgba(232,244,255,0)');
      gr.addColorStop(1, 'rgba(232,244,255,.5)');
      g.fillStyle = gr;
      g.fillRect(x0 - 120, -this.offY / this.s, TW + 120, WH + this.offY / this.s + 10);
      const bx = x0 + TW / 2;
      const by = HORIZON - 70 + Math.sin(t * 1.5) * 4;
      g.fillStyle = 'rgba(20,40,70,.78)';
      g.beginPath();
      g.roundRect(bx - 190, by - 30, 380, 60, 30);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `700 22px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`🔒  Clear ${TOWNS[ti - 1]?.name ?? ''} to travel here`, bx, by + 1);
      g.globalAlpha = 1;
    }

    // falling snow (screen space)
    const [sa, sb, su] = blendAt(cx);
    const amount = SCENES[sa]!.snow * (1 - su) + SCENES[sb]!.snow * su;
    const n = Math.round(this.flakes.length * amount * (isLowFx() ? 0.35 : 1));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const f = this.flakes[i]!;
      const par = [0.25, 0.55, 1][f.depth]!;
      const y = (f.y * H + t * f.sp) % (H + 10);
      let x = (f.x * W - this.camX * this.s * par * 0.5 + Math.sin(t * 0.8 + f.ph) * 14 + this.wind * t * 6 * (f.depth + 1)) % W;
      if (x < 0) x += W;
      g.moveTo(x + f.r, y);
      g.arc(x, y, f.r, 0, TAU);
    }
    g.fill();
  }

  private drawRoad(t: number, tiA: number, tiB: number): void {
    const g = this.g;
    const vwW = this.viewW();
    const i0 = Math.max(0, sampleAtX(this.camX - 60) - 2);
    const i1 = Math.min(RS.length - 1, sampleAtX(this.camX + vwW + 60) + 2);
    const path = (from: number, to: number) => {
      g.beginPath();
      for (let i = from; i <= to; i++) {
        const p = RS[i]!;
        if (i === from) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      }
    };
    this.worldTf();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let ti = tiA; ti <= tiB; ti++) {
      const r = SCENES[ti]!.road;
      g.save();
      g.beginPath();
      g.rect(ti * TW, 0, TW, WH + 10);
      g.clip();
      path(i0, i1);
      g.strokeStyle = 'rgba(30,60,100,.18)';
      g.lineWidth = 44;
      g.save();
      g.translate(0, 5);
      g.stroke();
      g.restore();
      g.strokeStyle = r.edge;
      g.lineWidth = 40;
      g.stroke();
      g.strokeStyle = r.fill;
      g.lineWidth = 30;
      g.stroke();
      g.strokeStyle = r.dash;
      g.lineWidth = 3;
      g.setLineDash([12, 16]);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }
    // progress light from level 1 to the next open level
    let dProg = NODE_D[Math.min(this.shownOpen, LEVEL_COUNT) - 1]!;
    const u = this.unlock;
    let head = false;
    if (u && !u.done) {
      const k = Math.max(0, Math.min(1, (t - Math.max(0, u.t0)) / 1.1));
      const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      dProg = NODE_D[u.from - 1]! + (NODE_D[u.to - 1]! - NODE_D[u.from - 1]!) * (u.t0 < 0 ? 0 : ease);
      head = u.t0 >= 0;
    }
    if (dProg > 0) {
      let j1 = i1;
      while (j1 > i0 && RL[j1]! > dProg) j1--;
      if (j1 > i0) {
        path(i0, j1);
        g.strokeStyle = 'rgba(255,214,102,.35)';
        g.lineWidth = 16;
        g.stroke();
        g.strokeStyle = '#ffd666';
        g.lineWidth = 5;
        g.setLineDash([2, 18]);
        g.lineDashOffset = -t * 40;
        g.stroke();
        g.setLineDash([]);
        g.lineDashOffset = 0;
      }
      if (head) {
        const hp = roadAtGlobal(dProg);
        const rg = g.createRadialGradient(hp.x, hp.y, 1, hp.x, hp.y, 30);
        rg.addColorStop(0, 'rgba(255,240,180,.95)');
        rg.addColorStop(1, 'rgba(255,214,102,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(hp.x, hp.y, 30, 0, TAU);
        g.fill();
        sparkle(g, hp.x, hp.y, 7, 1, '255,255,255');
      }
    }
  }

  private drawNode(i: number, t: number): void {
    const g = this.g;
    const L = i + 1;
    const p = NODE_PTS[i]!;
    const ti = Math.floor(i / NODES_PER_TOWN);
    const town = TOWNS[ti]!;
    const s = this.stars[String(L)] ?? 0;
    const locked = L > this.shownOpen;
    const current = L === this.shownOpen && !s;
    const selected = L === this.sel && !locked;
    const pe = t - this.popAt;
    const pop = L === this.shownOpen && pe < 0.7 ? 1 + Math.sin(Math.min(1, pe / 0.7) * Math.PI) * 0.45 * (1 - pe / 0.7) : 1;
    const finale = i % NODES_PER_TOWN === NODES_PER_TOWN - 1;
    const R = (finale ? 25 : 19) * pop;
    const bob = current ? Math.abs(Math.sin(t * 3.2)) * -9 : 0;
    const x = p.x;
    const y = p.y - 8 + bob;

    // shadow
    g.fillStyle = 'rgba(20,40,80,.28)';
    g.beginPath();
    g.ellipse(x, p.y + 10, R * (current ? 0.85 + bob / 60 : 1), R * 0.32, 0, 0, TAU);
    g.fill();

    if (L === this.shownOpen && pe < 0.9) {
      const k = pe / 0.9;
      g.strokeStyle = `rgba(255,236,160,${(1 - k).toFixed(2)})`;
      g.lineWidth = 6 * (1 - k) + 1;
      g.beginPath();
      g.arc(x, y, R + k * 70, 0, TAU);
      g.stroke();
    }
    if (selected) {
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath();
      g.ellipse(x, p.y + 9, R + 14, (R + 14) * 0.36, 0, 0, TAU);
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.setLineDash([6, 6]);
      g.lineDashOffset = -t * 14;
      g.beginPath();
      g.arc(x, y, R + 8, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.lineDashOffset = 0;
    }
    if (current) {
      for (let k = 0; k < 2; k++) {
        const u = (t * 0.9 + k * 0.5) % 1;
        g.strokeStyle = `rgba(255,255,255,${(0.7 * (1 - u)).toFixed(2)})`;
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(x, p.y + 8, R + u * 34, (R + u * 34) * 0.34, 0, 0, TAU);
        g.stroke();
      }
    }
    // body (a puck with a side)
    g.fillStyle = locked ? '#7d8ca3' : current ? '#c9d9ea' : shade(town.color);
    g.beginPath();
    g.arc(x, y + 5, R, 0, TAU);
    g.fill();
    g.fillStyle = locked ? '#a9b6c8' : current ? '#ffffff' : town.color;
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.fill();
    g.strokeStyle = locked ? 'rgba(255,255,255,.45)' : current ? town.color : '#ffffff';
    g.lineWidth = current ? 4 : 3;
    g.beginPath();
    g.arc(x, y, R - 1.5, 0, TAU);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.beginPath();
    g.ellipse(x - R * 0.3, y - R * 0.42, R * 0.42, R * 0.2, -0.4, 0, TAU);
    g.fill();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (locked) {
      g.fillStyle = '#5c6b82';
      g.beginPath();
      g.roundRect(x - 7, y - 2, 14, 11, 3);
      g.fill();
      g.strokeStyle = '#5c6b82';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y - 3, 5, Math.PI, 0);
      g.stroke();
    } else {
      g.fillStyle = current ? '#1d3557' : '#ffffff';
      g.font = `700 ${L >= 100 ? 14 : 16}px ${FONT}`;
      g.fillText(String(L), x, y + 1);
    }
    if (finale) {
      g.font = `26px ${FONT}`;
      g.fillText(town.emoji, x, y - R - 16 + Math.sin(t * 2 + i) * 3);
    }
    if (s) {
      for (let k = 0; k < 3; k++) {
        const sx = x + (k - 1) * 13;
        const sy = y + R + 9 - (k === 1 ? 3 : 0);
        star(g, sx, sy, 6, k < s ? '#ffd23f' : 'rgba(255,255,255,.55)');
        if (k < s) sparkle(g, sx + 4, sy - 5, 2.2, Math.max(0, Math.sin(t * 2.4 + i * 1.7 + k)) * 0.9);
      }
    }
    if (current) {
      const ty = y - R - 22 + Math.sin(t * 4) * 2;
      g.fillStyle = '#ff6b5a';
      g.beginPath();
      g.roundRect(x - 30, ty - 13, 60, 26, 13);
      g.fill();
      g.beginPath();
      g.moveTo(x - 6, ty + 12);
      g.lineTo(x, ty + 19);
      g.lineTo(x + 6, ty + 12);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `700 14px ${FONT}`;
      g.fillText('PLAY', x, ty + 1);
    }
  }
}

function shade(hex: string): string {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.round(r * 0.68)},${Math.round(g * 0.68)},${Math.round(b * 0.72)})`;
}

function star(g: G, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    if (k === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.fill();
}
