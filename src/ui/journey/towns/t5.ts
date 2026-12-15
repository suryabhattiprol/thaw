/**
 * Town 6 · Northwind: a wild, windswept violet plain at dusk.
 * Cast: two rows of three-blade wind turbines and two old windmills spinning at different speeds,
 * kite flyers with swaying kites, a yurt camp with smoke, a weather station with a spinning
 * anemometer and a turning vane, whipping banners, snowball tumbleweeds rolling, a walker whose
 * umbrella flips inside out, a reindeer herd trotting, windswept pines and grass tufts bending with
 * the wind, a frozen lake with glints, snow eddies, racing wind streaks, clouds, a propeller airship
 * and bird flocks.
 * LANDMARK (finale side): a giant wind palace with three huge turning sails, lit windows and flags.
 */
import type { Drawable, G, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import { TAU, cloud, emitSmoke, every, flock, person, pine, pond, shadow, sparkle, windmill } from '../lib';

// ---------------------------------------------------------------- state filled in init()
let tufts: (Pt & { s: number; ph: number })[] = [];
let pines: (Pt & { s: number; ph: number })[] = [];
let turbines: (Pt & { s: number; speed: number; ph: number })[] = [];
let mills: (Pt & { speed: number })[] = [];
let yurts: (Pt & { s: number; col: string; timer: { next: number } })[] = [];
let kites: (Pt & { col: string; ph: number; alt: number })[] = [];
let banners: (Pt & { col: string; h: number; ph: number })[] = [];
let drifts: (Pt & { rx: number })[] = [];
let sparkles: Pt[] = [];
let swirls: Pt[] = [];
let landmark: Pt = { x: 0, y: 0 };
let lake: Pt & { rx: number; ry: number } = { x: 0, y: 0, rx: 0, ry: 0 };
let station: Pt = { x: 0, y: 0 };
const flakeTimer = { next: 0 };
const hubTimer = { next: 0 };

const YURT_COLS = ['#f3e8ff', '#ffd6c2', '#e0d0ff', '#ffe6d6'];
const KITE_COLS = ['#ff7a66', '#ffd23f', '#5fd19b', '#6fb8ff', '#ff6fd0'];
const BANNER_COLS = ['#b48cff', '#ffb38a', '#ffffff', '#ff7a9c'];
const COATS: [string, string][] = [
  ['#ff7a66', '#ffd23f'],
  ['#6fb8ff', '#f3e8ff'],
  ['#5fd19b', '#b48cff'],
];

/** Positive modulo, so a moving thing loops forever over m units. */
function wrap(v: number, m: number): number {
  return ((v % m) + m) % m;
}

/** Three-blade wind turbine: tapered tower, nacelle and a hub that spins at its own speed. */
function turbine(g: G, x: number, y: number, s: number, t: number, speed: number, ph: number): void {
  const h = 92 * s;
  g.save();
  g.translate(x, y);
  shadow(g, 0, 0, 12 * s, 0.18);
  g.fillStyle = '#f4f0ff';
  g.beginPath();
  g.moveTo(-3 * s, 0);
  g.lineTo(-1.1 * s, -h);
  g.lineTo(1.1 * s, -h);
  g.lineTo(3 * s, 0);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(-4 * s, -h - 4 * s, 14 * s, 8 * s, 3 * s);
  g.fill();
  g.translate(4 * s, -h);
  g.rotate(t * speed + ph);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 3; i++) {
    g.rotate(TAU / 3);
    g.beginPath();
    g.moveTo(-2 * s, 0);
    g.lineTo(-0.7 * s, -34 * s);
    g.lineTo(0.7 * s, -34 * s);
    g.lineTo(2 * s, 0);
    g.fill();
  }
  g.fillStyle = '#c9b6ff';
  g.beginPath();
  g.arc(0, 0, 3 * s, 0, TAU);
  g.fill();
  g.restore();
}

/** Felt yurt with a glowing doorway and a smoke hole in the crown (pair with emitSmoke). */
function yurt(g: G, x: number, y: number, s: number, col: string, t: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 34, 0.2);
  g.fillStyle = col;
  g.fillRect(-28, -22, 56, 22);
  g.beginPath();
  g.ellipse(0, -22, 28, 22, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = 'rgba(60,30,100,.16)';
  g.fillRect(8, -22, 20, 22);
  g.fillStyle = '#6b4ad0';
  g.fillRect(-28, -15, 56, 4);
  g.fillStyle = `rgba(255,200,120,${(0.7 + Math.sin(t * 3 + x) * 0.2).toFixed(2)})`;
  g.beginPath();
  g.roundRect(-7, -12, 14, 12, [7, 7, 0, 0]);
  g.fill();
  g.fillStyle = '#3a2a5a';
  g.fillRect(-5, -46, 10, 4);
  g.restore();
}

/** Streamer on a pole that whips hard: fast, large ripples that grow towards the free end. */
function banner(g: G, x: number, y: number, t: number, col: string, h: number, ph: number): void {
  g.fillStyle = '#4a3a6a';
  g.fillRect(x - 1.5, y - h, 3, h);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x + 1.5, y - h);
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    g.lineTo(x + 1.5 + u * 40, y - h + 2 + Math.sin(t * 13 - u * 7 + ph) * 9 * u);
  }
  for (let i = 8; i >= 0; i--) {
    const u = i / 8;
    g.lineTo(x + 1.5 + u * 40, y - h + 14 + Math.sin(t * 13 - u * 7 + ph) * 9 * u - u * 4);
  }
  g.fill();
}

/** Diamond kite on a bowed string from the flyer's hand (hand is to the left); the tail flutters. */
function kite(g: G, hx: number, hy: number, t: number, col: string, ph: number, alt: number): void {
  const sw = Math.sin(t * 1.1 + ph);
  const kx = hx - 44 + sw * 12;
  const ky = hy - alt + Math.sin(t * 1.7 + ph) * 5;
  g.strokeStyle = 'rgba(70,40,110,.55)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(hx, hy);
  g.quadraticCurveTo((hx + kx) / 2 + 10, (hy + ky) / 2 + 14, kx, ky + 14);
  g.stroke();
  g.save();
  g.translate(kx, ky);
  g.rotate(sw * 0.25);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, -16);
  g.lineTo(11, 0);
  g.lineTo(0, 14);
  g.lineTo(-11, 0);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.4)';
  g.beginPath();
  g.moveTo(0, -16);
  g.lineTo(11, 0);
  g.lineTo(0, 0);
  g.closePath();
  g.fill();
  g.strokeStyle = col;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(0, 14);
  for (let i = 1; i <= 4; i++) g.lineTo(Math.sin(t * 7 + ph + i * 1.3) * 4, 14 + i * 7);
  g.stroke();
  g.restore();
}

/** Weather station: hut, mast, a turning weather vane on top and a spinning anemometer above it. */
function weatherStation(g: G, x: number, y: number, t: number, wind: number): void {
  shadow(g, x, y, 16, 0.2);
  g.fillStyle = '#e8dcff';
  g.fillRect(x - 10, y - 18, 20, 18);
  g.fillStyle = '#6b4ad0';
  g.beginPath();
  g.moveTo(x - 13, y - 18);
  g.lineTo(x, y - 30);
  g.lineTo(x + 13, y - 18);
  g.fill();
  g.fillStyle = '#3d3360';
  g.fillRect(x - 1, y - 96, 2, 80);
  // weather vane, swinging to the wind
  g.save();
  g.translate(x, y - 96);
  g.rotate(Math.sin(t * 0.45) * 1.1 + wind * 0.3);
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.moveTo(-18, 0);
  g.lineTo(12, -3);
  g.lineTo(20, 0);
  g.lineTo(12, 3);
  g.closePath();
  g.fill();
  g.restore();
  // anemometer: three cups on a spinning cross, faster in stronger wind
  g.save();
  g.translate(x, y - 108);
  g.rotate(t * (5 + 3 * Math.abs(wind)));
  g.strokeStyle = '#3d3360';
  g.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    g.rotate(TAU / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -10);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(0, -11, 3, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Snowball tumbleweed rolling along the plain; its ridges turn with the distance it has travelled. */
function snowball(g: G, x: number, y: number, r: number, ang: number): void {
  shadow(g, x, y, r, 0.16);
  g.save();
  g.translate(x, y - r);
  g.rotate(ang);
  g.fillStyle = '#f3f0ff';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#a894d8';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(0, 0, r * 0.62, i * (Math.PI / 2), i * (Math.PI / 2) + 1.1);
    g.stroke();
  }
  g.restore();
}

/** A walker on the road; the umbrella flips inside out and back as the gusts hit. */
function walker(g: G, x: number, y: number, t: number, ph: number, coat: [string, string], canopy: string): void {
  person(g, x, y, t, coat, Math.sin(t * 2 + ph) * 0.06);
  const flip = Math.cos(t * 1.3 + ph);
  const sy = Math.abs(flip) < 0.08 ? (flip < 0 ? -0.08 : 0.08) : flip;
  g.save();
  g.translate(x + 4, y - 34);
  g.rotate(Math.sin(t * 3 + ph) * 0.18);
  g.strokeStyle = '#4a3a6a';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 12);
  g.stroke();
  g.save();
  g.scale(1, sy);
  g.fillStyle = canopy;
  g.beginPath();
  g.ellipse(0, 0, 13, 9, 0, Math.PI, 0);
  g.fill();
  g.restore();
  g.restore();
}

/** Reindeer trotting: diagonal legs swing, the body bobs and the antlers sway. */
function reindeer(g: G, x: number, y: number, t: number, ph: number, dir: 1 | -1): void {
  const bob = Math.abs(Math.sin(t * 9 + ph)) * 2;
  g.save();
  g.translate(x, y - bob);
  g.scale(dir, 1);
  shadow(g, 0, bob, 18, 0.2);
  g.strokeStyle = '#5a3a2a';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  const legX = [-10, -5, 5, 10];
  for (let k = 0; k < 4; k++) {
    const sw = Math.sin(t * 9 + ph + (k === 0 || k === 3 ? 0 : Math.PI)) * 6;
    const lx = legX[k]!;
    g.beginPath();
    g.moveTo(lx, -8);
    g.lineTo(lx + sw, 2);
    g.stroke();
  }
  g.fillStyle = '#a0704a';
  g.beginPath();
  g.ellipse(0, -14, 16, 8, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(10, -18);
  g.lineTo(17, -31);
  g.lineTo(22, -28);
  g.lineTo(15, -14);
  g.closePath();
  g.fill();
  g.beginPath();
  g.ellipse(21, -30, 6, 4, -0.3, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(-16, -16, 2.5, 2, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#2b2b33';
  g.beginPath();
  g.arc(25, -31, 1.4, 0, TAU);
  g.fill();
  const an = Math.sin(t * 9 + ph) * 1.5;
  g.strokeStyle = '#e0cba8';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(19, -34);
  g.lineTo(16 + an, -43);
  g.moveTo(16 + an, -40);
  g.lineTo(12 + an, -42);
  g.moveTo(18, -37);
  g.lineTo(22 + an, -45);
  g.stroke();
  g.restore();
}

/** Grass tuft whose blades lean and flutter with the wind. */
function tuft(g: G, x: number, y: number, s: number, sway: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 0, 0, 8, 0.12);
  g.strokeStyle = '#8f6fc0';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  const blades: [number, number][] = [
    [-6, 14],
    [-2, 18],
    [2, 16],
    [6, 11],
  ];
  for (const [bx, h] of blades) {
    g.beginPath();
    g.moveTo(bx, 0);
    g.quadraticCurveTo(bx + sway * 8, -h * 0.6, bx + sway * 20 + bx * 0.1, -h + Math.abs(sway) * 3);
    g.stroke();
  }
  g.restore();
}

/** Propeller airship: striped envelope, fins, a gondola and a spinning propeller at the nose. */
function airship(g: G, x: number, y: number, t: number): void {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#f3e8ff';
  g.beginPath();
  g.ellipse(0, 0, 50, 17, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#c79bf0';
  g.beginPath();
  g.ellipse(0, 6, 50, 9, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = '#ffb38a';
  for (const sx of [-30, -6, 18]) g.fillRect(sx, -12, 5, 24);
  g.fillStyle = '#8a72c8';
  g.beginPath();
  g.moveTo(-44, 0);
  g.lineTo(-58, -14);
  g.lineTo(-54, 0);
  g.lineTo(-58, 12);
  g.closePath();
  g.fill();
  g.fillStyle = '#4a3a6a';
  g.beginPath();
  g.roundRect(-16, 14, 30, 7, 3);
  g.fill();
  g.translate(52, 0);
  g.fillStyle = '#3d3360';
  g.fillRect(-2, -2, 4, 4);
  g.rotate(t * 22);
  for (let i = 0; i < 2; i++) {
    g.rotate(Math.PI);
    g.fillRect(-1.5, -15, 3, 15);
  }
  g.restore();
}

/** One sail blade pointing up from the hub: a tapered vane with a lattice across it. */
function sail(g: G, len: number): void {
  g.fillStyle = '#fbf6ff';
  g.beginPath();
  g.moveTo(-5, 0);
  g.lineTo(-14, -len * 0.5);
  g.lineTo(-6, -len);
  g.lineTo(8, -len);
  g.lineTo(11, -len * 0.45);
  g.lineTo(5, 0);
  g.closePath();
  g.fill();
  g.strokeStyle = '#8a72c8';
  g.lineWidth = 1.2;
  g.beginPath();
  for (let k = 1; k <= 4; k++) {
    const yy = -(len * k) / 5;
    g.moveTo(-12, yy);
    g.lineTo(10, yy);
  }
  g.stroke();
}

/** Giant wind palace: a lit tower whose hub carries three huge turning sails. base = ground contact. */
function palace(g: G, x: number, base: number, t: number): void {
  shadow(g, x, base, 110, 0.22);
  // two-storey hall with a hipped roof
  g.fillStyle = '#eee3ff';
  g.fillRect(x - 74, base - 46, 148, 46);
  g.fillStyle = 'rgba(60,30,110,.14)';
  g.fillRect(x + 12, base - 46, 62, 46);
  g.fillStyle = '#6b4ad0';
  g.beginPath();
  g.moveTo(x - 88, base - 44);
  g.lineTo(x, base - 70);
  g.lineTo(x + 88, base - 44);
  g.closePath();
  g.fill();
  // tapered tower
  g.fillStyle = '#f7f0ff';
  g.beginPath();
  g.moveTo(x - 30, base - 46);
  g.lineTo(x - 17, base - 196);
  g.lineTo(x + 17, base - 196);
  g.lineTo(x + 30, base - 46);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(60,30,110,.16)';
  g.beginPath();
  g.moveTo(x + 4, base - 46);
  g.lineTo(x + 17, base - 196);
  g.lineTo(x + 30, base - 46);
  g.closePath();
  g.fill();
  // lit windows: hall row and tower column, each flickering on its own phase
  for (const wx of [-56, -34, 34, 56]) {
    g.fillStyle = `rgba(255,214,120,${(0.75 + Math.sin(t * 2 + wx) * 0.22).toFixed(2)})`;
    g.beginPath();
    g.roundRect(x + wx - 6, base - 34, 12, 16, 6);
    g.fill();
  }
  for (let i = 0; i < 4; i++) {
    const wy = base - 66 - i * 30;
    g.fillStyle = `rgba(255,214,120,${(0.7 + Math.sin(t * 2.4 + i * 1.7) * 0.25).toFixed(2)})`;
    g.beginPath();
    g.roundRect(x - 4, wy - 7, 8, 13, 4);
    g.fill();
  }
  // hub housing and flags
  g.fillStyle = '#c79bf0';
  g.beginPath();
  g.roundRect(x - 22, base - 226, 44, 30, 10);
  g.fill();
  banner(g, x - 84, base - 44, t, '#ffb38a', 44, 0);
  banner(g, x + 84, base - 44, t, '#b48cff', 44, 1.3);
  banner(g, x + 24, base - 226, t, '#ff7a9c', 40, 2.1);
  // three huge sails turning slowly around the hub
  const hx = x;
  const hy = base - 212;
  for (let i = 0; i < 3; i++) {
    g.save();
    g.translate(hx, hy);
    g.rotate(t * 0.55 + (i * TAU) / 3);
    sail(g, 104);
    g.restore();
  }
  g.fillStyle = `rgba(255,236,170,${(0.6 + Math.sin(t * 4) * 0.3).toFixed(2)})`;
  g.beginPath();
  g.arc(hx, hy, 8, 0, TAU);
  g.fill();
  g.fillStyle = '#fff7d6';
  g.beginPath();
  g.arc(hx, hy, 4, 0, TAU);
  g.fill();
}

const scene: TownScene = {
  sky: ['#6f5bd6', '#c79bf0', '#ffd6c2'],
  mountains: { far: ['#8a72c8', '#6a55a8'], mid: ['#a58ad8', '#7e66b8'], cap: '#f3e8ff' },
  ground: ['#ece4fb', '#c4b6e6'],
  road: { edge: '#9d88c8', fill: '#cbbde9', dash: '#f4eeff' },
  celestial: 'sun',
  snow: 0.8,

  init(api: TownApi) {
    const r = api.rnd;
    // big features first, so the scatter of small props avoids them
    // the palace stands with its base about r*0.6 below the returned point
    const lp = api.place(130, 1300, 1720, HORIZON + 90, WH - 100);
    landmark = { x: lp.x, y: lp.y + 78 };
    lake = { ...api.place(110, 560, 1000, HORIZON + 80, WH - 60), rx: 120, ry: 34 };
    const cp = api.place(80, 240, 600, HORIZON + 70, WH - 40);
    station = api.place(40, 100, 1200, HORIZON + 60, WH - 60);
    mills = [
      { ...api.place(50, 80, 900, HORIZON + 40, HORIZON + 130), speed: 0.55 },
      { ...api.place(50, 900, 1200, HORIZON + 40, HORIZON + 130), speed: 1.9 },
    ];

    // yurt camp around the campsite point
    const yurtOffs: [number, number, number][] = [
      [-64, -8, 0.9],
      [-20, 14, 1],
      [30, -4, 0.85],
      [70, 16, 0.95],
    ];
    yurts = yurtOffs.map(([dx, dy, s], i) => {
      const p = { x: cp.x + dx, y: cp.y + dy };
      api.reserve(p.x, p.y, 30);
      return { ...p, s, col: YURT_COLS[i % YURT_COLS.length]!, timer: { next: r.next() } };
    });

    // back row of turbines along the horizon, reserved so nothing is scattered onto them
    const backRow: (Pt & { s: number; speed: number; ph: number })[] = [];
    for (let i = 0; i < 7; i++) {
      const x = 90 + i * 255 + r.next() * 40;
      const y = HORIZON + 34 + r.next() * 10;
      api.reserve(x, y, 12);
      backRow.push({ x, y, s: 0.7, speed: 1.4 + r.next() * 1.2, ph: r.next() * TAU });
    }
    // front row of taller turbines
    const frontRow = api.scatter(5, 150, HORIZON + 110, HORIZON + 170).map((p) => ({
      ...p,
      s: 0.95 + r.next() * 0.15,
      speed: 1.4 + r.next() * 1.2,
      ph: r.next() * TAU,
    }));
    turbines = [...backRow, ...frontRow];

    kites = api.scatter(4, 130, HORIZON + 150, WH - 50).map((p, i) => ({
      ...p,
      col: KITE_COLS[i % KITE_COLS.length]!,
      ph: r.next() * TAU,
      alt: 96 + r.next() * 40,
    }));
    banners = api.scatter(6, 80, HORIZON + 30, WH - 20).map((p, i) => ({
      ...p,
      col: BANNER_COLS[i % BANNER_COLS.length]!,
      h: 34 + r.next() * 16,
      ph: r.next() * TAU,
    }));
    pines = api.scatter(22, 60, HORIZON + 20, WH - 30).map((p) => ({ ...p, s: 0.8 + r.next() * 0.5, ph: r.next() * TAU }));
    tufts = api.scatter(90, 20, HORIZON + 14, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));

    drifts = Array.from({ length: 14 }, () => ({ x: r.next() * TW, y: HORIZON + 30 + r.next() * (WH - HORIZON - 40), rx: 60 + r.next() * 90 }));
    swirls = Array.from({ length: 6 }, () => ({ x: r.next() * TW, y: HORIZON + 60 + r.next() * (WH - HORIZON - 90) }));
    sparkles = Array.from({ length: 30 }, () => ({ x: r.next() * TW, y: HORIZON + 20 + r.next() * (WH - HORIZON - 30) }));
  },

  update(_t, dt, api) {
    for (const y of yurts) if (every(y.timer, dt, 0.4)) emitSmoke(api, y.x + 4 * y.s, y.y - 46 * y.s);
    // wind-driven snow eddies racing across the plain; faster in stronger wind
    if (every(flakeTimer, dt, 0.045)) {
      const dir = api.wind < 0 ? -1 : 1;
      api.emit({
        x: Math.random() * TW,
        y: HORIZON + 20 + Math.random() * (WH - HORIZON - 30),
        vx: (180 * Math.abs(api.wind) + 60) * dir,
        vy: -8 - Math.random() * 10,
        max: 1.8,
        r: 1.5,
        grow: 0,
        color: '255,255,255',
        g: 0,
        kind: 'flake',
      });
    }
    // warm sparks rising from the palace hub
    if (every(hubTimer, dt, 0.25)) {
      api.emit({
        x: landmark.x,
        y: landmark.y - 212,
        vx: (Math.random() - 0.5) * 40 + api.wind * 20,
        vy: -20 - Math.random() * 20,
        max: 1.1,
        r: 1.3,
        grow: -0.8,
        color: '255,226,140',
        g: -4,
        kind: 'glow',
      });
    }
  },

  drawSky(g, t, api) {
    // wind streaks racing across the sky; their speed and length follow api.wind
    const w = Math.abs(api.wind);
    const dir = api.wind < 0 ? -1 : 1;
    const speed = 260 + 260 * w;
    const len = 40 + 110 * w;
    g.lineCap = 'round';
    g.lineWidth = 1.6;
    for (let i = 0; i < 16; i++) {
      const x = wrap(i * 197 + t * speed * dir, TW + 500) - 250;
      const y = -90 + ((i * 83) % 300);
      g.strokeStyle = `rgba(255,240,255,${(0.18 + w * 0.2 + (i % 3) * 0.05).toFixed(2)})`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - dir * len, y + 3);
      g.stroke();
    }
    // clouds racing fast
    for (let i = 0; i < 6; i++) {
      const x = wrap(i * 420 + t * (70 + i * 14), TW + 600) - 300;
      cloud(g, x, 30 + i * 26, 0.6 + (i % 3) * 0.22, 'rgba(255,236,250,.7)');
    }
    // propeller airship drifting across the high sky
    airship(g, wrap(t * 9 + 400, TW + 700) - 350, 84 + Math.sin(t * 0.4) * 6, t);
    // two bird flocks crossing in opposite directions
    flock(g, wrap(t * 45, TW + 800) - 400, 118, t, 5, '#3a2d5a');
    flock(g, TW + 400 - wrap(t * 35 + 600, TW + 800), 170, t + 2, 3, '#4a3a6a', -1);
  },

  drawGround(g, t) {
    // snow drifts
    g.fillStyle = 'rgba(255,255,255,.4)';
    for (const d of drifts) {
      g.beginPath();
      g.ellipse(d.x, d.y, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    // fast cloud shadows sliding over the plain
    g.fillStyle = 'rgba(60,40,120,.09)';
    for (let i = 0; i < 3; i++) {
      const x = wrap(i * 700 + t * 30, TW + 600) - 300;
      g.beginPath();
      g.ellipse(x, HORIZON + 130 + i * 120, 200, 30, 0, 0, TAU);
      g.fill();
    }
    // frozen lake with a moving glint
    pond(g, lake.x, lake.y, lake.rx, lake.ry, t, ['#ece4ff', '#b8a4ea']);
    // snow eddies: spiral arcs turning on the ground, alternating direction
    g.lineCap = 'round';
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(255,255,255,.4)';
    for (let i = 0; i < swirls.length; i++) {
      const s = swirls[i]!;
      const a0 = t * (1.4 + i * 0.2) * (i % 2 ? 1 : -1);
      for (let j = 0; j < 3; j++) {
        const rr = 8 + j * 6;
        g.beginPath();
        g.arc(s.x, s.y, rr, a0 + j * 2.1, a0 + j * 2.1 + 1.6);
        g.stroke();
      }
    }
    // twinkles on the snow
    for (let i = 0; i < sparkles.length; i++) {
      const p = sparkles[i]!;
      sparkle(g, p.x, p.y, 2.4, Math.max(0, Math.sin(t * 1.7 + i * 2.3)) * 0.9, '230,220,255');
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const wind = api.wind;
    // windswept pines and grass tufts bending with the wind
    for (const p of pines) {
      const sway = wind * 0.12 + Math.sin(t * 1.5 + p.ph) * 0.03;
      out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway, ['#6d62c4', '#4d4294', '#f3e8ff']) });
    }
    for (const p of tufts) {
      const sway = wind * 0.6 + Math.sin(t * 2.2 + p.ph) * 0.12;
      out.push({ y: p.y, draw: (g) => tuft(g, p.x, p.y, p.s, sway) });
    }
    // yurts, banners and the weather station
    for (const yu of yurts) out.push({ y: yu.y, draw: (g) => yurt(g, yu.x, yu.y, yu.s, yu.col, t) });
    for (const b of banners) out.push({ y: b.y, draw: (g) => banner(g, b.x, b.y, t, b.col, b.h, b.ph) });
    out.push({ y: station.y, draw: (g) => weatherStation(g, station.x, station.y, t, wind) });
    // old windmills: the lib windmill turns at t * 1.4, so a scaled clock sets each mill's own speed
    for (const m of mills) out.push({ y: m.y, draw: (g) => windmill(g, m.x, m.y, t * m.speed, '#c79bf0', 0.9) });
    // turbines in two rows
    for (const tb of turbines) out.push({ y: tb.y, draw: (g) => turbine(g, tb.x, tb.y, tb.s, t, tb.speed, tb.ph) });
    // the finale landmark
    out.push({ y: landmark.y, draw: (g) => palace(g, landmark.x, landmark.y, t) });
    // kite flyers with their kites
    for (let k = 0; k < kites.length; k++) {
      const kt = kites[k]!;
      const coat = COATS[k % COATS.length]!;
      out.push({
        y: kt.y,
        draw: (g) => {
          kite(g, kt.x - 11, kt.y - 12, t, kt.col, kt.ph, kt.alt);
          person(g, kt.x, kt.y, t, coat, Math.sin(t * 1.6 + kt.ph) * 0.06);
        },
      });
    }
    // snowball tumbleweeds rolling along lanes; the bounce and the spin are pure functions of distance
    const lanes = [300, 395, 480, 575];
    for (let k = 0; k < 4; k++) {
      const speed = 46 + k * 12;
      const r = 8 + k * 1.5;
      const x = wrap(t * speed + k * 470, TW + 260) - 130;
      const y = lanes[k]! - Math.abs(Math.sin(x * 0.05)) * 4;
      out.push({ y, draw: (g) => snowball(g, x, y, r, x / r) });
    }
    // two walkers on the road, umbrellas flipping
    for (let k = 0; k < 2; k++) {
      const d = wrap(t * (20 + k * 6) + k * 700, api.roadLength);
      const p = api.roadAt(d);
      const x = p.x - Math.sin(p.a) * 22;
      const y = p.y + Math.cos(p.a) * 22;
      out.push({ y, draw: (g) => walker(g, x, y, t, k * 2.1, COATS[k]!, k ? '#ffd23f' : '#ff6fd0') });
    }
    // reindeer herd trotting across the plain
    for (let k = 0; k < 5; k++) {
      const x = wrap(t * 30 + k * 64, TW + 260) - 130;
      const y = 430 + k * 38;
      out.push({ y, draw: (g) => reindeer(g, x, y, t, k * 1.3, 1) });
    }
    return out;
  },
};

export default scene;
