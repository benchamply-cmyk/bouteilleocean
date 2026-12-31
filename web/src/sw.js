// Garde le site sur l'appareil pour écrire et jeter une bouteille sans réseau. VERSION est remplacée à chaque construction.
const CACHE = 'bouteille-ocean-VERSION';
const SHELL = ['/', '/en/', '/app.html', '/app.js', '/accueil.js', '/entree.js', '/style.css', '/cotes.txt', '/pays.txt', '/icone.svg', '/icone-192.png', '/manifest.webmanifest',
  '/polices/alegreya-sans-500.woff2', '/polices/alegreya-sans-500-italique.woff2', '/polices/alegreya-sans-700.woff2', '/polices/archivo-large-900.woff2', '/polices/shantell-sans-500.woff2', '/polices/shantell-sans-700.woff2', '/polices/im-fell-400-italique.woff2', '/polices/im-fell-sc-400.woff2', '/monde/relief-loin.bin', '/monde/lacs.txt',
  ...['atlantique.webp', 'pacifique.webp', 'houle.webp', 'soir.webp', 'plage.webp', 'droite.webp', 'pose.webp', 'vide.webp', 'ouverte.webp', 'bouchon.webp', 'rouleau.webp', 'repere.png', 'repere-ouvert.png'].map((f) => `/images/${f}`)];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname === '/api/carte') {
    // Dernière carte connue si le réseau manque. Aucune autre réponse du serveur n'est gardée.
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/api/carte', copy))); }
      return r;
    }).catch(async () => (await caches.match('/api/carte')) ?? Response.error()));
  } else if (url.pathname.startsWith('/monde/')) {
    // Relief et côtes de près : lourds, gardés dès leur premier usage, et relus ici ensuite.
    e.respondWith(caches.match(url.pathname).then((kept) => kept ?? fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy))); }
      return r;
    })));
  } else if (!url.pathname.startsWith('/api/')) {
    const key = e.request.mode === 'navigate' && url.pathname !== '/' && url.pathname !== '/en/' ? '/app.html' : url.pathname;
    e.respondWith(fetch(e.request).catch(async () => (await caches.match(key)) ?? Response.error()));
  }
});
