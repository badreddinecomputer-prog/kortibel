import { readFileSync } from 'node:fs';
import { pipeline } from '@huggingface/transformers';
for (const n of ['Xenova/opus-mt-nl-fr', 'Xenova/opus-mt-nl-en', 'Xenova/opus-mt-en-fr']) { const r = await fetch('https://huggingface.co/api/models/' + n); console.log('U|', n, r.status, r.ok ? (await r.json()).cardData?.license : ''); }
const L = readFileSync('noms.txt', 'utf8').split('\n');
const essai = async (nom, l) => { const t = await pipeline('translation', nom, { dtype: 'q8' }), o = []; for (const x of l) o.push((await t(x, { max_new_tokens: 60 }))[0].translation_text); return o; };
let fr; try { fr = await essai('Xenova/opus-mt-nl-fr', L); } catch (e) { console.log('U|', e.message.slice(0, 200)); fr = await essai('Xenova/opus-mt-en-fr', await essai('Xenova/opus-mt-nl-en', L)); }
L.forEach((n, i) => console.log('T|' + n + '|' + fr[i]));
