/**
 * Headless smoke test for one journey town scene: npx tsx scripts/smoke-town.ts <0-9>
 * Runs init, then 600 frames of update/drawSky/drawGround/actors/drawFront against a fake
 * canvas context, and reports errors, actor counts, particle rate and time per frame.
 */
import { mulberry32 } from '../src/engine/rng';
import { HORIZON, NODES_PER_TOWN, TW, WH, type ParticleInit, type Pt, type TownApi } from '../src/ui/journey/types';

const idx = Number(process.argv[2] ?? 0);
const mod = await import(`../src/ui/journey/towns/t${idx}.ts`);
const scene = mod.default;

// fake 2D context: every method is a no-op, gradients are fake, properties are settable
const grad = { addColorStop() {} };
let calls = 0;
const g: any = new Proxy(
  {},
  {
    get(target: any, k) {
      if (k in target) return target[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
      if (k === 'measureText') return () => ({ width: 10 });
      return (...args: unknown[]) => {
        calls++;
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`non-finite number passed to ctx.${String(k)}`);
      };
    },
    set(target: any, k, v) {
      target[k] = v;
      return true;
    },
  },
);

const nodes: Pt[] = Array.from({ length: NODES_PER_TOWN }, (_, k) => ({ x: 90 + (k * (TW - 180)) / (NODES_PER_TOWN - 1), y: 455 + 82 * Math.sin((idx * 20 + k) * 0.55 + 0.6) }));
const reserved: { x: number; y: number; r: number }[] = [];
const rnd = mulberry32(1234 + idx);
const dist = (x: number, y: number) => {
  let m = Infinity;
  for (let i = 0; i < nodes.length - 1; i++)
    for (let s = 0; s <= 10; s++) {
      const a = nodes[i]!;
      const b = nodes[i + 1]!;
      m = Math.min(m, Math.hypot(a.x + ((b.x - a.x) * s) / 10 - x, a.y + ((b.y - a.y) * s) / 10 - y));
    }
  return m;
};
let emitted = 0;
const api: TownApi = {
  index: idx,
  rnd,
  nodes,
  roadLength: TW * 1.1,
  wind: 0.3,
  roadAt: (d) => {
    const u = Math.max(0, Math.min(1, d / (TW * 1.1))) * (nodes.length - 1);
    const i = Math.min(nodes.length - 2, Math.floor(u));
    const a = nodes[i]!;
    const b = nodes[i + 1]!;
    const f = u - i;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: Math.atan2(b.y - a.y, b.x - a.x) };
  },
  distToRoad: dist,
  reserve: (x, y, r) => void reserved.push({ x, y, r }),
  isFree(x, y, margin = 48) {
    if (y < HORIZON + 14 || y > WH - 4 || x < 12 || x > TW - 12) return false;
    if (dist(x, y) < margin) return false;
    return !nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 50) && !reserved.some((r) => Math.hypot(r.x - x, r.y - y) < r.r);
  },
  scatter(n, minGap, yMin = HORIZON + 40, yMax = WH - 12) {
    const out: Pt[] = [];
    for (let t = 0; t < n * 60 && out.length < n; t++) {
      const x = 20 + rnd.next() * (TW - 40);
      const y = yMin + rnd.next() * (yMax - yMin);
      if (this.isFree(x, y) && !out.some((p) => Math.hypot(p.x - x, p.y - y) < minGap)) out.push({ x, y });
    }
    out.forEach((p) => reserved.push({ x: p.x, y: p.y, r: minGap * 0.5 }));
    return out.sort((a, b) => a.y - b.y);
  },
  place(r, xMin = r * 0.6, xMax = TW - r * 0.6, yMin = HORIZON + 50, yMax = WH - 30) {
    const p = { x: xMin + rnd.next() * (xMax - xMin), y: yMin + rnd.next() * (yMax - yMin) };
    reserved.push({ ...p, r });
    return p;
  },
  emit(p: ParticleInit) {
    for (const v of Object.values(p)) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('emit() got a non-finite number');
    emitted++;
  },
};

const problems: string[] = [];
for (const key of ['sky', 'mountains', 'ground', 'road', 'celestial', 'snow', 'init', 'actors'])
  if (scene[key] === undefined) problems.push(`missing field ${key}`);
const hex = /^#[0-9a-fA-F]{6}$/;
const colours = [...scene.sky, ...scene.mountains.far, ...scene.mountains.mid, scene.mountains.cap, ...scene.ground, scene.road.edge, scene.road.fill, scene.road.dash];
for (const c of colours) if (!hex.test(c)) problems.push(`colour "${c}" must be #rrggbb (the engine blends these between towns)`);

scene.init(api);
let maxActors = 0;
let minActors = Infinity;
const t0 = performance.now();
for (let f = 0; f < 600; f++) {
  const t = f / 60;
  scene.update?.(t, 1 / 60, api);
  scene.drawSky?.(g, t, api);
  scene.drawGround?.(g, t, api);
  const list = scene.actors(t, api);
  for (const d of list) {
    if (!Number.isFinite(d.y)) throw new Error('actor with non-finite y');
    d.draw(g);
  }
  scene.drawFront?.(g, t, api);
  maxActors = Math.max(maxActors, list.length);
  minActors = Math.min(minActors, list.length);
}
const ms = (performance.now() - t0) / 600;
console.log(JSON.stringify({ town: idx, actorsMin: minActors, actorsMax: maxActors, particlesPerSecond: Math.round(emitted / 10), canvasCallsPerFrame: Math.round(calls / 600), msPerFrameHeadless: +ms.toFixed(3), problems }, null, 1));
if (problems.length) process.exit(1);
