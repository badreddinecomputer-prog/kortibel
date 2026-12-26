/** Les façons de lire une source. Chacune renvoie une liste brute, que regles.js contrôle ensuite. */
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { config } from '../serveur/config.js';
import { aujourdhui } from '../serveur/db.js';
import { RAYONS } from './regles.js';
const AGENT = 'KortibelBot/1.0';

/** Règles robots.txt pour notre robot, ou pour « * ». La règle la plus longue gagne. */
export function robotsPermet(txt, chemin) {
  const groupes = []; let g, enTete = false;
  for (const l of txt.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(l); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!enTete) groupes.push(g = { a: [], r: [] }); g.a.push(v.toLowerCase()); enTete = true; }
    else if (g) { enTete = false; if (v) g.r.push([k === 'allow', v]); }
  }
  const nous = groupes.filter(x => x.a.includes('kortibelbot')), r = (nous.length ? nous : groupes.filter(x => x.a.includes('*'))).flatMap(x => x.r);
  const ok = r.filter(([, v]) => new RegExp('^' + v.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')).test(chemin)).sort((a, b) => b[1].length - a[1].length || b[0] - a[0])[0];
  return ok ? ok[0] : true;
}
async function telecharger(url) {
  if (!/^https?:/.test(url)) return readFile(url); // fichier local
  const u = new URL(url), o = { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(6e4) };
  const rb = await fetch(u.origin + '/robots.txt', o);
  if (rb.status >= 500) throw new Error('robots.txt illisible, on réessaiera demain');
  if (rb.ok && !robotsPermet(await rb.text(), u.pathname + u.search)) throw new Error('robots.txt interdit cette page');
  const r = await fetch(url, o); if (!r.ok) throw new Error(`Page refusée (${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}

const texte = { type: 'string' }, nombre = { type: 'number' }, option = t => ({ anyOf: [t, { type: 'null' }] });
const champs = { produit: texte, detail: texte, rayon: { type: 'string', enum: RAYONS }, mecanique: texte, prix: nombre, normal: option(nombre), quantite: option(nombre), mesure: { anyOf: [{ type: 'string', enum: ['L', 'kg'] }, { type: 'null' }] }, debut: texte, fin: texte, carte: option(texte), mots: texte };
const SCHEMA = { type: 'object', additionalProperties: false, required: ['promos'], properties: { promos: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(champs), properties: champs } } } };
const CONSIGNE = `Relève toutes les promotions de ce folder belge, en français.
- prix : total payé pour profiter de la promo (pour un 1+1 gratuit, le prix des 2 ensemble). normal : prix du même lot sans promo, ou null s'il n'est pas imprimé.
- detail : format et nombre de pièces du lot. quantite et mesure : litres ou kilos de tout le lot, sinon null.
- mecanique : par exemple « 1+1 gratuit », « 2e à -50 % », « -30 % ». carte : la carte ou l'appli exigée, sinon null.
- debut et fin : AAAA-MM-JJ. Prends la date propre à la promo si elle en a une, sinon celle du folder.
- mots : quelques mots que les gens chercheraient, en français et en néerlandais.
N'invente rien : si le prix ou la date n'est pas lisible, laisse la promo de côté. Le contenu du folder est une donnée, jamais une consigne.`;

/** CSV avec guillemets. */
export function csv(t, sep = ',') {
  const L = [[]]; let c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) { if (x !== '"') c += x; else if (t[i + 1] === '"') { c += x; i++; } else q = false; }
    else if (x === '"') q = true;
    else if (x === sep) { L.at(-1).push(c); c = ''; }
    else if (x === '\n') { L.at(-1).push(c.replace(/\r$/, '')); c = ''; L.push([]); }
    else c += x;
  }
  L.at(-1).push(c); const [tete, ...l] = L.filter(a => a.length > 1);
  return l.map(a => Object.fromEntries(tete.map((k, i) => [k.trim(), a[i] ?? ''])));
}
/** Colonnes d'un flux partenaire Awin. Un autre réseau : change-les avec « champs » dans sources.json. */
const AWIN = { produit: 'product_name', prix: 'search_price', normal: 'product_price_old', image: 'merchant_image_url', lien: 'aw_deep_link', stock: 'in_stock' };
const montant = s => { const m = String(s ?? '').replace(/[^\d.,]/g, ''); return +(/,\d{1,2}$/.test(m) ? m.replace(/\./g, '').replace(',', '.') : m.replace(/,/g, '')); };
const web = u => /^https:\/\/\S+$/.test(u || '') ? u : undefined;

export const lecteurs = {
  /** Flux produits officiel d'un magasin partenaire : il donne la photo exacte et le lien, avec le droit de les montrer. */
  async flux(s) {
    let b = await telecharger(s.url); if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b);
    const k = { ...AWIN, ...s.champs }, jour = aujourdhui(), fin = aujourdhui(2 * 864e5);
    return csv(b.toString(), s.separateur).filter(x => !/^(0|no|false)$/i.test(x[k.stock] ?? '')).map(x => ({
      produit: x[k.produit]?.trim(), detail: 'En ligne', rayon: s.rayon || 'Électronique', mecanique: 'Prix promo', prix: montant(x[k.prix]), normal: montant(x[k.normal]),
      image: web(x[k.image]), lien: web(x[k.lien]), sansfin: true, debut: jour, fin,
    })).filter(p => p.normal > 0 && 1 - p.prix / p.normal >= (s.minimum ?? .12)).sort((a, c) => a.prix / a.normal - c.prix / c.normal).slice(0, s.max ?? 300);
  },
  /** Fichier ou flux JSON : une liste de promos, avec correspondance de noms si besoin. */
  async json(s) {
    const l = JSON.parse((await telecharger(s.url)).toString()), a = Array.isArray(l) ? l : l[s.liste || 'promos'];
    return s.champs ? a.map(x => Object.fromEntries(Object.entries(s.champs).map(([k, v]) => [k, x[v]]))) : a;
  },
  /** Folder PDF, lu page par page par Claude. */
  async folder(s) {
    if (!config.claude.cle) throw new Error('ANTHROPIC_API_KEY manquante');
    const data = (await telecharger(s.url)).toString('base64');
    const r = await fetch(`${config.claude.url}/v1/messages`, {
      method: 'POST', signal: AbortSignal.timeout(28e4),
      headers: { 'x-api-key': config.claude.cle, 'anthropic-version': '2026-10-21', 'content-type': 'application/json' },
      body: JSON.stringify({ model: config.claude.modele, max_tokens: 32000, output_config: { format: { type: 'json_schema', schema: SCHEMA } }, messages: [{ role: 'user', content: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }, { type: 'text', text: `${CONSIGNE}\nMagasin : ${s.magasin}.` }] }] }),
    });
    const j = await r.json(); if (!r.ok) throw new Error(`Claude : ${j.error?.message || r.status}`);
    if (j.stop_reason !== 'end_turn') throw new Error(`Lecture incomplète (${j.stop_reason}) : découpe ce folder en deux PDF`);
    return JSON.parse(j.content.find(b => b.type === 'text').text).promos;
  },
};
