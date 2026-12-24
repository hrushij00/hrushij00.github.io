// Festival signal is bad: use the network when it answers quickly, otherwise the saved copy.
const CACHE = 'meet-at-the-set';
const FILES = ['./', 'style.css', 'app.mjs', 'core.mjs', 'data.mjs', 'art.mjs',
  'fonts/gupter-latin-700-normal.woff2', 'fonts/figtree-latin-wght-normal.woff2', 'fonts/figtree-latin-ext-wght-normal.woff2'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const live = fetch(e.request).then(async (res) => {
    if (res.ok) await (await caches.open(CACHE)).put(e.request, res.clone());
    return res;
  });
  e.waitUntil(live.catch(() => {}));
  const slow = new Promise((_, no) => setTimeout(no, 3000));
  e.respondWith(Promise.race([live, slow]).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || live));
});
