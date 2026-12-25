// 한판 service worker. On every release: bump VERSION and keep PRECACHE in sync with the files on disk.
const VERSION = 'hp-2';
const PRECACHE = [
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'icons/apple-touch-icon-180.png',
  'icons/favicon-64.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'fonts/MaruBuri-Light.woff2',
  'fonts/MaruBuri-Regular.woff2',
  'js/config.js',
  'js/themes.js',
  'js/render.js',
  'js/sound.js',
  'js/omok.js',
  'js/omok-ai.js',
  'js/puzzles.js',
  'js/go.js',
  'js/go-ai.js',
  'js/go-problems.js',
  'js/net.js',
  'js/match.js',
  'js/story.js',
  'js/online.js',
  'js/ui.js',
  'js/game.js',
  'js/app.js',
];

const SCOPE = self.registration.scope;
const INDEX = new URL('index.html', SCOPE).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // One missing file must not cost the whole offline mode, but index.html is mandatory.
    await Promise.all(PRECACHE.map(async (path) => {
      const url = new URL(path, SCOPE).href;
      try {
        await cache.add(new Request(url, { cache: 'reload' }));
      } catch (error) {
        if (url === INDEX) throw error;
        console.warn('[sw] not precached:', path, error);
      }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('hp-') && name !== VERSION) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting' || event.data?.type === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range')) return;

  // "./", "./index.html" and invite links such as "./?room=ABCD" are all the same app page.
  const isApp = request.mode === 'navigate' && (url.pathname === new URL(SCOPE).pathname || url.pathname === new URL(INDEX).pathname);
  event.respondWith(staleWhileRevalidate(event, isApp ? INDEX : request.url, request.mode === 'navigate'));
});

async function staleWhileRevalidate(event, key, isNavigation) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(key);
  const fresh = fetch(key, { cache: 'no-cache' }).then(async (response) => {
    if (response.status === 200 && !response.redirected) await cache.put(key, response.clone());
    return response;
  });
  if (cached) {
    event.waitUntil(fresh.catch(() => {}));
    return cached;
  }
  try {
    return await fresh;
  } catch (error) {
    const fallback = isNavigation && await cache.match(INDEX);
    if (fallback) return fallback;
    throw error;
  }
}
