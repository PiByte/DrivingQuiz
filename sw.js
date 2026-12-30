// Offline support: the app is cached on install; app.js downloads the question images
const CACHE = 'aeennameh-1';
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'data.js', 'traffic.js', 'three.min.js', 'vazirmatn.woff2', 'manifest.webmanifest', 'icon-round-192.png', 'icon-round-512.png'];

self.addEventListener('install', ev => ev.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(CORE);
  // Optional file: a missing icon must not cancel the install
  await cache.add('icon-192.png').catch(() => {});
  await self.skipWaiting();
})()));
self.addEventListener('activate', ev => ev.waitUntil(clients.claim()));

// Images and libraries: cache first. Code: network first, so your edits show up.
self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = () => cache.match(req, { ignoreSearch: true });
    if (/\.(webp|png|woff2)$|three\.min\.js$/.test(req.url)) {
      const old = await hit();
      if (old) return old;
    }
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      return (await hit()) || Response.error();
    }
  })());
});