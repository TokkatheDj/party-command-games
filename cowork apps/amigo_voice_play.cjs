// node amigo_voice_play.cjs GAME.html [seconds] - plays a voiced game at random, muted and sped up, and prints as JSON
// every sentence it asked for that has no recording. Three players with different luck; also says how much it spoke.
const { chromium } = require('playwright'), path = require('path'), file = process.argv[2], secs = +process.argv[3] || 25;
const init = seed => {
  let x = seed; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647, K = 8;
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
  window.setTimeout = (f, t, ...a) => st(f, (t || 0) / K, ...a); window.setInterval = (f, t, ...a) => si(f, Math.max(4, (t || 0) / K), ...a);
  HTMLMediaElement.prototype.play = function () { st(() => this.onended && this.onended(), 5); return Promise.resolve(); };
  window.confirm = () => true; window.alert = () => {}; window.prompt = () => null;
  window.addEventListener('load', () => si(() => {
    const all = [...document.querySelectorAll('button,[role=button],[onclick],[tabindex],a[href^="#"],canvas,svg [data-i],[data-id],.card,.tile')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && !e.disabled && getComputedStyle(e).visibility !== 'hidden'; });
    if (!all.length) return; const e = all[Math.floor(rnd() * all.length)], r = e.getBoundingClientRect();
    if (/mute|sound|speech|voice|read aloud/i.test((e.getAttribute('aria-label') || '') + e.id + e.textContent) && rnd() < .9) return;
    const o = { bubbles: true, cancelable: true, composed: true, clientX: r.left + rnd() * r.width, clientY: r.top + rnd() * r.height, pointerId: 1, isPrimary: true, button: 0 };
    const at = document.elementFromPoint(o.clientX, o.clientY) || e;
    for (const [C, t] of [[PointerEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [PointerEvent, 'pointerup'], [MouseEvent, 'mouseup'], [MouseEvent, 'click']]) at.dispatchEvent(new C(t, o));
  }, 40));
};
(async () => {
  const b = await chromium.launch({ args: ['--mute-audio'] }), miss = new Set(), errors = new Set(); let said = 0;
  await Promise.all([11, 222, 3333].map(async s => {
    const p = await b.newPage({ viewport: { width: 1024, height: 720 } }); p.on('pageerror', e => errors.add(e.message.slice(0, 160)));
    await p.addInitScript(init, s); await p.goto('file:///' + encodeURI(path.resolve(file).replace(/\\/g, '/')));
    await p.addInitScript(() => {}); await p.evaluate(() => { const sp = AmigoVoice.speak; window.__n = 0; AmigoVoice.speak = function (l) { window.__n++; return sp.call(this, l); }; });
    await p.waitForTimeout(secs * 1000); const r = await p.evaluate(() => ({ m: AmigoVoice.missing, n: window.__n || 0 })); r.m.forEach(x => miss.add(x)); said += r.n; await p.close();
  }));
  await b.close(); console.log(JSON.stringify({ said, missing: [...miss], errors: [...errors] }));
})().catch(e => { console.error(e); process.exit(1); });
