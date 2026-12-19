// Caches the app shell so the PWA opens offline, and shows notifications for new messages.
// Never touches bridge or GitHub API requests.
const CACHE = 'chat-monitor-v10';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // bridge + GitHub API go straight to the network
  // Network first, so updates you push to GitHub show up; cache as fallback when offline
  e.respondWith(
    fetch(e.request)
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'Chat Monitor', body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (d.tag !== 'test' && wins.some(w => w.visibilityState === 'visible' && w.focused)) return; // the open app already shows it
    await self.registration.showNotification(d.title || 'Chat Monitor', {
      body: d.body || '', tag: d.tag || 'chat', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png',
      timestamp: d.at || Date.now(), data: { chatId: d.chatId || null },
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const chatId = e.notification.data && e.notification.data.chatId;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.focus(); if (chatId) w.postMessage({ type: 'open', chatId }); return; }
    }
    await self.clients.openWindow('./' + (chatId ? '#c=' + encodeURIComponent(chatId) : ''));
  })());
});
