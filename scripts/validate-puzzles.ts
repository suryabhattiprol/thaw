import { allDistanceMaps } from '../src/engine/dijkstra';
import { generatePuzzle } from '../src/engine/generate';
import { maskCount, maskEq } from '../src/engine/grid';
import { meltMask } from '../src/engine/sim';
import { everyEmberNecessary, soloMasks, solve } from '../src/engine/solve';

const COUNT = Number(process.argv[2] ?? 730);
const times: number[] = [];
let relaxed = 0;
const failures: string[] = [];
const retries: number[] = [];

for (let n = 1; n <= COUNT; n++) {
  const t0 = performance.now();
  const p = generatePuzzle(n);
  times.push(performance.now() - t0);
  retries.push(p.retries);
  if (p.relaxed) relaxed++;
  const maps = allDistanceMaps(p.board);
  const solo = soloMasks(p.board, p.hours, maps);
  const s = p.board.size;
  const fail = (why: string) => failures.push(`#${n}: ${why}`);
  if (!maskEq(meltMask(p.board, p.embers, p.hours, maps), p.target)) fail('target mismatch');
  if (solve(p.board, solo, p.k, p.target, 3).count !== 1) fail('not unique');
  if (!everyEmberNecessary(solo, p.embers, p.target)) fail('ember not necessary');
  const open = p.board.hardness.filter((v) => v !== 0).length;
  const ice = (open - maskCount(p.target)) / open;
  if (ice < 0.35 || ice > 0.65) fail(`coverage ${ice.toFixed(2)}`);
  if (p.embers.some((e) => p.board.hardness[e] === 0)) fail('ember on rock');
  const h = p.board.hardness;
  const vSym = h.every((v, i) => v === h[Math.floor(i / s) * s + (s - 1 - (i % s))]);
  const hSym = h.every((v, i) => v === h[(s - 1 - Math.floor(i / s)) * s + (i % s)]);
  if (!vSym && !hSym) fail('not symmetric');
}

times.sort((a, b) => a - b);
const p95 = times[Math.floor(times.length * 0.95)]!;
const max = times[times.length - 1]!;
const avgRetry = retries.reduce((a, b) => a + b, 0) / retries.length;
console.log(
  `${COUNT - failures.length}/${COUNT} valid, unique, relaxed ${relaxed}, p50 ${times[Math.floor(times.length / 2)]!.toFixed(1)}ms, p95 ${p95.toFixed(1)}ms, max ${max.toFixed(1)}ms, avg retries ${avgRetry.toFixed(1)}`,
);
if (failures.length) console.log(failures.slice(0, 20).join('\n'));
const ok = failures.length === 0 && relaxed === 0 && p95 < 30 && max < 150;
process.exit(ok ? 0 : 1);
