/**
 * Town 9 · Permafrost Keep: a stone castle realm at dusk, warm torchlight against cold stone.
 * Cast: a crenellated curtain wall with towers, pennants and torches, guards pacing the walkway,
 * the Keep landmark (gatehouse, two conical-roofed towers, glowing windows, a giant waving banner,
 * and a drawbridge that lowers and raises over a frozen moat), a blacksmith with sparks, a catapult
 * that winds back and flings snowballs, striped market stalls, a well with a bucket, a horse cart and
 * riders on the road, villagers, cottages, swaying pines, an ice dragon looping overhead, ravens and clouds.
 */
import type { Drawable, G, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import {
  TAU,
  burst,
  cloud,
  crystal,
  emitEmber,
  emitSmoke,
  every,
  flag,
  house,
  kickSnow,
  lantern,
  person,
  pine,
  pond,
  rock,
  shadow,
  sparkle,
  tower,
  torch,
} from '../lib';

type Timer = { next: number };

// ---------------------------------------------------------------- palette and layout
const ORANGE = '#ff9a5c';
const WALL_Y = 300; // base line of the curtain wall (towers stand on it)
const WALL_TOP = 242; // walkway height, where the guards' feet stand
const WALL_X0 = 40;
const WALL_X1 = 1260;
const WALL_TOWERS = [60, 380, 700, 1020, 1240];
const TORCH_WALL = [380, 1020];
const GUARD_TABARD = [ORANGE, '#6f9cff', '#b48cff', '#5fd19b'];
const PINE_COLS: [string, string, string] = ['#3d6b6a', '#26484c', '#c9d6e8'];
const ROOFS = ['#4a4f8a', '#5b3d6e', '#3d5a7a', '#6a4a7a'];
const AWNINGS = [ORANGE, '#6f9cff', '#5fd19b'];
// catapult arm: fired (up-right) and wound (up-left), in radians
const ARM_FIRED = -1.1;
const ARM_WOUND = -2.3;

// ---------------------------------------------------------------- state filled in init()
let keep: Pt = { x: 0, y: 0 };
let market: Pt = { x: 0, y: 0 };
let forge: Pt = { x: 0, y: 0 };
let catapult: Pt = { x: 0, y: 0 };
let well: Pt = { x: 0, y: 0 };
let houses: (Pt & { s: number; roof: string; timer: Timer })[] = [];
let pines: (Pt & { s: number; ph: number })[] = [];
let rocks: (Pt & { s: number })[] = [];
let crystals: (Pt & { s: number })[] = [];
let lanterns: Pt[] = [];
let frostSpark: Pt[] = [];
let drifts: (Pt & { rx: number })[] = [];
let torchSites: Pt[] = [];
let torchTimers: Timer[] = [];
let forgeCount = -1;
const forgeSmoke: Timer = { next: 0 };

// ---------------------------------------------------------------- small helpers
function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function smooth(u: number): number {
  return u * u * (3 - 2 * u);
}

/** Back and forth between x0 and x1 over `period` seconds, with the facing direction. */
function patrol(t: number, period: number, ph: number, x0: number, x1: number): { x: number; dir: 1 | -1 } {
  const u = ((t / period + ph) % 1 + 1) % 1;
  const dir: 1 | -1 = u < 0.5 ? 1 : -1;
  const v = u < 0.5 ? u * 2 : (1 - u) * 2;
  return { x: lerp(x0, x1, v), dir };
}

/** Catapult arm angle for the position t % 6 in its throw cycle. */
function catArm(c: number): number {
  if (c < 4) return lerp(ARM_FIRED, ARM_WOUND, smooth(c / 4));
  if (c < 4.3) return ARM_WOUND;
  if (c < 4.6) return lerp(ARM_WOUND, ARM_FIRED, (c - 4.3) / 0.3);
  return ARM_FIRED;
}

/** Lit window: a soft flickering rectangle with a rounded top. */
function lamp(g: G, x: number, y: number, w: number, h: number, t: number, ph: number): void {
  g.fillStyle = `rgba(255,207,106,${(0.7 + Math.sin(t * 3 + ph) * 0.25).toFixed(2)})`;
  g.beginPath();
  g.roundRect(x, y, w, h, [w / 2, w / 2, 1, 1]);
  g.fill();
}

/** Waving banner hung from a pole at (x, y). */
function banner(g: G, x: number, y: number, t: number, color: string, w: number, h: number): void {
  g.fillStyle = '#5a3a22';
  g.fillRect(x - 1.5, y - 14, 3, h + 26);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    g.lineTo(x + u * w, y + Math.sin(t * 4 - u * 5) * 4 * u);
  }
  for (let i = 8; i >= 0; i--) {
    const u = i / 8;
    g.lineTo(x + u * w, y + h + Math.sin(t * 4 - u * 5) * 4 * u);
  }
  g.closePath();
  g.fill();
  // white crystal emblem
  const ex = x + w * 0.5;
  const ey = y + h * 0.5 + Math.sin(t * 4 - 2.5) * 2;
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath();
  g.moveTo(ex, ey - 12);
  g.lineTo(ex + 8, ey);
  g.lineTo(ex, ey + 12);
  g.lineTo(ex - 8, ey);
  g.closePath();
  g.fill();
}

/** Armoured guard with a spear, walking with feet at (x, y). */
function knight(g: G, x: number, y: number, t: number, dir: 1 | -1, ph: number, tabard: string): void {
  const step = Math.sin(t * 8 + ph);
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  shadow(g, 0, 0, 7, 0.18);
  g.lineCap = 'round';
  g.strokeStyle = '#3a3f4e';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-2, -7);
  g.lineTo(-2 + step * 3, 0);
  g.moveTo(2, -7);
  g.lineTo(2 - step * 3, 0);
  g.stroke();
  g.fillStyle = '#9aa3b5';
  g.fillRect(-4, -18, 8, 12);
  g.fillStyle = tabard;
  g.fillRect(-4, -13, 8, 7);
  g.fillStyle = '#c4cad6';
  g.beginPath();
  g.arc(0, -22, 4.2, 0, TAU);
  g.fill();
  g.fillStyle = tabard;
  g.beginPath();
  g.moveTo(-1, -26);
  g.quadraticCurveTo(4 + Math.sin(t * 5 + ph) * 2, -33, 9, -28);
  g.lineTo(0, -23);
  g.fill();
  g.strokeStyle = '#6b4a2e';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(5, -17);
  g.lineTo(9 + step * 0.8, -40);
  g.stroke();
  g.fillStyle = '#e6ecf5';
  g.beginPath();
  g.moveTo(9 + step * 0.8, -44);
  g.lineTo(7, -39);
  g.lineTo(11, -39);
  g.fill();
  g.restore();
}

/** Horse at a gallop cycle, facing dir, feet on the ground at (x, y). */
function horse(g: G, x: number, y: number, t: number, dir: 1 | -1, ph: number, coat: string): void {
  const gal = Math.sin(t * 10 + ph);
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  shadow(g, 0, 0, 20, 0.2);
  g.lineCap = 'round';
  g.strokeStyle = '#2a1e1a';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(-11, -10);
  g.lineTo(-11 + gal * 6, 0);
  g.moveTo(-6, -10);
  g.lineTo(-6 - gal * 6, 0);
  g.moveTo(8, -10);
  g.lineTo(8 - gal * 6, 0);
  g.moveTo(13, -10);
  g.lineTo(13 + gal * 6, 0);
  g.stroke();
  g.fillStyle = coat;
  g.beginPath();
  g.ellipse(0, -14, 16, 7, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(10, -18);
  g.lineTo(19, -31);
  g.lineTo(25, -29);
  g.lineTo(16, -13);
  g.fill();
  g.beginPath();
  g.ellipse(24, -28, 6, 4, -0.4, 0, TAU);
  g.fill();
  g.strokeStyle = '#2a1e1a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-14, -16);
  g.quadraticCurveTo(-24, -14 + gal * 2, -22, -6 + gal * 2);
  g.stroke();
  g.restore();
}

/** Supply cart whose wheels turn with the given spin (radians). */
function cart(g: G, x: number, y: number, dir: 1 | -1, spin: number): void {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  shadow(g, 0, 0, 22, 0.2);
  g.fillStyle = '#6b4426';
  g.fillRect(-18, -18, 30, 9);
  g.fillStyle = '#e8d6a8';
  g.beginPath();
  g.ellipse(-8, -23, 6, 5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(4, -24, 5, 4, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#2e2018';
  g.lineWidth = 2;
  for (const wx of [-12, 8]) {
    g.beginPath();
    g.arc(wx, -4, 6, 0, TAU);
    g.stroke();
    g.beginPath();
    g.moveTo(wx, -4);
    g.lineTo(wx + Math.cos(spin) * 6, -4 + Math.sin(spin) * 6);
    g.stroke();
  }
  g.restore();
}

/** A black raven in side view with a flapping wing. */
function raven(g: G, x: number, y: number, t: number, ph: number, dir: 1 | -1): void {
  const flap = Math.sin(t * 11 + ph);
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.strokeStyle = '#17161f';
  g.fillStyle = '#17161f';
  g.lineCap = 'round';
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(-1, 0);
  g.quadraticCurveTo(-5, -3 - flap * 2, -11, -1 - flap * 7);
  g.stroke();
  g.beginPath();
  g.ellipse(0, 1, 4.5, 2.4, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(4, 0);
  g.lineTo(7.5, 1);
  g.lineTo(4, 2);
  g.fill();
  g.restore();
}

/** Friendly ice dragon: slow wingbeats, swaying tail, frosty breath colours. */
function iceDragon(g: G, x: number, y: number, t: number, dir: 1 | -1): void {
  const flap = Math.sin(t * 2.4);
  const tail = Math.sin(t * 2);
  g.save();
  g.translate(x, y + Math.sin(t * 1.3) * 3);
  g.rotate(Math.sin(t * 0.9) * 0.05);
  g.scale(dir * 1.25, 1.25);
  g.lineCap = 'round';
  // tail
  g.fillStyle = '#9fe6ff';
  g.beginPath();
  g.moveTo(-22, 0);
  g.quadraticCurveTo(-40, -4 + tail * 3, -54, -10 + tail * 6);
  g.quadraticCurveTo(-42, 4, -22, 5);
  g.fill();
  // far wing
  g.fillStyle = 'rgba(190,240,255,.75)';
  g.beginPath();
  g.moveTo(-4, -4);
  g.quadraticCurveTo(2, -30 - flap * 14, 14, -34 - flap * 20);
  g.quadraticCurveTo(8, -18, 10, -4);
  g.fill();
  // body and belly
  g.fillStyle = '#cbeeff';
  g.beginPath();
  g.ellipse(0, 0, 24, 9, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#f4fcff';
  g.beginPath();
  g.ellipse(2, 4, 18, 4, 0, 0, TAU);
  g.fill();
  // near wing
  g.fillStyle = '#e6f9ff';
  g.beginPath();
  g.moveTo(-2, -2);
  g.quadraticCurveTo(4, -26 - flap * 14, 18, -28 - flap * 20);
  g.quadraticCurveTo(8, -12, 12, -2);
  g.fill();
  // neck, head, horn, eye
  g.fillStyle = '#cbeeff';
  g.beginPath();
  g.moveTo(16, -4);
  g.quadraticCurveTo(26, -12, 32, -16);
  g.lineTo(38, -12);
  g.quadraticCurveTo(30, -4, 22, 4);
  g.fill();
  g.beginPath();
  g.ellipse(36, -14, 8, 6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#7cdcff';
  g.beginPath();
  g.moveTo(33, -19);
  g.lineTo(29, -27);
  g.lineTo(38, -20);
  g.fill();
  g.fillStyle = '#1f2a48';
  g.beginPath();
  g.arc(39, -15, 1.5, 0, TAU);
  g.fill();
  g.restore();
}

/** Curtain wall base, merlons along the top and course lines. Guards walk the top at WALL_TOP. */
function drawWall(g: G): void {
  const top = WALL_TOP;
  const len = WALL_X1 - WALL_X0;
  g.fillStyle = '#4a5063';
  g.fillRect(WALL_X0, top, len, WALL_Y - top);
  g.fillStyle = 'rgba(0,0,0,.16)';
  for (let row = top + 14; row < WALL_Y; row += 16) g.fillRect(WALL_X0, row, len, 1.5);
  g.fillStyle = 'rgba(20,20,40,.3)';
  g.fillRect(WALL_X0, WALL_Y, len, 5);
  g.fillStyle = '#5c6275';
  for (let x = WALL_X0; x < WALL_X1; x += 18) g.fillRect(x, top - 9, 10, 10);
  g.fillStyle = 'rgba(255,154,92,.2)';
  for (let x = WALL_X0; x < WALL_X1; x += 18) g.fillRect(x, top - 9, 10, 2);
}

/** Blacksmith hut with a glowing forge, chimney, anvil and a smith whose hammer strikes once per cycle. */
function drawForge(g: G, x: number, y: number, t: number): void {
  shadow(g, x + 6, y, 62, 0.22);
  g.fillStyle = '#5b6070';
  g.fillRect(x - 40, y - 56, 74, 56);
  g.fillStyle = '#434858';
  g.fillRect(x + 20, y - 56, 14, 56);
  g.fillStyle = '#3d3450';
  g.beginPath();
  g.moveTo(x - 46, y - 54);
  g.lineTo(x - 3, y - 84);
  g.lineTo(x + 40, y - 54);
  g.fill();
  g.fillStyle = '#4a4a56';
  g.fillRect(x - 30, y - 92, 9, 30);
  // open forge mouth with a breathing fire
  g.fillStyle = '#2a1a1a';
  g.fillRect(x - 32, y - 36, 26, 36);
  const fire = 0.8 + Math.sin(t * 9) * 0.15 + Math.sin(t * 15) * 0.05;
  g.fillStyle = `rgba(255,140,50,${fire.toFixed(2)})`;
  g.fillRect(x - 30, y - 22, 22, 22);
  g.fillStyle = '#ffd27a';
  g.fillRect(x - 25, y - 14, 12, 12);
  const rg = g.createRadialGradient(x - 19, y - 14, 4, x - 19, y - 14, 46);
  rg.addColorStop(0, 'rgba(255,150,60,.45)');
  rg.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(x - 19, y - 14, 46, 0, TAU);
  g.fill();
  // anvil
  g.fillStyle = '#3a3f4e';
  g.fillRect(x + 8, y - 6, 10, 6);
  g.fillRect(x + 4, y - 18, 26, 12);
  g.fillStyle = '#5a6074';
  g.fillRect(x + 4, y - 18, 26, 3);
  // smith and hammer: raised for 60% of the cycle, then a strike at the anvil
  person(g, x + 52, y, t, ['#8a5a36', '#3a3f4e'], 0.04);
  const f = (t * 1.8) % 1;
  const lift = f < 0.6 ? f / 0.6 : Math.max(0, 1 - (f - 0.6) / 0.12);
  const hx = lerp(x + 22, x + 46, lift);
  const hy = lerp(y - 18, y - 52, lift);
  g.strokeStyle = '#6b4a2e';
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x + 50, y - 26);
  g.lineTo(hx, hy);
  g.stroke();
  g.fillStyle = '#2e3240';
  g.fillRect(hx - 4, hy - 3, 8, 5);
}

/** Wooden catapult. loaded = a snowball sits in the cup. */
function drawCatapult(g: G, x: number, y: number, arm: number, loaded: boolean): void {
  shadow(g, x, y + 2, 34, 0.22);
  g.fillStyle = '#6b4a2e';
  g.fillRect(x - 30, y - 8, 60, 8);
  g.fillRect(x - 12, y - 30, 5, 24);
  g.fillRect(x + 7, y - 30, 5, 24);
  g.strokeStyle = '#3a2a1a';
  g.lineWidth = 3;
  for (const wx of [-22, 22]) {
    g.beginPath();
    g.arc(x + wx, y - 2, 6, 0, TAU);
    g.stroke();
  }
  const px = x;
  const py = y - 24;
  const tx = px + Math.cos(arm) * 44;
  const ty = py + Math.sin(arm) * 44;
  g.strokeStyle = '#8a5a36';
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(px - Math.cos(arm) * 8, py - Math.sin(arm) * 8);
  g.lineTo(tx, ty);
  g.stroke();
  g.fillStyle = '#4a3020';
  g.beginPath();
  g.arc(tx, ty, 5, 0, Math.PI);
  g.fill();
  if (loaded) {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(tx, ty - 4, 4.5, 0, TAU);
    g.fill();
  }
}

/** Stone well with a roof and a bucket that rises and falls on the rope. */
function drawWell(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 20, 0.2);
  g.fillStyle = '#6d7486';
  g.fillRect(x - 15, y - 14, 30, 14);
  g.fillStyle = '#4c5263';
  g.fillRect(x + 4, y - 14, 11, 14);
  g.fillStyle = '#7a8194';
  g.beginPath();
  g.ellipse(x, y - 14, 15, 6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#1b2034';
  g.beginPath();
  g.ellipse(x, y - 14, 11, 4, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#6b4a2e';
  g.fillRect(x - 17, y - 42, 3, 30);
  g.fillRect(x + 14, y - 42, 3, 30);
  g.beginPath();
  g.moveTo(x - 22, y - 42);
  g.lineTo(x, y - 54);
  g.lineTo(x + 22, y - 42);
  g.fill();
  const down = (Math.sin(t * 0.7) + 1) / 2;
  const by = lerp(y - 32, y - 6, down);
  g.strokeStyle = '#b89a6a';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x, y - 42);
  g.lineTo(x, by);
  g.stroke();
  g.fillStyle = '#8a5a36';
  g.beginPath();
  g.moveTo(x - 5, by);
  g.lineTo(x + 5, by);
  g.lineTo(x + 4, by + 7);
  g.lineTo(x - 4, by + 7);
  g.fill();
}

/** Striped market stall with a fluttering awning and goods on the counter. */
function stall(g: G, x: number, y: number, t: number, ph: number, awning: string): void {
  shadow(g, x, y, 28, 0.2);
  g.fillStyle = '#5a3a22';
  g.fillRect(x - 24, y - 40, 3, 40);
  g.fillRect(x + 21, y - 40, 3, 40);
  g.fillStyle = '#7a4e30';
  g.fillRect(x - 26, y - 16, 52, 4);
  g.fillStyle = ORANGE;
  g.beginPath();
  g.arc(x - 14, y - 20, 3, 0, TAU);
  g.fill();
  g.fillStyle = '#9fe6ff';
  g.fillRect(x + 6, y - 26, 4, 10);
  g.fillStyle = '#d4a3ff';
  g.beginPath();
  g.arc(x + 16, y - 20, 3, 0, TAU);
  g.fill();
  const n = 6;
  const w = 56 / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? awning : '#f4f0e8';
    const x0 = x - 28 + i * w;
    const flutter = Math.sin(t * 2.2 + ph + i * 0.6) * 1.4;
    g.beginPath();
    g.moveTo(x0, y - 40);
    g.lineTo(x0 + w, y - 40);
    g.lineTo(x0 + w, y - 30 + flutter);
    g.quadraticCurveTo(x0 + w / 2, y - 24 + flutter, x0, y - 30 + flutter);
    g.closePath();
    g.fill();
  }
}

/** The Keep landmark: main hall, gatehouse, two conical towers, banner, drawbridge. */
function drawKeep(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y + 6, 120, 0.25);
  // main hall with crenellations and lit windows
  g.fillStyle = '#6d7486';
  g.fillRect(x - 92, y - 120, 184, 120);
  g.fillStyle = '#4c5263';
  g.fillRect(x + 24, y - 120, 68, 120);
  g.fillStyle = '#6d7486';
  for (let i = 0; i < 10; i++) g.fillRect(x - 92 + i * 20, y - 131, 11, 11);
  for (const [i, wx] of [-64, -34, 40, 70].entries()) lamp(g, x + wx, y - 92, 12, 20, t, i * 1.3);
  // gatehouse block and its arch
  g.fillStyle = '#7a8194';
  g.fillRect(x - 34, y - 104, 68, 104);
  g.fillStyle = '#4c5263';
  g.fillRect(x + 14, y - 104, 20, 104);
  g.fillStyle = '#7a8194';
  for (let i = 0; i < 5; i++) g.fillRect(x - 34 + i * 15, y - 114, 9, 10);
  g.fillStyle = '#1e1828';
  g.beginPath();
  g.moveTo(x - 13, y);
  g.lineTo(x - 13, y - 30);
  g.quadraticCurveTo(x, y - 46, x + 13, y - 30);
  g.lineTo(x + 13, y);
  g.fill();
  g.strokeStyle = '#3b3340';
  g.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(x + i * 5, y - 40);
    g.lineTo(x + i * 5, y);
    g.stroke();
  }
  // two tall towers with conical roofs, glowing windows and pennants
  for (const side of [-1, 1]) {
    const tx = x + side * 112;
    g.fillStyle = '#6d7486';
    g.fillRect(tx - 20, y - 250, 40, 250);
    g.fillStyle = '#4c5263';
    g.fillRect(tx + 2, y - 250, 18, 250);
    g.fillStyle = '#6d7486';
    for (let i = 0; i < 4; i++) g.fillRect(tx - 20 + i * 11, y - 260, 7, 10);
    g.fillStyle = side < 0 ? '#4a3d7a' : '#3b3670';
    g.beginPath();
    g.moveTo(tx - 26, y - 250);
    g.lineTo(tx, y - 316);
    g.lineTo(tx + 26, y - 250);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(tx - 26, y - 250);
    g.lineTo(tx + 26, y - 250);
    g.lineTo(tx + 20, y - 257);
    g.lineTo(tx - 20, y - 257);
    g.fill();
    for (const [j, wy] of [-222, -184, -146].entries()) lamp(g, tx - 6, y + wy, 12, 16, t, side * 2 + j);
    flag(g, tx, y - 316, t + side, side < 0 ? ORANGE : '#6f9cff', 26);
  }
  // giant waving banner on the gatehouse
  banner(g, x - 2, y - 206, t, ORANGE, 84, 66);
  // drawbridge: slowly lowers over the frozen moat, then raises back against the gate
  const open = (1 - Math.cos(t * 0.35)) / 2;
  const end = y + 4 + open * 30 - (1 - open) * 22;
  g.fillStyle = '#8a5a36';
  g.beginPath();
  g.moveTo(x - 14, y + 4);
  g.lineTo(x + 14, y + 4);
  g.lineTo(x + 14, end);
  g.lineTo(x - 14, end);
  g.closePath();
  g.fill();
  g.strokeStyle = '#5a3a22';
  g.lineWidth = 1.2;
  for (let i = 1; i <= 3; i++) {
    const yy = lerp(y + 4, end, i / 4);
    g.beginPath();
    g.moveTo(x - 14, yy);
    g.lineTo(x + 14, yy);
    g.stroke();
  }
  g.strokeStyle = '#3b3340';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x - 15, y - 44);
  g.lineTo(x - 14, end);
  g.moveTo(x + 15, y - 44);
  g.lineTo(x + 14, end);
  g.stroke();
}

/** Ice dragon, ravens and drifting clouds in the sky. */
function drawSkyLife(g: G, t: number): void {
  for (let i = 0; i < 4; i++) {
    const x = ((i * 480 + t * (5 + i * 2)) % (TW + 600)) - 300;
    cloud(g, x, 70 + i * 36, 0.7 + (i % 2) * 0.3, 'rgba(230,200,235,.32)');
  }
  // ravens circling the keep
  for (let k = 0; k < 5; k++) {
    const a = t * 0.55 + k * 1.26;
    const x = keep.x + Math.cos(a) * 150;
    const y = 110 + Math.sin(a) * 30;
    raven(g, x, y, t, k * 0.9, -Math.sin(a) >= 0 ? 1 : -1);
  }
  // the ice dragon loops slowly over the town
  const da = t * 0.2;
  iceDragon(g, 1000 + Math.cos(da) * 520, 92 + Math.sin(da) * 38, t, -Math.sin(da) >= 0 ? 1 : -1);
}

const scene: TownScene = {
  sky: ['#2b2350', '#7a4a7a', '#ff9a6a'],
  mountains: { far: ['#4a4368', '#3a3354'], mid: ['#5c5478', '#463f62'], cap: '#c4c2dc' },
  ground: ['#b9c2d2', '#8b96aa'],
  road: { edge: '#3e3e48', fill: '#6a6a76', dash: '#9a9aa8' },
  celestial: 'moon',
  snow: 0.6,

  init(api: TownApi) {
    const r = api.rnd;
    // the wall is fixed geometry: reserve it first so place() and scatter() keep clear of it
    for (let x = WALL_X0 + 20; x <= WALL_X1; x += 60) api.reserve(x, WALL_Y - 4, 26);
    // big features first, using place(); tall landmarks stand with their base about r*0.6 below the point
    const kp = api.place(150, 1300, 1720, HORIZON + 90, WH - 120);
    keep = { x: kp.x, y: kp.y + 90 };
    market = api.place(64, 640, 1000, HORIZON + 70, WH - 60);
    forge = api.place(60, 120, 620, HORIZON + 80, WH - 80);
    catapult = api.place(44, 80, 1000, HORIZON + 70, HORIZON + 170);
    well = api.place(26, 500, 1150, HORIZON + 60, WH - 60);
    // small props
    houses = api.scatter(6, 90, HORIZON + 50, WH - 40).map((p, i) => ({ ...p, s: 0.85 + r.next() * 0.3, roof: ROOFS[i % ROOFS.length]!, timer: { next: r.next() } }));
    pines = api.scatter(36, 36, HORIZON + 18, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    rocks = api.scatter(7, 60).map((p) => ({ ...p, s: 0.6 + r.next() * 0.6 }));
    crystals = api.scatter(3, 160, HORIZON + 60, WH - 40).map((p) => ({ ...p, s: 0.8 + r.next() * 0.4 }));
    frostSpark = Array.from({ length: 40 }, () => ({ x: r.next() * TW, y: HORIZON + 20 + r.next() * (WH - HORIZON - 30) }));
    drifts = Array.from({ length: 14 }, () => ({ x: r.next() * TW, y: HORIZON + 30 + r.next() * (WH - HORIZON - 40), rx: 60 + r.next() * 90 }));
    // lanterns beside the road, every sixth node
    lanterns = [];
    for (let k = 2; k < api.nodes.length - 1; k += 6) {
      const a = api.nodes[k]!;
      const b = api.nodes[k + 1]!;
      lanterns.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 });
    }
    // torches: four at the keep (in front of the gate and beside the towers), two on the wall
    torchSites = [
      { x: keep.x - 30, y: keep.y + 40 },
      { x: keep.x + 30, y: keep.y + 40 },
      { x: keep.x - 146, y: keep.y + 40 },
      { x: keep.x + 146, y: keep.y + 40 },
      ...TORCH_WALL.map((tx) => ({ x: tx + 20, y: WALL_Y + 2 })),
    ];
    torchTimers = torchSites.map(() => ({ next: r.next() * 0.3 }));
    forgeCount = -1;
  },

  update(t, dt, api) {
    for (const [i, p] of torchSites.entries()) if (every(torchTimers[i]!, dt, 0.3)) emitEmber(api, p.x, p.y - 34);
    for (const h of houses) if (every(h.timer, dt, 0.4)) emitSmoke(api, h.x + 12 * h.s, h.y - 54 * h.s);
    if (every(forgeSmoke, dt, 0.5)) emitSmoke(api, forge.x - 26, forge.y - 92);
    // one spark burst per hammer strike
    const hit = Math.floor(t * 1.8 - 0.7);
    if (hit !== forgeCount) {
      forgeCount = hit;
      burst(api, forge.x + 22, forge.y - 18, 10, '255,200,90', 80);
    }
    // snow thrown up when the catapult's snowball lands
    const s0 = (((t - dt) % 6) - 4.6 + 12) % 6;
    const s1 = ((t % 6) - 4.6 + 12) % 6;
    if (s0 < 1.6 && s1 >= 1.6) {
      const lx = catapult.x + 19.6 + 170 * 1.6;
      const ly = catapult.y + 17;
      burst(api, lx, ly, 12, '240,248,255', 60);
      for (let i = -1; i <= 1; i++) kickSnow(api, lx + i * 12, ly, 1);
    }
  },

  drawSky(g, t) {
    drawSkyLife(g, t);
  },

  drawGround(g, t) {
    drawWall(g);
    // soft drifts
    g.fillStyle = 'rgba(230,236,250,.45)';
    for (const d of drifts) {
      g.beginPath();
      g.ellipse(d.x, d.y, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    // frozen moat around the keep, with a moving glint
    pond(g, keep.x, keep.y + 14, 150, 22, t, ['#b9d4ea', '#6f8fb8']);
    // ice sheen sliding across the snow
    g.fillStyle = 'rgba(255,255,255,.12)';
    for (let i = 0; i < 3; i++) {
      const x = ((i * 650 + t * 12) % (TW + 400)) - 200;
      g.beginPath();
      g.ellipse(x, HORIZON + 150 + i * 120, 120, 10, 0, 0, TAU);
      g.fill();
    }
    // frost twinkles
    for (let i = 0; i < frostSpark.length; i++) {
      const p = frostSpark[i]!;
      sparkle(g, p.x, p.y, 2.2, Math.max(0, Math.sin(t * 1.5 + i * 2.1)) * 0.9, '220,230,255');
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sway = api.wind * 0.04;

    // filler: pines, cottages, rocks, crystals, lanterns
    for (const p of pines) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.2 + p.ph) * 0.03, PINE_COLS) });
    for (const p of houses) out.push({ y: p.y, draw: (g) => house(g, p.x, p.y, p.s, p.roof, t, '#c3bdd2') });
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rock(g, p.x, p.y, p.s, '#5f6578') });
    for (const p of crystals) out.push({ y: p.y, draw: (g) => crystal(g, p.x, p.y, p.s, t) });
    for (const [i, p] of lanterns.entries()) out.push({ y: p.y, draw: (g) => lantern(g, p.x, p.y, t, i) });

    // curtain wall towers with pennants
    for (const [i, tx] of WALL_TOWERS.entries()) {
      out.push({
        y: WALL_Y,
        draw: (g) => {
          tower(g, tx, WALL_Y, 1.1, t, '#5c6275', '#444a5c');
          flag(g, tx, WALL_Y - 75, t + i, i % 2 ? '#6f9cff' : ORANGE, 26);
        },
      });
    }
    // guards patrolling the wall walkway
    for (let k = 0; k < 4; k++) {
      const pt = patrol(t, 16 + k * 2, k * 0.27, 90, WALL_X1 - 40);
      out.push({ y: WALL_Y, draw: (g) => knight(g, pt.x, WALL_TOP, t, pt.dir, k * 1.7, GUARD_TABARD[k]!) });
    }

    // torches at the keep and on the wall
    for (const [i, p] of torchSites.entries()) out.push({ y: p.y, draw: (g) => torch(g, p.x, p.y, t, i) });

    // the Keep landmark, with two guards pacing its top
    out.push({ y: keep.y + 36, draw: (g) => drawKeep(g, keep.x, keep.y, t) });
    for (let k = 0; k < 2; k++) {
      const pt = patrol(t, 9 + k, k * 0.5, keep.x - 66, keep.x + 66);
      out.push({ y: keep.y + 37, draw: (g) => knight(g, pt.x, keep.y - 130, t, pt.dir, k * 2.1 + 3, k ? '#6f9cff' : ORANGE) });
    }

    // market: striped stalls, vendors and a customer walking between them
    const stallX = [market.x - 64, market.x, market.x + 64];
    for (const [i, sx] of stallX.entries()) {
      out.push({ y: market.y, draw: (g) => stall(g, sx, market.y, t, i * 1.1, AWNINGS[i]!) });
      out.push({
        y: market.y + 6,
        draw: (g) => person(g, sx + 6, market.y + 6, t, i ? ['#b48cff', '#ff9a5c'] : ['#5fd19b', '#6f9cff'], Math.sin(t * 1.4 + i) * 0.06),
      });
    }
    const shopper = patrol(t, 14, 0.4, market.x - 110, market.x + 110);
    out.push({ y: market.y + 16, draw: (g) => person(g, shopper.x, market.y + 16, t, ['#ff7a66', '#ffd23f'], 0) });

    // blacksmith with anvil, hammer and sparks
    out.push({ y: forge.y, draw: (g) => drawForge(g, forge.x, forge.y, t) });

    // catapult winding back and flinging a snowball
    const cyc = t % 6;
    const arm = catArm(cyc);
    const sinceFire = (cyc - 4.6 + 6) % 6;
    const loaded = sinceFire >= 1.6 && cyc < 4.6;
    out.push({ y: catapult.y, draw: (g) => drawCatapult(g, catapult.x, catapult.y, arm, loaded) });

    // well with a bucket rising and falling
    out.push({ y: well.y, draw: (g) => drawWell(g, well.x, well.y, t) });

    // horse cart moving along the road, pulled by a horse
    const cartD = (t * 26) % api.roadLength;
    const cp = api.roadAt(cartD);
    const cdir: 1 | -1 = Math.cos(cp.a) >= 0 ? 1 : -1;
    const cx = cp.x - Math.sin(cp.a) * 14;
    const cy = cp.y + Math.cos(cp.a) * 14;
    out.push({
      y: cy,
      draw: (g) => {
        horse(g, cx + cdir * 30, cy, t, cdir, 0.3, '#8a5a36');
        cart(g, cx, cy, cdir, cartD / 6);
      },
    });

    // two riders on horseback coming back down the road
    for (let k = 0; k < 2; k++) {
      const d = api.roadLength - ((t * 34 + k * 520) % api.roadLength);
      const rp = api.roadAt(d);
      const rdir: 1 | -1 = Math.cos(rp.a) >= 0 ? -1 : 1;
      const off = k ? -16 : 18;
      const rx = rp.x - Math.sin(rp.a) * off;
      const ry = rp.y + Math.cos(rp.a) * off;
      out.push({
        y: ry,
        draw: (g) => {
          horse(g, rx, ry, t, rdir, k * 1.9, k ? '#3d3450' : '#6b4426');
          knight(g, rx, ry - 14, t, rdir, k * 2.4, k ? '#5fd19b' : '#6f9cff');
        },
      });
    }

    // villagers walking the road
    for (let k = 0; k < 3; k++) {
      const d = (k * 480 + t * 16) % api.roadLength;
      const p = api.roadAt(d);
      const off = k % 2 ? -22 : 22;
      const x = p.x - Math.sin(p.a) * off;
      const y = p.y + Math.cos(p.a) * off;
      out.push({ y, draw: (g) => person(g, x, y, t + k, k === 0 ? ['#6f9cff', '#ff9a5c'] : ['#b48cff', '#5fd19b'], Math.sin(t * 2 + k) * 0.05) });
    }

    return out;
  },

  drawFront(g, t) {
    // the snowball in flight, with a short fading trail
    const since = (((t % 6) - 4.6) + 12) % 6;
    if (since >= 1.6) return;
    for (let j = 4; j >= 0; j--) {
      const s = since - j * 0.07;
      if (s < 0) continue;
      const x = catapult.x + 19.6 + 170 * s;
      const y = catapult.y - 63.2 - 110 * s + 100 * s * s;
      g.fillStyle = j === 0 ? '#ffffff' : `rgba(235,245,255,${(0.18 * (5 - j)).toFixed(2)})`;
      g.beginPath();
      g.arc(x, y, j === 0 ? 4.6 : 3.4 - j * 0.3, 0, TAU);
      g.fill();
    }
  },
};

export default scene;
