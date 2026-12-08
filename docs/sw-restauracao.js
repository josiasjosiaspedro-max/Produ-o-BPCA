'use strict';

// Use com os arquivos da v1.1, publicando este código no lugar de sw.js.
const SCOPE = self.registration.scope;
const PREFIX = `producao-bpac:${SCOPE}:`;
const CACHE = `${PREFIX}1.1-restauracao.1`;
const APP = new URL('index.html', SCOPE).href;
const FILES = ['index.html', 'manifest.webmanifest', 'icons/icon-48.png',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']
  .map(path => new URL(path, SCOPE).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(
    FILES.map(url => new Request(url, {cache: 'reload'}))
  )).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  const key = url.href === SCOPE && request.mode === 'navigate' ? APP : url.href;
  if (!FILES.includes(key)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(key)).then(hit => hit || fetch(request)));
});
