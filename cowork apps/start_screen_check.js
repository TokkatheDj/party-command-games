#!/usr/bin/env node
/**
 * start_screen_check.js - is a new game's first screen short? (23 Dec 2026)
 *
 * The simple-and-fresh rule (22 Dec) asks for the whole rule in one sentence. On its first day Clatter! and
 * Christmas Eve Village made that sentence the start screen (80 and 65 words); Lintel showed the sentence and then
 * a full how-to-play under it (175 words and a scroll on a phone). A sentence on top of a wall is not simpler.
 *
 * This opens each game on a phone-sized screen (390 x 780, muted) and counts the words a player can actually SEE
 * before touching anything: text inside a closed <details>, a hidden panel or a screen-reader-only span does not
 * count (a first version of this count did include closed folds and wrongly blamed Dibs!, which shows 98).
 * Words ON a choice (a button, link, level tile, label or fold heading) do not count either: seven level tiles or
 * a row of options are things to pick, not things to read (Toffee's Cookie Jars and Nine Lots would fail otherwise).
 *   - more than START_WORDS words to read              -> problem
 *   - the screen scrolls on a phone                    -> warning only: a level picker may scroll, a how-to may not,
 *                                                         and the word count already catches the how-to
 * Games dated before START_FROM are only noted (warnings), never failed.
 *
 *   node start_screen_check.js <app.html> [...]   prints JSON, exit 1 if any game fails
 *   --all-dates   treat every game as new (for testing the check itself)
 * Run by new_app_check.py (game_rules) for every game folder.
 */
const path = require("path"), fs = require("fs");
const START_FROM = "2026-12-24", START_WORDS = 110, SCROLL_PX = 8;
const HERE = __dirname;

const count = () => {
  let words = 0, all = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode, e = t.parentElement;
    if (!e || /SCRIPT|STYLE|NOSCRIPT|TEMPLATE/.test(e.tagName)) continue;
    const k = (t.textContent.trim().match(/\S+/g) || []).length;
    if (!k) continue;
    if (!e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || (r.width <= 2 && r.height <= 2)) continue;          // screen-reader-only text
    if (getComputedStyle(e).clip === "rect(0px, 0px, 0px, 0px)") continue;
    all += k;
    if (e.closest("button, a, [role=button], [role=tab], [role=radio], select, label, summary, [onclick], [tabindex]:not([tabindex='-1'])")) continue;   // a choice, not reading
    words += k;
  }
  // the page itself, or a full-screen overlay that scrolls inside itself
  let scroll = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - innerHeight;
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.width < innerWidth * 0.8 || r.height < innerHeight * 0.5 || !el.checkVisibility()) continue;
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) scroll = Math.max(scroll, el.scrollHeight - el.clientHeight);
  }
  return { words, all, scroll: Math.max(0, Math.round(scroll)) };
};

async function main() {
  const args = process.argv.slice(2), allDates = args.includes("--all-dates");
  const files = args.filter(a => !a.startsWith("--"));
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  const results = [];
  for (const app of files) {
    const rel = app.replace(/\\/g, "/"), date = (path.basename(rel).match(/^(\d{4}-\d{2}-\d{2})/) || [])[1] || "";
    const out = { app, ok: true, problems: [], warnings: [], words: null, all: null, scroll: null };
    try {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await page.goto("file:///" + path.resolve(HERE, rel).replace(/\\/g, "/"));
      await page.waitForTimeout(900);
      Object.assign(out, await page.evaluate(count));
      await ctx.close();
      const msgs = [];
      if (out.scroll > SCROLL_PX) out.warnings.push(`the first screen scrolls ${out.scroll}px on a phone (390 x 780): make sure Start shows without scrolling`);
      if (out.words > START_WORDS) msgs.push(`the first screen has ${out.words} words to read (limit ${START_WORDS}): keep the title, the one-sentence rule, the choices and Start, and put the rest in a "How to play" that starts closed`);
      const isNew = allDates || (date && date >= START_FROM);
      for (const m of msgs) (isNew ? out.problems : out.warnings).push(isNew ? m : m + " - built before this check, so only noted");
      out.ok = !out.problems.length;
    } catch (e) { out.warnings.push("could not open: " + String(e.message).slice(0, 80)); }
    results.push(out);
  }
  await browser.close();
  console.log(JSON.stringify({ checked_at: new Date().toISOString(), limit: START_WORDS, results }, null, 1));
  process.exit(results.some(r => !r.ok) ? 1 : 0);
}
if (require.main === module) main();
module.exports = { START_FROM, START_WORDS, SCROLL_PX };
