import { allDistanceMaps } from '../../src/engine/dijkstra';
import { soloMasks, solve } from '../../src/engine/solve';
import { maskCells, maskCount } from '../../src/engine/grid';
const boards = [
  [1, 2, 3, 3, 1, 1, 2, 3, 2, 1, 2, 2, 3, 2, 1, 1],
  [2, 1, 3, 3, 1, 1, 2, 3, 3, 1, 2, 2, 3, 2, 3, 1],
  [3, 1, 2, 3, 2, 1, 1, 3, 3, 2, 1, 2, 3, 3, 2, 1],
];
for (const h of boards) for (const N of [2, 3]) for (let e = 0; e < 16; e++) {
  const board = { size: 4, hardness: h as (0 | 1 | 2 | 3)[] };
  const maps = allDistanceMaps(board);
  const solo = soloMasks(board, N, maps);
  const t = solo[e]!;
  const c = maskCount(t);
  if (c < 5 || c > 10) continue;
  if (solve(board, solo, 1, t, 3).count === 1) console.log(JSON.stringify(h), 'N', N, 'ember', e, 'melted', c, maskCells(t, 16).join(','));
}
