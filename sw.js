/* Opens the home screen and Math without internet. The network comes first, so
   a new version shows at once. English has its own worker in its own folder. */
const CACHE = 'aptitude-site', HOME = new URL('./', self.location).href;
const OWN = /^(index\.html)?$|^(css|js|icons)\/|^icon\.svg$|^manifest\.webmanifest$/;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), res = await fetch(HOME, { cache: 'no-cache' }), html = await res.clone().text();
  // The page names every file it needs.
  const files = [...html.matchAll(/(?:src|href)="((?:css|js|icons)\/[^"]+|icon\.svg|manifest\.webmanifest)"/g)].map((m) => m[1]);
  await cache.addAll(files);
  await cache.put(HOME, res);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = e.request.url.split('#')[0];
  if (e.request.method !== 'GET' || !url.startsWith(HOME) || !OWN.test(url.slice(HOME.length).split('?')[0])) return;
  const key = e.request.mode === 'navigate' ? HOME : url;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil((async () => {
          // Drop the old version of the same file.
          for (const old of await cache.keys()) if (old.url !== key && old.url.split('?')[0] === key.split('?')[0]) await cache.delete(old);
          await cache.put(key, copy);
        })());
      }
      return res;
    } catch (error) {
      const saved = await cache.match(key);
      if (saved) return saved;
      throw error;
    }
  })());
});
