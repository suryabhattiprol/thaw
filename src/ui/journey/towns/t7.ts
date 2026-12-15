/**
 * Town 8 · Polaris: the far north explorers' outpost in a golden twilight.
 * Cast: a giant pulsing North Star with sparkle rays, twinkling stars, a flock of geese and golden clouds;
 * a sled dog team (5 dogs, a sled and a musher) running the road with snow kicked up; two polar bears and a
 * rolling cub; two snowmobiles with snow trails; an explorers' camp (tents, crates, campfire embers, planted
 * flags, two explorers on the move); a frozen old wooden ship with tattered flapping sails; an ice fisherman
 * with a bobbing line; a compass rose painted on the ice whose needle swings; signposts; lanterns; spruces
 * that sway; a radio mast with blinking lights.
 * LANDMARK (x 1300..1720): an observatory whose dome slit turns, whose telescope tilts and whose beam points at the North Star.
 */
import type { Drawable, G, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import {
  TAU,
  burst,
  campfire,
  cloud,
  emitEmber,
  emitSmoke,
  every,
  flag,
  flock,
  iceberg,
  kickSnow,
  lantern,
  person,
  pine,
  pond,
  rock,
  shadow,
  sparkle,
  tent,
  torch,
} from '../lib';

const GOLD = '#ffc857';
/** Keel of the ship sits this far below its placed point. */
const SHIP_DY = 14;
/** The North Star, in town-local sky coordinates. */
const STAR: Pt = { x: 1460, y: 8 };
const DOG_COLS = ['#f5f7fb', '#8c8f9a', '#d9b48a', '#3d3f4d', '#ffffff'];
const DRIFTS: [number, number, number][] = [
  [120, 300, 90],
  [560, 470, 120],
  [1000, 292, 80],
  [1420, 560, 130],
  [1640, 330, 70],
];

// ---------------------------------------------------------------- state filled in init()
let obs: Pt = { x: 0, y: 0 };
let camp: Pt = { x: 0, y: 0 };
let ship: Pt = { x: 0, y: 0 };
let compass: Pt = { x: 0, y: 0 };
let radio: Pt = { x: 0, y: 0 };
let cub: Pt = { x: 0, y: 0 };
let lake: Pt & { rx: number; ry: number } = { x: 0, y: 0, rx: 0, ry: 0 };
let holeAt: Pt = { x: 0, y: 0 };
let trees: (Pt & { s: number; ph: number })[] = [];
let rocks: (Pt & { s: number })[] = [];
let bergs: (Pt & { s: number })[] = [];
let lanterns: Pt[] = [];
let signs: number[] = [];
let stars: { x: number; y: number; r: number; ph: number; big: boolean }[] = [];
let fireTimer = { next: 0 };
let smokeTimer = { next: 0 };
let shipTimer = { next: 0 };
let scopeTimer = { next: 0 };

// ---------------------------------------------------------------- moving paths (pure functions of t)

/** Lead dog's road distance. The team keeps 120 units ahead of the road start so nobody is off the road. */
function lead(t: number, L: number): number {
  return 120 + ((t * 70) % (L - 120));
}

/** Point on the road, pushed sideways by off (positive is the road's left side). */
function roadPt(api: TownApi, d: number, off: number): Pt & { a: number } {
  const p = api.roadAt(d);
  return { x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off, a: p.a };
}

/** Snowmobile i: x position. 0 zooms right, 1 zooms left. */
function smX(i: number, t: number): number {
  return i === 0 ? ((t * 180) % (TW + 300)) - 150 : TW + 150 - ((t * 150 + 500) % (TW + 300));
}
function smY(i: number): number {
  return i === 0 ? 585 : 622;
}
function smDir(i: number): 1 | -1 {
  return i === 0 ? 1 : -1;
}

/** Polar bear i: x position. 0 walks right, 1 walks left. */
function bearX(i: number, t: number): number {
  return i === 0 ? ((t * 16) % (TW + 200)) - 100 : TW + 100 - ((t * 12 + 700) % (TW + 200));
}
function bearY(i: number): number {
  return i === 0 ? 470 : 548;
}

/** Telescope direction: aimed at the North Star, with a slow tilt-sweep on top. */
function scopeAngle(t: number): number {
  return Math.atan2(STAR.y - (obs.y - 130), STAR.x - obs.x) + Math.sin(t * 0.45) * 0.1;
}
/** Tip of the telescope tube. */
function scopeTip(t: number): Pt {
  const a = scopeAngle(t);
  return { x: obs.x + Math.cos(a) * 96, y: obs.y - 130 + Math.sin(a) * 96 };
}

// ---------------------------------------------------------------- drawing helpers local to this town

/** Sled dog facing the direction of travel (+x). a is the road angle. */
function drawDog(g: G, x: number, y: number, t: number, ph: number, c: string, a: number): void {
  shadow(g, x, y, 14, 0.14);
  g.save();
  g.translate(x, y);
  g.rotate(a * 0.6);
  const bob = Math.abs(Math.sin(t * 12 + ph)) * 1.6;
  // four legs in a gallop, diagonal pairs swing together
  g.strokeStyle = '#2b2f3f';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  for (const [hx, off] of [
    [9, 0],
    [5, Math.PI],
    [-6, Math.PI],
    [-9, 0],
  ] as [number, number][]) {
    const s = Math.sin(t * 14 + ph + off) * 0.7;
    const hy = -16 - bob;
    g.moveTo(hx, hy);
    g.lineTo(hx + Math.sin(s) * 10, hy + Math.cos(s) * 10);
  }
  g.stroke();
  // body with a shaded underside
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(0, -21 - bob, 15, 8.5, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,.12)';
  g.beginPath();
  g.ellipse(-2, -18 - bob, 11, 3.5, 0, 0, TAU);
  g.fill();
  // tail waving
  g.strokeStyle = c;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-14, -23 - bob);
  g.quadraticCurveTo(-22, -26 - bob, -21, -35 - bob + Math.sin(t * 10 + ph) * 2);
  g.stroke();
  // neck, head, snout, ear, eye
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(10, -24 - bob);
  g.lineTo(16, -31 - bob);
  g.stroke();
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(18, -32 - bob, 7, 5.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(25, -30 - bob, 4, 2.6, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(14, -37 - bob);
  g.lineTo(12, -44 - bob);
  g.lineTo(20, -38 - bob);
  g.closePath();
  g.fill();
  g.fillStyle = '#1b2233';
  g.beginPath();
  g.arc(20, -33 - bob, 1.2, 0, TAU);
  g.fill();
  g.restore();
}

/** Tug line between two dogs or the sled, in world coordinates. */
function tug(g: G, ax: number, ay: number, bx: number, by: number): void {
  g.strokeStyle = 'rgba(60,40,30,.6)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(bx, by);
  g.stroke();
}

/** Wooden sled with a musher standing on the basket. */
function drawSled(g: G, x: number, y: number, t: number, a: number): void {
  shadow(g, x, y, 30, 0.16);
  g.save();
  g.translate(x, y);
  g.rotate(a * 0.6);
  g.strokeStyle = '#3b2a1d';
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-26, -1);
  g.lineTo(26, -1);
  g.quadraticCurveTo(32, -1, 32, -9);
  g.stroke();
  g.fillStyle = '#8a6444';
  g.beginPath();
  g.roundRect(-22, -17, 40, 14, 3);
  g.fill();
  g.fillStyle = '#6a4a30';
  g.fillRect(-22, -11, 40, 2);
  g.fillStyle = GOLD;
  g.fillRect(-22, -17, 40, 2);
  person(g, 0, -17, t, ['#ff5e7a', GOLD], 0.06);
  g.restore();
}

/** Snowmobile facing dir, with a moving track and a rider. */
function drawSnowmobile(g: G, x: number, y: number, dir: 1 | -1, t: number, k: number): void {
  shadow(g, x, y, 24, 0.18);
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = '#23314f';
  g.beginPath();
  g.roundRect(-22, -7, 40, 7, 3);
  g.fill();
  g.fillStyle = '#3a4c70';
  for (let i = 0; i < 4; i++) g.fillRect(-20 + ((t * 90 + i * 10) % 40), -6, 3, 4);
  g.fillStyle = k ? '#d4574a' : GOLD;
  g.beginPath();
  g.roundRect(-18, -20, 34, 15, 5);
  g.fill();
  g.fillStyle = '#23314f';
  g.fillRect(-18, -12, 34, 3);
  g.fillStyle = 'rgba(180,220,255,.55)';
  g.beginPath();
  g.moveTo(4, -20);
  g.lineTo(14, -34);
  g.lineTo(18, -20);
  g.closePath();
  g.fill();
  person(g, -4, -20, t, ['#2f3e62', k ? GOLD : '#d4574a'], 0.3);
  g.fillStyle = 'rgba(255,240,190,.95)';
  g.beginPath();
  g.arc(17, -13, 2.2, 0, TAU);
  g.fill();
  g.restore();
}

/** Polar bear walking (dir is the facing direction). ph offsets the stride. */
function bear(g: G, x: number, y: number, t: number, dir: 1 | -1, ph: number): void {
  shadow(g, x, y, 34, 0.2);
  const bob = Math.abs(Math.sin(t * 6 + ph)) * 2;
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.strokeStyle = '#eef3f9';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  for (const [hx, off] of [
    [16, 0],
    [-14, Math.PI],
    [10, Math.PI],
    [-16, 0],
  ] as [number, number][]) {
    const s = Math.sin(t * 6 + ph + off) * 0.5;
    const hy = -18 - bob;
    g.moveTo(hx, hy);
    g.lineTo(hx + Math.sin(s) * 8, hy + Math.cos(s) * 18);
  }
  g.stroke();
  g.fillStyle = '#f7f9fc';
  g.beginPath();
  g.ellipse(0, -26 - bob, 25, 14, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#d6e1ee';
  g.beginPath();
  g.ellipse(-3, -19 - bob, 20, 5, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#f7f9fc';
  g.beginPath();
  g.ellipse(20, -36 - bob, 10, 9, 0.2, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(17, -45 - bob, 3.6, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(26, -45 - bob, 3.6, 0, TAU);
  g.fill();
  g.fillStyle = '#2a3346';
  g.beginPath();
  g.ellipse(28, -34 - bob, 2.6, 2, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(24, -39 - bob, 1.2, 0, TAU);
  g.fill();
  g.restore();
}

/** Ice fisherman on a crate, rod out over the hole, bobber dipping. */
function fisher(g: G, x: number, y: number, t: number, hole: Pt): void {
  shadow(g, x, y, 16, 0.16);
  g.fillStyle = '#7a5535';
  g.fillRect(x - 12, y - 10, 24, 10);
  g.fillStyle = '#5c4029';
  g.fillRect(x - 12, y - 4, 24, 2);
  person(g, x, y - 10, t, ['#ffc857', '#3d4a66'], 0.1);
  const tipX = x + 100;
  const tipY = y - 72;
  g.strokeStyle = '#3d2a1d';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x + 10, y - 34);
  g.lineTo(tipX, tipY);
  g.stroke();
  const dip = Math.max(0, Math.sin(t * 0.7)) * 3;
  const bx = hole.x;
  const by = hole.y - 1 + Math.sin(t * 2.2) * 1.2 + dip;
  g.strokeStyle = 'rgba(40,50,70,.55)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(tipX, tipY);
  g.lineTo(bx, by);
  g.stroke();
  g.fillStyle = '#ff5e7a';
  g.beginPath();
  g.arc(bx, by - 2, 2.2, Math.PI, 0);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(bx, by, 2.2, 0, TAU);
  g.fill();
}

/** Small wooden storage crate. */
function crate(g: G, x: number, y: number, s: number): void {
  shadow(g, x, y, 14 * s, 0.14);
  g.fillStyle = '#8a6444';
  g.fillRect(x - 12 * s, y - 14 * s, 24 * s, 14 * s);
  g.fillStyle = '#6a4a30';
  g.fillRect(x - 12 * s, y - 9 * s, 24 * s, 1.5);
  g.fillStyle = '#b08a60';
  g.fillRect(x - 12 * s, y - 14 * s, 24 * s, 2);
}

/** Signpost with two arrow boards that sway in the wind. */
function arrowBoard(g: G, y: number, dir: 1 | -1): void {
  g.save();
  g.translate(0, y);
  g.scale(dir, 1);
  g.fillStyle = '#8a6444';
  g.beginPath();
  g.moveTo(-16, -5);
  g.lineTo(12, -5);
  g.lineTo(20, 0);
  g.lineTo(12, 5);
  g.lineTo(-16, 5);
  g.closePath();
  g.fill();
  g.fillStyle = GOLD;
  g.fillRect(-12, -1.5, 18, 3);
  g.restore();
}
function signpost(g: G, x: number, y: number, t: number, wind: number): void {
  shadow(g, x, y, 10, 0.16);
  g.fillStyle = '#5c4029';
  g.fillRect(x - 2.5, y - 56, 5, 56);
  g.save();
  g.translate(x, y - 46);
  g.rotate(Math.sin(t * 0.9 + x) * 0.035 + wind * 0.04);
  arrowBoard(g, -8, 1);
  arrowBoard(g, 8, -1);
  g.restore();
}

/** Billowing, tattered sail. k picks the sail and shifts its flap phase. */
function sail(g: G, mx: number, topY: number, half: number, drop: number, t: number, wind: number, k: number): void {
  const amp = 3 + Math.abs(wind) * 6;
  const pts: Pt[] = [];
  for (let j = 0; j <= 6; j++) {
    const ph = t * 2.6 + j * 1.1 + k * 2;
    const x = mx - half + (j / 6) * half * 2 + Math.sin(ph) * amp * 0.3;
    const tatter = j % 2 === 0 ? 0 : -(k ? 7 : 10);
    const y = topY + drop + tatter + Math.sin(ph) * amp;
    pts.push({ x, y });
  }
  g.fillStyle = k ? '#dcd3bb' : '#ece5d2';
  g.beginPath();
  g.moveTo(mx - half, topY);
  g.lineTo(mx + half, topY);
  for (let j = 6; j >= 0; j--) {
    const p = pts[j]!;
    g.lineTo(p.x, p.y);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(60,50,40,.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(pts[2]!.x, pts[2]!.y);
  g.lineTo(pts[3]!.x + 2, pts[3]!.y - 6);
  g.stroke();
}

/** The frozen old wooden ship, keel at (x, y). */
function drawShip(g: G, x: number, y: number, t: number, wind: number): void {
  shadow(g, x, y, 120, 0.18);
  // hull with a pointed bow
  g.fillStyle = '#6b4a33';
  g.beginPath();
  g.moveTo(x - 116, y - 34);
  g.lineTo(x + 98, y - 24);
  g.lineTo(x + 72, y + 10);
  g.quadraticCurveTo(x, y + 22, x - 70, y + 10);
  g.closePath();
  g.fill();
  g.strokeStyle = '#4f3423';
  g.lineWidth = 1.2;
  g.beginPath();
  for (const py of [-14, -4]) {
    g.moveTo(x - 100, y + py);
    g.lineTo(x + 84, y + py + 2);
  }
  g.stroke();
  // gunwale with snow on the rail
  g.fillStyle = '#8a6444';
  g.fillRect(x - 100, y - 30, 196, 6);
  g.fillStyle = '#f4f8fd';
  g.fillRect(x - 84, y - 33, 150, 3);
  // cabin with a warm window and a stove chimney
  g.fillStyle = '#8a6444';
  g.fillRect(x - 30, y - 56, 50, 26);
  g.fillStyle = '#5c4029';
  g.fillRect(x - 34, y - 60, 58, 6);
  g.fillStyle = `rgba(255,200,87,${(0.7 + 0.2 * Math.sin(t * 2.1)).toFixed(2)})`;
  g.fillRect(x - 20, y - 48, 12, 9);
  g.fillRect(x - 2, y - 48, 12, 9);
  g.fillStyle = '#3b2a1d';
  g.fillRect(x - 44, y - 74, 7, 18);
  // masts and sails
  g.strokeStyle = '#4a3322';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - 40, y - 30);
  g.lineTo(x - 40, y - 172);
  g.moveTo(x + 38, y - 30);
  g.lineTo(x + 38, y - 152);
  g.stroke();
  sail(g, x - 40, y - 150, 44, 58, t, wind, 0);
  sail(g, x + 38, y - 130, 40, 54, t, wind, 1);
  flag(g, x - 40, y - 172, t, GOLD, 20);
}

/** Radio mast: lattice tower, blinking beacons, a turning dish. */
function radioMast(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 22, 0.18);
  g.fillStyle = '#5b6b92';
  g.fillRect(x - 14, y - 16, 28, 16);
  g.fillStyle = `rgba(255,200,87,${(0.5 + 0.3 * Math.sin(t * 2)).toFixed(2)})`;
  g.fillRect(x - 9, y - 11, 6, 6);
  g.fillRect(x + 3, y - 11, 6, 6);
  const top = y - 170;
  g.strokeStyle = '#c9d6ea';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - 12, y - 16);
  g.lineTo(x - 2, top);
  g.moveTo(x + 12, y - 16);
  g.lineTo(x + 2, top);
  g.stroke();
  g.lineWidth = 1.2;
  g.beginPath();
  for (let h = 30; h < 170; h += 28) {
    const hw = 12 - (h / 170) * 10;
    const by = y - 16 - h;
    g.moveTo(x - hw, by);
    g.lineTo(x + hw, by);
    g.moveTo(x - hw, by);
    g.lineTo(x + hw, by - 28);
    g.moveTo(x + hw, by);
    g.lineTo(x - hw, by - 28);
  }
  g.stroke();
  g.beginPath();
  g.moveTo(x, top);
  g.lineTo(x, top - 26);
  g.stroke();
  // red beacon at the top, gold beacon mid-tower, blinking out of step
  g.fillStyle = Math.sin(t * 3.2) > 0.2 ? 'rgba(255,80,96,1)' : 'rgba(255,80,96,.2)';
  g.beginPath();
  g.arc(x, top - 26, 3, 0, TAU);
  g.fill();
  g.fillStyle = Math.sin(t * 3.2 + Math.PI) > 0.2 ? GOLD : 'rgba(255,200,87,.2)';
  g.beginPath();
  g.arc(x, y - 110, 2.6, 0, TAU);
  g.fill();
  // dish turning: its width follows the cosine of the turn angle
  g.fillStyle = '#e4edf8';
  g.beginPath();
  g.ellipse(x + 10, y - 120, 9 * Math.abs(Math.cos(t * 0.9)) + 1.5, 3.4, 0, 0, TAU);
  g.fill();
}

/** Observatory landmark: lit base, rotating dome slit, tilting telescope. Base point (x, y). */
function drawObservatory(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 96, 0.22);
  // lower building: lit left side, shaded right side, roof band
  g.fillStyle = '#50628f';
  g.fillRect(x - 74, y - 74, 148, 74);
  g.fillStyle = '#3b4b76';
  g.fillRect(x + 38, y - 74, 36, 74);
  g.fillStyle = '#34446d';
  g.fillRect(x - 82, y - 80, 164, 8);
  // glowing windows
  for (const wx of [-50, 50]) {
    g.fillStyle = `rgba(255,200,87,${(0.62 + Math.sin(t * 1.5 + wx) * 0.22).toFixed(2)})`;
    g.beginPath();
    g.roundRect(x + wx - 9, y - 54, 18, 26, 9);
    g.fill();
  }
  // arched door with a gold frame
  g.fillStyle = '#1e2a4d';
  g.beginPath();
  g.roundRect(x - 13, y - 34, 26, 34, [13, 13, 0, 0]);
  g.fill();
  g.strokeStyle = GOLD;
  g.lineWidth = 2;
  g.stroke();
  // drum under the dome, with a gold light sweeping across its face
  g.fillStyle = '#6a7fae';
  g.fillRect(x - 60, y - 130, 120, 52);
  g.fillStyle = '#516a9c';
  g.fillRect(x + 22, y - 130, 38, 52);
  g.fillStyle = 'rgba(255,200,87,.35)';
  g.fillRect(x - 56 + ((t * 26) % 112), y - 126, 5, 44);
  // dome, lit left and shaded right
  const cy = y - 130;
  g.fillStyle = '#8fa6d4';
  g.beginPath();
  g.arc(x, cy, 66, Math.PI, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#6e86b8';
  g.beginPath();
  g.arc(x, cy, 66, -Math.PI / 2, 0);
  g.closePath();
  g.fill();
  // the slit turns slowly: it sweeps across the dome and back
  g.save();
  g.beginPath();
  g.arc(x, cy, 66, Math.PI, 0);
  g.closePath();
  g.clip();
  g.fillStyle = '#14203f';
  g.fillRect(x + Math.cos(t * 0.35) * 40 - 9, cy - 70, 18, 70);
  g.restore();
  g.strokeStyle = GOLD;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(x, cy, 66, Math.PI, 0);
  g.stroke();
  // telescope: tube from the pivot to the tip, tilting toward the star
  const a = scopeAngle(t);
  const tipX = x + Math.cos(a) * 96;
  const tipY = cy + Math.sin(a) * 96;
  g.strokeStyle = '#d7e2f2';
  g.lineWidth = 10;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, cy);
  g.lineTo(tipX, tipY);
  g.stroke();
  g.fillStyle = GOLD;
  g.beginPath();
  g.arc(tipX, tipY, 6, 0, TAU);
  g.fill();
  g.fillStyle = '#34446d';
  g.beginPath();
  g.arc(x, cy, 8, 0, TAU);
  g.fill();
}

/** Compass rose painted on the ice. Drawn flat in drawGround, so it lives here as a local helper. */
function paintCompass(g: G, cx: number, cy: number, t: number): void {
  g.save();
  g.translate(cx, cy);
  g.scale(1, 0.5);
  g.strokeStyle = 'rgba(70,110,150,.55)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 58, 0, TAU);
  g.stroke();
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(0, 0, 46, 0, TAU);
  g.stroke();
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const len = k % 2 === 0 ? 56 : 34;
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
  }
  g.stroke();
  g.fillStyle = GOLD;
  g.beginPath();
  g.arc(0, -58, 4, 0, TAU);
  g.fill();
  // needle swings back and forth, with a small wobble on top
  const na = Math.sin(t * 0.6) * 0.9 + Math.sin(t * 1.7) * 0.18;
  const nx = Math.cos(na);
  const ny = Math.sin(na);
  const px = -ny * 6;
  const py = nx * 6;
  g.fillStyle = 'rgba(212,87,74,.9)';
  g.beginPath();
  g.moveTo(nx * 44, ny * 44);
  g.lineTo(px, py);
  g.lineTo(0, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#f4f8fc';
  g.beginPath();
  g.moveTo(-nx * 18, -ny * 18);
  g.lineTo(px, py);
  g.lineTo(0, 0);
  g.closePath();
  g.fill();
  g.restore();
}

const scene: TownScene = {
  sky: ['#1c2f6b', '#4a5fa8', '#f2c37a'],
  mountains: { far: ['#5a6f9e', '#42557f'], mid: ['#4b5d8c', '#34446d'], cap: '#dfe9f5' },
  ground: ['#e7f0fa', '#b9cbe0'],
  road: { edge: '#7f93b3', fill: '#c6d5e6', dash: '#f2f6fb' },
  celestial: 'moon',
  snow: 0.5,

  init(api: TownApi) {
    const r = api.rnd;
    const L = api.roadLength;
    fireTimer = { next: 0 };
    smokeTimer = { next: 0 };
    shipTimer = { next: 0 };
    scopeTimer = { next: 0 };
    // big features first, so the scatter of small props avoids them
    // place() returns the middle of the free space: tall landmarks stand with their base below it
    const op = api.place(110, 1300, 1720, HORIZON + 80, WH - 90);
    obs = { x: op.x, y: op.y + 66 };
    camp = api.place(90, 450, 850, HORIZON + 70, WH - 40);
    ship = api.place(80, 60, 420, HORIZON + 70, WH - 50);
    compass = api.place(56, 900, 1150, HORIZON + 70, WH - 60);
    lake = { ...api.place(100, 480, 1250, HORIZON + 60, WH - 40), rx: 110, ry: 34 };
    holeAt = { x: lake.x + lake.rx * 0.35, y: lake.y + 4 };
    radio = api.place(40, 1000, 1280, HORIZON + 60, WH - 40);
    cub = api.place(20, 650, 1150, 470, 540);

    signs = [0.14, 0.38, 0.62, 0.86].map((f) => f * L);
    trees = api.scatter(44, 34, HORIZON + 18, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    rocks = api.scatter(9, 60).map((p) => ({ ...p, s: 0.6 + r.next() * 0.6 }));
    bergs = api.scatter(3, 150, HORIZON + 60, WH - 40).map((p) => ({ ...p, s: 0.7 + r.next() * 0.5 }));
    stars = Array.from({ length: 70 }, () => ({
      x: r.next() * TW,
      y: -90 + r.next() * 290,
      r: 0.8 + r.next() * 1.4,
      ph: r.next() * TAU,
      big: r.next() < 0.12,
    }));
    // lanterns beside the road, between every third pair of nodes
    lanterns = [];
    for (let k = 1; k < api.nodes.length - 1; k += 3) {
      const a = api.nodes[k]!;
      const b = api.nodes[k + 1]!;
      lanterns.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 });
    }
  },

  update(t, dt, api) {
    // campfire embers, camp smoke, ship stove smoke
    if (every(fireTimer, dt, 0.09)) emitEmber(api, camp.x - 2, camp.y - 14);
    if (every(smokeTimer, dt, 0.5)) emitSmoke(api, camp.x + 8, camp.y - 40);
    if (every(shipTimer, dt, 0.45)) emitSmoke(api, ship.x - 41, ship.y + SHIP_DY - 74);
    // the telescope throws sparks now and then
    if (every(scopeTimer, dt, 1.1)) {
      const tip = scopeTip(t);
      burst(api, tip.x, tip.y, 6, '255,200,87', 34);
    }
    // dogs kick snow from their paws
    const L = api.roadLength;
    for (const k of [0, 2, 4]) {
      if (Math.sin(t * 12 + k * 1.3) > 0.99) {
        const p = roadPt(api, lead(t, L) - k * 20, 0);
        kickSnow(api, p.x - 12, p.y, -1);
      }
    }
    // snowmobiles spray snow behind them
    for (let i = 0; i < 2; i++) {
      if (Math.sin(t * 7 + i * 2) > 0.99) kickSnow(api, smX(i, t) - smDir(i) * 20, smY(i), -smDir(i));
    }
  },

  drawSky(g, t) {
    // twinkling stars: a few big sparkles, the rest small dots
    for (const s of stars) {
      const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.9 + s.ph));
      if (s.big) {
        sparkle(g, s.x, s.y, 3.4, a * 0.8, '255,246,220');
      } else {
        g.fillStyle = `rgba(255,246,220,${(a * 0.7).toFixed(2)})`;
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, TAU);
        g.fill();
      }
    }
    // golden clouds drifting across the twilight
    for (let i = 0; i < 5; i++) {
      const x = ((i * 420 + t * (5 + i * 2)) % (TW + 600)) - 300;
      cloud(g, x, 70 + i * 26, 0.7 + (i % 3) * 0.22, 'rgba(255,214,160,.26)');
    }
    // two flocks of geese flying in opposite directions
    flock(g, ((t * 40) % (TW + 800)) - 400, 60, t, 6, '#1d2a52', 1);
    flock(g, TW + 400 - ((t * 30 + 600) % (TW + 800)), 110, t + 1.7, 4, '#24325e', -1);
    // the North Star: pulsing halo, a bright core and eight long sparkle rays slowly turning
    const pulse = 1 + Math.sin(t * 2.2) * 0.12;
    const R = 110 * pulse;
    const halo = g.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, R);
    halo.addColorStop(0, 'rgba(255,246,214,0.95)');
    halo.addColorStop(0.12, 'rgba(255,200,87,0.55)');
    halo.addColorStop(1, 'rgba(255,200,87,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(STAR.x, STAR.y, R, 0, TAU);
    g.fill();
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI / 4) + t * 0.04;
      const long = k % 2 === 0;
      const len = (long ? 150 : 84) * (0.85 + 0.15 * Math.sin(t * 1.6 + k));
      const half = long ? 4.5 : 3;
      const px = Math.cos(a + Math.PI / 2) * half;
      const py = Math.sin(a + Math.PI / 2) * half;
      g.fillStyle = `rgba(255,236,190,${long ? 0.55 : 0.35})`;
      g.beginPath();
      g.moveTo(STAR.x + px, STAR.y + py);
      g.lineTo(STAR.x + Math.cos(a) * len, STAR.y + Math.sin(a) * len);
      g.lineTo(STAR.x - px, STAR.y - py);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#fff8e6';
    g.beginPath();
    g.arc(STAR.x, STAR.y, 9 * pulse, 0, TAU);
    g.fill();
  },

  drawGround(g, t, api) {
    // ice glints sliding across the snow
    g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const x = ((i * 233 + t * 26) % (TW + 200)) - 100;
      const y = HORIZON + 40 + ((i * 97) % (WH - HORIZON - 80));
      const a = Math.max(0, Math.sin(t * 2 + i * 1.7)) * 0.7;
      g.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - 14, y);
      g.lineTo(x + 14, y - 3);
      g.stroke();
    }
    // snow drifts and cloud shadows gliding over the ice
    g.fillStyle = 'rgba(255,255,255,.4)';
    for (const [x, y, rx] of DRIFTS) {
      g.beginPath();
      g.ellipse(x, y, rx, rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = 'rgba(60,80,130,.08)';
    for (let i = 0; i < 3; i++) {
      const x = ((i * 700 + t * 14) % (TW + 600)) - 300;
      g.beginPath();
      g.ellipse(x, HORIZON + 120 + i * 110, 180, 34, 0, 0, TAU);
      g.fill();
    }
    // the compass rose painted on the ice
    paintCompass(g, compass.x, compass.y, t);
    // ice that has closed around the ship, with cracks running out from it
    g.fillStyle = '#eef6fd';
    g.beginPath();
    g.ellipse(ship.x, ship.y + SHIP_DY + 4, 150, 30, 0, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(90,130,170,.5)';
    g.lineWidth = 1.2;
    g.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.05 + k * 0.15);
      const cx = ship.x + Math.cos(a) * 120;
      const cy = ship.y + SHIP_DY + 4 + Math.sin(a) * 26;
      g.moveTo(cx, cy);
      g.lineTo(ship.x + Math.cos(a) * 200, ship.y + SHIP_DY + 4 + Math.sin(a) * 50);
    }
    g.stroke();
    // frozen fishing lake with the hole and rings spreading from it
    pond(g, lake.x, lake.y, lake.rx, lake.ry, t, ['#e6f5ff', '#a7d6f2']);
    g.fillStyle = '#1f3b5c';
    g.beginPath();
    g.ellipse(holeAt.x, holeAt.y, 12, 4.5, 0, 0, TAU);
    g.fill();
    for (let j = 0; j < 3; j++) {
      const ph = (t * 0.4 + j / 3) % 1;
      const rad = 4 + ph * 18;
      g.strokeStyle = `rgba(255,255,255,${((1 - ph) * 0.6).toFixed(2)})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(holeAt.x, holeAt.y, rad, rad * 0.36, 0, 0, TAU);
      g.stroke();
    }
    // snowmobile trails: the last ~0.4 seconds of each machine's path
    for (let i = 0; i < 2; i++) {
      const y = smY(i);
      for (let j = 1; j <= 14; j++) {
        const x0 = smX(i, t - j * 0.03);
        const x1 = smX(i, t - (j - 1) * 0.03);
        if (Math.abs(x1 - x0) > 200) continue;
        g.strokeStyle = `rgba(255,255,255,${((1 - j / 14) * 0.55).toFixed(2)})`;
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(x0, y + 5);
        g.lineTo(x1, y + 5);
        g.stroke();
      }
    }
    void api;
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const L = api.roadLength;
    const sway = api.wind * 0.04;
    // spruces, bergs, rocks and lanterns
    for (const p of trees) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.3 + p.ph) * 0.03, ['#4f8f9a', '#2d5f72', '#eaf3fb']) });
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rock(g, p.x, p.y, p.s, '#7d8faa') });
    for (const p of bergs) out.push({ y: p.y, draw: (g) => iceberg(g, p.x, p.y, p.s, t) });
    for (const [i, p] of lanterns.entries()) out.push({ y: p.y, draw: (g) => lantern(g, p.x, p.y, t, i) });
    // signposts beside the road
    for (const d of signs) {
      const p = roadPt(api, d, 46);
      out.push({ y: p.y, draw: (g) => signpost(g, p.x, p.y, t, api.wind) });
    }
    // landmark, radio mast and the ship
    out.push({ y: obs.y, draw: (g) => drawObservatory(g, obs.x, obs.y, t) });
    out.push({ y: radio.y, draw: (g) => radioMast(g, radio.x, radio.y, t) });
    out.push({ y: ship.y + SHIP_DY, draw: (g) => drawShip(g, ship.x, ship.y + SHIP_DY, t, api.wind) });
    // explorers' camp: tents, crates, torch, planted flags, campfire
    out.push({ y: camp.y - 18, draw: (g) => tent(g, camp.x - 62, camp.y - 18, 0.95, '#ff7a66') });
    out.push({ y: camp.y - 10, draw: (g) => tent(g, camp.x + 64, camp.y - 10, 0.85, '#5c6f9f') });
    out.push({ y: camp.y + 2, draw: (g) => crate(g, camp.x + 96, camp.y + 2, 1) });
    out.push({ y: camp.y - 12, draw: (g) => crate(g, camp.x + 112, camp.y - 12, 0.9) });
    out.push({ y: camp.y + 8, draw: (g) => crate(g, camp.x - 104, camp.y + 8, 1) });
    out.push({ y: camp.y - 4, draw: (g) => torch(g, camp.x - 36, camp.y - 4, t, 0) });
    out.push({ y: camp.y, draw: (g) => campfire(g, camp.x, camp.y, t) });
    out.push({ y: camp.y - 2, draw: (g) => flag(g, camp.x - 130, camp.y - 2, t, GOLD, 58) });
    out.push({ y: camp.y - 4, draw: (g) => flag(g, camp.x + 130, camp.y - 4, t + 1.3, '#d4574a', 48) });
    // two explorers idle by the fire
    out.push({ y: camp.y + 10, draw: (g) => person(g, camp.x - 20, camp.y + 10, t, ['#ff7a66', '#3d4a66'], Math.sin(t * 0.8) * 0.04) });
    out.push({ y: camp.y + 12, draw: (g) => person(g, camp.x + 22, camp.y + 12, t + 0.5, ['#5fd19b', GOLD], Math.sin(t * 0.7 + 1) * 0.04) });
    // two explorers walking between the camp and the ship
    for (let k = 0; k < 2; k++) {
      const u = (t * 0.07 + k * 0.5) % 1;
      const tri = u < 0.5 ? u * 2 : (1 - u) * 2;
      const x0 = ship.x + 110;
      const x1 = camp.x - 40;
      const x = x0 + (x1 - x0) * tri;
      const wy = Math.min(WH - 6, camp.y + 22 + k * 8);
      const dir = u < 0.5 ? 1 : -1;
      out.push({ y: wy, draw: (g) => person(g, x, wy, t, k ? ['#ffc857', '#3d4a66'] : ['#6f9cff', '#ff7a66'], dir * 0.12) });
    }
    // ice fisherman by the hole
    const fx = lake.x - 74;
    const fy = lake.y + 14;
    out.push({ y: fy, draw: (g) => fisher(g, fx, fy, t, holeAt) });
    // polar bears walking and a cub rolling
    for (let i = 0; i < 2; i++) {
      const bx = bearX(i, t);
      const by = bearY(i);
      const dir: 1 | -1 = i === 0 ? 1 : -1;
      out.push({ y: by, draw: (g) => bear(g, bx, by, t, dir, i * 1.9) });
    }
    const off = 40 * Math.sin(t * 0.9);
    const cx = cub.x + off;
    const cyy = cub.y - 10;
    out.push({
      y: cub.y,
      draw: (g) => {
        shadow(g, cx, cub.y, 10, 0.18);
        g.save();
        g.translate(cx, cyy);
        g.rotate(off / 10);
        g.fillStyle = '#f7f9fc';
        g.beginPath();
        g.arc(0, 0, 10, 0, TAU);
        g.fill();
        g.fillStyle = '#c3cfdd';
        g.beginPath();
        g.arc(3, -3, 2.2, 0, TAU);
        g.fill();
        g.fillStyle = '#eef3f9';
        g.beginPath();
        g.arc(-6, -8, 3, 0, TAU);
        g.fill();
        g.beginPath();
        g.arc(6, -8, 3, 0, TAU);
        g.fill();
        g.restore();
      },
    });
    // sled dog team: five dogs in tandem, tug lines, sled and musher at the back
    const d0 = lead(t, L);
    for (let k = 0; k < 5; k++) {
      const p = roadPt(api, d0 - k * 20, 0);
      const front = k > 0 ? roadPt(api, d0 - (k - 1) * 20, 0) : null;
      out.push({
        y: p.y,
        draw: (g) => {
          if (front) tug(g, p.x + 14, p.y - 20, front.x - 14, front.y - 20);
          drawDog(g, p.x, p.y, t, k * 1.3, DOG_COLS[k]!, p.a);
        },
      });
    }
    const sp = roadPt(api, d0 - 102, 0);
    const lastDog = roadPt(api, d0 - 80, 0);
    out.push({
      y: sp.y + 0.5,
      draw: (g) => {
        tug(g, sp.x + 30, sp.y - 12, lastDog.x - 14, lastDog.y - 20);
        drawSled(g, sp.x, sp.y, t, sp.a);
      },
    });
    // two snowmobiles zooming in opposite directions
    for (let i = 0; i < 2; i++) {
      const x = smX(i, t);
      const y = smY(i);
      const dir = smDir(i);
      out.push({ y, draw: (g) => drawSnowmobile(g, x, y, dir, t, i) });
    }
    return out;
  },

  drawFront(g, t) {
    // beam from the telescope tip to the North Star
    const tip = scopeTip(t);
    const dx = STAR.x - tip.x;
    const dy = STAR.y - tip.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const beam = g.createLinearGradient(tip.x, tip.y, STAR.x, STAR.y);
    beam.addColorStop(0, 'rgba(255,236,180,0.5)');
    beam.addColorStop(1, 'rgba(255,236,180,0.05)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(tip.x + nx * 3, tip.y + ny * 3);
    g.lineTo(STAR.x + nx * 40, STAR.y + ny * 40);
    g.lineTo(STAR.x - nx * 40, STAR.y - ny * 40);
    g.lineTo(tip.x - nx * 3, tip.y - ny * 3);
    g.closePath();
    g.fill();
    sparkle(g, tip.x, tip.y, 5, 0.8, '255,220,140');
  },
};

export default scene;
