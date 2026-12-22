// Fa funzionare POLIS anche senza connessione.
// Prima prova la rete (così le modifiche si vedono subito), poi la copia salvata.
const CACHE = 'polis-v6';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'lib/geo.min.js', 'lib/world-110m.js', 'js/gl.js', 'js/globo3d.js', 'js/scena.js',
  'lib/gabarito.woff2', 'lib/gabarito-ext.woff2', 'icons/icon-180.png', 'icons/icon-192.png',
  'img/ariston.jpg', 'img/camera.jpg', 'img/euro.jpg', 'img/nave.jpg', 'img/negozio.jpg', 'img/oscar.jpg', 'img/quirinale.jpg', 'img/senato.jpg', 'img/sfilata.jpg', 'img/stadio.jpg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('polis-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});
