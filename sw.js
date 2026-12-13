/* Leesweg sin conexión.
   La app (HTML, código y textos) se pide primero a internet, para tener siempre la última versión,
   y se guarda una copia; si no hay conexión, se usa la copia.
   La copia antigua (leesweg-v1, con el audio que tenía antes la app) se borra al activarse esta versión. */
const CACHE = 'leesweg-v2';
const SHELL = ['./', 'index.html', 'js/app.js', 'data/historias.js', 'data/diccionario.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('leesweg-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    e.respondWith(networkFirst(req));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(req));
  }
});

async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const m = await c.match(req);
  if (m) return m;
  const r = await fetch(req);
  if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
  return r;
}

// Internet primero; si tarda más de 4 s o no hay conexión, la copia guardada.
async function networkFirst(req) {
  const c = await caches.open(CACHE);
  const saved = () => c.match(req, { ignoreSearch: true }).then(m => m || (req.mode === 'navigate' ? c.match('./') : null));
  return new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const timer = setTimeout(() => saved().then(finish), 4000);
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {   // no-cache: pregunta siempre al servidor si hay versión nueva
      clearTimeout(timer);
      if (r && r.ok) c.put(req, r.clone());
      finish(r);
    }).catch(() => {
      clearTimeout(timer);
      saved().then(m => { if (!done) { done = true; resolve(m || Response.error()); } });
    });
  });
}
