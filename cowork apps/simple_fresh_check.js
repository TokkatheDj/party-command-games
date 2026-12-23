#!/usr/bin/env node
/* simple_fresh_check.js - is a new kids game simple to explain, and not a sibling of one we have? (22 Dec 2026)

   On 22 Dec Toffee's Cookie Tray (a Chomp take-away game against a kind AI) passed every automated
   check and was still turned down after one play: "a bit complicated and so stale". Why:
     1. its rule needed a paragraph ("it and every cookie above it and to its right lift up");
     2. every move took two steps (tap to lift, then tap again or press Take);
     3. it was a sibling of Bramble's Last Berry (13 Nov): the same take-away family against a
        kind animal, in the same Storybook colours.
   (2) can't be read from code reliably, so the routine prompt carries it. This reads the CONCEPT
   comment and checks (1) and (3):
     - RULE: the CONCEPT says the whole rule as "Rule: <one sentence>", 30 words or fewer.
       Required for games dated 23 Dec 2026 or later; older games are only warned.
     - SIBLING: no EARLIER kids game is in the same mechanic family (FAMILIES below, read from
       the CONCEPT's heading - bucket, bracket and title - not the long description).
       Fails games dated 23 Dec 2026 or later (and undated ones); older games are only warned.
     - LOOK-ALIKE (warning only): an earlier game with the same bucket AND the same style card.
   Other game folders (party, action, card, table, shooting, sports, music games, adult puzzles): the same
   "Rule:" requirement with a 40-word limit; look-alike headings there are a WARNING only, because
   matching words is a guess (measured 22 Dec: 0-14% of each folder's games share heading words).
   A hand-reviewed exception says "Not a sibling: <reason>" in its CONCEPT; the reason is reported.

   Usage: node simple_fresh_check.js <file.html> [more files] [--library <folder>]
          (library = the folder of earlier games; default: the file's own game folder beside this script)
          -> JSON { results: [{ app, ok, problems, warnings, family, rule }] }, exit 1 if any fails
*/
const fs = require("fs"), path = require("path");

const RULE_FROM = "2026-12-23", RULE_WORDS = 30, RULE_WORDS_OTHER = 40;
// 22 Dec 2026 (later the same day): every game folder is checked, not only kids_apps. Kids games keep the
// 30-word rule and the FAMILIES table; the other folders get 40 words and a heading comparison (HEADING below).
const GAME_FOLDERS = ["kids_apps", "party_apps", "action_games", "card_games_apps", "table_games_apps", "Shooting Games",
  "sports_games_apps", "music_game_apps", "adult_puzzle_apps"];
const folderOf = file => { const rel = path.relative(__dirname, path.resolve(file)).replace(/\\/g, "/"); return GAME_FOLDERS.find(f => rel.startsWith(f + "/")) || null; };
// HEADING: two games in one folder whose CONCEPT headings (bucket + bracket, without the title) share most of
// their words describe the same game. Needs 3+ shared words and 60% overlap, so "TRIVIA (team sorting race)" and
// "HEAD-TO-HEAD TRIVIA (closed-list answer rally duels)" are different games, as they should be.
const STOP = new Set("a an the and or of to in on with for by from your you its it is are that this one two game games puzzle puzzles style like family each every lite new vs into as at be no not up out all".split(" "));
const headWords = h => new Set((h.toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []).filter(w => !STOP.has(w)));
function alike(a, b) { let n = 0; for (const w of a) if (b.has(w)) n++; return n >= 3 && n / Math.min(a.size, b.size) >= 0.6; }
// Mechanic families: two kids games in one family play alike however they are dressed. Add a row when a
// new kind of game is built twice. Matched against the CONCEPT heading only.
const FAMILIES = [
  ["take-away (Nim / Chomp)", /\bnim\b|chomp|take-?away/i],
  ["memory pairs", /memory[- ](card|match|pairs)|matching pairs|card[- ]match|concentration/i],
  ["jar / tube sorting", /(jar|tube|ball|colou?r)[- ]sort/i],
  ["Tower of Hanoi", /hanoi/i],
  ["prefix-flip sorting (pancakes)", /pancake.{0,3}(problem|sort|flip)|prefix[- ](flip|reversal)/i],
  ["balance-scale deduction", /balance[- ]scale/i],
  ["one path through every spot", /one unbroken path|one[- ]line path|hamiltonian|single[- ]stroke/i],
  ["repeat-the-sequence (Simon)", /\bsimon\b|repeat the (sequence|pattern)/i],
  ["whack-a-mole", /whack/i],
  ["mental rotation", /mental rotation/i],
  ["Venn sorting", /\bvenn\b/i],
  ["sliding tiles", /sliding[- ](tile|block|puzzle)|15[- ]puzzle/i],
  ["lights out", /lights[- ]out/i],
  ["tangram / shape fit", /tangram|pentomino|polyomino/i],
  ["sudoku / Latin square", /sudoku|latin square/i],
];

function read(file) {
  let src;
  try { const fd = fs.openSync(file, "r"), buf = Buffer.alloc(8000), n = fs.readSync(fd, buf, 0, 8000, 0); fs.closeSync(fd); src = buf.toString("utf8", 0, n); }
  catch (e) { return null; }
  const concept = (src.match(/<!--\s*CONCEPT:([\s\S]*?)(-->|$)/) || [, ""])[1].trim();
  const base = path.basename(file);
  const date = (base.match(/^(\d{4}-\d{2}-\d{2})/) || [, ""])[1];
  // heading = bucket, bracket and title: everything before the first ": " (or the first 160 characters)
  const colon = concept.indexOf(": ");
  const head = concept.slice(0, colon > 0 && colon < 260 ? colon : 160);
  const bucket = (head.replace(/^PUZZLE NIGHT\s*-\s*/i, "").match(/^([A-Z][A-Z &/+,-]{3,}?)(?=\s*\(|\s+-\s|$)/) || [, ""])[1].trim();
  const style = (concept.match(/\[style:\s*([^/\]]+?)\s*\//) || [, ""])[1];
  const title = (head.match(/\)\s*-\s*(.+)$/) || head.match(/\s-\s([^-]+)$/) || [, base])[1].trim();
  const family = (FAMILIES.find(([, re]) => re.test(head)) || [null])[0];
  const rule = (concept.match(/\bRule:\s*([^.!?]*[.!?])/) || [, ""])[1].trim();
  const exempt = (concept.match(/not a sibling\s*:\s*([^.\n]{4,})/i) || [, ""])[1].trim();
  const mech = headWords(head.replace(/\)\s*-\s*[^()]*$/, ")").replace(/\s-\s[^-()]*$/, ""));   // heading without the title
  return { file, base, date, concept, bucket, style, title, family, rule, exempt, mech };
}

function library(dir) {
  const out = [];
  (function walk(d) {
    let names = [];
    try { names = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const n of names) {
      if (n.isDirectory()) { if (!/^(node_modules|\.git)$/.test(n.name)) walk(path.join(d, n.name)); }
      else if (/\.html$/i.test(n.name) && !n.name.startsWith("_")) { const g = read(path.join(d, n.name)); if (g && g.concept) out.push(g); }
    }
  })(dir);
  return out;
}

function check(file, lib) {
  const g = read(file);
  const app = path.relative(__dirname, path.resolve(file)).replace(/\\/g, "/");
  if (!g) return { app, ok: false, problems: ["could not read the file"], warnings: [] };
  const problems = [], warnings = [];
  if (!g.concept) return { app, ok: false, problems: ["no CONCEPT comment at the top"], warnings };

  // 1. the rule in one sentence
  const kids = folderOf(file) === "kids_apps" || !folderOf(file), limit = kids ? RULE_WORDS : RULE_WORDS_OTHER;
  const words = g.rule ? g.rule.split(/\s+/).length : 0;
  const ruleMsg = !g.rule ? 'the CONCEPT has no "Rule: <one sentence>" (say the whole rule ' + (kids ? 'a 5-year-old' : 'a new player') + ' could repeat)'
    : words > limit ? `the "Rule:" sentence is ${words} words; ${limit} is the limit (a rule that long is too complicated)` : "";
  if (ruleMsg) (g.date >= RULE_FROM ? problems : warnings).push(ruleMsg);

  // 2. siblings: only EARLIER games count (the later one is the copy), never the file itself
  const me = path.resolve(file);
  const earlier = lib.filter(o => path.resolve(o.file) !== me && o.base !== g.base && (!o.date || !g.date || o.date < g.date));
  const sibs = kids ? (g.family ? earlier.filter(o => o.family === g.family) : []) : earlier.filter(o => alike(g.mech, o.mech));
  if (!kids && sibs.length) g.family = "the same heading words";
  if (sibs.length) {
    const msg = `plays like ${sibs.slice(0, 3).map(o => o.title).join(", ")} (same family: ${g.family})`;
    if (!kids) warnings.push(msg + ": make sure it plays differently (a word match, so only a warning)");
    else if (g.exempt) warnings.push(msg + " - allowed: " + g.exempt);
    else if (g.date && g.date < RULE_FROM) warnings.push(msg + " - built before this check, so only noted");
    else problems.push(msg + ' - pick a different mechanic, or say "Not a sibling: <reason>"');
  }
  const looks = g.bucket && g.style ? earlier.filter(o => o.bucket === g.bucket && o.style === g.style && !sibs.includes(o)) : [];
  if (looks.length) warnings.push(`same bucket (${g.bucket}) and style card (${g.style}) as ${looks.slice(0, 3).map(o => o.title).join(", ")}: it may feel like the same game - pick another style card`);

  return { app, ok: !problems.length, problems, warnings, family: g.family, bucket: g.bucket || null, style: g.style || null, rule: g.rule || null };
}

if (require.main === module) {
  const args = process.argv.slice(2), li = args.indexOf("--library");
  const libArg = li >= 0 ? args.splice(li, 2)[1] : null;
  if (!args.length) { console.error("usage: node simple_fresh_check.js <file.html> [more] [--library <folder>]"); process.exit(2); }
  const libs = {};                                   // each file is compared with the earlier games of its own folder
  const libFor = f => { const d = libArg || path.join(__dirname, folderOf(f) || "kids_apps"); return libs[d] || (libs[d] = library(d)); };
  const results = args.map(f => check(f, libFor(f)));
  console.log(JSON.stringify({ checked_at: new Date().toISOString(), results }, null, 1));
  process.exit(results.every(r => r.ok) ? 0 : 1);
}
module.exports = { check, library, read, FAMILIES, GAME_FOLDERS, folderOf, alike };
