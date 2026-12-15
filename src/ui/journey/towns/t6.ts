/**
 * Town 7 · Aurora Hollow: a magical night valley under the northern lights.
 * Cast: aurora curtains (additive ribbons), shooting stars, snowy owls, a frozen pond that reflects
 * the aurora, a steaming hot spring, pulsing crystal clusters (pink, teal, violet), warm igloos,
 * lanterns, stargazers whose telescopes tilt, white arctic foxes, a skater, fireflies (glow motes),
 * and the LANDMARK: a crystal shrine arch whose shards pulse in sequence under orbiting light motes.
 */
import type { Drawable, G, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import { TAU, cloud, every, flag, fox, igloo, lantern, person, pine, pond, rock, shadow, sparkle } from '../lib';

// ---------------------------------------------------------------- palette
const PINK = '255,138,223';
const TEAL = '125,245,224';
const VIOLET = '170,140,255';
const GLOWS = [PINK, TEAL, VIOLET];
const PAL_PINK: [string, string] = ['#ffc4f0', '#c94fb0'];
const PAL_TEAL: [string, string] = ['#c4fff4', '#28aea0'];
const PAL_VIOLET: [string, string] = ['#d8ccff', '#6a4ed8'];
const PALS: [string, string][] = [PAL_PINK, PAL_TEAL, PAL_VIOLET];

/** Aurora ribbons: colour, top edge height, ripple amplitude, ripple frequency, speed, phase, thickness. */
const RIBBONS: { col: string; base: number; amp: number; freq: number; speed: number; ph: number; h: number }[] = [
  { col: '90,255,170', base: 30, amp: 26, freq: 0.0042, speed: 0.45, ph: 0, h: 110 },
  { col: '255,138,223', base: 8, amp: 34, freq: 0.0031, speed: -0.32, ph: 2.1, h: 90 },
  { col: '150,120,255', base: 56, amp: 24, freq: 0.0058, speed: 0.6, ph: 4.2, h: 80 },
  { col: '110,255,230', base: -10, amp: 18, freq: 0.005, speed: 0.38, ph: 1.1, h: 70 },
];

/** Crystal cluster shards: [base x, tip dx, tip height, half width] in cluster units. */
const CLUSTER_SHARDS: [number, number, number, number][] = [
  [-12, -3, 30, 5],
  [-2, 4, 44, 7],
  [9, 5, 36, 6],
  [-20, -5, 18, 4],
  [20, 3, 20, 4],
];

// ---------------------------------------------------------------- state filled in init()
interface Star {
  x: number;
  y: number;
  r: number;
  ph: number;
}
interface Igloo extends Pt {
  s: number;
  ph: number;
}
interface Cluster extends Pt {
  s: number;
  k: number;
  ph: number;
}
interface Stargazer extends Pt {
  k: number;
}
interface FoxRun {
  y: number;
  speed: number;
  off: number;
}
interface Owl {
  y: number;
  speed: number;
  off: number;
  ph: number;
}

let stars: Star[] = [];
let trees: (Pt & { s: number; ph: number })[] = [];
let rocks: (Pt & { s: number })[] = [];
let igloos: Igloo[] = [];
let clusters: Cluster[] = [];
let lanterns: Pt[] = [];
let drifts: (Pt & { rx: number })[] = [];
let glints: Pt[] = [];
let stargazers: Stargazer[] = [];
let foxes: FoxRun[] = [];
let owls: Owl[] = [];
let spring: Pt = { x: 0, y: 0 };
let lake: Pt & { rx: number; ry: number } = { x: 0, y: 0, rx: 0, ry: 0 };
let hill: Pt = { x: 0, y: 0 };
let shrine: Pt = { x: 0, y: 0 };
const steamTimer = { next: 0 };
const flyTimer = { next: 0 };
const sparkTimer = { next: 0 };

/** Deterministic pseudo-random value in 0..1 from an integer, for shooting-star placement. */
function hash(n: number): number {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Positive modulo, so moving streaks wrap smoothly. */
function wrap(v: number, m: number): number {
  return ((v % m) + m) % m;
}

/** Crystal shard from a base centre (bx, by) to a tip offset (tx, ty). Two lit faces, plus an additive glow overlay of strength p. */
function shard(g: G, bx: number, by: number, tx: number, ty: number, w: number, pal: [string, string], glow: string, p: number): void {
  const len = Math.hypot(tx, ty) || 1;
  const nx = (-ty / len) * w;
  const ny = (tx / len) * w;
  const tipX = bx + tx;
  const tipY = by + ty;
  g.save();
  g.fillStyle = pal[0];
  g.beginPath();
  g.moveTo(bx - nx, by - ny);
  g.lineTo(tipX, tipY);
  g.lineTo(bx, by);
  g.closePath();
  g.fill();
  g.fillStyle = pal[1];
  g.beginPath();
  g.moveTo(bx + nx, by + ny);
  g.lineTo(tipX, tipY);
  g.lineTo(bx, by);
  g.closePath();
  g.fill();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = `rgba(${glow},${(p * 0.42).toFixed(3)})`;
  g.beginPath();
  g.moveTo(bx - nx, by - ny);
  g.lineTo(tipX, tipY);
  g.lineTo(bx + nx, by + ny);
  g.closePath();
  g.fill();
  g.restore();
}

/** Night sky stars, twinkling. */
function drawStars(g: G, t: number): void {
  g.save();
  g.fillStyle = '#ffffff';
  for (const s of stars) {
    g.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.7 + s.ph));
    g.beginPath();
    g.arc(s.x, s.y, s.r, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Aurora curtains: wavy translucent ribbons with a vertical colour gradient, drawn additively. */
function drawAurora(g: G, t: number): void {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const r of RIBBONS) {
    const top: Pt[] = [];
    const bot: Pt[] = [];
    for (let x = -240; x <= TW + 240; x += 40) {
      const y0 = r.base + Math.sin(x * r.freq + t * r.speed + r.ph) * r.amp + Math.sin(x * r.freq * 2.3 - t * r.speed * 1.7 + r.ph) * r.amp * 0.35;
      const hh = r.h * (0.7 + 0.3 * Math.sin(x * 0.0021 + t * 0.25 + r.ph));
      top.push({ x, y: y0 });
      bot.push({ x, y: y0 + hh });
    }
    const grd = g.createLinearGradient(0, -20, 0, 210);
    grd.addColorStop(0, `rgba(${r.col},0)`);
    grd.addColorStop(0.35, `rgba(${r.col},0.42)`);
    grd.addColorStop(0.7, `rgba(${r.col},0.16)`);
    grd.addColorStop(1, `rgba(${r.col},0)`);
    g.fillStyle = grd;
    g.beginPath();
    for (let i = 0; i < top.length; i++) {
      const p = top[i]!;
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i]!.x, bot[i]!.y);
    g.closePath();
    g.fill();
    // bright fringe along the top edge
    g.strokeStyle = `rgba(${r.col},0.5)`;
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < top.length; i++) {
      const p = top[i]!;
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.stroke();
  }
  g.restore();
}

/** A shooting star: a streak that crosses the sky for under a second, every few seconds. */
function drawShootingStar(g: G, t: number, k: number): void {
  const period = 8 + k * 3;
  const local = t + k * 4.1;
  const cyc = Math.floor(local / period);
  const s = local - cyc * period;
  if (s > 0.9) return;
  const sx = 200 + hash(cyc * 2 + k) * 1300;
  const sy = -30 + hash(cyc * 3 + k + 7) * 110;
  const ang = 0.5 + hash(cyc + k * 9) * 0.2;
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const f = s / 0.9;
  const head = { x: sx + dx * f * 320, y: sy + dy * f * 320 };
  const tail = { x: head.x - dx * 140, y: head.y - dy * 140 };
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 1 - f * f;
  const grd = g.createLinearGradient(tail.x, tail.y, head.x, head.y);
  grd.addColorStop(0, 'rgba(230,240,255,0)');
  grd.addColorStop(1, 'rgba(230,240,255,0.95)');
  g.strokeStyle = grd;
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(tail.x, tail.y);
  g.lineTo(head.x, head.y);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(head.x, head.y, 2, 0, TAU);
  g.fill();
  g.restore();
}

/** Snowy owl in flight, facing right, wings beating. */
function drawOwl(g: G, x: number, y: number, t: number, ph: number): void {
  const flap = Math.sin(t * 7 + ph);
  g.save();
  g.translate(x, y);
  g.fillStyle = '#c3cde8';
  g.beginPath();
  g.moveTo(3, -2);
  g.lineTo(-9, -13 - flap * 8);
  g.lineTo(-18, -5 - flap * 4);
  g.lineTo(-2, 2);
  g.closePath();
  g.fill();
  g.fillStyle = '#f2f5ff';
  g.beginPath();
  g.ellipse(0, 0, 9, 6, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(7, -5, 5.5, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(-1, -1);
  g.lineTo(-13, -2 - flap * 11);
  g.lineTo(-6, 3);
  g.closePath();
  g.fill();
  g.fillStyle = '#5a6a9a';
  for (const [sx, sy] of [
    [-3, 1],
    [2, 3],
    [-6, -2],
  ] as const) {
    g.beginPath();
    g.arc(sx, sy, 1.1, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.arc(5, -6, 1.5, 0, TAU);
  g.arc(9.5, -6, 1.5, 0, TAU);
  g.fill();
  g.restore();
}

/** Hot spring pool with rising rings and a moving glint. */
function drawSpring(g: G, t: number): void {
  g.fillStyle = 'rgba(120,230,255,.35)';
  g.beginPath();
  g.ellipse(spring.x, spring.y + 2, 46, 15, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#4fd0e6';
  g.beginPath();
  g.ellipse(spring.x, spring.y, 38, 11, 0, 0, TAU);
  g.fill();
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(200,250,255,1)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 2; i++) {
    const rr = wrap(t * 9 + i * 8, 16) + 6;
    g.globalAlpha = Math.max(0, 1 - (rr - 6) / 16) * 0.7;
    g.beginPath();
    g.ellipse(spring.x, spring.y, rr, rr * 0.28, 0, 0, TAU);
    g.stroke();
  }
  g.globalAlpha = 0.5;
  g.fillStyle = 'rgba(200,250,255,.6)';
  g.beginPath();
  g.ellipse(spring.x + Math.sin(t * 1.1) * 16, spring.y - 1, 10, 2.5, 0, 0, TAU);
  g.fill();
  g.restore();
}

/** Aurora colours streaking across the frozen pond. Clipped to the ice. */
function drawPondReflection(g: G, t: number): void {
  g.save();
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx - 3, lake.ry - 3, 0, 0, TAU);
  g.clip();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 8; i++) {
    const cx = lake.x - lake.rx + wrap(i * 53 + t * 14, lake.rx * 2);
    const a = 0.22 + 0.16 * Math.sin(t * 1.6 + i * 1.3);
    g.fillStyle = `rgba(${GLOWS[i % 3]!},${a.toFixed(3)})`;
    g.beginPath();
    g.ellipse(cx, lake.y + Math.sin(t * 1.2 + i) * lake.ry * 0.25, 8 + (i % 2) * 4, lake.ry * 0.95, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Igloo lit warmly from inside: a flickering doorway glow and a soft spill on the snow. */
function drawIgloo(g: G, x: number, y: number, s: number, t: number, ph: number): void {
  igloo(g, x, y, s);
  const f = 0.5 + 0.5 * Math.sin(t * 2.3 + ph);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = `rgba(255,170,90,${(0.16 + 0.1 * f).toFixed(3)})`;
  g.beginPath();
  g.ellipse(x, y - 2 * s, 20 * s, 14 * s, 0, 0, TAU);
  g.fill();
  g.fillStyle = `rgba(255,205,120,${(0.4 + 0.25 * f).toFixed(3)})`;
  g.beginPath();
  g.ellipse(x, y - 4 * s, 9 * s, 10 * s, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,170,90,0.12)';
  g.beginPath();
  g.ellipse(x, y + 2, 30 * s, 6 * s, 0, 0, TAU);
  g.fill();
  g.restore();
}

/** Glowing crystal cluster whose shards pulse at their own rhythm. */
function crystalCluster(g: G, x: number, y: number, s: number, t: number, k: number, ph: number): void {
  const pal = PALS[k % 3]!;
  const glow = GLOWS[k % 3]!;
  const halo = 0.5 + 0.5 * Math.sin(t * 2.1 + ph);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = `rgba(${glow},${(0.1 + 0.12 * halo).toFixed(3)})`;
  g.beginPath();
  g.ellipse(x, y - 24 * s, 36 * s, 28 * s, 0, 0, TAU);
  g.fill();
  g.restore();
  for (let i = 0; i < CLUSTER_SHARDS.length; i++) {
    const [bx, tdx, th, w] = CLUSTER_SHARDS[i]!;
    const p = 0.5 + 0.5 * Math.sin(t * 2.1 + ph + i * 0.9);
    shard(g, x + bx * s, y, tdx * s, -th * s, w * s, pal, glow, p);
  }
}

/** Stargazer with a telescope on a tripod. The tube tilts up and down over time. */
function drawStargazer(g: G, x: number, y: number, t: number, k: number): void {
  person(g, x, y, t, k ? ['#7ff5e0', '#ff8adf'] : ['#b9a0ff', '#7ff5e0'], 0);
  const tx = x + 14;
  const hx = tx;
  const hy = y - 30;
  const aim = -0.95 + Math.sin(t * 0.45 + k * 2.2) * 0.4;
  g.save();
  g.strokeStyle = '#2a2a5a';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(hx, hy);
  g.lineTo(tx - 7, y);
  g.moveTo(hx, hy);
  g.lineTo(tx + 7, y);
  g.stroke();
  g.translate(hx, hy);
  g.rotate(aim);
  g.fillStyle = '#3c3f86';
  g.fillRect(-4, -4, 36, 8);
  g.fillStyle = '#9fa3ff';
  g.fillRect(-4, -5, 6, 10);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath();
  g.arc(34, 0, 3.2, 0, TAU);
  g.fill();
  g.restore();
}

/** LANDMARK: crystal shrine arch. Shards pulse in a wave along the arch, a crown keystone, and motes orbit it. */
function drawShrine(g: G, x: number, y: number, t: number): void {
  shadow(g, x, y, 118, 0.22);
  g.save();
  g.translate(x, y);
  // ice plinth
  g.fillStyle = '#c9c4f2';
  g.beginPath();
  g.ellipse(0, 0, 116, 15, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#e6e2ff';
  g.beginPath();
  g.ellipse(0, -3, 108, 10, 0, 0, TAU);
  g.fill();
  // soft pink halo behind the arch
  const beat = 0.5 + 0.5 * Math.sin(t * 1.6);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = `rgba(${PINK},${(0.07 + 0.06 * beat).toFixed(3)})`;
  g.beginPath();
  g.ellipse(0, -100, 160, 135, 0, 0, TAU);
  g.fill();
  g.restore();
  // arch: eleven shards from one side to the other over the top; the pulse travels along it
  for (let k = 0; k <= 10; k++) {
    const th = Math.PI + (k / 10) * Math.PI;
    const len = 40 + 34 * Math.sin((k / 10) * Math.PI);
    const p = 0.5 + 0.5 * Math.sin(t * 3.2 - k * 0.6);
    shard(g, Math.cos(th) * 88, -20 + Math.sin(th) * 96, Math.cos(th) * len, Math.sin(th) * len, 7, PALS[k % 3]!, GLOWS[k % 3]!, p);
  }
  // two pillars that meet the arch ends
  shard(g, -88, 2, 0, -72, 11, PAL_PINK, PINK, 0.5 + 0.5 * Math.sin(t * 2));
  shard(g, 88, 2, 0, -72, 11, PAL_PINK, PINK, 0.5 + 0.5 * Math.sin(t * 2 + 1));
  // crown keystone: a diamond made of two shards
  const kp = 0.5 + 0.5 * Math.sin(t * 3.2 - 3.4);
  shard(g, 0, -124, 0, -26, 9, PAL_PINK, PINK, kp);
  shard(g, 0, -124, 0, 26, 9, PAL_PINK, PINK, kp);
  flag(g, 0, -190, t, '#ff8adf', 34);
  // orbiting light motes, two rings in opposite directions
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 10; k++) {
    const a = t * 0.7 + (k / 10) * TAU;
    const mx = Math.cos(a) * 136;
    const my = -100 + Math.sin(a) * 66;
    g.fillStyle = `rgba(${GLOWS[k % 3]!},0.28)`;
    g.beginPath();
    g.arc(mx, my, 6, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.arc(mx, my, 2, 0, TAU);
    g.fill();
  }
  for (let k = 0; k < 6; k++) {
    const a = -t * 1.1 + (k / 6) * TAU + 0.4;
    const mx = Math.cos(a) * 96;
    const my = -100 + Math.sin(a) * 46;
    g.fillStyle = `rgba(${GLOWS[(k + 1) % 3]!},0.32)`;
    g.beginPath();
    g.arc(mx, my, 4.5, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.arc(mx, my, 1.5, 0, TAU);
    g.fill();
  }
  g.restore();
  g.restore();
}

const scene: TownScene = {
  sky: ['#0d1440', '#2a2a7a', '#5a4a9a'],
  mountains: { far: ['#2a2f63', '#1d2250'], mid: ['#33397a', '#252a60'], cap: '#d9dcf5' },
  ground: ['#b9b4e8', '#8a86c8'],
  road: { edge: '#5b5a8f', fill: '#716dab', dash: '#a8a4dc' },
  celestial: 'moon',
  snow: 0.3,

  init(api: TownApi) {
    const r = api.rnd;
    // big features first, so the scatter of small props avoids them
    const sp = api.place(120, 1300, 1720, HORIZON + 100, WH - 90);
    shrine = { x: sp.x, y: sp.y + 70 };
    lake = { ...api.place(130, 150, 650, HORIZON + 70, WH - 40), rx: 130, ry: 38 };
    spring = api.place(60, 700, 1000, HORIZON + 90, WH - 70);
    hill = api.place(100, 1000, 1250, HORIZON + 80, WH - 50);
    stargazers = [
      { x: hill.x - 34, y: hill.y - 50, k: 0 },
      { x: hill.x + 34, y: hill.y - 46, k: 1 },
    ];

    stars = Array.from({ length: 110 }, () => ({ x: r.next() * TW, y: -90 + r.next() * 290, r: 0.6 + r.next() * 1.1, ph: r.next() * TAU }));
    igloos = api.scatter(5, 110, HORIZON + 50, WH - 20).map((p) => ({ ...p, s: 0.8 + r.next() * 0.3, ph: r.next() * TAU }));
    clusters = api.scatter(9, 80, HORIZON + 40, WH - 16).map((p, k) => ({ ...p, s: 0.8 + r.next() * 0.5, k, ph: r.next() * TAU }));
    trees = api.scatter(60, 34, HORIZON + 18, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    rocks = api.scatter(8, 60).map((p) => ({ ...p, s: 0.6 + r.next() * 0.5 }));
    drifts = Array.from({ length: 12 }, () => ({ x: r.next() * TW, y: HORIZON + 30 + r.next() * (WH - HORIZON - 40), rx: 60 + r.next() * 90 }));
    glints = Array.from({ length: 26 }, () => ({ x: r.next() * TW, y: HORIZON + 30 + r.next() * (WH - HORIZON - 40) }));

    // lanterns beside the road, between every fourth pair of nodes
    lanterns = [];
    for (let k = 2; k < api.nodes.length - 1; k += 4) {
      const a = api.nodes[k]!;
      const b = api.nodes[k + 1]!;
      lanterns.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 });
    }
    // three arctic foxes on different lanes
    foxes = [
      { y: WH - 14, speed: 95, off: 0 },
      { y: WH - 52, speed: 70, off: 420 },
      { y: 400, speed: 55, off: 900 },
    ];
    // owls drifting across the sky
    owls = [
      { y: 70, speed: 34, off: 0, ph: 0 },
      { y: 120, speed: 52, off: 500, ph: 2 },
      { y: 45, speed: 26, off: 900, ph: 4 },
    ];
  },

  update(_t, dt, api) {
    // steam rising from the hot spring
    if (every(steamTimer, dt, 0.14)) {
      api.emit({
        x: spring.x + (Math.random() - 0.5) * 26,
        y: spring.y - 2,
        vx: 3 + api.wind * 8 + (Math.random() - 0.5) * 6,
        vy: -16 - Math.random() * 8,
        max: 2.6 + Math.random(),
        r: 4 + Math.random() * 3,
        grow: 6,
        color: '225,240,255',
        g: -3,
        kind: 'smoke',
      });
    }
    // fireflies: glow motes drifting over the snow
    if (every(flyTimer, dt, 0.2)) {
      api.emit({
        x: Math.random() * TW,
        y: HORIZON + 30 + Math.random() * (WH - HORIZON - 60),
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 8,
        max: 3.5 + Math.random() * 2,
        r: 1.2 + Math.random() * 0.9,
        grow: -0.2,
        color: GLOWS[Math.floor(Math.random() * 3)]!,
        g: -2,
        kind: 'glow',
      });
    }
    // sparks drifting off the orbiting motes of the shrine
    if (every(sparkTimer, dt, 0.25)) {
      const a = Math.random() * TAU;
      api.emit({
        x: shrine.x + Math.cos(a) * 136,
        y: shrine.y - 100 + Math.sin(a) * 66,
        vx: -Math.cos(a) * 12,
        vy: -10,
        max: 1.1 + Math.random() * 0.5,
        r: 1.8,
        grow: -1,
        color: GLOWS[Math.floor(Math.random() * 3)]!,
        g: 10,
        kind: 'glow',
      });
    }
  },

  drawSky(g, t) {
    drawStars(g, t);
    drawAurora(g, t);
    for (let i = 0; i < 3; i++) {
      const x = wrap(i * 560 + t * (5 + i * 2), TW + 600) - 300;
      cloud(g, x, 48 + i * 42, 0.8 + (i % 2) * 0.3, 'rgba(150,140,230,.22)');
    }
    for (const o of owls) {
      const x = wrap(t * o.speed + o.off, TW + 500) - 250;
      drawOwl(g, x, o.y + Math.sin(t * 0.9 + o.ph) * 14, t, o.ph);
    }
    for (let k = 0; k < 2; k++) drawShootingStar(g, t, k);
  },

  drawGround(g, t) {
    // snow drifts
    g.fillStyle = 'rgba(230,226,255,.22)';
    for (const d of drifts) {
      g.beginPath();
      g.ellipse(d.x, d.y, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    drawSpring(g, t);
    // frozen pond, reflecting the aurora
    pond(g, lake.x, lake.y, lake.rx, lake.ry, t, ['#c7d2ff', '#6f7fd6']);
    drawPondReflection(g, t);
    // stargazer hill
    g.fillStyle = '#d9d6ff';
    g.beginPath();
    g.ellipse(hill.x, hill.y + 3, 112, 56, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#f2f0ff';
    g.beginPath();
    g.ellipse(hill.x - 8, hill.y + 3, 84, 42, 0, Math.PI, 0);
    g.fill();
    // pink glow pooled under the shrine, and under each crystal cluster
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(${PINK},${(0.1 + 0.08 * (0.5 + 0.5 * Math.sin(t * 1.6))).toFixed(3)})`;
    g.beginPath();
    g.ellipse(shrine.x, shrine.y + 2, 150, 22, 0, 0, TAU);
    g.fill();
    for (const c of clusters) {
      const p = 0.5 + 0.5 * Math.sin(t * 2.1 + c.ph);
      g.fillStyle = `rgba(${GLOWS[c.k % 3]!},${(0.08 + 0.08 * p).toFixed(3)})`;
      g.beginPath();
      g.ellipse(c.x, c.y + 2, 34 * c.s, 9 * c.s, 0, 0, TAU);
      g.fill();
    }
    g.restore();
    // ice glints
    for (let i = 0; i < glints.length; i++) {
      const p = glints[i]!;
      sparkle(g, p.x, p.y, 2.2, Math.max(0, Math.sin(t * 1.8 + i * 1.9)) * 0.9, '200,240,255');
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sway = api.wind * 0.05;
    for (const p of trees) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.2 + p.ph) * 0.03, ['#2e6e7e', '#1c4a5e', '#c9d7ff']) });
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rock(g, p.x, p.y, p.s, '#6c6aa0') });
    for (const p of igloos) out.push({ y: p.y, draw: (g) => drawIgloo(g, p.x, p.y, p.s, t, p.ph) });
    for (const p of clusters) out.push({ y: p.y, draw: (g) => crystalCluster(g, p.x, p.y, p.s, t, p.k, p.ph) });
    for (const [i, p] of lanterns.entries()) out.push({ y: p.y, draw: (g) => lantern(g, p.x, p.y, t, i) });
    // rocks around the hot spring
    for (const [dx, dy, s] of [
      [-46, 4, 0.7],
      [44, 6, 0.6],
      [-20, 12, 0.5],
      [22, 14, 0.7],
    ] as [number, number, number][]) {
      const y = spring.y + dy;
      out.push({ y, draw: (g) => rock(g, spring.x + dx, y, s) });
    }
    for (const st of stargazers) out.push({ y: st.y, draw: (g) => drawStargazer(g, st.x, st.y, t, st.k) });
    // skater gliding on the pond
    const sa = t * 0.5;
    const sx = lake.x + Math.cos(sa) * lake.rx * 0.6;
    const sy = lake.y + Math.sin(sa) * lake.ry * 0.6;
    out.push({ y: sy, draw: (g) => person(g, sx, sy, t, ['#ff8adf', '#7ff5e0'], Math.cos(sa) * 0.2) });
    // arctic foxes, bounding
    for (const f of foxes) {
      const fx = wrap(t * f.speed + f.off, TW + 400) - 200;
      out.push({ y: f.y, draw: (g) => fox(g, fx, f.y, t, 1, '#ffffff') });
    }
    out.push({ y: shrine.y, draw: (g) => drawShrine(g, shrine.x, shrine.y, t) });
    return out;
  },
};

export default scene;
