// amigo_voice_lines.js - every line each converted game can say, worked out from the game's OWN tables
// (22 Dec 2026). Used by amigo_voice_games.py. Prints {file: [whole lines]}.
//   node amigo_voice_lines.js            needs playwright on NODE_PATH; pages are opened muted and speak nothing
const { chromium } = require('playwright'); const path = require('path');
const K = 'kids_apps/';
const GAMES = {
  [K + '2026-07-20-dodge-and-freeze.html']: src => all(src, /speech: +(?:'([^']*)'|"([^"]*)")/g),
  [K + '2026-07-20-spot-the-difference.html']: src => [
    ...strings(src, /var PRAISE_LINES = \[(.*?)\];/), ...strings(src, /var ROUND_START_LINES = \[(.*?)\];/), ...all(src, /\bspeak\("([^"]*)"\)/g)],
  [K + '2026-10-10-acorn-drop-four-in-a-row.html']: src => strings(src, /const LINES = \{([\s\S]*?)\n\s*\};/),
  [K + '2026-10-13-wiggle-caterpillar-pattern-garden.html']: src => {
    const out = []; for (const m of src.matchAll(/setPrompt\((.*)/g)) for (const s of m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)) if (/[a-z]{2}/.test(s[1]) && s[1].length > 5) out.push(s[1]);
    return out; },
  [K + '2026-10-16-otto-sink-or-float-lab.html']: `(() => { const o = [];
    for (const id in OBJ) { const x = OBJ[id], v = x.f ? 'floats' : 'sinks';
      o.push('Will the ' + x.n + ' sink or float?', 'The ' + x.n + ' ' + v + '!', x.fact);
      if (WHY[id]) o.push('The ' + x.n + ' ' + v + ' because ' + WHY_SAY[WHY[id]] + '.');
      if (x.sp) o.push(x.sp.say + ' Now will the ' + OBJ[x.sp.to].n + ' sink or float?'); }
    o.push('Yes! You guessed it!', 'Ooh, a surprise!', 'Right, and the right reason!', 'Right guess, but think about why.', 'You think it will float. Why?', 'You think it will sink. Why?');
    for (const t of TUBS) { const f = t.items.filter(i => OBJ[i].f).length; o.push(t.name + ' done! ' + f + ' floated and ' + (t.items.length - f) + ' sank.'); }
    for (const k in BOATS) { const b = BOATS[k], c = b.cap;
      o.push('The ' + b.name + ' foil boat! Last time it held ' + c + ' coins. Load it up again!', 'How many coins can the ' + b.name + ' foil boat carry before it sinks? Pick a guess, then add coins!',
        'It carried ' + c + ' coins! Coin number ' + (c + 1) + ' sank it.');
      for (const n of [Math.max(1, c - 3), c, c + 4]) o.push('You guessed ' + n + ' coins. Tap the coin button to load the boat!', 'You guessed ' + n + ', so close to a real scientist!'); }
    o.push('You guessed it exactly!', 'Bigger boats push more water away, so they can carry more.', 'Uh-oh… water is coming over the side!',
      'Clink! See how the boat sits a little lower?', 'Wow, the edge is almost touching the water!', 'It is riding really low now…');
    return o; })()`,
  [K + '2026-11-12-story-blocks-first-next-last.html']: src => {
    const o = all(src, /\{name:"([^"]*)", steps:/g).map(n => n + '. What happens first?');
    for (const m of src.matchAll(/(?:steps:\[(.*?)\]\](?=[,}])|odd:(\["[^\]]*\]))/g)) for (const s of (m[1] ? m[1] + ']' : m[2]).matchAll(/\["[^"]*","([^"]*)"\]/g)) o.push(s[1], s[1] + '. All set! Press play.');
    return o.concat(all(src, /\bsay\("([^"]{8,})"\)/g)); },
  [K + '2026-11-18-whose-tracks-snowy-trail.html']: `(() => { const o = ['You found everyone! Super tracking!'], A = Object.values(ANIMALS);
    for (const a of A) o.push("Find " + a.name + "'s tracks! " + a.tip, 'You found ' + a.name + '!', "Hi, I'm " + a.name + '! Those were my prints. Keep looking for ' + a.name + '.'); return o; })()`,
  [K + '2026-11-20-maggie-magnet-hunt.html']: `(() => { const o = ['Yes! It sticks!', "Right! It won't stick.", 'Surprise - it sticks!', "Surprise - it won't stick!"];
    for (const t of Object.values(THINGS)) o.push(t.n + '. Will it stick?', t.n + '. ' + t.f, t.n + '! Clink!');
    for (const d of ['up', 'down', 'left', 'right']) o.push('Something metal is ' + d + '!'); return o; })()`,
  [K + '2026-12-01-kiki-morning-machine.html']: `(() => { const o = ['You finished this room! Keep playing for fun.', 'Watch it go!', 'All done here! Try the next room.', 'Keep playing! Try every button.',
      'No goals that time. Look where each lever points, then push again.', 'Hint: every lever is already right! Which start can reach every goal with one push?', 'Morning Machine Champ!'];
    for (const R of ROOMS) { const N = R.nodes, goals = goalsOf(R), lev = Object.values(N).filter(n => n.t === 'lever');
      o.push(R.intro, R.big ? R.name + ': big-kid brain!' : R.name + ' done!');
      for (const n of Object.values(N)) { if (n.say) o.push(n.say);
        if (n.t === 'lever') n.opts.forEach(x => o.push('Flip! The lever now points to the ' + N[x].n + '.'));
        else if (n.t === 'end') o.push(n.n + '! Make a chain reach here.'); else if (n.t === 'step') o.push("That's the " + n.n + '. Push a purple button to start it!'); }
      for (let k = 1; R.oneShot && k < goals.length; k++) o.push('You made ' + k + ' of ' + goals.length + ' happen in one push! Change a lever and try again.');
      for (let b = 0; b < 1 << lev.length; b++) { const L = {}; lev.forEach((n, i) => L[n.id] = b >> i & 1);
        if (R.big) { const s = solveAll(R, L); if (s && s.flips.length) { const f = s.flips.length; o.push('Hint: flip ' + f + ' lever' + (f > 1 ? 's' : '') + ' before you push. Follow each goal back to a start: which levers are in the way?'); } }
        else for (const g of goals) { const s = solve(R, g, L); if (!s) continue; const st = N[s.start].n, gn = N[g].n;
          o.push(s.flips.length ? gn + ': flip the glowing lever' + (s.flips.length > 1 ? 's' : '') + ', then push the ' + st + '!' : gn + ': push the glowing ' + st + '!'); } } }
    return o; })()`,
  [K + '2026-12-09-poppy-panda-swing-high-push.html']: src => {
    const o = []; for (const m of src.matchAll(/(?:\bmsg\(|const words = |slow: |wait: |const CHEERS = )(.*)/g)) for (const s of m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)) if (s[1].trim().length > 5) o.push(s[1].replace(/\\'/g, "'").replace('Hint:', 'Hint.'));
    o.push('Tap PUSH! to give Poppy her first push.');
    for (const t of new Set(Object.values(JSON.parse(src.match(/const TREATS = (\{.*?\});/)[1])))) o.push('Got the ' + t + '!', 'Too high - Poppy whooshed past the ' + t + '. Slow her down a little.');
    o.push('Touch each treat inside its yellow band.', 'Plan your pushes!'); for (let n = 1; n <= 34; n++) o.push('You have ' + (n + 14) + ' swings.');
    return o; },
  [K + '2026-12-15-apple-tree-tap-counting.html']: `(() => { const o = WORDS.slice(1);
    for (const n of LEVELS) o.push('Yes! ' + WORDS[n] + ' apples!'); for (let a = 1; a <= 10; a++) o.push('Yes! ' + WORDS[a] + ' is right!');
    for (let T = 6; T <= 12; T++) for (let p = 2; p <= T - 2; p++) o.push('The basket holds ' + T + ' apples. ' + p + ' are already in it. How many more do you need to pick to fill it?');
    for (const k of [2, 3]) for (let e = 2; e <= 4; e++) o.push('You pick ' + k * e + ' apples and share them fairly between ' + (k === 2 ? 'two' : 'three') + ' friends. How many apples does each friend get?');
    for (let b = 2; b <= 4; b++) o.push('Leo picked some apples. Mia picked twice as many as Leo. Together they picked ' + 3 * b + '. How many did Leo pick?');
    for (let s = 2; s <= 5; s++) for (let d = 1; d <= 3; d++) o.push('Two branches have ' + (2 * s + d) + ' apples in all. The top branch has ' + d + ' more than the bottom branch. How many apples are on the top branch?');
    for (let h = 2; h <= 5; h++) for (let m = 1; m <= 3; m++) o.push('You had some apples. You ate half of them. Then you picked ' + m + ' more. Now you have ' + (h + m) + '. How many apples did you have at the start?');
    return o.concat('How many apples are in the basket?', 'Not quite. Count the apples in the basket again.', 'Wow! You counted all the way to ten!', 'You solved all five apple riddles!', 'Not quite. Read it again and act it out with the apples.'); })()`,
};
function all(s, re) { return [...s.matchAll(re)].map(m => m[1] !== undefined ? m[1] : m[2]); }
function strings(s, re) { return [...s.match(re)[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => m[1]); }
(async () => {
  const out = {}; const b = await chromium.launch({ args: ['--mute-audio'] });
  await Promise.all(Object.entries(GAMES).map(async ([f, how]) => {
    if (typeof how === 'function') out[f] = how(require('fs').readFileSync(path.join(__dirname, f), 'utf8'));
    else { const p = await b.newPage(); await p.goto('file:///' + encodeURI(path.join(__dirname, f).replace(/\\/g, '/'))); out[f] = await p.evaluate(how); await p.close(); }
  }));
  await b.close(); for (const f in out) out[f] = [...new Set(out[f])];
  process.stdout.write(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
