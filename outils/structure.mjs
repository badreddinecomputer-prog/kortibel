import { readFileSync } from 'node:fs';
import { fiches } from '../collecte/mine.js';
const l = fiches(readFileSync('pages/thepromomine.be_.html', 'utf8'));
for (const f of l) console.log('F|' + Object.values(f).join('|'));
