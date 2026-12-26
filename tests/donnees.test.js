/** Contrôle des promos juste avant la mise en ligne. Si un test échoue, l'ancienne liste reste sur le site. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valable, aujourdhui } from '../collecte/jour.js';
import { norm, photo } from '../collecte/regles.js';
const lire = f => JSON.parse(readFileSync(new URL('../public/' + f, import.meta.url)));
const P = lire('promos.json'), F = lire('fiches.json'), CAT = lire('img/catalogue.json');
test('assez de promos, dans assez de magasins', () => { assert.ok(P.length >= 60, `${P.length} promos`); assert.ok(new Set(P.map(p => p.magasin)).size >= 6); });
test('chaque promo est une vraie promo, avec des prix et des dates justes', () => { const j = aujourdhui(); for (const p of P) assert.ok(valable(p, j), JSON.stringify(p)); });
test('pas de doublon', () => { assert.equal(new Set(P.map(p => p.id)).size, P.length); });
test('photo du bon produit, ou aucune photo', () => { for (const p of P) { if (p.photo) assert.ok(CAT[p.photo], p.photo); assert.equal(p.photo, p.sansphoto ? undefined : photo(p.produit, p.id), p.produit); } });
test('une description pour chaque promo', () => { for (const p of P) assert.ok(p.desc || F.types.some(t => new RegExp(t.oui).test(norm(p.produit)) && !(t.non && new RegExp(t.non).test(norm(p.produit)))) || F.rayons[p.rayon], p.produit); });
test('aucun code ni balise dans les textes', () => { for (const p of P) assert.ok(!/[<>{}]|undefined|NaN/.test([p.produit, p.detail, p.nl, p.carte, p.unite].join(' ')), p.produit); });
