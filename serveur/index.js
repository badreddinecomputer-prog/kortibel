import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, PROD } from './config.js';
import { db, promosEnCours, membre, membreParMail, droits, aujourdhui } from './db.js';
import { signer, lire, webhookValide } from './securite.js';
import { envoyer } from './mail.js';
import { stripe } from './stripe.js';
import { meilleures } from '../collecte/regles.js';
import { collecter } from '../collecte/index.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };
const PWA = '<link rel="manifest" href="/app.webmanifest"><link rel="apple-touch-icon" href="/icone-180.png"><meta name="theme-color" content="#1d35c9"><script>navigator.serviceWorker?.register("/sw.js")</script>';
class Refus extends Error { constructor(code, m) { super(m); this.code = code; } }

const corps = req => new Promise((ok, ko) => { let s = '', n = 0; req.setEncoding('utf8'); req.on('data', d => { n += d.length; if (n > 1e6) { ko(new Refus(413, 'Trop long')); req.destroy(); } else s += d; }); req.on('end', () => ok(s)); req.on('error', ko); });
const json = async req => { try { return JSON.parse(await corps(req)); } catch (e) { throw e instanceof Refus ? e : new Refus(400, 'Demande illisible'); } };
const session = req => membre(lire('session', /(?:^|; )s=([^;]+)/.exec(req.headers.cookie || '')?.[1]) || '');
const connecte = req => session(req) || (() => { throw new Refus(401, 'Connecte-toi d’abord avec ton e-mail.'); })();

const essais = new Map();
function limiter(cle, max = 5) {
  const t = Date.now(), l = (essais.get(cle) || []).filter(x => t - x < 36e5);
  if (l.length >= max) throw new Refus(429, 'Trop de demandes. Réessaie dans une heure.');
  essais.set(cle, [...l, t]); if (essais.size > 1e4) essais.clear();
}

const routes = {
  'GET /api/promos': req => {
    const tout = promosEnCours();
    const demain = aujourdhui(864e5);
    return { total: tout.length, magasins: new Set(tout.map(p => p.magasin)).size, bientot: tout.filter(p => !p.sansfin && p.fin <= demain).length, promos: droits(session(req)).acces ? tout : meilleures(tout).slice(0, config.gratuites) };
  },
  'GET /api/moi': req => { const m = session(req); return { ...droits(m), email: m?.email, mots: m ? JSON.parse(m.mots) : [] }; },
  'POST /api/essai': async req => {
    const email = String((await json(req)).email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) throw new Refus(400, 'Cet e-mail ne semble pas correct.');
    limiter('ip' + req.socket.remoteAddress, 20); limiter(email);
    const m = membreParMail(email);
    await envoyer(email, 'Ton accès à Kortibel', `Clique pour ouvrir Kortibel :\n${config.site}/connexion?jeton=${signer('lien', m.id, 18e5)}\n\nLe lien marche 30 minutes. Si tu n'as rien demandé, ignore ce message.`);
    return { message: 'Regarde tes e-mails : clique sur le lien pour ouvrir ton accès.' };
  },
  'PUT /api/alertes': async req => {
    const m = connecte(req), { mots } = await json(req);
    if (!Array.isArray(mots)) throw new Refus(400, 'Liste attendue');
    db.prepare('UPDATE membres SET mots=? WHERE id=?').run(JSON.stringify(mots.slice(0, 30).map(x => String(x).trim().slice(0, 40)).filter(Boolean)), m.id);
    return { ok: true };
  },
  'POST /api/abonnement': async req => {
    const m = connecte(req);
    if (droits(m).statut === 'abonne') throw new Refus(409, 'Tu es déjà abonné.');
    const f = { mode: 'subscription', 'line_items[0][price]': config.stripe.prix, 'line_items[0][quantity]': 1, client_reference_id: m.id, 'subscription_data[metadata][membre]': m.id, success_url: `${config.site}/#abonnement`, cancel_url: `${config.site}/#abonnement`, locale: 'auto' };
    if (m.client) f.customer = m.client; else f.customer_email = m.email;
    const finEssai = m.essai + config.essaiJours * 864e5; // les jours gratuits restants sont conservés (Stripe exige 48 h)
    if (m.essai && finEssai - Date.now() > 49 * 36e5) f['subscription_data[trial_end]'] = Math.floor(finEssai / 1000);
    return { url: (await stripe('checkout/sessions', f)).url };
  },
  'POST /api/portail': async req => {
    const m = connecte(req); if (!m.client) throw new Refus(409, 'Aucun abonnement à gérer.');
    return { url: (await stripe('billing_portal/sessions', { customer: m.client, return_url: `${config.site}/#abonnement` })).url };
  },
  'POST /api/stripe': async req => {
    const brut = await corps(req);
    if (!webhookValide(brut, req.headers['stripe-signature'], config.stripe.webhook)) throw new Refus(400, 'Signature invalide');
    const { type, data: { object: o } } = JSON.parse(brut);
    if (type.startsWith('customer.subscription.')) {
      const id = o.metadata?.membre || db.prepare('SELECT id FROM membres WHERE client=?').get(o.customer)?.id;
      if (id) db.prepare('UPDATE membres SET abo=?, client=? WHERE id=?').run(type.endsWith('deleted') ? 'canceled' : o.status, o.customer, id);
    }
    return { recu: true };
  },
  'GET /sante': () => ({ ok: true, promos: promosEnCours().length, derniers: db.prepare('SELECT quand,source,gardees,rejetees,erreur FROM journal ORDER BY id DESC LIMIT 10').all() }),
};

async function statique(chemin, res) {
  const f = normalize(chemin === '/' ? '/index.html' : chemin);
  if (f === '/promos.json') throw new Refus(404, 'Introuvable'); // la liste complète passe par /api/promos
  let b; try { b = await readFile(join(PUBLIC, f)); } catch { throw new Refus(404, 'Introuvable'); }
  if (f === '/index.html') b = b.toString().replace('data-api=""', 'data-api="/api"').replace('<!--pwa-->', PWA);
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(b);
}

export const serveur = http.createServer(async (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'same-origin'); res.setHeader('x-frame-options', 'DENY');
  try {
    const u = new URL(req.url, config.site), cle = `${req.method} ${u.pathname}`;
    if (req.method !== 'GET' && cle !== 'POST /api/stripe' && req.headers.origin !== config.site) throw new Refus(403, 'Origine refusée');
    if (cle === 'GET /connexion') {
      const m = membre(lire('lien', u.searchParams.get('jeton')) || '');
      if (!m) throw new Refus(400, 'Ce lien a expiré. Redemande un accès sur le site.');
      db.prepare('UPDATE membres SET essai=? WHERE id=? AND essai IS NULL').run(Date.now(), m.id); // un seul essai par e-mail
      return res.writeHead(302, { location: '/', 'set-cookie': `s=${signer('session', m.id, 90 * 864e5)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7776000${PROD ? '; Secure' : ''}` }).end();
    }
    if (routes[cle]) { const r = await routes[cle](req); return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(r)); }
    if (req.method !== 'GET') throw new Refus(404, 'Introuvable');
    await statique(decodeURIComponent(u.pathname), res);
  } catch (e) {
    if (!(e instanceof Refus)) console.error(e);
    if (!res.headersSent) res.writeHead(e.code >= 400 && e instanceof Refus ? e.code : 500, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ erreur: e instanceof Refus ? e.message : 'Erreur du service. Réessaie plus tard.' }));
  }
});

/** Chaque jour, une fois, dès l'heure choisie (heure belge). Rattrape un jour où le serveur était éteint à cette heure. */
let occupe = false;
export async function planifier() {
  const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', hour: '2-digit', hourCycle: 'h23' }).format(new Date()), j = aujourdhui();
  if (occupe || h < config.heureCollecte || db.prepare("SELECT valeur FROM meta WHERE cle='collecte'").get()?.valeur === j) return;
  occupe = true;
  try { await collecter(); db.prepare("INSERT OR REPLACE INTO meta VALUES('collecte',?)").run(j); } catch (e) { console.error('Collecte', e); } finally { occupe = false; }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  serveur.listen(config.port, () => console.log(`Kortibel : ${config.site}`));
  planifier(); setInterval(planifier, 6e5);
}
