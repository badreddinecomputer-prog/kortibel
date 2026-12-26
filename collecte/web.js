/** Lecture d'une page web, poliment : on se présente, et on respecte robots.txt. */
import { readFile } from 'node:fs/promises';
const AGENT = 'KortibelBot/1.0 (+https://github.com/badreddinecomputer-prog/kortibel)';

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
export async function telecharger(url) {
  if (!/^https?:/.test(url)) return readFile(url); // fichier local
  const u = new URL(url), o = { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(6e4) };
  const rb = await fetch(u.origin + '/robots.txt', o);
  if (rb.status >= 500) throw new Error('robots.txt illisible, on réessaiera demain');
  if (rb.ok && !robotsPermet(await rb.text(), u.pathname + u.search)) throw new Error('robots.txt interdit cette page');
  const r = await fetch(url, o); if (!r.ok) throw new Error(`Page refusée (${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}

