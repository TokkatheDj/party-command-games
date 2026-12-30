/* pad.js - play the Amigo Arcade with a game controller (Xbox, PlayStation, Switch Pro...), 18 Nov 2026.
 *
 * Uses the browser's standard Gamepad API, so the same file works on Windows, Mac, Chromebooks,
 * Android and iPad (pair the controller over Bluetooth, then press any button on it).
 *
 *   left stick / D-pad  arrow keys            A        Space, or press what's under the pointer
 *   right stick         moves a pointer       hold A   drag (link candies)
 *   B                   Escape                Start    Enter
 *
 * <script src="pad.js" data-mode="...">
 *   menu   the Arcade front page: the D-pad moves between games, A opens one
 *   game   a game page: buttons become the keys above, plus the pointer
 *   relay  play.html: the student game runs in a locked frame, so presses are passed in to
 *          the small receiver that play.html adds to the game (window.AmigoPad.receiver)
 * A game that reads the controller itself (Squad Leader) is left alone: the moment it gets a
 * controller from navigator.getGamepads, this file stops sending anything, so no press counts twice.
 */
(() => {
  if (window.AmigoPad) return;
  const me = document.currentScript;
  const MODE = (me && me.dataset.mode) || "game";
  const realGet = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : null;
  let gameHasOwnPad = false, frameHasOwnPad = false;

  // a game that asks for controllers and gets one handles them itself: stand aside
  if (realGet && MODE !== "menu") {
    try {
      navigator.getGamepads = function () {
        const list = realGet();
        if (!polling && [...list].some(p => p && p.connected)) gameHasOwnPad = true;
        return list;
      };
    } catch (e) { /* read-only in some browsers: then nothing to detect */ }
  }

  const KEYS = {
    ArrowUp: ["ArrowUp", 38], ArrowDown: ["ArrowDown", 40], ArrowLeft: ["ArrowLeft", 37], ArrowRight: ["ArrowRight", 39],
    " ": ["Space", 32], Enter: ["Enter", 13], Escape: ["Escape", 27],
  };

  /* ---------- sending ---------- */
  const stage = () => (MODE === "relay" ? document.querySelector("#stage iframe") : null);

  function keyEvent(type, key) {
    const [code, keyCode] = KEYS[key];
    if (MODE === "relay") { const f = stage(); if (f) f.contentWindow.postMessage({ amigoPad: "key", type, key }, "*"); return null; }
    const ev = fireKey(document, type, key, code, keyCode);
    if (type === "keydown" && key.startsWith("Arrow") && ev && !ev.defaultPrevented) navFocus(document, key);
    // A the game ignored on a menu (19 Nov 2026: Boo Tag's "1 Player / 2 Players" menu): highlight
    // the likeliest button so A visibly does something; the next A presses it
    if (type === "keydown" && key === " " && ev && !ev.defaultPrevented) navFocus(document, "first");
    return ev;
  }

  function pointerAt(type, x, y) {
    if (MODE === "relay") {
      const f = stage(); if (!f) return;
      const r = f.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
      f.contentWindow.postMessage({ amigoPad: "ptr", type, x: x - r.left, y: y - r.top }, "*");
      return;
    }
    firePointer(document, type, x, y);
  }

  /* ---------- the pointer (right stick) ---------- */
  let cur = null, cx = innerWidth / 2, cy = innerHeight / 2, curShown = false, held = false;
  function cursorEl() {
    if (cur && cur.isConnected) return cur;
    cur = document.createElement("div");
    cur.setAttribute("aria-hidden", "true");
    cur.style.cssText = "position:fixed;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;" +
      "border:4px solid #ffe14d;box-shadow:0 0 0 3px #141a33,0 0 12px #ffe14d;pointer-events:none;z-index:2147483647;display:none";
    (document.body || document.documentElement).appendChild(cur);
    return cur;
  }
  function showCursor(on) {
    curShown = on; const c = cursorEl();
    c.style.display = on ? "block" : "none";
    c.style.transform = `translate(${cx}px,${cy}px) scale(${held ? 0.8 : 1})`;
  }

  /* ---------- the front page: move between games ---------- */
  function focusables() {
    return [...document.querySelectorAll("a[href],button:not([disabled]),[tabindex]:not([tabindex='-1'])")]
      .filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== "hidden"; });
  }
  function moveFocus(dir) {
    const all = focusables(); if (!all.length) return;
    const now = document.activeElement && all.includes(document.activeElement) ? document.activeElement : null;
    if (!now) { focus(all.find(e => e.classList.contains("card")) || all[0]); return; }
    const a = now.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestD = Infinity, pool = all;
    // Up from a game goes to the game above it, not to buttons pinned over the page, until the top row (28 Dec 2026)
    if (dir === "ArrowUp" && now.classList.contains("card")) { const up = all.filter(e => e.classList.contains("card") && e.getBoundingClientRect().bottom <= a.top + 2); if (up.length) pool = up; }
    for (const e of pool) {
      if (e === now) continue;
      const b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      const along = { ArrowRight: dx, ArrowLeft: -dx, ArrowDown: dy, ArrowUp: -dy }[dir];
      const across = dir === "ArrowLeft" || dir === "ArrowRight" ? Math.abs(dy) : Math.abs(dx);
      if (along <= 2) continue;
      const d = along + across * 2;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) focus(best);
  }
  function focus(e) {
    e.focus({ preventScroll: true });
    e.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  if (MODE === "menu") {
    const st = document.createElement("style");
    st.textContent = "a:focus-visible,button:focus-visible,.card:focus{outline:5px solid #ffe14d;outline-offset:4px;box-shadow:0 0 0 9px #141a33}";
    document.head.appendChild(st);
  }
  // Safari won't move focus to a link unless it has a tabindex
  function tabbable() { if (MODE === "menu") for (const a of document.querySelectorAll("a[href]:not([tabindex])")) a.tabIndex = 0; }

  /* ---------- a short hint the first time a controller shows up ---------- */
  let hinted = false;
  function hint() {
    if (hinted) return; hinted = true;
    const h = document.createElement("div");
    h.setAttribute("role", "status");
    h.textContent = MODE === "menu"
      ? "🎮 Controller ready! Move with the stick or D-pad, press A to play." + (document.querySelector(".chip.on") ? " LB or RB: categories." : "")
      : "🎮 Controller ready! Stick = move, A = jump / press, right stick = pointer.";
    h.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);max-width:calc(100% - 32px);" +
      "background:#141a33;color:#fff;font:700 16px system-ui,sans-serif;padding:10px 16px;border-radius:12px;" +
      "border:3px solid #ffe14d;z-index:2147483646;pointer-events:none;transition:opacity .6s";
    (document.body || document.documentElement).appendChild(h);
    setTimeout(() => { h.style.opacity = "0"; }, 3500);
    setTimeout(() => h.remove(), 4300);
  }

  /* ---------- reading the controller, every frame ---------- */
  let polling = false, padIdx = -1;
  const was = {};                         // logical control -> pressed last frame
  const repeatAt = {};                    // menu auto-repeat
  function readPad() {
    if (!realGet) return null;
    let list = [];
    polling = true;
    try { list = [...realGet()].filter(p => p && p.connected && p.buttons && p.buttons.length); } catch (e) { list = []; }
    polling = false;
    if (!list.length) return null;
    const live = list.find(p => p.buttons.some(b => b.pressed));   // Windows can list a phantom pad first
    if (live) padIdx = live.index;
    return list.find(p => p.index === padIdx) || list[0];
  }
  // Button LAYOUT (19 Nov 2026): the browser numbers buttons by their LABEL, so on a Nintendo-style
  // pad (Switch Pro, Joy-Con, many 8BitDo) the bottom button, printed "B", arrives as B. Games should
  // follow POSITION, like an Xbox: bottom = confirm (A), right = back (B), left = X, top = Y. For such a
  // pad, swap A<->B and X<->Y. "Auto" goes by the pad's name; the Controller Practice page can set it by
  // hand for a site (localStorage "amigoPadLayout" = "nintendo" | "xbox").
  const NINTENDO = /nintendo|pro controller|switch|joy-?con|057e/i;
  // NOT an Apple exception: on the owner's iPad (19 Nov, Chrome and Safari) the bottom button also arrives as B
  // by LABEL, like Windows. An earlier guess that iPads report by position was wrong.
  function nintendoLayout(p) {
    let o = null;
    try { o = localStorage.getItem("amigoPadLayout"); } catch (e) {}
    if (o === "nintendo") return true;
    if (o === "xbox") return false;
    return NINTENDO.test((p && p.id) || "");
  }
  const POS = [1, 0, 3, 2];
  let swap = false;
  const btn = (p, i) => { const j = swap && i < 4 ? POS[i] : i; return !!(p.buttons[j] && (p.buttons[j].pressed || p.buttons[j].value > 0.5)); };

  function edge(name, down, onDown, onUp) {
    if (down && !was[name]) onDown && onDown();
    if (!down && was[name]) onUp && onUp();
    was[name] = down;
  }

  function frame(t) {
    requestAnimationFrame(frame);
    const p = readPad();
    if (!p) return;
    swap = nintendoLayout(p);
    hint();
    if (gameHasOwnPad || frameHasOwnPad) return;          // the game drives itself
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, rx = p.axes[2] || 0, ry = p.axes[3] || 0;
    const dir = {
      ArrowLeft: btn(p, 14) || ax < (was.ArrowLeft ? -0.35 : -0.5),
      ArrowRight: btn(p, 15) || ax > (was.ArrowRight ? 0.35 : 0.5),
      ArrowUp: btn(p, 12) || ay < (was.ArrowUp ? -0.35 : -0.5),
      ArrowDown: btn(p, 13) || ay > (was.ArrowDown ? 0.35 : 0.5),
    };
    const anyDir = Object.values(dir).some(Boolean);

    if (MODE === "menu") {
      // the Games Arcade plays games in a frame over its menu: while one is open the menu stays
      // still (the game's own pad.js has the controller) and View / Select goes back to the games
      if (api.paused && api.paused()) { edge("Back", btn(p, 8), () => api.onBack && api.onBack()); return; }
      tabbable();
      for (const k of Object.keys(dir)) {
        if (dir[k] && (!was[k] || t >= repeatAt[k])) { moveFocus(k); repeatAt[k] = t + (was[k] ? 140 : 380); }
        was[k] = dir[k];
      }
      edge("LR", btn(p, 4) || btn(p, 5), () => { const c = document.querySelector(".chip.on"); if (c) focus(c); });   // shoulder buttons: straight to the categories
      edge("A", btn(p, 0) || btn(p, 9), () => { const a = document.activeElement; if (a && a !== document.body) a.click(); else moveFocus("ArrowDown"); });
      return;
    }

    for (const k of Object.keys(dir)) edge(k, dir[k], () => keyEvent("keydown", k), () => keyEvent("keyup", k));
    if (anyDir && curShown && !held) showCursor(false);

    // right stick moves the pointer (speed grows with the push)
    const m = Math.hypot(rx, ry);
    if (m > 0.2) {
      const sp = 14 * Math.min(1, (m - 0.2) / 0.8) ** 1.6;
      cx = Math.max(0, Math.min(innerWidth - 1, cx + (rx / m) * sp * 1.6));
      cy = Math.max(0, Math.min(innerHeight - 1, cy + (ry / m) * sp * 1.6));
      showCursor(true);
      if (held) pointerAt("pointermove", cx, cy);
    }

    edge("A", btn(p, 0), () => {
      if (curShown) { held = true; showCursor(true); pointerAt("pointerdown", cx, cy); return; }
      const a = pressableFocus();
      if (MODE !== "relay" && a && /^(BUTTON|A|SUMMARY)$/.test(a.tagName)) { a.click(); return; }
      if (pressStart()) { was.Aclick = true; return; }
      const ev = keyEvent("keydown", " ");
      if (ev && !ev.defaultPrevented && !document.querySelector(".amigo-pad-focus")) {
        const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        if (hit && hit.tagName === "CANVAS") { cx = innerWidth / 2; cy = innerHeight / 2; showCursor(true); }
      }
    }, () => {
      if (held) { held = false; showCursor(true); pointerAt("pointerup", cx, cy); return; }
      if (was.Aclick) { was.Aclick = false; return; }
      keyEvent("keyup", " ");
    });
    edge("B", btn(p, 1), () => keyEvent("keydown", "Escape"), () => keyEvent("keyup", "Escape"));
    edge("Start", btn(p, 9), () => {
      // 13 Dec 2026: Start on a highlighted button presses it, as A does (a first Start may have scrolled to Start)
      const a = pressableFocus();
      if (MODE !== "relay" && a && a.classList && a.classList.contains("amigo-pad-focus") && /^(BUTTON|A|SUMMARY)$/.test(a.tagName)) { a.click(); was.Sclick = true; return; }
      if (pressStart()) was.Sclick = true; else keyEvent("keydown", "Enter");
    },
      () => { if (was.Sclick) was.Sclick = false; else keyEvent("keyup", "Enter"); });
  }

  // 15 Dec 2026 (controller check): a game's Start button keeps focus when its title screen FADES out (see-through,
  // untouchable) instead of switching off, or when a card opens over it; A then pressed that unseen button again on every
  // press and restarted the game. A focused button counts only if a child could see and tap it: it has a size and is the
  // thing under at least one of five spots on it. Otherwise it is let go, and A goes on as if nothing were focused.
  function tappable(a) {
    const r = a.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    const spots = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]], inView = [];
    for (const [fx, fy] of spots) { const x = r.left + r.width * fx, y = r.top + r.height * fy; if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) inView.push([x, y]); }
    if (!inView.length) return true;              // off the screen: leave it to the game
    return inView.some(([x, y]) => { const h = document.elementFromPoint(x, y); return h && (h === a || a.contains(h)); });
  }
  function pressableFocus() {
    const a = document.activeElement;
    if (MODE === "relay" || !a || a === document.body || a === document.documentElement || !a.getBoundingClientRect) return a;
    if (tappable(a)) return a;
    try { a.blur(); } catch (e) {}
    return document.activeElement;
  }

  // A title screen with only a START button and nothing focused (Click Click): A or Start presses it
  // Most wanted first (19 Nov 2026: Line Limit's A pressed the small "New game" in its header
  // instead of the big "Start the game"): a Start / Play button beats Spin / Roll / Deal
  // 13 Dec 2026: play\b, so "+ Player" (Match Snatch) is not a Play button
  const START = [/^\W*(start(?!\s*(over|again))|play\b(?!\s*again)|begin|let'?s (go|play|start)|tap to (start|play)|1 player|one player|single player|solo)/i,
                 /^\W*(go\b|ready|spin|roll|deal|new word|let'?s)/i];   // never "New game" / "Start over" / "Play again": they would restart a game in progress (Line Limit, ABC Barnyard)
  function pressStart() {
    if (MODE === "relay") return false;            // inside the locked frame the game decides
    const a = document.activeElement;
    if (a && a !== document.body && a !== document.documentElement) return false;
    const shown = [...document.querySelectorAll("button,[role=button],input[type=button],input[type=submit]")].filter(e => {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return r.width && r.height && cs.visibility !== "hidden" && !e.disabled && r.bottom > 0 && r.top < innerHeight && tappable(e);   // 15 Dec 2026: not a faded or covered one
    });
    const label = e => (e.innerText || e.value || e.getAttribute("aria-label") || "").trim();
    let b = null;
    for (const re of START) { b = shown.find(e => re.test(label(e))); if (b) break; }
    // 13 Dec 2026 (~30 Game Night setup screens): no Start on screen but one further down the page: scroll to it
    // and highlight it; the next A (or Start) presses it, so a child sees what they are about to press
    if (!b) return !!navFocus(document, "start");
    b.click();
    return true;
  }

  /* ---------- turning controls into page events (also used inside the locked frame) ---------- */
  function fireKey(doc, type, key, code, keyCode) {
    const ev = new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true, composed: true });
    for (const [k, v] of [["keyCode", keyCode], ["which", keyCode], ["charCode", 0]]) {
      try { Object.defineProperty(ev, k, { get: () => v }); } catch (e) {}
    }
    // like a real keyboard: from the focused element, else <body> (never document: Blocky Obby calls e.target.closest)
    const target = doc.activeElement || doc.body || doc;
    target.dispatchEvent(ev);
    return ev;
  }
  // D-pad in menus (19 Nov 2026: Candy Math's and Brick Dash's menus ignored the D-pad). When the game didn't
  // use an arrow key and the middle of the screen isn't a game canvas (so a menu or title screen is showing),
  // move a highlighted selection to the nearest button that way; A then presses it. Self-contained, because
  // the receiver inside a student game's locked frame runs the same function.
  function navFocus(doc, dir) {
    var W = doc.defaultView, hit = doc.elementFromPoint(W.innerWidth / 2, W.innerHeight / 2);
    if (hit && hit.tagName === "CANVAS") {
      // A picture in the middle usually means the game drives itself with the arrows. 29 Dec 2026: not when it never mentions
      // arrows (Slow Focus, Telephone Doodle: the D-pad did nothing at all) or asks for its buttons with
      // <html data-pad="buttons">. A game with script files this can't read is left as it was.
      var asks = doc.documentElement.getAttribute("data-pad") === "buttons";
      if (dir === "first" || dir === "start") return null;
      if (!asks) {
        var knows = [].some.call(doc.scripts, function (s) {
          if (s.src) return !/\/(pad|midi-keys|amigo-theme)\.js/.test(s.src);
          return s.text.indexOf("amigoPad") < 0 && /Arrow(Up|Down|Left|Right)|["'`]Arrow|\bkeyCode\b/.test(s.text);
        });
        if (knows || doc.querySelector("[onkeydown]")) return null;
      }
    }
    if (!doc.getElementById("amigo-pad-focus-style")) {
      var st = doc.createElement("style"); st.id = "amigo-pad-focus-style";
      st.textContent = ".amigo-pad-focus{outline:4px solid #ffcc33 !important;outline-offset:3px !important;box-shadow:0 0 0 8px rgba(20,26,51,.55) !important}";
      (doc.head || doc.documentElement).appendChild(st);
    }
    var SEL = "button,a[href],[role=button],input[type=button],input[type=submit],select";
    // 15 Dec 2026: only a control a child can see and tap: the thing under one of five spots on it (not a faded-out
    // title screen's Start, not a button under an open card)
    var seen = function (e, r) {
      var pts = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
      for (var i = 0; i < pts.length; i++) {
        var x = Math.min(W.innerWidth - 1, Math.max(0, r.left + r.width * pts[i][0])), y = Math.min(W.innerHeight - 1, Math.max(0, r.top + r.height * pts[i][1]));
        var h = doc.elementFromPoint(x, y);
        if (h && (h === e || e.contains(h))) return true;
      }
      return false;
    };
    var lbl = function (e) { return (e.innerText || e.value || e.getAttribute("aria-label") || "").trim(); };
    var START1 = /^\W*(start(?!\s*(over|again))|play\b(?!\s*again)|begin|let'?s (go|play|start)|tap to (start|play)|1 player|one player|single player|solo)/i;
    // 13 Dec 2026 sweep: a first highlight never lands on a control that removes, resets, mutes or nudges something
    // (✕, "Remove last player", 🔊, − / +, "+ Add player"): the next A would press it
    var risky = function (e) { return /✕|×|✖|❌|🗑|\b(remove|delete|clear|reset)\b|\b(sound|mute)\b|🔊|🔇|🔈|🔉|^\W*[−+＋➕–-]\W*$|^\W*([+＋➕]\s*)?add( a)?( player)?\W*$/i.test(lbl(e)); };
    var all = [].slice.call(doc.querySelectorAll(SEL)).filter(function (e) {
      var r = e.getBoundingClientRect(), cs = W.getComputedStyle(e);
      return r.width > 4 && r.height > 4 && !e.disabled && cs.visibility !== "hidden" && cs.display !== "none" && r.bottom > 0 && r.top < W.innerHeight && r.right > 0 && r.left < W.innerWidth
        && seen(e, r);
    });
    var now = all.indexOf(doc.activeElement) >= 0 ? doc.activeElement : null, best = null;
    // 2 Dec 2026: the next button that way is below or above the screen (Clue Ladder's Start): scroll to it.
    // Only inside something a player could scroll, so hidden slides and off-screen panels stay put.
    var scroller = function (e) {
      for (var p = e.parentElement; p && p !== doc.documentElement; p = p.parentElement) {
        // 13 Dec 2026 (Shake On It): <body> can be the scroller, unless <html> takes its overflow
        if (p === doc.body && W.getComputedStyle(doc.documentElement).overflowY === "visible") continue;
        if (/auto|scroll/.test(W.getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
      }
      var root = doc.scrollingElement || doc.documentElement, clip = /hidden|clip/;
      var ov = W.getComputedStyle(doc.documentElement).overflowY;
      if (ov === "visible" && doc.body) ov = W.getComputedStyle(doc.body).overflowY;
      return root.scrollHeight > W.innerHeight + 4 && !clip.test(ov) ? root : null;
    };
    var offscreen = function (down, fx, fy, ok) {
      var far = Infinity, pick = null, sc = null;
      [].slice.call(doc.querySelectorAll(SEL)).forEach(function (e) {
        if (e === now || e.disabled || (ok && !ok(e))) return;
        var r = e.getBoundingClientRect(), cs = W.getComputedStyle(e);
        if (r.width <= 4 || r.height <= 4 || cs.visibility === "hidden" || cs.display === "none" || r.right <= 0 || r.left >= W.innerWidth) return;
        if (r.bottom > 0 && r.top < W.innerHeight) return;   // 15 Dec 2026: already on screen but not seeable (a faded-out card's button): not this way either
        var along = (r.top + r.height / 2 - fy) * (down ? 1 : -1);
        var d = along + Math.abs(r.left + r.width / 2 - fx) * 2;
        if (along <= 2 || d >= far) return;
        var box = scroller(e); if (!box) return;
        far = d; pick = e; sc = box;
      });
      if (!pick) return null;
      var br = pick.getBoundingClientRect(), was = sc.scrollTop;
      sc.scrollTo({ top: was + br.top + br.height / 2 - W.innerHeight / 2, behavior: "instant" });
      br = pick.getBoundingClientRect();
      if (br.bottom <= 0 || br.top >= W.innerHeight || !seen(pick, br)) { sc.scrollTo({ top: was, behavior: "instant" }); return null; }
      return pick;
    };
    var below = function (ok) {   // nothing usable on screen: the nearest one below the middle, else above
      return offscreen(true, W.innerWidth / 2, W.innerHeight / 2, ok) || offscreen(false, W.innerWidth / 2, W.innerHeight / 2, ok);
    };
    var starty = function (e) { return START1.test(lbl(e)) && !risky(e); };
    if (dir === "start") {
      // pressStart found no Start on screen: one further down (or up) the page, scrolled into view
      if (now || all.some(starty)) return null;
      best = below(starty);
      if (!best) return null;
    }
    else if (!now) {
      // first press: a Start / Play button (on screen, else scrolled to), else "New game" on a title menu (13 Dec 2026:
      // Wink Out), else the button nearest the middle of the screen; if that one sits in a row or grid of look-alikes
      // (a level menu), the first of them, so kids start at level 1. Never one of the risky buttons above.
      var safe = all.filter(function (e) { return !risky(e); });
      var near = function (list) {
        return list.slice().sort(function (x, y) {
          var rx = x.getBoundingClientRect(), ry = y.getBoundingClientRect(), cx = W.innerWidth / 2, cy = W.innerHeight / 2;
          return Math.hypot(rx.left + rx.width / 2 - cx, rx.top + rx.height / 2 - cy) - Math.hypot(ry.left + ry.width / 2 - cx, ry.top + ry.height / 2 - cy);
        })[0];
      };
      var newGame = safe.filter(function (e) { return /^\W*new game\W*$/i.test(lbl(e)); });
      var menuOnly = newGame.length === 1 && safe.every(function (e) { return e === newGame[0] || /how to|help|rules|info|setting|❓|⚙|ℹ/i.test(lbl(e)); });
      best = safe.filter(function (e) { return /^\W*(start(?!\s*(over|again))|play\b(?!\s*again)|begin|go\b|let'?s|ready|1 player|one player|single player|solo|spin|roll|deal|new word)/i.test(lbl(e)); })[0]
        || below(starty) || (menuOnly ? newGame[0] : null) || near(safe);
      if (best && !starty(best) && best !== newGame[0]) {
        // look-alikes: same tag, first class and size, side by side in one parent (or one wrapper each, Pip's <li>)
        var cls = function (e) { return String(e.className).split(/\s+/)[0]; }, b0 = best.getBoundingClientRect();
        var up = function (e, n) { while (e && n--) e = e.parentElement; return e; };
        for (var depth = 1; depth <= 2; depth++) {
          var box = up(best, depth), kin = box ? all.filter(function (e) {
            var r = e.getBoundingClientRect();
            return up(e, depth) === box && e.tagName === best.tagName && cls(e) === cls(best) && !risky(e)
              && Math.abs(r.width - b0.width) < b0.width * 0.35 && Math.abs(r.height - b0.height) < b0.height * 0.35;
          }) : [];
          if (kin.length >= 3) { best = kin[0]; break; }
        }
      }
      if (!best) best = below(function (e) { return !risky(e); }) || near(all);   // all risky: as before, never a dead A
    }
    else {
      var a = now.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, bestD = Infinity;
      all.forEach(function (e) {
        if (e === now) return;
        var b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
        var along = { ArrowRight: dx, ArrowLeft: -dx, ArrowDown: dy, ArrowUp: -dy }[dir];
        var across = dir === "ArrowLeft" || dir === "ArrowRight" ? Math.abs(dy) : Math.abs(dx);
        if (along <= 2) return;
        var d = along + across * 2;
        if (d < bestD) { bestD = d; best = e; }
      });
      if (!best && (dir === "ArrowDown" || dir === "ArrowUp")) {
        var from = now.getBoundingClientRect();
        best = offscreen(dir === "ArrowDown", from.left + from.width / 2, from.top + from.height / 2, null);
      }
    }
    if (!best) best = now;   // nowhere further that way: keep (and show) the current one
    if (!best) return null;
    var old = doc.querySelector(".amigo-pad-focus"); if (old) old.classList.remove("amigo-pad-focus");
    best.classList.add("amigo-pad-focus");
    try { best.focus({ preventScroll: true }); } catch (e) { best.focus(); }
    return best;
  }
  function firePointer(doc, type, x, y) {
    const el = doc.elementFromPoint(x, y); if (!el) return;
    const base = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, view: doc.defaultView };
    const down = type !== "pointerup";
    const pe = { ...base, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: down ? 1 : 0, width: 1, height: 1, pressure: down ? 0.5 : 0 };
    el.dispatchEvent(new PointerEvent(type, pe));
    const mouse = { pointerdown: "mousedown", pointermove: "mousemove", pointerup: "mouseup" }[type];
    el.dispatchEvent(new MouseEvent(mouse, { ...base, button: 0, buttons: down ? 1 : 0 }));
    if (type === "pointerup") {
      el.dispatchEvent(new MouseEvent("click", { ...base, button: 0, buttons: 0 }));
      if (el.focus && /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.focus();
    }
  }

  // the receiver play.html appends to each student game (it runs inside the locked frame)
  const receiver = `<script>(function(){
  if (window.__amigoPadIn) return; window.__amigoPadIn = 1;
  var C = ${JSON.stringify(KEYS)};
  var fireKey = ${fireKey.toString()}, firePointer = ${firePointer.toString()}, navFocus = ${navFocus.toString()};
  var real = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : null, told = false;
  if (real) try { navigator.getGamepads = function () { var l = real();
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].connected && !told) { told = true; parent.postMessage({ amigoPad: "own" }, "*"); }
    return l; }; } catch (e) {}
  addEventListener("message", function (e) {
    if (e.source !== parent || !e.data || !e.data.amigoPad) return;
    var d = e.data;
    if (d.amigoPad === "key" && C[d.key]) {
      var ev = fireKey(document, d.type === "keyup" ? "keyup" : "keydown", d.key, C[d.key][0], C[d.key][1]);
      if (d.type === "keydown" && ev && !ev.defaultPrevented) {
        if (/^Arrow/.test(d.key)) navFocus(document, d.key);
        else if ((d.key === " " || d.key === "Enter") && document.activeElement && /^(BUTTON|A|SUMMARY)$/.test(document.activeElement.tagName)) document.activeElement.click();
        else if (d.key === " ") navFocus(document, "first");
      }
    }
    else if (d.amigoPad === "ptr" && /^pointer(down|move|up)$/.test(d.type)) firePointer(document, d.type, +d.x, +d.y);
  });
})();<\/script>`;

  if (MODE === "relay") {
    addEventListener("message", e => {
      const f = stage();
      if (f && e.source === f.contentWindow && e.data && e.data.amigoPad === "own") frameHasOwnPad = true;   // just a yes/no
    });
  }

  const api = window.AmigoPad = {
    receiver,
    newGame() { frameHasOwnPad = false; held = false; },   // play.html calls this on Restart
    nintendoLayout,                                        // the practice page draws buttons by the same rule
    paused: null,                                          // menu pages: () => true while a game is open
    onBack: null,                                          // ...and what View / Select does then
  };
  requestAnimationFrame(frame);
})();
