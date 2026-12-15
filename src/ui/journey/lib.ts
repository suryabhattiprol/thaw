/**
 * Shared canvas drawing toolkit for town scenes. Everything is drawn around a ground-contact
 * origin (x, y) in town-local units, so callers never translate themselves.
 * Style: clean flat shapes with a lit side and a shaded side, soft ground shadows.
 */
import type { G, TownApi } from './types';

export const TAU = Math.PI * 2;

/** soft ellipse shadow on the ground */
export function shadow(g: G, x: number, y: number, rx: number, alpha = 0.2): void {
  g.fillStyle = `rgba(40,70,120,${alpha})`;
  g.beginPath();
  g.ellipse(x + rx * 0.12, y + 2, rx, rx * 0.28, 0, 0, TAU);
  g.fill();
}

/** Snowy pine. sway in radians (around 0.05); colours: [lit, shaded, snow]. */
export function pine(g: G, x: number, y: number, s: number, sway: number, c: [string, string, string] = ['#4fb787', '#2f8a64', '#ffffff']): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 22, 0.18);
  g.fillStyle = '#7a5535';
  g.fillRect(-3, -12, 6, 13);
  g.rotate(sway);
  const tiers: [number, number, number][] = [
    [-72, -40, 14],
    [-56, -22, 20],
    [-40, -6, 25],
  ];
  for (const [top, bot, w] of tiers) {
    g.fillStyle = c[0];
    g.beginPath();
    g.moveTo(0, top);
    g.lineTo(-w, bot);
    g.lineTo(0, bot);
    g.fill();
    g.fillStyle = c[1];
    g.beginPath();
    g.moveTo(0, top);
    g.lineTo(w, bot);
    g.lineTo(0, bot);
    g.fill();
    g.fillStyle = c[2];
    g.beginPath();
    g.moveTo(-w, bot);
    g.quadraticCurveTo(-w * 0.5, bot - 6, 0, bot - 3);
    g.quadraticCurveTo(w * 0.5, bot - 6, w, bot);
    g.quadraticCurveTo(0, bot - 1, -w, bot);
    g.fill();
  }
  g.beginPath();
  g.moveTo(0, -72);
  g.lineTo(-6, -60);
  g.lineTo(6, -60);
  g.fill();
  g.restore();
}

/** Cottage with snowy roof, glowing window and chimney. Pair with emitSmoke at (x+12*s, y-50*s). */
export function house(g: G, x: number, y: number, s: number, roof: string, t: number, wall = '#fff1db'): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 34);
  g.fillStyle = wall;
  g.fillRect(-22, -30, 44, 30);
  g.fillStyle = 'rgba(120,80,40,.15)';
  g.fillRect(4, -30, 18, 30);
  g.fillStyle = '#8a6a55';
  g.fillRect(10, -54, 8, 16);
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(-28, -28);
  g.lineTo(0, -52);
  g.lineTo(28, -28);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(-30, -27);
  g.lineTo(0, -54);
  g.lineTo(30, -27);
  g.lineTo(24, -27);
  g.lineTo(0, -47);
  g.lineTo(-24, -27);
  g.fill();
  const lit = 0.75 + Math.sin(t * 3 + x) * 0.25;
  g.fillStyle = `rgba(255,208,101,${lit.toFixed(2)})`;
  g.fillRect(-15, -22, 10, 9);
  g.fillStyle = '#7a4e30';
  g.fillRect(4, -18, 10, 18);
  g.restore();
}

/** Log cabin. */
export function cabin(g: G, x: number, y: number, s: number, t: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 30);
  g.fillStyle = '#8a5a36';
  g.fillRect(-22, -24, 44, 24);
  g.strokeStyle = '#6b4426';
  g.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.moveTo(-22, -20 + k * 6);
    g.lineTo(22, -20 + k * 6);
    g.stroke();
  }
  g.fillStyle = 'rgba(0,0,0,.15)';
  g.fillRect(4, -24, 18, 24);
  g.fillStyle = '#5a3a22';
  g.beginPath();
  g.moveTo(-28, -22);
  g.lineTo(0, -44);
  g.lineTo(28, -22);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(-30, -21);
  g.lineTo(0, -46);
  g.lineTo(30, -21);
  g.lineTo(24, -21);
  g.lineTo(0, -39);
  g.lineTo(-24, -21);
  g.fill();
  g.fillStyle = `rgba(255,207,106,${(0.8 + Math.sin(t * 2.5 + x) * 0.2).toFixed(2)})`;
  g.fillRect(-14, -16, 9, 8);
  g.fillStyle = '#3e2716';
  g.fillRect(5, -14, 9, 14);
  g.restore();
}

/** Igloo. */
export function igloo(g: G, x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 24);
  g.fillStyle = '#f4fbff';
  g.beginPath();
  g.ellipse(0, 0, 24, 21, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#d3e6f5';
  g.beginPath();
  g.ellipse(0, 0, 24, 21, 0, -Math.PI / 2, 0);
  g.lineTo(0, 0);
  g.fill();
  g.strokeStyle = '#bcd6ea';
  g.lineWidth = 1;
  for (const yy of [-7, -14]) {
    g.beginPath();
    g.moveTo(-22, yy);
    g.lineTo(22, yy);
    g.stroke();
  }
  g.fillStyle = '#2f4f74';
  g.beginPath();
  g.ellipse(0, 0, 7, 8, 0, Math.PI, 0);
  g.fill();
  g.restore();
}

/** Rock with optional snow cap. */
export function rock(g: G, x: number, y: number, s: number, color = '#8b95a6', snow = true): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 18);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-18, 0);
  g.lineTo(-14, -12);
  g.lineTo(-4, -20);
  g.lineTo(8, -18);
  g.lineTo(17, -8);
  g.lineTo(18, 0);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.beginPath();
  g.moveTo(-4, -20);
  g.lineTo(8, -18);
  g.lineTo(17, -8);
  g.lineTo(18, 0);
  g.lineTo(2, 0);
  g.fill();
  if (snow) {
    g.fillStyle = '#f6fbff';
    g.beginPath();
    g.moveTo(-14, -12);
    g.lineTo(-4, -20);
    g.lineTo(8, -18);
    g.lineTo(4, -14);
    g.lineTo(-3, -15);
    g.lineTo(-9, -10);
    g.fill();
  }
  g.restore();
}

/** Lantern on a post with a flickering glow. */
export function lantern(g: G, x: number, y: number, t: number, ph: number): void {
  const f = 0.7 + Math.sin(t * 7 + ph) * 0.15 + Math.sin(t * 13 + ph) * 0.1;
  const rg = g.createRadialGradient(x, y - 40, 2, x, y - 40, 30);
  rg.addColorStop(0, `rgba(255,210,110,${(0.55 * f).toFixed(2)})`);
  rg.addColorStop(1, 'rgba(255,210,110,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(x, y - 40, 30, 0, TAU);
  g.fill();
  g.fillStyle = '#4a3a2a';
  g.fillRect(x - 1.5, y - 40, 3, 40);
  g.fillStyle = '#ffd77a';
  g.fillRect(x - 5, y - 46, 10, 11);
}

/** Torch with a flickering flame. */
export function torch(g: G, x: number, y: number, t: number, ph: number): void {
  const f = 1 + Math.sin(t * 13 + ph) * 0.15;
  const rg = g.createRadialGradient(x, y - 26, 2, x, y - 26, 26 * f);
  rg.addColorStop(0, 'rgba(255,150,60,.55)');
  rg.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(x, y - 26, 26 * f, 0, TAU);
  g.fill();
  g.fillStyle = '#5a3a22';
  g.fillRect(x - 2, y - 22, 4, 22);
  g.fillStyle = '#ff8a2a';
  g.beginPath();
  g.moveTo(x - 5, y - 22);
  g.quadraticCurveTo(x - 4, y - 32 * f, x + Math.sin(t * 9 + ph) * 2, y - 38 * f);
  g.quadraticCurveTo(x + 4, y - 32 * f, x + 5, y - 22);
  g.fill();
  g.fillStyle = '#fff2b0';
  g.beginPath();
  g.ellipse(x, y - 26, 2.5, 5, 0, 0, TAU);
  g.fill();
}

/** Waving flag on a pole. */
export function flag(g: G, x: number, y: number, t: number, color: string, h = 50): void {
  g.fillStyle = '#5a3a22';
  g.fillRect(x - 1.5, y - h, 3, h);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x + 1.5, y - h);
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    g.lineTo(x + 1.5 + u * 34, y - h + Math.sin(t * 6 - u * 4) * 4 * u);
  }
  for (let i = 8; i >= 0; i--) {
    const u = i / 8;
    g.lineTo(x + 1.5 + u * 34, y - h + 18 + Math.sin(t * 6 - u * 4) * 4 * u - u * 4);
  }
  g.fill();
}

/** Windmill with spinning sails. */
export function windmill(g: G, x: number, y: number, t: number, roof = '#ff7a66', s = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 26);
  g.fillStyle = '#f2ece4';
  g.beginPath();
  g.moveTo(-16, 0);
  g.lineTo(-9, -70);
  g.lineTo(9, -70);
  g.lineTo(16, 0);
  g.fill();
  g.fillStyle = '#d4c8b8';
  g.beginPath();
  g.moveTo(0, -70);
  g.lineTo(9, -70);
  g.lineTo(16, 0);
  g.lineTo(0, 0);
  g.fill();
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(-13, -70);
  g.lineTo(0, -86);
  g.lineTo(13, -70);
  g.fill();
  g.save();
  g.translate(0, -74);
  g.rotate(t * 1.4);
  for (let i = 0; i < 4; i++) {
    g.rotate(TAU / 4);
    g.fillStyle = '#ffffff';
    g.fillRect(-2, 0, 4, 48);
    g.fillStyle = '#cfe0f0';
    g.fillRect(2, 10, 10, 36);
  }
  g.restore();
  g.fillStyle = '#6b5a8a';
  g.beginPath();
  g.arc(0, -74, 4, 0, TAU);
  g.fill();
  g.restore();
}

/** Campfire with layered flickering flames and a warm glow (pair with emitEmbers). */
export function campfire(g: G, x: number, y: number, t: number): void {
  const f = 1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17) * 0.06;
  const rg = g.createRadialGradient(x, y - 10, 4, x, y - 10, 70 * f);
  rg.addColorStop(0, 'rgba(255,170,80,.5)');
  rg.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(x, y - 10, 70 * f, 0, TAU);
  g.fill();
  g.strokeStyle = '#6b4426';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 14, y + 2);
  g.lineTo(x + 14, y - 4);
  g.moveTo(x - 14, y - 4);
  g.lineTo(x + 14, y + 2);
  g.stroke();
  const flame = (w: number, h: number, c: string, ph: number) => {
    const hh = h * (1 + Math.sin(t * 12 + ph) * 0.12);
    const lean = Math.sin(t * 5 + ph) * 3;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - w, y - 4);
    g.quadraticCurveTo(x - w * 0.8, y - hh * 0.6, x + lean, y - hh);
    g.quadraticCurveTo(x + w * 0.8, y - hh * 0.6, x + w, y - 4);
    g.fill();
  };
  flame(12, 34, '#ff5a2a', 0);
  flame(8, 24, '#ffa62e', 1);
  flame(4, 14, '#fff2b0', 2);
}

/** Simple tent. */
export function tent(g: G, x: number, y: number, s: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 30);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-28, 0);
  g.lineTo(0, -44);
  g.lineTo(28, 0);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.beginPath();
  g.moveTo(0, -44);
  g.lineTo(28, 0);
  g.lineTo(0, 0);
  g.fill();
  g.fillStyle = '#3a2a40';
  g.beginPath();
  g.moveTo(-6, 0);
  g.lineTo(0, -18);
  g.lineTo(6, 0);
  g.fill();
  g.restore();
}

/** Stone tower with crenellations and a lit window. */
export function tower(g: G, x: number, y: number, s: number, t: number, stone = '#6d7486', dark = '#4c5263'): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 20);
  g.fillStyle = stone;
  g.fillRect(-14, -60, 28, 60);
  g.fillStyle = dark;
  g.fillRect(0, -60, 14, 60);
  g.fillStyle = stone;
  for (const cx of [-14, -4, 6]) g.fillRect(cx, -68, 8, 8);
  g.fillStyle = '#ffffff';
  for (const cx of [-14, -4, 6]) g.fillRect(cx, -68, 8, 2.5);
  g.fillStyle = `rgba(255,207,106,${(0.75 + Math.sin(t * 3 + x) * 0.25).toFixed(2)})`;
  g.beginPath();
  g.roundRect(-4, -44, 8, 12, 4);
  g.fill();
  g.restore();
}

/** Glowing crystal cluster. colours: [light, dark]. */
export function crystal(g: G, x: number, y: number, s: number, t: number, c: [string, string] = ['#7cf3ff', '#2fb6d6']): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const pulse = 0.6 + Math.sin(t * 2 + x * 0.05) * 0.25;
  const rg = g.createRadialGradient(0, -20, 2, 0, -20, 40);
  rg.addColorStop(0, `rgba(255,255,255,${(0.35 * pulse).toFixed(2)})`);
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, -20, 40, 0, TAU);
  g.fill();
  const shard = (bx: number, w: number, h: number, lean: number) => {
    g.fillStyle = c[0];
    g.beginPath();
    g.moveTo(bx - w, 0);
    g.lineTo(bx + lean, -h);
    g.lineTo(bx, 0);
    g.fill();
    g.fillStyle = c[1];
    g.beginPath();
    g.moveTo(bx, 0);
    g.lineTo(bx + lean, -h);
    g.lineTo(bx + w, 0);
    g.fill();
  };
  shard(-12, 7, 26, -4);
  shard(12, 7, 30, 5);
  shard(0, 10, 48, 0);
  g.restore();
}

/** Iceberg floating on water (bobs gently). */
export function iceberg(g: G, x: number, y: number, s: number, t: number): void {
  const b = Math.sin(t * 1.2 + x * 0.03) * 2;
  g.save();
  g.translate(x, y + b);
  g.scale(s, s);
  g.fillStyle = 'rgba(255,255,255,.25)';
  g.beginPath();
  g.ellipse(0, 2, 30, 6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#f4fbff';
  g.beginPath();
  g.moveTo(-28, 0);
  g.lineTo(-18, -18);
  g.lineTo(-6, -14);
  g.lineTo(0, -32);
  g.lineTo(12, -20);
  g.lineTo(20, -22);
  g.lineTo(28, 0);
  g.fill();
  g.fillStyle = '#bfdcf0';
  g.beginPath();
  g.moveTo(0, -32);
  g.lineTo(12, -20);
  g.lineTo(20, -22);
  g.lineTo(28, 0);
  g.lineTo(4, 0);
  g.fill();
  g.restore();
}

/** Sailboat that rocks on the water. */
export function boat(g: G, x: number, y: number, s: number, t: number, sail = '#ffffff'): void {
  g.save();
  g.translate(x, y + Math.sin(t * 1.8 + x) * 2);
  g.rotate(Math.sin(t * 1.4 + x) * 0.06);
  g.scale(s, s);
  g.fillStyle = 'rgba(255,255,255,.22)';
  g.beginPath();
  g.ellipse(0, 3, 26, 5, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#a0522d';
  g.beginPath();
  g.moveTo(-22, -6);
  g.lineTo(22, -6);
  g.lineTo(16, 3);
  g.lineTo(-16, 3);
  g.fill();
  g.fillStyle = '#5a3a22';
  g.fillRect(-1, -42, 2, 36);
  g.fillStyle = sail;
  g.beginPath();
  g.moveTo(1, -40);
  g.quadraticCurveTo(14 + Math.sin(t * 2 + x) * 3, -24, 18, -9);
  g.lineTo(1, -9);
  g.fill();
  g.restore();
}

/** A little person (skater, villager, sledder). colours: [coat, hat]. */
export function person(g: G, x: number, y: number, t: number, c: [string, string], lean = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  shadow(g, 0, 0, 7, 0.18);
  g.fillStyle = c[0];
  g.beginPath();
  g.moveTo(-6, 0);
  g.lineTo(6, 0);
  g.lineTo(0, -18);
  g.fill();
  g.fillStyle = '#ffd9b8';
  g.beginPath();
  g.arc(0, -21, 4, 0, TAU);
  g.fill();
  g.fillStyle = c[1];
  g.beginPath();
  g.arc(0, -23, 4.2, Math.PI, 0);
  g.fill();
  g.strokeStyle = c[1];
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-3, -16);
  g.lineTo(-11 - Math.sin(t * 6 + x) * 3, -12);
  g.stroke();
  g.restore();
}

/** Penguin that waddles (set sliding to lie on its belly). */
export function penguin(g: G, x: number, y: number, t: number, ph: number, sliding = false): void {
  g.save();
  g.translate(x, y);
  g.rotate(sliding ? 1.35 : Math.sin(t * 10 + ph) * 0.18);
  if (!sliding) shadow(g, 0, 0, 9, 0.2);
  g.fillStyle = '#ff9a3c';
  g.fillRect(-6, -2, 5, 3);
  g.fillRect(1, -2, 5, 3);
  g.fillStyle = '#1f2a3a';
  g.beginPath();
  g.ellipse(0, -13, 9, 13, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(1.5, -11, 6, 10, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#1f2a3a';
  g.beginPath();
  g.arc(0, -24, 6.5, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(3, -25, 2, 0, TAU);
  g.fill();
  g.fillStyle = '#ff9a3c';
  g.beginPath();
  g.moveTo(5, -23);
  g.lineTo(10, -22);
  g.lineTo(5, -21);
  g.fill();
  g.fillStyle = '#1f2a3a';
  g.save();
  g.translate(-8, -16);
  g.rotate(-0.4 + Math.sin(t * 10 + ph) * 0.35);
  g.fillRect(-2, 0, 4, 11);
  g.restore();
  g.restore();
}

/** Running fox facing left (flip with dir = 1 to face right). */
export function fox(g: G, x: number, y: number, t: number, dir: 1 | -1 = -1, color = '#ff8a3d'): void {
  const bound = Math.abs(Math.sin(t * 9)) * 10;
  g.save();
  g.translate(x, y - bound);
  g.scale(-dir, 1);
  shadow(g, 0, bound, 16, 0.2);
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(0, -10, 16, 8, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(-14, -12);
  g.quadraticCurveTo(-34, -22 + Math.sin(t * 9) * 4, -30, -4);
  g.quadraticCurveTo(-22, -8, -14, -8);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(-30, -6, 3.5, 0, TAU);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(12, -14);
  g.lineTo(26, -12);
  g.lineTo(14, -4);
  g.fill();
  g.beginPath();
  g.moveTo(13, -14);
  g.lineTo(15, -22);
  g.lineTo(19, -14);
  g.fill();
  g.strokeStyle = '#3a2a1a';
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  const leg = Math.sin(t * 18) * 6;
  g.beginPath();
  g.moveTo(8, -4);
  g.lineTo(8 + leg, 4);
  g.moveTo(-8, -4);
  g.lineTo(-8 - leg, 4);
  g.stroke();
  g.restore();
}

/** V-shaped flock of n flapping birds centred at (x, y). */
export function flock(g: G, x: number, y: number, t: number, n = 5, color = '#3d5878', dir: 1 | -1 = 1): void {
  g.strokeStyle = color;
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  const mid = (n - 1) / 2;
  for (let b = 0; b < n; b++) {
    const bx = x - Math.abs(b - mid) * 22 * dir;
    const by = y + Math.abs(b - mid) * 10 + (b - mid) * 2;
    const flap = Math.sin(t * 9 + b * 0.8) * 7;
    g.beginPath();
    g.moveTo(bx - 10, by - flap);
    g.quadraticCurveTo(bx - 4, by - 2 - flap * 0.3, bx, by);
    g.quadraticCurveTo(bx + 4, by - 2 - flap * 0.3, bx + 10, by - flap);
    g.stroke();
  }
}

/** Hot-air balloon with swinging basket. colours: 4 stripes outer to inner. */
export function balloon(g: G, x: number, y: number, t: number, cols: string[] = ['#ff7a66', '#ffc25a', '#6f9cff', '#5fd19b']): void {
  g.save();
  g.translate(x, y + Math.sin(t * 0.7) * 14);
  for (let i = 0; i < cols.length; i++) {
    g.fillStyle = cols[i]!;
    g.beginPath();
    g.ellipse(0, 0, 44 - i * 11, 52, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath();
  g.ellipse(-16, -16, 10, 22, -0.3, 0, TAU);
  g.fill();
  g.rotate(Math.sin(t * 1.4) * 0.08);
  g.strokeStyle = '#6b4a2e';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-22, 40);
  g.lineTo(-10, 72);
  g.moveTo(22, 40);
  g.lineTo(10, 72);
  g.stroke();
  g.fillStyle = '#a0683c';
  g.fillRect(-12, 72, 24, 16);
  g.restore();
}

/** Puffy cloud. */
export function cloud(g: G, x: number, y: number, s: number, color = 'rgba(255,255,255,.92)'): void {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, 70 * s, 22 * s, 0, 0, TAU);
  g.ellipse(x - 26 * s, y - 14 * s, 34 * s, 24 * s, 0, 0, TAU);
  g.ellipse(x + 22 * s, y - 18 * s, 40 * s, 28 * s, 0, 0, TAU);
  g.fill();
}

/** Four-point sparkle; a = 0..1 brightness. */
export function sparkle(g: G, x: number, y: number, r: number, a: number, color = '255,255,255'): void {
  if (a <= 0.05) return;
  g.fillStyle = `rgba(${color},${a.toFixed(2)})`;
  g.beginPath();
  g.moveTo(x, y - r * 1.6);
  g.lineTo(x + r * 0.35, y);
  g.lineTo(x, y + r * 1.6);
  g.lineTo(x - r * 0.35, y);
  g.closePath();
  g.moveTo(x - r * 1.6, y);
  g.lineTo(x, y - r * 0.35);
  g.lineTo(x + r * 1.6, y);
  g.lineTo(x, y + r * 0.35);
  g.fill();
}

/** Frozen pond / lake ellipse with a moving glint. */
export function pond(g: G, x: number, y: number, rx: number, ry: number, t: number, c: [string, string] = ['#d8f1ff', '#9fd2f2']): void {
  g.fillStyle = 'rgba(80,140,190,.45)';
  g.beginPath();
  g.ellipse(x, y + 4, rx + 6, ry + 5, 0, 0, TAU);
  g.fill();
  const grd = g.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
  grd.addColorStop(0, c[0]);
  grd.addColorStop(1, c[1]);
  g.fillStyle = grd;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
  const gx = x - rx + ((t * 60) % (rx * 2.4));
  g.save();
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.clip();
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.beginPath();
  g.ellipse(gx, y - ry * 0.15, 26, 4, -0.2, 0, TAU);
  g.fill();
  g.restore();
}

/** Snowman whose hat hops now and then. */
export function snowman(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 18);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(x, y - 12, 14, 0, TAU);
  g.arc(x, y - 34, 10, 0, TAU);
  g.fill();
  const hop = Math.max(0, Math.sin(t * 3 + x)) ** 8 * 10;
  g.fillStyle = '#2b2f3a';
  g.fillRect(x - 8, y - 54 - hop, 16, 10);
  g.fillRect(x - 11, y - 45 - hop, 22, 3);
  g.fillStyle = '#ff8a2a';
  g.beginPath();
  g.moveTo(x, y - 34);
  g.lineTo(x + 11, y - 32);
  g.lineTo(x, y - 31);
  g.fill();
  g.strokeStyle = '#d33a3a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - 8, y - 25);
  g.quadraticCurveTo(x, y - 21, x + 8, y - 25);
  g.lineTo(x + 12 + Math.sin(t * 5) * 3, y - 16);
  g.stroke();
}

// ---------------------------------------------------------------- particle helpers

/** Call from update() roughly every 0.3s per chimney (use a timer). */
export function emitSmoke(api: TownApi, x: number, y: number): void {
  api.emit({ x, y, vx: 4 + api.rnd.next() * 6 + api.wind * 8, vy: -14 - api.rnd.next() * 8, max: 2.2 + api.rnd.next(), r: 3 + api.rnd.next() * 2, grow: 5, color: '255,255,255', g: -2, kind: 'smoke' });
}

/** Rising sparks from a fire. */
export function emitEmber(api: TownApi, x: number, y: number): void {
  api.emit({ x: x + (api.rnd.next() - 0.5) * 12, y, vx: (api.rnd.next() - 0.5) * 16 + api.wind * 10, vy: -38 - api.rnd.next() * 22, max: 0.9 + api.rnd.next() * 0.7, r: 1.2 + api.rnd.next(), grow: -0.6, color: '255,170,70', g: -6, kind: 'glow' });
}

/** A short burst of sparks (chest opening, splash). */
export function burst(api: TownApi, x: number, y: number, n: number, color = '255,215,90', speed = 70): void {
  for (let i = 0; i < n; i++)
    api.emit({ x, y, vx: (api.rnd.next() - 0.5) * speed * 2, vy: -api.rnd.next() * speed * 1.6, max: 0.6 + api.rnd.next() * 0.4, r: 1.5 + api.rnd.next() * 1.5, grow: -1, color, g: 160, kind: 'glow' });
}

/** Snow puffs kicked up behind a moving thing. */
export function kickSnow(api: TownApi, x: number, y: number, dir: number): void {
  api.emit({ x, y, vx: -dir * (10 + api.rnd.next() * 20), vy: -5 - api.rnd.next() * 15, max: 0.5, r: 1.6, grow: 1, color: '255,255,255', g: 30, kind: 'flake' });
}

/** A repeating timer: returns true about every `every` seconds (pass a stable object per emitter). */
export function every(timer: { next: number }, dt: number, every: number, jitter = 0.3): boolean {
  timer.next -= dt;
  if (timer.next > 0) return false;
  timer.next = every * (1 - jitter / 2 + Math.random() * jitter);
  return true;
}
