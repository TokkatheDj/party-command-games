// Tumble's Glow Igloo play test (24 Dec 2026):  node tumble_igloo_tests/play-test.cjs [address] Plays every level by touch on four screen sizes with an answer worked out HERE, not by the game. Silent.
const path = require('path'), { pathToFileURL } = require('url');
const pw = require('playwright');      // run from the cowork apps folder, or set NODE_PATH to its node_modules
const GAME = pathToFileURL(path.join(__dirname, '..', 'kids_apps', '2026-12-24-tumble-polar-bear-glow-igloo.html')).href;
const FILE = process.argv[2] || GAME;      // or pass a web address
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
// every way to finish a painting, by plain search written for this test (shares nothing with the game's own counter)
function answers(adj, K, start) { const c = start.slice(), out = [];
  (function go(v) { if (out.length > 3) return; if (v === c.length) { out.push(c.slice()); return; } if (c[v] >= 0) { for (const u of adj[v]) if (u < v && c[u] === c[v]) return; go(v + 1); return; }
    for (let k = 0; k < K; k++) { let good = true; for (const u of adj[v]) if (c[u] === k) { good = false; break; } if (good) { c[v] = k; go(v + 1); c[v] = -1; } } })(0);
  return out.filter(a => adj.every((l, v) => l.every(u => a[u] !== a[v]))); }
(async () => {
  const b = await pw.chromium.launch({ args: ['--mute-audio'] });
  for (const vp of [{ width: 375, height: 553 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1180, height: 820 }]) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true }), p = await ctx.newPage(), errs = [], T = vp.width + 'x' + vp.height + ' '; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { window.__robot = 0; try { speechSynthesis.speak = () => { window.__robot++; }; } catch (e) { } });
    await p.goto(FILE); await p.waitForTimeout(300);
    const state = () => p.evaluate(() => { const G = __tumble.G; return G && { paint: G.paint.slice(), given: G.p.given, adj: G.p.adj, K: G.p.K, of: G.p.of, home: G.home, redo: G.redo, done: G.done, hinted: G.hinted, sel: G.sel, msg: document.getElementById('msg').textContent, big: !!G.lv.big, name: G.lv.name }; });
    const tapEl = async sel => { const r = await p.locator(sel).first().boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(70); };
    const tapBlock = async (s, blk) => tapEl('.cell[data-c="' + s.home[blk] + '"]');
    const pot = k => tapEl('.pot[data-k="' + k + '"]');
    const home = await p.evaluate(() => ({ tiles: document.querySelectorAll('#levels .lv').length, big: document.querySelectorAll('#levels .badge').length, play: document.getElementById('playBtn').getBoundingClientRect().bottom, vh: innerHeight, howOpen: document.querySelector('.how').open }));
    ok(home.tiles === 9 && home.big === 3 && home.play < home.vh && !home.howOpen, T + 'home: nine igloos, three marked Big kids, Play on screen, How to play closed', home);
    for (let lv = 0; lv < 9; lv++) {
      await p.locator('#levels .lv').nth(lv).click(); await p.waitForTimeout(480);
      let s = await state(); const tag = T + 'L' + (lv + 1) + ' ';
      const all = answers(s.adj, s.K, s.paint); ok(all.length === 1, tag + 'has exactly one answer (' + all.length + ')'); const ans = all[0];
      const lay = await p.evaluate(() => { const cs = [...document.querySelectorAll('.cell')].map(e => e.getBoundingClientRect()), st = document.getElementById('stage').getBoundingClientRect(), pl = document.getElementById('play'), bt = [...document.querySelectorAll('#play button:not(.cell)')].map(e => e.getBoundingClientRect());
        return { minW: Math.min(...cs.map(r => r.width)), l: Math.min(...cs.map(r => r.left)), r: Math.max(...cs.map(r => r.right)), t: Math.min(...cs.map(r => r.top)), bot: Math.max(...cs.map(r => r.bottom)), st: [st.left, st.top, st.right, st.bottom].map(Math.round), sx: pl.scrollWidth - pl.clientWidth, sy: pl.scrollHeight - pl.clientHeight, btn: Math.min(...bt.map(r => Math.min(r.width, r.height))), btnOut: bt.filter(r => r.left < 0 || r.right > innerWidth).length, vw: innerWidth, vh: innerHeight, lowBtn: Math.max(...bt.map(r => r.bottom)) }; });
      ok(lay.minW >= 44, tag + 'bricks at least 44 px wide', lay.minW); ok(lay.l >= lay.st[0] && lay.r <= lay.st[2] && lay.t >= lay.st[1] && lay.bot <= lay.st[3], tag + 'igloo inside its stage', lay);
      ok(lay.sx <= 0 && lay.btnOut === 0 && lay.btn >= 44, tag + 'no sideways scroll, buttons big and on screen', lay); ok(lay.lowBtn <= lay.vh + lay.sy + 1, tag + 'every control reachable', lay);
      const free = s.paint.map((k, i) => i).filter(i => s.paint[i] < 0), frozen = s.paint.map((k, i) => i).filter(i => s.given[i]);
      if (lv === 0) {      // the rules, by touch
        ok(/Tumble/.test(s.msg), tag + 'first igloo says hello', s.msg);
        await tapBlock(s, frozen[0]); let t = await state(); ok(t.paint[frozen[0]] === s.paint[frozen[0]] && t.redo === 0 && /frozen/.test(t.msg), tag + 'a frozen block stays and costs nothing', t.msg);
        const f = free.find(i => s.adj[i].some(u => s.paint[u] >= 0)), clashK = s.paint[s.adj[f].find(u => s.paint[u] >= 0)];
        await pot(clashK); await tapBlock(s, f); t = await state(); ok(t.paint[f] === -1 && t.redo === 1 && /Bump/.test(t.msg) && /Do-overs: 1\./.test(t.msg), tag + 'a paint that touches its own colour bumps back as a do-over', [t.paint[f], t.redo, t.msg]);
        await pot(-1); await tapBlock(s, f); t = await state(); ok(t.redo === 1 && /no paint to wipe/.test(t.msg), tag + 'wiping a bare block costs nothing', t.msg);
        await pot(ans[f]); await tapBlock(s, f); t = await state(); ok(t.paint[f] === ans[f] && t.redo === 1, tag + 'the right paint goes on');
        await tapBlock(s, f); t = await state(); ok(t.redo === 1 && /already/.test(t.msg), tag + 'the same paint again costs nothing', t.msg);
        await pot(-1); await tapBlock(s, f); t = await state(); ok(t.paint[f] === -1 && t.redo === 2 && /Wiped/.test(t.msg), tag + 'wiping your own paint is a do-over', [t.redo, t.msg]);
        const stars = await p.textContent('#now'); ok(stars === '★★☆', tag + 'two do-overs show two stars so far', stars);
      }
      if (lv === 2) {      // hints never point
        await tapEl('#hintBtn'); let t = await state(); const h1 = t.msg; ok(/touches two different colours/.test(h1) && t.hinted, tag + 'hint says what to look for', h1);
        await tapEl('#hintBtn'); t = await state(); ok(/Look (near the top|in the middle|near the bottom) of the igloo/.test(t.msg), tag + 'second hint says which part to look in', t.msg);
        const glow = await p.evaluate(() => ({ ring: __tumble.G.ring.getAttribute('visibility'), cls: [...document.querySelectorAll('#board .hit,#board .no,#board .glow')].length })); ok(glow.ring === 'hidden' && glow.cls === 0, tag + 'no block glows or is outlined by a hint', glow);
        ok(await p.textContent('#now') === '★★☆', tag + 'a hint caps the stars at 2');
      }
      if (lv === 6) {      // big kids: nudges only
        await tapEl('#hintBtn'); let t = await state(); ok(/No block is sure yet/.test(t.msg), tag + 'big-kid hint at the start asks a what-if', t.msg);
        await tapEl('#hintBtn'); t = await state(); ok(/No block is sure yet/.test(t.msg) && !/top|middle|bottom/.test(t.msg), tag + 'asking again never names a place', t.msg);
        // a legal but wrong paint: the hint says it cannot finish, without saying which block
        const w = free.map(i => [i, [0, 1, 2, 3].slice(0, s.K).find(k => k !== ans[i] && s.adj[i].every(u => s.paint[u] !== k))]).find(x => x[1] !== undefined);
        if (w) { await pot(w[1]); await tapBlock(s, w[0]); await tapEl('#hintBtn'); t = await state(); ok(/cannot be finished like this|no paint left/.test(t.msg), tag + 'after a wrong guess the hint says this painting cannot finish', t.msg); await pot(-1); await tapBlock(s, w[0]); }
      }
      // finish it with the answer worked out here
      s = await state(); let sel = s.sel;
      for (const i of free) { const now = (await state()).paint[i]; if (now === ans[i]) continue; if (sel !== ans[i]) { await pot(ans[i]); sel = ans[i]; } await tapBlock(s, i); }
      let e = await state(); ok(e.done && e.paint.join() === ans.join(), tag + 'painting the answer by touch finishes the igloo', [e.done, e.msg]);
      ok(await p.evaluate(() => __tumble.proves(__tumble.G.p, __tumble.G.paint)) && await p.evaluate(() => document.getElementById('stage').classList.contains('lit')), tag + 'the finished igloo keeps the rule and glows');
      const want = lv === 0 ? 2 : (lv === 2 || lv === 6) ? 2 : 3, saved = await p.evaluate(i => __tumble.S.stars[i], lv); ok(saved === want, tag + 'stars saved the moment they are earned (' + want + ')', saved);
      await p.waitForTimeout(2400); const card = await p.evaluate(() => ({ open: !document.getElementById('win').hidden, t: document.getElementById('winTitle').textContent, txt: document.getElementById('winText').textContent, next: !document.getElementById('nextBtn').hidden, fits: [...document.querySelectorAll('#win button')].filter(x => !x.hidden).every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; }) }));
      ok(card.open && card.fits && card.next === (lv < 8) && !/\b1 (blocks|do-overs)\b/.test(card.txt), tag + 'win card', card);
      if (lv === 3) { await p.locator('#nextBtn').click(); await p.waitForTimeout(300); const t = await state(); ok(t.name === 'Four Paints' && !t.done && /four paints/.test(t.msg), tag + 'Next igloo opens the next one', [t.name, t.msg]); }
      if (lv === 5) { await p.locator('#againBtn').click(); await p.waitForTimeout(300); const t = await state(); ok(t.name === 'Snow Fort' && !t.done && t.paint.join() !== e.paint.join(), tag + 'New igloo, same size gives a fresh one'); }
      await p.evaluate(() => document.getElementById('winHome').click()); await p.waitForTimeout(150); if (!(await p.evaluate(() => !document.getElementById('home').hidden))) { await p.locator('#homeBtn').click(); await p.waitForTimeout(150); }
    }
    const end = await p.evaluate(() => ({ total: document.getElementById('total').textContent, stars: [...document.querySelectorAll('#levels .lvstars')].map(e => e.textContent).join(' ') })); ok(/Every igloo is glowing! Stars: 24 of 27/.test(end.total), T + 'home shows every igloo glowing with the stars earned', end);
    await p.reload(); await p.waitForTimeout(250); ok(/24 of 27/.test(await p.textContent('#total')), T + 'stars survive a reload');
    ok(!errs.length && !(await p.evaluate(() => window.__robot)), T + 'no page errors, browser robot voice never used', errs.slice(0, 3)); await ctx.close();
  }
  // going Home during the glow must not pop the win card later; a leftover timer belongs to its own igloo
  { const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.goto(FILE); await p.evaluate(() => { __tumble.start(0); const G = __tumble.G; G.paint.forEach((k, i) => { if (k < 0) { __tumble.pick(G.p.answer[i]); __tumble.tapBlock(i); } }); document.getElementById('homeBtn').click(); __tumble.start(1); }); await p.waitForTimeout(2700);
    ok(await p.evaluate(() => document.getElementById('win').hidden && !__tumble.G.done), 'a win card from the last igloo does not appear on the next one'); await p.close(); }
  // keyboard: numbers pick paints, arrows move, Enter paints
  { const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); await p.goto(FILE); await p.evaluate(() => __tumble.start(1)); await p.keyboard.press('2'); await p.keyboard.press('ArrowDown'); const f1 = await p.evaluate(() => document.activeElement.dataset.c); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight'); const f2 = await p.evaluate(() => document.activeElement.dataset.c);
    const ring = await p.evaluate(() => __tumble.G.ring.getAttribute('visibility')); await p.keyboard.press('Enter'); const st = await p.evaluate(() => ({ sel: __tumble.G.sel, moved: __tumble.G.moves + (/frozen|already/.test(document.getElementById('msg').textContent) ? 1 : 0) }));
    ok(st.sel === 1 && f1 !== undefined && f2 !== undefined && f1 !== f2 && ring === 'visible' && st.moved >= 1, 'keyboard: 2 picks blue, arrows move a visible ring between blocks, Enter paints', [st, f1, f2, ring]); await p.close(); }
  await b.close(); console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASS ' + pass); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASHED ' + e.message.slice(0, 500)); process.exit(2); });
