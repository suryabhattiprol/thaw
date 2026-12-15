/**
 * Town 3 · Icicle Bay: a harbour on an icy teal sea in late afternoon sun.
 * Cast: open sea with rolling waves, foam and glints; icebergs bobbing; sailboats rocking and
 * drifting; a whale that surfaces and spouts; penguins on ice floes that dive with splashes;
 * a fishing trawler with smoke; buoys with blinking lights; a pier with crates and a swinging
 * crane; harbour cottages with chimney smoke; icicle rocks; wheeling gull flocks and clouds.
 * LANDMARK: a striped lighthouse whose lamp glows and whose beams sweep the bay, with a keeper's cottage.
 */
import type { Drawable, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import { TAU, boat, burst, cloud, emitSmoke, every, flag, flock, house, iceberg, penguin, pine, rock, shadow, sparkle } from '../lib';

const PERIOD = 9; // penguin dive cycle in seconds
const WHALE_PERIOD = 16;
const WHALE_X = 1020;
const WHALE_Y = 352;
const PIER = { x0: 330, x1: 640, y: 372 };
const CRANE = { x: 700, y: 404 };
const LH_H = 170; // lighthouse tower height
const GULL = '#2c6478';
const ROOFS = ['#2f9e9a', '#4fb7d6', '#ff8f7a', '#8fd46b'];
const SAILS = ['#ffffff', '#d9fff8', '#ffe2b8', '#bff5ec'];
const TREE: [string, string, string] = ['#3fbf9f', '#23866f', '#f2fffb'];

interface Floe {
  x: number;
  y: number;
  w: number;
  ph: number;
}
interface Penguin {
  floe: number;
  off: number;
}
interface Berg {
  x: number;
  y: number;
  s: number;
  ph: number;
}
interface Sail {
  x: number;
  y: number;
  s: number;
  ph: number;
  sail: string;
}
interface Buoy {
  x: number;
  y: number;
  ph: number;
}
interface Rock extends Pt {
  s: number;
  ic: number;
}
interface Drift extends Pt {
  rx: number;
}

// ---------------------------------------------------------------- state filled in init()
let trees: (Pt & { s: number; ph: number })[] = [];
let houses: (Pt & { s: number; roof: string; timer: { next: number } })[] = [];
let rocks: Rock[] = [];
let bollards: Pt[] = [];
let crates: Pt[] = [];
let drifts: Drift[] = [];
let floes: Floe[] = [];
let penguins: Penguin[] = [];
let bergs: Berg[] = [];
let sails: Sail[] = [];
let buoys: Buoy[] = [];
let lh: Pt = { x: 0, y: 0 };
const whaleSpray = { next: 0 };
const trawlSmoke = { next: 0 };

// ---------------------------------------------------------------- motion helpers
/** Gentle sideways drift around a base x, in town units. */
function sway(base: number, t: number, ph: number, amp: number, rate = 0.3): number {
  return base + Math.sin(t * rate + ph) * amp;
}

/** Shoreline height at x (the sea is above it, the land below). */
function shoreY(x: number): number {
  return 386 + Math.sin(x * 0.008) * 6 + Math.sin(x * 0.021 + 1.3) * 3;
}

/** Where floe i floats right now. */
function floePos(i: number, t: number): Pt {
  const f = floes[i]!;
  return { x: sway(f.x, t, f.ph, 34), y: f.y + Math.sin(t * 1.1 + f.ph) * 2 };
}

interface PenguinState {
  x: number;
  y: number;
  a: number;
  swim: boolean;
}

/**
 * One penguin's dive cycle on its floe (q is the position in the cycle, 0..1):
 * standing, leap and dive (0.45..0.55), swimming underwater (0.55..0.8), climb back out (0.8..0.9).
 */
function penguinState(p: Penguin, t: number): PenguinState {
  const f = floePos(p.floe, t);
  const q = ((t + p.off) / PERIOD) % 1;
  if (q < 0.45 || q >= 0.9) return { x: f.x - 6, y: f.y, a: 1, swim: false };
  if (q < 0.55) {
    const u = (q - 0.45) / 0.1;
    return { x: f.x - 6 + u * 50, y: f.y + 20 * u * u - Math.sin(u * Math.PI) * 30, a: 1 - Math.max(0, (u - 0.6) / 0.4), swim: false };
  }
  if (q < 0.8) return { x: f.x + 44, y: f.y + 4, a: 0, swim: true };
  const u = (q - 0.8) / 0.1;
  return { x: f.x + 44 - u * 50, y: f.y + 20 * (1 - u) * (1 - u) - Math.sin(u * Math.PI) * 30, a: 1, swim: false };
}

/** Whale: rises out of the water for the first 30% of its cycle and sprays while up. */
function whaleState(t: number): { h: number; spout: boolean } {
  const q = (t % WHALE_PERIOD) / WHALE_PERIOD;
  return { h: q < 0.3 ? Math.sin((q / 0.3) * Math.PI) : 0, spout: q > 0.06 && q < 0.24 };
}

/** Trawler steams slowly back and forth across the bay. */
function trawlerPos(t: number): Pt {
  return { x: 900 + Math.sin(t * 0.05) * 640, y: 306 + Math.sin(t * 0.6) * 2 };
}

// ---------------------------------------------------------------- drawing helpers
function drawSea(g: CanvasRenderingContext2D, t: number): void {
  const sg = g.createLinearGradient(0, HORIZON, 0, 392);
  sg.addColorStop(0, '#8ff0e0');
  sg.addColorStop(0.3, '#3fc2c2');
  sg.addColorStop(1, '#136f84');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(0, HORIZON);
  g.lineTo(TW, HORIZON);
  for (let x = TW; x >= 0; x -= 30) g.lineTo(x, shoreY(x));
  g.closePath();
  g.fill();
  // rolling wave lines, alternating direction, each row a single stroke
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const y0 = HORIZON + 12 + i * 13;
    const yy = y0 + Math.sin(t * 1.2 + i) * 1.2;
    const sp = (i % 2 ? 1 : -1) * (10 + i * 2.5);
    const off = (((t * sp) % 90) + 90) % 90;
    g.strokeStyle = `rgba(230,255,252,${(0.14 + (i % 3) * 0.05).toFixed(2)})`;
    g.lineWidth = 1.6 + i * 0.12;
    g.beginPath();
    g.moveTo(-90 + off, yy);
    for (let x = -90 + off; x < TW + 90; x += 90) {
      g.quadraticCurveTo(x + 22, yy - 3, x + 45, yy);
      g.quadraticCurveTo(x + 68, yy + 3, x + 90, yy);
    }
    g.stroke();
  }
  // foam line along the shore, marching
  g.setLineDash([12, 9]);
  g.lineDashOffset = -t * 18;
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, shoreY(0) - 1);
  for (let x = 30; x <= TW; x += 30) g.lineTo(x, shoreY(x) - 1);
  g.stroke();
  g.setLineDash([]);
  g.lineDashOffset = 0;
  // sun glints on the water
  for (let k = 0; k < 26; k++) {
    const x = (k * 211 + t * 36) % TW;
    const y = HORIZON + 14 + ((k * 73) % 110);
    sparkle(g, x, y, 2.2, Math.max(0, Math.sin(t * 2.6 + k * 1.9)) * 0.9);
  }
}

function drawPier(g: CanvasRenderingContext2D): void {
  g.fillStyle = 'rgba(10,70,80,.25)';
  g.fillRect(PIER.x0, PIER.y + 10, PIER.x1 - PIER.x0, 6);
  g.fillStyle = '#6b4e38';
  for (let x = PIER.x0 + 8; x < PIER.x1; x += 38) g.fillRect(x, PIER.y + 8, 5, 28);
  g.fillStyle = '#b48a62';
  g.fillRect(PIER.x0, PIER.y, PIER.x1 - PIER.x0, 9);
  g.strokeStyle = '#8a6443';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = PIER.x0; x < PIER.x1; x += 12) {
    g.moveTo(x, PIER.y);
    g.lineTo(x, PIER.y + 9);
  }
  g.stroke();
}

function drawFloe(g: CanvasRenderingContext2D, f: Pt, w: number, i: number, t: number): void {
  g.fillStyle = 'rgba(20,110,130,.28)';
  g.beginPath();
  g.ellipse(f.x + 3, f.y + 6, w + 4, 9, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#eafcff';
  g.beginPath();
  g.ellipse(f.x, f.y, w, 11, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#9ee0ea';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(f.x - w * 0.4, f.y - 3);
  g.lineTo(f.x - w * 0.1, f.y + 4);
  g.lineTo(f.x + w * 0.2, f.y - 2);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath();
  g.ellipse(f.x + Math.sin(t * 1.5 + i) * w * 0.5, f.y - 4, 8, 1.6, 0, 0, TAU);
  g.fill();
}

function drawWhale(g: CanvasRenderingContext2D, x: number, y: number, h: number, t: number): void {
  if (h < 0.03) return;
  const by = y - h * 24;
  g.fillStyle = '#2a6f80';
  g.beginPath();
  g.ellipse(x, by, 46, 15, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#c9eef0';
  g.beginPath();
  g.ellipse(x + 2, by + 3, 40, 10, 0, 0, Math.PI);
  g.fill();
  // tail fluke waving as it rises
  const fl = Math.sin(t * 2.4) * 3;
  g.fillStyle = '#2a6f80';
  g.beginPath();
  g.moveTo(x - 40, by);
  g.lineTo(x - 64, by - 14 + fl);
  g.lineTo(x - 58, by + 1);
  g.lineTo(x - 68, by + 3 + fl);
  g.closePath();
  g.fill();
  g.beginPath();
  g.ellipse(x + 8, by + 12, 9, 3, 0.4, 0, TAU);
  g.fill();
  g.fillStyle = '#0f2f38';
  g.beginPath();
  g.arc(x + 30, by - 2, 1.6, 0, TAU);
  g.fill();
}

function drawTrawler(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  g.save();
  g.translate(x, y + Math.sin(t * 1.6) * 1.2);
  g.rotate(Math.sin(t * 1.1) * 0.02);
  g.fillStyle = 'rgba(20,90,110,.22)';
  g.beginPath();
  g.ellipse(0, 4, 42, 6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#2f6f86';
  g.beginPath();
  g.moveTo(-38, -8);
  g.lineTo(38, -8);
  g.lineTo(28, 4);
  g.lineTo(-30, 4);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffb84d';
  g.fillRect(-36, -4, 70, 3);
  g.fillStyle = '#f2fffb';
  g.fillRect(-14, -24, 24, 16);
  g.fillStyle = '#7fe0d0';
  g.fillRect(-10, -20, 6, 5);
  g.fillRect(0, -20, 6, 5);
  g.fillStyle = '#ff7a66';
  g.fillRect(4, -38, 8, 14);
  g.fillStyle = '#1d3f4d';
  g.fillRect(4, -39, 8, 3);
  g.strokeStyle = '#1d3f4d';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-22, -8);
  g.lineTo(-22, -34);
  g.moveTo(-22, -30);
  g.lineTo(-44, -12);
  g.stroke();
  g.restore();
}

function buoy(g: CanvasRenderingContext2D, x: number, y: number, t: number, ph: number): void {
  shadow(g, x, y, 7, 0.15);
  g.fillStyle = '#ff7a66';
  g.fillRect(x - 4, y - 14, 8, 14);
  g.fillStyle = '#ffffff';
  g.fillRect(x - 4, y - 9, 8, 4);
  g.fillStyle = '#23495a';
  g.beginPath();
  g.moveTo(x - 6, y - 14);
  g.lineTo(x, y - 20);
  g.lineTo(x + 6, y - 14);
  g.fill();
  // blinking light
  const on = Math.sin(t * 3.4 + ph) > 0.3;
  if (on) {
    g.fillStyle = 'rgba(255,227,107,.35)';
    g.beginPath();
    g.arc(x, y - 22, 7, 0, TAU);
    g.fill();
  }
  g.fillStyle = on ? '#ffe36b' : '#7a8f95';
  g.beginPath();
  g.arc(x, y - 22, 2.4, 0, TAU);
  g.fill();
}

function crate(g: CanvasRenderingContext2D, x: number, y: number): void {
  shadow(g, x, y, 12, 0.2);
  g.fillStyle = '#c59a6b';
  g.fillRect(x - 9, y - 12, 18, 12);
  g.strokeStyle = '#8a6443';
  g.lineWidth = 1.2;
  g.strokeRect(x - 9, y - 12, 18, 12);
  g.beginPath();
  g.moveTo(x - 9, y - 12);
  g.lineTo(x + 9, y);
  g.stroke();
}

/** Harbour crane: the jib swings in and out over the pier and the crate on the hook swings. */
function crane(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  shadow(g, x, y, 14, 0.2);
  g.fillStyle = '#4f6b78';
  g.fillRect(x - 8, y - 8, 16, 8);
  g.strokeStyle = '#f0a64b';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - 3, y - 8);
  g.lineTo(x - 3, y - 120);
  g.moveTo(x + 3, y - 8);
  g.lineTo(x + 3, y - 120);
  g.stroke();
  g.lineWidth = 1.2;
  g.beginPath();
  for (let yy = y - 16; yy > y - 116; yy -= 12) {
    g.moveTo(x - 3, yy);
    g.lineTo(x + 3, yy - 6);
  }
  g.stroke();
  const reach = 92 + 40 * (0.5 + 0.5 * Math.sin(t * 0.45));
  const tipX = x - reach;
  const tipY = y - 116;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x, y - 118);
  g.lineTo(tipX, tipY);
  g.stroke();
  const swing = Math.sin(t * 2.1);
  const hy = tipY + 58 + swing * 4;
  g.lineWidth = 1;
  g.strokeStyle = '#2b3f4a';
  g.beginPath();
  g.moveTo(tipX, tipY);
  g.lineTo(tipX, hy);
  g.stroke();
  g.save();
  g.translate(tipX, hy);
  g.rotate(swing * 0.12);
  g.fillStyle = '#e2b07a';
  g.fillRect(-8, -2, 16, 12);
  g.strokeStyle = '#8a6443';
  g.strokeRect(-8, -2, 16, 12);
  g.restore();
}

function bollard(g: CanvasRenderingContext2D, x: number, y: number): void {
  shadow(g, x, y, 7, 0.2);
  g.fillStyle = '#3d4a66';
  g.beginPath();
  g.roundRect(x - 4, y - 12, 8, 12, [3, 3, 0, 0]);
  g.fill();
  g.fillStyle = '#ffffff';
  g.fillRect(x - 4, y - 9, 8, 2);
}

/** Rock with a snowy top and hanging icicles that catch the light. */
function rockIcicles(g: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, t: number): void {
  rock(g, x, y, s, '#7fa4ad');
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const xs = [-11, -4, 3, 11];
  const edge = [-14.4, -20, -18.8, -14.7];
  for (let i = 0; i < 4; i++) {
    const ix = xs[i]!;
    const ey = edge[i]!;
    const len = 5 + ((seed + i * 3) % 4) * 1.5;
    g.fillStyle = '#e9fcff';
    g.strokeStyle = '#a6e6f2';
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(ix - 2.2, ey);
    g.lineTo(ix + 2.2, ey);
    g.lineTo(ix, ey + len);
    g.closePath();
    g.fill();
    g.stroke();
    if (i === (seed % 4)) sparkle(g, ix, ey + len, 1.6, Math.max(0, Math.sin(t * 2 + seed)) * 0.9);
  }
  g.restore();
}

/** Striped lighthouse with a glowing lamp room, flag and gallery. */
function drawLighthouse(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  shadow(g, x, y, 52, 0.25);
  g.fillStyle = '#6f8f99';
  g.beginPath();
  g.moveTo(x - 58, y);
  g.lineTo(x - 40, y - 18);
  g.lineTo(x + 40, y - 18);
  g.lineTo(x + 58, y);
  g.fill();
  // tower half-width grows toward the base
  const hw = (d: number) => 13 + (d / LH_H) * 10;
  for (let i = 0; i < 6; i++) {
    const d0 = (i * LH_H) / 6;
    const d1 = ((i + 1) * LH_H) / 6;
    g.fillStyle = i % 2 ? '#ffffff' : '#2fa9a2';
    g.beginPath();
    g.moveTo(x - hw(d0), y - d0);
    g.lineTo(x + hw(d0), y - d0);
    g.lineTo(x + hw(d1), y - d1);
    g.lineTo(x - hw(d1), y - d1);
    g.closePath();
    g.fill();
  }
  // shaded right side
  g.fillStyle = 'rgba(20,70,90,.18)';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + hw(0), y);
  g.lineTo(x + hw(LH_H), y - LH_H);
  g.lineTo(x, y - LH_H);
  g.closePath();
  g.fill();
  const top = y - LH_H;
  // gallery and rail
  g.fillStyle = '#3d4a66';
  g.fillRect(x - 17, top - 3, 34, 4);
  g.strokeStyle = '#3d4a66';
  g.lineWidth = 1;
  g.beginPath();
  for (let k = -16; k <= 16; k += 8) {
    g.moveTo(x + k, top - 3);
    g.lineTo(x + k, top - 10);
  }
  g.stroke();
  // lamp room (pulses)
  g.fillStyle = '#3d4a66';
  g.fillRect(x - 10, top - 22, 20, 19);
  const pulse = 0.8 + Math.sin(t * 5) * 0.15;
  g.fillStyle = `rgba(255,244,178,${pulse.toFixed(2)})`;
  g.fillRect(x - 7, top - 19, 14, 13);
  g.fillStyle = '#2f6f86';
  g.beginPath();
  g.moveTo(x - 12, top - 22);
  g.quadraticCurveTo(x, top - 36, x + 12, top - 22);
  g.fill();
  flag(g, x, top - 34, t, '#ff5e7a', 16);
}

/** Whale rising out of the water, with a tail that waves as it goes. */
function whaleActor(t: number): Drawable {
  return { y: WHALE_Y, draw: (g) => drawWhale(g, WHALE_X, WHALE_Y, whaleState(t).h, t) };
}

const scene: TownScene = {
  sky: ['#5fc7d8', '#a6e8e6', '#f2fbf6'],
  mountains: { far: ['#9fd9e0', '#7fc3cf'], mid: ['#c4ecee', '#9fdbe0'], cap: '#f2fbf6' },
  ground: ['#eafaf7', '#bdeee6'],
  road: { edge: '#8fd0c8', fill: '#d7f3ee', dash: '#f4fffc' },
  celestial: 'sun',
  snow: 0.3,

  init(api: TownApi) {
    const r = api.rnd;
    // landmark first: the lighthouse on the right-hand point
    const lp = api.place(110, 1300, 1720, 410, WH - 100);
    lh = { x: lp.x, y: lp.y + 60 };
    api.reserve(lh.x + 96, lh.y, 40);
    api.reserve(CRANE.x, CRANE.y - 60, 60);
    const keeper = { x: lh.x + 96, y: lh.y + 2, s: 1.2, roof: '#ff7a66', timer: { next: r.next() } };
    const cottages = api.scatter(4, 110, 432, 560).map((p, i) => ({ ...p, s: 0.85 + r.next() * 0.3, roof: ROOFS[i % ROOFS.length]!, timer: { next: r.next() } }));
    houses = [keeper, ...cottages];
    rocks = api.scatter(10, 58, 392, WH - 8).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ic: Math.floor(r.next() * 7) }));
    bollards = api.scatter(8, 70, 398, 470);
    trees = api.scatter(34, 34, 420, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    // the pier and its crates (fixed on the shore)
    crates = [
      { x: 420, y: PIER.y },
      { x: 438, y: PIER.y },
      { x: 429, y: PIER.y - 12 },
      { x: 560, y: PIER.y },
      { x: 578, y: PIER.y },
    ];
    // sea
    bergs = Array.from({ length: 4 }, () => ({ x: r.next() * TW, y: HORIZON + 22 + r.next() * 34, s: 0.9 + r.next() * 0.5, ph: r.next() * TAU }));
    sails = Array.from({ length: 4 }, (_, i) => ({ x: r.next() * TW, y: 292 + r.next() * 52, s: 0.85 + r.next() * 0.25, ph: r.next() * TAU, sail: SAILS[i % SAILS.length]! }));
    buoys = Array.from({ length: 6 }, () => ({ x: r.next() * TW, y: 300 + r.next() * 58, ph: r.next() * TAU }));
    const floeY = [330, 314, 352];
    floes = floeY.map((y, i) => ({ x: r.next() * TW, y, w: 44 + r.next() * 14, ph: r.next() * TAU + i }));
    penguins = Array.from({ length: 4 }, (_, k) => ({ floe: k % 3, off: r.next() * PERIOD }));
    drifts = Array.from({ length: 12 }, () => ({ x: r.next() * TW, y: 436 + r.next() * 170, rx: 50 + r.next() * 80 }));
  },

  update(t, dt, api) {
    for (const h of houses) if (every(h.timer, dt, 0.35)) emitSmoke(api, h.x + 12 * h.s, h.y - 54 * h.s);
    // trawler funnel smoke
    const tp = trawlerPos(t);
    if (every(trawlSmoke, dt, 0.3)) emitSmoke(api, tp.x + 8, tp.y - 40);
    // whale spray while it spouts
    const w = whaleState(t);
    if (w.spout && every(whaleSpray, dt, 0.07)) {
      for (let k = 0; k < 3; k++)
        api.emit({
          x: WHALE_X + 34 + (Math.random() - 0.5) * 5,
          y: WHALE_Y - 24 * w.h - 12,
          vx: (Math.random() - 0.5) * 50,
          vy: -150 - Math.random() * 90,
          max: 0.9 + Math.random() * 0.4,
          r: 2 + Math.random(),
          grow: -0.8,
          color: '235,255,252',
          g: 330,
          kind: 'glow',
        });
    }
    // penguin splashes at the dive entry (0.55 of the cycle) and the climb-out (0.8)
    for (const p of penguins) {
      const q1 = (t + p.off) / PERIOD;
      const q0 = (t - dt + p.off) / PERIOD;
      for (const th of [0.55, 0.8]) {
        if (Math.floor(q1 - th) > Math.floor(q0 - th)) {
          const f = floePos(p.floe, t);
          burst(api, f.x + 44, f.y + 6, 12, '225,252,255', 60);
        }
      }
    }
  },

  drawSky(g, t) {
    for (let i = 0; i < 5; i++) {
      const x = ((i * 430 + t * (5 + i * 2)) % (TW + 600)) - 300;
      cloud(g, x, 56 + i * 26, 0.55 + (i % 3) * 0.22, 'rgba(255,255,255,.9)');
    }
    // two gull flocks wheel in wide loops over the bay, plus a lone gull skimming
    const a = t * 0.42;
    flock(g, 430 + Math.cos(a) * 170, 150 + Math.sin(a * 2) * 14, t, 5, GULL, Math.cos(a) >= 0 ? 1 : -1);
    const b = t * 0.31 + 2;
    flock(g, 1330 + Math.cos(b) * 190, 112 + Math.sin(b * 2) * 12, t + 1.3, 4, GULL, Math.cos(b) >= 0 ? -1 : 1);
    flock(g, ((t * 50) % (TW + 400)) - 200, 205, t + 3, 3, GULL);
  },

  drawGround(g, t) {
    drawSea(g, t);
    // soft drifts on the land
    g.fillStyle = 'rgba(255,255,255,.5)';
    for (const d of drifts) {
      g.beginPath();
      g.ellipse(d.x, d.y, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    // cloud shadows sliding over sea and land
    g.fillStyle = 'rgba(20,90,110,.07)';
    for (let i = 0; i < 3; i++) {
      const x = ((i * 700 + t * 14) % (TW + 600)) - 300;
      g.beginPath();
      g.ellipse(x, 300 + i * 90, 190, 30, 0, 0, TAU);
      g.fill();
    }
    drawPier(g);
    for (let i = 0; i < floes.length; i++) drawFloe(g, floePos(i, t), floes[i]!.w, i, t);
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sw = api.wind * 0.04;
    for (const p of trees) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sw + Math.sin(t * 1.3 + p.ph) * 0.03, TREE) });
    for (const p of bollards) out.push({ y: p.y, draw: (g) => bollard(g, p.x, p.y) });
    for (const h of houses) out.push({ y: h.y, draw: (g) => house(g, h.x, h.y, h.s, h.roof, t, '#f2fffb') });
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rockIcicles(g, p.x, p.y, p.s, p.ic, t) });
    for (const c of crates) out.push({ y: c.y, draw: (g) => crate(g, c.x, c.y) });
    out.push({ y: CRANE.y, draw: (g) => crane(g, CRANE.x, CRANE.y, t) });
    out.push({ y: lh.y, draw: (g) => drawLighthouse(g, lh.x, lh.y, t) });
    // sea: icebergs and boats bob and drift, buoys bob and blink
    for (const b of bergs) {
      const x = sway(b.x, t, b.ph, 30, 0.05);
      out.push({ y: b.y, draw: (g) => iceberg(g, x, b.y, b.s, t) });
    }
    for (const b of buoys) {
      const y = b.y + Math.sin(t * 1.6 + b.ph) * 2;
      out.push({ y, draw: (g) => buoy(g, b.x, y, t, b.ph) });
    }
    const tp = trawlerPos(t);
    out.push({ y: tp.y, draw: (g) => drawTrawler(g, tp.x, tp.y, t) });
    for (const s of sails) {
      const x = sway(s.x, t, s.ph, 46, 0.07);
      out.push({ y: s.y, draw: (g) => boat(g, x, s.y, s.s, t + s.ph, s.sail) });
    }
    out.push(whaleActor(t));
    // penguins on the floes: standing, diving, swimming (a ripple), climbing out
    for (let k = 0; k < penguins.length; k++) {
      const p = penguins[k]!;
      const st = penguinState(p, t);
      if (st.swim) {
        out.push({
          y: st.y,
          draw: (g) => {
            const ph = (t * 0.8 + k * 0.3) % 1;
            g.strokeStyle = `rgba(230,255,252,${((1 - ph) * 0.6).toFixed(2)})`;
            g.lineWidth = 1.2;
            g.beginPath();
            g.ellipse(st.x, st.y, 6 + 14 * ph, 2 + 3 * ph, 0, 0, TAU);
            g.stroke();
          },
        });
      } else {
        out.push({
          y: st.y + 1,
          draw: (g) => {
            g.globalAlpha = st.a;
            penguin(g, st.x, st.y, t, k, false);
            g.globalAlpha = 1;
          },
        });
      }
    }
    return out;
  },

  drawFront(g, t) {
    // lamp glow and two sweeping beams from the lighthouse lamp
    const lx = lh.x;
    const ly = lh.y - LH_H - 13;
    const rg = g.createRadialGradient(lx, ly, 2, lx, ly, 46);
    rg.addColorStop(0, 'rgba(255,246,190,0.85)');
    rg.addColorStop(1, 'rgba(255,246,190,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(lx, ly, 46, 0, TAU);
    g.fill();
    for (let k = 0; k < 2; k++) {
      const a = t * 0.8 + k * Math.PI;
      const half = 0.12;
      const L = 520;
      g.fillStyle = 'rgba(255,248,205,0.17)';
      g.beginPath();
      g.moveTo(lx, ly);
      g.lineTo(lx + Math.cos(a - half) * L, ly + Math.sin(a - half) * L);
      g.lineTo(lx + Math.cos(a + half) * L, ly + Math.sin(a + half) * L);
      g.closePath();
      g.fill();
    }
  },
};

export default scene;
