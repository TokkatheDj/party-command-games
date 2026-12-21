// Hickory's Wobble Scale, played in a real (muted) browser with real taps, the keyboard and a fake controller (20 Dec 2026).
// The game file and the shared pad.js, as the Arcade loads them. Every level is solved the way a child would:
// tap acorns onto the pans, Weigh!, then I found it! and the acorn.
//   node play-test.cjs              local files
//   node play-test.cjs live         the game + pad.js from GitHub Pages
const pw = require('C:/Users/tokka/Claude Local/cowork apps/node_modules/playwright');
const fs = require('fs'), path = require('path');
const LIVE = process.argv[2] === 'live';
const PAGES = 'https://tokkathedj.github.io/party-command-games/cowork%20apps/';
const LOCAL = path.join(__dirname, '..');
const GAME = 'kids_apps/2026-12-20-hickory-squirrel-wobble-scale.html';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(rel) {
  if (!LIVE) return fs.readFileSync(path.join(LOCAL, rel), 'utf8');
  const r = await fetch(PAGES + rel.split('/').map(encodeURIComponent).join('/') + '?nc=' + Date.now());
  if (!r.ok) throw new Error(rel + ' ' + r.status);
  return r.text();
}

(async () => {
  const game = await get(GAME), padjs = await get('pad.js');
  const html = game.replace(/<\/body>(?![\s\S]*<\/body>)/i, '<script src="http://scale.test/pad.js"></script></body>');
  console.log('(' + (LIVE ? 'live Pages files' : 'local files') + ')');
  const b = await pw.chromium.launch({ args: ['--mute-audio'] });
  async function open(w, h) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith('http://scale.test/game.html')) return r.fulfill({ status: 200, contentType: 'text/html', body: html });
      if (u.startsWith('http://scale.test/pad.js')) return r.fulfill({ status: 200, contentType: 'text/javascript', body: padjs });
      if (u.startsWith('http://scale.test/')) return r.fulfill({ status: 404, body: '' });
      return r.continue();
    });
    await p.addInitScript(() => {
      const gp = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
      window.__gp = gp;
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: () => [gp, null, null, null] });
      window.__spoken = [];
      try { speechSynthesis.speak = u => window.__spoken.push(u.text); } catch (e) {}
    });
    await p.goto('http://scale.test/game.html');
    await p.waitForTimeout(700);
    return { p, errs };
  }
  const press = async (p, i) => {
    await p.evaluate(i => { __gp.buttons[i].pressed = true; __gp.buttons[i].value = 1; __gp.timestamp++; }, i);
    await wait(70);
    await p.evaluate(i => { __gp.buttons[i].pressed = false; __gp.buttons[i].value = 0; __gp.timestamp++; }, i);
    await wait(160);
  };
  const st = p => p.evaluate(() => ({ C: S.C, left: S.left, where: S.where.slice(), done: S.done, mistakes: S.mistakes, hint: S.hint, msg: document.getElementById('msg').textContent }));
  const tapAcorn = async (p, i) => { await p.click(`.acorn[data-acorn="${i}"]`); await wait(380); };   // > the 350 ms double-tap guard

  // ---- every level, solved with taps (phone size) ----
  const { p, errs } = await open(375, 740);
  ok(await p.locator('#levels .lvbtn').count() === 8, 'home shows 8 levels');
  const levels = await p.evaluate(() => LEVELS);
  for (let lv = 0; lv < levels.length; lv++) {
    const L = levels[lv];
    await p.click(`#levels li:nth-child(${lv + 1}) button`); await wait(450);
    let s = await st(p), weighs = 0;
    while (s.C.length > 1) {
      const w = await p.evaluate(() => ENG.goodWeigh(S.C, S.n, S.left));
      for (let k = 0; k < w[0].length; k++) { await tapAcorn(p, w[0][k]); await tapAcorn(p, w[1][k]); }   // alternate: each lands on the emptier pan
      s = await st(p);
      const want = s.where.map((_, i) => w[0].includes(i) ? 'L' : w[1].includes(i) ? 'R' : 'T').join('');
      if (s.where.join('') !== want) { ok(false, `${L.name}: pans ${s.where.join('')} want ${want}`); break; }
      ok(!(await p.locator('#weighBtn').isDisabled()), `${L.name}: Weigh! is ready with ${w[0].length} on each side`);
      await p.click('#weighBtn'); await wait(250); weighs++;
      s = await st(p);
      if (weighs > L.w) break;
      // the pans move
      const t = await p.evaluate(() => document.getElementById('beam').style.transform);
      const side = await p.evaluate(() => S.log[S.log.length - 1].side);
      ok(side === 'E' ? t === 'none' : (side === 'L' ? /rotate\(-/.test(t) : /rotate\([0-9]/.test(t)), `${L.name}: beam shows "${side}" (${t})`);
      // re-placing the same acorns may not weigh again for free
      ok(await p.locator('#weighBtn').isDisabled(), `${L.name}: Weigh! waits until something moves`);
      await p.click('#emptyBtn'); await wait(150);
    }
    ok(weighs <= L.w && s.C.length === 1, `${L.name}: solved in ${weighs} of ${L.w} weighings`);
    const [ans, d] = s.C[0];
    await p.click('#foundBtn'); await wait(150);
    await tapAcorn(p, ans);
    if (L.mode === 'both') { ok(await p.locator('#choose').isVisible(), `${L.name}: heavier / hollow choice shows`); await p.click(d > 0 ? '#heavyBtn' : '#hollowBtn'); }
    await wait(1700);
    ok(await p.locator('#win').isVisible(), `${L.name}: win screen`);
    ok((await p.locator('#winStars').textContent()) === '★★★', `${L.name}: three stars`);
    await p.click('#winHomeBtn'); await wait(200);
  }
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('cowork-wobblescale-stars')));
  ok(Array.isArray(saved) && saved.length === 8 && saved.every(x => x === 3), 'stars saved for all 8 levels: ' + JSON.stringify(saved));
  ok((await p.locator('#total').textContent()).includes('Scale Champion'), 'home says Scale Champion');

  // ---- a guess before the scale has proven it costs a star and changes nothing else ----
  await p.click('#levels li:nth-child(4) button'); await wait(450);     // Four Acorns
  await p.click('#foundBtn'); await wait(150); await tapAcorn(p, 0);
  let s = await st(p);
  ok(s.mistakes === 1 && !s.done && s.C.length === 3 && !s.C.some(c => c[0] === 0), 'early guess: not the answer, costs a star, that acorn is out');
  ok(/not proven/.test(s.msg), 'early guess explains the scale has not proven it: ' + s.msg);
  ok((await p.locator('#liveStars').textContent()).startsWith('★★☆'), 'live stars drop to 2');
  ok(await p.locator('.acorn[data-acorn="0"] .tick').count() === 1, 'the guessed acorn gets a plain tick on a little level');
  await p.click('#foundBtn'); await wait(150); await tapAcorn(p, 0);
  s = await st(p);
  ok(s.mistakes === 1, 'tapping a ticked acorn costs nothing more');
  await p.click('#homeBtn'); await wait(150);

  // ---- uneven pans can't be weighed ----
  await p.click('#levels li:nth-child(5) button'); await wait(450);     // Six Acorns
  await tapAcorn(p, 0);
  ok(await p.locator('#weighBtn').isDisabled() && /Same number/.test(await p.locator('#weighBtn').textContent()), 'one acorn alone: Weigh! asks for the same number');
  await tapAcorn(p, 0);
  ok((await st(p)).where[0] === 'T', 'tapping an acorn on a pan puts it back on the table');
  // little hint sets up a good weighing
  await p.click('#hintBtn'); await wait(150);
  s = await st(p);
  const nl = s.where.filter(x => x === 'L').length, nr = s.where.filter(x => x === 'R').length;
  ok(nl > 0 && nl === nr && !(await p.locator('#weighBtn').isDisabled()), `little Hint sets up ${nl} v ${nr}`);
  ok(s.hint && (await p.locator('#liveStars').textContent()).startsWith('★★☆'), 'a Hint caps the stars at 2');
  await p.click('#homeBtn'); await wait(150);

  // ---- big-kid hint nudges, never sets the pans or names an acorn ----
  for (const lv of [6, 7, 8]) {
    await p.click(`#levels li:nth-child(${lv}) button`); await wait(450);
    await p.click('#hintBtn'); await wait(150);
    s = await st(p);
    ok(s.where.every(x => x === 'T') && !/acorn \d/i.test(s.msg) && /three/.test(s.msg), `big Hint level ${lv}: no pans set, no acorn named: ${s.msg.slice(0, 90)}...`);
    ok(await p.locator('.tick').count() === 0, `big level ${lv}: no plain ticks`);
    await p.click('#homeBtn'); await wait(150);
  }

  // ---- out of weighings and still unsure: picks narrow it down, the level still ends (no losing) ----
  await p.click('#levels li:nth-child(6) button'); await wait(450);     // Nine Acorns
  for (const pair of [[0, 1], [2, 3]]) { await tapAcorn(p, pair[0]); await tapAcorn(p, pair[1]); await p.click('#weighBtn'); await wait(200); await p.click('#emptyBtn'); await wait(120); }
  s = await st(p);
  ok(s.left === 0 && s.C.length > 1, `wasted weighings leave ${s.C.length} possible`);
  for (let k = 0; k < 9 && !(await st(p)).done; k++) {
    const cur = await st(p);
    const g = cur.C.length > 1 ? cur.C[0][0] : cur.C[0][0];
    await p.click('#foundBtn'); await wait(120); await tapAcorn(p, g);
  }
  await wait(1700);
  ok(await p.locator('#win').isVisible() && (await p.locator('#winStars').textContent()) === '★☆☆', 'guessing it out still ends, with one star');
  await p.click('#winHomeBtn'); await wait(150);

  // ---- phone fit: no sideways scroll, big enough targets, with every acorn on a pan ----
  await p.click('#levels li:nth-child(6) button'); await wait(450);
  for (let i = 0; i < 8; i++) await tapAcorn(p, i);
  const fit = await p.evaluate(() => {
    const sc = document.getElementById('play');
    const small = [...document.querySelectorAll('#play button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect())
      .filter(r => r.width < 44 || r.height < 44).length;
    return { over: sc.scrollWidth - sc.clientWidth, small };
  });
  ok(fit.over <= 0, `375 px: no sideways scroll (${fit.over})`);
  ok(fit.small === 0, `375 px: every button at least 44 px (${fit.small} small)`);
  await p.screenshot({ path: path.join(__dirname, 'shot-375-nine.png'), fullPage: false });
  await p.click('#homeBtn'); await wait(150);
  ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
  await p.close();

  // ---- the whole Two Acorns level with only the controller (D-pad + A) ----
  const c = await open(1280, 800);
  const q = c.p;
  await press(q, 13); await press(q, 0);           // menu: D-pad to the first level, A
  let on = await q.evaluate(() => !document.getElementById('play').hidden);
  if (!on) { await q.evaluate(() => document.querySelector('#levels button').focus()); await press(q, 0); on = await q.evaluate(() => !document.getElementById('play').hidden); }
  ok(on, 'controller opens a level');
  const focusTo = async (sel, max = 25) => {
    for (let k = 0; k < max; k++) { if (await q.evaluate(s => document.activeElement && document.activeElement.matches(s), sel)) return true; await press(q, 15); }
    return false;
  };
  ok(await focusTo('.acorn[data-acorn="0"]'), 'D-pad reaches acorn 1'); await press(q, 0);
  ok((await q.evaluate(() => S.where[0])) === 'L', 'A puts acorn 1 on the left pan');
  ok(await focusTo('.acorn[data-acorn="1"]'), 'D-pad reaches acorn 2'); await press(q, 0);
  ok((await q.evaluate(() => S.where[1])) === 'R', 'A puts acorn 2 on the right pan');
  ok(await focusTo('#weighBtn'), 'D-pad reaches Weigh!'); await press(q, 0);
  const heavy = await q.evaluate(() => S.C.length === 1 ? S.C[0][0] : -1);
  ok(heavy >= 0, 'controller weighing finds the heavy acorn');
  ok(await focusTo('#foundBtn'), 'D-pad reaches I found it!'); await press(q, 0);
  ok(await focusTo(`.acorn[data-acorn="${heavy}"]`), 'D-pad reaches the heavy acorn'); await press(q, 0);
  await wait(1700);
  ok(await q.locator('#win').isVisible(), 'controller-only win');
  ok(c.errs.length === 0, 'controller run: no page errors ' + c.errs.join(' | '));
  await q.screenshot({ path: path.join(__dirname, 'shot-1280-win.png') });

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
