/**
 * Town 1 · Frostford: a quiet snowy village on a sunny morning.
 * REFERENCE SCENE: the other nine towns follow this file's structure.
 * Cast: cottages with chimney smoke, a town hall landmark (clock, swinging bell, flags),
 * swaying pines, a frozen pond with two skaters leaving trails, a seal popping from an ice hole,
 * a sled hill with two sledders, penguins waddling on the road (one belly-slides), a bounding fox,
 * windmills, a campfire camp with embers, lanterns, a snowman, sparkles, clouds, a balloon, birds.
 */
import type { Drawable, Pt, TownApi, TownScene } from '../types';
import { HORIZON, TW, WH } from '../types';
import {
  TAU,
  balloon,
  burst,
  campfire,
  cloud,
  emitEmber,
  emitSmoke,
  every,
  flag,
  flock,
  fox,
  house,
  kickSnow,
  lantern,
  penguin,
  person,
  pine,
  pond,
  rock,
  shadow,
  snowman,
  sparkle,
  tent,
  windmill,
} from '../lib';

// ---------------------------------------------------------------- state filled in init()
let trees: (Pt & { s: number; ph: number })[] = [];
let houses: (Pt & { s: number; roof: string; timer: { next: number } })[] = [];
let rocks: (Pt & { s: number })[] = [];
let lanterns: Pt[] = [];
let sparkles: Pt[] = [];
let drifts: (Pt & { rx: number })[] = [];
let hall: Pt = { x: 0, y: 0 };
let lake: Pt & { rx: number; ry: number } = { x: 0, y: 0, rx: 0, ry: 0 };
let hole: Pt = { x: 0, y: 0 };
let hill: Pt = { x: 0, y: 0 };
let camp: Pt = { x: 0, y: 0 };
let mills: Pt[] = [];
let snowmanAt: Pt = { x: 0, y: 0 };
let foxLane = 0;
const skaterTrails: Pt[][] = [[], []];
const fireTimer = { next: 0 };
let sealUp = false;

const ROOFS = ['#ff7a66', '#6f9cff', '#5fc79b', '#ffb84d', '#b48cff'];

/** Skater position on the pond for skater k. */
function skater(k: number, t: number): Pt & { a: number } {
  const a = t * (k ? -0.7 : 0.55) + k * 2;
  const x = lake.x + Math.cos(a) * lake.rx * (k ? 0.45 : 0.68);
  const y = lake.y + Math.sin(a) * lake.ry * (k ? 0.4 : 0.6);
  return { x, y, a };
}

/** Sledder k on the hill: slides down the right slope, then walks back up. */
function sledder(k: number, t: number): { x: number; y: number; sliding: boolean; dir: number } {
  const cyc = 7;
  const u = ((t + k * 3.5) % cyc) / cyc;
  const top = { x: hill.x, y: hill.y - 62 };
  const foot = { x: hill.x + 120, y: hill.y + 4 };
  if (u < 0.3) {
    const v = u / 0.3;
    const e = v * v;
    return { x: top.x + (foot.x - top.x) * e, y: top.y + (foot.y - top.y) * Math.sin((e * Math.PI) / 2), sliding: true, dir: 1 };
  }
  const v = (u - 0.3) / 0.7;
  return { x: foot.x + (top.x - foot.x) * v, y: foot.y + (top.y - foot.y) * Math.sin((v * Math.PI) / 2), sliding: false, dir: -1 };
}

function drawTownHall(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  shadow(g, x, y, 95, 0.22);
  // main hall
  g.fillStyle = '#fff1db';
  g.fillRect(x - 80, y - 70, 160, 70);
  g.fillStyle = 'rgba(120,80,40,.14)';
  g.fillRect(x + 10, y - 70, 70, 70);
  g.fillStyle = '#d4574a';
  g.beginPath();
  g.moveTo(x - 92, y - 66);
  g.lineTo(x, y - 112);
  g.lineTo(x + 92, y - 66);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(x - 96, y - 64);
  g.lineTo(x, y - 116);
  g.lineTo(x + 96, y - 64);
  g.lineTo(x + 84, y - 64);
  g.lineTo(x, y - 104);
  g.lineTo(x - 84, y - 64);
  g.fill();
  // windows glow
  for (const wx of [-60, -30, 30, 60]) {
    g.fillStyle = `rgba(255,208,101,${(0.75 + Math.sin(t * 2 + wx) * 0.2).toFixed(2)})`;
    g.beginPath();
    g.roundRect(x + wx - 8, y - 52, 16, 22, 8);
    g.fill();
  }
  g.fillStyle = '#7a4e30';
  g.beginPath();
  g.roundRect(x - 12, y - 34, 24, 34, [12, 12, 0, 0]);
  g.fill();
  // clock tower
  g.fillStyle = '#f4e6cf';
  g.fillRect(x - 22, y - 168, 44, 70);
  g.fillStyle = 'rgba(120,80,40,.14)';
  g.fillRect(x, y - 168, 22, 70);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(x, y - 140, 15, 0, TAU);
  g.fill();
  g.strokeStyle = '#3d4a66';
  g.lineWidth = 2;
  g.stroke();
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y - 140);
  g.lineTo(x + Math.cos(t * 0.6 - Math.PI / 2) * 11, y - 140 + Math.sin(t * 0.6 - Math.PI / 2) * 11);
  g.moveTo(x, y - 140);
  g.lineTo(x + Math.cos(t * 0.05) * 7, y - 140 + Math.sin(t * 0.05) * 7);
  g.stroke();
  // belfry with swinging bell
  g.fillStyle = '#d4574a';
  g.beginPath();
  g.moveTo(x - 28, y - 168);
  g.lineTo(x, y - 206);
  g.lineTo(x + 28, y - 168);
  g.fill();
  g.save();
  g.translate(x, y - 186);
  g.rotate(Math.sin(t * 2.4) * 0.35);
  g.fillStyle = '#ffc93c';
  g.beginPath();
  g.moveTo(-7, 12);
  g.quadraticCurveTo(-7, 0, 0, 0);
  g.quadraticCurveTo(7, 0, 7, 12);
  g.fill();
  g.restore();
  flag(g, x, y - 204, t, '#ff5e7a', 26);
  flag(g, x - 80, y - 70, t + 1, '#6f9cff', 34);
  flag(g, x + 80, y - 70, t + 2, '#5fd19b', 34);
}

const scene: TownScene = {
  sky: ['#6cc4ff', '#aee0ff', '#e9f7ff'],
  mountains: { far: ['#b7d3ee', '#97b7da'], mid: ['#d3e6f6', '#afc9e3'], cap: '#ffffff' },
  ground: ['#f7fbff', '#dbe9f6'],
  road: { edge: '#c9ad86', fill: '#ead9bd', dash: '#fff6e6' },
  celestial: 'sun',
  snow: 0.55,

  init(api: TownApi) {
    const r = api.rnd;
    // big features first, so the scatter of small props avoids them
    // place() returns the middle of the free space: tall landmarks stand with their base below it
    const hp = api.place(110, 1300, 1720, HORIZON + 80, WH - 60);
    hall = { x: hp.x, y: hp.y + 70 };
    lake = { ...api.place(130, 600, 1100, HORIZON + 70, WH - 40), rx: 150, ry: 42 };
    hole = { x: lake.x + lake.rx * 0.55, y: lake.y + 6 };
    hill = api.place(110, 1050, 1350, HORIZON + 60, WH - 30);
    camp = api.place(70, 250, 600, HORIZON + 60, WH - 30);
    snowmanAt = api.place(30, 150, 1700);
    mills = [api.place(50, 100, 900, HORIZON + 40, HORIZON + 160), api.place(50, 900, 1700, HORIZON + 40, HORIZON + 160)];

    // a village of cottages near the start
    houses = api.scatter(7, 70, HORIZON + 40, WH - 20).map((p, i) => ({ ...p, s: 0.85 + r.next() * 0.35, roof: ROOFS[i % ROOFS.length]!, timer: { next: r.next() } }));
    rocks = api.scatter(8, 60).map((p) => ({ ...p, s: 0.6 + r.next() * 0.6 }));
    trees = api.scatter(70, 34, HORIZON + 18, WH - 6).map((p) => ({ ...p, s: 0.7 + r.next() * 0.6, ph: r.next() * TAU }));
    sparkles = Array.from({ length: 40 }, () => ({ x: r.next() * TW, y: HORIZON + 20 + r.next() * (WH - HORIZON - 30) }));
    drifts = Array.from({ length: 16 }, () => ({ x: r.next() * TW, y: HORIZON + 30 + r.next() * (WH - HORIZON - 40), rx: 60 + r.next() * 90 }));
    // lanterns beside the road, between every third pair of nodes
    lanterns = [];
    for (let k = 1; k < api.nodes.length - 1; k += 3) {
      const a = api.nodes[k]!;
      const b = api.nodes[k + 1]!;
      lanterns.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 });
    }
    // a fox lane along the bottom
    foxLane = WH - 14;
  },

  update(t, dt, api) {
    for (const h of houses) if (every(h.timer, dt, 0.35)) emitSmoke(api, h.x + 12 * h.s, h.y - 54 * h.s);
    if (every(fireTimer, dt, 0.09)) emitEmber(api, camp.x, camp.y - 12);
    // skater trails
    for (let k = 0; k < 2; k++) {
      const p = skater(k, t);
      const tr = skaterTrails[k]!;
      tr.push({ x: p.x, y: p.y });
      if (tr.length > 26) tr.shift();
    }
    // seal splash when it pops up
    const ph = (t % 6) / 6;
    const up = ph < 0.4;
    if (up && !sealUp) burst(api, hole.x, hole.y, 14, '210,240,255', 50);
    sealUp = up;
    // snow kicked by the fox and the sledders
    const fx = ((t * 95) % (TW + 400)) - 200;
    if (Math.sin(t * 9) > 0.9) kickSnow(api, fx - 14, foxLane, 1);
    for (let k = 0; k < 2; k++) {
      const s = sledder(k, t);
      if (s.sliding && Math.random() < 0.5) kickSnow(api, s.x - 10, s.y, 1);
    }
  },

  drawSky(g, t) {
    for (let i = 0; i < 5; i++) {
      const x = ((i * 420 + t * (6 + i * 2)) % (TW + 600)) - 300;
      cloud(g, x, 60 + i * 28, 0.6 + (i % 3) * 0.25);
    }
    balloon(g, TW * 0.32 + Math.sin(t * 0.07) * 260, 110, t);
    flock(g, ((t * 45) % (TW + 800)) - 400, 90, t, 5);
    flock(g, TW + 400 - ((t * 35 + 600) % (TW + 800)), 150, t + 2, 3, '#4f6a8a', -1);
  },

  drawGround(g, t) {
    // soft drifts give the snow some body
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (const d of drifts) {
      g.beginPath();
      g.ellipse(d.x, d.y, d.rx, d.rx * 0.12, 0, 0, TAU);
      g.fill();
    }
    // cloud shadows sliding across the snow
    g.fillStyle = 'rgba(80,120,170,.07)';
    for (let i = 0; i < 3; i++) {
      const x = ((i * 700 + t * 14) % (TW + 600)) - 300;
      g.beginPath();
      g.ellipse(x, HORIZON + 120 + i * 110, 180, 34, 0, 0, TAU);
      g.fill();
    }
    // frozen pond with ice hole
    pond(g, lake.x, lake.y, lake.rx, lake.ry, t);
    g.fillStyle = '#2d5f8a';
    g.beginPath();
    g.ellipse(hole.x, hole.y, 16, 6, 0, 0, TAU);
    g.fill();
    // skater trails
    g.lineCap = 'round';
    for (const tr of skaterTrails) {
      for (let i = 1; i < tr.length; i++) {
        g.strokeStyle = `rgba(255,255,255,${((i / tr.length) * 0.8).toFixed(2)})`;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(tr[i - 1]!.x, tr[i - 1]!.y + 2);
        g.lineTo(tr[i]!.x, tr[i]!.y + 2);
        g.stroke();
      }
    }
    // sled hill
    g.fillStyle = '#e3eef8';
    g.beginPath();
    g.ellipse(hill.x + 20, hill.y + 4, 150, 66, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(hill.x, hill.y + 4, 128, 66, 0, Math.PI, 0);
    g.fill();
    // twinkles on the snow
    for (let i = 0; i < sparkles.length; i++) {
      const p = sparkles[i]!;
      sparkle(g, p.x, p.y, 2.4, Math.max(0, Math.sin(t * 1.7 + i * 2.3)) * 0.9);
    }
  },

  actors(t, api) {
    const out: Drawable[] = [];
    const sway = api.wind * 0.04;
    for (const p of trees) out.push({ y: p.y, draw: (g) => pine(g, p.x, p.y, p.s, sway + Math.sin(t * 1.3 + p.ph) * 0.03) });
    for (const p of houses) out.push({ y: p.y, draw: (g) => house(g, p.x, p.y, p.s, p.roof, t) });
    for (const p of rocks) out.push({ y: p.y, draw: (g) => rock(g, p.x, p.y, p.s) });
    for (const [i, p] of lanterns.entries()) out.push({ y: p.y, draw: (g) => lantern(g, p.x, p.y, t, i) });
    for (const p of mills) out.push({ y: p.y, draw: (g) => windmill(g, p.x, p.y, t, '#ff7a66', 0.9) });
    out.push({ y: hall.y, draw: (g) => drawTownHall(g, hall.x, hall.y, t) });
    out.push({ y: snowmanAt.y, draw: (g) => snowman(g, snowmanAt.x, snowmanAt.y, t) });
    // camp: tent plus campfire
    out.push({ y: camp.y - 20, draw: (g) => tent(g, camp.x - 45, camp.y - 20, 0.9, '#ff9a5c') });
    out.push({ y: camp.y, draw: (g) => campfire(g, camp.x, camp.y, t) });
    // skaters
    for (let k = 0; k < 2; k++) {
      const p = skater(k, t);
      out.push({ y: p.y, draw: (g) => person(g, p.x, p.y, t, k ? ['#ff5e7a', '#ffd23f'] : ['#6f9cff', '#ff7a66'], Math.cos(p.a) * 0.25) });
    }
    // seal popping from the hole
    const ph = (t % 6) / 6;
    if (ph < 0.4) {
      const h = Math.sin((ph / 0.4) * Math.PI) * 20;
      out.push({
        y: hole.y + 1,
        draw: (g) => {
          g.save();
          g.beginPath();
          g.rect(hole.x - 20, hole.y - 40, 40, 40);
          g.clip();
          g.fillStyle = '#7d8ca3';
          g.beginPath();
          g.ellipse(hole.x, hole.y - h + 10, 9, 14, 0, 0, TAU);
          g.fill();
          g.fillStyle = '#1f2a3a';
          g.beginPath();
          g.arc(hole.x + 3, hole.y - h + 2, 1.6, 0, TAU);
          g.fill();
          g.restore();
        },
      });
    }
    // sledders
    for (let k = 0; k < 2; k++) {
      const s = sledder(k, t);
      out.push({
        y: s.y + 0.5,
        draw: (g) => {
          if (s.sliding) {
            g.fillStyle = '#d33a3a';
            g.fillRect(s.x - 11, s.y - 4, 22, 4);
          }
          person(g, s.x, s.y - (s.sliding ? 3 : 0), t, k ? ['#5fd19b', '#ff7a66'] : ['#ffb84d', '#6f9cff'], s.sliding ? -0.35 : 0);
        },
      });
    }
    // penguins waddling along the road edge; the last one belly-slides now and then
    for (let k = 0; k < 4; k++) {
      const slide = k === 3 && t % 10 < 2.5;
      const d = (k * 180 + t * 16 + (k === 3 ? Math.min(2.5, t % 10) * 40 : 0)) % api.roadLength;
      const p = api.roadAt(d);
      const nx = -Math.sin(p.a) * 26;
      const ny = Math.cos(p.a) * 26;
      out.push({ y: p.y + ny, draw: (g) => penguin(g, p.x + nx, p.y + ny, t, k, slide) });
    }
    // fox bounding along the bottom
    const fx = ((t * 95) % (TW + 400)) - 200;
    out.push({ y: foxLane, draw: (g) => fox(g, fx, foxLane, t, 1) });
    return out;
  },
};

export default scene;
