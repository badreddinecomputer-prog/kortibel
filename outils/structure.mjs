import { readFileSync } from 'node:fs';
import { preparer, aujourdhui } from '../collecte/jour.js';
const r = preparer(readFileSync('pages/thepromomine.be_.html', 'utf8'), JSON.parse(readFileSync('public/promos.json')), process.env.JOUR || aujourdhui());
console.log('R|' + JSON.stringify([r.lues, r.auto, r.liste.length, r.bilan]));
for (const p of r.liste) console.log('J|' + JSON.stringify(p));
