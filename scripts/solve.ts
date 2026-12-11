import { getPuzzle } from '../src/engine/generate';
import { WEEKDAYS } from '../src/engine/difficulty';
import { formatDay, puzzleNumberFor } from '../src/engine/date';
import { maskHas } from '../src/engine/grid';

const n = Number(process.argv[2] ?? puzzleNumberFor(new Date()));
const p = getPuzzle(n);
const s = p.board.size;
console.log(`THAW #${n} (${formatDay(n)}, ${WEEKDAYS[p.weekday]} ${p.label}) k=${p.k} hours=${p.hours} retries=${p.retries}${p.relaxed ? ' RELAXED' : ''}`);
console.log('legend: # rock, 1-3 ice hardness, ~ melted water, E ember');
for (let r = 0; r < s; r++) {
  let board = '';
  let times = '';
  for (let c = 0; c < s; c++) {
    const i = r * s + c;
    const h = p.board.hardness[i];
    board += h === 0 ? ' #' : p.embers.includes(i) ? ' E' : maskHas(p.target, i) ? ' ~' : ` ${h}`;
    times += h === 0 ? '  #' : p.times[i]! <= p.hours ? `${String(p.times[i]).padStart(3)}` : '  .';
  }
  console.log(`${board}     ${times}`);
}
console.log('answer (row,col 1-based):', p.embers.map((i) => `(${Math.floor(i / s) + 1},${(i % s) + 1})`).join(' '));
