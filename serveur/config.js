const e = process.env;
export const PROD = e.NODE_ENV === 'production';
export const config = {
  port: +(e.PORT || 3000),
  site: (e.SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  secret: e.SESSION_SECRET || 'dev-seulement',
  base: e.DB_PATH || './donnees/kortibel.db',
  essaiJours: 14, gratuites: 8,
  stripe: { url: e.STRIPE_API || 'https://api.stripe.com', cle: e.STRIPE_SECRET_KEY, prix: e.STRIPE_PRICE_ID, webhook: e.STRIPE_WEBHOOK_SECRET },
  claude: { url: e.CLAUDE_API || 'https://api.anthropic.com', cle: e.ANTHROPIC_API_KEY, modele: e.CLAUDE_MODEL || 'claude-sonnet-5-6' },
  mail: { cle: e.RESEND_API_KEY, de: e.MAIL_FROM || 'Kortibel <bonjour@example.com>' },
  heureCollecte: +(e.COLLECTE_HEURE || 6),
};
if (PROD && (!e.SESSION_SECRET || e.SESSION_SECRET.length < 32)) throw new Error('SESSION_SECRET doit faire au moins 32 caractères en production.');
