import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dos = mkdtempSync(join(tmpdir(), 'kortibel-')), recu = [];
const faux = http.createServer((q, r) => { let s = ''; q.on('data', d => s += d).on('end', () => {
  recu.push({ url: q.url, s }); const J = o => r.setHeader('content-type', 'application/json').end(JSON.stringify(o));
  if (q.url === '/robots.txt') return r.end('User-agent: *\nDisallow: /prive/');
  if (q.url.endsWith('.pdf')) return r.end('%PDF-1.4');
  if (q.url === '/v1/messages') return J({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ promos: [
    { produit: 'Café test', detail: '2 x 500 g', rayon: 'Épicerie', mecanique: '1+1 gratuit', prix: 8, normal: null, quantite: 1, mesure: 'kg', debut: '2020-01-01', fin: '2020-01-02', carte: null, mots: 'koffie' },
    { produit: 'Café futur', detail: '2 x 500 g', rayon: 'Épicerie', mecanique: '1+1 gratuit', prix: 8, normal: null, quantite: 1, mesure: 'kg', debut: J1, fin: J2, carte: null, mots: 'koffie' }] }) }] });
  J({ url: 'https://paiement.test/ok' });
}); });
const jourPlus = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), J1 = jourPlus(0), J2 = jourPlus(5);
let S, U, mod, regles, col, sec, base, FAUX, SITE;
before(async () => {
  await new Promise(r => faux.listen(0, r)); FAUX = `http://127.0.0.1:${faux.address().port}`;
  Object.assign(process.env, { DB_PATH: join(dos, 't.db'), SITE_URL: 'http://site.test', STRIPE_API: FAUX, STRIPE_SECRET_KEY: 'x', STRIPE_PRICE_ID: 'price_1', STRIPE_WEBHOOK_SECRET: 'wh', CLAUDE_API: FAUX, ANTHROPIC_API_KEY: 'x' });
  mod = await import('../serveur/index.js'); regles = await import('../collecte/regles.js'); col = await import('../collecte/index.js'); sec = await import('../serveur/securite.js'); base = await import('../serveur/db.js');
  S = mod.serveur; await new Promise(r => S.listen(0, r)); U = `http://127.0.0.1:${S.address().port}`; SITE = 'http://site.test';
  writeFileSync(join(dos, 'p.json'), JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ magasin: 'Test', produit: `Produit ${i}`, rayon: 'Frais', mecanique: '1+1 gratuit', prix: 5, normal: 10, debut: J1, fin: J2 }))));
});
after(() => { S.close(); faux.close(); });
const appel = (m, c, b, h = {}) => fetch(U + c, { method: m, redirect: 'manual', headers: { origin: SITE, 'content-type': 'application/json', ...h }, body: b && (typeof b === 'string' ? b : JSON.stringify(b)) });
let cookie;

test('la vraie remise', () => {
  for (const [m, r] of [['1+1 gratuit', .5], ['2+3 gratuits', .6], ['2+1 gratis', 1 / 3], ['2e à -50 %', .25], ['2e pack à -40 %', .2], ['2e à moitié prix', .25], ['2de aan halve prijs', .25], ['-20 % dès 12 bouteilles', .2], ['Prix promo', null]]) assert.equal(regles.remise(m), r, m);
});
test('le relevé du 26/12 passe tous les contrôles', () => {
  const l = JSON.parse(readFileSync(new URL('../public/promos.json', import.meta.url)));
  for (const p of l) { const r = regles.controler(p, { jour: '2026-12-26' }); assert.ok(r.promo, `${p.id} : ${r.rejet}`); }
});
test('une promo douteuse est rejetée', () => {
  const b = { magasin: 'A', produit: 'B', mecanique: '1+1 gratuit', prix: 5, normal: 10, debut: J1, fin: J2 }, c = x => regles.controler({ ...b, ...x }, { jour: J1 }).rejet;
  assert.equal(c({}), undefined); assert.match(c({ normal: 7 }), /collent pas/); assert.ok(c({ fin: null })); assert.ok(c({ prix: 0 })); assert.ok(c({ debut: '2020-01-01', fin: '2020-01-05' }));
});
test('la photo montre le bon produit, ou il n’y en a pas', () => {
  for (const [n, k] of [['Pâte feuilletée ou à pizza Herta', 'pate-a-pizza'], ['Croissants au beurre', 'croissants'], ['Pizza surgelée Dr. Oetker', 'pizza'], ['Four à pizza Ooni'], ['Pâte à tartiner Nutella'], ['Pâtes Barilla', 'pates-seches'],
    ['Croquettes pour chien Pedigree', 'croquettes-chien'], ['Croquettes pour chat Whiskas', 'croquettes-chat'], ['Pâtée pour chat Felix', 'patee-chat'], ['Litière pour chat', 'litiere'], ['Coussin pour chien'], ['Cordon bleu'], ['Haché de bœuf', 'hache'], ['Haché végétal'], ['Frites McCain', 'frites'], ['Frites de patate douce', 'patate-douce-frites'], ['Plateau de fromages'], ['Oranges à jus', 'oranges'], ['Lait de coco'], ['Croquettes de fromage', 'croquettes'], ['Lessive Le Chat', 'lessive-poudre'], ['Adoucissant Lenor', 'lessive-liquide'], ['Dreft vaisselle', 'liquide-vaisselle'], ['Machine à café Senseo à dosettes'],
    ['Lave-vaisselle Bosch'], ['Sèche-linge AEG'], ['HP DeskJet 2820'], ['Sac pour PC portable'], ['Coque iPhone 17'], ['Support TV mural'], ['Eau micellaire Garnier'], ['Eau de toilette Boss', 'parfum'], ['Eau minérale Spa', 'eau'], ['Lapin en chocolat'],
    ['Robot tondeuse Gardena'], ['Tondeuse à gazon Bosch'], ['Casque de vélo'], ['Capsules Nespresso'], ['Café liégeois'], ['Poulet curry'], ['Lingettes Pampers'], ['Frigo américain LG', 'frigo-americain'], ['Congélateur Beko'], ['Gaufrier Frifri', 'gaufrier'], ['Drap de bain'], ['Raclette de sol à vitres']])
    assert.equal(regles.photo(n), k, n);
  for (const p of JSON.parse(readFileSync(new URL('../public/promos.json', import.meta.url)))) assert.equal(p.photo, regles.photo(p.produit, p.id), p.produit);
});
test('chaque promo a une description de son type, courte et sans prix', () => {
  const F = JSON.parse(readFileSync(new URL('../public/fiches.json', import.meta.url)));
  for (const r of regles.RAYONS) assert.ok(F.rayons[r]?.every(x => x.length > 5), r);
  for (const t of F.types) { new RegExp(t.oui); assert.ok(t.texte.length > 10 && t.texte.length < 170 && t.astuce.length < 210 && !/€/.test(t.texte + t.astuce), t.oui); }
  for (const [n, x] of [['Tablettes lave-vaisselle Sun', 'lave-vaisselle'], ['Table haute pliante', 'Table'], ['Eau minérale Spa', 'Eau']]) assert.ok(F.types.find(t => new RegExp(t.oui).test(regles.norm(n)) && !(t.non && new RegExp(t.non).test(regles.norm(n)))).texte.includes(x), n);
  for (const p of JSON.parse(readFileSync(new URL('../public/promos.json', import.meta.url)))) assert.ok(p.desc || F.types.some(t => new RegExp(t.oui).test(regles.norm(p.produit)) && !(t.non && new RegExp(t.non).test(regles.norm(p.produit)))), p.produit);
});
test('robots.txt est respecté', async () => {
  const { robotsPermet } = await import('../collecte/sources.js'), t = 'User-agent: *\nDisallow: /a/\nAllow: /a/b';
  assert.equal(robotsPermet(t, '/a/x'), false); assert.equal(robotsPermet(t, '/a/b'), true); assert.equal(robotsPermet('User-agent: KortibelBot\nDisallow: /', '/x'), false);
});
test('collecte : folder lu, périmé écarté, source non autorisée ignorée, échec sans perte', async () => {
  await col.collecter([{ nom: 'f', type: 'json', url: join(dos, 'p.json'), autorise: true }, { nom: 'pdf', type: 'folder', magasin: 'Test', url: FAUX + '/f.pdf', autorise: true }, { nom: 'non', type: 'folder', magasin: 'X', url: FAUX + '/non.pdf' }, { nom: 'prive', type: 'folder', magasin: 'X', url: FAUX + '/prive/f.pdf', autorise: true }]);
  assert.equal(base.promosEnCours().length, 21);
  const cafe = base.promosEnCours().find(p => p.produit === 'Café futur'); assert.equal(cafe.normal, 16); assert.equal(cafe.unite, '8,00 €/kg');
  assert.ok(!recu.some(x => /non\.pdf|prive\/f/.test(x.url)));
  await col.collecter([{ nom: 'f', type: 'json', url: join(dos, 'absent.json'), autorise: true }]);
  assert.equal(base.promosEnCours().length, 21);
});
test('flux partenaire : photo exacte et lien, sans doublon le lendemain', async () => {
  const f = join(dos, 'flux.csv');
  writeFileSync(f, ['product_name,search_price,product_price_old,merchant_image_url,aw_deep_link,in_stock',
    '"Télé Test 55"" OLED, noire",499.00,"1,099.00",https://img.test/tele.jpg,https://www.awin1.com/x,1', 'Télé trop peu,95,100,https://img.test/a.jpg,https://a.test,1', 'Télé épuisée,50,100,https://img.test/b.jpg,https://b.test,0', 'Télé image douteuse,50,100,javascript:x,http://c.test,1'].join('\n'));
  const l = await (await import('../collecte/sources.js')).lecteurs.flux({ url: f, magasin: 'Test' });
  assert.deepEqual(l.map(p => p.produit), ['Télé Test 55" OLED, noire', 'Télé image douteuse']);
  assert.equal(l[0].normal, 1099); assert.equal(l[0].image, 'https://img.test/tele.jpg'); assert.equal(l[1].image, undefined); assert.equal(l[1].lien, undefined);
  const a = regles.controler({ ...l[0] }, { magasin: 'Test', jour: J1 }).promo, b = regles.controler({ ...l[0], fin: J2 }, { magasin: 'Test', jour: J1 }).promo;
  assert.equal(a.id, b.id); assert.equal(a.image, 'https://img.test/tele.jpg'); assert.equal(a.photo, 'tele');
});
test('visiteur : 8 promos, et pas la liste complète', async () => {
  const r = await (await appel('GET', '/api/promos')).json(); assert.equal(r.promos.length, 8); assert.equal(r.total, 21);
  assert.equal((await appel('GET', '/promos.json')).status, 404); assert.equal((await appel('GET', '/..%2fpackage.json')).status, 404); assert.equal((await appel('GET', '/%2fpromos.json')).status, 404);
});
test('essai de 14 jours, une seule fois', async () => {
  assert.equal((await appel('POST', '/api/essai', { email: 'faux' })).status, 400);
  assert.equal((await appel('POST', '/api/essai', { email: 'a@b.be' }, { origin: 'http://pirate.test' })).status, 403);
  assert.equal((await appel('POST', '/api/essai', { email: 'a@b.be' })).status, 200);
  const m = base.membreParMail('a@b.be'); assert.equal((await appel('GET', '/connexion?jeton=' + sec.signer('session', m.id, 1e5))).status, 400);
  const r = await appel('GET', '/connexion?jeton=' + sec.signer('lien', m.id, 1e5)); assert.equal(r.status, 302); cookie = r.headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await (await appel('GET', '/api/moi', null, { cookie })).json(), { acces: true, statut: 'essai', jours: 14, email: 'a@b.be', mots: [] });
  assert.equal((await (await appel('GET', '/api/promos', null, { cookie })).json()).promos.length, 21);
  base.db.prepare('UPDATE membres SET essai=?').run(Date.now() - 15 * 864e5);
  await appel('GET', '/connexion?jeton=' + sec.signer('lien', m.id, 1e5));
  assert.equal((await (await appel('GET', '/api/moi', null, { cookie })).json()).statut, 'fini');
});
test('abonnement : paiement, activation, arrêt', async () => {
  assert.equal((await (await appel('POST', '/api/abonnement', {}, { cookie })).json()).url, 'https://paiement.test/ok');
  const m = base.membreParMail('a@b.be'), ev = (type, status) => JSON.stringify({ type, data: { object: { customer: 'cus_1', status, metadata: { membre: m.id } } } });
  const envoi = (b, k = 'wh') => { const t = Math.floor(Date.now() / 1000); return appel('POST', '/api/stripe', b, { 'stripe-signature': `t=${t},v1=${createHmac('sha256', k).update(`${t}.${b}`).digest('hex')}` }); };
  assert.equal((await envoi(ev('customer.subscription.created', 'active'), 'pirate')).status, 400);
  assert.equal((await envoi(ev('customer.subscription.created', 'active'))).status, 200);
  assert.equal((await (await appel('GET', '/api/moi', null, { cookie })).json()).statut, 'abonne');
  assert.ok((await (await appel('POST', '/api/portail', {}, { cookie })).json()).url);
  await envoi(ev('customer.subscription.deleted', 'canceled')); assert.equal((await (await appel('GET', '/api/moi', null, { cookie })).json()).acces, false);
});
test('alerte : un seul e-mail par promo', async () => {
  base.db.prepare("UPDATE membres SET abo='active'").run(); await appel('PUT', '/api/alertes', { mots: ['cafe'] }, { cookie });
  const n = () => base.db.prepare('SELECT count(*) n FROM envois').get().n; await col.alerter(); assert.equal(n(), 1); await col.alerter(); assert.equal(n(), 1);
});
