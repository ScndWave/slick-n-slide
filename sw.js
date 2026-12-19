const CACHE_NAME = 'slick-joensuu-v13';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './assets/icon.svg',
  './assets/icon-180.png',
  './assets/icon-512.png',
  './data/sectors/manifest.json',
  './js/config.js',
  './js/audio.js',
  './js/input.js',
  './js/particles.js',
  './js/world.js',
  './js/tracks.js',
  './js/stunt.js',
  './js/streetrace.js',
  './js/net.js',
  './js/landmarks3d.js',
  './js/physics.js',
  './js/weapons.js',
  './js/car.js',
  './js/ai.js',
  './js/police.js',
  './js/renderer.js',
  './js/main.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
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
  // Never intercept external Overpass API live streaming calls
  if (!event.request.url.startsWith(self.location.origin)) return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return resp;
      });
    })
  );
});
