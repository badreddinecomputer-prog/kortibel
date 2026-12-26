/** Mémoire des prix : chaque matin, le robot note les nouvelles promos dans historique.json. Après quelques semaines,
 *  le site peut dire « prix le plus bas vu depuis… » ou « déjà vu moins cher ». On ne compare que la même offre (même magasin,
 *  même produit, même type de promo, même prix normal à peu près) : jamais un lot de 2 avec un lot de 4. */
import { slug } from './regles.js';
const type = m => /\d\+\d+ grat/.test(m) ? m : '%';
export const cle = p => slug(`${p.magasin}-${p.nl || p.produit}`);
export function memoriser(liste, H = {}, jour) {
  for (const p of liste) {
    const k = cle(p), l = H[k] ??= []; delete p.avant;
    const meme = l.filter(([d, f, x, n, m]) => m === type(p.mecanique) && Math.abs(n / p.normal - 1) < .25);
    // une autre période, finie avant que celle-ci commence
    const avant = meme.filter(([, f]) => f < p.debut).sort((a, b) => a[2] - b[2] || b[0].localeCompare(a[0]))[0];
    if (avant) p.avant = [avant[2], avant[0]];
    if (p.debut > jour) continue; // pas encore commencée : on attend
    const deja = meme.find(([d, f, x]) => x === p.prix && d <= p.fin && f >= p.debut);
    if (deja) { if (p.fin > deja[1]) deja[1] = p.fin; } else l.push([p.debut, p.fin, p.prix, p.normal, type(p.mecanique)]);
  }
  for (const k in H) if (!H[k].length) delete H[k];
  return H;
}
