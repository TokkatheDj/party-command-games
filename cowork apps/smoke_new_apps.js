#!/usr/bin/env node
/**
 * smoke_new_apps.js - PLAY each new app a little, not just load it (13 Oct 2026).
 *
 * test_apps.js proves a page loads without errors. That passed all five apps of
 * 9-10 Oct, and two of them were still broken in ways only playing showed:
 *   - Ricochet Arena started on load: with nobody touching it, GAME OVER at 11.5 s.
 *   - Backronym Bash printed the word "null" on every writing screen.
 * So for each app, on a phone and a tablet viewport, this:
 *   1. loads it and records errors (console, uncaught, failed requests);
 *   2. waits IDLE_S seconds with no input, and flags a "game over"-type message
 *      that appeared on its own;
 *   3. presses the most Start-like button (by touch on the phone) and plays for a
 *      few seconds - taps and arrow keys - recording any errors it causes;
 *   4. flags "null" / "undefined" / "NaN" left showing as text;
 *   5. on two phones with their browser bars showing, flags a button or play area left
 *      below the screen where nothing scrolls to it (phone_fit_check.js).
 *   6. opens it where the browser refuses saved data, and flags a page that stops there
 *      (storage_block_check.js).
 *   7. walks it with real double-taps, and flags a second tap that presses a button on the
 *      next screen or confirms a "tap again" by itself (double_tap_check.js).
 *   8. flags a "tap again" confirm that stays armed behind its plain label or carries over to the
 *      next item, "1 cups"-style counts, and controls lost on a phone held sideways
 *      (plays_right_check.js).
 *
 *   node smoke_new_apps.js kids_apps/2026-10-11-foo.html party_apps/bar.html
 * Prints one JSON object: { checked_at, apps: [{ app, title, ok, problems: [...], a11y: [...] }] }
 * - ok is "does it play"; a11y lists serious accessibility issues (axe-core) on its own.
 * Run nightly by new_app_check.py, which picks the apps (new or changed since the
 * last commit) and reports the result.
 */
const { chromium } = require("playwright");
const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = __dirname;
const PORT = +process.env.SMOKE_PORT || 8766;   // SMOKE_PORT, FLASH_PORT: run a second check beside the first
const IDLE_S = 15;
const PLAY_S = 5;
const VIEWPORTS = [
  { name: "phone", width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: "tablet", width: 1024, height: 1366, isMobile: false, hasTouch: true },
];
const OVER = /\b(game over|you lose|you lost|you died|time'?s up|out of lives|no lives left)\b/i;
const START = /^\W*(start|play|let'?s|begin|go\b|tap to (start|play)|new game|ready)/i;
const SKIP = /sound|mute|music|volume|settings|help|how to|rules|about|back|quit|menu|reset/i;
const JUNK = /(^|[\s:(=])(null|undefined|NaN)(?=[\s.,!?)]|$)/;
// Errors that come from the TEST browser, not the app (13 Oct 2026): headless Chromium has no
// speech voices (speechSynthesis errors) and no microphone, so a recording is empty and
// playing its blob: URL fails with ERR_REQUEST_RANGE_NOT_SATISFIABLE. Real devices have both.
const IGNORE = /SpeechSynthesisErrorEvent|Speech synthesis error|ERR_REQUEST_RANGE_NOT_SATISFIABLE|failed request: blob:/;
// The accessibility scan the weekly health check runs on the Games Arcade (axe-core, serious
// and critical only, the page as it opens on a tablet). 13 Oct: three new apps reached the
// Arcade failing colour contrast; the health check only saw it once they were live. Reported
// apart from "does it play" - new_app_check.py decides what it blocks.
// Phone fit (28 Oct 2026): sized with 100vh, Candy Math's bottom row sat under a real iPhone's
// browser bar while every check here passed - a test browser has no bars. phone_fit_check.js
// imitates them; an app that leaves a button or its play area off the screen fails "does it play".
const fit = require("./phone_fit_check");
// Saved data blocked (19 Nov 2026): a browser can refuse localStorage outright, and a game that reads a
// setting at start-up with nothing to catch that stops dead. 14 live Arcade games and three new ones did
// (Human Remote, Rule Pile, Common Ground), all found by hand. storage_block_check.js opens the page where
// the browser really refuses it; an app that throws there fails "does it play".
const blocked = require("./storage_block_check");
// Double-taps (27 Nov 2026): when a button changes the screen, the second tap of a double-tap presses
// whatever the new screen puts under the finger. All ten factory games played end to end that week did it
// somewhere (skipped a writer's hand-over, showed the referee's answer, wiped the final scores), all found
// by hand. double_tap_check.js walks the page with real double-taps; an app that lets one through fails
// "does it play". The fix is the guard in the prompts' PLAYS RIGHT block.
const dtap = require("./double_tap_check");
// 30 Nov 2026: a code read of the 17 games built on the PLAYS RIGHT prompts found 5 with bugs the prompt
// names, while every check above passed (a delete that stayed armed for the next guest, "1 cups", ...).
// plays_right_check.js plays for the three of those families a script can see.
const prc = require("./plays_right_check");
// AXE_CORE overrides the path on a machine without the canopy-hr checkout (the Surface).
// axe-core is a dev dependency of cowork apps since 29 Oct; the canopy-hr path is the desktop's old copy
const AXE = process.env.AXE_CORE || [path.join(__dirname, "node_modules/axe-core/axe.min.js"),
  "D:/Documents/Claude Local/canopy-hr/node_modules/axe-core/axe.min.js"].find(p => fs.existsSync(p)) || "axe-core";
const axeSrc = fs.existsSync(AXE) ? fs.readFileSync(AXE, "utf8") : null;

async function a11yScan(browser, rel) {
  if (!axeSrc) return ["not checked: axe-core missing at " + AXE];
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 1366 }, hasTouch: true });
  const page = await ctx.newPage();
  try {
    await page.goto(`http://127.0.0.1:${PORT}/${rel.split("/").map(encodeURIComponent).join("/")}`, { waitUntil: "load", timeout: 15000 });
    await page.waitForTimeout(1500);
    await page.addScriptTag({ content: axeSrc });
    return await page.evaluate(async () => (await axe.run(document, { resultTypes: ["violations"] })).violations
      .filter(v => v.impact === "serious" || v.impact === "critical")
      .map(v => `${v.id} x${v.nodes.length} (e.g. ${v.nodes[0].target.join(" ")})`));
  } catch (e) {
    return ["not checked: " + e.message.split("\n")[0]];
  } finally {
    await ctx.close();
  }
}

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const file = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end(); return;
      }
      res.writeHead(200, { "Content-Type": file.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    }).listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

async function checkOne(browser, rel, vp) {
  const problems = [];
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", m => { if (m.type() === "error" && !IGNORE.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", e => { if (!IGNORE.test(e.message)) errors.push("uncaught: " + e.message); });
  page.on("requestfailed", r => { if (!r.url().startsWith("data:") && !r.url().startsWith("blob:")) errors.push("failed request: " + r.url()); });
  const add = (what) => problems.push(`${vp.name}: ${what}`);
  const text = () => page.evaluate(() => document.body ? document.body.innerText : "").catch(() => "");
  let title = rel;
  try {
    await page.goto(`http://127.0.0.1:${PORT}/${rel.split("/").map(encodeURIComponent).join("/")}`, { waitUntil: "load", timeout: 15000 });
    title = (await page.title()) || rel;
    await page.waitForTimeout(1500);
    const atLoad = await text();
    if (errors.length) add("errors while loading: " + errors.splice(0).slice(0, 3).join(" | "));

    // 1b. the 988 note can be read (11 Nov 2026: the note added on 9 Nov sat below a page that can't
    // scroll in 8 therapy apps, and beside the app in Butterfly Hug, squeezing it to 210px)
    const note = await page.evaluate(() => {
      const n = document.querySelector('[data-safe988="note"]'); if (!n) return null;
      // scroll only what a finger can: scrollIntoView also moves overflow:hidden pages, which people can't
      const fingerScrolls = e => /(auto|scroll)/.test(getComputedStyle(e).overflowY);
      for (let e = n.parentElement; e && e !== document.documentElement; e = e.parentElement) if (fingerScrolls(e)) e.scrollTop = e.scrollHeight;
      const hid = e => /(hidden|clip)/.test(getComputedStyle(e).overflowY);
      if (!hid(document.documentElement) && !hid(document.body)) scrollTo(0, document.scrollingElement.scrollHeight);
      const r = n.getBoundingClientRect(), at = document.elementFromPoint(Math.min(innerWidth - 2, r.left + r.width / 2), Math.min(innerHeight - 2, r.top + Math.min(10, r.height / 2)));
      return { w: Math.round(r.width), top: Math.round(r.top), bottom: Math.round(r.bottom), ih: innerHeight, onTop: !!at && (at === n || n.contains(at)), vis: getComputedStyle(n).visibility };
    }).catch(() => null);
    if (note) {
      const why = [];
      if (note.w < Math.min(300, vp.width - 40)) why.push(`only ${note.w}px wide`);
      if (note.top < 0 || note.bottom > note.ih + 1) why.push("nothing scrolls to it");
      if (!note.onTop || note.vis !== "visible") why.push("it is covered or hidden");
      if (why.length) add("the 988 note can't be read: " + why.join(", "));
      await page.evaluate(() => { for (let e = document.querySelector('[data-safe988="note"]'); e; e = e.parentElement) e.scrollTop = 0; scrollTo(0, 0); }).catch(() => {});
    }

    // 2. nobody touches it
    await page.waitForTimeout(IDLE_S * 1000);
    const idle = await text();
    const m = idle.match(OVER);
    if (m && !OVER.test(atLoad)) add(`"${m[0]}" appeared after ${IDLE_S} s with no input - does it start before you tap?`);
    if (errors.length) add("errors while idle: " + errors.splice(0).slice(0, 3).join(" | "));

    // 3. press Start and play a little
    const candidates = page.locator("button, [role=button], a, input[type=button], input[type=submit]");
    const n = Math.min(await candidates.count(), 60);
    let pressed = null;
    for (let i = 0; i < n; i++) {
      const el = candidates.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const label = ((await el.innerText().catch(() => "")) || (await el.getAttribute("aria-label")) || (await el.getAttribute("value")) || "").trim();
      if (START.test(label) && !SKIP.test(label)) { pressed = { el, label }; break; }
    }
    if (pressed) {
      if (vp.hasTouch && vp.isMobile) await pressed.el.tap({ timeout: 3000 }).catch(() => pressed.el.click({ timeout: 3000 }).catch(() => {}));
      else await pressed.el.click({ timeout: 3000 }).catch(() => {});
      const t0 = Date.now(), cx = vp.width / 2, cy = vp.height / 2;
      while (Date.now() - t0 < PLAY_S * 1000) {
        const x = cx + (Math.random() - 0.5) * vp.width * 0.6, y = cy + (Math.random() - 0.5) * vp.height * 0.5;
        if (vp.isMobile) await page.touchscreen.tap(x, y).catch(() => {}); else await page.mouse.click(x, y).catch(() => {});
        await page.keyboard.press(["ArrowLeft", "ArrowRight", "ArrowUp", "Space"][Math.floor(Math.random() * 4)]).catch(() => {});
        await page.waitForTimeout(250);
      }
      if (errors.length) add(`errors after pressing "${pressed.label.slice(0, 30)}": ` + errors.splice(0).slice(0, 3).join(" | "));
    }

    // 4. leftovers showing as words
    const after = await text();
    for (const [when, t] of [["at load", atLoad], ["while playing", after]]) {
      const j = t.match(JUNK);
      if (j) { add(`the word "${j[2]}" is showing ${when}: …${t.slice(Math.max(0, j.index - 30), j.index + 30).replace(/\s+/g, " ")}…`); break; }
    }
  } catch (e) {
    add("could not run: " + e.message.split("\n")[0]);
  }
  await ctx.close();
  return { title, problems };
}

(async () => {
  const apps = process.argv.slice(2);
  const server = await serve();
  const browser = await chromium.launch({ args: ["--mute-audio"] });   // never play through the speakers (9 Nov 2026: test runs once played Amigo's voice for hours)
  const out = { checked_at: new Date().toISOString(), apps: [] };
  for (const rel of apps) {
    const problems = []; let title = rel;
    // 10 Nov 2026: a generator run that dies part-way leaves /*__ENGINE__*/-style placeholders and an EMPTY
    // page. That loads without a single error, so it passed here (Blacklight Kitchen, 2 Nov; Line Check, 17 Sep).
    try {
      const left = fs.readFileSync(path.join(ROOT, rel), "utf8").match(/\/\*__[A-Z0-9_]+__\*\//g);
      if (left) problems.push(`unfinished build: ${left.length} empty placeholder(s) left (${[...new Set(left)].slice(0, 4).join(" ")}) - the generator stopped before writing that code`);
    } catch (e) { /* unreadable file: the load check below reports it */ }
    for (const vp of VIEWPORTS) {
      const r = await checkOne(browser, rel, vp);
      title = r.title; problems.push(...r.problems);
    }
    const url = `http://127.0.0.1:${PORT}/${rel.split("/").map(encodeURIComponent).join("/")}`;
    problems.push(...(await fit.fitProblems(browser, url)).map(w => "doesn't fit a phone screen - " + w));
    problems.push(...(await blocked.storageProblems(browser, path.join(ROOT, rel))));
    problems.push(...(await dtap.doubleTapProblems(browser, url)));
    problems.push(...(await prc.playsRightProblems(browser, url)));
    out.apps.push({ app: rel, title, ok: problems.length === 0, problems, a11y: await a11yScan(browser, rel) });
  }
  await browser.close(); server.close();
  process.stdout.write(JSON.stringify(out, null, 1) + "\n");
})();
