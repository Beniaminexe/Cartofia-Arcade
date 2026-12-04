const offlineCache = 'cartofia-offline-v1';
const offlinePage = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(offlineCache);
    await cache.add(new Request(offlinePage, { cache: 'reload' }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('cartofia-offline-') && key !== offlineCache)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(?:api|ws)(?:\/|$)/.test(url.pathname)) return;

  event.respondWith((async () => {
    try {
      return await fetch(request, { cache: 'no-store' });
    } catch {
      const cache = await caches.open(offlineCache);
      return await cache.match(offlinePage) || Response.error();
    }
  })());
});
