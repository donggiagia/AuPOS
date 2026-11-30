/* Build replaces the version and asset list. API responses are NEVER cached. */
const CACHE = 'pos-au-shell-__BUILD_VERSION__';
const PRECACHE = ["__PRECACHE_FILES__"];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)));
  // A new release waits until previous windows close, preserving old loaded code.
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('pos-au-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    // Keep HTML and its precached hashed bundle at the same release while active.
    event.respondWith(caches.match('/index.html', {cacheName: CACHE}).then(hit => hit || fetch(req)));
    return;
  }
  if (PRECACHE.includes(url.pathname)) event.respondWith(caches.match(url.pathname, {cacheName: CACHE}).then(hit => hit || fetch(req)));
});
