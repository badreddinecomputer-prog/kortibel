import { robotsPermet } from '../collecte/sources.js';
import { writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('pages', { recursive: true });
const A = { headers: { 'user-agent': 'KortibelBot/1.0 (+https://github.com/badreddinecomputer-prog/kortibel)', 'accept-language': 'fr-BE,fr;q=0.9' }, redirect: 'follow' };
const L = process.argv.slice(2);
const R = {};
for (const url of L) {
  try {
    const u = new URL(url);
    R[u.origin] ??= await fetch(u.origin + '/robots.txt', { ...A, signal: AbortSignal.timeout(3e4) }).then(async r => [r.status, r.ok ? await r.text() : '']).catch(e => [0, String(e.cause?.code || e)]);
    const [s, t] = R[u.origin], ok = s === 200 ? robotsPermet(t, u.pathname + u.search) : s >= 400 && s < 500 && s !== 403 && s !== 429;
    if (!ok) { console.log(`NON robots(${s})`, url); continue; }
    const r = await fetch(url, { ...A, signal: AbortSignal.timeout(6e4) }), h = await r.text();
    const n = x => (h.match(x) || []).length;
    console.log(r.status, h.length, url, r.url !== url ? '=> ' + r.url : '', '|', /<title[^>]*>([^<]*)/.exec(h)?.[1]?.trim().slice(0, 70), '| 1+1:', n(/1\s*\+\s*1/g), '| next:', n(/__NEXT_DATA__|self\.__next_f/g), '| ld:', n(/application\/ld\+json/g), '| €:', n(/€/g));
    const l = [...new Set([...h.matchAll(/href="([^"#]*(?:promo|actie|bonus|folder|aanbied|korting|action|deal)[^"#]*)"/gi)].map(m => m[1]))].slice(0, 12); if (process.env.LIENS) console.log('   ', l.join('  '));
    writeFileSync('pages/' + u.host + u.pathname.replace(/\W+/g, '_') + '.html', h);
  } catch (e) { console.log('ERR', url, e.cause?.code || e.message); }
}
