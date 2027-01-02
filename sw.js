// Striped Golf: keeps a copy of the game on the phone so it opens fast and plays with no connection.
// The game page opens from the copy at once. When there's a newer version the game shows "New version ready";
// tapping it loads and keeps the newest.
// (Jan 1, Rhodes: "the game needs to be able to be played without wifi or signal")
// Two stores on the phone:
//  - the game page, replaced with each new version;
//  - everything else (every course picture, every sound, the account code, the fonts, and songs once they've played
//    or been saved for offline): kept for good. It used to be thrown out with every update, so after an update
//    with no signal the pictures and sounds were missing.
// On first install the course pictures and all the sound effects are fetched straight away, so every course opens
// with no signal, even one you haven't played yet.
const CACHE = 'striped-Jan010900PM', KEEP = 'striped-keep';
const PAGE = new URL('./', self.registration.scope).href;
const CORE = ['shim.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'sounds/birds.mp3', 'sounds/bunker.mp3', 'sounds/chip.mp3', 'sounds/driver.mp3', 'sounds/iron.mp3', 'sounds/land.mp3', 'sounds/putt.mp3', 'sounds/waves.mp3', 'sounds/sock.mp3?v=3',
  'img/thumbs.jpg', 'img/covers.jpg',
  ...['augusta', 'disney', 'eagle', 'laguna', 'magnolia', 'palm', 'peacock', 'pebble', 'riviera', 'sanjuan', 'santamaria', 'sawgrass', 'torrey', 'turtle', 'wolf'].map(c => 'img/c_' + c + '.jpg'),
  ...['augusta', 'disney', 'eagle', 'laguna', 'peacock', 'pebble', 'riviera', 'sanjuan', 'santamaria', 'sawgrass', 'torrey', 'wolf'].map(c => 'img/far_' + c + '.jpg')];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil((async () => { const c = await caches.open(KEEP);
  try { await fresh(new Request(PAGE), PAGE); } catch (x) {}   // (the game page itself, kept as soon as the app is installed or updated, not only on the next opening)
  // (shim.js and the manifest change with versions: always the newest; the rest only if not kept already)
  await Promise.all(CORE.map(async u => { try { const fresh = /shim\.js|manifest/.test(u); if (!fresh && await c.match(u)) return; const r = await fetch(new Request(u, { cache: fresh ? 'no-store' : 'default' })); if (r && r.ok) await c.put(u, r); } catch (x) {} })); })()); });
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE && k !== KEEP) await caches.delete(k); await self.clients.claim(); })()); });
async function fresh(req, key) { const u = new URL(key); u.searchParams.set('nc', String(Date.now())); const r = await fetch(u.href, { cache: 'no-store' });   /* (a fresh address each time: GitHub's servers can hand back an older page for a few minutes otherwise) */ if (r && r.ok) { const c = await caches.open(CACHE); await c.put(key, r.clone()); } return r; }
// the page from the last version, if this version's copy isn't there yet (no signal right after an update)
async function anyPage() { const hit = await caches.match(PAGE); if (hit) return hit; for (const k of await caches.keys()) { const c = await caches.open(k), r = await c.match(PAGE); if (r) return r; } return null; }
self.addEventListener('message', e => {
  // the game asks for a list of files to be kept for offline play (a course's songs): fetched one by one, skipping any already kept
  const d = e.data || {};
  // (Jan 1) Settings asks what's on the phone for playing with no signal: the game page, the course pictures and sounds, and which songs
  if (d.type === 'status') { e.waitUntil((async () => { const c = await caches.open(KEEP); let core = 0; for (const u of CORE) if (await c.match(u)) core++;
      let songs = 0; for (const g of (d.songs || [])) { let all = true; for (const u of g) if (!(await c.match(u))) { all = false; break; } if (all) songs++; }
      const page = !!(await anyPage()); if (e.source) e.source.postMessage({ type: 'status', page, core, of: CORE.length, songs, songsOf: (d.songs || []).length }); })()); return; }
  if (d.type !== 'keep' || !Array.isArray(d.urls)) return;
  e.waitUntil((async () => { const c = await caches.open(KEEP); let done = 0;
    for (const u of d.urls) { try { if (!(await c.match(u))) { const r = await fetch(u); if (r && r.ok) await c.put(u, r); } } catch (x) {} done++;
      if (done % 3 === 0 || done === d.urls.length) { const cl = await self.clients.matchAll(); for (const w of cl) w.postMessage({ type: 'kept', done, of: d.urls.length, tag: d.tag }); } } })()); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.headers.has('range')) return;                                // (audio streaming: straight to the network)
  if (url.searchParams.has('u') || url.pathname.endsWith('version.txt')) return;                               // (the game's own check for a new version)
  const sameSite = url.origin === location.origin;
  // the game page itself
  if (req.mode === 'navigate' || (sameSite && (url.pathname.endsWith('/index.html') || url.href.split('?')[0] === PAGE))) {
    if (url.searchParams.has('v')) { e.respondWith(fresh(req, PAGE).catch(() => anyPage())); return; }   // (tapped "update": the newest)
    e.respondWith((async () => { const hit = await anyPage(); if (hit) return hit; const net = await fresh(req, PAGE).catch(() => null);
      return net || new Response('<!doctype html><meta name=viewport content="width=device-width"><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1710;color:#efe7d4;font:italic 600 18px Georgia,serif;text-align:center;padding:24px">Striped Golf needs a connection the very first time it opens. After that it plays with no signal.</body>', { status: 503, headers: { 'Content-Type': 'text/html' } }); })());
    return; }
  // the account service's code, the fonts, and the game's own pictures and sounds: kept for good once fetched
  const keep = sameSite || /(^|\.)gstatic\.com$/.test(url.hostname) || url.hostname === 'fonts.googleapis.com';
  if (!keep) return;
  e.respondWith((async () => { const hit = await caches.match(req);
    if (hit) return hit;
    try { const r = await fetch(req); if (r && (r.ok || r.type === 'opaque')) { const c = await caches.open(KEEP); c.put(req, r.clone()); } return r; }
    catch (x) { return (await caches.match(req, { ignoreSearch: true })) || Response.error(); } })());   // (no signal: the same file from an earlier version will do)
});
