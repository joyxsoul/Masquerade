// Keeps the reader working with no connection. Books are stored separately, in the browser.
const NAME = 'wmr-offline-4';
const FONTS = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=Familjen+Grotesk:wght@400;600;700&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&display=swap';
const PAGE = self.registration.scope;

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME);
  await c.add(new Request(PAGE, { cache: 'reload' }));
  await Promise.all(['manifest.webmanifest', 'icon.png'].map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {})));
  try {
    const r = await fetch(FONTS); await c.put(FONTS, r.clone());
    const css = await r.text();
    const files = [...css.matchAll(/\/\* latin(?:-ext)? \*\/[^}]*?url\(([^)]+)\)/g)].map(m => m[1]);
    await Promise.all([...new Set(files)].map(u => c.add(u).catch(() => {})));
  } catch {}
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('wmr-') && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = e.request.url;
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {          // newest page when online, saved page when not
    e.respondWith((async () => {
      const c = await caches.open(NAME);
      const net = fetch(PAGE, { cache: 'no-cache' }).then(async r => { if (r.ok) await c.put(PAGE, r.clone()); return r; });
      net.catch(() => {});
      const slow = new Promise(ok => setTimeout(ok, 3000));
      const r = await Promise.race([net.catch(() => null), slow]);
      return (r && r.ok ? r : null) || await c.match(PAGE) || net;
    })());
  } else if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u) || /\/(manifest\.webmanifest|icon\.png)$/.test(u)) {
    e.respondWith((async () => {
      const c = await caches.open(NAME), hit = await c.match(u, { ignoreVary: true });
      if (hit) return hit;
      const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(u, r.clone()); return r;
    })());
  }
});
