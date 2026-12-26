import { readFileSync, readdirSync } from 'node:fs';
import { clair } from '../collecte/mine.js';
for (const f of readdirSync('pages')) {
  const h = readFileSync('pages/' + f, 'utf8'), b = h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, '');
  const t = clair(b.replace(/<[^>]+>/g, ' ')); console.log('X', f, h.length, 'texte', t.length, 'gratuit', (t.match(/\d\s*\+\s*\d/g) || []).length, 'moins50', (t.match(/-\s*50\s*%/g) || []).length);
  if (/foldero/.test(f)) { const l = [...new Set([...h.matchAll(/href="(\/fr\/[^"]*)"/g)].map(m => m[1]))]; console.log('X liens', l.length, l.slice(0, 60).join(' ')); }
  const i = t.search(/\d\s*\+\s*\d\s*grat/i); console.log('X texte:', t.slice(Math.max(0, i - 700), i + 900));
}
