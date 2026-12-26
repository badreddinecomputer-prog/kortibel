/** Petit rapport pour la relecture du matin : ce que le robot n'a pas su faire tout seul. Usage : node collecte/a-verifier.js */
import { readFile } from 'node:fs/promises';
import { norm } from './regles.js';
import { aujourdhui, valable } from './jour.js';
const lire = async f => JSON.parse(await readFile(new URL('../' + f, import.meta.url)));
const P = await lire('public/promos.json'), F = (await lire('public/fiches.json')).types, M = await lire('collecte/memoire.json'), j = aujourdhui();
const releve = P.map(p => p.releve).sort().pop(), sansFiche = p => !p.desc && !F.some(t => new RegExp(t.oui).test(norm(p.produit)) && !(t.non && new RegExp(t.non).test(norm(p.produit))));
const NL = /\b(de|het|van|met|voor|en|of|alle|geen|stuks|zonder|per|bij|soorten|keuze|gratis|verse|grote|kleine|kerst\w*|\w+(pakket|doek|middel|kaas|vlees|water|poeder|tabletten|messen|papier|schuim|saus|set|lamp|stoel|tafel|kast|bed|koek))\b/i;
const l = (t, a) => console.log(`\n${t} : ${a.length}`, a.length ? '\n- ' + a.slice(0, 25).join('\n- ') : '');
console.log(`Date : ${j}. Relevé du robot : ${releve}${releve === j ? ' (à jour)' : ' (EN RETARD)'}. ${P.length} promos, ${new Set(P.map(p => p.magasin)).size} magasins.`);
l('Promos non valables', P.filter(p => !valable(p, j)).map(p => p.id));
l('Noms restés en néerlandais, à traduire dans collecte/memoire.json', P.filter(p => p.auto && !p.nl && !M[p.produit] && NL.test(p.produit)).map(p => `${p.magasin} | ${p.produit}`));
l('Noms traduits par le dictionnaire, pas encore relus', P.filter(p => p.nl && !M[p.nl]).map(p => `${p.magasin} | ${p.nl} => ${p.produit}`));
l('Produits sans description précise', P.filter(sansFiche).map(p => p.produit));
l('Courses sans photo', P.filter(p => !p.photo && !['Maison', 'Électronique', 'Jouets'].includes(p.rayon)).map(p => p.produit));
