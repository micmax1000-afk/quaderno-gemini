const CACHE = 'quaderno-gemini-private-v17';
const CORE = [
  './',
  './index.html',
  './css/fonts.css',
  './css/app.css',
  './js/ai.js',
  './js/words.js',
  './data/word-themes.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './fonts/dm-sans-latin-400-normal.woff2',
  './fonts/dm-sans-latin-500-normal.woff2',
  './fonts/dm-sans-latin-600-normal.woff2',
  './fonts/dm-sans-latin-700-normal.woff2',
  './fonts/dm-sans-latin-400-italic.woff2',
  './fonts/jetbrains-mono-latin-400-normal.woff2',
  './fonts/jetbrains-mono-latin-500-normal.woff2',
  './data/oxford3000.js',
  './data/oxford-it.js',
  './data/sentences.js',
  './data/course-a1.js',
  './data/sentences-it.js',
  './data/course-plus-a1.js',
  './data/course-plus-a2.js',
  './data/course-plus-b1.js',
  './data/course-plus-b2.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const url of CORE) {
        try {
          const r = await fetch(url, { cache: 'no-store' });
          if (r.ok) await cache.put(url, r);
        } catch (_) {}
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.hostname.includes('generativelanguage.googleapis.com')) return;
  if (url.hostname.includes('api.deepseek.com') || url.hostname.includes('api.groq.com')) return;
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com'))
    return;

  if (event.request.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((r) => {
          if (r.ok) {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return r;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ||
        fetch(event.request).then((r) => {
          if (r.ok) {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return r;
        }).catch(() => caches.match('./index.html'))
    )
  );
});
