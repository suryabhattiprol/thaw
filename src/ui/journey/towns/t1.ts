/**
 * Town 2 · Snowmere: a lake town on a bright, cool day.
 * Cast: a big frozen lake with open water (ripples, glints, skate marks, ice cracks), three canoes paddled
 * across the water with V wakes, ducks and loons swimming, a fisherman on a wooden dock whose fish leaps and
 * splashes, ice-fishing huts with smoke, log cabins with chimneys, reed beds, swaying pines, a skating child
 * on the frozen corner, a villager walking a sled dog along the road, geese flocks, clouds and a kite.
 * LANDMARK: a boathouse with a turning waterwheel, a flag and a lantern-lit porch.
 */
import type { Drawable, G, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import { TAU, burst, cabin, cloud, emitSmoke, every, flag, flock, kickSnow, lantern, person, pine, rock, shadow, snowman, sparkle } from '../lib';

/** Open water is this fraction of the frozen lake's radius; the rest is ice. */
const WATER = 0.7;

interface Mover {
  ph: number;
  speed: number;
  fx: number;
  fy: number;
  timer: { next: number };
}
interface Canoe extends Mover {
  color: string;
  seed: number;
}
interface Chimney extends Pt {
  s: number;
  timer: { next: number };
}

// ---------------------------------------------------------------- state filled in init()
let lake: Pt & { rx: number; ry: number } = { x: 0, y: 0, rx: 0, ry: 0 };
let boathouse: Pt = { x: 0, y: 0 };
let snowmanAt: Pt = { x: 0, y: 0 };
let fishH: Pt = { x: 0, y: 0 };
let fishPrev = 0;
let docks: { e: Pt; tip: Pt }[] = [];
let cracks: { a: number; r0: number; r1: number; al: number }[] = [];
let ripples: { x: number; y: number; ph: number; period: number }[] = [];
let canoes: Canoe[] = [];
let ducks: Mover[] = [];
let loons: Mover[] = [];
let huts: Chimney[] = [];
let cabins: Chimney[] = [];
let reeds: (Pt & { s: number; ph: number })[] = [];
let pines: (Pt & { s: number; ph: number })[] = [];
let rocks: (Pt & { s: number })[] = [];
let lanterns: Pt[] = [];
let sparkles: Pt[] = [];
let drifts: (Pt & { rx: number })[] = [];
const boatTimer = { next: 0 };

/** Point on the lake's outer ellipse at angle a and radius fraction f. */
function ringAt(a: number, f: number): Pt {
  return { x: lake.x + Math.cos(a) * lake.rx * f, y: lake.y + Math.sin(a) * lake.ry * f };
}

/** Position of a mover that circles the open water. dir is the sign of its horizontal motion. */
function moverAt(m: Mover, t: number): Pt & { a: number; dir: 1 | -1 } {
  const a = m.ph + t * m.speed;
  const rx = lake.rx * WATER * m.fx;
  const ry = lake.ry * WATER * m.fy;
  const vx = -Math.sin(a) * rx * m.speed;
  return { x: lake.x + Math.cos(a) * rx, y: lake.y + Math.sin(a) * ry, a, dir: vx >= 0 ? 1 : -1 };
}

/** The skating child on the frozen upper-right corner of the lake. */
function skaterAt(t: number): Pt & { dir: 1 | -1 } {
  const a = -0.55 + Math.sin(t * 0.45) * 0.34;
  return { x: lake.x + Math.cos(a) * lake.rx * 0.86, y: lake.y + Math.sin(a) * lake.ry * 0.86, dir: Math.cos(t * 0.45) >= 0 ? 1 : -1 };
}

/** Phase of the fisherman's fish: 0..1 while it is in the air, -1 otherwise. */
function fishU(t: number): number {
  const c = t % 7;
  return c >= 5.2 && c <= 6.2 ? c - 5.2 : -1;
}

/** Sideways walking offset from the road centreline. */
function roadSide(a: number, off: number): Pt {
  return { x: -Math.sin(a) * off, y: Math.cos(a) * off };
}

// ---------------------------------------------------------------- local drawing helpers

/** Short V-shaped wake trailing behind something moving with direction dir. */
function wakeV(g: G, x: number, y: number, dir: 1 | -1, len: number, alpha: number): void {
  g.strokeStyle = `rgba(255,255,255,${Math.max(0, alpha).toFixed(2)})`;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x - dir * 8, y - 1);
  g.lineTo(x - dir * len, y - len * 0.35);
  g.moveTo(x - dir * 8, y + 1);
  g.lineTo(x - dir * len, y + len * 0.35);
  g.stroke();
}

/** Wooden dock running from the shore end e out into the water to tip. */
function drawDock(g: G, e: Pt, tip: Pt): void {
  const len = Math.hypot(tip.x - e.x, tip.y - e.y);
  const ang = Math.atan2(tip.y - e.y, tip.x - e.x);
  g.save();
  g.translate(e.x, e.y);
  g.rotate(ang);
  g.fillStyle = 'rgba(30,60,90,.28)';
  g.fillRect(2, 5, len, 3);
  g.fillStyle = '#a7784c';
  g.fillRect(0, -6, len, 12);
  g.strokeStyle = '#7a532f';
  g.lineWidth = 1;
  for (let x = 6; x < len; x += 9) {
    g.beginPath();
    g.moveTo(x, -6);
    g.lineTo(x, 6);
    g.stroke();
  }
  g.fillStyle = '#5a3a22';
  for (let x = 4; x <= len; x += 36) {
    g.fillRect(x, 6, 3, 7);
    g.fillRect(x, -13, 3, 7);
  }
  g.restore();
}

/** Canoe with a paddler whose paddle swings through a stroke. */
function canoe(g: G, x: number, y: number, t: number, dir: 1 | -1, color: string, seed: number): void {
  shadow(g, x, y + 3, 26, 0.16);
  g.save();
  g.translate(x, y + Math.sin(t * 2 + seed) * 0.8);
  g.scale(dir, 1);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-26, -4);
  g.quadraticCurveTo(-18, 6, 0, 6);
  g.quadraticCurveTo(18, 6, 26, -5);
  g.quadraticCurveTo(0, -1, -26, -4);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath();
  g.ellipse(0, -2, 20, 1.4, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#2b3a55';
  g.fillRect(-3, -12, 6, 8);
  g.fillStyle = '#ffd7a8';
  g.beginPath();
  g.arc(0, -15, 3, 0, TAU);
  g.fill();
  const s = Math.sin(t * 3.2 + seed);
  g.strokeStyle = '#6b4327';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(3, -10);
  g.lineTo(3 + s * 12, 5);
  g.stroke();
  g.fillStyle = '#8a5a36';
  g.beginPath();
  g.ellipse(3 + s * 12, 5, 2.6, 2, 0, 0, TAU);
  g.fill();
  g.restore();
}

/** Duck or loon swimming, bobbing on the water. */
function swimmer(g: G, x: number, y: number, t: number, dir: 1 | -1, s: number, seed: number, body: string, head: string, collar: boolean): void {
  const bob = Math.sin(t * 4 + seed) * 0.7;
  g.save();
  g.translate(x, y + bob);
  g.scale(dir * s, s);
  g.fillStyle = body;
  g.beginPath();
  g.ellipse(0, 0, 11, 5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(-9, -2);
  g.lineTo(-16, -6);
  g.lineTo(-13, 1);
  g.fill();
  g.fillStyle = head;
  g.beginPath();
  g.ellipse(6, -6, 4, 3.6, 0, 0, TAU);
  g.fill();
  if (collar) {
    g.fillStyle = '#f4f7ff';
    g.beginPath();
    g.ellipse(4, -3.5, 2.2, 1.2, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#ffa43c';
  g.beginPath();
  g.moveTo(9.5, -6.5);
  g.lineTo(14, -5.5);
  g.lineTo(9.5, -4.5);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.5)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.ellipse(0, 3, 12, 1.6, 0, 0, TAU);
  g.stroke();
  g.restore();
}

/** Ice-fishing hut on the ice, with a dark hole and a pulsing ring of ripples beside it. */
function iceHut(g: G, x: number, y: number, s: number, t: number, seed: number): void {
  shadow(g, x, y + 2, 20 * s, 0.2);
  const pulse = (t * 0.5 + seed) % 1;
  g.strokeStyle = `rgba(255,255,255,${(0.7 * (1 - pulse)).toFixed(2)})`;
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(x - 18 * s, y + 6 * s, (4 + pulse * 8) * s, (1.5 + pulse * 2.5) * s, 0, 0, TAU);
  g.stroke();
  g.fillStyle = '#1d4f75';
  g.beginPath();
  g.ellipse(x - 18 * s, y + 6 * s, 6 * s, 2.4 * s, 0, 0, TAU);
  g.fill();
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = '#c79a6b';
  g.fillRect(-13, -18, 26, 18);
  g.fillStyle = '#8f5f3d';
  g.beginPath();
  g.moveTo(-16, -17);
  g.lineTo(0, -30);
  g.lineTo(16, -17);
  g.fill();
  g.fillStyle = `rgba(255,208,101,${(0.7 + Math.sin(t * 2.2 + seed) * 0.2).toFixed(2)})`;
  g.fillRect(-8, -11, 7, 6);
  g.fillStyle = '#4a2e1c';
  g.fillRect(3, -11, 6, 11);
  g.fillStyle = '#4a4a4a';
  g.fillRect(5, -34, 2.5, 8);
  g.restore();
}

/** Log cabin with a stone chimney drawn over the roof. */
function cabinChimney(g: G, x: number, y: number, s: number, t: number): void {
  cabin(g, x, y, s, t);
  g.fillStyle = '#5b4a44';
  g.fillRect(x + 14 * s, y - 50 * s, 7 * s, 18 * s);
}

/** Clump of reeds whose heads sway in the breeze. */
function reedClump(g: G, x: number, y: number, t: number, s: number, ph: number): void {
  g.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const bx = x + (k - 2.5) * 3.2 * s;
    const h = (16 + ((k * 7 + 3) % 5) * 3) * s;
    const sway = Math.sin(t * 1.5 + ph + k * 0.6) * 3.5 * s;
    g.strokeStyle = k % 2 ? '#b9c68a' : '#9aac6e';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(bx, y);
    g.quadraticCurveTo(bx + sway * 0.4, y - h * 0.6, bx + sway, y - h);
    g.stroke();
    if (k % 3 === 0) {
      g.fillStyle = '#6b4a2e';
      g.beginPath();
      g.ellipse(bx + sway, y - h + 4 * s, 1.6 * s, 3.6 * s, 0, 0, TAU);
      g.fill();
    }
  }
}

/** Trotting sled dog with a wagging tail. dir is the way it faces. */
function dog(g: G, x: number, y: number, t: number, dir: 1 | -1, seed: number): void {
  shadow(g, x, y, 12, 0.15);
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  const bob = Math.abs(Math.sin(t * 9 + seed)) * 1.2;
  g.fillStyle = '#c9a27a';
  g.beginPath();
  g.ellipse(0, -8 - bob, 9, 4.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(9, -11 - bob, 4, 3.4, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#7a5a3a';
  g.beginPath();
  g.ellipse(12, -11.5 - bob, 2.2, 1.4, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#c9a27a';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-8, -9 - bob);
  g.quadraticCurveTo(-12, -15 - bob, -15 + Math.sin(t * 12 + seed) * 2, -14 - bob);
  g.stroke();
  const legs = [-6, -3, 4, 7];
  g.strokeStyle = '#8c6a48';
  g.lineWidth = 2;
  for (let k = 0; k < legs.length; k++) {
    const lx = legs[k]!;
    const swing = Math.sin(t * 9 + seed + (k % 2 === 0 ? 0 : Math.PI)) * 3;
    g.beginPath();
    g.moveTo(lx, -5);
    g.lineTo(lx + swing, 0);
    g.stroke();
  }
  g.restore();
}

/** The landmark: a boathouse with a turning waterwheel, a flag and a lantern-lit porch. (x, y) is the base centre. */
function drawBoathouse(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 130, 0.22);
  // body with plank lines
  g.fillStyle = '#8c5a3c';
  g.fillRect(x - 100, y - 86, 200, 86);
  g.strokeStyle = 'rgba(60,35,20,.35)';
  g.lineWidth = 1.2;
  for (let py = y - 80; py < y - 4; py += 11) {
    g.beginPath();
    g.moveTo(x - 100, py);
    g.lineTo(x + 100, py);
    g.stroke();
  }
  // chimney
  g.fillStyle = '#5b3d2b';
  g.fillRect(x - 72, y - 136, 16, 40);
  // gable roof with snow cap
  g.fillStyle = '#c94f3d';
  g.beginPath();
  g.moveTo(x - 114, y - 82);
  g.lineTo(x, y - 150);
  g.lineTo(x + 114, y - 82);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(x - 118, y - 80);
  g.lineTo(x, y - 156);
  g.lineTo(x + 118, y - 80);
  g.lineTo(x + 104, y - 80);
  g.lineTo(x, y - 144);
  g.lineTo(x - 104, y - 80);
  g.fill();
  // lit boat doors
  const flick = 0.8 + Math.sin(t * 5) * 0.1 + Math.sin(t * 11) * 0.05;
  g.fillStyle = `rgba(255,190,90,${flick.toFixed(2)})`;
  g.fillRect(x - 34, y - 62, 68, 62);
  g.fillStyle = '#5a3a22';
  g.fillRect(x - 1, y - 62, 2, 62);
  // glowing windows
  for (const wx of [-72, 58]) {
    g.fillStyle = `rgba(255,208,101,${(0.75 + Math.sin(t * 2 + wx) * 0.2).toFixed(2)})`;
    g.fillRect(x + wx, y - 70, 14, 16);
  }
  // porch: deck, roof beam with snow, posts
  g.fillStyle = '#6b4327';
  g.fillRect(x - 124, y - 8, 248, 8);
  g.fillStyle = '#7c4f32';
  g.fillRect(x - 124, y - 98, 248, 8);
  g.fillStyle = '#ffffff';
  g.fillRect(x - 126, y - 102, 252, 5);
  g.fillStyle = '#4a2e1c';
  g.fillRect(x - 120, y - 90, 4, 82);
  g.fillRect(x + 116, y - 90, 4, 82);
  // lanterns hanging under the porch roof
  lantern(g, x - 92, y - 8, t, 0);
  lantern(g, x + 92, y - 8, t, 1);
  // flags: ridge flag and a porch corner flag
  flag(g, x, y - 150, t, '#ffd23f', 38);
  flag(g, x + 124, y - 102, t + 1, '#ff5e7a', 24);
  // waterwheel on the right, turning in the mill race
  const cx = x + 138;
  const cy = y - 34;
  const R = 42;
  g.fillStyle = '#4f7fa8';
  g.fillRect(x + 112, y - 10, 82, 10);
  g.fillStyle = '#5a3a22';
  g.fillRect(cx - 4, cy, 8, 30);
  g.save();
  g.translate(cx, cy);
  g.rotate(t * 1.4);
  g.strokeStyle = '#6b4327';
  g.lineWidth = 3;
  for (let k = 0; k < 8; k++) {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos((k * TAU) / 8) * R, Math.sin((k * TAU) / 8) * R);
    g.stroke();
  }
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.stroke();
  g.fillStyle = '#8c5a3c';
  for (let k = 0; k < 8; k++) {
    g.save();
    g.rotate((k * TAU) / 8);
    g.fillRect(-5, R - 2, 10, 8);
    g.restore();
  }
  g.restore();
  g.fillStyle = '#3e2716';
  g.beginPath();
  g.arc(cx, cy, 5, 0, TAU);
  g.fill();
}

const scene: TownScene = {
  sky: ['#7fa8ff', '#c7d6ff', '#eef1ff'],
  mountains: { far: ['#b8c6ee', '#9aaedc'], mid: ['#d5dcf6', '#b3bfe6'], cap: '#ffffff' },
  ground: ['#f5f3ff', '#dcd9f3'],
  road: { edge: '#b9b2d6', fill: '#e4e0f3', dash: '#ffffff' },
  celestial: 'sun',
  snow: 0.4,

  init(api: TownApi) {
    const r = api.rnd;
    // big features first, so the scatter of small props avoids them
    const bp = api.place(130, 1300, 1720, HORIZON + 80, WH - 60);
    boathouse = { x: bp.x, y: bp.y + 78 };
    const lp = api.place(60, 480, 1080, HORIZON + 100, WH - 80);
    lake = { x: lp.x, y: lp.y, rx: 190, ry: 62 };
    // keep props off the whole lake, not just its centre
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      api.reserve(lake.x + Math.cos(a) * lake.rx, lake.y + Math.sin(a) * lake.ry, 26);
    }
    // ice-fishing huts sit on the frozen ring
    huts = [-1.55, -2.25, 1.55, 1.05].map((a, i) => {
      const p = ringAt(a, 0.9);
      api.reserve(p.x, p.y, 30);
      return { ...p, s: 0.9 + (i % 2) * 0.15, timer: { next: r.next() } };
    });
    // two wooden docks reaching into the open water
    docks = [0.3, 2.85].map((a) => ({ e: ringAt(a, 1), tip: ringAt(a, 0.42) }));
    fishH = { x: docks[0]!.tip.x + 40, y: docks[0]!.tip.y + 6 };
    snowmanAt = api.place(30, 150, 1700);

    cabins = api.scatter(5, 90, HORIZON + 50, WH - 24).map((p) => ({ ...p, s: 0.85 + r.next() * 0.3, timer: { next: r.next() } }));
    rocks = api.scatter(6, 70).map((p) => ({ ...p, s: 0.6 + r.next() * 0.6 }));
    pines = api.scatter(60, 34, HORIZON + 18, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    reeds = Array.from({ length: 16 }, () => {
      const p = ringAt(r.next() * TAU, 1.04 + r.next() * 0.14);
      return { x: p.x, y: Math.min(WH - 8, Math.max(HORIZON + 12, p.y)), s: 0.8 + r.next() * 0.5, ph: r.next() * TAU };
    });

    // water and ice details
    cracks = Array.from({ length: 14 }, () => ({ a: r.next() * TAU, r0: 0.72 + r.next() * 0.08, r1: 0.9 + r.next() * 0.08, al: 0.35 + r.next() * 0.3 }));
    ripples = Array.from({ length: 9 }, () => {
      const a = r.next() * TAU;
      const f = Math.sqrt(r.next()) * 0.62;
      return { x: lake.x + Math.cos(a) * lake.rx * f, y: lake.y + Math.sin(a) * lake.ry * f, ph: r.next() * 3, period: 2.4 + r.next() * 1.6 };
    });
    const mk = (ph: number, speed: number, fx: number, fy: number): Mover => ({ ph, speed, fx, fy, timer: { next: r.next() * 0.4 } });
    canoes = [
      { ...mk(0.2, 0.3, 0.6, 0.6), color: '#e4572e', seed: 0.5 },
      { ...mk(2.5, -0.22, 0.4, 0.5), color: '#ffc857', seed: 2.1 },
      { ...mk(4.3, 0.34, 0.78, 0.7), color: '#4fb0c6', seed: 4.0 },
    ];
    ducks = [mk(0.4, 0.16, 0.9, 0.85), mk(2.2, -0.14, 0.7, 0.72), mk(3.9, 0.18, 0.82, 0.9), mk(5.3, -0.12, 0.55, 0.6)];
    loons = [mk(1.0, 0.09, 0.95, 0.92), mk(4.1, -0.08, 0.6, 0.55)];

    sparkles = Array.from({ length: 40 }, () => ({ x: r.next() * TW, y: HORIZON + 20 + r.next() * (WH - HORIZON - 30) }));
    drifts = Array.from({ length: 14 }, () => ({ x: r.next() * TW, y: HORIZON + 30 + r.next() * (WH - HORIZON - 40), rx: 60 + r.next() * 90 }));

    // lanterns beside the road, every fourth pair of nodes
    lanterns = [];
    for (let k = 2; k < api.nodes.length - 1; k += 4) {
      const a = api.nodes[k]!;
      const b = api.nodes[k + 1]!;
      lanterns.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 });
    }
  },

  update(t, dt, api) {
    for (const c of cabins) if (every(c.timer, dt, 0.35)) emitSmoke(api, c.x + 17.5 * c.s, c.y - 50 * c.s);
    for (const h of huts) if (every(h.timer, dt, 0.4)) emitSmoke(api, h.x + 5 * h.s, h.y - 34 * h.s);
    if (every(boatTimer, dt, 0.3)) emitSmoke(api, boathouse.x - 64, boathouse.y - 140);
    // paddle spray
    for (const c of canoes) {
      if (every(c.timer, dt, 0.5)) {
        const p = moverAt(c, t);
        burst(api, p.x + p.dir * 3, p.y + 4, 4, '210,236,255', 34);
      }
    }
    // fish: splash when it leaps clear of the water, and again when it re-enters
    const cur = t % 7;
    if (fishPrev < 5.2 && cur >= 5.2) burst(api, fishH.x, fishH.y, 14, '210,240,255', 60);
    if (fishPrev < 6.2 && cur >= 6.2) burst(api, fishH.x, fishH.y, 18, '225,245,255', 80);
    fishPrev = cur;
    // skating blades throw a little ice spray
    const sk = skaterAt(t);
    if (Math.random() < dt * 3) kickSnow(api, sk.x - sk.dir * 8, sk.y + 3, sk.dir);
  },

  drawSky(g, t) {
    for (let i = 0; i < 5; i++) {
      const x = ((i * 420 + t * (6 + i * 2)) % (TW + 600)) - 300;
      cloud(g, x, 52 + i * 24, 0.6 + (i % 3) * 0.25);
    }
    // kite on a string, bobbing above the lake
    const kx = TW * 0.58 + Math.sin(t * 0.35) * 70;
    const ky = 100 + Math.sin(t * 0.8) * 8;
    g.strokeStyle = 'rgba(70,90,120,.5)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(kx, ky + 12);
    g.lineTo(kx + 40, HORIZON - 40);
    g.stroke();
    g.fillStyle = '#ff5e7a';
    g.beginPath();
    g.moveTo(kx, ky - 14);
    g.lineTo(kx + 10, ky);
    g.lineTo(kx, ky + 14);
    g.lineTo(kx - 10, ky);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.moveTo(kx, ky - 14);
    g.lineTo(kx + 10, ky);
    g.lineTo(kx, ky);
    g.closePath();
    g.fill();
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(kx, ky + 14);
    g.quadraticCurveTo(kx - 6 + Math.sin(t * 4) * 4, ky + 24, kx - 2 + Math.sin(t * 3) * 5, ky + 36);
    g.stroke();
    // geese flocks crossing the sky in both directions
    flock(g, ((t * 40) % (TW + 800)) - 400, 118, t, 7, '#3d5878', 1);
    flock(g, TW + 400 - ((t * 30 + 500) % (TW + 800)), 66, t + 2, 5, '#55708f', -1);
  },

  drawGround(g, t) {
    const rx = lake.rx;
    const ry = lake.ry;
    const wr = rx * WATER;
    const hr = ry * WATER;
    // soft drifts
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (const d of drifts) {
      g.beginPath();
      g.ellipse(d.x, d.y, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    // lake bank shadow and the frozen ring
    g.fillStyle = 'rgba(70,110,160,.28)';
    g.beginPath();
    g.ellipse(lake.x, lake.y + 6, rx + 8, ry + 7, 0, 0, TAU);
    g.fill();
    const ice = g.createLinearGradient(lake.x - rx, lake.y - ry, lake.x + rx, lake.y + ry);
    ice.addColorStop(0, '#f6fbff');
    ice.addColorStop(1, '#d3d8f6');
    g.fillStyle = ice;
    g.beginPath();
    g.ellipse(lake.x, lake.y, rx, ry, 0, 0, TAU);
    g.fill();
    g.lineWidth = 1.2;
    for (const c of cracks) {
      g.strokeStyle = `rgba(110,140,210,${c.al.toFixed(2)})`;
      const p0 = ringAt(c.a, c.r0);
      const p1 = ringAt(c.a + 0.02, c.r1);
      g.beginPath();
      g.moveTo(p0.x, p0.y);
      g.lineTo(p1.x, p1.y);
      g.stroke();
    }
    // open water in the middle
    const wg = g.createLinearGradient(lake.x - wr, lake.y - hr, lake.x + wr, lake.y + hr);
    wg.addColorStop(0, '#2f78b8');
    wg.addColorStop(0.6, '#5fb2e6');
    wg.addColorStop(1, '#9bdcf7');
    g.fillStyle = wg;
    g.beginPath();
    g.ellipse(lake.x, lake.y, wr, hr, 0, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(30,80,130,.35)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(lake.x, lake.y, wr, hr, 0, 0, TAU);
    g.stroke();
    // expanding ripples
    g.lineWidth = 1.2;
    for (const rp of ripples) {
      const p = ((t + rp.ph) / rp.period) % 1;
      g.strokeStyle = `rgba(255,255,255,${((1 - p) * 0.6).toFixed(2)})`;
      const rad = 4 + p * 22;
      g.beginPath();
      g.ellipse(rp.x, rp.y, rad, rad * 0.3, 0, 0, TAU);
      g.stroke();
    }
    // glints sliding across the water
    for (let k = 0; k < 4; k++) {
      const gx = lake.x - wr * 0.8 + ((t * 22 + k * 97) % (wr * 1.6));
      const gy = lake.y + (k - 1.5) * hr * 0.4;
      g.fillStyle = `rgba(255,255,255,${(0.35 + Math.sin(t * 3 + k) * 0.25).toFixed(2)})`;
      g.beginPath();
      g.ellipse(gx, gy, 14, 2, -0.1, 0, TAU);
      g.fill();
    }
    // wakes behind canoes, ducks and loons
    for (const c of canoes) {
      for (let k = 0; k < 3; k++) {
        const p = moverAt(c, t - k * 0.6);
        wakeV(g, p.x, p.y + 2, p.dir, 26 + k * 12, 0.55 - k * 0.18);
      }
    }
    for (const d of ducks) {
      const p = moverAt(d, t);
      wakeV(g, p.x, p.y + 1, p.dir, 14, 0.5);
    }
    for (const l of loons) {
      const p = moverAt(l, t);
      wakeV(g, p.x, p.y + 1, p.dir, 22, 0.5);
    }
    // docks on top of the water
    for (const d of docks) drawDock(g, d.e, d.tip);
    // skate marks on the ice behind the skating child
    g.lineCap = 'round';
    for (let k = 1; k < 26; k++) {
      const a0 = skaterAt(t - (k - 1) * 0.12);
      const a1 = skaterAt(t - k * 0.12);
      g.strokeStyle = `rgba(255,255,255,${((1 - k / 26) * 0.7).toFixed(2)})`;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(a0.x, a0.y + 2);
      g.lineTo(a1.x, a1.y + 2);
      g.stroke();
    }
    // snow twinkles
    for (let i = 0; i < sparkles.length; i++) {
      const p = sparkles[i]!;
      sparkle(g, p.x, p.y, 2.2, Math.max(0, Math.sin(t * 1.7 + i * 2.3)) * 0.9);
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sway = api.wind * 0.04;
    for (const p of pines) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.3 + p.ph) * 0.03) });
    for (const p of reeds) out.push({ y: p.y, draw: (g) => reedClump(g, p.x, p.y, t, p.s, p.ph) });
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rock(g, p.x, p.y, p.s) });
    for (const p of cabins) out.push({ y: p.y, draw: (g) => cabinChimney(g, p.x, p.y, p.s, t) });
    for (const p of huts) out.push({ y: p.y, draw: (g) => iceHut(g, p.x, p.y, p.s, t, p.x * 0.01) });
    for (const [i, p] of lanterns.entries()) out.push({ y: p.y, draw: (g) => lantern(g, p.x, p.y, t, i) });
    out.push({ y: boathouse.y, draw: (g) => drawBoathouse(g, boathouse.x, boathouse.y, t) });
    out.push({ y: snowmanAt.y, draw: (g) => snowman(g, snowmanAt.x, snowmanAt.y, t) });

    // canoes, paddled across the open water
    for (const c of canoes) {
      const p = moverAt(c, t);
      out.push({ y: p.y, draw: (g) => canoe(g, p.x, p.y, t, p.dir, c.color, c.seed) });
    }
    // ducks and loons swimming
    for (const [i, d] of ducks.entries()) {
      const p = moverAt(d, t);
      out.push({ y: p.y, draw: (g) => swimmer(g, p.x, p.y, t, p.dir, 1, i * 1.7, '#9c7a5c', '#2d8f6f', false) });
    }
    for (const [i, l] of loons.entries()) {
      const p = moverAt(l, t);
      out.push({ y: p.y, draw: (g) => swimmer(g, p.x, p.y, t, p.dir, 1.25, i * 2.9 + 0.5, '#1f2735', '#1f2735', true) });
    }

    // fisherman at the end of the first dock, with a line into the water
    const tip = docks[0]!.tip;
    out.push({
      y: tip.y + 2,
      draw: (g) => {
        person(g, tip.x - 4, tip.y + 2, t, ['#3d7a4a', '#e67e22'], 0.1);
        const u = fishU(t);
        const bend = u >= 0 ? Math.sin(u * Math.PI) * 5 : 0;
        const hx = tip.x - 1;
        const hy = tip.y - 12;
        const rodX = hx + 34;
        const rodY = hy - 34 + bend;
        g.strokeStyle = '#5a3a22';
        g.lineWidth = 1.8;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(hx, hy);
        g.lineTo(rodX, rodY);
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.75)';
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(rodX, rodY);
        g.lineTo(fishH.x, fishH.y);
        g.stroke();
        g.fillStyle = '#ff5e7a';
        g.beginPath();
        g.arc(fishH.x, fishH.y, 1.6, 0, TAU);
        g.fill();
      },
    });

    // skating child on the frozen corner
    const sk = skaterAt(t);
    out.push({
      y: sk.y,
      draw: (g) => {
        g.save();
        g.translate(sk.x, sk.y);
        g.scale(0.72 * sk.dir, 0.72);
        person(g, 0, 0, t, ['#ff5e7a', '#ffd23f'], Math.cos(t * 0.45) * 0.2);
        g.restore();
      },
    });

    // villager walking the road, with the sled dog a few steps behind
    const L = api.roadLength;
    const d = (t * 20 + 200) % L;
    const vp = api.roadAt(d);
    const vs = roadSide(vp.a, 22);
    out.push({ y: vp.y + vs.y, draw: (g) => person(g, vp.x + vs.x, vp.y + vs.y, t, ['#8e44ad', '#f1c40f'], 0) });
    const dd = (d - 14 + L) % L;
    const dp = api.roadAt(dd);
    const ds = roadSide(dp.a, 22);
    out.push({ y: dp.y + ds.y + 0.5, draw: (g) => dog(g, dp.x + ds.x, dp.y + ds.y, t, 1, 0.7) });

    return out;
  },
};

export default scene;
