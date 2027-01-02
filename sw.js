// Change VERSION whenever you edit the app, so phones pick up the new files.
const VERSION = 'ember-26';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'streak.js', 'quotes.js', 'config.js', 'gym.js', 'logs.js', 'cloud.js', 'journal.js', 'guide-core.js', 'body-map.js', 'guide.js', 'body.js', 'extras.js', 'claude.js', 'manifest.webmanifest',
  'fonts/bowlby.woff2', 'fonts/quicksand.woff2', 'fonts/hind-400.woff2', 'fonts/hind-600.woff2',
  'icons/rings-192.png', 'icons/rings-512.png', 'icons/rings-180.png'];
// Exercise drawings. They rarely change, so they live in a cache of their own that updates don't clear.
const PICTURES = 'guide-1', REMOTE = 'https://raw.githubusercontent.com/sergei-argutin/exercise-dataset/';
const SAVED = ['incline-db-press', 'decline-bench-press', 'chest-press-machine', 'bench-press', 'lat-pulldown', 'seated-cable-row', 'dumbbell-shoulder-press', 'lateral-raise', 'bicep-curl', 'tricep-pushdown', 'squat', 'leg-press', 'leg-extension', 'romanian-deadlift', 'leg-curl', 'standing-calf-raise', 'cable-crunch', 'lying-leg-raise'];
const keepPictures = async () => {
  const c = await caches.open(PICTURES);
  for (const id of SAVED) for (const p of ['start', 'peak']) { const u = `guide/${id}-${p}.webp`; if (!await c.match(u)) await c.add(u).catch(() => {}); }
};
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(keepPictures).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => /^(teeli|ember)-/.test(k) && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.startsWith(REMOTE) || new URL(e.request.url).pathname.includes('/guide/')) {
    return e.respondWith(caches.open(PICTURES).then(async c => {
      const hit = await c.match(e.request); if (hit) return hit;
      const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()).catch(() => {}); return r;
    }));
  }
  if (new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
// The daily reminder.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'Ember', { body: m.body || 'Today still counts.', icon: 'icons/rings-192.png', badge: 'icons/rings-192.png', tag: m.open === 'practice' ? 'ember-practice' : 'ember-daily', data: { open: m.open === 'practice' ? 'practice' : '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const open = e.notification.data?.open;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(w => {
    if (!w[0]) return self.clients.openWindow(open ? './#practice' : './');
    if (open) w[0].postMessage({ open }); return w[0].focus();
  }));
});
