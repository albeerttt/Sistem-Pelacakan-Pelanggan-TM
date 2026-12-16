const CACHE_NAME = 'tm-magelang-v5';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css?v=5',
  './js/config.js?v=5',
  './js/utils.js?v=5',
  './js/api.js?v=5',
  './js/map.js?v=5',
  './js/app.js?v=5',
  './vendor/MarkerCluster.Default.css',
  './assets/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Jangan cache request API backend atau SteinHQ agar data selalu segar
  if (url.pathname.startsWith('/api/') || url.hostname.includes('steinhq.com')) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && url.origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
