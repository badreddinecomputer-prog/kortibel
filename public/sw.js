// Réseau d'abord : les prix restent à jour. Hors connexion, ou quand le réseau du magasin est trop lent, on montre la dernière version vue.
const C = 'kortibel-1', LENT = 4000;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname === '/connexion') return;
  const reseau = fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; });
  e.respondWith((async () => {
    const garde = await caches.match(e.request);
    if (!garde) return reseau;
    return Promise.race([reseau.catch(() => garde), new Promise(ok => setTimeout(() => ok(garde), LENT))]);
  })());
});
