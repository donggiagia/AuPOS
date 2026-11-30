import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dist = fileURLToPath(new URL('../apps/web/dist/', import.meta.url));
const source = await readFile(path.join(dist, 'sw.js'), 'utf8');

async function harness() {
  const events = new Map(),
    stores = new Map([
      ['unrelated-cache', new Map()],
      ['pos-au-shell-old', new Map()],
    ]);
  let claimed = false;
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const values = stores.get(name);
      return {
        async addAll(urls) {
          for (const url of urls)
            values.set(
              url,
              new Response(await readFile(path.join(dist, url === '/' ? 'index.html' : url.slice(1))))
            );
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(key) {
      return stores.delete(key);
    },
    async match(request, options = {}) {
      const key = typeof request === 'string' ? request : new URL(request.url).pathname;
      return stores.get(options.cacheName)?.get(key)?.clone();
    },
  };
  const self = {
    location: { origin: 'https://pos.test' },
    clients: {
      async claim() {
        claimed = true;
      },
    },
    addEventListener(name, fn) {
      events.set(name, fn);
    },
  };
  runInNewContext(source, {
    self,
    caches,
    URL,
    fetch: async () => {
      throw new Error('Offline');
    },
  });
  let installing;
  events.get('install')({
    waitUntil(promise) {
      installing = promise;
    },
  });
  await installing;
  return { events, stores, claimed: () => claimed };
}
test('Built worker has a hashed release and all HTML/CSS/JS assets are available', async () => {
  assert(!source.includes('__BUILD_VERSION__'));
  assert(!source.includes('__PRECACHE_FILES__'));
  const h = await harness();
  const [name, store] = [...h.stores].find(
    ([name]) => name.startsWith('pos-au-shell-') && name !== 'pos-au-shell-old'
  );
  assert.match(name, /pos-au-shell-[a-f0-9]{12}$/);
  assert(store.has('/index.html'));
  assert([...store.keys()].some((v) => v.endsWith('.js')));
  assert([...store.keys()].some((v) => v.endsWith('.css')));
});
test('Offline navigation serves the matching cached HTML; API and external requests are untouched', async () => {
  const h = await harness();
  let response;
  h.events.get('fetch')({
    request: { url: 'https://pos.test/orders', method: 'GET', mode: 'navigate' },
    respondWith(promise) {
      response = promise;
    },
  });
  assert.match(await (await response).text(), /POS AU/);
  for (const request of [
    { url: 'https://pos.test/api/orders', method: 'GET' },
    { url: 'https://pos.test/api/sync', method: 'POST' },
    { url: 'https://other.test/app.js', method: 'GET' },
  ]) {
    h.events.get('fetch')({
      request,
      respondWith() {
        throw new Error('Must not cache/intercept authenticated API or foreign origin');
      },
    });
  }
});
test('Activation deletes only old app-shell caches and claims clients', async () => {
  const h = await harness();
  let activation;
  h.events.get('activate')({
    waitUntil(promise) {
      activation = promise;
    },
  });
  await activation;
  assert(!h.stores.has('pos-au-shell-old'));
  assert(h.stores.has('unrelated-cache'));
  assert(h.claimed());
});
