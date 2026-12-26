import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
export const db = new DatabaseSync(config.base);
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS promos(id TEXT PRIMARY KEY, source TEXT NOT NULL, fin TEXT NOT NULL, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS membres(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, essai INTEGER, abo TEXT, client TEXT, mots TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS envois(membre TEXT, promo TEXT, PRIMARY KEY(membre,promo));
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY, quand TEXT DEFAULT CURRENT_TIMESTAMP, source TEXT, gardees INTEGER, rejetees INTEGER, erreur TEXT);
CREATE TABLE IF NOT EXISTS meta(cle TEXT PRIMARY KEY, valeur TEXT);`);

/** Date du jour en Belgique, AAAA-MM-JJ. */
export const aujourdhui = (plus = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Brussels' }).format(new Date(Date.now() + plus));
export const promosEnCours = () => db.prepare('SELECT json FROM promos WHERE fin>=?').all(aujourdhui()).map(r => JSON.parse(r.json));

/** Remplace les promos d'une source en une seule fois : un relevé raté ne vide rien. */
export function remplacer(source, liste) {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM promos WHERE source=?').run(source);
    const q = db.prepare('INSERT OR REPLACE INTO promos(id,source,fin,json) VALUES(?,?,?,?)');
    for (const p of liste) q.run(p.id, source, p.fin, JSON.stringify(p));
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
export const membre = id => db.prepare('SELECT * FROM membres WHERE id=?').get(id);
export function membreParMail(email) {
  db.prepare('INSERT OR IGNORE INTO membres(id,email) VALUES(?,?)').run(randomUUID(), email);
  return db.prepare('SELECT * FROM membres WHERE email=?').get(email);
}
export function droits(m) {
  if (!m) return { acces: false, statut: 'visiteur' };
  if (['active', 'trialing', 'past_due'].includes(m.abo)) return { acces: true, statut: 'abonne' };
  const jours = m.essai ? Math.ceil((m.essai + config.essaiJours * 864e5 - Date.now()) / 864e5) : 0;
  return jours > 0 ? { acces: true, statut: 'essai', jours } : { acces: false, statut: 'fini', jours: 0 };
}
