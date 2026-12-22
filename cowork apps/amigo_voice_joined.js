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
  [K + '2026-11-29-hazel-turning-key-doors.html']: `(() => { const src = [...document.scripts].map(s => s.textContent.split(';window.__lines')[0]).join('\\n'), o = ['Turn the key to match the keyhole.', 'Click! It fits! The door is opening...'];
    for (const l of src.split('\\n')) if (/\\bsay\\(|h === [0-4]/.test(l)) for (const m of l.matchAll(/'((?:[^'\\\\]|\\\\.)*)'/g)) if (m[1].length > 11 && /^[A-Z][^<>=$]*[.!?]$/.test(m[1])) o.push(m[1]);
    for (const f of FRIENDS) o.push("It's " + f[1] + '!'); for (const n of [1, 2, 3]) o.push('Only ' + plural(n, 'turn') + ' for this door! Find the right key by looking, then turn it.'); return o; })()`,
  [K + '2026-12-08-pip-hedgehog-picnic-bench-seating.html']: `(() => { const o = ['Hooray! Lunch time!', 'Everyone is in the right seat - tap Lunch time!', 'Find a clue that fits only one seat and start there.'], A = Object.values(ANIMALS).map(a => a[1]);
    for (const n of [6, 7]) for (let r = 0; r < n; r++) o.push(r + ' of ' + n + ' friends are in the right seat.');
    for (const a of A) { o.push(a + ' sits at one end of the bench.'); for (let s = 1; s <= 7; s++) o.push(a + ' sits|in seat ' + s + '.', a + ' does not sit|in seat ' + s + '.', a + ' goes|in seat ' + s + '!');
      for (const b of A) if (a !== b) o.push(a + ' sits|next to ' + b + '.', a + ' does not sit|next to ' + b + '.', a + ' sits|just to the left of ' + b + '|in this order.'); } return o; })()`,
  [K + '2026-12-16-sadie-seal-lost-and-found-desk.html']: `(() => { const o = ['Everyone is waiting! Tap a friend, then tap their thing.'], N = FRIENDS.map(f => f[1]), cut = s => s.replace(/ (with |that is plain)/, '|$1'), nots = new Set(), shapes = new Set(), items = new Set();
    // every mix of clue kinds a card could hold, straight from the four kinds, not from sampled puzzles
    for (let m = 1; m < 16; m++) shapes.add(['c', 'p', 's', 't'].filter((k, i) => m >> i & 1).join(''));
    const all = f => { let r = [[]]; for (const k of f) r = r.flatMap(x => VALS[k].map(v => [...x, { k, v }])); return r; };
    const lost = new Set([...shapes].flatMap(s => all(s)).map(cs => cut(describe('@', cs).slice(7)))); for (const t of TYPES) lost.add('a ' + t + '.');
    for (const lv of LEVELS) for (const t of TYPES) for (const c of VALS.c) for (const p of lv.pats ? PATS : ['plain']) for (const s of lv.size ? SIZES : ['big']) items.add('the ' + cut(itemName({ t, c, p, s }, lv)));
    N.forEach((n, i) => { for (const l of lost) o.push(n + ' lost|' + l); for (const t of items) o.push('Hooray! ' + n + ' got back|' + t + '!', 'Hint: give ' + n + '|' + t + '|the other things that fit are needed by friends.', 'Hint: ' + n + "'s clues fit only one thing|" + t + '.');
      o.push('That fits ' + n + "'s clues|but then another friend would have nothing left.", 'Hint: ' + n + "'s clues fit only one thing in the box. Which one is it?"); for (let k = 2; k <= 6; k++) o.push('Hint: ' + k + ' things|fit ' + n + "'s clues. Which of them does another friend need?");
      for (const k in VALS) for (const v of VALS[k]) { const w = k === 'p' ? patPhrase(v) : 'is ' + v; o.push('That one ' + w + '|and ' + n + "'s card|says NOT " + v + '.', 'That one ' + w + '.', n + "'s|" + w + '.'); } });
    for (const t of items) o.push('Hint: look for|' + t + '.'); for (const t of TYPES) o.push('That is a ' + t + '.');
    for (const k in VALS) for (const v of VALS[k]) o.push(k === 'p' ? (v === 'plain' ? 'It is not plain.' : 'It has no ' + v + '.') : 'It is not ' + v + '.');
    return o.concat('All found!', 'You won 1 star!', 'You won 2 stars!', 'You won 3 stars!'); })()`,
  [K + '2026-12-02-juno-moose-boardwalk-planks.html']: `(() => { const o = LEVELS.filter(l => l.say).map(l => l.say).concat('That hole is full! Now the next one.', 'No planks to take back yet.', 'Juno and Fig each need a path.', 'Try another plank.', 'It has a red frame.', 'You know that pair already!', 'A new pair!', 'That fits too! Now try just two planks.',
      "Hint: these planks can't finish every hole now. Which plank on the path would you take back?", 'Pick another number, or build just for fun.', 'Path finished! You earned 1 star. You earned 2 stars. You earned 3 stars.');
    for (const c of [3, 4]) o.push(capLine(c, 1), capLine(c, 2), 'Remember: exactly ' + planks(c) + ' in each hole. Use exactly ' + planks(c) + '!');
    for (let p = 1; p <= 4; p++) o.push('Fill it with ' + planks(p) + '. That fills it with only ' + planks(p) + '.');
    for (let n = 4; n <= 10; n++) o.push('You found every pair that makes ' + n + '! How many ways can two planks make ' + n + '?');
    for (let n = 1; n <= 9; n++) o.push('Too long! It sticks out by ' + steps(n) + '. Try the ' + n + ' plank. Tap the ' + n + ' plank on the path to take it back.');
    for (let n = 1; n <= 16; n++) { o.push(steps(n) + ' of mud left to fill. ' + steps(n) + ' of mud left. ' + steps(n) + ' of mud to fill. Which planks add up to ' + n + '?');
      for (let p = 1; p <= 4; p++) o.push(steps(n) + ' of mud to fill|with ' + planks(p) + '.', 'That makes ' + planks(p) + '|with ' + steps(n) + ' of mud left.', 'Hint: one hole still needs ' + n + '|using exactly ' + planks(p) + '.'); }
    const E = [], F = []; for (let a = 1; a <= 9; a++) { E.push(a + ' fits ' + a); for (let b = 1; b <= 9; b++) if (a + b <= 15) { const s = a + ' plus ' + b; F.push(s); } }
    for (const s of F) { const n = s.split(' plus ').reduce((x, y) => x + +y, 0); E.push(s + '|equals ' + n); for (let c = 1; c <= 9 && c + n <= 16; c++) { E.push(s + '|plus ' + c + '|equals ' + (n + c)); for (let d = 1; d <= 9 && d + c + n <= 16; d++) o.push('It fits! ' + s + '|plus ' + c + '|plus ' + d + '|equals ' + (n + c + d) + '.'); } }
    for (let n = 5; n <= 16; n++) o.push('It fits! All those planks make ' + n + '.', '4 plus 6|equals 10|and all those planks make ' + n + '.', 'It fits! All those planks make ' + n + '|and 1 fits 1.');
    for (const e of E) o.push('It fits! ' + e + '.'); for (const e of E) { const n = +e.match(/\\d+$/)[0]; if (n <= 13) o.push(E[0] + '|and ' + e + '.', '4 plus 6|equals 10|and ' + e + '.', '2 plus 3|equals ' + n + '|and ' + e + '.'); } return o; })()`,
  [K + '2026-12-04-dilly-duck-grocery-bag-packing.html']: `(() => { const o = ['Read aloud is on.', 'Tap a food first, then tap a bag.', 'The cold bag is just for frozen food.', 'That is frozen food. Frozen food goes in the blue cold bag!', 'That bag is full! Try another bag. Try the other bag.', 'Try another bag.', 'Heavy things go underneath.', 'Now tap Put here on a bag.', 'Tap it, then tap Put here.',
      'Same weight, so that is fine! Thump! Nice and heavy at the bottom. Good packing! Soft and safe on top!', 'Thank you, Dilly!', 'New best!', 'You are a Packer Champ!', 'You are a Master Packer!', 'Pack with no squishes to get 3 stars.', 'Pack with no squishes and no ripped bags to get 3 stars.', 'Brrr!', 'Rrrip!', 'SQUISH!',
      'Hint: packed like this, the rest will not all fit. Count the points left in each bag: which bag needs something taken back out?', 'Which bag should the heaviest food go in, so the lighter ones still fit on top?'], D = 'You packed shopping for 3 customers|';
    for (const s of SHOPS) o.push(s.intro, s.name + ' is closed!'); for (const n of [1, 2, 3]) o.push('You earned ' + plural(n, 'star', 'stars') + '.');
    for (const [, a] of ANIMALS) { for (const g of GREET) o.push(a + ': ' + g); o.push(a + ': Hooray, nothing squished!', a + ': All packed!'); }
    o.push(D + 'with no squishes at all!', D + 'with no squishes and no ripped bags!');
    for (let n = 1; n <= 13; n++) o.push(D + 'with ' + oopses(n, 'squish', 'squishes') + '.', D + 'with ' + oopses(n, 'ripped bag', 'ripped bags') + '.', D + 'with ' + oopses(n, 'squish', 'squishes') + '|and ' + oopses(n, 'ripped bag', 'ripped bags') + '.');
    for (let n = 1; n <= 18; n++) o.push('Hint: ' + plural(n, 'point', 'points') + ' of food are left|and the bags have room for ' + plural(n, 'point', 'points') + '.');
    for (const l of [...new Set(SHOPS.flatMap(s => s.orders).flatMap(d => (d.big || []).map(b => b[1])))]) for (const b of [1, 2, 3]) for (let h = 1; h <= l; h++) o.push('Paper bag ' + b + ' holds ' + l + ' points|and has ' + h + ' already.');
    for (const w of [3, 2, 1]) for (const [k, x] of [...POOL[w].map(p => [0, p[1]]), [1, FROZEN[w][1]]]) { o.push('Put the ' + x + ' in a paper bag! ' + capFirst(x) + ' in the bag. ' + capFirst(x) + ' back on the counter. Got the ' + x + '! Put the ' + x + ' back down.', 'The ' + x + ' is ' + WNAME[w] + '|' + plural(w, 'point', 'points') + '.',
        'Phew, the ' + x + ' popped back into shape! Hint: tap ' + x + ' in the bag to take it back out. The ' + x + ' weighs more, so it has to go underneath.', 'Tip: tap ' + x + ' in the bag to take it back out|then put the ' + x + ' in first.', 'The ' + x + '|squashed the ' + x + '!');
      if (k) o.push(capFirst(x) + '|that is frozen food.'); for (const b of k ? ['the cold bag'] : ['the bag', 'paper bag 1', 'paper bag 2']) o.push('Hint: next, put the ' + x + '|' + WNAME[w] + '|in ' + b + '!'); } return o; })()`,
};
(async () => {
  const want0 = process.argv[2] || '';
  // games from the kids routine carry their own list (window.AMIGO_LINES); see amigo_voice_new.py
  if (want0) for (const f of fs.readdirSync(path.join(__dirname, 'kids_apps'))) if (f.endsWith('.html') && f.includes(want0) && !GAMES[K + f] && fs.readFileSync(path.join(__dirname, K, f), 'utf8').includes('AMIGO_LINES'))
    GAMES[K + f] = '(typeof AMIGO_LINES === "function" ? AMIGO_LINES() : AMIGO_LINES)';
  const out = {}, b = await chromium.launch({ args: ['--mute-audio'] }), want = process.argv[2] || '';
  await Promise.all(Object.entries(GAMES).filter(([f]) => f.includes(want)).map(async ([f, how]) => {
    // the list is worked out inside the game's own script, so tables it keeps private can be read
    let h = fs.readFileSync(path.join(__dirname, f), 'utf8'); const end = h.lastIndexOf('</script>'), wrap = h.slice(0, end).match(/\r?\n\}\)\(\);\s*$/);
    const at = wrap ? wrap.index : end; h = h.slice(0, at) + '\n;window.__lines = () => ' + how + ';\n' + h.slice(at);
    const p = await b.newPage(); await p.route('**/*', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: h })); await p.goto('http://game.test/');
    out[f] = [...new Set(await p.evaluate(() => window.__lines()))]; await p.close(); }));
  await b.close(); process.stdout.write(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
