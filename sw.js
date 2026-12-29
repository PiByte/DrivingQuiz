// Offline support: the whole app and all question images are cached on first visit
importScripts('data.js');
const CACHE = 'aeennameh-1';
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'data.js', 'traffic.js', 'three.min.js', 'vazirmatn.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-round-192.png', 'icon-round-512.png'];

self.addEventListener('install', ev => ev.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(CORE);
  // Images go in small batches; one failed picture must not cancel the install
  for (let k = 0; k < Q.length; k += 20)
    await Promise.allSettled(Q.slice(k, k + 20).map(q => cache.add(`img/${q[0]}.webp`)));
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