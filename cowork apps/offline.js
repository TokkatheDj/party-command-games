/* Play without Wi-Fi (27 Dec 2026): the button, the list of games to keep, and the "On this device" shelf.
   Loaded last by index.html and all-games-hub.html; uses their REGISTRY, SECTIONS and makeCard. Works with sw.js one
   folder up from "cowork apps". New games need nothing here. */
(() => {
  'use strict';
  const ok = window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window && (location.protocol === 'https:' || location.hostname === '127.0.0.1');
  if (!ok) return;   // the home copy runs without https, where a browser will not keep games
  const BOX = 'arcade-keep', MINE = 'arcade-kept-games', SEEN = 'arcade-kept-checked';
  const FAVES = ['kids-marblekeys','kids-hazelsturnin','learn-junosboardwa','kids-dillysgrocer','kids-toffeescooki','kids-shelbysturtl','kids-amigoscandym','kids-thepuzzletra','kids-tinselstreel','learn-momosfruitpa','kids-tweettower','carnival-basketball'].filter(i => REGISTRY[i]);
  const NEEDS_NET = { 'kids-musicmaker': 1 };   // plays its sounds from another site
  const base = new URL(GAMES_BASE || './', location.href), root = new URL('../', base);
  const keyOf = u => { const x = new URL(u, location.href); return x.origin + x.pathname.replace(/\/index\.html$/, '/'); };
  const srcOf = g => new URL(g.type === 'party' ? PARTY_SRC : g.src, base).href;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let mine = read(MINE, []); mine = Array.isArray(mine) ? mine.filter(i => REGISTRY[i]) : [];
  let shown = '', have = new Set(), away = false, busy = false;
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const mb = n => n < 1048576 ? 'less than 1 MB' : Math.round(n / 1048576) + ' MB';

  document.head.append(Object.assign(el('style'), { textContent: `
#keep-open{margin-top:10px;font:inherit;font-weight:800;font-size:14px;color:#fff;background:#4c1d95;border:1px solid rgba(255,255,255,.35);border-radius:50px;padding:10px 18px;min-height:44px;cursor:pointer}
#away{display:none;margin:10px auto 0;max-width:640px;padding:10px 16px;border-radius:14px;background:#fde68a;color:#1f1300;font-weight:800;font-size:15px;text-align:center}
body.away #away{display:block}
body.away .card:not(.kept){filter:grayscale(1);opacity:.4}
#keep{position:fixed;inset:0;z-index:90;display:none;flex-direction:column;background:#f8f5ff;color:#1c1433;color-scheme:light;user-select:none}
#keep.on{display:flex}
body.keeping>:not(#keep){visibility:hidden!important}
#keep button:focus-visible,#keep input:focus{outline:4px solid #b45309;outline-offset:3px}
#keep .top,#keep .bot{flex:0 0 auto;padding:12px max(16px,calc(50vw - 340px));background:#fff;border-bottom:1px solid #d9cff2}
#keep .top{padding-top:max(env(safe-area-inset-top),12px);display:flex;gap:12px;align-items:center}
#keep .bot{border:0;border-top:1px solid #d9cff2;padding-bottom:max(env(safe-area-inset-bottom),12px);display:grid;gap:8px}
#keep .mid{flex:1 1 auto;overflow-y:auto;padding:12px max(16px,calc(50vw - 340px))}
#keep h2{font-size:20px;margin:0;flex:1}
#keep h3{font-size:16px;margin:16px 0 4px}
#keep p{margin:0 0 8px;font-size:16px;line-height:1.45}
#keep .tell{background:#fef3c7;border:2px solid #b45309;border-radius:12px;padding:10px 14px}
#keep button{font:inherit;font-weight:800;font-size:16px;min-height:48px;padding:8px 16px;border-radius:12px;border:2px solid #4c1d95;background:#fff;color:#4c1d95;cursor:pointer}
#keep button.go{background:#4c1d95;color:#fff}
#keep button:disabled{opacity:.45}
#keep label{display:flex;align-items:center;gap:12px;min-height:48px;font-size:17px;font-weight:700;border-bottom:1px solid #e7def8;cursor:pointer}
#keep input{width:26px;height:26px;flex:0 0 auto;accent-color:#4c1d95}
#keep small{margin-left:auto;font-weight:600;color:#5b4d7d;text-align:right}
#keep .two{display:flex;gap:8px;flex-wrap:wrap}#keep .two button{flex:1 1 40%}` }));

  const open = el('button', '', '✈️ Play without Wi-Fi'); open.id = 'keep-open';
  const note = el('div'); note.id = 'away'; note.setAttribute('role', 'status');
  document.querySelector('header').append(open, note);
  const shelf = el('section', 'shelf'); shelf.id = 'kept-shelf'; shelf.setAttribute('aria-label', 'On this device'); catalog.prepend(shelf);
  const box = el('div'); box.id = 'keep'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Play without Wi-Fi');
  box.innerHTML = `<div class="top"><h2>✈️ Play without Wi-Fi</h2><button id="keep-x">Close</button></div><div class="mid"></div>
<div class="bot"><p id="keep-say" role="status"></p><div class="two"><button class="go" id="keep-go"></button><button id="keep-none">Take all off</button></div></div>`;
  document.body.append(box);
  const $ = i => document.getElementById(i), mid = box.querySelector('.mid'), tell = t => { $('keep-say').textContent = t; };

  const PICS = typeof COVERS === 'undefined' ? new Set() : COVERS;   // a menu from before the pictures may still be on screen
  const files = async () => { have = new Set(); if (await caches.has(BOX)) for (const r of await (await caches.open(BOX)).keys()) have.add(keyOf(r.url)); };
  const kept = g => have.has(keyOf(srcOf(g)));
  function draw() {
    const all = mine.filter(i => kept(REGISTRY[i]));
    shelf.hidden = !all.length || !(currentCat === 'all' && !search.value.trim() && !together);
    if (all.join() !== shown) { shown = all.join(); shelf.innerHTML = all.length ? `<div class="section-head"><span class="s-emoji">✈️</span><h2>On this device</h2><span class="count">${all.length}</span><p class="blurb">These play without Wi-Fi</p></div>` : '';   // only when the list changes, so a tap never lands on a card that was just replaced
      const grid = el('div', 'grid'); all.forEach(i => grid.append(makeCard(REGISTRY[i]))); shelf.append(grid); }
    document.querySelectorAll('.card').forEach(c => c.classList.toggle('kept', kept(REGISTRY[c.dataset.id])));
    document.body.classList.toggle('away', away);
    note.textContent = all.length ? 'No Wi-Fi right now. The games on the first shelf still play!' : 'No Wi-Fi right now.';
  }
  window.ArcadeOffline = { draw };

  // Is the internet really there? A tablet can be joined to Wi-Fi that goes nowhere.
  async function look() {
    let up = navigator.onLine;
    if (up) { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); try { up = (await fetch(new URL('sw.js?ping=' + Date.now(), root), { cache: 'no-store', signal: c.signal })).ok; } catch (e) { up = false; } clearTimeout(t); }
    away = !up; draw(); return up;
  }
  // one file, plus any script beside it, plus any Arcade game it opens in a frame of its own (the Puzzle Trail)
  async function fetchKeep(url, seen, deep) {
    const k = keyOf(url); if (seen.has(k)) return 0; seen.add(k);
    const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok || r.redirected) throw new Error('not found: ' + k);
    const text = /\.(html|js|webmanifest)$|\/$/.test(new URL(k).pathname) ? await r.clone().text() : ''; let size = text.length || (await r.clone().blob()).size;
    await (await caches.open(BOX)).put(k, r);
    if (!deep) return size;
    const local = new Set([...text.matchAll(/<script[^>]+src=["']([^"':]+\.js)(?:\?[^"']*)?["']/g)].map(m => new URL(m[1], url).href));
    for (const u of local) size += await fetchKeep(u, seen, false).catch(() => 0);
    if (/<iframe|createElement\(['"]iframe/.test(text)) { const games = new Map(Object.values(REGISTRY).map(g => [keyOf(srcOf(g)).split('/').pop(), srcOf(g)]));
      for (const m of new Set(text.match(/[\w-]+\.html/g) || [])) if (games.has(m) && !seen.has(keyOf(games.get(m)))) size += await fetchKeep(games.get(m), seen, false); }
    return size;
  }
  const menuFiles = () => [root.href, location.href.split('#')[0].split('?')[0], new URL('pad.js', base).href, new URL('amigo-theme.js', base).href, new URL('offline.js', base).href, new URL('arcade.webmanifest', root).href, new URL('arcade-icon-192.png', root).href];
  async function ready() {   // the worker must be in charge before anything counts as kept
    await navigator.serviceWorker.register(new URL('sw.js', root), { scope: root.pathname, updateViaCache: 'none' }); await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await Promise.race([new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })), new Promise(r => setTimeout(r, 3000))]);
  }
  async function keepThese(ids, say) {
    const seen = new Set(), bad = []; let size = 0, n = 0;
    await ready();
    for (const u of menuFiles()) size += await fetchKeep(u, seen, false);
    for (const i of ids) { say(`Keeping ${++n} of ${ids.length}: ${REGISTRY[i].name}`); try { size += await fetchKeep(srcOf(REGISTRY[i]), seen, true); if (PICS.has(i)) size += await fetchKeep(new URL('covers/' + i + '.webp', base).href, seen, false).catch(() => 0); } catch (e) { bad.push(i); if (e && e.name === 'QuotaExceededError') break; } }
    return { size, bad, seen };
  }
  async function drop() { await caches.delete(BOX); const r = await navigator.serviceWorker.getRegistration(root.href); if (r) await r.unregister(); }

  const picked = () => [...new Set([...mid.querySelectorAll('input:checked')].map(i => i.value))];
  function count() { const n = picked().length; $('keep-go').textContent = n ? `Keep ${n} game${n === 1 ? '' : 's'}` : 'Pick some games'; $('keep-go').disabled = busy || !n || away; $('keep-none').disabled = busy || !mine.length; }
  function show() {
    mid.innerHTML = '';
    if (apple && !standalone) { const t = el('p', 'tell'); t.textContent = 'On an iPad or iPhone, do this first: tap Share, then Add to Home Screen. Open the Arcade from that new icon and keep the games there. Games kept here in Safari will not show up in the icon.'; mid.append(t); }
    mid.append(el('p', '', 'Pick games to keep on this device. They will play in the car, on a plane, or anywhere with no Wi-Fi.'));
    const two = el('div', 'two'), f = el('button', '', '⭐ Pick kids’ favorites'); two.append(f); mid.append(two);
    f.onclick = () => { FAVES.forEach(i => mid.querySelectorAll(`input[value="${i}"]`).forEach(x => { x.checked = true; })); count(); if (!$('keep-go').disabled) $('keep-go').focus(); };
    for (const s of SECTIONS) { mid.append(el('h3', '', `${s.emoji} ${s.title}`)); for (const g of s.games) { const l = el('label'), c = el('input'); c.type = 'checkbox'; c.tabIndex = 0; c.value = g.id; c.checked = mine.includes(g.id); c.disabled = !!NEEDS_NET[g.id]; c.onchange = count;
      l.append(c, el('span', '', g.name), el('small', '', NEEDS_NET[g.id] ? 'needs Wi-Fi' : mine.includes(g.id) && kept(g) ? '✓ kept' : '')); mid.append(l); } }
    tell(away ? 'You need Wi-Fi to change this list.' : mine.length ? `${mine.length} game${mine.length === 1 ? '' : 's'} on this device now.` : 'No games kept yet.'); count(); box.classList.add('on'); document.body.classList.add('keeping');   // the menu behind is hidden, so a controller cannot wander into it
    document.body.style.overflow = 'hidden'; $('keep-x').focus(); mid.scrollTop = 0;
  }
  const hide = () => { if (busy) return; box.classList.remove('on'); document.body.classList.remove('keeping'); document.body.style.overflow = ''; open.focus(); };
  open.onclick = show; $('keep-x').onclick = hide; addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('on')) hide(); });
  $('keep-go').onclick = async () => {
    const ids = picked(); busy = true; count(); $('keep-x').disabled = true;
    try {
      const { size, bad, seen } = await keepThese(ids, tell); mine = ids.filter(i => !bad.includes(i)); write(MINE, mine); write(SEEN, Date.now());
      const c = await caches.open(BOX); for (const r of await c.keys()) if (!seen.has(keyOf(r.url))) await c.delete(r);   // games that were unticked
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      await files(); draw(); busy = false; if (mine.length) show(); tell(bad.length ? `Kept ${mine.length}. These did not fit or did not load: ${bad.map(i => REGISTRY[i].name).join(', ')}.` : `Ready! ${mine.length} game${mine.length === 1 ? '' : 's'} will play without Wi-Fi (${mb(size)}).`);
    } catch (e) { tell('That did not work. Check the Wi-Fi and try again.'); }
    busy = false; $('keep-x').disabled = false; count();
  };
  $('keep-none').onclick = async () => { busy = true; count(); await drop(); mine = []; write(MINE, mine); await files(); draw(); busy = false; show(); tell('All taken off. The games still play with Wi-Fi.'); };

  // no Wi-Fi: a game that is not kept says so instead of opening an empty page
  catalog.addEventListener('click', e => { const c = e.target.closest && e.target.closest('.card'); if (!away || !c || c.classList.contains('kept')) return; e.stopPropagation(); e.preventDefault(); note.textContent = `${REGISTRY[c.dataset.id].name} needs Wi-Fi. Pick a game from the first shelf.`; scrollTo(0, 0); }, true);
  addEventListener('online', look); addEventListener('offline', look); document.addEventListener('visibilitychange', () => { if (!document.hidden && !player.classList.contains('open')) look(); });
  (async () => {
    await files(); draw(); if (!mine.length) { if (!navigator.onLine) look(); return; }
    const up = await look();
    if (up) for (const i of mine) { const u = new URL('covers/' + i + '.webp', base).href; if (PICS.has(i) && !have.has(keyOf(u))) await fetchKeep(u, new Set(), false).catch(() => 0); }   // games kept before they had pictures
    if (up && Date.now() - read(SEEN, 0) > 6 * 3600e3) { try { const { bad } = await keepThese(mine, () => {}); if (!bad.length) write(SEEN, Date.now()); await files(); draw(); } catch (e) {} }   // new versions, a few times a day
  })();
})();
