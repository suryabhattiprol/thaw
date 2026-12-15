import { isLowFx } from './quality';
/** Full-screen celebration effects: headline bursts, confetti, flashes. */
import { EASE_IN, reducedMotion } from './motion';

const TONES: Record<string, [string, string]> = {
  gold: ['#fff3b0', '#ffb627'],
  fire: ['#ffd3a1', '#ff5e2b'],
  ice: ['#e6fdff', '#3fd7ff'],
  green: ['#e3ffef', '#2fe38a'],
  red: ['#ffe0e0', '#ff5a6e'],
};

let layer: HTMLElement | null = null;
function host(): HTMLElement {
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
  }
  return layer;
}

/** A big springy word in the middle of the screen with light rays behind it. */
export function burst(text: string, tone: keyof typeof TONES = 'gold', opts: { sub?: string; hold?: number; small?: boolean } = {}): Promise<void> {
  const [a, b] = TONES[tone]!;
  const el = document.createElement('div');
  el.className = `burst ${opts.small ? 'burst--small' : ''}`;
  el.style.setProperty('--a', a);
  el.style.setProperty('--b', b);
  el.innerHTML = `<div class="burst__rays"></div><div class="burst__word"></div>${opts.sub ? '<div class="burst__sub"></div>' : ''}`;
  const word = el.querySelector('.burst__word')!;
  [...text].forEach((ch, i) => {
    const s = document.createElement('span');
    s.textContent = ch === ' ' ? ' ' : ch;
    s.style.setProperty('--i', String(i));
    word.appendChild(s);
  });
  if (opts.sub) el.querySelector('.burst__sub')!.textContent = opts.sub;
  host().appendChild(el);
  const hold = opts.hold ?? 900;
  if (reducedMotion()) {
    return new Promise((r) =>
      setTimeout(() => {
        el.remove();
        r();
      }, hold),
    );
  }
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, fill: 'forwards' });
  word.querySelectorAll<HTMLElement>('span').forEach((s, i) =>
    s.animate(
      [
        { transform: 'translateY(40px) scale(.2) rotate(-12deg)', opacity: 0 },
        { transform: 'translateY(-8px) scale(1.25) rotate(4deg)', opacity: 1, offset: 0.6 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 520, delay: i * 35, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)', fill: 'backwards' },
    ),
  );
  el.querySelector('.burst__rays')!.animate(
    [
      { transform: 'scale(.3) rotate(0deg)', opacity: 0 },
      { transform: 'scale(1) rotate(40deg)', opacity: 1, offset: 0.4 },
      { transform: 'scale(1.15) rotate(90deg)', opacity: 0 },
    ],
    { duration: hold + 500, easing: 'ease-out', fill: 'forwards' },
  );
  return new Promise((resolve) => {
    setTimeout(async () => {
      await el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 260, easing: EASE_IN, fill: 'forwards' }).finished.catch(() => {});
      el.remove();
      resolve();
    }, hold + 300);
  });
}

/** Quick full-screen color flash. */
export function flash(color = 'rgba(255, 200, 120, 0.35)'): void {
  if (reducedMotion()) return;
  const el = document.createElement('div');
  el.className = 'flash';
  el.style.background = `radial-gradient(circle at 50% 45%, ${color}, transparent 70%)`;
  host().appendChild(el);
  el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = () => el.remove();
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  life: number;
  max: number;
}

const COLORS = ['#ffb627', '#ff5e2b', '#3fd7ff', '#7cffb2', '#ffffff', '#ff7ab6', '#b38bff'];

/** Bright confetti cannon from a screen point (defaults to centre). */
export function confetti(count = 140, origin?: { x: number; y: number }): void {
  if (reducedMotion()) return;
  if (isLowFx()) count = Math.round(count * 0.4);
  const c = document.createElement('canvas');
  c.className = 'confetti';
  host().appendChild(c);
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = innerWidth;
  const H = innerHeight;
  c.width = W * dpr;
  c.height = H * dpr;
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const ox = origin?.x ?? W / 2;
  const oy = origin?.y ?? H * 0.45;
  const bits: Bit[] = [];
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
    const sp = 380 + Math.random() * 620;
    bits.push({
      x: ox,
      y: oy,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 14,
      w: 6 + Math.random() * 6,
      h: 3 + Math.random() * 5,
      color: COLORS[(Math.random() * COLORS.length) | 0]!,
      life: 0,
      max: 1400 + Math.random() * 900,
    });
  }
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(40, now - last) / 1000;
    last = now;
    g.clearRect(0, 0, W, H);
    let alive = 0;
    for (const b of bits) {
      b.life += dt * 1000;
      if (b.life > b.max) continue;
      alive++;
      b.vx *= 1 - 1.8 * dt;
      b.vy = b.vy * (1 - 1.2 * dt) + 900 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      const k = b.life / b.max;
      g.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.scale(1, Math.cos(b.life / 90));
      g.fillStyle = b.color;
      g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.restore();
    }
    if (alive) requestAnimationFrame(tick);
    else c.remove();
  };
  requestAnimationFrame(tick);
}
