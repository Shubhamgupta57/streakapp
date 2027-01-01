// Change VERSION whenever you edit the app, so phones pick up the new files.
const VERSION = 'ember-17';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'streak.js', 'quotes.js', 'config.js', 'gym.js', 'cloud.js', 'journal.js', 'manifest.webmanifest',
  'fonts/bowlby.woff2', 'fonts/quicksand.woff2', 'fonts/hind-400.woff2', 'fonts/hind-600.woff2',
  'icons/rings-192.png', 'icons/rings-512.png', 'icons/rings-180.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => /^(teeli|ember)-/.test(k) && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
