// Proves the Wobble Scale engine: every level is solvable in its budget, a perfect player always wins,
// and the scale's answers always agree with one real odd acorn. Reads the engine + levels from the game file.
//   node engine-test.cjs            (the game next door)    node engine-test.cjs other.html
const fs = require('fs'), path = require('path');
let ENG, LEVELS;
const file = process.argv[2] || path.join(__dirname, '..', 'kids_apps', '2026-12-20-hickory-squirrel-wobble-scale.html');
if (file) {
  const src = fs.readFileSync(file, 'utf8');
  const eng = src.slice(src.indexOf('/* ENGINE START'), src.indexOf('/* ENGINE END */'));
  const lv = src.slice(src.indexOf('/* LEVELS START */'), src.indexOf('/* LEVELS END */'));
  ({ ENG, LEVELS } = new Function(eng + lv + '\nreturn { ENG, LEVELS };')());
} else {
  ENG = require('./engine.js');
  LEVELS = [
    { name: 'Two Acorns', n: 2, w: 1 }, { name: 'Three Acorns', n: 3, w: 2 }, { name: 'Clever Three', n: 3, w: 1 },
    { name: 'Four Acorns', n: 4, w: 2 }, { name: 'Six Acorns', n: 6, w: 2 },
    { name: 'Nine Acorns', n: 9, w: 2, big: true }, { name: 'Heavy or Hollow', n: 3, w: 2, mode: 'both', big: true },
    { name: 'Helper Acorn', n: 5, w: 2, mode: 'both', helper: true, big: true }];
}
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };

// independent full search (no heavy-only shortcut)
function bruteNeed(C, n, cap) {
  if (C.length <= 1) return 0; if (cap <= 0) return Infinity;
  let best = Infinity;
  for (const [L, R] of ENG.weighings(n)) {
    const g = ENG.split(C, L, R);
    if ([g.L, g.R, g.E].some(x => x.length === C.length)) continue;
    const w = Math.max(...['L', 'R', 'E'].map(k => bruteNeed(g[k], n, cap - 1)));
    if (w + 1 < best) best = w + 1; if (best === 1) break;
  }
  return best > cap ? Infinity : best;
}
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

for (const L of LEVELS) {
  const C0 = ENG.start(L);
  const minW = bruteNeed(C0, L.n, L.w);
  ok(L.big ? minW === L.w : minW <= L.w, `${L.name}: needs ${minW} weighings, budget ${L.w} (big kids: no spare weighing)`);
  ok(ENG.need(C0, L.n, L.w) === minW, `${L.name}: engine need ${ENG.need(C0, L.n, L.w)} vs full search ${minW}`);
  // difficulty: share of first weighings that still leave it solvable
  const firsts = ENG.weighings(L.n);
  const good = firsts.filter(([a, b]) => { const g = ENG.split(C0, a, b); return ['L', 'R', 'E'].every(k => bruteNeed(g[k], L.n, L.w - 1) <= L.w - 1); });
  // perfect player vs the scale
  for (let t = 0; t < 2000; t++) {
    let C = C0, left = L.w;
    while (C.length > 1) {
      const wgh = ENG.goodWeigh(C, L.n, left, rnd);
      if (!wgh) { ok(false, `${L.name}: no good weighing with ${C.length} left, ${left} weighs`); break; }
      C = ENG.answer(C, L.n, wgh[0], wgh[1], left, rnd).C; left--;
    }
    if (C.length !== 1 || left < 0) { ok(false, `${L.name}: perfect play did not finish (${C.length} left)`); break; }
  }
  // random player: answers must always agree with a real odd acorn
  for (let t = 0; t < 2000; t++) {
    let C = C0; const log = [];
    for (let s = 0; s < L.w + 1 && C.length > 1; s++) {
      const all = ENG.weighings(L.n), [a, b] = all[Math.floor(rnd() * all.length)];
      const r = ENG.answer(C, L.n, a, b, L.w - s, rnd);
      ok(r.C.length > 0, `${L.name}: scale answered with nothing possible`); C = r.C; log.push([a, b, r.side]);
    }
    const truth = C[Math.floor(rnd() * C.length)];
    ok(log.every(([a, b, side]) => ENG.outcome(truth, a, b) === side), `${L.name}: answers disagree with acorn ${truth}`);
  }
  console.log(`${L.name.padEnd(16)} n=${L.n} weighs=${L.w} possibilities=${C0.length} min=${minW} good first moves ${good.length}/${firsts.length} (${Math.round(100 * good.length / firsts.length)}%)`);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
