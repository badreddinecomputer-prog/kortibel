/** Règles métier : vraie remise, contrôle, tri. `prix` = ce qu'on paie en tout pour le lot. */
import { readFileSync } from 'node:fs';
const CAT = JSON.parse(readFileSync(new URL('../public/img/catalogue.json', import.meta.url)));
export const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'");
export const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Remise réelle (0 à 1) lue dans la mécanique, ou null si elle n'en dit rien. */
export function remise(mecanique) {
  const m = norm(mecanique).replace(/,/g, '.').replace(/[−–]/g, '-');
  let r;
  if ((r = /(\d+)\s*\+\s*(\d+)\s*(?:gratuit|gratis|offert)/.exec(m))) return +r[2] / (+r[1] + +r[2]);
  if ((r = /2(?:e|eme|de|nd)\b.*?-\s*(\d+)\s*%/.exec(m))) return +r[1] / 200;
  if (/2(?:e|eme|de|nd)\b.*(?:moitie prix|halve prijs)/.test(m)) return .25;
  if ((r = /-\s*(\d+)\s*%/.exec(m))) return +r[1] / 100;
  return null;
}
/** Photo du bon type de produit, ou rien : mieux vaut aucune photo qu'une photo trompeuse. */
export function photo(produit, id = '') {
  const n = norm(produit), ok = Object.keys(CAT).filter(k => new RegExp(CAT[k].oui).test(n) && !(CAT[k].non && new RegExp(CAT[k].non).test(n)));
  const l = ok.filter(k => CAT[k].oui === CAT[ok[0]].oui);
  return l[[...id].reduce((a, c) => a + c.codePointAt(0), 0) % l.length];
}
const DATE = /^\d{4}-\d{2}-\d{2}$/, RAYONS = ['Boissons', 'Alcool', 'Épicerie', 'Viande et poisson', 'Fruits et légumes', 'Frais', 'Surgelés', 'Hygiène et beauté', 'Linge et ménage', 'Maison', 'Électronique', 'Bébé et enfants', 'Animaux', 'Jouets'];
export { RAYONS };

/** Renvoie { promo } si elle est publiable, sinon { rejet: raison }. Une promo douteuse n'est jamais montrée. */
export function controler(b, { magasin, jour }) {
  const p = { ...b, magasin: b.magasin || magasin, prix: +b.prix, normal: b.normal == null ? null : +b.normal };
  if (!p.magasin || !p.produit) return { rejet: 'nom manquant' };
  if (!DATE.test(p.debut) || !DATE.test(p.fin) || p.debut > p.fin) return { rejet: 'dates manquantes ou fausses' };
  if (p.fin < jour) return { rejet: 'terminée' };
  if ((Date.parse(p.fin) - Date.parse(p.debut)) / 864e5 > 100) return { rejet: 'durée anormale' };
  if (!(p.prix > 0)) return { rejet: 'prix manquant' };
  const r = remise(p.mecanique);
  if (p.normal == null && r) p.normal = Math.round(p.prix / (1 - r) * 100) / 100;
  if (!(p.normal > p.prix)) return { rejet: 'remise inconnue' };
  const reelle = 1 - p.prix / p.normal;
  if (r != null && Math.abs(r - reelle) > .03) return { rejet: `prix et remise ne collent pas (${Math.round(r * 100)} % annoncés, ${Math.round(reelle * 100)} % calculés)` };
  if (reelle > .9) return { rejet: 'remise invraisemblable' };
  if (!RAYONS.includes(p.rayon)) p.rayon = 'Épicerie';
  if (p.quantite > 0 && ['L', 'kg'].includes(p.mesure)) p.unite = `${(p.prix / p.quantite).toFixed(2).replace('.', ',')} €/${p.mesure}`;
  delete p.quantite; delete p.mesure;
  p.id = slug(`${p.magasin}-${p.produit}-${p.detail || ''}-${p.sansfin ? '' : p.fin}`); p.releve = b.releve || jour;
  if (p.cashback) p.cashback = +p.cashback;
  delete p.photo; const ph = photo(p.produit, p.id); if (ph) p.photo = ph;
  return { promo: p };
}
export const score = p => (1 - p.prix / p.normal) * 100 - (p.conseille ? 30 : 0);
export const meilleures = l => [...l].sort((a, b) => score(b) - score(a) || a.fin.localeCompare(b.fin));
export const contient = (p, mot) => norm([p.produit, p.detail, p.magasin, p.rayon, p.mots].join(' ')).includes(norm(mot));
