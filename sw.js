// Offline support: the app is cached on install; app.js downloads the question images
const CACHE = 'aeennameh-1';
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'data.js', 'traffic.js', 'three.min.js', 'vazirmatn.woff2', 'manifest.webmanifest', 'icon-round-192.png', 'icon-round-512.png'];

self.addEventListener('install', ev => ev.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  // 'reload' skips the HTTP cache, so changed icons replace the old ones
  await cache.addAll(CORE.map(url => new Request(url, { cache: 'reload' })));
  // Optional files: a missing one must not cancel the install
  // A missing file may come back as an HTML page, so keep the photo only if it is an image
  const photo = await fetch('splash.webp', { cache: 'reload' }).catch(() => null);
  if (photo?.ok && photo.headers.get('content-type')?.startsWith('image/')) await cache.put('splash.webp', photo);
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