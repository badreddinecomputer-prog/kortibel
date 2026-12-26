import { config } from './config.js';
export async function stripe(chemin, champs) {
  if (!config.stripe.cle) throw new Error('STRIPE_SECRET_KEY manquante');
  const r = await fetch(`${config.stripe.url}/v1/${chemin}`, { method: 'POST', headers: { authorization: `Bearer ${config.stripe.cle}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(champs) });
  const j = await r.json(); if (!r.ok) throw new Error(`Stripe : ${j.error?.message || r.status}`); return j;
}
