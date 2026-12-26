import { readFileSync, writeFileSync } from 'node:fs';
import { fiches, lire } from '../collecte/mine.js';
const l = fiches(readFileSync('pages/thepromomine.be_.html', 'utf8')), R = {}, N = new Set();
for (const f of l) { const r = lire(f); if (r.rejet) R[r.rejet] = (R[r.rejet] || 0) + 1; else { const p = r.promo; N.add(p.nl); console.log('P|' + [p.magasin, p.nl, p.rayon, p.mecanique, p.prix, p.normal, p.detail, p.unite, p.debut, p.fin, p.carte].join('|')); } }
console.log('R|' + JSON.stringify(R)); writeFileSync('noms.txt', [...N].join('\n'));
