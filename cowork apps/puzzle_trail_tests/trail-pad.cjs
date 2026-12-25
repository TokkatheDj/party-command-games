// The controller, three deep: the Arcade's menu > the trail > a puzzle. One press must act in one place only.
// Also the trail on its own, and every puzzle's fit under the trail's bar on a small phone.
// TRAIL_ID = the trail's tile once it is on the Arcade; without a tile the test adds one to the page it loads.
const { chromium } = require("playwright"), { serve, TRAIL, HOME } = require("./lib.cjs"), path = require("path"), fs = require("fs");
const SHOTS = process.env.SHOTS || "";
const FAKE = () => { window.__pad = { buttons: new Array(17).fill(0), axes: [0, 0, 0, 0] };
  navigator.getGamepads = () => [{ index: 0, id: "simulated", connected: true, mapping: "standard", timestamp: performance.now(), buttons: __pad.buttons.map(v => ({ pressed: v > .5, touched: v > 0, value: v })), axes: __pad.axes.slice() }];
  HTMLMediaElement.prototype.play = () => Promise.resolve(); window.__got = []; for (const t of ["keydown", "click"]) addEventListener(t, e => __got.push(t), true); };
const every = (p, f, a) => Promise.all(p.frames().map(x => x.evaluate(f, a).catch(() => {})));
const press = async (p, i) => { await every(p, i => { if (window.__pad) __pad.buttons[i] = 1; }, i); await p.waitForTimeout(140); await every(p, i => { if (window.__pad) __pad.buttons[i] = 0; }, i); await p.waitForTimeout(120); };
let bad = 0; const ok = (c, t) => { console.log(c ? "ok  " : "FAIL", t); if (!c) bad++; };
const padIn = async f => { for (let i = 0; i < 40; i++) { if (await f.evaluate(() => !!window.AmigoPad).catch(() => false)) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
(async () => {
  const { s, base, trail } = await serve(), b = await chromium.launch({ args: ["--mute-audio"] });
  const alone = async () => {
    const p = await b.newPage(); await p.addInitScript(FAKE); await p.goto(trail); ok(await padIn(p.mainFrame()), "alone: the trail has the controller script"); await p.waitForTimeout(300);
    await press(p, 13); ok(await p.evaluate(() => document.activeElement.classList.contains("card")), "alone: the D-pad reaches a stop");
    const one = await p.evaluate(() => document.activeElement.dataset.id); await press(p, 15);
    const two = await p.evaluate(() => document.activeElement.dataset.id); ok(one !== two && two, `alone: D-pad right moves ${one} -> ${two}`);
    await press(p, 0); const f = p.frames()[1]; ok(f && await p.evaluate(() => __trail.isOpen()) === two, "alone: A opens it"); ok(await padIn(f), "alone: the puzzle has its own controller script");
    const tags = x => x.evaluate(() => [...document.querySelectorAll("script[src*='pad.js']")].map(t => t.dataset.mode).join());
    ok(await tags(p) === "menu" && await tags(f) === "game", "alone: one controller script each, menu and game");
    await p.evaluate(() => { __got.length = 0; }); await f.evaluate(() => { __got.length = 0; }); await press(p, 13); await press(p, 0);
    ok(await f.evaluate(() => __got.length) > 0, "alone: the puzzle gets the presses"); ok(await p.evaluate(() => __got.length) === 0, "alone: the trail behind it gets none"); ok(await p.evaluate(() => __trail.isOpen()) === two, "alone: still open");
    await press(p, 8); ok(await p.evaluate(() => !__trail.isOpen()), "alone: View comes back to the trail"); await p.close();
  };
  const deep = async menu => {
    const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); await p.addInitScript(FAKE); const src = "kids_apps/" + TRAIL;
    await p.goto(base + menu); await p.waitForTimeout(500);
    const id = await p.evaluate(src => { let k = Object.keys(REGISTRY).find(k => REGISTRY[k].src === src); if (!k) { k = "kids-trailtest"; REGISTRY[k] = { id: k, name: "The Puzzle Trail", type: "plain", src }; } location.hash = "play/" + k; return k; }, src);
    let t; for (let i = 0; i < 50 && !t; i++) { await p.waitForTimeout(100); t = p.frames().find(f => f.url().includes(TRAIL)); } ok(!!t && await padIn(t), "deep: the trail opens in the Arcade (" + id + ")");
    await press(p, 13); await press(p, 0); let g; for (let i = 0; i < 30 && !g; i++) { await p.waitForTimeout(100); g = p.frames().find(f => f.parentFrame() === t); } ok(!!g && await padIn(g), "deep: a puzzle opens in the trail");
    for (const f of [p.mainFrame(), t, g]) await f.evaluate(() => { __got.length = 0; }); await press(p, 13);
    ok(await g.evaluate(() => __got.length) > 0 && await t.evaluate(() => __got.length) === 0 && await p.evaluate(() => __got.length) === 0, "deep: only the puzzle gets the presses");
    const st = () => p.evaluate(() => document.getElementById("player").classList.contains("open"));
    await press(p, 8); await p.waitForTimeout(300); ok(await st() && await t.evaluate(() => !__trail.isOpen()).catch(() => false), "deep: first View goes back to the trail, not to the Arcade");
    await p.waitForTimeout(800); await press(p, 8); await p.waitForTimeout(300); ok(!await st(), "deep: second View goes back to the Arcade");
    await p.evaluate(() => { location.hash = "play/kids-tumblesglowi"; }); await p.waitForTimeout(1500); ok(await st(), "deep: an ordinary game opens"); await press(p, 8); await p.waitForTimeout(300); ok(!await st(), "deep: one View closes an ordinary game (" + menu + ")"); await p.close();
  };
  const small = {};
  const fit = async (w, h, last) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true }), ids = await (async () => { const p = await c.newPage(); await p.goto(trail); const x = await p.evaluate(() => __trail.STOPS.map(s => s.id)); await p.close(); return x; })();
    await Promise.all(ids.map(async id => {
      const p = await c.newPage(); await p.addInitScript(FAKE); await p.goto(trail + "#" + id); await p.waitForTimeout(900); const f = p.frames()[1];
      await f.evaluate(([id, last]) => { const go = { dilly: "startShop(0)", juno: "startLevel(0)", hazel: "startDoor(0,0)", tinsel: "__tinsel.start(0)", toffee: "document.querySelector('#levels button, .lv').click()", shelby: "startLevel(0)", hickory: "startLevel(0)", tumble: "__tumble.start(0)" }; const end = { dilly: "startShop(SHOPS.length-1)", juno: "startLevel(LEVELS.length-1)", hazel: "startDoor(HALLS.length-1,DOORS-1)", tinsel: "__tinsel.start(7)", toffee: "[...document.querySelectorAll('#levels button, .lv')].pop().click()", shelby: "startLevel(LEVELS.length-1)", hickory: "startLevel(LEVELS.length-1)", tumble: "__tumble.start(8)" };
        (0, eval)((last ? end : go)[id]); }, [id, last]); await p.waitForTimeout(700);
      if (id === "toffee") ok(await f.evaluate(() => { const j = document.querySelector('#shelf button'); return !!j && j.getBoundingClientRect().height > 40; }), `toffee's shelf is showing at ${w}x${h}`);
      const r = await f.evaluate(() => { const wide = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth; const lost = []; let min = 999, who = "";
        for (const e of document.querySelectorAll("button")) { const q = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!q.width || !q.height || cs.visibility === "hidden" || e.closest("[hidden]")) continue; const m = Math.min(q.width, q.height); if (m < min) { min = m; who = (e.textContent.trim() || e.getAttribute("aria-label") || e.className).slice(0, 18); }
          if (q.left < -1 || q.right > innerWidth + 1) lost.push("side:" + e.textContent.trim().slice(0, 16));
          if (q.bottom > innerHeight + 1 || q.top < -1) { let a = e.parentElement, can = false; while (a) { const o = getComputedStyle(a).overflowY; if (a.scrollHeight > a.clientHeight + 1 && (/auto|scroll/.test(o) || a === document.documentElement || a === document.body && o !== "hidden")) can = true; a = a.parentElement; } if (!can) lost.push("cut off:" + e.textContent.trim().slice(0, 16)); } }
        return { wide, lost, min: Math.round(min), who }; });
      small[`${id} ${w}x${h}${last ? ' last' : ''}`] = r.min + ' ' + r.who;
      ok(r.wide <= 1 && !r.lost.length, `fit ${w}x${h}${last ? ' last level' : ''} ${id} ${r.lost.join(", ")}`); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${id}-${w}x${h}${last ? '-last' : ''}.png`) }); await p.close();
    })); await c.close();
  };
  // what is being measured under the trail's bar; BARE=1 measures the same levels with no trail around them, to compare
  if (HOME) await alone();
  else { await Promise.all([alone(), deep("index.html"), deep("cowork%20apps/all-games-hub.html"), fit(375, 553), fit(375, 509), fit(844, 390)]);
    await Promise.all([fit(375, 553, true), fit(375, 509, true), fit(844, 390, true)]); for (const k of Object.keys(small).sort()) if (parseInt(small[k]) < 44) console.log("     under 44 px:", k, "->", small[k]); }
  await b.close(); s.close(); console.log(bad ? bad + " FAILED" : "ALL PASS"); process.exit(bad ? 1 : 0);
})();
