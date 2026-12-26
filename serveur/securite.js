import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
const hmac = (s, k) => createHmac('sha256', k).update(s).digest('hex');
const egal = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Jeton signé. Le but (« lien » ou « session ») empêche d'utiliser l'un pour l'autre. */
export const signer = (but, id, ms) => { const c = `${id}.${Date.now() + ms}`; return `${c}.${hmac(but + c, config.secret)}`; };
export function lire(but, jeton) {
  const [id, exp, sig] = String(jeton || '').split('.');
  return sig && egal(sig, hmac(`${but}${id}.${exp}`, config.secret)) && +exp > Date.now() ? id : null;
}
export function webhookValide(corps, entete, secret, maintenant = Date.now()) {
  const p = String(entete || '').split(',').map(x => x.split('='));
  const t = p.find(x => x[0] === 't')?.[1];
  if (!secret || !t || Math.abs(maintenant / 1000 - +t) > 300) return false;
  const bon = hmac(`${t}.${corps}`, secret);
  return p.some(([k, v]) => k === 'v1' && egal(v || '', bon));
}
