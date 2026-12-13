/**
 * Procedural textures, painted once at startup on small canvases and exposed as CSS custom
 * properties (blob URLs): frosty cracked ice per hardness, layered ice sides, and granite rock.
 */
import { mulberry32 } from '../engine/rng';

const SIZE = 160;

function noiseField(seed: number, G = 64) {
  const rng = mulberry32(seed);
  const grid = new Float32Array(G * G).map(() => rng.next());
  const at = (x: number, y: number) => grid[(((y % G) + G) % G) * G + (((x % G) + G) % G)]!;
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const value = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = smooth(x - xi);
    const v = smooth(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * u;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * u;
    return a + (b - a) * v;
  };
  return (x: number, y: number, oct = 4) => {
    let s = 0;
    let amp = 0.5;
    let f = 1;
    for (let o = 0; o < oct; o++) {
      s += amp * value(x * f, y * f);
      f *= 2;
      amp *= 0.5;
    }
    return s / (1 - Math.pow(0.5, oct));
  };
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const ICE: Record<number, { hi: string; lo: string; vein: string; side: [string, string] }> = {
  1: { hi: '#f7fdff', lo: '#c9ebfb', vein: '#9fd3ef', side: ['#a7d6ee', '#5d9dc4'] },
  2: { hi: '#cdeefc', lo: '#78bfe6', vein: '#4f9dcc', side: ['#5ea3cf', '#2a6596'] },
  3: { hi: '#8ec4ea', lo: '#3d79b2', vein: '#26588d', side: ['#3a6fa3', '#163f6b'] },
};

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  return [c, c.getContext('2d')!];
}

function paintField(g: CanvasRenderingContext2D, fn: (x: number, y: number) => RGB): void {
  const img = g.createImageData(SIZE, SIZE);
  const d = img.data;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [r, gg, b] = fn(x, y);
      const k = (y * SIZE + x) * 4;
      d[k] = r;
      d[k + 1] = gg;
      d[k + 2] = b;
      d[k + 3] = 255;
    }
  g.putImageData(img, 0, 0);
}

function crack(g: CanvasRenderingContext2D, rng: ReturnType<typeof mulberry32>, x: number, y: number, len: number, ang: number, w: number, depth = 0): void {
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 0; i < len; i++) {
    ang += (rng.next() - 0.5) * 0.9;
    x += Math.cos(ang) * 5;
    y += Math.sin(ang) * 5;
    g.lineTo(x, y);
    if (depth < 2 && rng.chance(0.12)) {
      g.stroke();
      crack(g, rng, x, y, Math.floor(len * 0.5), ang + (rng.chance(0.5) ? 1 : -1) * (0.6 + rng.next()), w * 0.7, depth + 1);
      g.beginPath();
      g.moveTo(x, y);
    }
  }
  g.lineWidth = w;
  g.stroke();
}

function iceFace(h: number, variant: number): HTMLCanvasElement {
  const pal = ICE[h]!;
  const hi = hex(pal.hi);
  const lo = hex(pal.lo);
  const vein = hex(pal.vein);
  const n1 = noiseField(1000 + h * 17 + variant * 131);
  const n2 = noiseField(2000 + h * 29 + variant * 71);
  const [c, g] = canvas();
  paintField(g, (x, y) => {
    const diag = (x + y) / (2 * SIZE);
    let col = mix(hi, lo, Math.min(1, diag * 0.9 + 0.1));
    const v = n2(x / 34, y / 34, 3);
    if (v > 0.55) col = mix(col, vein, Math.min(0.55, (v - 0.55) * 2.2));
    const frost = n1(x / 12, y / 12, 4);
    col = mix(col, [255, 255, 255], Math.max(0, frost - 0.45) * (h === 3 ? 0.5 : 0.85));
    return col;
  });
  const rng = mulberry32(5000 + h * 13 + variant * 7);
  // cracks: bright fracture with a darker shadow edge
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const cracks = 2 + rng.int(0, 2) + (h === 3 ? 1 : 0);
  for (let i = 0; i < cracks; i++) {
    const x = rng.int(0, SIZE);
    const y = rng.int(0, SIZE);
    const ang = rng.next() * Math.PI * 2;
    g.strokeStyle = h === 3 ? 'rgba(10, 40, 80, 0.35)' : 'rgba(40, 100, 150, 0.28)';
    crack(g, mulberry32(9000 + i + variant * 50 + h), x + 1, y + 1, 12 + rng.int(0, 14), ang, 1.6);
    g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    crack(g, mulberry32(9000 + i + variant * 50 + h), x, y, 12 + rng.int(0, 14), ang, 1.1);
  }
  // trapped air bubbles
  for (let i = 0; i < 14 + rng.int(0, 12); i++) {
    const x = rng.next() * SIZE;
    const y = rng.next() * SIZE;
    const r = 0.8 + rng.next() * 2.6;
    g.fillStyle = `rgba(255, 255, 255, ${0.25 + rng.next() * 0.35})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.beginPath();
    g.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2);
    g.fill();
  }
  // snow crust along the top and a cold specular sweep
  const crust = g.createLinearGradient(0, 0, 0, SIZE * 0.35);
  crust.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
  crust.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = crust;
  g.fillRect(0, 0, SIZE, SIZE * 0.35);
  const sweep = g.createLinearGradient(0, 0, SIZE, SIZE);
  sweep.addColorStop(0.28, 'rgba(255, 255, 255, 0)');
  sweep.addColorStop(0.38, 'rgba(255, 255, 255, 0.22)');
  sweep.addColorStop(0.46, 'rgba(255, 255, 255, 0)');
  g.fillStyle = sweep;
  g.fillRect(0, 0, SIZE, SIZE);
  return c;
}

function iceSide(h: number): HTMLCanvasElement {
  const [top, bottom] = ICE[h]!.side.map(hex) as [RGB, RGB];
  const n = noiseField(3000 + h);
  const [c, g] = canvas();
  paintField(g, (x, y) => {
    const t = y / SIZE;
    let col = mix(top, bottom, t);
    const strata = Math.sin(y * 0.55 + n(x / 30, y / 8, 2) * 6) * 0.5 + 0.5;
    col = mix(col, [255, 255, 255], strata * 0.12);
    col = mix(col, [0, 10, 30], n(x / 10, y / 10, 3) * 0.18);
    return col;
  });
  return c;
}

function rock(variant: number): HTMLCanvasElement {
  const n = noiseField(4000 + variant * 7);
  const n2 = noiseField(4100 + variant * 7);
  const base: RGB = [66, 72, 86];
  const dark: RGB = [30, 33, 41];
  const light: RGB = [128, 136, 150];
  const [c, g] = canvas();
  paintField(g, (x, y) => {
    const v = n(x / 22, y / 22, 5);
    let col = mix(dark, base, Math.min(1, v * 1.4));
    const speck = n2(x / 2.2, y / 2.2, 2);
    if (speck > 0.72) col = mix(col, light, (speck - 0.72) * 2.5);
    if (speck < 0.2) col = mix(col, dark, 0.5);
    const lightDir = 1 - (x + y) / (2 * SIZE);
    return mix(col, [150, 160, 176], lightDir * 0.18);
  });
  const rng = mulberry32(4200 + variant);
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = 'rgba(8, 10, 14, 0.55)';
    crack(g, mulberry32(4300 + i + variant * 9), rng.int(10, SIZE - 10), rng.int(10, SIZE - 10), 8 + rng.int(0, 8), rng.next() * 6.28, 1.4);
  }
  return c;
}

export const FIRE_FRAMES = 24;

/** A seamlessly looping fire animation: FIRE_FRAMES frames stacked vertically. */
function fireStrip(): HTMLCanvasElement {
  const W = 56;
  const H = 84;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H * FIRE_FRAMES;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H * FIRE_FRAMES);
  const d = img.data;
  const P = 8; // noise period: scrolling exactly one period per loop makes it seamless
  const n1 = noiseField(777, P);
  const n2 = noiseField(778, P);
  const ramp: [number, [number, number, number, number]][] = [
    [0.0, [120, 10, 0, 0]],
    [0.18, [170, 25, 5, 0]],
    [0.3, [220, 55, 10, 200]],
    [0.48, [255, 120, 25, 245]],
    [0.66, [255, 190, 60, 255]],
    [0.82, [255, 236, 150, 255]],
    [1.0, [255, 255, 240, 255]],
  ];
  const color = (v: number) => {
    for (let k = 1; k < ramp.length; k++) {
      const [b, cb] = ramp[k]!;
      const [a, ca] = ramp[k - 1]!;
      if (v <= b) {
        const t = (v - a) / (b - a);
        return ca.map((x, j) => x + (cb[j]! - x) * t);
      }
    }
    return ramp[ramp.length - 1]![1];
  };
  for (let f = 0; f < FIRE_FRAMES; f++) {
    const t = f / FIRE_FRAMES;
    for (let y = 0; y < H; y++) {
      const v = 1 - y / H; // 0 bottom, 1 top
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const width = 0.5 * Math.pow(Math.max(0, 1 - v), 0.55) + 0.04;
        const dx = Math.abs(u - 0.5 + (n2(v * 3, t * P, 2) - 0.5) * 0.18 * v);
        const body = Math.max(0, 1 - dx / width);
        const turb = n1(u * 3.2, v * 3.4 - t * P, 3);
        let i = Math.pow(body, 0.7) * (1.35 - v * 0.95) - (turb - 0.35) * 0.9 * (0.2 + v);
        // round the base and keep every frame edge transparent so frames never bleed
        const ss = (e0: number, e1: number, x: number) => {
          const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
          return k * k * (3 - 2 * k);
        };
        const base = ss(0.0, 0.16, v + 0.05 - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.1);
        i *= base * (1 - ss(0.86, 0.98, v));
        i = Math.max(0, Math.min(1, i));
        const [r, gg, b, a] = color(i);
        const k = ((f * H + y) * W + x) * 4;
        d[k] = r!;
        d[k + 1] = gg!;
        d[k + 2] = b!;
        d[k + 3] = a!;
      }
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function toUrl(c: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    c.toBlob((b) => resolve(b ? URL.createObjectURL(b) : c.toDataURL()), 'image/png');
  });
}

export const ICE_VARIANTS = 3;

/** Paint every texture and publish it as --tex-* custom properties on :root. */
export async function installTextures(): Promise<void> {
  const root = document.documentElement.style;
  const jobs: Promise<void>[] = [];
  const put = (name: string, c: HTMLCanvasElement) => jobs.push(toUrl(c).then((u) => root.setProperty(name, `url("${u}")`)));
  for (const h of [1, 2, 3]) {
    for (let v = 0; v < ICE_VARIANTS; v++) put(`--tex-ice-${h}-${v}`, iceFace(h, v));
    put(`--tex-side-${h}`, iceSide(h));
  }
  put('--tex-fire', fireStrip());
  put('--tex-rock-0', rock(0));
  put('--tex-rock-1', rock(1));
  await Promise.all(jobs);
}

/** A seeded jagged outline for an ice floe or rock, as a CSS polygon() string. */
export function jaggedShape(seed: number, roughness = 0.07): string {
  const rng = mulberry32(seed);
  const pts: string[] = [];
  const N = 22;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2 - Math.PI / 4;
    // a rounded square (superellipse) with an inward-only random bite
    const c = Math.cos(a);
    const s = Math.sin(a);
    const p = 5;
    const r = 1 / Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), 1 / p);
    const bite = 1 - rng.next() * roughness - (rng.chance(0.18) ? roughness : 0);
    const x = 50 + c * r * 49 * bite;
    const y = 50 + s * r * 49 * bite;
    pts.push(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
  }
  return `polygon(${pts.join(', ')})`;
}
