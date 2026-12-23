/* Keeps the language engines on the device, and lets lessons already opened work offline.
   Engine files have a version in their address, so a saved copy never goes stale. The app's own files are asked for fresh each time. */
const ENGINES = 'quant-desk-engines-1', APP = 'quant-desk-app', PINNED = /^https:\/\/(cdn\.jsdelivr\.net\/(pyodide\/v|npm\/)|unpkg\.com\/|registry\.npmjs\.org\/@)/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('quant-desk-engines') && k !== ENGINES) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => {
  const { request: r } = e; if (r.method !== 'GET') return;
  if (PINNED.test(r.url)) { e.respondWith((async () => { const box = await caches.open(ENGINES), hit = await box.match(r.url); if (hit) return hit; const res = await fetch(r.url, { mode: 'cors', credentials: 'omit' }); if (res.ok) e.waitUntil(box.put(r.url, res.clone()).catch(() => {})); return res; })()); return; }
  if (new URL(r.url).origin !== self.location.origin) return;
  e.respondWith((async () => { const box = await caches.open(APP); try { const res = await fetch(r, { cache: 'no-cache' }); if (res.ok) e.waitUntil(box.put(r, res.clone()).catch(() => {})); return res; } catch (err) { const hit = await box.match(r, { ignoreSearch: false }); if (hit) return hit; throw err; } })());
});
