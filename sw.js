/* Service worker do GK OFERTAS (PWA + OneSignal Web Push).
 * - Unifica o cache offline do PWA com o worker de push do OneSignal
 *   para evitar conflito entre dois service workers no mesmo escopo.
 * - Arquivos estáticos: cache-first (app abre offline).
 * - data/ofertas.json: network-first, com fallback para o último
 *   catálogo em cache, para mostrar as últimas ofertas sem internet.
 */
try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDKWorker.js');
} catch (error) {
  // Se estiver offline no registro inicial, o PWA continua funcionando.
}

const CACHE_NAME = 'gk-ofertas-v16';
const STATIC_ASSETS = [
  './',
  './index.html',
  './styles/main.css?v=20261209-2',
  './scripts/app.js?v=20261209-2',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

function isOffersRequest(url) {
  return url.pathname.endsWith('/data/ofertas.json');
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) {
      // Guarda sem o ?v= da consulta, para o fallback achar depois.
      const cacheKey = new Request(request.url.split('?')[0]);
      await cache.put(cacheKey, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(new Request(request.url.split('?')[0]));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && request.method === 'GET') {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isOffersRequest(url)) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(cacheFirst(request));
});
