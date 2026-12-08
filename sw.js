'use strict';

const SCOPE = self.registration.scope;
const PREFIX = `producao-bpac:${SCOPE}:`;
const CACHE = `${PREFIX}1.2.2`;
const APP = new URL('index.html', SCOPE).href;
const SHELL = [
  'index.html', 'app.css', 'js/dados.js', 'js/relatorios.js', 'js/app.js', 'js/bpa.js', 'js/pdf.js', 'js/pwa.js',
  'assets/formulario-bpa.png', 'assets/modelo-word.js', 'manifest.webmanifest',
  'assets/vendor/pdfmake-0.3.16.min.js', 'assets/vendor/pdfmake-0.3.16-roboto.js',
  'icons/icon-48.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'
].map(path => new URL(path, SCOPE).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(
    SHELL.map(url => new Request(url, {cache: 'reload'}))
  )));
});
self.addEventListener('message', event => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    const legacy = await caches.open('producao-bpac-shell-v1.1');
    if (await legacy.match(APP)) await Promise.all(SHELL.map(url => legacy.delete(url)));
    // The original cache used a global name and may still serve another path.
    if (!(await legacy.keys()).length) await caches.delete('producao-bpac-shell-v1.1');
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(SCOPE)) return;
  url.search = '';
  const root = url.href === SCOPE || url.href === APP;
  const key = root && request.mode === 'navigate' ? APP : url.href;
  if (!SHELL.includes(key)) return;
  event.respondWith(caches.open(CACHE).then(cache =>
    cache.match(key).then(response => response || fetch(request))
  ));
});
