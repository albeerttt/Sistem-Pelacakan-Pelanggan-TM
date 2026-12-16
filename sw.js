const CACHE_NAME = 'tm-magelang-v4';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css?v=4',
  './js/config.js?v=4',
  './js/utils.js?v=4',
  './js/api.js?v=4',
  './js/map.js?v=4',
  './js/app.js?v=4',
  './vendor/leaflet-routing-machine.css',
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
  // Jangan cache request API backend, SteinHQ, atau OSRM agar data selalu segar
  if (url.pathname.startsWith('/api/') || url.hostname.includes('steinhq.com') || url.hostname.includes('osrm')) {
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
