#!/usr/bin/env node
/* big_kid_check.js - the kids-game rules the owner set, checked by reading the file (16 Dec 2026).

   On 14-16 Dec the same three problems were fixed by hand in six factory games:
     1. no big-kid level at all (Apple Tree Counting);
     2. the big-kid Hint named the exact move or drew the winning spot (Fen, Rosie, Nimbi, Marlo),
        which turns a planning puzzle into tracing;
     3. a question shown while its answer was still on screen (Apple Tree: "How many apples?"
        next to the basket counter).
   Rules: every kids game ends with a big-kid level; a big-kid Hint nudges the thinking and never
   names the move; nothing on screen shows a question's answer. Only (1) and (2) can be read from
   the code reliably, so this checks those; (3) needs a person or a play-test.

   A game passes when:
     - it marks a big-kid level or mode ("big: true", "Big kids", "big-kid", "bigKid"), and
     - its hint function (function hint / hint = / function showHint) mentions big kids, i.e. it
       behaves differently on the big-kid level, or the game has no Hint button at all, and
     - its CONCEPT comment says how the big-kid Hint nudges ("Big-kid hint:").
   The last one is new in the routine on 16 Dec, so games made before then are only warned.
   Exemption (17 Dec 2026): a hand-reviewed creative toy with nothing to win or solve says
   "No big-kid level: <reason>" in its CONCEPT line; the result carries that reason as `exempt`.

   Usage: node big_kid_check.js [--voiced] <file.html> [more files]     -> JSON, exit 1 if any fails
*/
const fs = require("fs"), path = require("path");

const VOICED = process.argv.includes('--voiced');      // the nightly check on the desktop: recordings must be in
const BIG = /\bbig\s*:\s*(true|!0)\b|big[\s-]?kids?\b|\bbigKid/i;
const HINT_FN = /(function\s+(show)?(hint|tip)\s*\([^)]*\)\s*\{|(\bshow)?(hint|tip)\s*=\s*(function\s*\([^)]*\)|\([^)]*\)\s*=>)\s*\{)/i;

function body(src, at) {                 // text of the function whose "{" is at or after index `at`
  let i = src.indexOf("{", at), depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return src.slice(i, j + 1);
  }
  return src.slice(i);
}

function check(file) {
  const src = fs.readFileSync(file, "utf8");
  const concept = (src.match(/<!--\s*CONCEPT:([\s\S]*?)-->/) || [, ""])[1];
  const made = (path.basename(file).match(/^(\d{4}-\d{2}-\d{2})/) || [, ""])[1];
  const problems = [], warnings = [];
  // A hand-reviewed creative toy (nothing to win or solve) may say so in its CONCEPT line:
  // "No big-kid level: <reason>". Only that exact marker counts, and the reason is reported.
  const exempt = concept.match(/no big-kid level\s*:\s*([^.\n]{4,})/i);
  if (exempt) return { app: file, ok: true, exempt: exempt[1].trim().slice(0, 120), problems, warnings };
  // games already in the public repo from before the rule (7 Dec 2026) are not failed for it when something else in them changes
  const old = made && made < "2026-12-07" && require("child_process").spawnSync("git", ["ls-files", "--error-unmatch", "--", path.basename(file)],
    { cwd: path.dirname(path.resolve(file)), windowsHide: true }).status === 0;
  if (!BIG.test(src)) (old ? warnings : problems).push("no big-kid level or mode (every kids game ends with one)");
  const m = src.match(HINT_FN);
  const hasHintBtn = /hint/i.test(src.replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/gi, ""));
  if (m) {
    let fn = body(src, m.index);
    for (const [, name] of fn.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) {      // and the functions it calls, one level down
      const d = src.match(new RegExp("function\\s+" + name.replace(/\$/g, "\\$") + "\\s*\\("));
      if (d && !/^(show)?(hint|tip)$/i.test(name)) fn += body(src, d.index);
    }
    // flags switched on only in a big-kid level's settings (Bizzy's Moonlight Garden is `hidden: true`)
    const flags = new Set();
    for (const [lit] of src.matchAll(/\{(?:[^{}]|\{[^{}]*\})*\bbig\s*:\s*(?:true|!0)(?:[^{}]|\{[^{}]*\})*\}/g))
      for (const [, k] of lit.matchAll(/\b([A-Za-z_$][\w$]*)\s*:\s*(?:true|!0)\b/g)) if (k !== "big") flags.add(k);
    const readsFlag = [...flags].some(k => new RegExp("\\." + k + "\\b").test(fn));
    const bigWord = new RegExp("\\bbig|bigKid|BIG" + [...flags].map(k => "|\\." + k + "\\b").join(""));
    const bigIf = () => {                       // first `if (...)` whose condition tests a big-kid level
      for (const mm of fn.matchAll(/\bif\s*\(/g)) {
        let d = 0, j = mm.index + mm[0].length - 1;
        for (; j < fn.length; j++) { if (fn[j] === "(") d++; else if (fn[j] === ")" && --d === 0) break; }
        const cond = fn.slice(mm.index, j + 1), after = fn.slice(j + 1).match(/^\s*\{/);
        if (after && bigWord.test(cond)) return { index: mm.index, brace: j + 1 + after[0].length - 1 };
      }
      return null;
    };
    // code that draws the answer on screen (adding a glow / ghost / outline; clearing one doesn't count)
    const show = fn.search(/classList\.add\(\s*['"][^'"]*(glow|ghost|pulse|highlight|hint)|\b\w*(glow|ghost)\w*\s*=\s*(?!null\b|-1\b|false\b|''|""|0\b|=)|showGhost\s*\(|\bhighlight\w*\s*\(/i);
    if (!/\bbig|bigKid|BIG/.test(fn) && !readsFlag) {
      (old && !BIG.test(src) ? warnings : problems).push("the hint function treats every level the same, so the big-kid Hint names the move; make it nudge the thinking there");
    } else if (show >= 0) {
      // the big-kid branch has to finish (return) before the code that glows or outlines the answer
      const b = bigIf();
      const branch = b ? body(fn, b.brace) : "";
      if (!b || b.index > show || !/\breturn\b/.test(branch))
        problems.push("the Hint still glows or outlines the answer on the big-kid level; give big kids a nudge and return before the glow");
    }
  } else if (hasHintBtn) {
    warnings.push("has a Hint button but no hint function this check can read");
  }
  if (!/big-kid hint\s*:/i.test(concept)) {
    const msg = "CONCEPT line doesn't say how the big-kid Hint nudges (\"Big-kid hint: ...\")";
    (made >= "2026-12-17" ? problems : warnings).push(msg);
  }
  // 22 Dec 2026: kids games speak in Amigo's recorded voice, never the browser's robot voice
  if (/speechSynthesis|SpeechSynthesisUtterance/.test(src))
    (made >= "2026-12-24" ? problems : warnings).push("uses the browser's robot voice; hand every line to AmigoVoice (AMIGO'S VOICE in the kids-game routine)");
  else if (/AmigoVoice/.test(src) && !/const AMIGO_CLIPS = /.test(src)) {
    if (!/AMIGO_LINES/.test(src)) problems.push("speaks through AmigoVoice but has no window.AMIGO_LINES list, so its lines can't be recorded");
    else (VOICED ? problems : warnings).push("still waiting for Amigo's voice (amigo_voice_new.py records it on the desktop each evening)");
  }
  return { app: file, ok: problems.length === 0, problems, warnings };
}

if (require.main === module) {
  const files = process.argv.slice(2).filter(a => a !== '--voiced');
  if (!files.length) { console.error("usage: node big_kid_check.js <file.html> ..."); process.exit(2); }
  const results = files.map(check);
  console.log(JSON.stringify({ ok: results.every(r => r.ok), results }, null, 1));
  process.exit(results.every(r => r.ok) ? 0 : 1);
}
module.exports = { check };
