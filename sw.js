const offlineCache = 'cartofia-offline-v1';
const offlinePage = '/offline.html';
const inviteLinkPattern = /^\/arcade\/(?:cartopoly|rummy|ludo|blackjack|chess|bomber-raid)\/\?join=[A-Z0-9]{4,6}$/;
const inviteLifetime = 30 * 60 * 1000;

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

self.addEventListener('push', (event) => {
  let invite;
  try { invite = event.data?.json(); } catch { return; }
  if (invite?.kind !== 'game_invite' || !inviteLinkPattern.test(invite.link)) return;
  const expires = Date.parse(invite.created_at) + inviteLifetime;
  if (!(expires > Date.now())) return;

  event.waitUntil(self.registration.showNotification('Cartofia game invite', {
    body: `${invite.inviter} invited you to play ${invite.game_name}`,
    icon: '/assets/icons/icon-192-2919c5c0.png',
    actions: [{ action: 'join', title: 'Join' }],
    data: { link: invite.link },
  }));
});

self.addEventListener('notificationclick', (event) => {
  const link = event.notification.data?.link;
  if (!inviteLinkPattern.test(link)) return;
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL(link, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find(client => client.url === target);
    if (open) return open.focus();
    // Reuse a site tab when possible, leaving any games already open in their own tabs.
    const site = windows.find(client => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && !/^\/arcade\/[^/]+\//.test(url.pathname);
    });
    if (site) {
      try {
        const joined = await site.navigate(target);
        if (joined) return joined.focus();
      } catch { /* Open a new window if the existing tab has closed. */ }
    }
    return self.clients.openWindow(target);
  })());
});
