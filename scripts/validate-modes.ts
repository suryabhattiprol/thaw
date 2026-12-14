import { allDistanceMaps } from '../src/engine/dijkstra';
import { generateEndless, generateLevel, type Puzzle } from '../src/engine/generate';
import { maskCount } from '../src/engine/grid';
import { everyEmberNecessary, soloMasks, solve } from '../src/engine/solve';

function check(p: Puzzle): string | null {
  const maps = allDistanceMaps(p.board);
  const solo = soloMasks(p.board, p.hours, maps);
  if (solve(p.board, solo, p.k, p.target, 3).count !== 1) return 'not unique';
  if (!everyEmberNecessary(solo, p.embers, p.target)) return 'ember not necessary';
  return null;
}

let fail = 0;
let lmax = 0;
let relaxed = 0;
const rows: string[] = [];
for (let L = 1; L <= 200; L++) {
  const t0 = performance.now();
  const p = generateLevel(L);
  const ms = performance.now() - t0;
  lmax = Math.max(lmax, ms);
  const err = check(p);
  if (err) fail++;
  if (p.relaxed) relaxed++;
  const open = p.board.hardness.filter((h) => h !== 0).length;
  if (L % 20 === 1 || L % 20 === 0 || err || p.relaxed) rows.push(`L${L}: ${p.board.size}x${p.board.size} k${p.k} h${p.hours} melted ${maskCount(p.target)}/${open} retries ${p.retries}${p.relaxed ? ' RELAXED' : ''} ${ms.toFixed(1)}ms ${err ?? ''}`);
}
let efail = 0;
let erelax = 0;
let emax = 0;
for (const seed of [1, 42, 9999, 123456, 777]) {
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    const p = generateEndless(seed, i);
    emax = Math.max(emax, performance.now() - t0);
    if (check(p)) efail++;
    if (p.relaxed) erelax++;
  }
}
console.log(rows.join('\n'));
console.log(`levels: ${200 - fail}/200 unique, relaxed ${relaxed}, max ${lmax.toFixed(1)}ms; endless: ${150 - efail}/150 unique, relaxed ${erelax}, max ${emax.toFixed(1)}ms`);
process.exit(fail || efail ? 1 : 0);
