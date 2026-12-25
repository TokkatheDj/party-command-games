// Coqui Route Cards play test (25 Dec 2026): node route_cards_tests/play-test.cjs [address]   Silent.
// Every card is solved HERE by trying every plan (shares nothing with the game's own maths), then played by touch at four sizes.
const path = require('path'), { pathToFileURL } = require('url'), pw = require('playwright');
const FILE = process.argv[2] || pathToFileURL(path.join(__dirname, '..', 'kids_apps', '2026-12-25-coqui-route-cards.html')).href;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
const DX = { 0: 0, 90: -1, 180: 0, 270: 1 }, DY = { 0: 1, 90: 0, 180: -1, 270: 0 };
function run(c, plan) { let x = c.start[0], y = c.start[1], d = c.face * 90, wet = false, off = false; const been = [x + ',' + y];
  for (const m of plan) { if (m === 'TL') d = (d + 90) % 360; else if (m === 'TR') d = (d + 270) % 360; else { x += DX[d]; y += DY[d]; been.push(x + ',' + y); if (x < 0 || y < 0 || x > 3 || y > 3) off = true; if (c.puddles.some(p => p[0] === x && p[1] === y)) wet = true; } }
  return { x, y, wet, off, good: !wet && !off && !!c.star && c.star[0] === x && c.star[1] === y && c.leaves.every(l => been.includes(l[0] + ',' + l[1])) }; }
function solve(c) { let level = [[]]; for (let n = 1; n <= 8; n++) { const next = []; for (const p of level) for (const m of ['F', 'TL', 'TR']) { const q = [...p, m], r = run(c, q); if (r.good) return q; if (!r.wet && !r.off) next.push(q); } level = next; } return null; }
(async () => {
  const b = await pw.chromium.launch({ args: ['--mute-audio'] });
  const maths = async () => { const p = await b.newPage(); await p.goto(FILE);
    const got = await p.evaluate(() => ({ cards: __route.CARDS, sur: Array.from({ length: 60 }, () => __route.surprise()), pre: Array.from({ length: 400 }, () => __route.predict(__route.CARDS[8])) }));
    got.cards.filter(c => !c.kind || c.kind === 'bug').forEach(c => ok(solve(c).length === c.moves, 'fewest moves of ' + c.title, solve(c)));
    const bug = got.cards[7]; ok(!run(bug, bug.shown).good, 'the mistake card starts wrong');
    let fixes = 0; bug.shown.forEach((m, i) => ['F', 'TL', 'TR'].forEach(k => { if (k !== m) { const q = bug.shown.slice(); q[i] = k; if (run(bug, q).good) fixes++; } })); ok(fixes === 1, 'exactly one single change fixes it', fixes);
    const badS = got.sur.filter(c => { const s = solve(c); return !s || s.length !== c.moves || s.length < 7; }); ok(!badS.length, '60 surprise cards: solvable, right goal, 7 or 8 moves', badS[0]);
    const badP = got.pre.filter(c => { const r = run({ ...c, star: null }, c.shown); return r.off || String(c.spots[c.answer]) !== r.x + ',' + r.y || new Set([...c.spots, c.start].map(String)).size !== 4; }); ok(!badP.length, '400 parking puzzles: the letter is right, no two the same', badP[0]);
    ok(new Set(got.pre.map(c => c.answer)).size === 3, 'the answer is not always the same letter'); await p.close(); };
  const play = async vp => {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true }), p = await ctx.newPage(), T = vp.width + 'x' + vp.height + ' ', errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (/no recording/.test(m.text())) errs.push(m.text()); });
    await p.goto(FILE); await p.waitForTimeout(200);
    const tap = async s => { const r = await p.locator(s).first().boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(40); };
    const st = () => p.evaluate(() => { const G = __route.G; return G && { c: G.c, plan: G.plan, busy: G.busy, done: G.done, sel: G.sel, msg: document.getElementById('msg').textContent, win: !document.getElementById('win').hidden, stars: document.getElementById('winStars').textContent, saved: __route.S.stars.slice() }; });
    const settle = () => p.waitForFunction(() => { const G = __route.G; return !G.busy; }, null, { timeout: 15000 });
    const keys = async plan => { for (const m of plan) await tap('.key[data-k="' + m + '"]'); };
    const won = () => p.waitForFunction(() => !document.getElementById('win').hidden, null, { timeout: 15000 });
    for (let i = 0; i < 13; i++) {
      const tag = T + 'card ' + (i + 1) + ' '; await p.locator('.lv').nth(i).click(); await p.waitForTimeout(430); let s = await st();
      const lay = await p.evaluate(() => { const q = [...document.querySelectorAll('#play button')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect()), f = document.querySelector('.stage svg').getBoundingClientRect(), pl = document.getElementById('play'); return { out: q.filter(r => r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).length, low: Math.min(...q.map(r => r.height)), thin: Math.min(...q.map(r => r.width)), floor: Math.min(f.width, f.height), scroll: pl.scrollHeight - pl.clientHeight }; });
      ok(lay.out === 0 && lay.low >= 44 && lay.thin >= 38 && lay.floor >= 200 && lay.scroll <= 1, tag + 'everything on screen and big enough', lay);
      if (i === 0) {
        await tap('#goBtn'); ok(/empty/.test((await st()).msg), tag + 'Go with no plan says so');
        await keys(['F', 'TR', 'B']); ok((await st()).plan.join() === 'F', tag + 'Take back');
        await tap('#goBtn'); await settle(); s = await st(); ok(/not on the star/.test(s.msg) && s.plan.join() === 'F' && !s.done, tag + 'too short: plan kept', s.msg);
        await keys(['F', 'F', 'F']); await tap('#goBtn'); await settle(); ok(/off the squares/.test((await st()).msg), tag + 'off the floor');
        await keys(['B', 'F', 'F', 'F', 'F', 'F', 'F']); s = await st(); ok(s.plan.length === 8 && /full/.test(s.msg), tag + 'eight moves at most', s.plan);
        await keys(Array(5).fill('B')); await tap('#goBtn'); await p.waitForTimeout(500); await tap('#goBtn'); s = await st(); ok(!s.busy && /Stopped/.test(s.msg), tag + 'Go becomes Stop', s.msg);
      }
      if (i === 3) { await keys(['F']); await tap('#goBtn'); await settle(); ok(/Splash/.test((await st()).msg), tag + 'puddle'); await tap('#hintBtn'); s = await st(); ok(/wet/.test(s.msg) && !/forward|left|right/i.test(s.msg), tag + 'hint nudges, never a move', s.msg); await keys(['B']); }
      if (i === 4) { await keys(['F', 'TR', 'F']); await tap('#goBtn'); await settle(); ok(/leaf is still waiting/.test((await st()).msg), tag + 'missed leaf'); await keys(['B', 'B', 'B']); }
      if (i === 10) { for (const plan of [['F'], solve(s.c)]) { await keys(plan); await tap('#hintBtn'); ok(/Where does the car park/.test((await st()).msg), tag + 'big-kid hint is the same for a wrong plan and a right one', (await st()).msg); await keys(plan.map(() => 'B')); } }
      if (s.c.kind === 'predict') {
        await tap('.key[data-k="' + 'ABC'[(s.c.answer + 1) % 3] + '"]'); await p.waitForTimeout(400); await settle(); ok(/Not that one/.test((await st()).msg), tag + 'wrong guess');
        await p.waitForFunction(() => !__route.G.done, null, { timeout: 9000 }); s = await st(); await tap('.key[data-k="' + 'ABC'[s.c.answer] + '"]'); await won(); s = await st(); ok(s.stars === '★★☆', tag + 'right second time: 2 stars', s.stars);
      } else {
        const ans = solve(s.c); if (i === 0) await keys([]);
        else if (s.c.kind === 'bug') { const k = ans.findIndex((m, j) => m !== s.c.shown[j]); await tap('.slot:nth-child(' + (k + 1) + ')'); await keys([ans[k]]); } else await keys(ans);
        await tap('#goBtn'); await won(); s = await st(); ok(s.stars === (i === 3 || i === 10 ? '★★☆' : '★★★') && s.saved[i] === (i === 3 || i === 10 ? 2 : 3), tag + 'won with the fewest moves', [s.stars, s.plan]);
      }
      await p.waitForTimeout(450); await tap('#winHome'); await p.waitForTimeout(430);
    }
    ok(/Every card done/.test(await p.locator('#total').textContent()), T + 'all done'); await p.reload(); ok(/Every card done/.test(await p.locator('#total').textContent()), T + 'kept after a reload');
    await p.locator('.lv').nth(1).click(); await p.waitForTimeout(300); for (const k of ['ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Enter']) await p.keyboard.press(k); await won(); ok((await st()).stars === '★★★', T + 'arrow keys and Enter win it too');
    ok(!errs.length, T + 'no errors, every line has a recording', errs.slice(0, 3)); await ctx.close(); };
  await Promise.all([maths(), ...[{ width: 375, height: 553 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1180, height: 780 }].map(play)]);
  await b.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); })();
