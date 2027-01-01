// Service worker: makes the planner installable and usable offline.
//
// - The page itself is network-first, so edits to index.html show up on the next
//   launch without touching this file. The saved copy is used when offline or slow.
// - Everything in ASSETS is cache-first. If you replace one of those files without
//   renaming it, bump CACHE so installed apps pick up the new copy.
const CACHE = 'planner-2027-v1';
const PAGE = './';
const PAGE_TIMEOUT_MS = 4000;

const ASSETS = [
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'vendor/tailwind-3.4.17.js',
  'vendor/chart-4.4.1.umd.min.js',
  'vendor/lucide-0.460.0.min.js',
  'vendor/fonts.css',
  'vendor/fonts/cairo-arabic.woff2',
  'vendor/fonts/cairo-latin.woff2',
  'vendor/fonts/cairo-latin-ext.woff2',
  'vendor/fonts/tajawal-400-arabic.woff2',
  'vendor/fonts/tajawal-400-latin.woff2',
  'vendor/fonts/tajawal-500-arabic.woff2',
  'vendor/fonts/tajawal-500-latin.woff2',
  'vendor/fonts/tajawal-700-arabic.woff2',
  'vendor/fonts/tajawal-700-latin.woff2',
  'vendor/fonts/tajawal-800-arabic.woff2',
  'vendor/fonts/tajawal-800-latin.woff2',
];

const scopeURL = new URL(self.registration.scope);
const assetURLs = new Set(ASSETS.map(path => new URL(path, scopeURL).href));
const pagePaths = new Set([scopeURL.pathname, new URL('index.html', scopeURL).pathname]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([PAGE, ...ASSETS].map(path => new Request(path, { cache: 'no-cache' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith('planner-2027-') && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scopeURL.origin) return; // e.g. the prayer-times API: always live

  if (request.mode === 'navigate') {
    if (pagePaths.has(url.pathname)) event.respondWith(loadPage(event));
  } else if (assetURLs.has(url.origin + url.pathname)) {
    event.respondWith(loadAsset(request));
  }
});

async function loadPage(event) {
  const cache = await caches.open(CACHE);

  const network = fetch(event.request).then(async response => {
    // Never save an error page or a login redirect over the working copy.
    if (response.ok && !response.redirected) await cache.put(PAGE, response.clone()).catch(() => {});
    return response;
  });
  event.waitUntil(network.catch(() => {}));

  const timeout = new Promise(resolve => setTimeout(resolve, PAGE_TIMEOUT_MS));
  const response = await Promise.race([network.catch(() => undefined), timeout]);
  if (response && response.status < 500) return response;

  return (await cache.match(PAGE)) || response || network;
}

async function loadAsset(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && !response.redirected) await cache.put(request, response.clone()).catch(() => {});
  return response;
}
