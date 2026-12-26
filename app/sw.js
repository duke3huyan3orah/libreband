// Offline support: network first, falling back to the last cached copy.
const C = 'libreband-1', FILES = ['./', 'index.html', 'style.css', 'icon.svg', 'manifest.webmanifest', ...['main', 'analytics', 'band', 'charts', 'db', 'demo', 'protocol'].map(f => `js/${f}.mjs`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x.startsWith('libreband-')).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }))); });
