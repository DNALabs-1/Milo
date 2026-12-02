// Milo phone app: lets it install like an app and open instantly. Only the app's own files are cached;
// everything you see comes live from your computer through the encrypted link.
const CACHE = 'milo-shell-v1';
const SHELL = ['./', './app.js', './flow.js', './overlay.js', './app.css', './classic.css', './relay-client.js', './icon.svg', './config.js', './i18n.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {}))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  // Newest version first; the saved copy only when offline.
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); if (r.ok) caches.open(CACHE).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match('./'))));
});
