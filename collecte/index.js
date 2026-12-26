import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { db, remplacer, aujourdhui, promosEnCours, droits } from '../serveur/db.js';
import { config } from '../serveur/config.js';
import { envoyer } from '../serveur/mail.js';
import { lecteurs } from './sources.js';
import { controler, contient, meilleures } from './regles.js';

export async function collecter(sources) {
  sources ??= JSON.parse(await readFile(new URL('../sources.json', import.meta.url), 'utf8'));
  const jour = aujourdhui(), noter = db.prepare('INSERT INTO journal(source,gardees,rejetees,erreur) VALUES(?,?,?,?)');
  for (const s of sources.filter(s => s.autorise === true)) {
    try {
      const brut = await lecteurs[s.type](s), vu = brut.map(b => controler(b, { magasin: s.magasin, jour }));
      const bonnes = vu.filter(x => x.promo).map(x => x.promo), rejets = vu.filter(x => x.rejet);
      if (!bonnes.length) throw new Error('aucune promo valable : les anciennes sont gardées');
      remplacer(s.nom, bonnes); noter.run(s.nom, bonnes.length, rejets.length, null);
      console.log(`${s.nom} : ${bonnes.length} gardées, ${rejets.length} rejetées`);
    } catch (e) { noter.run(s.nom, 0, 0, e.message); console.error(`${s.nom} : ${e.message}`); }
  }
  db.prepare('DELETE FROM promos WHERE fin<?').run(jour);
  await alerter();
}

/** Un e-mail par membre et par relevé, avec ses nouvelles promos seulement. */
export async function alerter() {
  const l = meilleures(promosEnCours()), deja = db.prepare('SELECT 1 FROM envois WHERE membre=? AND promo=?'), noter = db.prepare('INSERT OR IGNORE INTO envois VALUES(?,?)');
  for (const m of db.prepare("SELECT * FROM membres WHERE mots<>'[]'").all()) {
    if (!droits(m).acces) continue;
    const mots = JSON.parse(m.mots), n = l.filter(p => mots.some(x => contient(p, x)) && !deja.get(m.id, p.id)).slice(0, 15);
    if (!n.length) continue;
    try {
      await envoyer(m.email, `${n.length} promo${n.length > 1 ? 's' : ''} pour toi`, n.map(p => `${p.magasin} : ${p.produit}, ${p.prix.toFixed(2).replace('.', ',')} € au lieu de ${p.normal.toFixed(2).replace('.', ',')} € (jusqu'au ${p.fin.split('-').reverse().join('/')})`).join('\n') + `\n\nChanger ou arrêter tes alertes : ${config.site}/#alertes`);
      for (const p of n) noter.run(m.id, p.id);
    } catch (e) { console.error(`Alerte non envoyée : ${e.message}`); }
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await collecter();
