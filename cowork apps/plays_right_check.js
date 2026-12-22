#!/usr/bin/env node
/**
 * plays_right_check.js - three PLAYS RIGHT bugs no other nightly check could see (30 Nov 2026).
 *
 * A code read of the 17 games built on the PLAYS RIGHT prompts (29-30 Nov) found 5 with bugs the prompt
 * names, while every script check passed. Three of those families can be caught by playing:
 *   1. A "TAP AGAIN" CONFIRM THAT OUTLIVES ITS SCREEN: tap Delete / Reset / Start over once (it changes to
 *      "Tap again..."), tap something else, then tap it once more. If the page redrew it with its plain
 *      label, or (for a per-item action like Delete guest) the thing it acts on changed, that one tap must
 *      re-arm it, not act. A whole-game reset still visibly armed is fair game. (Guest Booker deleted
 *      the guest you had switched to; Papier-mache Bench restarted from a button showing its plain label.)
 *   2. "1 cups", "1 weeks", "1 points": a count of one with a plural noun, on any screen the walk reaches.
 *   3. A PHONE HELD SIDEWAYS (844 x 390): a control off screen with nothing that scrolls to it, on the first
 *      screen and after the most Start-like button (phone_fit_check.js only tries upright phones).
 * It only sees what its walk reaches (single taps, Start / Next / Add first, never Sound / Help / Quit).
 *
 *   node plays_right_check.js kids_apps/a.html party_apps/b.html     paths under this folder, or absolute
 *   node plays_right_check.js --self-test                            prove it fails bad pages and passes good ones
 * Used by smoke_new_apps.js: const pr = require("./plays_right_check"); pr.playsRightProblems(browser, url)
 * Muted: --mute-audio from the caller's browser, speechSynthesis stubbed here.
 */
const path = require("path");

const START = /^\W*(start|play|begin|go|next|continue|let'?s|new round|deal|ready|i'?m ready|ok|done|enter|open|make|build|try|choose|pick)\b/i;
const ADD = /^\W*(\+|add\b)/i;
const SKIP = /sound|mute|music|volume|settings|help|how to|rules|about|back|quit|exit|menu|home|reset|clear|delete|remove|erase|start over|restart|new game|new piece|all games|share|print|full ?screen|install|export|import|download|save png|^\W*[x×✕✖]\W*$/i;
const DESTRUCT = /delete|remove|erase|reset|clear|start over|restart|new game|new piece|quit|wipe|forget|empty/i;
// whole-game resets: if one is still visibly armed after another tap, the warning is in plain sight. Only a
// per-item action (Delete guest, Remove measure) must not carry over to the next item.
const WHOLE = /start over|reset( all)?\b|new game|new piece|restart|clear (all|the)|erase (all|every)|wipe|everything|all stars/i;
const CONFIRM = /again|sure|confirm|really|tap to (clear|quit|delete|reset)/i;
const NAMES = ["Ana", "Ben", "Cy", "Dee", "Eli", "Fay", "Gus", "Hal"];
const WALK = 10, ARM_MS = 350, OTHER_MS = 900;

// "1 <plural>": skip "Player 1 wins", "Level 1 scores", "1 series", "1 glass", "1.5 cups", "11 cups", "2-1 wins"
const LABEL_BEFORE = /\b(player|team|level|round|step|hall|part|page|day|week|chapter|stage|wave|loaf|room|lane|track|song|game|question|card|slot|drawer|tier|grade|unit|lesson|mission|act|scene|book|row|column|box|table|seat|guest|episode|seed|bowl|ring|p|no|number|#|version|v|class|period|zone|world|area|map|puzzle|quiz|test|set|match|heat|leg|bout|turn|move|line|verse|track|tine|key|door|bay|tab)\.?\s*$/i;
const NOT_PLURAL = /^(.*(ss|us|is|ous|ics|ys)|tweezers|scissors|pliers|tongs|glasses|goggles|binoculars|pants|jeans|shorts|trousers|leggings|pajamas|clothes|headphones|earmuffs|series|species|news|means|always|pants|thanks|yes|this|his|its|was|has|does|goes|gets|wins|loses|plays|says|takes|makes|needs|picks|scores|moves|leads|starts|ends|ties|beats|lives on|times?|minus|plus|bonus|focus|status|canvas|atlas|gas|alias|chaos|lens|dice|odds|ones|less|kudos|tennis|chess|across|perhaps|whereas|unless|reads|stays|shows|keeps|holds|hits|runs|sits|turns|lands|falls|rolls|works|counts|means|equals|remains|owes|gives|left)$/i;
const pluralSlips = text => {
  const out = [];
  const re = /(^|[^\d.,:\/\-x×+])\b1 ([a-z]{3,}s)\b/gi;
  for (let m; (m = re.exec(text));) {
    const before = text.slice(Math.max(0, m.index - 14), m.index + m[1].length);
    if (LABEL_BEFORE.test(before) || NOT_PLURAL.test(m[2])) continue;
    out.push(`"1 ${m[2]}"`);
  }
  return [...new Set(out)];
};

const label = el => ((el.getAttribute("aria-label") || el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() || "(no text)").slice(0, 40);
const listButtons = page => page.evaluate(() => {
  const out = []; let k = 0;
  for (const b of document.querySelectorAll("button, [role=button], input[type=button], input[type=submit]")) {
    b.removeAttribute("data-prc");
    if (b.disabled || b.getAttribute("aria-disabled") === "true" || b.closest("[data-rapid]")) continue;
    const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue;
    const st = getComputedStyle(b); if (st.visibility === "hidden" || st.pointerEvents === "none") continue;
    b.setAttribute("data-prc", String(++k));
    out.push({ k, label: ((b.getAttribute("aria-label") || b.innerText || b.textContent || "").replace(/\s+/g, " ").trim() || "(no text)").slice(0, 40) });
  }
  return out;
});
const aim = async (page, k) => {
  await page.locator(`[data-prc="${k}"]`).first().scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
  return page.evaluate(k => {
    const b = document.querySelector(`[data-prc="${k}"]`); if (!b) return null;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;
    const top = document.elementFromPoint(x, y);
    return top && (top === b || b.contains(top)) ? { x, y } : null;
  }, k);
};
const tapLabel = async (page, want) => {
  for (const b of await listButtons(page)) if (b.label === want) { const at = await aim(page, b.k); if (at) { await page.touchscreen.tap(at.x, at.y); return b.k; } }
  return null;
};
const fillNames = async page => {
  const boxes = page.locator('input[type=text]:visible, input:not([type]):visible');
  const nb = Math.min(await boxes.count().catch(() => 0), 8);
  for (let i = 0; i < nb; i++) { const el = boxes.nth(i); if (!(await el.inputValue().catch(() => "x"))) await el.fill(NAMES[i]).catch(() => {}); }
};
// the other buttons, closest in the page first (a guest card next to "Delete guest" before the tab bar)
const nearest = async (page, b, others) => {
  const dist = await page.evaluate(({ k, ks }) => {
    const chain = el => { const c = []; for (; el; el = el.parentElement) c.push(el); return c; };
    const t = chain(document.querySelector(`[data-prc="${k}"]`));
    return ks.map(o => { const c = chain(document.querySelector(`[data-prc="${o}"]`)); const i = c.findIndex(x => t.includes(x)); return i < 0 ? 99 : i + t.indexOf(c[i]); });
  }, { k: b.k, ks: others.map(o => o.k) });
  return others.map((o, i) => ({ o, d: dist[i] })).sort((a, b) => a.d - b.d).map(x => x.o.label).filter((l, i, a) => a.indexOf(l) === i).slice(0, 4);
};
// what the button acts on: the text and field values of the panel around it, without its own label
const CONTEXT = `(b, own) => { const anc = b.closest("section,article,form,fieldset,[role=region],[role=tabpanel],[role=dialog],dialog,.card,.panel,.editor") || (b.parentElement && b.parentElement.parentElement) || b.parentElement || document.body;
  const vals = [...anc.querySelectorAll("input,select,textarea")].map(x => x.type === "checkbox" || x.type === "radio" ? x.checked : x.value).join("|");
  return (anc.innerText || "").split(own).join("") + "#" + vals; }`;
const visibleText = page => page.evaluate(() => document.body ? document.body.innerText : "");
const newPage = async (browser, viewport) => {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on("dialog", d => d.dismiss().catch(() => {}));
  await page.addInitScript(() => { try { speechSynthesis.speak = () => {}; } catch (e) {} });
  return { ctx, page };
};
const PHONE = { width: 390, height: 844 };

// Walk forward with single taps. Returns the path pressed, plural slips seen, and destructive buttons met (with the path to reach them).
async function walk(browser, address) {
  const { ctx, page } = await newPage(browser, PHONE);
  const pathPressed = [], slips = new Set(), found = [], tried = new Map();
  try {
    await page.goto(address, { waitUntil: "load", timeout: 20000 }); await page.waitForTimeout(800);
    for (let step = 0; step <= WALK; step++) {
      await fillNames(page);
      pluralSlips(await visibleText(page)).forEach(s => slips.add(s));
      const btns = await listButtons(page);
      for (const b of btns) if (DESTRUCT.test(b.label) && !found.some(f => f.label === b.label) && found.length < 3 && await aim(page, b.k))
        found.push({ label: b.label, path: pathPressed.slice(), others: await nearest(page, b, btns.filter(o => o.label !== b.label && !SKIP.test(o.label))) });
      if (step === WALK) break;
      const cap = b => START.test(b.label) ? 6 : ADD.test(b.label) ? 3 : 1;
      const fresh = btns.filter(b => !SKIP.test(b.label) && (tried.get(b.label) || 0) < cap(b));
      let pick = null;
      for (const c of [...fresh.filter(b => START.test(b.label)), ...fresh.filter(b => ADD.test(b.label)), ...fresh.filter(b => !START.test(b.label) && !ADD.test(b.label))]) {
        const at = await aim(page, c.k); if (at) { pick = { ...c, ...at }; break; } tried.set(c.label, 99);
      }
      if (!pick) break;
      tried.set(pick.label, (tried.get(pick.label) || 0) + 1); pathPressed.push(pick.label);
      await page.touchscreen.tap(pick.x, pick.y); await page.waitForTimeout(700);
    }
  } catch (e) { /* a page that will not load is smoke_new_apps.js's business */ }
  await ctx.close();
  return { path: pathPressed, slips: [...slips], found };
}

// One trial: replay the path, arm `target`, tap `other`, tap `target` once. Returns a problem string or null.
async function confirmTrial(browser, address, cand, other) {
  const { ctx, page } = await newPage(browser, PHONE);
  try {
    await page.goto(address, { waitUntil: "load", timeout: 20000 }); await page.waitForTimeout(800);
    for (const step of cand.path) { await fillNames(page); if (!(await tapLabel(page, step))) return null; await page.waitForTimeout(700); }
    await fillNames(page);
    const k = await tapLabel(page, cand.label); if (!k) return null;
    await page.waitForTimeout(ARM_MS);
    const armedLabel = await page.evaluate(k => { const b = document.querySelector(`[data-prc="${k}"]`); return b && b.isConnected ? (b.innerText || b.textContent || "").trim() : null; }, k);
    if (!armedLabel || !CONFIRM.test(armedLabel)) return null;          // not a two-tap confirm: out of scope here
    // mark the armed button so it can be found after a redraw (same element, or a new one with either label)
    await page.evaluate(k => { const b = document.querySelector(`[data-prc="${k}"]`); if (b) b.setAttribute("data-prc-target", "1"); }, k);
    const snap = () => page.evaluate(({ src, a, p }) => { const f = eval(src); const b = document.querySelector("[data-prc-target]");
      return b && b.isConnected && b.getClientRects().length ? f(b, a).split(p).join("") : null; }, { src: CONTEXT, a: armedLabel, p: cand.label });
    const before = await snap();
    if (!(await tapLabel(page, other))) return null;
    await page.waitForTimeout(OTHER_MS);
    const after = await snap();
    const screenChanged = before !== null && after !== null && before !== after;   // the same button, now acting on something else
    const where = await page.evaluate(({ a, p }) => {
      let b = document.querySelector("[data-prc-target]");
      if (!b || !b.isConnected || !b.getClientRects().length) b = [...document.querySelectorAll("button,[role=button]")].find(x => x.getClientRects().length && [a, p].includes((x.innerText || x.textContent || "").replace(/\s+/g, " ").trim()));
      if (!b) return null;
      // a redraw to a new screen leaves the old, hidden button marked too: keep the mark on the visible one only (22 Dec: List Rally false alarm)
      document.querySelectorAll("[data-prc-target]").forEach(x => { if (x !== b) x.removeAttribute("data-prc-target"); });
      b.setAttribute("data-prc-target", "1"); b.scrollIntoView({ block: "center" });
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
      return top && (top === b || b.contains(top)) ? { x, y, label: (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim() } : null;
    }, { a: armedLabel.replace(/\s+/g, " "), p: cand.label });
    if (!where) return null;                                            // the screen moved on: nothing to tap
    const showsArmed = CONFIRM.test(where.label);
    if (showsArmed && (!screenChanged || WHOLE.test(cand.label))) return null;   // visible warning: a second tap is fair                      // still visibly armed on the same screen: a second tap is fair
    await page.touchscreen.tap(where.x, where.y); await page.waitForTimeout(ARM_MS);
    const now = await page.evaluate(() => { const b = document.querySelector("[data-prc-target]"); return b && b.isConnected && b.getClientRects().length ? (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim() : null; });
    const reArmed = now !== null && CONFIRM.test(now);
    if (reArmed) return null;
    return showsArmed
      ? `"${cand.label}" stayed armed after "${other}" changed what it acts on: one tap then went through`
      : `"${cand.label}" went back to its plain label after "${other}" but stayed armed: one tap then went through`;
  } catch (e) { return null; } finally { await ctx.close(); }
}

async function sidewaysProblems(browser, address) {
  const { ctx, page } = await newPage(browser, { width: 844, height: 390 });
  const out = [];
  const probe = () => page.evaluate(() => {
    const W = innerWidth, H = innerHeight, bad = [];
    const scrolls = (el, ax) => { for (let a = el.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a);
        if (/(auto|scroll)/.test(ax === "y" ? s.overflowY : s.overflowX) && (ax === "y" ? a.scrollHeight > a.clientHeight + 2 : a.scrollWidth > a.clientWidth + 2)) return true; }
      const d = document.scrollingElement, hid = getComputedStyle(document.body)[ax === "y" ? "overflowY" : "overflowX"] === "hidden" || getComputedStyle(document.documentElement)[ax === "y" ? "overflowY" : "overflowX"] === "hidden";
      return !hid && (ax === "y" ? d.scrollHeight > H + 2 : d.scrollWidth > W + 2); };
    for (const b of document.querySelectorAll("button, [role=button], input, select, a[href]")) {
      const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
      if (!r.width || !r.height || cs.visibility === "hidden" || +cs.opacity === 0 || b.closest("[hidden],[aria-hidden=true],dialog:not([open])")) continue;
      if ((r.top > H - 4 && !scrolls(b, "y")) || (r.left > W - 4 && !scrolls(b, "x")))
        bad.push(((b.innerText || b.value || b.getAttribute("aria-label") || b.tagName) + "").replace(/\s+/g, " ").trim().slice(0, 30));
    }
    return bad;
  });
  try {
    await page.goto(address, { waitUntil: "load", timeout: 20000 }); await page.waitForTimeout(800);
    const a = await probe(); if (a.length) out.push("held sideways, off screen with no scroll on the first screen: " + a.slice(0, 4).join(", "));
    const s = (await listButtons(page)).find(b => START.test(b.label) && !SKIP.test(b.label));
    if (s) { await fillNames(page); const at = await aim(page, s.k); if (at) { await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(1200);
      const c = await probe(); if (c.length) out.push(`held sideways, off screen with no scroll after "${s.label}": ` + c.slice(0, 4).join(", ")); } }
  } catch (e) { }
  await ctx.close();
  return out;
}

/** Problems (strings) for one page address. Empty = none of the three on the path walked. */
async function playsRightProblems(browser, address, opts = {}) {
  const problems = [];
  const w = await walk(browser, address);
  if (w.slips.length) problems.push("a count of one with a plural word: " + w.slips.slice(0, 4).join(", "));
  let trials = 0;
  for (const cand of w.found) {
    for (const other of cand.others) {
      if (++trials > (opts.maxTrials || 8)) break;
      const p = await confirmTrial(browser, address, cand, other);
      if (p) { problems.push(p); break; }
    }
  }
  problems.push(...(await sidewaysProblems(browser, address)));
  return opts.withPath ? { problems, path: w.path, confirms: w.found.map(f => f.label) } : problems;
}

// ---------- self-test ----------
const css = `<style>body{font:18px sans-serif;margin:0}button{display:block;margin:8px;width:300px;height:56px;font-size:18px}</style>`;
const ARMER = `function arm(b, plain, act) { let at = 0; b.onclick = () => { const n = performance.now();
  if (at && n - at >= 700) { at = 0; b.textContent = plain; act(); return; } if (at) return; at = n; b.textContent = "Tap again to delete"; }; return () => { at = 0; b.textContent = plain; }; }`;
const PAGES = {
  // guest list: Delete armed for A carries over when you pick B (BAD) / disarmed on every redraw (GOOD)
  carry: fix => `<!doctype html><title>t</title>${css}<div id="who">Guest: A</div><button id="a">Guest A</button><button id="bb">Guest B</button><button id="d">Delete guest</button>
<script>${ARMER} let sel = "A"; const list = ["A", "B"]; const dis = arm(d, "Delete guest", () => { list.splice(list.indexOf(sel), 1); who.textContent = "Deleted " + sel; });
const pick = s => { sel = s; who.textContent = "Guest: " + s; ${fix ? "dis();" : ""} }; a.onclick = () => pick("A"); bb.onclick = () => pick("B");</script>`,
  // panel redraw puts the plain label back but leaves it armed (BAD) / redraw disarms (GOOD)
  hidden: fix => `<!doctype html><title>t</title>${css}<div id="p"></div><script>let armedAt = 0, n = 0;
const draw = () => { ${fix ? "armedAt = 0;" : ""} p.innerHTML = '<div>Layers: ' + n + '</div><button id="v">Brush on varnish</button><button id="r">Start a new piece</button>';
  v.onclick = () => { n++; draw(); }; r.onclick = () => { const t = performance.now(); if (armedAt && t - armedAt >= 700) { armedAt = 0; n = 0; p.innerHTML = "<div>New piece</div>"; return; } if (armedAt) return; armedAt = t; r.textContent = "Tap again to start a new piece"; }; };
draw();</script>`,
  // a fair second tap: still visibly armed on an unchanged screen (GOOD both ways)
  fair: () => `<!doctype html><title>t</title>${css}<button id="s">Sound</button><button id="x">Hint</button><button id="d">Delete guest</button>
<script>${ARMER} arm(d, "Delete guest", () => { document.title = "gone"; }); x.onclick = () => {};</script>`,
  // a whole-game reset still visibly armed after the board changed (GOOD: the warning is in plain sight)
  whole: () => `<!doctype html><title>t</title>${css}<div><div id="b">Board: 0</div><button id="z">Randomize</button><button id="d">Start over</button></div>
<script>${ARMER} arm(d, "Start over", () => { b.textContent = "Board: 0"; }); z.onclick = () => { b.textContent = "Board: " + Math.random(); };</script>`,
  plural: fix => `<!doctype html><title>t</title>${css}<p>${fix ? "1 cup of flour, 2 cups of water" : "1 cups of flour, 2 cups of water"}. Player 1 wins. Level 1 scores. 1.5 cups. 11 cups. 1 series. 1 tweezers left.</p><button>Start</button>`,
  sideways: fix => `<!doctype html><title>t</title><body style="margin:0;height:100vh;overflow:hidden"><div style="height:100vh;${fix ? "overflow-y:auto" : ""}"><div style="height:520px">board</div><button>Answer A</button></div></body>`,
};

async function selfTest() {
  const { chromium } = require("playwright");
  const http = require("http");
  const server = http.createServer((req, res) => { const m = req.url.match(/^\/(\w+)\/(good|bad)$/); const f = m && PAGES[m[1]];
    if (!f) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": "text/html" }); res.end(f(m[2] === "good")); });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  const cases = [["carry", "bad", true], ["carry", "good", false], ["hidden", "bad", true], ["hidden", "good", false],
    ["fair", "good", false], ["whole", "good", false], ["plural", "bad", true], ["plural", "good", false], ["sideways", "bad", true], ["sideways", "good", false]];
  let fails = 0;
  for (const [name, kind, expectProblem] of cases) {
    const p = await playsRightProblems(browser, `${base}/${name}/${kind}`);
    const ok = (p.length > 0) === expectProblem; if (!ok) fails++;
    console.log(`${ok ? "pass" : "FAIL"}  ${name}/${kind}: ${p.length ? p.join(" | ") : "no problems"}`);
  }
  await browser.close(); server.close();
  console.log(fails ? `${fails} self-test case(s) FAILED` : `all ${cases.length} self-test cases pass`);
  process.exit(fails ? 1 : 0);
}

module.exports = { playsRightProblems, pluralSlips };

if (require.main === module) {
  (async () => {
    if (process.argv.includes("--self-test")) return selfTest();
    const { chromium } = require("playwright");
    const http = require("http"), fs = require("fs");
    const ROOT = process.env.PRC_ROOT || __dirname;   // PRC_ROOT: test a copy kept outside the folder
    const files = process.argv.slice(2).filter(a => !a.startsWith("--"));
    const server = http.createServer((req, res) => { const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
      fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": p.endsWith(".html") ? "text/html" : "application/octet-stream" }); res.end(d); }); });
    await new Promise(r => server.listen(0, "127.0.0.1", r));
    const browser = await chromium.launch({ args: ["--mute-audio"] });
    const results = [];
    for (const f of files) {
      const rel = path.isAbsolute(f) ? path.relative(ROOT, f) : f;
      const url = `http://127.0.0.1:${server.address().port}/${rel.split(/[\\/]/).map(encodeURIComponent).join("/")}`;
      const r = await playsRightProblems(browser, url, { withPath: true });
      results.push({ file: rel, ok: r.problems.length === 0, ...r });
    }
    await browser.close(); server.close();
    console.log(JSON.stringify({ checked_at: new Date().toISOString(), results }, null, 1));
  })();
}
