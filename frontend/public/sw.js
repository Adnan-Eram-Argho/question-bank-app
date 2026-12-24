/*
 * Service worker: makes the app installable, opens visited questions offline, and stops images from
 * being downloaded twice. Only same-origin GET requests are touched; API calls always use the network.
 * To force everyone onto fresh caches, bump VERSION. To switch it off, see docs/FREE_TIER_GUIDE.md.
 */
const VERSION = 'v1';
const SHELL = `sau-shell-${VERSION}`;
const ASSETS = `sau-assets-${VERSION}`;
const IMAGES = `sau-images-${VERSION}`;
const MAX_ENTRIES = { [ASSETS]: 80, [IMAGES]: 120 };

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('sau-') && ![SHELL, ASSETS, IMAGES].includes(name)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

const cacheFirst = async (event, cacheName, typeOk) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const response = await fetch(event.request);
  // Never store an error page or the SPA's index.html under an asset URL.
  if (response.ok && typeOk(response.headers.get('content-type') || '')) {
    const copy = response.clone();
    event.waitUntil((async () => {
      await cache.put(event.request, copy);
      const keys = await cache.keys();
      for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES[cacheName]))) await cache.delete(key);
    })().catch(() => {}));
  }
  return response;
};

const networkFirstPage = async (event) => {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(cache.put('/', response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    const shell = await cache.match('/');
    if (shell) return shell;
    throw error;
  }
};

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') event.respondWith(networkFirstPage(event));
  else if (url.pathname === '/_vercel/image') event.respondWith(cacheFirst(event, IMAGES, (type) => type.startsWith('image/')));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(cacheFirst(event, ASSETS, (type) => !type.includes('text/html')));
});
