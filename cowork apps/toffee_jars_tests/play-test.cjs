const { chromium } = require('C:/Users/tokka/Claude Local/cowork apps/node_modules/playwright');
const FILE = 'file:///C:/Users/tokka/Claude Local/cowork apps/kids_apps/2026-12-22-toffee-badger-cookie-jars.html';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch({ args: ['--mute-audio'] });
  for (const vp of [{ width: 375, height: 553 }, { width: 390, height: 844 }, { width: 740, height: 360 }, { width: 1280, height: 800 }]) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, isMobile: vp.width < 800 });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { try { speechSynthesis.speak = () => {}; } catch (e) {} });
    await p.goto(FILE); await p.waitForTimeout(400);
    const tapJar = async i => { const r = await p.locator(`#shelf .jar[data-i="${i}"]`).boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height - 20); await p.waitForTimeout(60); };
    for (let lv = 0; lv < 7; lv++) {
      await p.locator('#levels .lv').nth(lv).click(); await p.waitForTimeout(500);
      const info = await p.evaluate(() => ({ opt: S.opt, limit: S.limit, n: S.J.length, big: !!S.L.big, min: S.L.min, max: S.L.max, J: S.J.join('|') }));
      ok(info.opt >= info.min && info.opt <= info.max, `${vp.width} L${lv + 1} opt ${info.opt} outside ${info.min}-${info.max}`);
      // layout: jars inside the viewport, >= 44 wide, no sideways scroll, action buttons reachable
      const lay = await p.evaluate(() => { const js = [...document.querySelectorAll('#shelf .jar')].map(j => j.getBoundingClientRect());
        const sc = document.querySelector('#gameScr');
        return { minW: Math.min(...js.map(r => r.width)), left: Math.min(...js.map(r => r.left)), right: Math.max(...js.map(r => r.right)), top: Math.min(...js.map(r => r.top)),
          sx: sc.scrollWidth - sc.clientWidth, canReach: sc.scrollHeight - sc.clientHeight, btnMin: Math.min(...[...document.querySelectorAll('#game button')].map(x => Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height))),
          over: (() => { const a = document.querySelector('#shelfWrap').getBoundingClientRect(), c = document.querySelector('.pills').getBoundingClientRect(); return a.top < c.bottom - 1 && a.left < c.right && c.left < a.right && !(matchMedia('(orientation:landscape) and (max-height:520px)').matches); })() }; });
      ok(lay.minW >= 44, `${vp.width} L${lv + 1} jar width ${lay.minW}`); ok(lay.left >= 0 && lay.right <= vp.width, `${vp.width} L${lv + 1} jars off screen ${lay.left} ${lay.right}`);
      ok(lay.sx <= 0, `${vp.width} L${lv + 1} sideways scroll`); ok(lay.btnMin >= 44, `${vp.width} L${lv + 1} small button ${lay.btnMin}`); ok(lay.top >= 0, `${vp.width} L${lv + 1} jar top cut ${lay.top}`);
      if (lv === 0 && vp.width === 390) {
        // bad drops: empty lift, wrong kind, put back costs nothing
        const e = await p.evaluate(() => S.J.findIndex(s => !s.length)); await tapJar(e);
        ok(await p.evaluate(() => S.held) === -1 && /empty/.test(await p.textContent('#say')), 'empty lift message');
        const pair = await p.evaluate(() => { for (let i = 0; i < S.J.length; i++) for (let j = 0; j < S.J.length; j++) if (i !== j && S.J[i].length && S.J[j].length && !canDrop(S.J, i, j, S.L.h)) return [i, j]; return null; });
        if (pair) { await tapJar(pair[0]); await p.waitForTimeout(300); ok(await p.evaluate(() => S.held) === pair[0], 'lift'); const lifted = await p.evaluate(() => { const c = document.querySelector('.ck.held'); return c ? c.getBoundingClientRect().bottom < c.parentElement.getBoundingClientRect().top + 8 : false; });
          ok(lifted, 'held cookie sits above its jar'); await p.screenshot({ path: require('os').tmpdir() + '/toffee-held.png' });
          await tapJar(pair[1]); ok(await p.evaluate(() => S.moves) === 0 && /full|different/.test(await p.textContent('#say')), 'bad drop refused: ' + await p.textContent('#say'));
          await tapJar(pair[0]); ok(await p.evaluate(() => S.held === -1 && S.moves === 0), 'put back is free'); }
        // hint rings
        await p.click('#hintBtn'); ok(await p.locator('#shelf .from').count() === 1 && await p.locator('#shelf .to').count() === 1, 'little hint rings');
        ok(!/\d/.test((await p.textContent('#say'))), 'hint text has no numbers');
      }
      if (info.big && vp.width === 390) {
        await p.click('#hintBtn'); ok(await p.locator('#shelf .from,#shelf .to').count() === 0, 'big hint has no rings');
        const t = await p.textContent('#say'); ok(/^Big-kid tip/.test(t) && !/jar \d|Jar \d/.test(t), 'big hint nudges: ' + t);
        // waste moves until out: shuttle a cookie back and forth
        let guard = 0; while (await p.evaluate(() => S.moves < S.limit && !S.over && !S.busy) && guard++ < 60) {
          const mv = await p.evaluate(() => { for (let i = 0; i < S.J.length; i++) for (let j = 0; j < S.J.length; j++) if (canDrop(S.J, i, j, S.L.h) && !jarDone(S.J[i], S.L.h)) { const N = S.J.slice(); const c = N[i].slice(-1); N[i] = N[i].slice(0, -1); N[j] += c; if (!solved(N, S.L.h)) return [i, j]; } return null; });
          if (!mv) break; await tapJar(mv[0]); await tapJar(mv[1]); }
        const out = await p.evaluate(() => S.busy);
        if (out) { ok(/Out of moves/.test(await p.textContent('#say')), 'out of moves message'); await p.waitForTimeout(1800); ok(await p.evaluate(() => S.moves === 0 && S.J.join('|') === S.start.join('|') && !S.busy), 'hopped back to start'); }
        else { await p.click('#againBtn'); await p.waitForTimeout(200); }
        ok(await p.evaluate(() => S.J.join('|')) === info.J, 'same mix after reset');
      }
      // solve with the engine's plan using real taps
      let steps = 0; while (!(await p.evaluate(() => S.over)) && steps++ < 40) { const f = await p.evaluate(() => solve(S.J, S.L.h).first); if (!f) break; await tapJar(f[0]); await tapJar(f[1]); }
      const usedHint = await p.evaluate(() => S.hint);
      ok(await p.evaluate(() => S.over && S.moves === S.opt), `${vp.width} L${lv + 1} solved in opt (${await p.evaluate(() => S.moves + '/' + S.opt)})`);
      await p.waitForTimeout(1100);
      ok(await p.isVisible('#result'), `${vp.width} L${lv + 1} result shown`);
      const st = (await p.textContent('#rStars')).split('★').length - 1; ok(st === (usedHint ? 2 : 3), `${vp.width} L${lv + 1} stars ${st} hint ${usedHint}`);
      ok(!/\b1 (moves|stars|cookies)\b/.test(await p.textContent('#result')), 'plural');
      const rb = await p.evaluate(() => [...document.querySelectorAll('#result button')].filter(x => x.getClientRects().length).every(x => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight + 1 || document.querySelector('#result').scrollHeight > innerHeight; }));
      ok(rb, 'result buttons reachable');
      await p.click('#rHome'); await p.waitForTimeout(450);
    }
    ok((await p.textContent('#levels')).split('★').length - 1 >= 14, `${vp.width} stars saved on home`);
    ok(errs.length === 0, `${vp.width} page errors ${errs}`);
    if (vp.width === 390) await p.screenshot({ path: require('os').tmpdir() + '/toffee-home.png' });
    await ctx.close();
  }
  // keyboard only (what pad.js sends): win level 1
  { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage();
    await p.goto(FILE); await p.waitForTimeout(300);
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !!S && S.lv === 0), 'keyboard opened level 1');
    await p.keyboard.press('ArrowDown');
    let steps = 0; while (!(await p.evaluate(() => S.over)) && steps++ < 20) { const f = await p.evaluate(() => solve(S.J, S.L.h).first);
      for (const target of f) { let g = 0; while (await p.evaluate(() => +(document.activeElement.dataset.i ?? -1)) !== target && g++ < 12) await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(60); } }
    ok(await p.evaluate(() => S.over), 'keyboard-only win'); await p.waitForTimeout(1100);
    ok(await p.evaluate(() => document.activeElement.id) === 'rNext', 'focus on Next shelf'); await p.screenshot({ path: require('os').tmpdir() + '/toffee-win.png' });
    await p.keyboard.press('Enter'); await p.waitForTimeout(500); ok(await p.evaluate(() => S.lv === 1 && !S.over), 'Enter goes to next shelf');
    await ctx.close(); }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
