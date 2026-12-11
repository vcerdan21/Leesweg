/* Leesweg sin conexión.
   La app (HTML, código y textos) se pide primero a internet, para tener siempre la última versión,
   y se guarda una copia; si no hay conexión, se usa la copia.
   El audio se guarda entero al instalar y se sirve desde la copia: su dirección lleva una huella (?v=)
   que cambia cuando cambia el audio, así nunca suena una versión vieja. */
const CACHE = 'leesweg-v1';
const SHELL = ['./', 'index.html', 'js/app.js', 'data/historias.js', 'data/diccionario.js', 'data/audio.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('leesweg-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
  syncAudio();
});

self.addEventListener('message', e => { if (e.data === 'sync') e.waitUntil(syncAudio()); });

// Guarda el audio de todos los textos que falte y borra el que ya no se usa.
let syncing = null;
function syncAudio() {
  if (syncing) return syncing;
  syncing = (async () => {
    const c = await caches.open(CACHE);
    let txt;
    try { const r = await fetch('data/audio.js', { cache: 'no-cache' }); if (!r.ok) throw 0; await c.put('data/audio.js', r.clone()); txt = await r.text(); }
    catch (e) { const m = await c.match('data/audio.js'); if (!m) return; txt = await m.text(); }
    const i = txt.indexOf('const AUDIO_PACKS=');
    if (i < 0) return;
    let packs;
    try { packs = JSON.parse(txt.slice(i + 18).trim().replace(/;\s*$/, '')); } catch (e) { return; }
    const want = new Set(packs.map(p => new URL('audio/' + p.n + (p.h ? '?v=' + p.h : ''), self.registration.scope).href));
    for (const req of await c.keys()) if (new URL(req.url).pathname.includes('/audio/') && !want.has(req.url)) await c.delete(req);
    for (const u of want) {
      if (await c.match(u)) continue;
      try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (e) { /* sin conexión: ya se guardará */ }
    }
  })().finally(() => { syncing = null; });
  return syncing;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    e.respondWith(u.pathname.includes('/audio/') ? cacheFirst(req) : networkFirst(req));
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
