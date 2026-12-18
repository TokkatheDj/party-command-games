// Candy Math with a game controller (18 Dec 2026). Replaces the 30 Nov amigo-arcade-tests/candy-dpad test, which
// tested the old Arcade-only d-pad add-on (the controller code moved into the game on 15 Dec).
// The real game file and the real shared pad.js (as the Arcade loads them), driven by a fake Xbox controller
// through navigator.getGamepads - the way a real controller reaches the page. Muted.
//   node candy-pad-test.cjs              local files
//   node candy-pad-test.cjs live         the game + pad.js from GitHub Pages (what the students' Arcade loads)
const pw = require('C:/Users/tokka/Claude Local/cowork apps/node_modules/playwright');
const fs = require('fs'), path = require('path');
const LIVE = process.argv[2] === 'live';
const PAGES = 'https://tokkathedj.github.io/party-command-games/cowork%20apps/';
const LOCAL = path.join(__dirname, '..');
const SOLS = JSON.parse(fs.readFileSync(path.join(__dirname, 'puz-sols.json'), 'utf8'));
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
  const game = await get('kids_apps/2026-10-27-amigos-candy-math.html'), padjs = await get('pad.js');
  const html = game.replace(/<\/body>/i, '<script src="http://candy.test/pad.js"></script></body>');   // as the Arcade loader adds it
  console.log('(' + (LIVE ? 'live Pages files' : 'local files') + ')');
  const b = await pw.chromium.launch({ args: ['--mute-audio'] });

  async function open(w, h) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith('http://candy.test/game.html')) return r.fulfill({ status: 200, contentType: 'text/html', body: html });
      if (u.startsWith('http://candy.test/pad.js')) return r.fulfill({ status: 200, contentType: 'text/javascript', body: padjs });
      if (u.startsWith('http://candy.test/')) return r.fulfill({ status: 404, body: '' });
      return r.continue();
    });
    await p.addInitScript(() => {
      const gp = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
      window.__gp = gp;
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: () => [gp, null, null, null] });
      try { speechSynthesis.speak = () => {}; } catch (e) {}
      HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    });
    await p.goto('http://candy.test/game.html');
    await p.waitForTimeout(900);
    return { p, errs };
  }
  // press buttons together (indexes: 0 A, 1 B, 9 Start, 12 up, 13 down, 14 left, 15 right)
  const press = async (p, ...idx) => {
    await p.evaluate(ix => ix.forEach(i => { __gp.buttons[i].pressed = true; __gp.buttons[i].value = 1; __gp.timestamp++; }), idx);
    await wait(70);
    await p.evaluate(ix => ix.forEach(i => { __gp.buttons[i].pressed = false; __gp.buttons[i].value = 0; __gp.timestamp++; }), idx);
    await wait(150);
  };
  const A = p => press(p, 0), B = p => press(p, 1);
  const dirs = (dr, dc) => [...(dr < 0 ? [12] : dr > 0 ? [13] : []), ...(dc < 0 ? [14] : dc > 0 ? [15] : [])];
  // D-pad round the title card until `sel` has the controller's highlight
  async function dpadTo(p, sel) {
    for (let n = 0; n < 30; n++) {
      const s = await p.evaluate(sel => {
        const t = document.querySelector(sel), a = document.activeElement;
        if (!t) return { gone: true };
        if (a === t) return { here: true };
        const tr = t.getBoundingClientRect();
        if (!a || a === document.body || !a.getBoundingClientRect) return { dr: 1, dc: 0 };
        const ar = a.getBoundingClientRect(), dy = (tr.top + tr.height / 2) - (ar.top + ar.height / 2), dx = (tr.left + tr.width / 2) - (ar.left + ar.width / 2);
        return Math.abs(dy) > 12 ? { dr: Math.sign(dy), dc: 0 } : { dr: 0, dc: Math.sign(dx) };
      }, sel);
      if (s.gone) return false;
      if (s.here) return true;
      await press(p, ...dirs(s.dr, s.dc));
    }
    return false;
  }
  // move the yellow box to (r, c), one D-pad press (or two together, for a diagonal) at a time
  async function boxTo(p, r, c) {
    for (let n = 0; n < 20; n++) {
      const cur = await p.evaluate(() => padCur && { r: padCur.r, c: padCur.c });
      if (!cur) { await press(p, 13); continue; }   // the first press only shows the box
      if (cur.r === r && cur.c === c) return true;
      await press(p, ...dirs(Math.sign(r - cur.r), Math.sign(c - cur.c)));
    }
    return false;
  }
  // make a chain with the controller: box to the first cell, A, D-pad along the cells, A again
  async function chainPad(p, cells) {
    if (!await boxTo(p, cells[0][0], cells[0][1])) return 'box did not reach the start';
    await A(p);
    for (let i = 1; i < cells.length; i++) await press(p, ...dirs(cells[i][0] - cells[i - 1][0], cells[i][1] - cells[i - 1][1]));
    const len = await p.evaluate(() => chain.length);
    if (len !== cells.length) return 'chain had ' + len + ' of ' + cells.length;
    await A(p); await p.waitForTimeout(1300);   // merge + falling candies
    return '';
  }
  // steer the right-stick pointer onto `sel`, then A clicks it
  async function pointTo(p, sel) {
    for (let n = 0; n < 200; n++) {
      const s = await p.evaluate(sel => {
        const t = document.querySelector(sel).getBoundingClientRect(), c = [...document.querySelectorAll('div[aria-hidden="true"]')].find(d => /translate/.test(d.style.transform) && d.style.borderRadius === '50%');
        const m = c && c.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px/);
        const x = m ? +m[1] : innerWidth / 2, y = m ? +m[2] : innerHeight / 2;
        const tx = t.left + t.width / 2, ty = t.top + t.height / 2;
        return { inside: !!m && x > t.left + 4 && x < t.right - 4 && y > t.top + 4 && y < t.bottom - 4, dx: tx - x, dy: ty - y };
      }, sel);
      if (s.inside) { await p.evaluate(() => { __gp.axes[2] = 0; __gp.axes[3] = 0; }); await wait(80); await A(p); return true; }
      const d = Math.hypot(s.dx, s.dy) || 1, f = d > 60 ? 1 : 0.45;
      await p.evaluate(([x, y]) => { __gp.axes[2] = x; __gp.axes[3] = y; }, [s.dx / d * f, s.dy / d * f]);
      await wait(30);
    }
    await p.evaluate(() => { __gp.axes[2] = 0; __gp.axes[3] = 0; });
    return false;
  }

  // ---------- 1. Title card, Classic, a chain, a diagonal, B lets go ----------
  {
    const { p, errs } = await open(1280, 800);
    ok(await p.evaluate(() => state === 'title'), 'opens on the title card');
    for (const m of ['classic', 'relax', 'race', 'target', 'puzzle']) {
      const reached = await dpadTo(p, '[data-mode="' + m + '"]');
      if (reached) await A(p);
      ok(reached && await p.evaluate(m => gameMode === m && document.querySelector('[data-mode="' + m + '"]').getAttribute('aria-pressed') === 'true', m),
        'D-pad + A picks the ' + m + ' mode');
    }
    ok(await dpadTo(p, '[data-mode="classic"]'), 'back to Classic with the D-pad'); await A(p);
    const bq = await dpadTo(p, '#bigQBtn'); if (bq) await A(p);
    ok(bq && await p.evaluate(() => bigQ === true), 'D-pad + A turns on Big-kid questions');
    ok(await dpadTo(p, '#ovBtn'), 'D-pad reaches Play!'); await A(p); await p.waitForTimeout(700);
    ok(await p.evaluate(() => state === 'play' && gameMode === 'classic'), 'A on Play! starts Classic');

    // a straight pair and a diagonal pair, found on the board
    const pairs = await p.evaluate(() => {
      const out = { straight: null, diag: null };
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const r2 = r + dr, c2 = c + dc; if (r2 >= ROWS || c2 < 0 || c2 >= COLS) continue;
        if (grid[r][c] && grid[r2][c2] && grid[r][c].v === grid[r2][c2].v) {
          const k = dr && dc ? 'diag' : 'straight'; if (!out[k]) out[k] = [[r, c], [r2, c2]];
        }
      }
      return out;
    });
    const m0 = await p.evaluate(() => moves);
    if (pairs.straight) { const e = await chainPad(p, pairs.straight); ok(!e && await p.evaluate(m0 => moves === m0 + 1, m0), 'D-pad chain of two merges' + (e ? ': ' + e : '')); }
    else ok(false, 'board had a straight pair');
    await p.evaluate(() => { if (coachOpen) { closeCoach(); } });
    const diag = await p.evaluate(() => {   // look again: the board changed
      for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) for (const dc of [1, -1]) {
        const c2 = c + dc; if (c2 < 0 || c2 >= COLS) continue;
        if (grid[r][c] && grid[r + 1][c2] && grid[r][c].v === grid[r + 1][c2].v) return [[r, c], [r + 1, c2]];
      } return null;
    });
    if (diag) {
      const m1 = await p.evaluate(() => moves), e = await chainPad(p, diag);
      ok(!e && await p.evaluate(m1 => moves === m1 + 1, m1), 'two D-pad arrows together make a diagonal step' + (e ? ': ' + e : ''));
    } else console.log('note: no diagonal pair on this board, diagonal step not tried');
    await p.evaluate(() => { if (coachOpen) closeCoach(); });
    // A starts, B lets go without merging
    const pair = await p.evaluate(() => { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) if (grid[r][c] && grid[r][c + 1] && grid[r][c].v === grid[r][c + 1].v) return [[r, c], [r, c + 1]]; return null; });
    if (pair) {
      await boxTo(p, ...pair[0]); await A(p); await press(p, 15);
      const before = await p.evaluate(() => ({ len: chain.length, moves }));
      await B(p);
      const after = await p.evaluate(() => ({ len: chain.length, open: padOpen, moves }));
      ok(before.len === 2 && after.len === 0 && !after.open && after.moves === before.moves, 'B lets go of a chain without merging');
    }

    // ---------- a big-kid question answered with the controller ----------
    await p.evaluate(() => { if (coachOpen) closeCoach(); lastVals = [4, 4, 4]; askCoach(); });
    await p.waitForTimeout(650);   // the game ignores taps in the first half second
    const q = await p.evaluate(() => {
      const t = document.querySelector('#bubble p').textContent.replace(/\s+/g, ' ');
      let m, ans = null;
      if ((m = t.match(/(\d+) \+ \? = (\d+)/))) ans = +m[2] - +m[1];
      else if ((m = t.match(/(\d+) \+ (\d+) = \?/))) ans = +m[1] + +m[2];
      else if ((m = t.match(/(\d+) × (\d+) = \?/))) ans = +m[1] * +m[2];
      return { t, ans, vals: [...document.querySelectorAll('#bubble .choices button')].map(b => +b.dataset.v), score };
    });
    ok(q.ans !== null && q.vals.includes(q.ans), 'big-kid question is up: "' + q.t + '"');
    await A(p);   // lights the middle answer
    ok(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('pick')), 'first A lights an answer');
    const wrongI = q.vals.findIndex(v => v !== q.ans), rightI = q.vals.indexOf(q.ans);
    const goAnswer = async i => { for (let n = 0; n < 4; n++) { const cur = await p.evaluate(() => [...document.querySelectorAll('#bubble .choices button')].indexOf(document.activeElement)); if (cur === i) return true; await press(p, cur < i ? 15 : 14); } return false; };
    if (await goAnswer(wrongI)) { await A(p); }
    ok(await p.evaluate(i => document.querySelectorAll('#bubble .choices button')[i].disabled && coachOpen && /\w/.test(document.querySelector('#bubble .qhint').textContent), wrongI),
      'A on a wrong answer greys it out and Amigo says try again');
    await press(p, rightI < wrongI ? 14 : 15);
    if (!await goAnswer(rightI)) { await A(p); await goAnswer(rightI); }
    await A(p); await p.waitForTimeout(800);
    ok(await p.evaluate(s => !coachOpen && score > s, q.score), 'A on the right answer closes the question with a bonus');
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
    await p.close();
  }

  // ---------- 2. Target: a bullseye made with the controller ----------
  {
    const { p, errs } = await open(1280, 800);
    await dpadTo(p, '[data-mode="target"]'); await A(p);
    await dpadTo(p, '#ovBtn'); await A(p); await p.waitForTimeout(700);
    ok(await p.evaluate(() => state === 'play' && gameMode === 'target' && /🎯/.test(document.getElementById('clock').textContent)), 'Target starts from the controller, goal shown');
    const pair = await p.evaluate(() => { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) if (grid[r][c] && grid[r][c + 1] && grid[r][c].v === grid[r][c + 1].v) return [[r, c], [r, c + 1], grid[r][c].v * 2]; return null; });
    if (pair) {
      await p.evaluate(g => { goal = g; showGoal(); }, pair[2]);   // aim the target at a pair on the board
      const e = await chainPad(p, pair.slice(0, 2));
      ok(!e && await p.evaluate(() => bulls === 1), 'D-pad chain that adds up to the target is a bullseye' + (e ? ': ' + e : ''));
    } else ok(false, 'board had a pair for the target');
    ok(!errs.length, 'no page errors in Target' + (errs.length ? ': ' + errs[0] : ''));
    await p.close();
  }

  // ---------- 3. Puzzles: pick, solve, Next puzzle, Undo with the pointer ----------
  for (const [w, h] of [[1280, 800], [844, 390]]) {
    const { p, errs } = await open(w, h), tag = ' (' + w + 'x' + h + ')';
    await dpadTo(p, '[data-mode="puzzle"]'); await A(p);
    const pick = await dpadTo(p, '[data-puz="0"]'); if (pick) await A(p);
    ok(pick && await p.evaluate(() => puz === 0), 'D-pad + A picks Puzzle 1' + tag);
    await dpadTo(p, '#ovBtn'); await A(p); await p.waitForTimeout(700);
    ok(await p.evaluate(() => state === 'play' && gameMode === 'puzzle'), 'Puzzle 1 starts' + tag);
    let e = '';
    for (const ch of SOLS[0]) { e = await chainPad(p, ch.map(i => [Math.floor(i / 5), i % 5])); if (e) break; }
    await p.waitForTimeout(1200);
    ok(!e && await p.evaluate(() => puzWon && state === 'over'), 'Puzzle 1 solved with D-pad moves' + tag + (e ? ': ' + e : ''));
    await A(p); await p.waitForTimeout(400);
    let st = await p.evaluate(() => ({ puz, state }));
    if (st.state === 'over') { await press(p, 9); await p.waitForTimeout(400); st = await p.evaluate(() => ({ puz, state })); }
    ok(st.puz === 1 && st.state === 'play', 'A on the card goes to the next puzzle' + tag + ' (got puzzle ' + (st.puz + 1) + ', ' + st.state + ')');
    // one move, then Undo with the right-stick pointer (the D-pad drives the board in play)
    const c0 = SOLS[1][0].map(i => [Math.floor(i / 5), i % 5]);
    e = await chainPad(p, c0);
    const mid = await p.evaluate(() => ({ left: puzLeft, g: JSON.stringify(grid.map(r => r.map(t => t && t.v))) }));
    const hit = !e && await pointTo(p, '#btnShuffle');
    await p.waitForTimeout(500);
    const back = await p.evaluate(() => ({ left: puzLeft, n: puzHist.length }));
    ok(!e && hit && back.left === mid.left + 1 && back.n === 0, 'right-stick pointer + A presses Undo' + tag + (e ? ': ' + e : ''));
    ok(!errs.length, 'no page errors in Puzzles' + tag + (errs.length ? ': ' + errs[0] : ''));
    await p.close();
  }

  await b.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
