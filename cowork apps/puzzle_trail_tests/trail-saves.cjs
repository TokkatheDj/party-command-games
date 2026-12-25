// Opens every puzzle FROM the trail, wins every level by the game's own moves, and checks that the trail's star comes
// with the last ordinary level and the medal with the last Big kids level. Nothing is written into a save by hand, so
// a game that renames its save or gains a level fails here. NODE_PATH must reach playwright. Muted; about a minute.
const { chromium } = require("playwright"), { serve } = require("./lib.cjs");
const wait = "const nap=ms=>new Promise(r=>setTimeout(r,ms));const until=async(f,w)=>{for(let i=0;i<1500;i++){if(f())return;await nap(20);}throw Error('stuck: '+w);};";
// each: `levels` = [how many, how many are Big kids] as the GAME says; `play(i)` = win level i
const GAMES = {
  dilly: { levels: "[SHOPS.length, SHOPS.filter(s=>s.big).length]", play: `startShop(i); for(let o=0;o<G.shop.orders.length;o++){ await until(()=>G.oi===o&&!G.busy,'order');
      const items=G.belt.slice().sort((a,b)=>b.w-a.w), load=G.bags.map(b=>[]), put=k=>{ if(k===items.length) return true; const it=items[k];
        for(let b=0;b<G.bags.length;b++){ const B=G.bags[b]; if(B.cold!==it.cold||load[b].length>=B.cap||(B.lim&&load[b].reduce((x,y)=>x+y.w,0)+it.w>B.lim)) continue; load[b].push(it); if(put(k+1)) return true; load[b].pop(); } return false; };
      if(!put(0)) throw Error('no packing'); load.forEach((l,b)=>l.forEach(it=>place(it,b))); await until(()=>G.oi>o||G.over,'order done'); }` },
  juno: { levels: "[LEVELS.length, LEVELS.filter(s=>s.big).length]", play: `startLevel(i); for(let r=0;r<ROUNDS;r++){ await until(()=>G.r===r&&!G.done&&!busy,'round'); const s=solve(G.holes,G.pile);
      for(const id of Object.keys(s)){ G.sel=s[id]; lay(+id); } if(!G.done) throw Error('not filled'); await until(()=>G.celebrated,'walk'); if(r+1<ROUNDS) document.getElementById('bNext').click(); }` },
  hazel: { levels: "[HALLS.length, HALLS.length-BIG_HALL]", play: `for(let d=0;d<DOORS;d++){ startDoor(i,d); const k=G.keys.findIndex(k=>k.kind==='right'); selectKey(k);
      for(let t=0;t<4&&!fits(G.keys[k]);t++) turn(same(rot(G.keys[k].cells,G.keys[k].r+3),G.hole)?-1:1); tryKey(); if(!prog.stars[i+'-'+d]) throw Error('door'); }` },
  tinsel: { levels: "[LEVELS.length, LEVELS.filter(s=>s.big).length]", play: `__tinsel.start(i); for(const b of __tinsel.G.p.answer.slice(1)) __tinsel.tapBulb(b); if(!__tinsel.G.done) throw Error('not lit');` },
  toffee: { levels: "[LEVELS.length, LEVELS.filter(s=>s.big).length]", play: `newGame(i); while(!S.over){ const h=S.L.h, d=solve(S.J,h).d; let go=null; for(let a=0;a<S.J.length&&!go;a++) for(let b=0;b<S.J.length&&!go;b++){
      if(a===b||!S.J[a].length||jarDone(S.J[a],h)||!canDrop(S.J,a,b,h)) continue; const J=S.J.slice(); J[b]+=J[a][J[a].length-1]; J[a]=J[a].slice(0,-1); if((solved(J,h)?0:solve(J,h).d)<d) go=[a,b]; } if(!go) throw Error('no move'); tapJar(go[0]); tapJar(go[1]); }` },
  shelby: { levels: "[LEVELS.length, LEVELS.filter(s=>s.big).length]", play: `startLevel(i); while(!S.won){ const g=!!S.L.signed,d=distOf(S.arr,g); let k=0; while(!(distOf(flipArr(S.arr,k,g),g)<d)) k++; const n=S.flips; doFlip(k); await until(()=>S.flips>n&&!S.busy,'flip'); if(d===1) break; } await until(()=>S.won,'won');` },
  hickory: { levels: "[LEVELS.length, LEVELS.filter(s=>s.big).length]", play: `startLevel(i); while(!S.done){ const [a,d]=S.C[0]; judge(a,d); }` },
  tumble: { levels: "[LEVELS.length, LEVELS.filter(s=>s.big).length]", play: `__tumble.start(i); const P=__tumble.G.p; P.answer.forEach((k,b)=>{ if(P.given[b]) return; __tumble.pick(k); __tumble.tapBlock(b); }); if(!__tumble.G.done) throw Error('not lit');` }
};
let bad = 0; const ok = (c, t) => { if (!c) { bad++; console.log("FAIL", t); } };
(async () => {
  const { s, trail } = await serve(), b = await chromium.launch({ args: ["--mute-audio"] }), saves = {};
  await Promise.all(Object.entries(GAMES).map(async ([id, g]) => {
    const t0 = Date.now(), c = await b.newContext({ viewport: { width: 1024, height: 768 } }), p = await c.newPage();
    // the games' cheering runs six times faster; the puzzles themselves are untouched
    await p.addInitScript(() => { if (window.top !== window) { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / 6, ...a); } HTMLMediaElement.prototype.play = () => Promise.resolve(); });
    p.on("pageerror", e => ok(false, id + " page error: " + e.message));
    try {
      await p.goto(trail);
      const me = () => p.evaluate(id => { const s = __trail.STOPS.find(s => s.id === id); return { ...__trail.progress(s), little: s.little, big: s.big }; }, id);
      const said = () => p.locator("#said").innerText(), frame = async () => { await p.click(`.card[data-id=${id}]`); const f = await (await p.waitForSelector("#hold iframe")).contentFrame(); await f.waitForLoadState("load"); return f; };
      const a = await me(); ok(!a.l && !a.b && !a.star && !a.medal, id + " starts empty");
      let f = await frame(); const [n, big] = await f.evaluate(g => (0, eval)(g), g.levels);
      ok(n === a.little + a.big && big === a.big, `${id}: the game has ${n} levels (${big} big), the trail expects ${a.little}+${a.big}`);
      const win = i => f.evaluate(([w, code, i]) => (0, eval)(`(async i=>{${w}${code}})`)(i), [wait, g.play, i]);
      for (let i = 0; i < a.little - 1; i++) await win(i);
      await p.click("#back"); let m = await me(); ok(m.l === a.little - 1 && !m.star, id + ": one level short is not a star, got " + JSON.stringify(m)); ok(await said() === "", id + ": says nothing yet");
      ok(await p.locator("#hold iframe").count() === 0, id + ": frame gone");
      f = await frame(); await win(a.little - 1); await p.click("#back"); m = await me(); ok(m.star && !m.medal, id + ": star after the last ordinary level, got " + JSON.stringify(m)); ok(/won a star/.test(await said()), id + ": says star");
      f = await frame(); for (let i = a.little; i < n; i++) await win(i);
      await p.click("#back"); m = await me(); ok(m.star && m.medal, id + ": medal after the Big kids levels, got " + JSON.stringify(m)); ok(/Big kids medal/.test(await said()), id + ": says medal");
      ok(await p.evaluate(id => document.activeElement.dataset.id === id, id), id + ": the stop is focused again");
      await p.reload(); m = await me(); ok(m.star && m.medal, id + ": kept after closing and opening");
      Object.assign(saves, await p.evaluate(() => ({ ...localStorage })));
      console.log(`${id}: ${n} levels won inside the trail, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    } catch (e) { ok(false, id + ": " + String(e.message).slice(0, 300)); }
    await c.close();
  }));
  // all eight saves, as the games wrote them, in one tablet
  const p = await b.newPage(); await p.goto(trail); await p.evaluate(o => { for (const k in o) localStorage.setItem(k, o[k]); }, saves); await p.reload();
  ok(await p.evaluate(() => document.getElementById("fire").classList.contains("lit")), "campfire lit with all eight stars");
  ok(/8 of 8.*8 of 8/s.test(await p.locator("#tally").innerText()), "tally says 8 and 8");
  await p.click("#where"); ok(/whole trail/.test(await p.locator("#said").innerText()), "where next, when all is done");
  const before = JSON.stringify(saves); await p.reload(); const after = await p.evaluate(() => ({ ...localStorage })); ok(Object.keys(saves).every(k => after[k] === saves[k]), "the trail changed no game's save");
  await b.close(); s.close(); console.log(bad ? bad + " FAILED" : "ALL PASS"); process.exit(bad ? 1 : 0);
})();
