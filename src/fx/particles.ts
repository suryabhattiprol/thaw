/** Pooled canvas particle system. The rAF loop runs only while particles are alive. */
import { reducedMotion } from './motion';

type Kind = 'steam' | 'spark' | 'ember';

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  gravity: number;
  drag: number;
  alpha: number;
  kind: Kind;
}

const MAX = 256;

function sprite(size: number, stops: [number, string][]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export class Particles {
  private ctx: CanvasRenderingContext2D;
  private pool: P[] = [];
  private raf = 0;
  private last = 0;
  private dpr = 1;
  private sprites: Record<Kind, HTMLCanvasElement>;
  /** offset of the canvas origin relative to the host element */
  readonly inset = 48;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.sprites = {
      steam: sprite(64, [
        [0, 'rgba(230,245,255,0.55)'],
        [0.45, 'rgba(190,225,255,0.22)'],
        [1, 'rgba(190,225,255,0)'],
      ]),
      spark: sprite(32, [
        [0, 'rgba(255,250,220,1)'],
        [0.3, 'rgba(255,190,100,0.9)'],
        [1, 'rgba(255,90,40,0)'],
      ]),
      ember: sprite(64, [
        [0, 'rgba(255,220,150,0.9)'],
        [0.35, 'rgba(255,120,60,0.45)'],
        [1, 'rgba(255,60,30,0)'],
      ]),
    };
    this.resize();
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
  }

  private add(p: Omit<P, 'life'>): void {
    if (this.pool.length >= MAX) this.pool.shift();
    this.pool.push({ ...p, life: 0 });
  }

  /** x, y relative to the host (board tray) in CSS px */
  steam(x: number, y: number, n = 4): void {
    if (reducedMotion()) return;
    for (let i = 0; i < n; i++) {
      this.add({
        x: x + this.inset + (Math.random() - 0.5) * 14,
        y: y + this.inset + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 18,
        vy: -22 - Math.random() * 26,
        max: 700 + Math.random() * 300,
        size: 10 + Math.random() * 8,
        grow: 18,
        gravity: -6,
        drag: 0.6,
        alpha: 0.75,
        kind: 'steam',
      });
    }
    this.start();
  }

  sparks(x: number, y: number, n = 6, power = 1): void {
    if (reducedMotion()) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (40 + Math.random() * 90) * power;
      this.add({
        x: x + this.inset,
        y: y + this.inset,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 30 * power,
        max: 420 + Math.random() * 380,
        size: 3 + Math.random() * 4,
        grow: -2,
        gravity: 90,
        drag: 1.6,
        alpha: 1,
        kind: 'spark',
      });
    }
    this.start();
  }

  glow(x: number, y: number, size = 60): void {
    if (reducedMotion()) return;
    this.add({ x: x + this.inset, y: y + this.inset, vx: 0, vy: -8, max: 700, size, grow: 40, gravity: 0, drag: 0, alpha: 0.9, kind: 'ember' });
    this.start();
  }

  private start(): void {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const dt = Math.min(48, now - this.last);
    this.last = now;
    const s = dt / 1000;
    const { ctx, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let w = 0;
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i]!;
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vx -= p.vx * p.drag * s;
      p.vy += p.gravity * s - p.vy * p.drag * s * 0.5;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.size = Math.max(0.5, p.size + p.grow * s);
      const k = p.life / p.max;
      const fade = p.kind === 'steam' ? Math.sin(Math.PI * Math.min(1, k * 1.1)) : 1 - k * k;
      ctx.globalAlpha = Math.max(0, p.alpha * fade);
      ctx.globalCompositeOperation = p.kind === 'steam' ? 'source-over' : 'lighter';
      const d = p.size * 2;
      ctx.drawImage(this.sprites[p.kind], p.x - p.size, p.y - p.size, d, d);
      this.pool[w++] = p;
    }
    this.pool.length = w;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (this.pool.length) this.raf = requestAnimationFrame(this.tick);
    else {
      this.raf = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  };
}
