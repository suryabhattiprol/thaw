/** Motion helpers: reduced-motion switch, spring easings as CSS linear(), WAAPI wrapper. */

let reducedOverride: boolean | null = null;
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function reducedMotion(): boolean {
  return reducedOverride ?? mq?.matches ?? false;
}

export function setReducedOverride(v: boolean | null): void {
  reducedOverride = v;
  document.documentElement.classList.toggle('reduced', reducedMotion());
}

mq?.addEventListener?.('change', () => document.documentElement.classList.toggle('reduced', reducedMotion()));

export interface Spring {
  easing: string;
  duration: number;
}

/** Simulate a damped spring from 0 to 1 and sample it into a CSS linear() easing. */
export function spring(stiffness: number, damping: number, mass = 1): Spring {
  const dt = 1 / 240;
  let x = 0;
  let v = 0;
  const samples: number[] = [];
  let t = 0;
  let still = 0;
  while (t < 3) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    t += dt;
    samples.push(x);
    if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) {
      if (++still > 12) break;
    } else still = 0;
  }
  const duration = Math.round(t * 1000);
  const step = Math.max(1, Math.floor(samples.length / 48));
  const pts: string[] = ['0'];
  for (let i = step; i < samples.length - 1; i += step) pts.push(samples[i]!.toFixed(4));
  pts.push('1');
  return { easing: `linear(${pts.join(', ')})`, duration };
}

const supportsLinear = typeof CSS !== 'undefined' && CSS.supports?.('transition-timing-function', 'linear(0, 1)');

export const SPRING_SNAPPY: Spring = supportsLinear
  ? spring(420, 28)
  : { easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', duration: 340 };
export const SPRING_SOFT: Spring = supportsLinear
  ? spring(220, 24)
  : { easing: 'cubic-bezier(0.34, 1.3, 0.64, 1)', duration: 460 };

export function installSpringVars(): void {
  const root = document.documentElement.style;
  root.setProperty('--spring-snappy', SPRING_SNAPPY.easing);
  root.setProperty('--spring-soft', SPRING_SOFT.easing);
  document.documentElement.classList.toggle('reduced', reducedMotion());
}

export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const EASE_IN = 'cubic-bezier(0.55, 0, 1, 0.45)';
export const EASE_INOUT = 'cubic-bezier(0.65, 0, 0.35, 1)';

/** Fire-and-forget WAAPI animation that is skipped under reduced motion unless `essential`. */
export function anim(
  el: Element | null | undefined,
  keyframes: Keyframe[],
  opts: KeyframeAnimationOptions & { essential?: boolean } = {},
): Animation | null {
  if (!el) return null;
  if (reducedMotion() && !opts.essential) return null;
  const { essential: _e, ...rest } = opts;
  return el.animate(keyframes, { fill: 'none', ...rest });
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
