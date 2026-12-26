import { readFileSync } from 'node:fs';
const h = readFileSync('pages/thepromomine.be_.html', 'utf8');
for (const t of ['lidl-481"','carrefour-679"','ah-705"','colruyt-376"']) { const i = h.indexOf('data-track-promo="' + t), a = h.lastIndexOf('<h5', i); console.log('X' + h.slice(a, i).replace(/<svg[\s\S]*?<\/svg>/g, '')); }
