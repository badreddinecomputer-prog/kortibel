/** Mémoire des prix, pages pour Google, recettes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { memoriser } from '../collecte/memoire-prix.js';
import { pages } from '../collecte/pages.js';
import { norm } from '../collecte/regles.js';
const lire = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const p = o => ({ magasin: 'Colruyt', produit: 'Chips', mecanique: '1+1 gratuit', prix: 3, normal: 6, debut: '2027-02-01', fin: '2027-02-07', rayon: 'Épicerie', ...o });
test('mémoire : rien à dire la première fois, puis la meilleure ancienne promo', () => {
  const H = {}; let a = p({ debut: '2027-01-01', fin: '2027-01-07', prix: 2.5, normal: 5 }); memoriser([a], H, '2027-01-02'); assert.equal(a.avant, undefined);
  memoriser([a], H, '2027-01-03'); assert.equal(H['colruyt-chips'].length, 1, 'pas de doublon le lendemain'); assert.equal(a.avant, undefined);
  const b = p(); memoriser([b], H, '2027-02-01'); assert.deepEqual(b.avant, [2.5, '2027-01-01']); assert.equal(H['colruyt-chips'].length, 2);
});
test('mémoire : on ne compare pas un lot de 2 avec un lot de 4, ni une promo pas commencée', () => {
  const H = { 'colruyt-chips': [['2027-01-01', '2027-01-07', 5, 10, '2+2 gratuits']] }, b = p(); memoriser([b], H, '2027-01-20'); assert.equal(b.avant, undefined); assert.equal(H['colruyt-chips'].length, 1);
});
test('mémoire : folder prolongé, la date de fin suit', () => { const H = {}; memoriser([p()], H, '2027-02-01'); memoriser([p({ fin: '2027-02-14' })], H, '2027-02-08'); assert.deepEqual(H['colruyt-chips'], [['2027-02-01', '2027-02-14', 3, 6, '1+1 gratuit']]); });
test('pages : adresse, langue, texte sûr, plan du site', () => {
  const F = pages([p({ produit: 'Chips <b>&', nl: 'chips "zout"' })], 'https://x.be/', '2027-02-02'), f = F['fr/promos-colruyt.html'];
  assert.match(f, /<html lang="fr">/); assert.ok(f.includes('Chips &lt;b&gt;&amp;') && !f.includes('<b>&')); assert.match(f, /rel="canonical" href="https:\/\/x\.be\/fr\/promos-colruyt\.html"/); assert.match(f, /hreflang="nl" href="https:\/\/x\.be\/nl\/promo-colruyt\.html"/);
  assert.match(F['nl/promo-colruyt.html'], /1\+1 gratis/); assert.match(F['nl/promo-colruyt.html'], /Chips &quot;zout&quot;/);
  assert.match(F['fr/promos-lidl.html'], /noindex/); assert.ok(!F['sitemap.xml'].includes('lidl')); assert.match(F['sitemap.xml'], /promos-colruyt/);
  for (const [n, x] of Object.entries(F)) assert.ok(!/undefined|NaN|\[object/.test(x), n);
});
test('pages : une promo finie n’y est plus', () => { assert.ok(!pages([p()], 'https://x.be/', '2027-02-08')['fr/index.html'].includes('Chips')); });
test('recettes : étapes, ingrédients et recherches valables', () => {
  const R = lire('public/recettes.json'); assert.ok(R.length >= 30); assert.equal(new Set(R.map(r => r.n)).size, R.length);
  for (const r of R) { assert.ok(r.t > 0 && r.i.length && r.e.length >= 3, r.n); for (const [n, x] of r.i) assert.ok(n && new RegExp(x), r.n); }
  const cherche = (nom, prod) => R.filter(r => r.i.some(([n, x]) => n === nom && new RegExp(x).test(norm(prod).replace(/œ/g, 'oe')))).length;
  assert.ok(cherche('Pâte feuilletée', 'Pâte feuilletée Herta')); assert.ok(cherche('Œufs', 'Œufs bio')); assert.equal(cherche('Pâtes', 'Pâte feuilletée Herta'), 0); assert.equal(cherche('Crème', 'Crème visage Nivea'), 0); assert.equal(cherche('Fromage à raclette', 'Appareil à raclette Domo'), 0); assert.equal(cherche('Croquettes', 'Croquettes pour chien'), 0);
});
