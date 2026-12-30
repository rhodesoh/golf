// Striped Golf: keeps a copy of the game on the phone so it opens fast and plays with no connection.
// The game page opens from the copy at once. When there's a newer version the game shows "New version ready";
// tapping it loads and keeps the newest (nothing big is downloaded until then).
// Pictures and sounds are kept the first time they're used; songs are kept as they play.
const CACHE = 'striped-Dec290856PM';
const CORE = ['./', 'shim.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'sounds/birds.mp3', 'sounds/bunker.mp3', 'sounds/chip.mp3', 'sounds/driver.mp3', 'sounds/iron.mp3', 'sounds/land.mp3', 'sounds/putt.mp3', 'sounds/waves.mp3'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'force-cache' })).catch(() => {}))))); });
// a new version of this file: the old copies are thrown out and the open game loads the newest once
// (Rhodes, Dec 29: "it never asked for the update")
self.addEventListener('activate', e => { e.waitUntil((async () => { let had = false; for (const k of await caches.keys()) if (k !== CACHE) { had = true; await caches.delete(k); } await self.clients.claim();
  if (had) for (const c of await self.clients.matchAll({ type: 'window' })) { try { const u = new URL(c.url); u.searchParams.set('v', String(Date.now())); await c.navigate(u.href); } catch (x) {} } })()); });
const PAGE = new URL('./', self.registration.scope).href;
async function fresh(req, key) { const u = new URL(key); u.searchParams.set('nc', String(Date.now())); const r = await fetch(u.href, { cache: 'no-store' });   /* (a fresh address each time: GitHub's servers can hand back an older page for a few minutes otherwise, and the game kept reloading to get the new one) */ if (r && r.ok) { const c = await caches.open(CACHE); await c.put(key, r.clone()); } return r; }
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.headers.has('range')) return;                                // (audio streaming: straight to the network)
  if (url.searchParams.has('u') || url.pathname.endsWith('version.txt')) return;                               // (the game's own check for a new version)
  const sameSite = url.origin === location.origin;
  // the game page itself
  if (req.mode === 'navigate' || (sameSite && (url.pathname.endsWith('/index.html') || url.href.split('?')[0] === PAGE))) {
    if (url.searchParams.has('v')) { e.respondWith(fresh(req, PAGE).catch(() => caches.match(PAGE))); return; }   // (tapped "update": the newest)
    e.respondWith((async () => { const hit = await caches.match(PAGE); if (hit) return hit; const net = await fresh(req, PAGE).catch(() => null);
      return net || new Response('Striped Golf needs a connection the first time it opens.', { status: 503, headers: { 'Content-Type': 'text/plain' } }); })());
    return; }
  // the account service's code, the fonts, and the game's own pictures and sounds: kept once fetched
  const keep = sameSite || /(^|\.)gstatic\.com$/.test(url.hostname) || url.hostname === 'fonts.googleapis.com';
  if (!keep) return;
  e.respondWith((async () => { const hit = await caches.match(req);
    if (hit) return hit;
    try { const r = await fetch(req); if (r && (r.ok || r.type === 'opaque')) { const c = await caches.open(CACHE); c.put(req, r.clone()); } return r; }
    catch (x) { return hit || Response.error(); } })());
});
