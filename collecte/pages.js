/** Pages pour les moteurs de recherche, refaites à chaque mise en ligne (donc chaque matin), en français et en néerlandais.
 *  Usage : node collecte/pages.js public   Elles lisent promos.json et l'adresse du site écrite dans index.html (link canonical). */
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { slug, score } from './regles.js';
import { aujourdhui } from './jour.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** Ces magasins gardent leur page même un jour sans vraie promo, pour que les liens ne cassent pas. */
const CONNUS = ['Albert Heijn', 'Aldi', 'Carrefour', 'Colruyt', 'Delhaize', 'Intermarché', 'Jumbo', 'Kruidvat', 'Lidl', 'OKay'];
const RNL = { 'Boissons': 'dranken', 'Alcool': 'alcohol', 'Épicerie': 'kruidenierswaren', 'Viande et poisson': 'vlees en vis', 'Fruits et légumes': 'groenten en fruit', 'Frais': 'kaas en verse producten', 'Surgelés': 'frieten en diepvries', 'Hygiène et beauté': 'verzorging en beauty', 'Linge et ménage': 'wasmiddel en schoonmaak', 'Maison': 'huis en tuin', 'Électronique': 'elektronica', 'Bébé et enfants': 'baby en kind', 'Animaux': 'hond en kat', 'Jouets': 'speelgoed' };
const libre = p => /(\d+)\+(\d+) grat/.exec(p.mecanique), moitie = p => 1 - p.prix / p.normal >= .495, pct = p => Math.round((1 - p.prix / p.normal) * 100);
const X = {
  fr: { loc: 'fr-BE', det: p => p.detail, carte: p => p.carte && p.carte[0].toUpperCase() + p.carte.slice(1), nom: p => p.produit, meca: p => libre(p) ? p.mecanique : `-${pct(p)} %`, lieu: 'au lieu de', a: d => `Jusqu’au ${d}`, d: d => `À partir du ${d}`,
    mag: m => [`promos-${slug(m)}`, `Promos ${m} de la semaine`, `chez ${m}`], ray: r => [`promos-${slug(r)}`, `Promos ${r.toLowerCase()} en Belgique`, `au rayon ${r.toLowerCase()}`],
    un: ['1-plus-1-gratuit', 'Promos 1+1 gratuit en Belgique', '1+1 gratuit'], m50: ['promos-moins-50', 'Promos à -50 % et plus en Belgique', 'à -50 % ou plus'], tout: ['index', 'Les vraies promos de Belgique, magasin par magasin', 'en Belgique'],
    n: (n, q) => n > 1 ? `${n} vraies promos ${q} aujourd’hui` : n ? `1 vraie promo ${q} aujourd’hui` : `Pas de vraie promo ${q} aujourd’hui`, intro: 'Seulement des produits offerts (1+1, 2+1, 1+2…) ou au moins -50 %. Page refaite chaque matin.', plus: n => `Voir les ${n} autres sur Kortibel`, voir: 'Voir sur Kortibel', lm: 'Par magasin', lr: 'Par rayon', lt: 'Par type de promo', maj: d => `Mis à jour le ${d}`, pied: 'Kortibel n’est lié à aucune enseigne. Le prix affiché en magasin fait foi.', acc: 'Accueil', autre: 'Nederlands', exemples: 'Par exemple :' },
  nl: { loc: 'nl-BE', det: p => (d => /\b(boules|gels|laques|masques|gélules|le|la|en|jeu)\b/.test(d.replace('online en in', '').replace('zaterdag en', '')) ? '' : d)(formatNl(p.detail)), carte: p => p.carte && (c => c[0].toUpperCase() + c.slice(1))(carteNl(p.carte)), nom: p => (n => n[0].toUpperCase() + n.slice(1))(p.nl || p.produit), meca: p => libre(p) ? p.mecanique.replace(/gratuits?/, 'gratis') : `-${pct(p)}%`, lieu: 'in plaats van', a: d => `Tot ${d}`, d: d => `Vanaf ${d}`,
    mag: m => [`promo-${slug(m)}`, `Promo’s ${m} deze week`, `bij ${m}`], ray: r => [`promo-${slug(RNL[r])}`, `Promo’s ${RNL[r]} in België`, `voor ${RNL[r]}`],
    un: ['1-plus-1-gratis', 'Promo’s 1+1 gratis in België', 'met 1+1 gratis'], m50: ['promo-min-50', 'Promo’s van -50% en meer in België', 'van -50% of meer'], tout: ['index', 'De echte promo’s van België, winkel per winkel', 'in België'],
    n: (n, q) => n > 1 ? `${n} echte promo’s ${q} vandaag` : n ? `1 echte promo ${q} vandaag` : `Vandaag geen echte promo ${q}`, intro: 'Alleen gratis producten (1+1, 2+1, 1+2…) of minstens -50%. Elke ochtend vernieuwd.', plus: n => `Bekijk de ${n} andere op Kortibel`, voir: 'Bekijk op Kortibel', lm: 'Per winkel', lr: 'Per afdeling', lt: 'Per soort promo', maj: d => `Bijgewerkt op ${d}`, pied: 'Kortibel is niet verbonden aan een winkelketen. De prijs in de winkel geldt.', acc: 'Start', autre: 'Français', exemples: 'Bijvoorbeeld:' },
};
/** Format du lot en néerlandais. S'il reste un mot français, on n'écrit que le format sans ce mot. */
const formatNl = d => String(d || '').replace(/^Le kilo/, 'per kilo').replace(/^Les 100 g/, 'per 100 g').replace(/^Ex\. :/, 'Bv.').replace('dès ce prix', 'vanaf deze prijs').replace('en magasin seulement', 'alleen in de winkel').replace('en ligne seulement', 'alleen online').replace('en hypermarché', 'in de hypermarkt').replace('En ligne et en magasin', 'online en in de winkel').replace('samedi et dimanche', 'zaterdag en zondag').replace(/pièces/g, 'stuks').replace(/pièce/g, 'stuk').replace(/ de (?=\d)/g, ' van ').replace('brossettes', 'opzetborstels').replace('magnésium', 'magnesium').replace(/ à (?=\d)/g, ' tot ').replace('serviettes', 'stuks').replace('blocs', 'blokken').replace('déodorants', 'deodorants');
const carteNl = c => String(c || '').replace('timbres', 'zegels').replace('la carte du magasin', 'de winkelkaart').replace(/^avec la carte /, 'met kaart ').replace(/^avec /, 'met ').replace('la carte ', 'kaart ');
const CSS = `:root{color-scheme:light dark;--bg:light-dark(#f5f6fa,#0d1233);--ink:light-dark(#12173a,#f3f5ff);--soft:light-dark(#4d5378,#b9c0e6);--line:light-dark(#d9dce9,#3b4479);--card:light-dark(#fff,#171e4a);--link:light-dark(#1d35c9,#b5c1ff)}*{box-sizing:border-box}@font-face{font-family:"Atkinson Hyperlegible Next";src:url(../polices/atkinson.woff2) format("woff2");font-weight:200 800;font-display:swap}body{margin:0;background:var(--bg);color:var(--ink);font:1.0625rem/1.5 "Atkinson Hyperlegible Next",Verdana,sans-serif}.w{max-width:1180px;margin:auto;padding:0 16px}header{background:var(--card);border-bottom:1px solid var(--line)}header .w{display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:64px}a{color:var(--link);font-weight:600}header a,.l a{min-height:44px;display:inline-flex;align-items:center}.logo{font-weight:800;font-size:1.4rem;text-decoration:none;color:var(--ink)}h1{font-size:clamp(1.9rem,5vw,2.8rem);line-height:1.1;margin:28px 0 8px;text-wrap:balance}h2{font-size:1.5rem;margin:34px 0 6px}.g{list-style:none;padding:0;margin:22px 0;display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))}.g li{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column}.g img{width:100%;height:auto;aspect-ratio:3/2;object-fit:cover;display:block}.c{padding:14px 16px;display:grid;gap:4px;align-content:start}.c h3{margin:0;font-size:1.15rem;line-height:1.25}.c p{margin:0}.m{background:#ffd92e;color:#12173a;font-weight:800;border-radius:8px;padding:4px 10px;justify-self:start;font-size:1.15rem}.x b{font-size:1.8rem;margin-right:8px}s,.s{color:var(--soft)}.b{display:inline-flex;align-items:center;min-height:48px;background:#1d35c9;color:#fff;border-radius:10px;padding:8px 20px;text-decoration:none;font-weight:800}.l{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:0 22px}footer{background:#12173a;color:#fff;margin-top:40px;padding:26px 0}:focus-visible{outline:4px solid #ffd92e;box-shadow:0 0 0 7px #12173a}`;

export function pages(P, base, jour, connus = CONNUS) {
  const act = P.filter(p => p.fin >= jour).sort((a, b) => (a.debut > jour) - (b.debut > jour) || score(b) - score(a) || (b.photo ? 1 : 0) - (a.photo ? 1 : 0));
  const mags = [...new Set([...act.map(p => p.magasin), ...connus])].sort((a, b) => a.localeCompare(b)), rays = Object.keys(RNL).filter(r => act.some(p => p.rayon === r));
  const S = [['tout', 0, act, ''], ['un', 0, act.filter(p => /\b1\+1 grat/.test(p.mecanique)), '#type=d'], ['m50', 0, act.filter(moitie), ''], ...mags.map(m => ['mag', m, act.filter(p => p.magasin === m), '#magasin=' + encodeURIComponent(m)]), ...rays.map(r => ['ray', r, act.filter(p => p.rayon === r), '#rayon=' + encodeURIComponent(r)])];
  const F = {}, urls = [base];
  for (const lg of ['fr', 'nl']) {
    const x = X[lg], y = X[lg === 'fr' ? 'nl' : 'fr'], au = lg === 'fr' ? 'nl' : 'fr', dt = s => new Intl.DateTimeFormat(x.loc, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(s + 'T12:00Z')), an = jour.slice(0, 4), eur = n => new Intl.NumberFormat(x.loc, { style: 'currency', currency: 'EUR' }).format(n);
    const quoi = (l, k, v) => k === 'mag' || k === 'ray' ? l[k](v) : l[k], u = f => f === 'index' ? './' : f + '.html', abs = (g, f) => `${base}${g}/${f === 'index' ? '' : f + '.html'}`;
    const lien = ([k, v]) => { const [f, t] = quoi(x, k, v); return `<li><a href="${u(f)}">${esc(k === 'mag' ? v : k === 'ray' ? (lg === 'fr' ? v : RNL[v][0].toUpperCase() + RNL[v].slice(1)) : t)}</a></li>`; };
    const plein = S.filter(s => s[2].length), nav = `<h2>${x.lm}</h2><ul class="l">${plein.filter(s => s[0] === 'mag').map(lien).join('')}</ul><h2>${x.lr}</h2><ul class="l">${plein.filter(s => s[0] === 'ray').map(lien).join('')}</ul><h2>${x.lt}</h2><ul class="l">${plein.filter(s => /un|m50/.test(s[0])).map(lien).join('')}</ul>`;
    for (const [k, v, l, h] of S) {
      const [f, titre, q] = quoi(x, k, v), [g] = quoi(y, k, v), vus = l.slice(0, 10), reste = l.length - vus.length, app = `../${h}`;
      const desc = `${x.n(l.length, q)}.${vus.length ? ` ${x.exemples} ${vus.slice(0, 2).map(p => `${x.nom(p)} ${x.meca(p)}`).join(', ')}.` : ''} ${x.maj(dt(jour))}.`;
      const fil = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Kortibel', item: base }, ...(f === 'index' ? [] : [{ '@type': 'ListItem', position: 2, name: x.tout[1], item: abs(lg, 'index') }]), { '@type': 'ListItem', position: f === 'index' ? 2 : 3, name: titre, item: abs(lg, f) }] };
      F[`${lg}/${f}.html`] = `<!DOCTYPE html>
<html lang="${lg}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titre)} (${dt(jour)} ${an}) | Kortibel</title>
<meta name="description" content="${esc(desc)}">${l.length ? '' : '<meta name="robots" content="noindex">'}
<link rel="canonical" href="${abs(lg, f)}"><link rel="alternate" hreflang="${lg}" href="${abs(lg, f)}"><link rel="alternate" hreflang="${au}" href="${abs(au, g)}"><link rel="icon" href="../icone-192.png">
<meta property="og:title" content="${esc(titre)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${base}partage.jpg">
<script type="application/ld+json">${JSON.stringify(fil).replace(/</g, '\\u003c')}</script><style>${CSS}</style></head>
<body><header><div class="w"><a class="logo" href="../">Kortibel</a><a href="../${au}/${g === 'index' ? '' : g + '.html'}" lang="${au}" hreflang="${au}">${x.autre}</a></div></header>
<main class="w"><h1>${esc(titre)}</h1><p><strong>${esc(x.n(l.length, q))}.</strong> ${esc(x.intro)}</p><p class="s">${x.maj(`${dt(jour)} ${an}`)}</p>
<ul class="g">${vus.map(p => `<li>${p.photo ? `<img src="../img/${p.photo}.webp" alt="" width="720" height="480" loading="lazy">` : ''}<div class="c"><span class="m">${esc(x.meca(p))}</span><h3>${esc(x.nom(p))}</h3><p class="s">${esc([p.magasin, x.det(p)].filter(Boolean).join(' · '))}</p><p class="x"><b>${eur(p.prix)}</b>${x.lieu} <s>${eur(p.normal)}</s></p>${p.carte ? `<p><strong>${esc(x.carte(p))}</strong></p>` : ''}<p>${p.debut > jour ? x.d(dt(p.debut)) : x.a(dt(p.fin))}</p></div></li>`).join('')}</ul>
<p><a class="b" href="${app || '../'}">${reste > 0 ? x.plus(reste) : x.voir}</a></p>${nav}</main>
<footer><div class="w">${x.pied}</div></footer></body></html>`;
      if (l.length) urls.push(abs(lg, f));
    }
  }
  F['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(u)}</loc><lastmod>${jour}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  F['404.html'] = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page introuvable | Kortibel</title><meta name="robots" content="noindex"><style>${CSS.replace('../polices/', new URL(base).pathname + 'polices/')}</style></head><body><header><div class="w"><a class="logo" href="${base}">Kortibel</a></div></header><main class="w"><h1>Cette page n’existe plus</h1><p>Les promos changent chaque jour. Les nouvelles sont sur l’accueil.</p><p lang="nl">Deze pagina bestaat niet meer. De nieuwe promo’s staan op de startpagina.</p><p><a class="b" href="${base}">Voir les promos du jour</a></p></main></body></html>`;
  F['robots.txt'] = `User-agent: *\nAllow: /\nSitemap: ${base}sitemap.xml\n`;
  return F;
}
const PWA = '<link rel="manifest" href="app.webmanifest"><link rel="apple-touch-icon" href="icone-180.png"><meta name="theme-color" content="#1d35c9"><script>navigator.serviceWorker?.register("sw.js")</script>';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const D = (process.argv[2] || 'public').replace(/\/$/, '') + '/', html = await readFile(D + 'index.html', 'utf8'), base = /<link rel="canonical" href="([^"]+)"/.exec(html)[1];
  const P = JSON.parse(await readFile(D + 'promos.json')), F = pages(P, base, aujourdhui());
  for (const lg of ['fr', 'nl']) { await rm(D + lg, { recursive: true, force: true }); await mkdir(D + lg, { recursive: true }); }
  for (const [f, x] of Object.entries(F)) await writeFile(D + f, x);
  await writeFile(D + 'index.html', html.replace('<!--pwa-->', PWA).replace('<!--pages-->', '<a href="fr/">Promos par magasin</a><a href="nl/" lang="nl">Promo’s per winkel</a>'));
  console.log(`${Object.keys(F).length - 3} pages, adresse ${base}`);
}
