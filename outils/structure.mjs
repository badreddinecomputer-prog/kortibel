import { readFileSync } from 'node:fs';
import { fiches, lire } from '../collecte/mine.js';
const l = fiches(readFileSync('pages/thepromomine.be_.html', 'utf8')), R = {};
for (const f of l) { const r = lire(f); if (r.rejet) { R[r.rejet] = (R[r.rejet] || 0) + 1; if (/gratuit sans|dates/.test(r.rejet)) console.log('Z|' + r.rejet + '|' + Object.values(f).join('|')); } else { const p = r.promo; console.log('P|' + [p.magasin, p.nl, p.rayon, p.mecanique, p.prix, p.normal, p.detail, p.unite, p.debut, p.fin, p.carte, f.titre].join('|')); } }
console.log('R|' + JSON.stringify(R));
