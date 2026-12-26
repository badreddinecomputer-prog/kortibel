import { readFileSync } from 'node:fs';
for (const f of ['www.delhaize.be_fr_promotions.html', 'www.delhaize.be_fr_Promolandingpage.html']) try {
  const h = readFileSync('pages/' + f, 'utf8'), m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(h); if (!m) { console.log('X pas de next', f); continue; }
  const j = JSON.parse(m[1]); console.log('X ' + f + ' ' + Object.keys(j.props.pageProps));
  const vu = new Set(); const marche = (o, p, d) => { if (!o || typeof o !== 'object' || d > 14) return; if (Array.isArray(o)) { if (o.length > 3 && !vu.has(p)) { vu.add(p); console.log('X', p, o.length, JSON.stringify(o[0]).slice(0, 700)); } o.slice(0, 2).forEach(x => marche(x, p + '[]', d + 1)); } else for (const k in o) marche(o[k], p + '.' + (k.length > 60 ? k.slice(0, 60) + '…' : k), d + 1); };
  marche(j.props.pageProps, '', 0);
  const pr = [...m[1].matchAll(/"promotionType":"[^"]*"|1\+1[^"]{0,30}/g)].slice(0, 20).map(x => x[0]); console.log('X ' + pr);
} catch (e) { console.log('X', f, e.message); }
