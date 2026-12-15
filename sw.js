/* Offline shell cache with automatic update for Ruokaskanneri */
const CACHE_NAME = 'ruokaskanneri-v0.1.0i';
const ASSET_VERSION = '20261215h';
const PRECACHE = [
  './',
  './index.html',
  './styles.css?v=' + ASSET_VERSION,
  './app.js?v=' + ASSET_VERSION,
  './manifest.webmanifest',
  './icons/icon-192-v2.png',
  './icons/icon-512-v2.png',
  './icons/apple-touch-icon-v2.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache: 'reload' bypasses the HTTP cache so new files are stored
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const stale = keys.filter((k) => k !== CACHE_NAME);
    const isUpdate = stale.length > 0;
    await Promise.all(stale.map((k) => caches.delete(k)));
    await self.clients.claim();
    if (isUpdate) {
      // Force open pages to reload so they pick up the new assets immediately.
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        try { client.navigate(client.url); } catch (_) {}
      }
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Open Food Facts API: network-first, keep a fallback copy.
  if (url.origin.includes('openfoodfacts.org')) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  const isShell = url.origin === self.location.origin && (
    req.mode === 'navigate' ||
    /\.(?:html|js|css|webmanifest)$/.test(url.pathname)
  );

  // App shell: network-first with no-store so updates appear right away.
  if (isShell) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      })
    );
    return;
  }

  // Other assets (icons, fonts): cache-first, then network.
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
