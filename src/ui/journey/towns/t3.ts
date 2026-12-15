/**
 * Town 4 · Pinecrest: a deep snowy forest town on a bright, sunny day.
 * Cast: a dense forest of 150+ pines (two shades, several sizes, swaying with the wind) that leaves the road clear,
 * three log cabins with chimney smoke, a sawmill (spinning saw blade, a log that slides in, boards flying out),
 * a waterwheel turning on a flowing stream, a lumberjack chopping with wood chips, a treehouse with a rope ladder
 * and a swinging lantern, deer that walk and pause to graze, a lumbering bear, two owls that blink and turn their
 * heads, squirrels hopping between trunks, a woodpecker pecking, snow clumps falling off branches, sky clouds and
 * bird flocks, and the landmark: a giant ancient pine with a lit treehouse village (swaying rope bridge, glowing
 * windows, lanterns, villagers, chimney smoke and a flag on top).
 */
import type { Drawable, G, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import { TAU, cabin, cloud, emitSmoke, every, flag, flock, person, pine, rock, shadow, sparkle } from '../lib';

type Tree = Pt & { s: number; ph: number; c: [string, string, string] };

const LIGHT: [string, string, string] = ['#5cc795', '#3a9a70', '#ffffff'];
const DEEP: [string, string, string] = ['#2c7556', '#1c5a41', '#e9f8ef'];
const DEER_COLS = ['#c98a55', '#b5763f', '#d49a62'];
const THEME = '#7ee0a0';
const CHOP_PERIOD = 2.6;
const CHOP_IMPACT = 0.82;
/** Crown tiers of the landmark pine: [tip y, bottom y, half width], local to its base. */
const CROWN: [number, number, number][] = [
  [-350, -270, 38],
  [-312, -226, 62],
  [-262, -176, 84],
  [-212, -130, 104],
  [-164, -98, 120],
  [-120, -60, 138],
];
/** Broadleaf canopy blobs of the treehouse tree: [x, y, radius, colour], local to the canopy origin. */
const BLOBS: [number, number, number, string][] = [
  [0, -40, 52, '#3f9e72'],
  [-44, -6, 40, '#3f9e72'],
  [44, -10, 42, '#2c7556'],
  [0, -80, 46, '#5cc795'],
  [-22, -64, 34, '#5cc795'],
  [26, -66, 36, '#3f9e72'],
];

// ---------------------------------------------------------------- state filled in init()
let trees: Tree[] = [];
let landmark: Pt = { x: 0, y: 0 };
let mill: Pt = { x: 0, y: 0 };
let streamY0 = 0;
let treehouse: Pt = { x: 0, y: 0 };
let jack: Pt = { x: 0, y: 0 };
let cabins: (Pt & { s: number; timer: { next: number } })[] = [];
let rocks: (Pt & { s: number })[] = [];
let deer: { a: number; b: number; y: number; s: number; ph: number; col: string }[] = [];
let bear: { a: number; b: number; y: number; ph: number } = { a: 0, b: 0, y: 0, ph: 0 };
let owls: { tree: Tree; side: number; ph: number }[] = [];
let squirrels: { A: Tree; B: Tree; ph: number }[] = [];
let woodpeckers: { tree: Tree; ph: number }[] = [];
let sparkles: Pt[] = [];
let drifts: (Pt & { rx: number })[] = [];
const sawTimer = { next: 0 };
const sprayTimer = { next: 0 };
const clumpTimer = { next: 0 };
const landSmoke = { next: 0 };
const lanternMote = { next: 0 };
let lastChop = 0;

// ---------------------------------------------------------------- small maths
const ease = (u: number): number => {
  const v = Math.min(1, Math.max(0, u));
  return v * v * (3 - 2 * v);
};
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;

/** Stream centre line height at x. */
function yAt(x: number): number {
  return streamY0 + Math.sin(x * 0.011 + 0.4) * 7 + Math.sin(x * 0.029) * 2.5;
}

/** Sawmill cycle position 0..1: the log slides in for 0.6 of it, then a board flies out. */
function sawPhase(t: number): number {
  return (t * 0.26) % 1;
}

/** Lumberjack cycle position 0..1 (raise, swing, impact at CHOP_IMPACT, recover). */
function chopAngle(ph: number): number {
  if (ph < 0.55) return lerp(0.6, -2.4, ease(ph / 0.55));
  if (ph < CHOP_IMPACT) {
    const u = (ph - 0.55) / (CHOP_IMPACT - 0.55);
    return lerp(-2.4, 0.9, u * u);
  }
  return lerp(0.9, 0.6, ease((ph - CHOP_IMPACT) / (1 - CHOP_IMPACT)));
}

/** Deer state: 32 second loop of walk right, graze, walk back, look up. */
function deerAt(t: number, d: { a: number; b: number; ph: number }): { x: number; dir: number; walking: boolean; grazing: boolean } {
  const u = (t + d.ph) % 32;
  if (u < 5) return { x: lerp(d.a, d.b, ease(u / 5)), dir: 1, walking: true, grazing: false };
  if (u < 9) return { x: d.b, dir: 1, walking: false, grazing: true };
  if (u < 14) return { x: lerp(d.b, d.a, ease((u - 9) / 5)), dir: -1, walking: true, grazing: false };
  return { x: d.a, dir: -1, walking: false, grazing: false };
}

/** Bear state: 40 second loop of slow walk, pause, walk back, pause. */
function bearAt(t: number, b: { a: number; b: number; ph: number }): { x: number; dir: number; walking: boolean } {
  const u = (t + b.ph) % 40;
  if (u < 14) return { x: lerp(b.a, b.b, ease(u / 14)), dir: 1, walking: true };
  if (u < 18) return { x: b.b, dir: 1, walking: false };
  if (u < 32) return { x: lerp(b.b, b.a, ease((u - 18) / 14)), dir: -1, walking: true };
  return { x: b.a, dir: -1, walking: false };
}

/** Squirrel state: sits on one trunk, hops through the air to the next, then sits again; direction alternates. */
function squirrelAt(t: number, sq: { A: Tree; B: Tree; ph: number }): { x: number; y: number; dir: number; hop: number } {
  const P = 4.6;
  const T = t + sq.ph;
  const cyc = Math.floor(T / P);
  const u = T - cyc * P;
  const fwd = cyc % 2 === 0;
  const from = fwd ? sq.A : sq.B;
  const to = fwd ? sq.B : sq.A;
  const sx = to.x >= from.x ? 1 : -1;
  const p0 = { x: from.x + sx * 14 * from.s, y: from.y - 30 * from.s };
  const p1 = { x: to.x - sx * 14 * to.s, y: to.y - 30 * to.s };
  if (u < 1.5) return { x: p0.x, y: p0.y, dir: sx, hop: 0 };
  if (u < 2.5) {
    const w = u - 1.5;
    const arc = Math.sin(w * Math.PI);
    return { x: lerp(p0.x, p1.x, w), y: lerp(p0.y, p1.y, w) - arc * 34, dir: sx, hop: arc };
  }
  return { x: p1.x, y: p1.y, dir: sx, hop: 0 };
}

/** Swinging lantern position: a pendulum from the pivot (px, py) with rope length L. */
function lanternPos(px: number, py: number, L: number, t: number, ph: number, wind: number): Pt {
  const th = Math.sin(t * 1.7 + ph) * 0.28 + wind * 0.05;
  return { x: px + Math.sin(th) * L, y: py + Math.cos(th) * L };
}

// ---------------------------------------------------------------- drawing: characters and animals
function drawDeer(g: G, x: number, y: number, s: number, dir: number, walking: boolean, grazing: boolean, t: number, col: string, ph: number): void {
  g.save();
  g.translate(x, y);
  g.scale(dir * s, s);
  shadow(g, 0, 0, 16, 0.18);
  const sw = walking ? Math.sin(t * 9 + ph) : 0;
  g.strokeStyle = '#6b4426';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-8, -12);
  g.lineTo(-8 + sw * 5, 0);
  g.moveTo(-4, -12);
  g.lineTo(-4 - sw * 5, 0);
  g.moveTo(5, -12);
  g.lineTo(5 - sw * 5, 0);
  g.moveTo(9, -12);
  g.lineTo(9 + sw * 5, 0);
  g.stroke();
  // body and white rump
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(0, -18, 15, 8.5, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#fff6ea';
  g.beginPath();
  g.ellipse(-13, -18, 3.5, 4, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(-17, -20);
  g.lineTo(-21, -17);
  g.lineTo(-17, -15);
  g.fill();
  // neck and head: head down while grazing, up and alert otherwise
  const hx = 19;
  const hy = grazing ? -8 : -33 + Math.sin(t * 0.8 + ph) * 1.2;
  g.strokeStyle = col;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(9, -22);
  g.lineTo(hx - 2, hy + 2);
  g.stroke();
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(hx, hy, 6, 4.5, grazing ? 0.8 : -0.1, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(hx - 2, hy - 3);
  g.lineTo(hx - 6, hy - 9);
  g.lineTo(hx + 1, hy - 4);
  g.fill();
  g.fillStyle = '#1f2a3a';
  g.beginPath();
  g.arc(hx + 2, hy - 1, 1, 0, TAU);
  g.fill();
  if (!grazing) {
    g.strokeStyle = '#8a5a36';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(hx - 1, hy - 4);
    g.lineTo(hx - 3, hy - 13);
    g.moveTo(hx - 3, hy - 10);
    g.lineTo(hx - 7, hy - 13);
    g.moveTo(hx - 3, hy - 13);
    g.lineTo(hx - 1, hy - 17);
    g.stroke();
  }
  g.restore();
}

function drawBear(g: G, x: number, y: number, dir: number, walking: boolean, t: number, ph: number): void {
  g.save();
  g.translate(x, y);
  g.scale(dir * 0.95, 0.95);
  shadow(g, 0, 0, 38, 0.2);
  const stride = walking ? Math.sin(t * 3.2 + ph) : 0;
  const bob = walking ? -Math.abs(Math.cos(t * 3.2 + ph)) * 3 : Math.sin(t * 1.4 + ph) * 0.8;
  g.rotate(walking ? stride * 0.03 : 0);
  // legs: front pair and back pair swing in opposite phase
  g.strokeStyle = '#3e2a1c';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-20, -16 + bob);
  g.lineTo(-20 - stride * 5, 0);
  g.moveTo(-6, -16 + bob);
  g.lineTo(-6 + stride * 5, 0);
  g.moveTo(12, -16 + bob);
  g.lineTo(12 + stride * 5, 0);
  g.moveTo(24, -16 + bob);
  g.lineTo(24 - stride * 5, 0);
  g.stroke();
  // body, belly and a patch of snow on the back
  g.fillStyle = '#5b3f2c';
  g.beginPath();
  g.ellipse(0, -30 + bob, 34, 22, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#7a5a44';
  g.beginPath();
  g.ellipse(6, -22 + bob, 20, 11, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath();
  g.ellipse(-4, -49 + bob, 15, 3.5, 0, 0, TAU);
  g.fill();
  // head, nodding as it lumbers
  const nod = walking ? Math.sin(t * 3.2 + ph) * 1.5 : Math.sin(t * 0.9 + ph) * 1.2;
  const hx = 30;
  const hy = -46 + bob + nod;
  g.fillStyle = '#5b3f2c';
  g.beginPath();
  g.arc(hx, hy, 14, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(hx - 9, hy - 12, 5, 0, TAU);
  g.fill();
  g.fillStyle = '#8a6a52';
  g.beginPath();
  g.ellipse(hx + 9, hy + 6, 8, 6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#1f1a1a';
  g.beginPath();
  g.arc(hx + 15, hy + 4, 2.6, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(hx + 4, hy - 3, 1.6, 0, TAU);
  g.fill();
  g.restore();
}

/** Owl on a branch. side = which way it faces; yaw turns the head; it blinks now and then. */
function drawOwl(g: G, x: number, y: number, t: number, ph: number, s: number, side: number): void {
  g.save();
  g.translate(x, y);
  g.scale(side * s, s);
  g.strokeStyle = '#5a3a22';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-12, 0.5);
  g.lineTo(12, 0.5);
  g.stroke();
  const yaw = Math.sin(t * 0.45 + ph) * 0.75;
  // body, belly and folded wings
  g.fillStyle = '#8a6a4a';
  g.beginPath();
  g.ellipse(0, -11, 9, 11, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#e8d9bd';
  g.beginPath();
  g.ellipse(0, -8, 5.5, 7, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#6b4e33';
  g.beginPath();
  g.ellipse(-7, -10, 3.5, 9, 0.1, 0, TAU);
  g.ellipse(7, -10, 3.5, 9, -0.1, 0, TAU);
  g.fill();
  // head turns left and right
  g.save();
  g.translate(0, -20);
  g.rotate(yaw * 0.25);
  g.fillStyle = '#8a6a4a';
  g.beginPath();
  g.ellipse(0, 0, 10, 8.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(-8, -4);
  g.lineTo(-10, -12);
  g.lineTo(-3, -7);
  g.fill();
  g.beginPath();
  g.moveTo(8, -4);
  g.lineTo(10, -12);
  g.lineTo(3, -7);
  g.fill();
  g.fillStyle = '#f3e6cc';
  g.beginPath();
  g.ellipse(0, 1, 7.5, 6, 0, 0, TAU);
  g.fill();
  // eyes blink briefly every few seconds
  const blink = (t * 0.7 + ph) % 4 < 0.15 ? 0.12 : 1;
  const look = yaw * 0.9;
  for (const ex of [-3.8, 3.8]) {
    g.fillStyle = '#fff8e6';
    g.beginPath();
    g.ellipse(ex, -1, 3.8, 3.8 * blink, 0, 0, TAU);
    g.fill();
    if (blink > 0.5) {
      g.fillStyle = '#1f1a14';
      g.beginPath();
      g.arc(ex + look * 0.5, -1, 1.9, 0, TAU);
      g.fill();
    }
  }
  g.fillStyle = '#f2a23a';
  g.beginPath();
  g.moveTo(-1.5, 2.5);
  g.lineTo(1.5, 2.5);
  g.lineTo(0, 6.5);
  g.fill();
  g.restore();
  // feet
  g.fillStyle = '#f2a23a';
  g.fillRect(-3.5, 0, 2, 2);
  g.fillRect(1.5, 0, 2, 2);
  g.restore();
}

function drawSquirrel(g: G, x: number, y: number, dir: number, hop: number): void {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = '#8a4a28';
  g.beginPath();
  g.ellipse(-6, -13 - hop * 3, 4, 9, -0.5, 0, TAU);
  g.fill();
  g.fillStyle = '#c26a3a';
  g.beginPath();
  g.ellipse(0, -8, 4.5, 6.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(2, -17, 4, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(0, -20);
  g.lineTo(-0.5, -24);
  g.lineTo(3, -20);
  g.fill();
  g.fillStyle = '#1f1a14';
  g.beginPath();
  g.arc(3.4, -17.6, 0.9, 0, TAU);
  g.fill();
  g.restore();
}

function drawWoodpecker(g: G, x: number, y: number, t: number): void {
  // pecks in bursts: 1.5 s of fast pecking every 6 s
  const peck = t % 6 < 1.5 ? Math.max(0, Math.sin(t * 30)) * 2 : 0;
  g.save();
  g.translate(x, y);
  g.fillStyle = '#1f2a3a';
  g.beginPath();
  g.moveTo(2, -2);
  g.lineTo(7, 5);
  g.lineTo(0, 0);
  g.fill();
  g.beginPath();
  g.ellipse(2, -10, 4.5, 8, 0.1, 0, TAU);
  g.fill();
  g.fillStyle = '#f4f4f0';
  g.beginPath();
  g.ellipse(4, -9, 2, 5, 0.1, 0, TAU);
  g.fill();
  const hx = -2 - peck;
  const hy = -19;
  g.fillStyle = '#1f2a3a';
  g.beginPath();
  g.arc(hx, hy, 3.6, 0, TAU);
  g.fill();
  g.fillStyle = '#d33a3a';
  g.beginPath();
  g.moveTo(hx + 1, hy - 3);
  g.lineTo(hx + 4, hy - 6);
  g.lineTo(hx + 2, hy + 0.5);
  g.fill();
  g.fillStyle = '#5a5a5a';
  g.beginPath();
  g.moveTo(hx - 3, hy - 0.8);
  g.lineTo(hx - 8 - peck, hy + 0.5);
  g.lineTo(hx - 3, hy + 1.2);
  g.fill();
  g.strokeStyle = '#4a4a4a';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(1, -2);
  g.lineTo(-1, 0.5);
  g.moveTo(3, -2);
  g.lineTo(4, 0.5);
  g.stroke();
  g.restore();
}

function drawLumberjack(g: G, x: number, y: number, t: number): void {
  const ph = (t % CHOP_PERIOD) / CHOP_PERIOD;
  const a = chopAngle(ph);
  // legs, plaid shirt, head and beanie
  g.fillStyle = '#3a3f55';
  g.fillRect(x - 6, y - 14, 5, 14);
  g.fillRect(x + 1, y - 14, 5, 14);
  shadow(g, x, y, 10, 0.18);
  g.fillStyle = '#d4574a';
  g.fillRect(x - 8, y - 32, 16, 19);
  g.fillStyle = '#f2e6d0';
  g.fillRect(x - 8, y - 25, 16, 2);
  g.fillRect(x - 8, y - 18, 16, 2);
  g.fillStyle = '#ffd9b8';
  g.beginPath();
  g.arc(x, y - 38, 5.5, 0, TAU);
  g.fill();
  g.fillStyle = '#3d6fb5';
  g.beginPath();
  g.arc(x, y - 38, 6, Math.PI, 0);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(x, y - 44.5, 2, 0, TAU);
  g.fill();
  // arm and axe: the arm points along (sin a, cos a) from the shoulder
  g.save();
  g.translate(x + 4, y - 30);
  g.rotate(-a);
  g.fillStyle = '#d4574a';
  g.fillRect(-2.5, 0, 5, 16);
  g.fillStyle = '#8a5a36';
  g.fillRect(-1.2, 16, 2.4, 22);
  g.fillStyle = '#c8d4e0';
  g.beginPath();
  g.moveTo(-1, 34);
  g.lineTo(7, 36);
  g.lineTo(7, 44);
  g.lineTo(-1, 42);
  g.fill();
  g.restore();
  // the stump he chops
  g.fillStyle = '#8a5a36';
  g.fillRect(x + 30, y - 7, 14, 7);
  g.fillStyle = '#c99a62';
  g.beginPath();
  g.ellipse(x + 37, y - 7, 7, 2.6, 0, 0, TAU);
  g.fill();
}

function drawLogPile(g: G, x: number, y: number): void {
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c <= 2 - row; c++) {
      const cx = x + (c * 2 - (2 - row)) * 9;
      const cy = y - 6 - row * 11;
      g.fillStyle = '#a0703f';
      g.beginPath();
      g.arc(cx, cy, 6, 0, TAU);
      g.fill();
      g.strokeStyle = '#e8c99a';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx, cy, 3, 0, TAU);
      g.stroke();
    }
  }
}

// ---------------------------------------------------------------- drawing: buildings and scenery
function drawCabin(g: G, x: number, y: number, s: number, t: number): void {
  cabin(g, x, y, s, t);
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = '#5a3a22';
  g.fillRect(10, -54, 7, 14);
  g.fillStyle = '#8a6a55';
  g.fillRect(8, -56, 11, 3);
  g.restore();
}

function drawSawmill(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 80, 0.2);
  // shed with planks, open door and a snowy roof
  g.fillStyle = '#9a6a44';
  g.fillRect(x - 55, y - 70, 90, 70);
  g.strokeStyle = 'rgba(70,40,20,.35)';
  g.lineWidth = 1.2;
  g.beginPath();
  for (let k = 1; k <= 4; k++) {
    g.moveTo(x - 55, y - 70 + k * 14);
    g.lineTo(x + 35, y - 70 + k * 14);
  }
  g.stroke();
  g.fillStyle = '#3e2716';
  g.fillRect(x - 14, y - 44, 22, 44);
  g.fillStyle = '#5a3a22';
  g.beginPath();
  g.moveTo(x - 62, y - 68);
  g.lineTo(x - 10, y - 94);
  g.lineTo(x + 42, y - 68);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(x - 64, y - 66);
  g.lineTo(x - 10, y - 96);
  g.lineTo(x + 44, y - 66);
  g.lineTo(x + 44, y - 72);
  g.lineTo(x - 10, y - 102);
  g.lineTo(x - 64, y - 72);
  g.fill();
  // saw arm and spinning circular blade
  const bx = x + 50;
  const by = y - 34;
  g.fillStyle = '#5a3a22';
  g.fillRect(bx - 3, by, 6, 34);
  g.fillStyle = '#c8d4e0';
  g.beginPath();
  g.arc(bx, by, 22, 0, TAU);
  g.fill();
  g.save();
  g.translate(bx, by);
  g.rotate(t * 7);
  g.fillStyle = '#eef4fa';
  for (let i = 0; i < 16; i++) {
    g.rotate(TAU / 16);
    g.beginPath();
    g.moveTo(21, -2.5);
    g.lineTo(27, 0);
    g.lineTo(21, 2.5);
    g.fill();
  }
  g.strokeStyle = '#7a8898';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(0, 0, 12, 0, TAU);
  g.stroke();
  g.fillStyle = '#5a6878';
  g.beginPath();
  g.arc(0, 0, 4, 0, TAU);
  g.fill();
  g.restore();
  // log sliding in toward the blade, then a board flying out the other way
  const u = sawPhase(t);
  if (u < 0.6) {
    const lx = x + lerp(138, 60, ease(u / 0.6));
    g.fillStyle = '#c9965e';
    g.fillRect(lx - 30, y - 22, 60, 14);
    g.fillStyle = '#f0d6a8';
    g.beginPath();
    g.ellipse(lx - 30, y - 15, 3, 7, 0, 0, TAU);
    g.fill();
  } else {
    const q = ease((u - 0.6) / 0.4);
    g.fillStyle = '#e0b07a';
    g.fillRect(x + 30 - q * 70 - 26, y - 20, 52, 9);
  }
}

function drawWaterwheel(g: G, x: number, y: number, t: number): void {
  const R = 26;
  g.save();
  g.translate(x, y);
  g.fillStyle = '#5a3a22';
  g.fillRect(-R - 6, -4, 4, R + 12);
  g.fillRect(R + 2, -4, 4, R + 12);
  g.strokeStyle = '#7a5535';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.stroke();
  g.save();
  g.rotate(t * 1.3);
  g.strokeStyle = '#8a5a36';
  g.lineWidth = 2.5;
  g.fillStyle = '#9a6a44';
  for (let i = 0; i < 8; i++) {
    g.rotate(TAU / 8);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(R, 0);
    g.stroke();
    g.fillRect(R - 5, -3, 7, 6);
  }
  g.restore();
  g.fillStyle = '#5a3a22';
  g.beginPath();
  g.arc(0, 0, 4, 0, TAU);
  g.fill();
  g.restore();
}

/** Lantern on a rope, swinging like a pendulum. Coordinates are whatever space the caller is in. */
function drawLantern(g: G, px: number, py: number, L: number, t: number, ph: number, wind: number): void {
  const c = lanternPos(px, py, L, t, ph, wind);
  g.strokeStyle = '#6b4426';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(px, py);
  g.lineTo(c.x, c.y - 6);
  g.stroke();
  const f = 0.75 + Math.sin(t * 6 + ph) * 0.15;
  const rg = g.createRadialGradient(c.x, c.y, 1, c.x, c.y, 18);
  rg.addColorStop(0, `rgba(255,214,120,${(0.6 * f).toFixed(2)})`);
  rg.addColorStop(1, 'rgba(255,214,120,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(c.x, c.y, 18, 0, TAU);
  g.fill();
  g.fillStyle = '#4a3a2a';
  g.fillRect(c.x - 4, c.y - 7, 8, 11);
  g.fillStyle = '#ffd77a';
  g.fillRect(c.x - 2.5, c.y - 4, 5, 7);
}

function plank(g: G, x: number, y: number, w: number): void {
  g.fillStyle = '#b07a4a';
  g.fillRect(x, y, w, 6);
  g.strokeStyle = 'rgba(90,58,34,.45)';
  g.lineWidth = 1;
  g.beginPath();
  for (let k = 8; k < w; k += 14) {
    g.moveTo(x + k, y);
    g.lineTo(x + k, y + 6);
  }
  g.stroke();
}

/** A small hut standing on a floor line (floor y is the bottom of the walls). */
function hut(g: G, x: number, floor: number, w: number, h: number, wall: string, roof: string, t: number, ph: number): void {
  g.fillStyle = wall;
  g.fillRect(x, floor - h, w, h);
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(x - 5, floor - h);
  g.lineTo(x + w / 2, floor - h - 22);
  g.lineTo(x + w + 5, floor - h);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(x + w / 2 - 7, floor - h - 15);
  g.lineTo(x + w / 2, floor - h - 22);
  g.lineTo(x + w / 2 + 7, floor - h - 15);
  g.lineTo(x + w / 2 + 2, floor - h - 15);
  g.lineTo(x + w / 2, floor - h - 19);
  g.lineTo(x + w / 2 - 2, floor - h - 15);
  g.fill();
  g.fillStyle = `rgba(255,208,101,${(0.72 + 0.28 * Math.sin(t * 2.3 + ph)).toFixed(2)})`;
  g.fillRect(x + 5, floor - h + 7, 10, 9);
  g.fillStyle = '#6b4426';
  g.fillRect(x + w - 15, floor - 16, 10, 16);
}

/** The landmark: a giant ancient pine with a treehouse village. Drawn with its base at (x, y). */
function drawLandmark(g: G, x: number, y: number, t: number, wind: number): void {
  g.save();
  g.translate(x, y);
  shadow(g, 0, 0, 120, 0.22);
  // trunk, lit left and shaded right, with bark ridges
  g.fillStyle = '#7a5535';
  g.beginPath();
  g.moveTo(-17, 0);
  g.lineTo(-10, -300);
  g.lineTo(10, -300);
  g.lineTo(17, 0);
  g.fill();
  g.fillStyle = '#4e2f1a';
  g.beginPath();
  g.moveTo(4, 0);
  g.lineTo(10, -300);
  g.lineTo(17, 0);
  g.fill();
  g.strokeStyle = '#4e2f1a';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const yy = -18 - k * 46;
    g.moveTo(-9 + (k % 2) * 5, yy);
    g.lineTo(-3 + (k % 2) * 5, yy - 14);
  }
  g.stroke();
  // crown: tiers that rotate from the base so the tips sway
  g.save();
  g.rotate(Math.sin(t * 0.8) * 0.01 + wind * 0.012);
  for (const [top, bot, w] of CROWN) {
    g.fillStyle = '#3f9e72';
    g.beginPath();
    g.moveTo(0, top);
    g.lineTo(-w, bot);
    g.lineTo(0, bot);
    g.fill();
    g.fillStyle = '#2c7556';
    g.beginPath();
    g.moveTo(0, top);
    g.lineTo(w, bot);
    g.lineTo(0, bot);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(-w, bot);
    g.quadraticCurveTo(-w * 0.5, bot - 6, 0, bot - 3);
    g.quadraticCurveTo(w * 0.5, bot - 6, w, bot);
    g.quadraticCurveTo(0, bot - 1, -w, bot);
    g.fill();
  }
  g.restore();
  // branch out to a pad, then platforms and huts sit above the foliage
  g.strokeStyle = '#6b4426';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(8, -124);
  g.lineTo(150, -134);
  g.stroke();
  plank(g, -82, -96, 160);
  plank(g, -46, -178, 90);
  plank(g, -24, -262, 46);
  plank(g, 150, -134, 54);
  // swaying rope bridge from the lower platform to the pad
  const sag = 12 + Math.sin(t * 1.5) * 6;
  const sx = Math.sin(t * 1.1) * 4;
  const P0x = 78;
  const P0y = -96;
  const P2x = 150;
  const P2y = -134;
  const Cx = 114 + sx;
  const Cy = -115 + sag;
  g.strokeStyle = '#6b4426';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(P0x, P0y - 10);
  g.quadraticCurveTo(Cx, Cy - 10, P2x, P2y - 10);
  g.stroke();
  g.fillStyle = '#b07a4a';
  for (let k = 0; k <= 8; k++) {
    const u = k / 8;
    const bx = (1 - u) * (1 - u) * P0x + 2 * (1 - u) * u * Cx + u * u * P2x;
    const by = (1 - u) * (1 - u) * P0y + 2 * (1 - u) * u * Cy + u * u * P2y;
    g.fillRect(bx - 4, by - 1, 8, 3);
  }
  // huts with flickering windows
  hut(g, -56, -96, 38, 32, '#e7c79a', '#5fc79b', t, 0);
  hut(g, -14, -178, 40, 30, '#fff1db', '#ff7a66', t, 1.4);
  hut(g, 164, -134, 26, 28, '#ffe3a8', '#ffb84d', t, 2.8);
  g.fillStyle = '#8a6a55';
  g.fillRect(20, -244, 6, 22);
  // villagers standing on the platforms
  person(g, -34, -96, t, ['#6f9cff', '#ffd23f'], 0);
  person(g, 62, -96, t, ['#ff5e7a', '#ffd23f'], 0);
  person(g, -4, -178, t, ['#5fd19b', '#ff7a66'], 0);
  // lanterns swinging from the platforms
  drawLantern(g, 42, -176, 20, t, 0.3, wind);
  drawLantern(g, -72, -94, 20, t, 2.1, wind);
  // flag on the very top
  flag(g, 0, -350, t, THEME, 46);
  g.restore();
}

/** Treehouse on a broadleaf tree: platform, cabin-like hut, flag, rope ladder and a swinging lantern. */
function drawTreehouse(g: G, x: number, y: number, t: number, wind: number): void {
  const platY = y - 122;
  shadow(g, x, y, 46, 0.2);
  g.fillStyle = '#6b4426';
  g.fillRect(x - 9, y - 200, 18, 200);
  g.fillStyle = '#4e2f1a';
  g.fillRect(x + 2, y - 200, 7, 200);
  g.save();
  g.translate(x, y - 200);
  g.rotate(Math.sin(t * 0.9 + x) * 0.02 + wind * 0.015);
  for (const [bx, by, r, col] of BLOBS) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(bx, by, r, 0, TAU);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.beginPath();
  g.ellipse(-10, -118, 18, 5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(22, -102, 12, 4, 0, 0, TAU);
  g.fill();
  g.restore();
  // platform and hut on top
  plank(g, x - 56, platY, 112);
  hut(g, x - 28, platY, 56, 34, '#e7c79a', '#5fc79b', t, x * 0.01);
  flag(g, x + 22, platY - 60, t, THEME, 24);
  // rope ladder from the platform down to the ground, swaying more toward the bottom
  const RUNGS = 12;
  const rung = (k: number, side: number): Pt => {
    const u = k / RUNGS;
    const sway = Math.sin(t * 1.6 + u * 2.5) * 3 * u + wind * 2 * u;
    return { x: x + 48 + side * 6 + u * 14 + sway, y: platY + 6 + (y - platY - 6) * u };
  };
  g.strokeStyle = '#8a6a4a';
  g.lineWidth = 1.6;
  g.beginPath();
  for (let side = 0; side <= 1; side++)
    for (let k = 0; k <= RUNGS; k++) {
      const p = rung(k, side);
      if (k === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
  g.stroke();
  g.lineWidth = 2.2;
  g.beginPath();
  for (let k = 1; k < RUNGS; k++) {
    const a = rung(k, 0);
    const b = rung(k, 1);
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
  }
  g.stroke();
  // swinging lantern hanging from the platform's left edge
  drawLantern(g, x - 50, platY + 6, 24, t, 0.8, wind);
}

// ---------------------------------------------------------------- the scene
const scene: TownScene = {
  sky: ['#79c9f0', '#bfe8f5', '#eefaf2'],
  mountains: { far: ['#c7e7ef', '#a3d6e4'], mid: ['#7fbf9d', '#4f9a78'], cap: '#f4fff8' },
  ground: ['#f4fbf5', '#d6efe2'],
  road: { edge: '#8fb3a0', fill: '#e4f2ea', dash: '#ffffff' },
  celestial: 'sun',
  snow: 0.6,

  init(api: TownApi) {
    const r = api.rnd;
    // big features first, so the scatter of pines avoids them
    const lp = api.place(110, 1300, 1720, HORIZON + 90, WH - 110);
    landmark = { x: lp.x, y: lp.y + 66 };
    mill = api.place(90, 180, 620, HORIZON + 110, WH - 150);
    streamY0 = mill.y + 60;
    for (let x = 20; x <= TW - 20; x += 36) api.reserve(x, yAt(x), 17);
    const tp = api.place(64, 840, 1100, HORIZON + 120, WH - 120);
    treehouse = { x: tp.x, y: tp.y + 38 };
    const cabinSpots = [api.place(44, 40, 380, HORIZON + 60, WH - 50), api.place(44, 440, 800, HORIZON + 60, WH - 50), api.place(44, 1080, 1260, HORIZON + 60, WH - 50)];
    cabins = cabinSpots.map((p) => ({ x: p.x, y: p.y + 20, s: 0.95 + r.next() * 0.25, timer: { next: r.next() * 0.35 } }));
    const jp = api.place(42, 560, 1000, HORIZON + 90, WH - 60);
    jack = { x: jp.x, y: jp.y };

    // the forest: two sizes of scatter, two shades of green, leaving the road clear
    const mk = (p: Pt, s: number): Tree => ({ x: p.x, y: p.y, s, ph: r.next() * TAU, c: r.next() < 0.5 ? LIGHT : DEEP });
    const big = api.scatter(70, 26, HORIZON + 30, WH - 10).map((p) => mk(p, 1.05 + r.next() * 0.55));
    const small = api.scatter(95, 15, HORIZON + 24, WH - 8).map((p) => mk(p, 0.5 + r.next() * 0.5));
    trees = [...big, ...small];
    const bigTrees = trees.filter((tr) => tr.s > 1.2);

    // animals and perched life
    deer = Array.from({ length: 3 }, (_, i) => {
      const a = 40 + r.next() * 1100;
      return { a, b: a + 170 + r.next() * 150, y: HORIZON + 150 + r.next() * (WH - HORIZON - 190), s: 0.95 + r.next() * 0.2, ph: r.next() * 32, col: DEER_COLS[i % DEER_COLS.length]! };
    });
    const bA = 300 + r.next() * 200;
    bear = { a: bA, b: bA + 420 + r.next() * 200, y: Math.min(WH - 16, streamY0 + 46 + r.next() * 30), ph: r.next() * 40 };
    owls = [];
    for (let k = 0; k < 2 && bigTrees.length > 0; k++) {
      const tr = bigTrees[Math.floor(r.next() * bigTrees.length)];
      if (tr) owls.push({ tree: tr, side: k ? 1 : -1, ph: r.next() * TAU });
    }
    squirrels = [];
    for (let k = 0; k < 3; k++) {
      const A = trees[Math.floor(r.next() * trees.length)];
      if (!A) continue;
      let B: Tree = A;
      let best = Infinity;
      for (const tr of trees) {
        const d = Math.hypot(tr.x - A.x, tr.y - A.y);
        if (d > 60 && d < 170 && d < best) {
          best = d;
          B = tr;
        }
      }
      squirrels.push({ A, B, ph: r.next() * 4.6 });
    }
    woodpeckers = [];
    const wpTree = bigTrees[Math.floor(r.next() * bigTrees.length)];
    if (wpTree) woodpeckers.push({ tree: wpTree, ph: r.next() * 6 });

    rocks = api.scatter(8, 60).map((p) => ({ ...p, s: 0.6 + r.next() * 0.5 }));
    sparkles = Array.from({ length: 45 }, () => ({ x: r.next() * TW, y: HORIZON + 20 + r.next() * (WH - HORIZON - 30) }));
    drifts = Array.from({ length: 16 }, () => ({ x: r.next() * TW, y: HORIZON + 30 + r.next() * (WH - HORIZON - 40), rx: 60 + r.next() * 90 }));
    lastChop = 0;
  },

  update(t, dt, api) {
    // chimney smoke from the cabins and the landmark's hut
    for (const c of cabins) if (every(c.timer, dt, 0.35)) emitSmoke(api, c.x + 13 * c.s, c.y - 54 * c.s);
    if (every(landSmoke, dt, 0.4)) emitSmoke(api, landmark.x + 23, landmark.y - 244);
    // sawdust while a log is being cut
    const su = sawPhase(t);
    if (su >= 0.5 && su < 0.6 && every(sawTimer, dt, 0.05)) {
      api.emit({ x: mill.x + 46 + (api.rnd.next() - 0.5) * 8, y: mill.y - 12, vx: 20 + api.rnd.next() * 34, vy: -18 - api.rnd.next() * 30, max: 0.9 + api.rnd.next() * 0.6, r: 1 + api.rnd.next(), grow: 0, color: '236,205,155', g: 140, kind: 'glow' });
    }
    // wood chips at each axe impact
    const cp = (t % CHOP_PERIOD) / CHOP_PERIOD;
    if (cp >= CHOP_IMPACT && lastChop < CHOP_IMPACT) {
      for (let i = 0; i < 9; i++)
        api.emit({ x: jack.x + 37, y: jack.y - 8, vx: (api.rnd.next() - 0.5) * 120, vy: -70 - api.rnd.next() * 70, max: 0.7 + api.rnd.next() * 0.5, r: 1.2 + api.rnd.next() * 1.4, grow: -0.8, color: '226,180,120', g: 340, kind: 'glow' });
    }
    lastChop = cp;
    // spray from the waterwheel
    const wx = mill.x - 92;
    if (every(sprayTimer, dt, 0.09)) {
      for (let i = 0; i < 2; i++)
        api.emit({ x: wx + (api.rnd.next() - 0.5) * 34, y: yAt(wx) + 2, vx: (api.rnd.next() - 0.5) * 40, vy: -60 - api.rnd.next() * 50, max: 0.5, r: 1.2 + api.rnd.next(), grow: -1.5, color: '235,250,255', g: 260, kind: 'glow' });
    }
    // lantern motes from the treehouse lantern and the landmark lantern
    if (every(lanternMote, dt, 0.45)) {
      const a = lanternPos(treehouse.x - 50, treehouse.y - 116, 24, t, 0.8, api.wind);
      api.emit({ x: a.x, y: a.y + 6, vx: (api.rnd.next() - 0.5) * 8, vy: -8 - api.rnd.next() * 6, max: 1.2, r: 1.2, grow: 0, color: '255,220,140', g: -4, kind: 'glow' });
      const b = lanternPos(landmark.x + 42, landmark.y - 176, 20, t, 0.3, api.wind);
      api.emit({ x: b.x, y: b.y + 6, vx: (api.rnd.next() - 0.5) * 8, vy: -8 - api.rnd.next() * 6, max: 1.2, r: 1.2, grow: 0, color: '255,220,140', g: -4, kind: 'glow' });
    }
    // snow clumps falling off the branches
    if (every(clumpTimer, dt, 0.22) && trees.length > 0) {
      const tr = trees[Math.floor(Math.random() * trees.length)];
      if (tr)
        api.emit({ x: tr.x + (Math.random() - 0.5) * 14 * tr.s, y: tr.y - (60 + Math.random() * 40) * tr.s, vx: (Math.random() - 0.5) * 14, vy: 8, max: 1.8, r: 2.2, grow: 0, color: '255,255,255', g: 150, kind: 'flake' });
    }
  },

  drawSky(g, t) {
    for (let i = 0; i < 6; i++) {
      const x = ((i * 390 + t * (6 + (i % 3) * 3)) % (TW + 500)) - 250;
      cloud(g, x, 64 + (i % 3) * 30 + (i % 2) * 12, 0.6 + (i % 3) * 0.22);
    }
    flock(g, ((t * 42) % (TW + 800)) - 400, 104, t, 6, '#3d5878', 1);
    flock(g, TW + 400 - ((t * 33 + 500) % (TW + 800)), 158, t + 2, 5, '#2f6b52', -1);
    flock(g, ((t * 26 + 900) % (TW + 800)) - 400, 60, t + 4, 4, '#3d5878', 1);
  },

  drawGround(g, t) {
    // snow drifts with a mint shadow
    for (const d of drifts) {
      g.fillStyle = 'rgba(190,240,215,.28)';
      g.beginPath();
      g.ellipse(d.x, d.y + 3, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.7)';
      g.beginPath();
      g.ellipse(d.x, d.y, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    // the stream: a flowing ribbon with moving glints
    const grad = g.createLinearGradient(0, streamY0 - 14, 0, streamY0 + 14);
    grad.addColorStop(0, '#bff0ff');
    grad.addColorStop(0.5, '#7fd3ef');
    grad.addColorStop(1, '#4fb2db');
    g.fillStyle = grad;
    g.beginPath();
    for (let x = 0; x <= TW; x += 30) {
      if (x === 0) g.moveTo(x, yAt(x) - 8);
      else g.lineTo(x, yAt(x) - 8);
    }
    for (let x = TW; x >= 0; x -= 30) g.lineTo(x, yAt(x) + 8);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(60,110,120,.25)';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= TW; x += 30) {
      if (x === 0) g.moveTo(x, yAt(x) + 10);
      else g.lineTo(x, yAt(x) + 10);
    }
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    for (let k = 0; k < 35; k++) {
      const xk = ((k * 61 + t * 80) % (TW + 60)) - 30;
      const yk = yAt(xk);
      g.moveTo(xk - 9, yk - 2);
      g.lineTo(xk + 7, yk - 2);
    }
    g.stroke();
    // ripples where stones break the water
    for (const rx of [240, 560, 980, 1400, 1660]) {
      for (let k = 0; k < 2; k++) {
        const f = (t * 0.8 + k * 0.5 + rx * 0.001) % 1;
        g.strokeStyle = `rgba(255,255,255,${((1 - f) * 0.7).toFixed(2)})`;
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(rx, yAt(rx) + 2, 6 + f * 16, 2 + f * 4, 0, 0, TAU);
        g.stroke();
      }
    }
    // twinkles on the snow
    for (let i = 0; i < sparkles.length; i++) {
      const p = sparkles[i]!;
      sparkle(g, p.x, p.y, 2.4, Math.max(0, Math.sin(t * 1.7 + i * 2.3)) * 0.9);
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sway = api.wind * 0.05;
    // the forest
    for (const p of trees) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.3 + p.ph) * 0.025, p.c) });
    // landmark and treehouse tree
    out.push({ y: landmark.y, draw: (g) => drawLandmark(g, landmark.x, landmark.y, t, api.wind) });
    out.push({ y: treehouse.y, draw: (g) => drawTreehouse(g, treehouse.x, treehouse.y, t, api.wind) });
    // sawmill, waterwheel and the stream's bank
    out.push({ y: mill.y, draw: (g) => drawSawmill(g, mill.x, mill.y, t) });
    const wx = mill.x - 92;
    out.push({ y: yAt(wx) + 1, draw: (g) => drawWaterwheel(g, wx, yAt(wx) - 14, t) });
    // cabins
    for (const c of cabins) out.push({ y: c.y, draw: (g) => drawCabin(g, c.x, c.y, c.s, t) });
    // lumberjack, his stump and a pile of logs
    out.push({ y: jack.y, draw: (g) => drawLumberjack(g, jack.x, jack.y, t) });
    out.push({ y: jack.y + 0.4, draw: (g) => drawLogPile(g, jack.x - 44, jack.y) });
    // rocks
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rock(g, p.x, p.y, p.s) });
    // deer walk, then pause to graze
    for (const d of deer) {
      const st = deerAt(t, d);
      out.push({ y: d.y, draw: (g) => drawDeer(g, st.x, d.y, d.s, st.dir, st.walking, st.grazing, t, d.col, d.ph) });
    }
    // bear lumbers along the bank
    const bs = bearAt(t, bear);
    out.push({ y: bear.y, draw: (g) => drawBear(g, bs.x, bear.y, bs.dir, bs.walking, t, bear.ph) });
    // owls on branches, drawn just after their tree
    for (const o of owls) {
      const px = o.tree.x + o.side * 14 * o.tree.s;
      const py = o.tree.y - 40 * o.tree.s;
      out.push({ y: o.tree.y + 0.5, draw: (g) => drawOwl(g, px, py, t, o.ph, 1.1 * o.tree.s, o.side) });
    }
    // squirrels hopping between trunks
    for (const sq of squirrels) {
      const st = squirrelAt(t, sq);
      out.push({ y: sq.A.y + 0.6, draw: (g) => drawSquirrel(g, st.x, st.y, st.dir, st.hop) });
    }
    // woodpecker on a trunk
    for (const wp of woodpeckers) out.push({ y: wp.tree.y + 0.6, draw: (g) => drawWoodpecker(g, wp.tree.x + 8 * wp.tree.s, wp.tree.y - 26 * wp.tree.s, t) });
    return out;
  },

  drawFront(g, t) {
    // faint sunbeams slanting down through the trees
    for (let i = 0; i < 4; i++) {
      const x0 = 180 + i * 470 + Math.sin(t * 0.07 + i) * 30;
      const a = 0.05 + 0.035 * Math.sin(t * 0.6 + i * 1.7);
      g.fillStyle = `rgba(255,250,222,${a.toFixed(3)})`;
      g.beginPath();
      g.moveTo(x0, -120);
      g.lineTo(x0 + 46, -120);
      g.lineTo(x0 - 134, 640);
      g.lineTo(x0 - 180, 640);
      g.closePath();
      g.fill();
    }
  },
};

export default scene;
