/** Mise à jour du matin, sans IA et sans coût : lit la source, garde les vraies promos, écrit public/promos.json.
 *  Lancée chaque jour par .github/workflows/matin.yml. En cas de doute, elle s'arrête et l'ancienne liste reste en ligne. */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { telecharger } from './web.js';
import { fiches, lire, vraie } from './mine.js';
import { francais } from './francais.js';
import { memoriser } from './memoire-prix.js';
import { photo, slug, norm, meilleures, RAYONS } from './regles.js';
const SOURCE = 'https://thepromomine.be/', MINIMUM = 60;
export const aujourdhui = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Une promo n'est gardée que si tout se tient : dates, prix, remise annoncée. */
export function valable(p, jour) {
  const g = /(\d+)\+(\d+) grat/.exec(p.mecanique), r = 1 - p.prix / p.normal;
  return p.produit?.length > 2 && DATE.test(p.debut) && DATE.test(p.fin) && p.debut <= p.fin && p.fin >= jour && (Date.parse(p.fin) - Date.parse(p.debut)) / 864e5 <= 100
    && (Date.parse(p.debut) - Date.parse(jour)) / 864e5 <= 21 && p.prix > 0 && p.normal > p.prix && r < .9 && RAYONS.includes(p.rayon) && vraie(p.mecanique, p.prix, p.normal) && (!g || Math.abs(+g[2] / (+g[1] + +g[2]) - r) < .03);
}
/** La même promo dans deux folders qui se suivent n'est montrée qu'une fois. */
function dedoubler(l, jour) {
  const M = new Map();
  for (const p of l) {
    const k = norm(p.magasin + '|' + p.produit), q = M.get(k); if (!q) { M.set(k, p); continue; }
    const memePrix = q.mecanique === p.mecanique && Math.abs(q.prix - p.prix) < .02, suite = Date.parse(p.debut > q.debut ? p.debut : q.debut) <= Date.parse(p.debut > q.debut ? q.fin : p.fin) + 864e5;
    const actif = [q, p].filter(x => x.debut <= jour).sort((a, b) => b.fin.localeCompare(a.fin))[0] || (q.debut < p.debut ? q : p);
    M.set(k, memePrix && suite ? { ...actif, debut: q.debut < p.debut ? q.debut : p.debut, fin: q.fin > p.fin ? q.fin : p.fin } : actif);
  }
  return [...M.values()];
}
export function preparer(html, anciennes, jour) {
  const lues = fiches(html), bilan = {}, neuves = [];
  for (const f of lues) {
    const r = lire(f); if (r.rejet) { bilan[r.rejet] = (bilan[r.rejet] || 0) + 1; continue; }
    const { nl, ...p } = r.promo, t = francais(nl); p.produit = t.nom.replace(/'/g, '’');
    if (norm(nl) !== norm(t.nom)) p.nl = nl;
    p.auto = true; p.releve = jour;
    if (valable(p, jour)) neuves.push(p); else bilan['terminée ou douteuse'] = (bilan['terminée ou douteuse'] || 0) + 1;
  }
  const auto = dedoubler(neuves, jour);
  if (auto.length < MINIMUM) throw new Error(`Seulement ${auto.length} promos lues sur ${lues.length} fiches : je garde l'ancienne liste`);
  // les promos ajoutées à la main restent jusqu'à leur date de fin, sauf si le robot a la même
  const vues = new Set(auto.map(p => norm(p.magasin + '|' + p.produit))), prix = new Set(auto.map(p => `${p.magasin}|${p.prix}|${p.normal}`));
  const main = anciennes.filter(p => !p.auto && valable(p, jour) && !vues.has(norm(p.magasin + '|' + p.produit)) && !prix.has(`${p.magasin}|${p.prix}|${p.normal}`));
  const ids = new Set();
  const liste = meilleures([...auto, ...main]).map(p => {
    let id = p.auto ? slug(`${p.magasin}-${p.produit}`) : p.id; while (ids.has(id)) id += '-2'; ids.add(id);
    const q = { ...p, id }; delete q.photo; const ph = p.sansphoto ? null : photo(q.produit, id); if (ph) q.photo = ph; return q;
  });
  return { liste, bilan, lues: lues.length, auto: auto.length };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const F = new URL('../public/promos.json', import.meta.url), jour = aujourdhui();
  const html = (await telecharger(process.argv[2] || SOURCE)).toString();
  const { liste, bilan, lues, auto } = preparer(html, JSON.parse(await readFile(F)), jour);
  const FH = new URL('./historique.json', import.meta.url), H = memoriser(liste, JSON.parse(await readFile(FH, 'utf8').catch(() => '{}')), jour);
  await writeFile(FH, '{\n' + Object.entries(H).sort(([a], [b]) => a < b ? -1 : 1).map(([k, l]) => JSON.stringify(k) + ':' + JSON.stringify(l)).join(',\n') + '\n}\n');
  await writeFile(F, '[\n' + liste.map(p => JSON.stringify(p)).join(',\n') + '\n]\n');
  const n = {}; for (const p of liste) n[p.magasin] = (n[p.magasin] || 0) + 1;
  console.log(`${jour} : ${lues} fiches lues, ${auto} vraies promos du jour, ${liste.length} en ligne dans ${Object.keys(n).length} magasins`);
  console.log(Object.entries(n).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', ')); console.log('Écartées :', JSON.stringify(bilan));
}
