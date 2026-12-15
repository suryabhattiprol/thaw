/**
 * Town 5 · Glacier Point: giant glaciers and ice cliffs under a bright sun.
 * Cast: faceted ice slabs and seracs with glints sliding over them, a gondola swinging between two pylons,
 * climbers inching up an ice wall, goats hopping on wall ledges, a glowing ice cave, a meltwater stream that drips,
 * ice sculptures that sparkle, avalanche puffs, a crevasse with a rope bridge and a hiker, skiers zig-zagging
 * with snow spray, a base camp with flags and tents, a glacier cathedral landmark with dripping icicles,
 * clouds and a helicopter circling overhead.
 */
import type { Drawable, G, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import { TAU, cloud, every, flag, person, pine, rock, shadow, sparkle, tent } from '../lib';

type P2 = [number, number];
type Icicle = { x: number; len: number; timer: { next: number } };

const ICE_PINE: [string, string, string] = ['#5fc2d6', '#2f86a8', '#f6feff'];
const PY_A: Pt = { x: 110, y: 330 };
const PY_B: Pt = { x: 470, y: 305 };
const TOWER_H = 92;
const CABLE_SAG = 28;
const WALL_H = 150;
const CORNICE_Y = -91;

// ---------------------------------------------------------------- state filled in init()
let cathedral: Pt = { x: 0, y: 0 };
let wall: Pt = { x: 0, y: 0 };
let cave: Pt = { x: 0, y: 0 };
let crev: Pt = { x: 0, y: 0 };
let slopeTop: Pt = { x: 0, y: 0 };
let slopeBot: Pt = { x: 0, y: 0 };
let camp: Pt = { x: 0, y: 0 };
let seracs: (Pt & { s: number; ph: number })[] = [];
let slabs: (Pt & { w: number; ph: number })[] = [];
let sculptures: (Pt & { kind: number; ph: number })[] = [];
let pines: (Pt & { s: number; ph: number })[] = [];
let rocks: (Pt & { s: number })[] = [];
let icicles: Icicle[] = [];
const caveTimer = { next: 0 };
const streamTimer = { next: 0 };
const avyTimer = { next: 0 };
const avyWallTimer = { next: 0 };
const sprayTimers = [{ next: 0 }, { next: 0 }, { next: 0 }];

/** Adds a closed polygon to the current path (the caller starts the path). */
function addPoly(g: G, pts: P2[]): void {
  const first = pts[0]!;
  g.moveTo(first[0], first[1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!;
    g.lineTo(p[0], p[1]);
  }
  g.closePath();
}

/** Height of the gondola cable at u (0 at pylon A, 1 at pylon B): a quadratic sag. */
function cableY(u: number): number {
  const ay = PY_A.y - TOWER_H;
  const by = PY_B.y - TOWER_H;
  const cy = (ay + by) / 2 + CABLE_SAG;
  return (1 - u) * (1 - u) * ay + 2 * u * (1 - u) * cy + u * u * by;
}

/** Gondola position and swing; it rides back and forth along the cable. */
function gondolaAt(t: number): { x: number; y: number; swing: number } {
  const u = (1 - Math.cos(t * 0.09)) / 2;
  return {
    x: PY_A.x + (PY_B.x - PY_A.x) * u,
    y: cableY(u),
    swing: Math.sin(t * 1.7) * 0.12 + Math.sin(t * 0.18) * 0.04,
  };
}

function drawGondola(g: G, t: number): void {
  const p = gondolaAt(t);
  g.strokeStyle = '#2b3d58';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(p.x, p.y);
  g.lineTo(p.x, p.y + 10);
  g.stroke();
  g.save();
  g.translate(p.x, p.y + 10);
  g.rotate(p.swing);
  g.fillStyle = '#ff5e5e';
  g.beginPath();
  g.roundRect(-11, 0, 22, 17, 4);
  g.fill();
  g.fillStyle = '#ffd23f';
  g.fillRect(-11, 0, 22, 4);
  g.fillStyle = '#cfeeff';
  g.fillRect(-8, 6, 6, 6);
  g.fillRect(2, 6, 6, 6);
  g.restore();
}

/** Lattice pylon with a sheave at the top where the cable runs. */
function pylon(g: G, x: number, y: number): void {
  shadow(g, x, y, 14, 0.16);
  const top = y - TOWER_H;
  g.fillStyle = '#9fb4cc';
  g.beginPath();
  g.moveTo(x - 10, y);
  g.lineTo(x - 2.5, top);
  g.lineTo(x + 2.5, top);
  g.lineTo(x + 10, y);
  g.fill();
  g.fillStyle = '#5a6f8c';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + 2.5, top);
  g.lineTo(x + 10, y);
  g.fill();
  g.strokeStyle = '#4a5d78';
  g.lineWidth = 1.2;
  for (const f of [0.25, 0.5, 0.75]) {
    const yy = y - TOWER_H * f;
    const hw = 10 - 7.5 * f;
    g.beginPath();
    g.moveTo(x - hw, yy);
    g.lineTo(x + hw, yy);
    g.stroke();
  }
  g.fillStyle = '#5a6f8c';
  g.fillRect(x - 14, top - 2, 28, 4);
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.arc(x, top - 1, 3, 0, TAU);
  g.fill();
}

/** Faceted ice tower: lit left face, shaded right face, and a glint sliding over it. */
function serac(g: G, x: number, y: number, s: number, t: number, ph: number): void {
  shadow(g, x, y, 16, 0.18);
  const lit: P2[] = [[-13, 0], [-15, -36], [-7, -60], [2, -68], [-2, -34], [-3, 0]];
  const shade: P2[] = [[-3, 0], [-2, -34], [2, -68], [9, -48], [15, -22], [13, 0]];
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.beginPath();
  addPoly(g, lit);
  g.fillStyle = '#c4f1ff';
  g.fill();
  g.beginPath();
  addPoly(g, shade);
  g.fillStyle = '#3d8ed0';
  g.fill();
  g.save();
  g.beginPath();
  addPoly(g, lit);
  addPoly(g, shade);
  g.clip();
  const bx = -24 + ((t * 0.45 + ph) % 1) * 48;
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.beginPath();
  g.moveTo(bx, -80);
  g.lineTo(bx + 6, -80);
  g.lineTo(bx - 8, 10);
  g.lineTo(bx - 14, 10);
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = 0.8;
  g.beginPath();
  addPoly(g, lit);
  g.stroke();
  g.restore();
}

/** Flat ice slab lying on the snow, with a glint sliding across its top face. */
function slab(g: G, x: number, y: number, w: number, t: number, ph: number): void {
  shadow(g, x, y + 2, w * 0.9, 0.14);
  const top: P2[] = [[-w, -4], [-w * 0.5, -11], [w * 0.4, -12], [w, -4], [w * 0.6, 0], [-w * 0.7, 0]];
  const front: P2[] = [[-w, -4], [-w * 0.7, 0], [w * 0.6, 0], [w, -4], [w * 0.85, 5], [-w * 0.85, 5]];
  g.save();
  g.translate(x, y);
  g.beginPath();
  addPoly(g, front);
  g.fillStyle = '#5fb0e4';
  g.fill();
  g.beginPath();
  addPoly(g, top);
  g.fillStyle = '#d9f3ff';
  g.fill();
  g.save();
  g.beginPath();
  addPoly(g, top);
  g.clip();
  g.strokeStyle = '#a9dcf5';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-w * 0.1, -12);
  g.lineTo(-w * 0.25, 0);
  g.stroke();
  const bx = -w + ((t * 0.6 + ph) % 1) * 2 * w;
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.moveTo(bx, -14);
  g.lineTo(bx + 5, -14);
  g.lineTo(bx - 4, 2);
  g.lineTo(bx - 9, 2);
  g.fill();
  g.restore();
  g.restore();
}

/** Ice sculpture (kind 0 bear, kind 1 seal) with sparkles that twinkle in turn. */
function sculpture(g: G, x: number, y: number, t: number, kind: number, ph: number): void {
  shadow(g, x, y, 14, 0.16);
  g.save();
  g.translate(x, y);
  g.fillStyle = '#c4efff';
  g.strokeStyle = '#7cc8ee';
  g.lineWidth = 1;
  let spots: P2[];
  if (kind === 0) {
    g.beginPath();
    g.ellipse(0, -12, 12, 11, 0, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(5, -28, 7, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(1, -34, 2.8, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(10, -34, 2.8, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(-8, -1, 4, 2.5, 0, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(7, -1, 4, 2.5, 0, 0, TAU);
    g.fill();
    g.stroke();
    spots = [[-6, -16], [4, -30], [11, -9]];
  } else {
    g.beginPath();
    g.ellipse(0, -7, 16, 7, 0, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(14, -12, 6, 0, TAU);
    g.fill();
    g.stroke();
    spots = [[-8, -11], [4, -13], [14, -20]];
  }
  for (let i = 0; i < spots.length; i++) {
    const sp = spots[i]!;
    const a = Math.max(0, Math.sin(t * 2.6 + ph + i * 2.1)) ** 6;
    sparkle(g, sp[0], sp[1], 2.6, a * 0.95);
  }
  g.restore();
}

/** Mountain goat hopping on a ledge. dir 1 faces right, -1 faces left. */
function goat(g: G, x: number, y: number, t: number, ph: number, dir: 1 | -1): void {
  const hop = Math.max(0, Math.sin(t * 4.5 + ph)) * 9;
  const legSwing = Math.sin(t * 14 + ph) * 2;
  shadow(g, x, y, 8, 0.15);
  g.save();
  g.translate(x, y - hop);
  g.scale(dir, 1);
  g.strokeStyle = '#5a6b80';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-5, -5);
  g.lineTo(-6 + legSwing, 0);
  g.moveTo(-2, -5);
  g.lineTo(-2 - legSwing, 0);
  g.moveTo(4, -5);
  g.lineTo(4 + legSwing, 0);
  g.moveTo(6, -5);
  g.lineTo(6 - legSwing, 0);
  g.stroke();
  g.fillStyle = '#f5fbff';
  g.beginPath();
  g.ellipse(0, -10, 9, 5.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(8, -17, 4.5, 5, 0.3, 0, TAU);
  g.fill();
  g.strokeStyle = '#5a6b80';
  g.beginPath();
  g.moveTo(7, -21);
  g.lineTo(5, -30);
  g.moveTo(10, -21);
  g.lineTo(12, -29);
  g.stroke();
  g.fillStyle = '#c9d9e8';
  g.beginPath();
  g.moveTo(9, -14);
  g.lineTo(11, -8);
  g.lineTo(7, -11);
  g.fill();
  g.restore();
}

/** Skier position: slides down the slope, zig-zagging, and fades in and out at the ends. */
function skierAt(k: number, t: number): Pt & { dir: number; a: number } {
  const u = (t * 0.1 + k * 0.33) % 1;
  const phase = u * TAU * 3;
  return {
    x: slopeTop.x + (slopeBot.x - slopeTop.x) * u + Math.sin(phase) * 46,
    y: slopeTop.y + (slopeBot.y - slopeTop.y) * u,
    dir: Math.cos(phase) >= 0 ? 1 : -1,
    a: Math.min(1, u * 10, (1 - u) * 10),
  };
}

function skier(g: G, x: number, y: number, t: number, dir: number, c: [string, string], a: number): void {
  g.save();
  g.globalAlpha = a;
  g.strokeStyle = '#2b4f7a';
  g.lineWidth = 1.8;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 9, y + 1);
  g.lineTo(x + 9, y - 1);
  g.moveTo(x - 9, y + 3);
  g.lineTo(x + 9, y + 1);
  g.stroke();
  g.strokeStyle = '#333c4d';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, y - 14);
  g.lineTo(x - dir * 9, y + 2);
  g.stroke();
  person(g, x, y, t, c, dir * 0.2);
  g.restore();
}

/** Small helicopter; dir 1 flies to the right. The rotor blur pulses as it spins. */
function helicopter(g: G, x: number, y: number, t: number, dir: 1 | -1): void {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.rotate(Math.sin(t * 0.8) * 0.05);
  g.fillStyle = '#e8f4ff';
  g.beginPath();
  g.moveTo(-8, -3);
  g.lineTo(-34, -1);
  g.lineTo(-34, 1);
  g.lineTo(-8, 3);
  g.fill();
  g.fillStyle = '#ff5e5e';
  g.beginPath();
  g.moveTo(-34, -1);
  g.lineTo(-38, -9);
  g.lineTo(-31, -1);
  g.fill();
  g.beginPath();
  g.ellipse(0, 0, 13, 8, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#bfe6ff';
  g.beginPath();
  g.ellipse(7, -1, 6, 4.5, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#2b3d58';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-8, 10);
  g.lineTo(9, 10);
  g.moveTo(-5, 5);
  g.lineTo(-6, 10);
  g.moveTo(5, 5);
  g.lineTo(5, 10);
  g.moveTo(0, -8);
  g.lineTo(0, -12);
  g.stroke();
  g.fillStyle = 'rgba(30,50,80,0.35)';
  g.beginPath();
  g.ellipse(0, -12, 30 * (0.9 + 0.1 * Math.cos(t * 40)), 2.5, 0, 0, TAU);
  g.fill();
  g.restore();
}

/** Glacier cathedral landmark: glowing translucent panes, a spire, dripping icicles and a flag. */
function drawCathedral(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 110, 0.2);
  const pulse = 0.6 + Math.sin(t * 1.5) * 0.2;
  g.save();
  g.translate(x, y);
  const halo = g.createRadialGradient(0, -90, 10, 0, -90, 130);
  halo.addColorStop(0, `rgba(170,235,255,${(0.5 * pulse).toFixed(2)})`);
  halo.addColorStop(1, 'rgba(170,235,255,0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(0, -90, 130, 0, TAU);
  g.fill();
  // side towers
  for (const sx of [-92, 92]) {
    g.fillStyle = sx < 0 ? '#c4ecfc' : '#7fc9f0';
    g.fillRect(sx - 14, -150, 28, 150);
    g.beginPath();
    g.moveTo(sx - 17, -150);
    g.lineTo(sx, -190);
    g.lineTo(sx + 17, -150);
    g.fill();
  }
  // main pointed arch
  const arch = (): void => {
    g.beginPath();
    g.moveTo(-82, 0);
    g.lineTo(-82, -92);
    g.quadraticCurveTo(-74, -150, 0, -178);
    g.quadraticCurveTo(74, -150, 82, -92);
    g.lineTo(82, 0);
    g.closePath();
  };
  arch();
  g.fillStyle = 'rgba(150,215,250,0.55)';
  g.fill();
  g.save();
  arch();
  g.clip();
  // panes that shimmer out of step with each other
  for (let i = 0; i < 4; i++) {
    const alpha = 0.2 + 0.15 * Math.sin(t * 1.3 + i * 1.1);
    g.fillStyle = i % 2 ? `rgba(120,215,255,${alpha.toFixed(2)})` : `rgba(40,130,220,${alpha.toFixed(2)})`;
    g.fillRect(-82 + i * 41, -180, 41, 180);
  }
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 2;
  g.beginPath();
  for (const mx of [-41, 0, 41]) {
    g.moveTo(mx, 0);
    g.lineTo(mx, -180);
  }
  g.moveTo(-82, -60);
  g.lineTo(82, -60);
  g.moveTo(-82, -120);
  g.lineTo(82, -120);
  g.stroke();
  // light glint sliding across the panes
  const bx = -130 + ((t * 45) % 260);
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.beginPath();
  g.moveTo(bx, -180);
  g.lineTo(bx + 24, -180);
  g.lineTo(bx + 8, 0);
  g.lineTo(bx - 16, 0);
  g.fill();
  g.restore();
  // frame
  g.strokeStyle = '#e9faff';
  g.lineWidth = 3;
  arch();
  g.stroke();
  // cornice with icicles hanging from it
  g.fillStyle = '#f2fcff';
  g.fillRect(-84, CORNICE_Y, 168, 5);
  g.fillStyle = '#e8fbff';
  for (const ic of icicles) {
    g.beginPath();
    g.moveTo(ic.x - 3, CORNICE_Y + 5);
    g.lineTo(ic.x + 3, CORNICE_Y + 5);
    g.lineTo(ic.x, CORNICE_Y + ic.len);
    g.fill();
  }
  // central spire, glowing tip and flag
  g.fillStyle = '#d9f3ff';
  g.beginPath();
  g.moveTo(-12, -178);
  g.lineTo(0, -232);
  g.lineTo(12, -178);
  g.fill();
  sparkle(g, 0, -232, 3.2, pulse);
  flag(g, 0, -232, t, '#ff5e7a', 36);
  g.restore();
}

/** Ice wall with two rock ledges for the goats, a snow lip, icicles and a sliding glint. */
function drawIceWall(g: G, t: number): void {
  const wx = wall.x;
  const base = wall.y;
  const top = base - WALL_H;
  const outline: P2[] = [[wx - 64, base], [wx - 46, top + 6], [wx - 4, top], [wx + 20, top + 14], [wx + 66, base]];
  g.beginPath();
  addPoly(g, outline);
  g.fillStyle = '#c3ecff';
  g.fill();
  g.beginPath();
  addPoly(g, [[wx - 4, top], [wx + 20, top + 14], [wx + 66, base], [wx + 8, base], [wx + 2, top + 60]]);
  g.fillStyle = '#4fa6e0';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 1;
  for (const fx of [wx - 30, wx - 12]) {
    g.beginPath();
    g.moveTo(fx, top + 16);
    g.lineTo(fx + 6, base);
    g.stroke();
  }
  // rock ledges at 42 and 98 above the base, each with a snow top
  for (const h of [42, 98]) {
    g.fillStyle = '#6b7d95';
    g.fillRect(wx - 50, base - h, 74, 6);
    g.fillStyle = '#ffffff';
    g.fillRect(wx - 50, base - h - 2, 74, 3);
  }
  // glint sliding down the face
  g.save();
  g.beginPath();
  addPoly(g, outline);
  g.clip();
  const gx = wx - 70 + ((t * 0.2) % 1) * 140;
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.beginPath();
  g.moveTo(gx, top);
  g.lineTo(gx + 14, top);
  g.lineTo(gx + 2, base);
  g.lineTo(gx - 12, base);
  g.fill();
  g.restore();
  // snow lip and icicles on the top edge
  g.fillStyle = '#ffffff';
  g.beginPath();
  addPoly(g, [[wx - 48, top + 8], [wx - 4, top], [wx + 22, top + 14], [wx - 20, top + 16]]);
  g.fill();
  g.fillStyle = '#e4f8ff';
  for (let i = 0; i < 5; i++) {
    const ix = wx - 38 + i * 16;
    const len = 8 + (i % 3) * 5;
    g.beginPath();
    g.moveTo(ix - 3, top + 12);
    g.lineTo(ix + 3, top + 12);
    g.lineTo(ix, top + 12 + len);
    g.fill();
  }
}

/** Ice cave mouth with a pulsing glow and a sparkle inside. */
function drawCave(g: G, x: number, y: number, t: number): void {
  const pulse = 0.7 + Math.sin(t * 2.2) * 0.25;
  const halo = g.createRadialGradient(x, y - 18, 6, x, y - 18, 70);
  halo.addColorStop(0, `rgba(150,235,255,${(0.35 * pulse).toFixed(2)})`);
  halo.addColorStop(1, 'rgba(150,235,255,0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(x, y - 18, 70, 0, TAU);
  g.fill();
  // ice mound, lit left and shaded right
  g.fillStyle = '#e4f6ff';
  g.beginPath();
  g.moveTo(x - 62, y);
  g.quadraticCurveTo(x - 50, y - 72, x, y - 78);
  g.quadraticCurveTo(x + 52, y - 70, x + 62, y);
  g.closePath();
  g.fill();
  g.fillStyle = '#a7d9f3';
  g.beginPath();
  g.moveTo(x, y - 78);
  g.quadraticCurveTo(x + 52, y - 70, x + 62, y);
  g.lineTo(x + 8, y);
  g.quadraticCurveTo(x + 12, y - 40, x, y - 78);
  g.closePath();
  g.fill();
  // glowing mouth
  const rg = g.createRadialGradient(x, y - 14, 3, x, y - 14, 32);
  rg.addColorStop(0, `rgba(235,252,255,${pulse.toFixed(2)})`);
  rg.addColorStop(0.5, `rgba(100,205,250,${(pulse * 0.85).toFixed(2)})`);
  rg.addColorStop(1, 'rgba(30,110,190,0.95)');
  g.fillStyle = rg;
  g.beginPath();
  g.ellipse(x, y, 22, 30, 0, Math.PI, TAU);
  g.fill();
  g.strokeStyle = '#f2fcff';
  g.lineWidth = 2.5;
  g.beginPath();
  g.ellipse(x, y, 22, 30, 0, Math.PI, TAU);
  g.stroke();
  sparkle(g, x + Math.sin(t * 1.9) * 8, y - 18, 2.2, pulse * 0.9);
}

const scene: TownScene = {
  sky: ['#4fb3ff', '#a9dcff', '#f0fbff'],
  mountains: { far: ['#4c8fd6', '#326fb3'], mid: ['#6aa6e0', '#4a85c4'], cap: '#ffffff' },
  ground: ['#eaf6ff', '#cfe9fb'],
  road: { edge: '#9fc4dd', fill: '#dcedf9', dash: '#ffffff' },
  celestial: 'sun',
  snow: 0.5,

  init(api: TownApi) {
    const r = api.rnd;
    // the cable car pylons are fixed, so reserve them before anything is placed
    api.reserve(PY_A.x, PY_A.y, 40);
    api.reserve(PY_B.x, PY_B.y, 40);
    // big features first, so the scatter of small props avoids them
    const lp = api.place(120, 1300, 1720, HORIZON + 110, WH - 130);
    cathedral = { x: lp.x, y: lp.y + 70 };
    const wp = api.place(90, 960, 1240, HORIZON + 80, HORIZON + 130);
    wall = { x: wp.x, y: wp.y + 110 };
    const cv = api.place(60, 740, 950, HORIZON + 110, WH - 90);
    cave = { x: cv.x, y: cv.y + 30 };
    const cr = api.place(50, 540, 740, HORIZON + 130, WH - 90);
    crev = { x: cr.x, y: cr.y };
    const sp = api.place(90, 300, 560, HORIZON + 40, 340);
    slopeTop = { x: sp.x, y: sp.y };
    slopeBot = { x: sp.x + 170, y: sp.y + 250 };
    for (let i = 0; i <= 3; i++) api.reserve(sp.x + i * 57, sp.y + i * 83, 40);
    camp = api.place(70, 100, 420, HORIZON + 170, WH - 40);
    // filler: seracs, slabs, sculptures, swaying pines and rocks
    seracs = api.scatter(26, 46, HORIZON + 40, WH - 20).map((p) => ({ ...p, s: 0.7 + r.next() * 0.7, ph: r.next() * TAU }));
    slabs = api.scatter(14, 60, HORIZON + 60, WH - 14).map((p) => ({ ...p, w: 26 + r.next() * 34, ph: r.next() * TAU }));
    sculptures = api.scatter(6, 90, HORIZON + 60, WH - 40).map((p, i) => ({ ...p, kind: i % 2, ph: r.next() * TAU }));
    pines = api.scatter(26, 34, HORIZON + 20, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    rocks = api.scatter(8, 60).map((p) => ({ ...p, s: 0.6 + r.next() * 0.6 }));
    icicles = Array.from({ length: 6 }, (_, i) => ({ x: -66 + i * 26 + (r.next() - 0.5) * 6, len: 14 + r.next() * 14, timer: { next: r.next() } }));
  },

  update(t, dt, api) {
    // icicles on the cathedral drip
    for (const ic of icicles) {
      if (every(ic.timer, dt, 0.8)) {
        api.emit({ x: cathedral.x + ic.x, y: cathedral.y + CORNICE_Y + ic.len, vx: 0, vy: 14, max: 0.9, r: 1.7, grow: -0.9, color: '175,232,255', g: 260, kind: 'glow' });
      }
    }
    // meltwater drips from the foot of the ice wall
    if (every(streamTimer, dt, 0.3)) {
      api.emit({ x: wall.x - 46 + (Math.random() - 0.5) * 4, y: wall.y + 3, vx: 0, vy: 30, max: 0.7, r: 1.4, grow: -0.6, color: '190,236,255', g: 200, kind: 'glow' });
    }
    // sparks drifting out of the ice cave
    if (every(caveTimer, dt, 0.5)) {
      api.emit({ x: cave.x + (Math.random() - 0.5) * 40, y: cave.y - 10 - Math.random() * 30, vx: 0, vy: -10, max: 1.1, r: 1.5, grow: -0.7, color: '170,245,255', g: -4, kind: 'glow' });
    }
    // snow spray behind each skier
    for (let k = 0; k < 3; k++) {
      const p = skierAt(k, t);
      if (every(sprayTimers[k]!, dt, 0.08) && p.a > 0.2) {
        api.emit({ x: p.x - p.dir * 8, y: p.y - 1, vx: -p.dir * (40 + Math.random() * 30), vy: -22 - Math.random() * 24, max: 0.6, r: 1.8, grow: 0.5, color: '255,255,255', g: 120, kind: 'flake' });
      }
    }
    // avalanche puffs now and then, from the slope and from the top of the ice wall
    if (every(avyTimer, dt, 8)) {
      for (let i = 0; i < 26; i++) {
        api.emit({ x: slopeTop.x - 20 + Math.random() * 130, y: slopeTop.y + Math.random() * 18, vx: 20 + Math.random() * 40, vy: 8 + Math.random() * 20, max: 1.6 + Math.random() * 0.8, r: 2 + Math.random() * 2.5, grow: 2.2, color: '255,255,255', g: 30, kind: 'smoke' });
      }
    }
    if (every(avyWallTimer, dt, 11)) {
      for (let i = 0; i < 18; i++) {
        api.emit({ x: wall.x - 30 + Math.random() * 60, y: wall.y - WALL_H + Math.random() * 10, vx: (Math.random() - 0.3) * 30, vy: 20 + Math.random() * 30, max: 1.4 + Math.random() * 0.8, r: 2 + Math.random() * 2, grow: 2, color: '255,255,255', g: 60, kind: 'smoke' });
      }
    }
  },

  drawSky(g, t) {
    for (let i = 0; i < 5; i++) {
      const x = ((i * 430 + t * (7 + i * 2)) % (TW + 600)) - 300;
      cloud(g, x, 54 + (i % 3) * 30, 0.65 + (i % 3) * 0.25);
    }
    // cable between the two pylon tops
    const ax = PY_A.x;
    const ay = PY_A.y - TOWER_H;
    const bx = PY_B.x;
    const by = PY_B.y - TOWER_H;
    g.strokeStyle = '#2b3d58';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(ax, ay);
    g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + CABLE_SAG, bx, by);
    g.stroke();
    // helicopter circling overhead
    const ha = t * 0.35;
    helicopter(g, 900 + Math.cos(ha) * 340, 118 + Math.sin(ha) * 34, t, -Math.sin(ha) >= 0 ? 1 : -1);
  },

  drawGround(g, t) {
    // skier slope: a broad pale sheet with ski tracks
    g.beginPath();
    addPoly(g, [[slopeTop.x - 80, slopeTop.y - 6], [slopeTop.x + 80, slopeTop.y - 10], [slopeBot.x + 96, slopeBot.y + 8], [slopeBot.x - 96, slopeBot.y + 12]]);
    g.fillStyle = '#f2fbff';
    g.fill();
    g.strokeStyle = 'rgba(120,180,225,0.55)';
    g.lineWidth = 1.2;
    for (let i = -2; i <= 2; i++) {
      const ox = i * 24;
      g.beginPath();
      g.moveTo(slopeTop.x + ox - 6, slopeTop.y);
      g.quadraticCurveTo(slopeTop.x + ox + 40, (slopeTop.y + slopeBot.y) / 2, slopeBot.x + ox - 6, slopeBot.y);
      g.stroke();
    }
    // faceted slabs with sliding glints
    for (const s of slabs) slab(g, s.x, s.y, s.w, t, s.ph);
    // crevasse with a rope bridge
    g.fillStyle = '#1b5585';
    g.beginPath();
    g.ellipse(crev.x, crev.y, 22, 66, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#082742';
    g.beginPath();
    g.ellipse(crev.x, crev.y, 10, 56, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(200,240,255,0.5)';
    g.fillRect(crev.x - 14, crev.y - 58 + ((t * 40) % 116), 4, 10);
    const bl = crev.x - 112;
    const br = crev.x + 112;
    const by = crev.y;
    const sag = Math.sin(t * 2.1) * 1.5;
    g.strokeStyle = '#c9a06a';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(bl, by - 24);
    g.quadraticCurveTo(crev.x, by - 4 + sag, br, by - 24);
    g.stroke();
    g.fillStyle = '#9a6b42';
    for (let i = 0; i < 11; i++) g.fillRect(bl + i * 20.4, by - 1, 17, 3);
    g.fillStyle = '#6b4426';
    g.fillRect(bl - 2, by - 26, 4, 28);
    g.fillRect(br - 2, by - 26, 4, 28);
    // ice wall and cave
    drawIceWall(g, t);
    drawCave(g, cave.x, cave.y, t);
    // meltwater stream running down from the wall, with a moving dash line and a pool
    const sx = wall.x - 46;
    const sy = wall.y + 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(sx, sy);
    g.bezierCurveTo(sx - 30, sy + 80, sx + 22, sy + 170, sx - 40, WH - 16);
    g.strokeStyle = 'rgba(70,150,210,0.5)';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = 'rgba(210,245,255,0.9)';
    g.lineWidth = 2.5;
    g.setLineDash([7, 9]);
    g.lineDashOffset = -t * 26;
    g.stroke();
    g.setLineDash([]);
    g.lineDashOffset = 0;
    const px = sx - 40;
    const py = WH - 16;
    g.fillStyle = 'rgba(120,205,245,0.75)';
    g.beginPath();
    g.ellipse(px, py, 22, 6, 0, 0, TAU);
    g.fill();
    for (let i = 0; i < 2; i++) {
      const ph = (t * 0.6 + i * 0.5) % 1;
      g.strokeStyle = `rgba(255,255,255,${(0.7 - ph * 0.7).toFixed(2)})`;
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(px, py, 6 + ph * 18, 1.5 + ph * 4, 0, 0, TAU);
      g.stroke();
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sway = api.wind * 0.04;
    for (const p of pines) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.3 + p.ph) * 0.03, ICE_PINE) });
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rock(g, p.x, p.y, p.s, '#7f98b4') });
    for (const p of seracs) out.push({ y: p.y, draw: (g) => serac(g, p.x, p.y, p.s, t, p.ph) });
    for (const p of sculptures) out.push({ y: p.y, draw: (g) => sculpture(g, p.x, p.y, t, p.kind, p.ph) });
    // base camp: tents and flags
    out.push({ y: camp.y - 6, draw: (g) => tent(g, camp.x - 52, camp.y - 6, 0.9, '#ff9a5c') });
    out.push({ y: camp.y + 4, draw: (g) => tent(g, camp.x - 14, camp.y + 4, 0.9, '#ffd23f') });
    out.push({ y: camp.y - 2, draw: (g) => tent(g, camp.x + 26, camp.y - 2, 0.8, '#6f9cff') });
    out.push({ y: camp.y, draw: (g) => flag(g, camp.x + 84, camp.y, t, '#ff5e7a', 56) });
    out.push({ y: camp.y + 2, draw: (g) => flag(g, camp.x - 88, camp.y + 2, t + 1, '#5fd19b', 46) });
    // cable car pylons and the gondola in the sky
    out.push({ y: PY_A.y, draw: (g) => pylon(g, PY_A.x, PY_A.y) });
    out.push({ y: PY_B.y, draw: (g) => pylon(g, PY_B.x, PY_B.y) });
    out.push({ y: 240, draw: (g) => drawGondola(g, t) });
    // landmark cathedral
    out.push({ y: cathedral.y, draw: (g) => drawCathedral(g, cathedral.x, cathedral.y, t) });
    // climbers inching up and down the ice wall on ropes
    for (let k = 0; k < 4; k++) {
      const w = (t * 0.04 + k * 0.31) % 2;
      const pos = Math.floor((w < 1 ? w : 2 - w) * 14) / 14;
      const cx = wall.x - 30 + k * 18;
      const cy = wall.y - 12 - pos * (WALL_H - 26);
      const topY = wall.y - WALL_H + 2;
      out.push({
        y: cy,
        draw: (g) => {
          g.strokeStyle = 'rgba(255,214,60,0.85)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(cx, cy - 14);
          g.lineTo(cx + 1, topY);
          g.stroke();
          person(g, cx, cy, t, k % 2 ? ['#ff5e7a', '#ffd23f'] : ['#ffb84d', '#6f9cff'], 0);
        },
      });
    }
    // goats hopping on the two ledges
    for (let k = 0; k < 4; k++) {
      const shelfH = k < 2 ? 42 : 98;
      const gy = wall.y - shelfH;
      const gx = wall.x - 30 + Math.sin(t * 0.6 + k * 2) * 20 + (k % 2 ? 4 : -6);
      const dir: 1 | -1 = Math.cos(t * 0.6 + k * 2) >= 0 ? 1 : -1;
      out.push({ y: gy, draw: (g) => goat(g, gx, gy, t, k * 1.7, dir) });
    }
    // skiers zig-zagging down the slope
    for (let k = 0; k < 3; k++) {
      const p = skierAt(k, t);
      const c: [string, string] = k % 2 ? ['#ffd23f', '#ff5e7a'] : ['#6f9cff', '#ffffff'];
      out.push({ y: p.y, draw: (g) => skier(g, p.x, p.y, t, p.dir, c, p.a) });
    }
    // hiker walking back and forth across the rope bridge
    const hv = (1 - Math.cos(t * 0.12)) / 2;
    const hx = crev.x - 100 + hv * 200;
    const hy = crev.y - 1;
    out.push({ y: hy, draw: (g) => person(g, hx, hy, t, ['#ff7a66', '#5fd19b'], Math.sin(t * 0.12) * 0.05) });
    return out;
  },
};

export default scene;
