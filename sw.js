/* Sell U Light PWA service worker — app-shell cache, network-first for sync. */
const CACHE = 'sell-u-light-v3';
const SHELL = ['/', '/remote', '/phone', '/hud', '/donor', '/now-playing', '/mic', '/alerts', '/promo', '/topic', '/vote', '/spotlight', '/overlay', '/styles.css', '/app.js', '/remote.js', '/manifest.json', '/icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.pathname.startsWith('/api/')) return; // live sync: always network
  e.respondWith(fetch(e.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request)));
});
