import { config, PROD } from './config.js';
export async function envoyer(a, sujet, texte) {
  if (!config.mail.cle) {
    if (PROD) throw new Error('RESEND_API_KEY manquante');
    console.log(`\n--- E-mail pour ${a} : ${sujet}\n${texte}\n---`); return;
  }
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${config.mail.cle}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: config.mail.de, to: [a], subject: sujet, text: texte }) });
  if (!r.ok) throw new Error(`E-mail refusé (${r.status})`);
}
