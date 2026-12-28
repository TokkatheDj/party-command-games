/* Games Arcade without Wi-Fi (27 Dec 2026). This worker is installed ONLY on a device where someone taps
   "Play without Wi-Fi" and keeps games; everyone else never gets it.
   Rule: the internet always comes first. The kept copy is used only when the internet does not answer, and every
   time it does answer the kept copy is refreshed. There is no list of files here to look after.
   To switch it off everywhere: replace this file with sw-off.js from projects/offline-arcade. */
const BOX = 'arcade-keep', WAIT = 4000;
let deadUntil = 0;   // Wi-Fi that joined but never answers: after one long wait, use the kept copies straight away for a while
const keyOf = u => { const x = new URL(u); return x.origin + x.pathname.replace(/\/index\.html$/, '/'); };   // ?v= and ?subjects= are the same file
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const SORRY = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Needs Wi-Fi</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0b1a;color:#fff;font:700 20px/1.5 system-ui,sans-serif;text-align:center"><div style="padding:24px"><div style="font-size:64px">📡</div>This game needs Wi-Fi.<br>Go back and pick a game from the "On this device" shelf.</div>`;
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== location.origin || q.headers.has('range')) return;
  e.respondWith((async () => {
    const box = await caches.open(BOX), k = keyOf(q.url), kept = await box.match(k);
    const stop = new AbortController();
    const net = (kept ? fetch(q, { signal: stop.signal }) : fetch(q)).then(r => { if (kept && r.ok && !r.redirected) e.waitUntil(box.put(k, r.clone()).catch(() => {})); return r; });   // stored in the background, however slow the Wi-Fi is
    if (!kept) return net.catch(() => q.mode === 'navigate' ? new Response(SORRY, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }) : new Response('', { status: 503 }));
    e.waitUntil(net.catch(() => {}));
    let t; const giveUp = setTimeout(() => stop.abort(), WAIT * 3);   // stuck requests would block the ones that follow
    net.then(() => { clearTimeout(t); clearTimeout(giveUp); deadUntil = 0; }, () => { clearTimeout(t); clearTimeout(giveUp); });
    if (Date.now() < deadUntil || navigator.onLine === false) return kept;   // airplane mode: no waiting at all
    const tooLong = new Promise((_, no) => { t = setTimeout(() => { deadUntil = Date.now() + 20000; no(); }, WAIT); });
    try { const r = await Promise.race([net, tooLong]); return r.ok ? r : kept; } catch (x) { return kept; }
  })());
});
