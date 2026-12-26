import { readFileSync } from 'node:fs';
const h = readFileSync('pages/thepromomine.be_.html', 'utf8');
const dire = s => console.log(s.replace(/\n/g, '⏎'));
const ix = [...h.matchAll(/1\s*\+\s*1 gratis/g)].map(m => m.index);
dire('NB ' + ix.length + ' scripts ' + [...h.matchAll(/<script[^>]*>/g)].map(m => m[0]).join(' ').slice(0, 1500));
for (const i of [ix[1], ix[40], ix[90]]) dire('EXTRAIT ' + h.slice(i - 1400, i + 900));
dire('SECTIONS ' + [...h.matchAll(/<(section|h1|h2)[^>]*>([^<]{0,60})/g)].map(m => m[0]).join(' ~ ').slice(0, 6000));
dire('ISLANDS ' + [...h.matchAll(/<astro-island[^>]{0,400}/g)].map(m => m[0]).join('\n').slice(0, 3000));
