// amigo_voice_joined.js - every line the "makes it up as it goes" games can say (22 Dec 2026), from the game's OWN tables.
// A | marks where a sentence may be cut into recorded pieces; put it where a person would pause anyway, and only in
// sentences that multiply out. No | = recorded whole, which sounds best. Used by amigo_voice_pieces.py.
//   node amigo_voice_joined.js [part of a file name]     needs playwright on NODE_PATH; pages are opened muted
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const K = 'kids_apps/';
const GAMES = {
  [K + '2026-09-23-tick-tock-pom-clock-day.html']: `(() => { const o = ['So close! Check the short orange hand.', 'So close! Check the long blue hand.', 'Let’s try again! Start with the long blue hand.', 'Follow the dotted hands!',
      'You did every day! You can tell the time!', 'What a day! Well done, clock helper!'];
    for (const d of DAYS) for (const e of d.ev) o.push(e.name.replace(/ time$/, '') + ' time! Make the clock say ' + timeWords(e.h, e.m) + '.', e.cheer);
    for (let h = 1; h <= 12; h++) for (let m = 0; m < 60; m += 5) o.push("It's " + timeWords(h, m)); return o; })()`,
  [K + '2026-10-27-benny-fix-it-garage.html']: `(() => { const o = ['Great garage day! You fixed everyone!'], L = Object.values(PROBS).map(p => p.label.toLowerCase()), C = Object.values(CLUES).flat();
    for (const c of CUSTOMERS) { o.push(...SHAPES.map(s => 'Beep beep! Here comes ' + c.n + '|in a ' + SHAPE_NAME[s] + '!'), 'All fixed! ' + c.n + ' says THANK YOU, Benny!');
      for (const q of C) o.push(c.n + ' says|' + q + ' Which tool will fix that?');
      for (const a of L) for (const b of L) { o.push('Big job! ' + c.n + ' has|' + a + '. Pick a tool!'); if (a !== b) o.push('Oh no! ' + c.n + ' has|' + a + '|and ' + b + '. Pick a tool!', c.n + ' has|' + b + '|' + a + '|and ' + b); } }
    for (const q of C) o.push('Listen again|' + q, 'Next clue|' + q);
    for (const t of TOOLS) o.push('Hmm, would the ' + t.n + ' fix that?', 'Hmm, not the ' + t.n + ' this time. Try the wiggly ' + t.n + '!', ...SHAPES.map(s => 'Hmm, the ' + t.n + "|won't help this " + SHAPE_NAME[s] + '. Look at the wiggly tools!'));
    for (const p of Object.values(PROBS)) o.push("Yes - it's " + p.label.toLowerCase() + '! ' + p.how, 'Good pick! ' + p.how, p.done + ' What else needs fixing?'); return o; })()`,
  [K + '2026-11-25-popcorn-pop-stand-orders.html']: `(() => { const o = [], F = FLAVS.map(f => f.name);
    for (const [, g] of GUESTS) for (const a of F) { for (let n = 1; n <= 5; n++) o.push(g + ' wants|' + n + ' ' + a + '!');
      for (const b of F) if (a !== b) { for (let n = 1; n <= 3; n++) for (let m = 1; m <= 3; m++) o.push(g + ' wants|' + n + ' ' + a + '|and ' + m + ' ' + b + '!', g + ' says|' + (n + m) + ' puffs|' + n + ' ' + a + '|and the rest ' + b + '.');
        for (let n = 1; n <= 3; n++) o.push(g + ' says|' + n * 2 + ' puffs|the same number of ' + a + '|and ' + b + '.');
        for (let n = 1; n <= 2; n++) o.push(g + ' says|' + n + ' ' + a + '|and twice as many ' + b + '.', g + ' says|1 ' + a + '|and ' + n + ' more ' + b + '|than ' + a + '.', g + ' says|2 ' + a + '|and ' + n + ' more ' + b + '|than ' + a + '.'); } }
    for (let a = 1; a <= 3; a++) { for (let c = 1; c <= 3; c++) o.push((a + c) + ' take away ' + a + ' is how many?'); o.push('Split ' + a * 2 + ' into two equal groups.'); }
    for (let a = 1; a <= 2; a++) { o.push('Twice ' + a + ' is ' + a + ' + ' + a + '.'); for (let d = 1; d <= 2; d++) o.push(a + ' and ' + d + ' more makes how many?'); } return o; })()`,
  [K + '2026-12-10-momo-monkey-fruit-pattern-path.html']: `(() => { const F = Object.values(FRUITS), P = [...new Set(LEVELS.flatMap(l => l.pat))].map(k => FRUITS[k].n), hop = n => n + (n === 1 ? ' hop' : ' hops');
    const o = ['Read aloud is on.', 'Momo hops one tile at a time: up, down or sideways.', "That's where Momo started. Tap Back to go back.", 'The treehouse is right there. Hop in!', 'Out of hops! Back to the start. Look for a shorter way.',
      'Hint: no way on from here. Go back and plan again!', 'Hint: not enough hops left from here. Start over and plan the shortest way!', 'Say the pattern: which fruit comes next?', 'No way on from here. Tap Back!', 'Not enough hops left from here. Tap Start over!',
      'Hop into the treehouse!', 'Home sweet treehouse!', 'Three stars! Perfect!', '1 star! Well done!', '2 stars! Well done!', 'Momo is already at the start!'];
    for (const l of LEVELS) o.push('Hop on the fruit in this order: ' + l.pat.map(f => FRUITS[f].n).join(', ') + ', and again, all the way to the treehouse.');
    for (const f of F) o.push('Oops! ' + f.that + '.', 'Try the glowing ' + f.n + '.');
    for (const n of P) o.push('Momo needs ' + n + '.', 'No ' + n + ' next to Momo. Tap Back!', n, 'Back. Next is ' + n + '.', 'Fresh start. Next is ' + n + '.');
    for (let n = 1; n <= 22; n++) o.push('You have ' + hop(n) + '.', 'Hint: the shortest way from here is ' + hop(n) + '|and you have ' + n + ' left.', 'Hint: the shortest way from here is ' + hop(n) + '|and you have ' + (n + 1) + ' left.', 'Hint: the shortest way from here is ' + hop(n) + '|and you have ' + (n + 2) + ' left.'); return o; })()`,
  [K + '2026-10-26-toby-weather-wardrobe.html']: `(() => { const o = ['Pick the weather up top, then dress Toby any way you like!', 'Tap a thing first, then its bag!', 'All packed for the beach and the snow!', 'Hooray! What a fun day outside!', "Toby's whole week! You dressed Toby just right every day!",
      'Packing day! Tap a thing, then tap the beach bag or the snow bag.', 'Packing day! A beach bag and a snow bag.', 'What should Toby wear?', 'All three mysteries solved with no wrong picks!', 'All three mysteries solved!', 'Yes! Great pick! Perfect! Just right!', "Let's go outside!"];
    for (let n = 1; n <= 12; n++) o.push('All three mysteries solved with ' + n + ' wrong pick' + (n > 1 ? 's' : '') + '!');
    for (const x of Object.values(WX)) o.push("It's " + x.name + ' today!', 'Toby feels just right for ' + x.name + ' weather!', "Mystery solved: it's " + x.name + '!', 'Toby is ready for ' + x.name + ' weather!', x.wrong, x.fun, x.missing);
    for (const i of Object.values(ITEMS)) { const n = i.name; o.push('The ' + n + '! Which bag?', 'Swap! On goes the ' + n + '.', 'Keep the ' + n + ' on - Toby needs it!', 'Off comes the ' + n + '!', 'Yes! The ' + n + ' goes to the beach!', 'The ' + n + ' goes to the snow!',
      'The ' + n + ' at the beach? Too hot!', 'The ' + n + ' in the snow? Brrr!', 'Tap the ' + n + ' to take it off!'); }
    for (const c of Object.values(CLUES).flat()) { o.push(c, 'Hmm, does that fit the clue?', 'Read the clue again|' + c); for (const m of [1, 2, 3]) o.push('Mystery ' + m + ' of 3|' + c); }
    for (const d of DAYS) o.push('A sticker for ' + d + '!'); for (const l of LEVELS) if (l.intro) o.push(l.intro, l.go); return o.concat(Object.values(LINES)); })()`,
  [K + '2026-11-19-mo-mouse-where-does-it-go.html']: `(() => { const o = ['Hmm.', 'Oops!', 'Does that fit the clue?', 'Which ring?', 'Look again!', 'where?'], w = k => WORDS[k].toLowerCase();
    for (const k in WORDS) o.push('Not ' + w(k) + '. Look again!');
    for (const r of ROOMS) { for (const s of [1, 2, 3]) o.push(r.name + ' is tidy! ' + s + (s === 1 ? ' star!' : ' stars!')); for (const a of ['A', 'B', 'AB']) if (a !== 'AB' || r.words.includes('between')) o.push('Look at ' + anchorPhrase(r, a) + '.'); }
    for (const [, f] of FRIENDS) { o.push('Where is the ' + f + '? Watch! The ' + f + ' is...', 'Hello, ' + f + '!', 'Tap a word and watch where the ' + f + ' goes!');
      for (const r of ROOMS) for (const p of positions(r)) { const q = w(p.w) + ' ' + anchorPhrase(r, p.a); o.push('Put the ' + f + '|' + q + '.', 'Yes! The ' + f + ' is|' + q + '!', 'Now the ' + f + ' is|' + q + ". Let's try " + q + '!');
        if (r.big) { const g = positions(r).filter(x => x !== p); for (const y of g) { const z = w(y.w) + ' ' + anchorPhrase(r, y.a); o.push('The ' + f + ' is|not ' + z + '|not ' + q + '|and not ' + z + '.');
          if (p.a !== 'AB') o.push('The ' + f + ' is somewhere by ' + anchorPhrase(r, p.a) + '|but not ' + w(p.w) + ' it.', 'The ' + f + ' is somewhere by ' + anchorPhrase(r, p.a) + '|but not ' + w(p.w) + ' it|and not ' + w(y.w) + ' it|and not ' + w(p.w) + ' it.'); } } } }
    return o; })()`,
};
(async () => {
  const out = {}, b = await chromium.launch({ args: ['--mute-audio'] }), want = process.argv[2] || '';
  await Promise.all(Object.entries(GAMES).filter(([f]) => f.includes(want)).map(async ([f, how]) => {
    // the list is worked out inside the game's own script, so tables it keeps private can be read
    let h = fs.readFileSync(path.join(__dirname, f), 'utf8'); const end = h.lastIndexOf('</script>'), wrap = h.slice(0, end).match(/\r?\n\}\)\(\);\s*$/);
    const at = wrap ? wrap.index : end; h = h.slice(0, at) + '\n;window.__lines = () => ' + how + ';\n' + h.slice(at);
    const p = await b.newPage(); await p.route('**/*', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: h })); await p.goto('http://game.test/');
    out[f] = [...new Set(await p.evaluate(() => window.__lines()))]; await p.close(); }));
  await b.close(); process.stdout.write(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
