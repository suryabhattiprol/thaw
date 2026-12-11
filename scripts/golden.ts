import { writeFileSync } from 'node:fs';
import { generatePuzzle, serializePuzzle } from '../src/engine/generate';

const lines: string[] = [];
for (let n = 1; n <= 60; n++) lines.push(serializePuzzle(generatePuzzle(n)));
writeFileSync(new URL('../tests/golden.json', import.meta.url), JSON.stringify(lines, null, 0) + '\n');
console.log('wrote tests/golden.json (60 puzzles)');
