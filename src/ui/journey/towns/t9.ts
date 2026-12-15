/**
 * Town 10 · The Frozen Crown: the summit, a royal ice kingdom at sunset.
 * Cast: an ice palace landmark with five translucent spires and glowing windows, a gilded crown
 * turning slowly above it, fireworks rising and bursting in the sky, a royal balloon, flocks and
 * cloud drifts, a crowd of cheering villagers, royal guards marching the road, a reindeer-drawn
 * sleigh, two trumpeters, a frozen fountain with steam, three ice statues (penguin, fox, bear),
 * ice spires and crystals that glint, rose pines, pennant garlands and banners, gold confetti.
 */
import type { Drawable, G, Pt, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import { TAU, balloon, cloud, crystal, every, flag, flock, fox, penguin, pine, pond, shadow, sparkle } from '../lib';

// ---------------------------------------------------------------- state filled in init()
type Spot = Pt & { s: number; ph: number };
let trees: Spot[] = [];
let spires: (Spot & { h: number })[] = [];
let poles: (Pt & { h: number; c: string })[] = [];
let crystals: Pt[] = [];
let villagers: (Pt & { ph: number; c: [string, string] })[] = [];
let statues: Pt[] = [];
let palace: Pt = { x: 0, y: 0 };
let fountain: Pt = { x: 0, y: 0 };
let plaza: Pt & { rx: number; ry: number } = { x: 0, y: 0, rx: 0, ry: 0 };
let crowdAt: Pt = { x: 0, y: 0 };
let sparks: Pt[] = [];
let fwCyc: number[] = [];
const steamT = { next: 0 };
const confT = { next: 0 };
const trumpT = { next: 0 };
const cheerT = { next: 0 };

// ---------------------------------------------------------------- constants
const RISE = 1.1; // seconds a rocket climbs before it bursts
const ROCKETS = [
  { x: 240, apex: 70, P: 6.2, off: 0 },
  { x: 760, apex: 104, P: 7.4, off: 2.3 },
  { x: 1180, apex: 46, P: 5.6, off: 4.1 },
  { x: 1560, apex: 92, P: 8.0, off: 1.2 },
];
const BURST_COLS = ['255,210,90', '255,120,170', '120,240,255']; // gold, pink, cyan
const BANNER_COLS = ['#ff5e7a', '#ffd23f', '#8a6bff'];
const COATS: [string, string][] = [
  ['#ff8aa8', '#ffd23f'],
  ['#8a6bff', '#fff0f5'],
  ['#ffb84d', '#7a3b5e'],
  ['#5fd1e0', '#ff5e7a'],
  ['#ffffff', '#8a6bff'],
];
const CRYSTAL_A: [string, string] = ['#9ff5ff', '#37c8e6'];
const CRYSTAL_B: [string, string] = ['#ffd6f0', '#ff7ab5'];
const PALACE_SPIRES: [number, number][] = [
  [-62, 50],
  [-31, 92],
  [0, 150],
  [31, 92],
  [62, 50],
];

// ---------------------------------------------------------------- helpers
/** Where a trumpeter's horn sits; the trumpet lifts and drops slowly. */
function liftOf(t: number, side: number): number {
  return (Math.sin(t * 0.9 + side) * 0.5 + 0.5) * 4;
}
function hornAt(x: number, y: number, t: number, side: number): Pt {
  return { x: x + 21, y: y - 30 - liftOf(t, side) };
}

/** Distance along the road for the sleigh; it loops before the end so the reindeer stay on the road. */
function sleighD(t: number, roadLen: number): number {
  return (t * 34) % (roadLen - 240);
}

/** Ice spire: a tall translucent shard with a glint at its tip. */
function iceSpire(g: G, x: number, y: number, s: number, h: number, t: number, ph: number): void {
  const H = h * s;
  shadow(g, x, y, 14 * s, 0.16);
  g.save();
  g.globalAlpha = 0.92;
  g.fillStyle = '#eaf9ff';
  g.beginPath();
  g.moveTo(x - 12 * s, y);
  g.lineTo(x, y - H);
  g.lineTo(x, y);
  g.fill();
  g.fillStyle = '#9fd8f2';
  g.beginPath();
  g.moveTo(x, y - H);
  g.lineTo(x + 12 * s, y);
  g.lineTo(x, y);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.75)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x - 4 * s, y - H * 0.35);
  g.lineTo(x + 1 * s, y - H * 0.6);
  g.stroke();
  g.restore();
  sparkle(g, x, y - H - 2, 2.5 + s, 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 + ph)));
}

/** Pennant hanging from a palace wall, swaying in the wind. */
function banner(g: G, x: number, y: number, t: number, col: string): void {
  const w = Math.sin(t * 2.4 + x * 0.05) * 3;
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x - 7, y);
  g.lineTo(x + 7, y);
  g.lineTo(x + 7 + w, y + 40);
  g.quadraticCurveTo(x + w * 0.3, y + 33, x - 7 + w, y + 42);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.arc(x + w * 0.5, y + 16, 3, 0, TAU);
  g.fill();
}

/** The ice palace: wings, a keep, five translucent spires, glowing windows and an arched gate. */
function drawPalace(g: G, bx: number, by: number, t: number): void {
  shadow(g, bx, by, 150, 0.22);
  const aura = g.createRadialGradient(bx, by - 170, 30, bx, by - 170, 200);
  aura.addColorStop(0, 'rgba(255,230,245,.35)');
  aura.addColorStop(1, 'rgba(255,230,245,0)');
  g.fillStyle = aura;
  g.beginPath();
  g.arc(bx, by - 170, 200, 0, TAU);
  g.fill();
  // wings
  g.fillStyle = '#ffe2ef';
  g.fillRect(bx - 124, by - 74, 52, 74);
  g.fillRect(bx + 72, by - 74, 52, 74);
  g.fillStyle = 'rgba(160,100,150,.14)';
  g.fillRect(bx + 100, by - 74, 24, 74);
  g.fillStyle = '#ff7aa2';
  g.beginPath();
  g.moveTo(bx - 130, by - 72);
  g.lineTo(bx - 98, by - 104);
  g.lineTo(bx - 66, by - 72);
  g.fill();
  g.beginPath();
  g.moveTo(bx + 66, by - 72);
  g.lineTo(bx + 98, by - 104);
  g.lineTo(bx + 130, by - 72);
  g.fill();
  // keep
  g.fillStyle = '#fff6fb';
  g.fillRect(bx - 74, by - 120, 148, 120);
  g.fillStyle = 'rgba(160,100,150,.14)';
  g.fillRect(bx + 22, by - 120, 52, 120);
  g.fillStyle = '#ff5e7a';
  for (let i = 0; i < 7; i++) g.fillRect(bx - 70 + i * 22, by - 130, 12, 12);
  // translucent spires
  for (const [dx, h] of PALACE_SPIRES) {
    const x = bx + dx;
    const tip = by - 130 - h;
    g.save();
    g.globalAlpha = 0.9;
    g.fillStyle = '#e8f8ff';
    g.beginPath();
    g.moveTo(x - 14, by - 130);
    g.lineTo(x, tip);
    g.lineTo(x, by - 130);
    g.fill();
    g.fillStyle = '#9fd6ef';
    g.beginPath();
    g.moveTo(x, tip);
    g.lineTo(x + 14, by - 130);
    g.lineTo(x, by - 130);
    g.fill();
    g.restore();
    sparkle(g, x, tip - 2, 3.5, 0.5 + 0.5 * Math.sin(t * 2.4 + dx));
  }
  // glowing windows on the keep and wings
  for (const wx of [-50, -20, 14, 44]) {
    g.fillStyle = `rgba(255,208,140,${(0.6 + Math.sin(t * 2 + wx) * 0.35).toFixed(2)})`;
    g.beginPath();
    g.roundRect(bx + wx - 5, by - 100, 10, 18, 5);
    g.fill();
  }
  for (const wx of [-100, 100]) {
    g.fillStyle = `rgba(255,208,140,${(0.6 + Math.sin(t * 2.6 + wx) * 0.3).toFixed(2)})`;
    g.beginPath();
    g.roundRect(bx + wx - 5, by - 52, 10, 16, 5);
    g.fill();
  }
  // arched gate
  g.fillStyle = '#8a4f73';
  g.beginPath();
  g.roundRect(bx - 16, by - 36, 32, 36, [16, 16, 0, 0]);
  g.fill();
  g.fillStyle = `rgba(255,208,140,${(0.6 + Math.sin(t * 3) * 0.2).toFixed(2)})`;
  g.beginPath();
  g.roundRect(bx - 9, by - 30, 18, 26, [9, 9, 0, 0]);
  g.fill();
  banner(g, bx - 52, by - 100, t, '#ff5e7a');
  banner(g, bx + 52, by - 100, t + 1, '#8a6bff');
}

/** A gilded crown turning slowly and bobbing above the palace, with sparkles orbiting it. */
function drawCrown(g: G, cx: number, cy: number, t: number): void {
  const y0 = cy + Math.sin(t * 1.1) * 6;
  const pulse = 0.6 + Math.sin(t * 2) * 0.25;
  const glow = g.createRadialGradient(cx, y0 - 18, 6, cx, y0 - 18, 60);
  glow.addColorStop(0, `rgba(255,220,110,${(0.45 * pulse).toFixed(2)})`);
  glow.addColorStop(1, 'rgba(255,220,110,0)');
  g.fillStyle = glow;
  g.beginPath();
  g.arc(cx, y0 - 18, 60, 0, TAU);
  g.fill();
  g.save();
  g.translate(cx, y0);
  g.rotate(Math.sin(t * 0.5) * 0.22);
  g.fillStyle = '#ffc93c';
  g.beginPath();
  g.moveTo(-24, -10);
  g.lineTo(-27, -36);
  g.lineTo(-13, -22);
  g.lineTo(0, -42);
  g.lineTo(13, -22);
  g.lineTo(27, -36);
  g.lineTo(24, -10);
  g.closePath();
  g.fill();
  g.fillStyle = '#e0a020';
  g.fillRect(-24, -10, 48, 10);
  g.fillStyle = '#ffe27a';
  g.fillRect(-24, -10, 48, 3);
  g.fillStyle = '#ff5e7a';
  g.beginPath();
  g.arc(0, -5, 3.2, 0, TAU);
  g.fill();
  g.fillStyle = '#6ff0ff';
  g.beginPath();
  g.arc(-13, -5, 2.6, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(13, -5, 2.6, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  for (const [px, py] of [
    [-27, -36],
    [0, -42],
    [27, -36],
  ] as const) {
    g.beginPath();
    g.arc(px, py, 2, 0, TAU);
    g.fill();
  }
  g.restore();
  for (let k = 0; k < 6; k++) {
    const a = t * 0.8 + (k * TAU) / 6;
    sparkle(g, cx + Math.cos(a) * 46, y0 - 18 + Math.sin(a) * 22, 3, 0.5 + 0.5 * Math.sin(t * 3 + k));
  }
}

/** Frozen fountain: an icy basin, a tiered ice column, a frozen spray of shards and glints. */
function drawFountain(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 62, 0.2);
  g.fillStyle = '#ffd6e4';
  g.beginPath();
  g.ellipse(x, y, 58, 16, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#f3a6c4';
  g.beginPath();
  g.ellipse(x, y + 3, 58, 16, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = '#d7f2ff';
  g.beginPath();
  g.ellipse(x, y - 1, 48, 11, 0, 0, TAU);
  g.fill();
  // ice surface glint sliding across the basin
  g.fillStyle = 'rgba(255,255,255,.7)';
  g.beginPath();
  g.ellipse(x - 40 + ((t * 30) % 80), y - 1, 12, 2, 0, 0, TAU);
  g.fill();
  // tiered column of ice
  for (let i = 0; i < 3; i++) {
    const w = 16 - i * 4;
    const yb = y - 6 - i * 18;
    const yt = yb - 18;
    g.fillStyle = '#eefaff';
    g.beginPath();
    g.moveTo(x - w, yb);
    g.lineTo(x - w * 0.6, yt);
    g.lineTo(x, yt);
    g.lineTo(x, yb);
    g.fill();
    g.fillStyle = '#a8dcf2';
    g.beginPath();
    g.moveTo(x, yb);
    g.lineTo(x, yt);
    g.lineTo(x + w * 0.6, yt);
    g.lineTo(x + w, yb);
    g.fill();
  }
  // frozen spray: shards fanning out from the top, twinkling at their tips
  const top = y - 66;
  g.strokeStyle = '#dff6ff';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const off = (k - 3) * 9;
    const tipX = x + off;
    const tipY = top + Math.abs(k - 3) * 6 + (k % 2) * 4;
    g.beginPath();
    g.moveTo(x, top);
    g.lineTo(tipX, tipY);
    g.stroke();
    sparkle(g, tipX, tipY, 2.2, 0.5 + 0.5 * Math.sin(t * 3 + k));
  }
}

/** Shared pedestal under each ice statue. */
function pedestal(g: G, x: number, y: number, w: number): void {
  shadow(g, x, y, w * 0.7, 0.18);
  g.fillStyle = '#eaf8ff';
  g.beginPath();
  g.roundRect(x - w / 2, y - 14, w, 14, 3);
  g.fill();
  g.fillStyle = 'rgba(40,70,120,.15)';
  g.fillRect(x - w / 2, y - 4, w, 4);
}

/** Two glints that twinkle on a statue. */
function statueGlint(g: G, x: number, y: number, h: number, t: number, ph: number): void {
  sparkle(g, x - 8 + Math.sin(t * 1.3 + ph) * 5, y - h * 0.7, 3.5, Math.max(0, Math.sin(t * 2.6 + ph)));
  sparkle(g, x + 10, y - h * 0.4, 2.6, Math.max(0, Math.sin(t * 2.1 + ph + 2)));
}

function iceStatuePenguin(g: G, x: number, y: number, t: number): void {
  pedestal(g, x, y, 26);
  g.save();
  g.translate(x, y - 14);
  g.scale(2.3, 2.3);
  penguin(g, 0, 0, t, 0);
  g.fillStyle = 'rgba(200,240,255,.35)';
  g.beginPath();
  g.ellipse(0, -13, 9, 13, 0, 0, TAU);
  g.fill();
  g.restore();
  statueGlint(g, x, y, 60, t, 0);
}

function iceStatueFox(g: G, x: number, y: number, t: number): void {
  pedestal(g, x, y, 40);
  g.save();
  g.translate(x + 4, y - 14);
  g.scale(2.1, 2.1);
  fox(g, 0, 0, 0, 1);
  g.fillStyle = 'rgba(200,240,255,.3)';
  g.beginPath();
  g.ellipse(-4, -10, 14, 8, 0, 0, TAU);
  g.fill();
  g.restore();
  statueGlint(g, x, y, 44, t, 1.7);
}

function iceStatueBear(g: G, x: number, y: number, t: number): void {
  pedestal(g, x, y, 34);
  g.save();
  g.translate(x, y - 14);
  g.scale(1.6, 1.6);
  g.fillStyle = '#e8f7ff';
  g.beginPath();
  g.ellipse(0, -14, 13, 14, 0, 0, TAU); // body
  g.fill();
  g.fillStyle = '#b5dcef';
  g.beginPath();
  g.ellipse(4, -12, 6, 9, 0, 0, TAU); // belly shade
  g.fill();
  g.fillStyle = '#e8f7ff';
  g.beginPath();
  g.ellipse(-12, -16, 4, 8, 0.3, 0, TAU); // arms
  g.fill();
  g.beginPath();
  g.ellipse(12, -16, 4, 8, -0.3, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(-6, -2, 4, 3, 0, 0, TAU); // legs
  g.fill();
  g.beginPath();
  g.ellipse(6, -2, 4, 3, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(0, -32, 10, 0, TAU); // head
  g.fill();
  g.fillStyle = '#d3ecfa';
  g.beginPath();
  g.arc(-7, -40, 4, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(7, -40, 4, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(0, -27, 5, 4, 0, 0, TAU); // muzzle
  g.fill();
  g.fillStyle = '#2b3a55';
  g.beginPath();
  g.arc(0, -29, 1.6, 0, TAU);
  g.fill();
  g.restore();
  statueGlint(g, x, y, 56, t, 3.1);
}

/** Royal guard in a bearskin hat, marching with a spear. */
function guard(g: G, x: number, y: number, t: number, ph: number, color: string): void {
  const step = Math.sin(t * 9 + ph);
  g.save();
  g.translate(x, y);
  shadow(g, 0, 0, 7, 0.18);
  g.strokeStyle = '#2b2f3a';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-2, -7);
  g.lineTo(-2 + step * 3, 0);
  g.moveTo(2, -7);
  g.lineTo(2 - step * 3, 0);
  g.stroke();
  g.fillStyle = color;
  g.fillRect(-5, -19, 10, 12);
  g.fillStyle = '#ffd23f';
  g.fillRect(-5, -19, 10, 3);
  g.fillStyle = '#ffd9b8';
  g.beginPath();
  g.arc(0, -23, 3.6, 0, TAU);
  g.fill();
  g.fillStyle = '#2b2f3a';
  g.fillRect(-4.5, -31, 9, 8);
  g.fillStyle = '#ff5e7a';
  g.beginPath();
  g.moveTo(0, -31);
  g.lineTo(4 + step, -37);
  g.lineTo(0, -34);
  g.fill();
  g.strokeStyle = '#7a5535';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(6, -4);
  g.lineTo(7 + step, -40);
  g.stroke();
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.moveTo(7 + step, -42);
  g.lineTo(5 + step, -36);
  g.lineTo(9 + step, -36);
  g.fill();
  g.restore();
}

/** Trumpeter in ceremonial dress, one arm raised with a gold trumpet. */
function trumpeter(g: G, x: number, y: number, t: number, side: number): void {
  const lift = liftOf(t, side);
  const coat = side < 0 ? '#ffd23f' : '#ff5e7a';
  g.save();
  g.translate(x, y);
  shadow(g, 0, 0, 7, 0.18);
  g.fillStyle = coat;
  g.beginPath();
  g.moveTo(-6, 0);
  g.lineTo(6, 0);
  g.lineTo(4, -18);
  g.lineTo(-4, -18);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffd9b8';
  g.beginPath();
  g.arc(0, -22, 4, 0, TAU);
  g.fill();
  g.fillStyle = '#2b2f3a';
  g.fillRect(-4.5, -29, 9, 5);
  g.fillStyle = '#8a6bff';
  g.beginPath();
  g.arc(0, -31, 2, 0, TAU); // hat pompom
  g.fill();
  g.strokeStyle = coat;
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-4, -15);
  g.lineTo(-7, -8);
  g.moveTo(4, -15);
  g.lineTo(9, -26 - lift);
  g.stroke();
  g.strokeStyle = '#ffc93c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(9, -26 - lift);
  g.lineTo(20, -30 - lift);
  g.stroke();
  g.fillStyle = '#ffc93c';
  g.beginPath();
  g.ellipse(21, -30 - lift, 3, 5, 0.2, 0, TAU);
  g.fill();
  g.restore();
}

/** Villager cheering: hopping, with both arms thrown up and waving. */
function cheer(g: G, x: number, y: number, t: number, ph: number, c: [string, string]): void {
  const hop = Math.max(0, Math.sin(t * 5 + ph)) ** 2 * 5;
  const wave = Math.sin(t * 9 + ph) * 3;
  g.save();
  g.translate(x, y);
  shadow(g, 0, 0, 7, 0.18);
  g.translate(0, -hop);
  g.fillStyle = c[0];
  g.beginPath();
  g.moveTo(-6, 0);
  g.lineTo(6, 0);
  g.lineTo(4, -16);
  g.lineTo(-4, -16);
  g.closePath();
  g.fill();
  g.strokeStyle = c[0];
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-4, -14);
  g.lineTo(-9, -28 + wave);
  g.moveTo(4, -14);
  g.lineTo(9, -28 - wave);
  g.stroke();
  g.fillStyle = '#ffd9b8';
  g.beginPath();
  g.arc(0, -20, 4, 0, TAU);
  g.fill();
  g.fillStyle = c[1];
  g.beginPath();
  g.arc(0, -22, 4.2, Math.PI, 0);
  g.fill();
  g.restore();
}

/** Reindeer running along the road, harness bells jingling (faces right, ahead of the sleigh). */
function reindeer(g: G, x: number, y: number, t: number, ph: number): void {
  const step = Math.sin(t * 9 + ph);
  g.save();
  g.translate(x, y);
  shadow(g, 0, 0, 14, 0.18);
  g.strokeStyle = '#7a4e30';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-7, -8);
  g.lineTo(-7 + step * 4, 0);
  g.moveTo(-3, -8);
  g.lineTo(-3 - step * 4, 0);
  g.moveTo(5, -8);
  g.lineTo(5 - step * 4, 0);
  g.moveTo(9, -8);
  g.lineTo(9 + step * 4, 0);
  g.stroke();
  g.fillStyle = '#c28a5c';
  g.beginPath();
  g.ellipse(0, -14, 13, 7, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(12, -22, 5, 6.5, 0.3, 0, TAU);
  g.fill();
  g.fillStyle = '#e0a878';
  g.beginPath();
  g.ellipse(18, -25, 6, 4.4, 0.2, 0, TAU);
  g.fill();
  g.fillStyle = '#ff3d5a';
  g.beginPath();
  g.arc(23, -26, 1.8, 0, TAU);
  g.fill();
  g.strokeStyle = '#6b4426';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(16, -29);
  g.lineTo(13, -38);
  g.moveTo(13, -36);
  g.lineTo(9, -37);
  g.moveTo(15, -32);
  g.lineTo(20, -38);
  g.moveTo(19, -36);
  g.lineTo(24, -36);
  g.stroke();
  g.fillStyle = '#fff6ee';
  g.beginPath();
  g.arc(-13, -16, 2.2, 0, TAU);
  g.fill();
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.arc(-16, -14 + Math.abs(step) * 1.5, 1.8, 0, TAU);
  g.fill();
  g.restore();
}

/** Royal sleigh: a rose basket with gold trim, a waving passenger and a gift box. */
function sleigh(g: G, x: number, y: number, t: number): void {
  g.save();
  g.translate(x, y);
  shadow(g, 0, 0, 30, 0.18);
  g.strokeStyle = '#ffd23f';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-26, -3);
  g.quadraticCurveTo(-18, 2, 26, -3);
  g.stroke();
  g.fillStyle = '#ff5e7a';
  g.beginPath();
  g.moveTo(-22, -30);
  g.lineTo(24, -30);
  g.lineTo(18, -6);
  g.lineTo(-18, -6);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffd23f';
  g.fillRect(-22, -31, 46, 3);
  g.fillStyle = '#8a6bff';
  g.fillRect(-9, -36, 10, 7);
  g.fillStyle = '#ffd9b8';
  g.beginPath();
  g.arc(-4, -41, 4, 0, TAU);
  g.fill();
  g.strokeStyle = '#8a6bff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(1, -34);
  g.lineTo(6, -44 + Math.sin(t * 6) * 2);
  g.stroke();
  g.fillStyle = '#6fd1ff';
  g.fillRect(8, -22, 8, 8);
  g.fillStyle = '#ffd23f';
  g.fillRect(11.5, -22, 1, 8);
  g.restore();
  sparkle(g, x - 26, y - 34, 3, 0.4 + 0.4 * Math.sin(t * 5));
}

/** Pennant garland: waves between two neighbouring poles. */
function garland(g: G, ax: number, ay: number, bx: number, by: number, t: number, i: number): void {
  const sag = 14;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2 + sag;
  g.strokeStyle = 'rgba(90,50,70,.6)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(ax, ay);
  g.quadraticCurveTo(mx, my, bx, by);
  g.stroke();
  for (let j = 1; j <= 5; j++) {
    const u = j / 6;
    const px = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * bx;
    const py = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * by;
    const wv = Math.sin(t * 4 + i + j) * 2.2;
    g.fillStyle = BANNER_COLS[(i + j) % BANNER_COLS.length]!;
    g.beginPath();
    g.moveTo(px - 4, py);
    g.lineTo(px + 4, py + wv * 0.3);
    g.lineTo(px, py + 9 + wv * 0.2);
    g.fill();
  }
}

// ---------------------------------------------------------------- the scene
const scene: TownScene = {
  sky: ['#ff6f8e', '#ffb38a', '#ffe7c2'],
  mountains: { far: ['#a24f9e', '#7d3f8c'], mid: ['#c46fb3', '#9a4f9c'], cap: '#ffd9ea' },
  ground: ['#fff3f7', '#f4cfdb'],
  road: { edge: '#c79aa8', fill: '#f5d8e0', dash: '#fff4f8' },
  celestial: 'sun',
  snow: 0.4,

  init(api) {
    const r = api.rnd;
    // big features first, so the scatter of small props avoids them
    palace = api.place(130, 1300, 1720, HORIZON + 90, WH - 80);
    fountain = api.place(60, 150, 620, HORIZON + 70, WH - 50);
    plaza = { ...fountain, rx: 96, ry: 26 };
    crowdAt = api.place(80, 620, 1000, HORIZON + 70, WH - 40);
    statues = [api.place(38), api.place(38), api.place(38)];
    crystals = api.scatter(4, 120);
    spires = api.scatter(8, 90, HORIZON + 30, WH - 30).map((p) => ({ ...p, s: 0.8 + r.next() * 0.5, h: 70 + r.next() * 80, ph: r.next() * TAU }));
    trees = api.scatter(60, 34, HORIZON + 18, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    poles = api
      .scatter(6, 180, HORIZON + 60, WH - 40)
      .sort((a, b) => a.x - b.x)
      .map((p, i) => ({ ...p, h: 58 + (i % 2) * 14, c: BANNER_COLS[i % BANNER_COLS.length]! }));
    villagers = Array.from({ length: 22 }, (_, i) => ({
      x: crowdAt.x + (r.next() - 0.5) * 170,
      y: crowdAt.y + (r.next() - 0.5) * 44,
      ph: r.next() * TAU,
      c: COATS[i % COATS.length]!,
    })).sort((a, b) => a.y - b.y);
    sparks = Array.from({ length: 36 }, () => ({ x: r.next() * TW, y: HORIZON + 24 + r.next() * (WH - HORIZON - 40) }));
    fwCyc = [];
    steamT.next = 0;
    confT.next = 0;
    trumpT.next = 0;
    cheerT.next = 0;
  },

  update(t, dt, api) {
    // steam rising off the frozen fountain
    if (every(steamT, dt, 0.14)) {
      api.emit({
        x: fountain.x + (Math.random() - 0.5) * 16,
        y: fountain.y - 66,
        vx: 6 + api.wind * 10 + (Math.random() - 0.5) * 6,
        vy: -18 - Math.random() * 10,
        max: 2.6,
        r: 4,
        grow: 6,
        color: '255,226,236',
        g: -2,
        kind: 'smoke',
      });
    }
    // fireworks: a burst each time a rocket reaches its apex
    for (let i = 0; i < ROCKETS.length; i++) {
      const R = ROCKETS[i]!;
      const c = Math.floor((t + R.off - RISE) / R.P);
      const prev = fwCyc[i];
      fwCyc[i] = c;
      if (prev !== undefined && c !== prev) {
        const col = BURST_COLS[((c % 3) + 3) % 3]!;
        const n = 28;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU + Math.random() * 0.15;
          const sp = 55 + Math.random() * 35;
          api.emit({
            x: R.x,
            y: R.apex,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            max: 1.1 + Math.random() * 0.5,
            r: 1.6 + Math.random() * 1.4,
            grow: -1.1,
            color: k % 5 === 0 ? '255,255,255' : col,
            g: 46,
            kind: 'glow',
          });
        }
      }
    }
    // gold and pink confetti drifting down from the sky
    if (every(confT, dt, 0.22)) {
      api.emit({
        x: Math.random() * TW,
        y: -40 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 20 + api.wind * 12,
        vy: 10 + Math.random() * 10,
        max: 5,
        r: 2.2,
        grow: 0,
        color: Math.random() < 0.5 ? '255,205,80' : '255,140,180',
        g: 14,
        kind: 'flake',
      });
    }
    // trumpet notes
    if (every(trumpT, dt, 1.5)) {
      for (const side of [-1, 1]) {
        const h = hornAt(palace.x + side * 105, palace.y + 8, t, side);
        api.emit({ x: h.x, y: h.y, vx: 10 + Math.random() * 8, vy: -24 - Math.random() * 10, max: 1.2, r: 2.2, grow: 0.6, color: '255,215,90', g: -6, kind: 'glow' });
      }
    }
    // the crowd throws a little gold spray up when it cheers
    if (every(cheerT, dt, 4.2)) {
      for (let k = 0; k < 12; k++) {
        api.emit({
          x: crowdAt.x + (Math.random() - 0.5) * 120,
          y: crowdAt.y - 20,
          vx: (Math.random() - 0.5) * 80,
          vy: -60 - Math.random() * 50,
          max: 1.1,
          r: 1.8,
          grow: -0.8,
          color: '255,215,90',
          g: 150,
          kind: 'glow',
        });
      }
    }
  },

  drawSky(g, t) {
    for (let i = 0; i < 4; i++) {
      const x = ((i * 480 + t * (5 + i * 2)) % (TW + 600)) - 300;
      cloud(g, x, 40 + i * 30, 0.7 + (i % 2) * 0.3, 'rgba(255,236,244,.85)');
    }
    balloon(g, TW * 0.6 + Math.sin(t * 0.06) * 240, 132, t, ['#ff5e7a', '#ffd23f', '#ffffff', '#8a6bff']);
    flock(g, ((t * 42) % (TW + 800)) - 400, 84, t, 5, '#7a3b5e', 1);
    flock(g, TW + 400 - ((t * 32 + 500) % (TW + 800)), 146, t + 2, 4, '#7a3b5e', -1);
    // rockets climbing to their apex
    for (const R of ROCKETS) {
      const ph = (t + R.off) % R.P;
      if (ph >= RISE) continue;
      const u = ph / RISE;
      const e = 1 - (1 - u) * (1 - u);
      const y = 230 + (R.apex - 230) * e;
      for (let j = 1; j <= 6; j++) {
        g.fillStyle = `rgba(255,220,160,${(0.5 - j * 0.07).toFixed(2)})`;
        g.beginPath();
        g.arc(R.x, y + j * 6, 2.2 - j * 0.25, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#fff6d8';
      g.beginPath();
      g.arc(R.x, y, 2.6, 0, TAU);
      g.fill();
    }
  },

  drawGround(g, t) {
    // soft drifts of snow
    g.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      g.ellipse((i * 331) % TW, HORIZON + 40 + ((i * 97) % (WH - HORIZON - 60)), 60 + ((i * 53) % 80), 8, 0, 0, TAU);
      g.fill();
    }
    // sunset light bands sliding across the snow
    g.fillStyle = 'rgba(255,150,130,.08)';
    for (let i = 0; i < 3; i++) {
      const x = ((i * 700 + t * 14) % (TW + 600)) - 300;
      g.beginPath();
      g.ellipse(x, HORIZON + 130 + i * 110, 200, 30, 0, 0, TAU);
      g.fill();
    }
    // red carpet from the palace gate, with a shimmer running down it
    const cx = palace.x;
    const cy = palace.y;
    g.fillStyle = '#ff7fa0';
    g.beginPath();
    g.moveTo(cx - 14, cy);
    g.lineTo(cx + 14, cy);
    g.lineTo(cx + 34, cy + 70);
    g.lineTo(cx - 34, cy + 70);
    g.closePath();
    g.fill();
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 14, cy);
    g.lineTo(cx - 34, cy + 70);
    g.moveTo(cx + 14, cy);
    g.lineTo(cx + 34, cy + 70);
    g.stroke();
    sparkle(g, cx - 30 + ((t * 40) % 60), cy + 36, 3, 0.8);
    // frozen plaza around the fountain
    pond(g, plaza.x, plaza.y + 2, plaza.rx, plaza.ry, t, ['#ffe6f0', '#f3a6c4']);
    // twinkles on the snow
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i]!;
      sparkle(g, p.x, p.y, 2.2, Math.max(0, Math.sin(t * 1.7 + i * 2.3)) * 0.9, '255,240,246');
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sway = api.wind * 0.04;
    const roadLen = api.roadLength;

    for (const p of trees) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.3 + p.ph) * 0.03, ['#f7829f', '#c9557a', '#fff5f8']) });
    for (const p of spires) out.push({ y: p.y, draw: (g) => iceSpire(g, p.x, p.y, p.s, p.h, t, p.ph) });
    for (const [i, p] of crystals.entries()) out.push({ y: p.y, draw: (g) => crystal(g, p.x, p.y, 1.1, t + i, i % 2 ? CRYSTAL_B : CRYSTAL_A) });
    for (const p of poles) out.push({ y: p.y, draw: (g) => flag(g, p.x, p.y, t + p.x * 0.01, p.c, p.h) });

    const sp = statues[0]!;
    const sf = statues[1]!;
    const sb = statues[2]!;
    out.push({ y: sp.y, draw: (g) => iceStatuePenguin(g, sp.x, sp.y, t) });
    out.push({ y: sf.y, draw: (g) => iceStatueFox(g, sf.x, sf.y, t) });
    out.push({ y: sb.y, draw: (g) => iceStatueBear(g, sb.x, sb.y, t) });

    out.push({ y: fountain.y, draw: (g) => drawFountain(g, fountain.x, fountain.y, t) });

    // the palace, with the crown floating above it
    out.push({ y: palace.y, draw: (g) => drawPalace(g, palace.x, palace.y, t) });
    out.push({ y: palace.y + 1, draw: (g) => drawCrown(g, palace.x, palace.y - 300, t) });
    for (const side of [-1, 1]) {
      const x = palace.x + side * 105;
      const y = palace.y + 8;
      out.push({ y, draw: (g) => trumpeter(g, x, y, t, side) });
    }

    // the crowd cheering
    for (const v of villagers) out.push({ y: v.y, draw: (g) => cheer(g, v.x, v.y, t, v.ph, v.c) });

    // royal guards marching along the road, alternating sides
    for (let k = 0; k < 6; k++) {
      const d = (t * 22 + k * (roadLen / 6)) % roadLen;
      const p = api.roadAt(d);
      const off = (k % 2 ? 1 : -1) * 24;
      const gx = p.x - Math.sin(p.a) * off;
      const gy = p.y + Math.cos(p.a) * off;
      out.push({ y: gy, draw: (g) => guard(g, gx, gy, t, k * 1.3, k % 2 ? '#ff5e7a' : '#8a6bff') });
    }

    // sleigh pulled by three reindeer along the road
    const sd = sleighD(t, roadLen);
    const sp2 = api.roadAt(sd);
    out.push({ y: sp2.y + 2, draw: (g) => sleigh(g, sp2.x, sp2.y, t) });
    for (let i = 0; i < 3; i++) {
      const p = api.roadAt(sd + 36 + i * 22);
      out.push({ y: p.y + 1, draw: (g) => reindeer(g, p.x, p.y, t, i * 0.9) });
    }

    return out;
  },

  drawFront(g, t) {
    // pennant garlands between neighbouring poles
    for (let i = 0; i < poles.length - 1; i++) {
      const a = poles[i]!;
      const b = poles[i + 1]!;
      garland(g, a.x, a.y - a.h + 4, b.x, b.y - b.h + 4, t, i);
    }
  },
};

export default scene;
