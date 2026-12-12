/**
 * A tiny virtual-time scheduler driven by requestAnimationFrame. Events fire when the
 * virtual clock passes them. Speed can change mid-play (fast-forward), and flush()
 * fires everything that is left immediately (skip).
 */
interface Ev {
  t: number;
  fn: () => void;
}

export interface PerfStats {
  p50: number;
  p95: number;
  max: number;
  frames: number;
}

const perfEnabled = typeof location !== 'undefined' && location.search.includes('perf');
const perfDeltas: number[] = [];

export function perfSnapshot(): PerfStats {
  const d = perfDeltas.slice().sort((a, b) => a - b);
  const q = (p: number) => (d.length ? d[Math.min(d.length - 1, Math.floor(d.length * p))]! : 0);
  return { p50: q(0.5), p95: q(0.95), max: d[d.length - 1] ?? 0, frames: d.length };
}

export class Timeline {
  private events: Ev[] = [];
  private clock = 0;
  private last = 0;
  private raf = 0;
  private resolve: (() => void) | null = null;
  speed = 1;
  onSpeed: ((s: number) => void) | null = null;

  at(t: number, fn: () => void): void {
    this.events.push({ t, fn });
  }

  get end(): number {
    return this.events.reduce((m, e) => Math.max(m, e.t), 0);
  }

  play(): Promise<void> {
    this.events.sort((a, b) => a.t - b.t);
    return new Promise((resolve) => {
      this.resolve = resolve;
      this.last = performance.now();
      const tick = (now: number) => {
        const dt = now - this.last;
        if (perfEnabled) perfDeltas.push(dt);
        this.last = now;
        this.clock += dt * this.speed;
        while (this.events.length && this.events[0]!.t <= this.clock) this.events.shift()!.fn();
        if (this.events.length) this.raf = requestAnimationFrame(tick);
        else this.done();
      };
      // fire t=0 events synchronously so the first frame already shows them
      while (this.events.length && this.events[0]!.t <= 0) this.events.shift()!.fn();
      if (this.events.length) this.raf = requestAnimationFrame(tick);
      else this.done();
    });
  }

  setSpeed(s: number): void {
    this.speed = s;
    this.onSpeed?.(s);
  }

  flush(): void {
    cancelAnimationFrame(this.raf);
    const left = this.events;
    this.events = [];
    for (const e of left) e.fn();
    this.done();
  }

  private done(): void {
    const r = this.resolve;
    this.resolve = null;
    r?.();
  }
}

if (perfEnabled && typeof window !== 'undefined') {
  Object.defineProperty(window, '__thawPerf', { get: perfSnapshot });
}
