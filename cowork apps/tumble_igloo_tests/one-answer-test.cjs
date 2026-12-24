// Tumble's Glow Igloo: makes 300 igloos on every level and checks each one HERE (not with the game's own counter):
// exactly one answer, the right size, every paint used, early igloos solvable one sure block at a time, Big kids igloos never.
//   node tumble_igloo_tests/one-answer-test.cjs [address]      Silent. Exit 1 if any level fails.
const path = require('path'), { pathToFileURL } = require('url');
const pw = require('playwright');      // run from the cowork apps folder, or set NODE_PATH to its node_modules
const GAME = pathToFileURL(path.join(__dirname, '..', 'kids_apps', '2026-12-24-tumble-polar-bear-glow-igloo.html')).href;
const F = process.argv[2] || GAME;
function answers(adj, K, start) { const c = start.slice(); let n = 0;
  (function go(v) { if (n > 2) return; if (v === c.length) { n++; return; } if (c[v] >= 0) { for (const u of adj[v]) if (u < v && c[u] === c[v]) return; go(v + 1); return; }
    for (let k = 0; k < K; k++) { let good = true; for (const u of adj[v]) if (c[u] === k) { good = false; break; } if (good) { c[v] = k; go(v + 1); c[v] = -1; } } })(0); return n; }
// can it be finished one sure block at a time? (written here, not the game's)
function oneAtATime(adj, K, start) { const c = start.slice(); for (;;) { let moved = false, left = 0;
    for (let v = 0; v < c.length; v++) if (c[v] < 0) { left++; const ok = []; for (let k = 0; k < K; k++) if (adj[v].every(u => c[u] !== k)) ok.push(k); if (ok.length === 1) { c[v] = ok[0]; moved = true; } }
    if (!left) return true; if (!moved) return false; } }
(async () => { const b = await pw.chromium.launch({ args: ['--mute-audio'] }), p = await b.newPage(); await p.goto(F); let bad = 0;
  for (let lv = 0; lv < 9; lv++) { const list = await p.evaluate(i => { const out = []; let ms = 0; for (let n = 0; n < 300; n++) { const t = performance.now(), g = __tumble.makeIgloo(__tumble.LEVELS[i]); ms = Math.max(ms, performance.now() - t); out.push({ adj: g.adj, K: g.K, start: g.answer.map((k, x) => g.given[x] ? k : -1), blocks: g.adj.length, want: __tumble.LEVELS[i].blocks, picky: g.picky, used: new Set(g.answer).size }); } return { out, ms, big: !!__tumble.LEVELS[i].big }; }, lv);
    const one = list.out.filter(g => answers(g.adj, g.K, g.start) === 1).length, easy = list.out.filter(g => oneAtATime(g.adj, g.K, g.start)).length, size = list.out.filter(g => g.blocks === g.want && g.used === g.K).length, spare = list.out.filter(g => !g.picky).length, frozen = list.out.map(g => g.start.filter(k => k >= 0).length);
    const fine = one === 300 && size === 300 && (list.big ? easy === 0 : easy === 300); if (!fine) bad++;
    console.log('L' + (lv + 1), fine ? 'ok ' : 'BAD', 'one answer', one + '/300', '| one sure block at a time', easy + '/300', list.big ? '(big kids: must be 0)' : '', '| right size, all paints', size + '/300', '| spare', spare, '| frozen', Math.min(...frozen) + '-' + Math.max(...frozen), '| slowest', Math.round(list.ms) + 'ms'); }
  await b.close(); console.log(bad ? 'BAD LEVELS ' + bad : 'ALL NINE LEVELS OK'); process.exit(bad ? 1 : 0); })();
