// node amigo_voice_play.cjs GAME.html [seconds] - plays a voiced game at random, muted and sped up, and prints as JSON
// every sentence it asked for that has no recording. It first reads the game's whole list (window.AMIGO_LINES) through the
// player and returns the recordings each joined sentence uses, risky ones (six, sixteen) first, for amigo_voice_pieces.py listen. Three players with different luck; also says how much it spoke.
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
  const p = await b.newPage(); await p.goto('file:///' + encodeURI(path.resolve(file).replace(/\\/g, '/')));
  const list = await p.evaluate(() => {
    const V = AmigoVoice, back = new Map(Object.entries(AMIGO_CLIPS).map(([k, v]) => [v, k])), seen = new Map(); let d = []; V.missing.length = 0; V.box.play = () => Promise.resolve();
    Object.defineProperty(V.box, 'src', { configurable: true, set(v) { d.push(back.get(v.split(',')[1])); }, get() { return ''; } });
    for (const l of typeof AMIGO_LINES === 'function' ? AMIGO_LINES() : window.AMIGO_LINES || []) for (const s of V.parts(l)) {
      const t = s.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim(); d = []; V.speak(new AmigoLine(t)); for (let i = 0; i < 14 && V.speaking; i++) V.box.onended(); if (d.length) seen.set(t, d); }
    const a = [...seen], six = a.filter(x => /\b(6|16|six|sixteen)\b/i.test(x[0])), rest = a.filter(x => x[1].length > 1 && !six.includes(x)), pick = (l, n) => l.filter((_, i) => i % Math.max(1, Math.ceil(l.length / n)) === 0);
    return { m: V.missing, listen: [...pick(six, 40), ...pick(rest, 40)] };
  }); list.m.forEach(x => miss.add(x));
  await b.close(); console.log(JSON.stringify({ listen: list.listen, said, missing: [...miss], errors: [...errors] }));
})().catch(e => { console.error(e); process.exit(1); });
