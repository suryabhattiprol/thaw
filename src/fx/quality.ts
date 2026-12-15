/**
 * Automatic quality drop for slow devices. A cheap rAF probe watches frame times; when
 * frames stay slow (school Chromebooks, old phones) it switches to "low": the ocean renders
 * smaller and slower, the journey map drops resolution, snow and particles, and heavy CSS
 * blurs are turned off. The choice sticks in localStorage. ?lowfx forces low, ?hifx forces high.
 */
type Level = 'high' | 'low';
const KEY = 'thaw:v1:quality';
const listeners = new Set<(l: Level) => void>();

function initial(): Level {
  const q = new URLSearchParams(location.search);
  if (q.has('lowfx')) return 'low';
  if (q.has('hifx')) return 'high';
  const saved = localStorage.getItem(KEY);
  if (saved === 'low' || saved === 'high') return saved;
  // very small CPU counts are a strong hint before we have measured anything
  return (navigator.hardwareConcurrency || 8) <= 2 ? 'low' : 'high';
}

let level: Level = initial();
const forced = /[?&](lowfx|hifx)\b/.test(location.search);

export const quality = (): Level => level;
export const isLowFx = (): boolean => level === 'low';
export function onQuality(fn: (l: Level) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function set(l: Level): void {
  if (l === level) return;
  level = l;
  localStorage.setItem(KEY, l);
  document.documentElement.classList.toggle('lowfx', l === 'low');
  listeners.forEach((fn) => fn(l));
}

/** Start watching frame times. Slow = median frame over 24ms across a 2.5s window. */
export function installQualityProbe(): void {
  document.documentElement.classList.toggle('lowfx', level === 'low');
  if (forced || level === 'low') return;
  let samples: number[] = [];
  let last = 0;
  let strikes = 0;
  const tick = (now: number) => {
    if (document.hidden) {
      last = 0;
      requestAnimationFrame(tick);
      return;
    }
    if (last) samples.push(now - last);
    last = now;
    if (samples.length >= 150) {
      const sorted = samples.slice().sort((a, b) => a - b);
      const median = sorted[sorted.length >> 1]!;
      samples = [];
      strikes = median > 24 ? strikes + 1 : 0;
      if (strikes >= 2) {
        set('low');
        return;
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
