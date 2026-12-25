// Coqui Route Cards with a pretend controller, through the home server's own pad.js:  node route_cards_tests/pad-test.cjs   Silent.
const pw = require('playwright'), U = process.argv[2] || 'http://localhost:8080/kids_apps/2026-12-25-coqui-route-cards.html';
(async () => { let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m, c || x === undefined ? '' : JSON.stringify(x)); };
  const b = await pw.chromium.launch({ args: ['--mute-audio'] }), p = await b.newPage({ viewport: { width: 1180, height: 780 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const P = window.__pad = { id: 'Pretend pad', index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    navigator.getGamepads = () => [P, null, null, null]; addEventListener('load', () => { const e = new Event('gamepadconnected'); e.gamepad = P; dispatchEvent(e); }); });
  await p.goto(U); await p.waitForFunction(() => window.AmigoPad); await p.waitForTimeout(500);
  const press = async i => { await p.evaluate(i => { __pad.buttons[i] = { pressed: true, touched: true, value: 1 }; __pad.timestamp++; }, i); await p.waitForTimeout(110); await p.evaluate(i => { __pad.buttons[i] = { pressed: false, touched: false, value: 0 }; __pad.timestamp++; }, i); await p.waitForTimeout(130); };
  const A = 0, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
  for (let k = 0; k < 6 && !await p.evaluate(() => __route.G); k++) await press(A);
  ok(await p.evaluate(() => !!__route.G), 'A starts a card from the title page');
  await p.evaluate(() => __route.start(1)); await press(UP); await press(LEFT); await press(DOWN); await press(UP);
  ok(await p.evaluate(() => __route.G.plan.join()) === 'F,F', 'D-pad adds moves, down takes one back', await p.evaluate(() => __route.G.plan)); await press(RIGHT); await press(UP); await press(START);
  ok(await p.waitForFunction(() => !document.getElementById('win').hidden, null, { timeout: 9000 }).then(() => true, () => false), 'Start drives the plan and it wins'); await p.waitForTimeout(500);
  for (let k = 0; k < 3 && await p.evaluate(() => __route.G.i === 1); k++) await press(A); ok(await p.evaluate(() => __route.G.i === 2), 'A goes on to the next card');
  await p.evaluate(() => __route.start(8)); await p.waitForTimeout(300); await press(RIGHT); await press(RIGHT);
  ok(await p.evaluate(() => document.activeElement.textContent === 'B'), 'the D-pad goes along A, B and C', await p.evaluate(() => document.activeElement.textContent)); await press(A);
  ok(await p.evaluate(() => __route.G.busy || __route.G.done), 'A picks the letter and the car drives'); ok(!errs.length, 'no errors', errs);
  await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0); })();
