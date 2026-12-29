// Hält die App selbst auch ohne Internet bereit. Daten verwaltet Firebase getrennt davon.
const CACHE = 'aufgaben-1';
const FILES = ['./', 'index.html', 'firebase.js', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'vendor/firebase-app.js', 'vendor/firebase-auth.js', 'vendor/firebase-firestore.js', 'vendor/atkinson-400.woff2', 'vendor/atkinson-700.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const old = await c.match(e.request, {ignoreSearch: true});
    const net = fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!old) return net;
    // Neue Fassung bevorzugen, bei langsamem Netz nach 3 Sekunden die gespeicherte nehmen
    return Promise.race([net.catch(() => old), new Promise(ok => setTimeout(() => ok(old), 3000))]).then(r => r.ok ? r : old);
  }));
});
