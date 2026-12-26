/* midi-keys.js - a USB music keyboard plays the piano that is already on the page (23 Dec 2026)
 *
 * Of 351 AppVerse music apps only 4 listened for a MIDI keyboard. About 17 draw a real piano out of page
 * elements that you play with the mouse; this file lets a plugged-in keyboard press those same keys.
 * The AppVerse server adds it to every app page it serves (pad_inject.py), next to pad.js.
 *
 * What it does
 *   - Looks for a real piano: 12 or more key-shaped elements in a row whose light/dark order is the piano's
 *     (2 blacks, 3 blacks ...). Root pickers, step-sequencer cells and note-name chips are NOT pianos: a key
 *     press there would change a setting instead of playing a note, so they are left alone.
 *   - No piano on the page: it does nothing at all and never asks for MIDI.
 *   - A piano: a small "Connect keyboard" chip appears. Tapping it asks the browser for MIDI (once per site)
 *     and is also the tap a browser needs before it will make sound.
 *   - A note on the keyboard becomes a real-looking press on the matching key (pointer + mouse events at the
 *     key's own spot), and letting go becomes the release. Chords work where the app allows several presses.
 *   - A note above or below the on-screen piano is moved by whole octaves until it fits.
 *   - A key hidden under a start screen or a dialog is not pressed (a mouse could not press it either). A piano
 *     that is only scrolled out of view still plays, so you can turn knobs and play at the same time.
 *   - A piano that can only hold one key at a time (Timbre Forge, Wave Carver) is noticed the first time notes
 *     overlap, and is then played one note at a time so nothing is left ringing.
 *   - A page that already reads MIDI itself (Music Maker, Wave Painter, WaveSmith, Songbox) is left alone, so
 *     no note ever sounds twice.
 *
 * Needs Chrome or Edge on localhost or https (browsers hide MIDI from plain http://<address> pages, and
 * Safari on iPad/iPhone has no MIDI for web pages).
 */
(function () {
  "use strict";
  if (window.__midiKeys) return;
  var API = { state: "idle", keys: [], low: 0, high: 0 };
  window.__midiKeys = API;

  // the page reads MIDI itself -> stand aside (pad_inject.py checks this too, on the server)
  function pageHasOwnMidi() {
    var s = document.scripts;
    for (var i = 0; i < s.length; i++) {
      if (/midi-keys\.js/.test(s[i].src || "")) continue;
      if (!s[i].src && /requestMIDIAccess/.test(s[i].textContent || "")) return true;
    }
    return false;
  }
  if (!navigator.requestMIDIAccess) { API.state = "no-midi-in-this-browser"; return; }
  if (pageHasOwnMidi()) { API.state = "page-has-its-own"; return; }

  /* ---------- find the piano ---------- */
  var PATTERN = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];              // C C# D D# E F F# G G# A A# B : 1 = black
  var NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var SKIP = /^(HTML|BODY|CANVAS|IMG|VIDEO|INPUT|SELECT|TEXTAREA|OPTION|SVG|IFRAME|SCRIPT|STYLE|LABEL)$/i;

  function lum(el) {
    var m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    if (!m || (m.length > 3 && +m[3] < 0.3)) return null;           // see-through: no opinion
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  }
  function labelMidi(el) {                                          // "C4", "F#3", "B♭2" -> MIDI number
    var txt = [el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("data-note"), (el.textContent || "").trim()];
    for (var i = 0; i < txt.length; i++) {
      var m = txt[i] && String(txt[i]).trim().match(/^([A-G])\s*(#|♯|b|♭)?\s*(-?\d)$/);
      if (m) return (parseInt(m[3], 10) + 1) * 12 + NAMES[m[1]] + (m[2] ? (/#|♯/.test(m[2]) ? 1 : -1) : 0);
    }
    return null;
  }
  function shaped(el) {
    if (SKIP.test(el.tagName) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") return null;
    var r = el.getBoundingClientRect();
    if (r.height < 40 || r.width < 8 || r.width > 240) return null;
    // taller than wide, or (26 Dec) a big key that a wide window has stretched: Wave Carver's piano was missed at laptop width
    if (r.height < r.width * 1.15 && (r.height < 56 || r.height < r.width * 0.45)) return null;
    var cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none") return null;
    return r;
  }

  function findPiano() {
    // every key-shaped element, grouped under its parent and its grandparent (black keys often sit in their
    // own wrapper, or inside the white key to their left)
    var groups = new Map(), all = document.body ? document.body.getElementsByTagName("*") : [];
    for (var i = 0; i < all.length && i < 6000; i++) {
      var el = all[i], r = shaped(el);
      if (!r) continue;
      var k = { el: el, r: r, cx: r.left + r.width / 2 };
      for (var up = el.parentElement, d = 0; up && d < 3; up = up.parentElement, d++) {
        if (!groups.has(up)) groups.set(up, []);
        groups.get(up).push(k);
      }
    }
    var best = null;
    groups.forEach(function (list) {
      if (list.length < 12 || (best && list.length <= best.length && best.exact)) return;
      var got = asPiano(list);
      if (got && (!best || got.length > best.length)) best = got;
    });
    return best;
  }

  function asPiano(list) {
    // drop a tall thing that sits in the MIDDLE of another candidate (a label inside a key); keep one that
    // straddles its parent's edge (a black key nested in a white key)
    var keys = list.filter(function (k) {
      return !list.some(function (o) {
        if (o === k || !o.el.contains(k.el)) return false;
        var rel = (k.cx - o.r.left) / o.r.width;
        return rel > 0.2 && rel < 0.8;
      });
    });
    if (keys.length < 12) return null;
    var tall = Math.max.apply(null, keys.map(function (k) { return k.r.height; }));
    keys = keys.filter(function (k) { return k.r.height > tall * 0.4; });
    var shortOnes = keys.filter(function (k) { return k.r.height < tall * 0.85; }).length;
    keys.forEach(function (k) {
      if (shortOnes >= 4) k.black = k.r.height < tall * 0.85;        // the usual piano: black keys are shorter
      else { var l = lum(k.el); k.black = l !== null && l < 0.3; }   // all one height: go by colour
    });
    keys.sort(function (a, b) { return a.cx - b.cx || a.r.top - b.r.top; });
    // two keys in the same spot is not a piano row
    for (var i = 1; i < keys.length; i++) if (keys[i].cx - keys[i - 1].cx < 2) return null;
    if (keys.filter(function (k) { return k.black; }).length < 4) return null;
    // which note is the first key? exactly one rotation of the piano pattern may fit every key
    var fits = [];
    for (var rot = 0; rot < 12; rot++) {
      var ok = true;
      for (var j = 0; j < keys.length && ok; j++) ok = PATTERN[(rot + j) % 12] === (keys[j].black ? 1 : 0);
      if (ok) fits.push(rot);
    }
    if (fits.length !== 1) return null;
    var pc = fits[0];
    // which octave? a key that says so ("C4") or carries data-midi wins; else the lowest C is middle C
    // (C3 on a keyboard of more than two octaves)
    var base = null;
    for (var q = 0; q < keys.length && base === null; q++) {
      var dm = keys[q].el.getAttribute("data-midi"), n = dm !== null && /^\d+$/.test(dm) ? +dm : labelMidi(keys[q].el);
      if (n !== null && n >= 12 && n <= 120 && ((n - q) % 12 + 12) % 12 === pc) base = n - q;
    }
    // ...or the app numbers its own keys (data-m="60", data-n, data-k ...): trusted only when the numbers climb
    // one per key, are in MIDI range and put a C where the piano pattern has one - an index (0, 1, 2 ...) fails that
    if (base === null) {
      var ds = keys[0].el.dataset;
      for (var name in ds) {
        var v0 = /^\d+$/.test(ds[name]) ? +ds[name] : NaN;
        if (isNaN(v0) || v0 < 12 || v0 > 108 || v0 % 12 !== pc) continue;
        if (keys.every(function (k, idx) { return k.el.dataset[name] === String(v0 + idx); })) { base = v0; break; }
      }
    }
    if (base === null) base = (keys.length > 25 ? 48 : 60) - (12 - pc) % 12;
    keys.forEach(function (k, idx) { k.midi = base + idx; });
    keys.exact = true;
    return keys;
  }

  /* ---------- press and release, the way a mouse would ---------- */
  var held = {}, nextId = 9100, ourIds = {};
  // an app may call setPointerCapture(e.pointerId) in its handler; with our made-up id that would throw
  ["setPointerCapture", "releasePointerCapture"].forEach(function (fn) {
    var orig = Element.prototype[fn];
    if (!orig) return;
    Element.prototype[fn] = function (id) { if (ourIds[id]) return; return orig.apply(this, arguments); };
  });

  // Some apps listen on the whole keyboard and ask the browser "what is at this point?" to find the key.
  // That answer is "nothing" when the piano is scrolled out of view (knobs above, keys below the fold), so
  // while one of our presses is being delivered the answer for OUR point is the key we are pressing.
  var realFromPoint = document.elementFromPoint, faking = null;
  document.elementFromPoint = function (x, y) {
    if (faking && Math.abs(x - faking.x) < 0.5 && Math.abs(y - faking.y) < 0.5) return faking.target;
    return realFromPoint.apply(document, arguments);
  };
  function spot(k) {
    var r = k.el.getBoundingClientRect();                            // fresh: the page may have scrolled
    var x = r.left + r.width / 2, y = r.top + r.height * (k.black ? 0.5 : 0.86);   // the free lower part of a white key
    var hit = realFromPoint.call(document, x, y), mine = hit && (hit === k.el || k.el.contains(hit));
    // Something else is on top of the key (a start screen, a dialog): a mouse could not press it, so neither
    // do we. Our own chip does not count, and neither does a key that is simply off the screen (hit = null).
    var covered = !!hit && !mine && hit !== chip && !API.keys.some(function (o) { return o.el === hit || o.el.contains(hit); });
    return { x: x, y: y, target: mine ? hit : k.el, covered: covered };
  }
  function fire(target, type, Ctor, o) {
    try { target.dispatchEvent(new Ctor(type, o)); } catch (e) { /* an old browser without PointerEvent */ }
  }
  function fold(note) {
    while (note < API.low) note += 12;
    while (note > API.high) note -= 12;
    return note < API.low ? null : note;
  }
  function keyFor(note) { return API.keys[note - API.low]; }

  /* Notes that overlap (a chord, or simply playing legato) reach the app as several presses at once, like
     fingers on a touch screen. Most pianos here cope. A few only remember ONE pressed key, so the first note's
     release is ignored and it rings on. We can see that happen - the key stays drawn "down" after we let it
     go, on a page where a single press does come back up - and from then on that page gets one note at a
     time: a new note lets go of the last one, and letting go falls back to a note still held underneath. */
  var phys = [], mono = false, kind = "", suspects = [], presses = new WeakMap(), lit = new WeakMap(), poly = false, newest = null;

  function press(raw, k, vel) {
    var s = spot(k), id = nextId++;
    if (s.covered) { API.last = { on: raw, played: null, covered: true }; return null; }
    ourIds[id] = 1;
    presses.set(k.el, (presses.get(k.el) || 0) + 1);
    newest = k.el;
    // detail 1 = a mouse press (a click with detail 0 means "Enter on a focused button" and some keys play on that too)
    var base = { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX: s.x, clientY: s.y, screenX: s.x, screenY: s.y, button: 0, buttons: 1 };
    var h = held[raw] = { k: k, target: s.target, id: id, base: base, x: s.x, y: s.y, restCls: String(k.el.className) };
    faking = { x: s.x, y: s.y, target: s.target };
    if (window.PointerEvent) {
      var p = Object.assign({ pointerId: id, pointerType: "mouse", isPrimary: true, pressure: Math.max(0.1, vel / 127), width: 1, height: 1 }, base);
      fire(s.target, "pointerover", PointerEvent, p); fire(k.el, "pointerenter", PointerEvent, Object.assign({}, p, { bubbles: false }));
      fire(s.target, "pointerdown", PointerEvent, p);
    }
    fire(s.target, "mouseover", MouseEvent, base); fire(k.el, "mouseenter", MouseEvent, Object.assign({}, base, { bubbles: false }));
    fire(s.target, "mousedown", MouseEvent, base);
    faking = null;
    h.downCls = String(k.el.className);
    if (h.downCls !== h.restCls) lit.set(k.el, h.downCls);
    var now = heldNotes();
    h.clean = now.length === 1;
    if (!h.clean) now.forEach(function (n) { held[n].clean = false; });
    return h;
  }
  function release(raw) {
    var h = held[raw];
    if (!h) return null;
    delete held[raw];
    var up = Object.assign({}, h.base, { buttons: 0 });
    var t = h.target.isConnected ? h.target : document.body;
    faking = { x: h.x, y: h.y, target: t };
    if (window.PointerEvent) {
      var p = Object.assign({ pointerId: h.id, pointerType: "mouse", isPrimary: true, pressure: 0, width: 1, height: 1 }, up);
      fire(t, "pointerup", PointerEvent, p);
      fire(t, "pointerout", PointerEvent, p); fire(h.k.el, "pointerleave", PointerEvent, Object.assign({}, p, { bubbles: false }));
    }
    fire(t, "mouseup", MouseEvent, up);
    fire(t, "click", MouseEvent, up);                                // a real press ends in a click; some keys only listen for that
    fire(t, "mouseout", MouseEvent, up); fire(h.k.el, "mouseleave", MouseEvent, Object.assign({}, up, { bubbles: false }));
    faking = null;
    setTimeout(function () { delete ourIds[h.id]; }, 500);
    return h;
  }
  function heldNotes() { return Object.keys(held).filter(function (n) { return n !== "tap"; }).map(Number); }
  function pressNote(raw, vel) {
    var note = fold(raw);
    if (note === null) return;
    var k = keyFor(note);
    if (k && !k.el.isConnected) {                                    // the page just redrew its piano (a new sound was picked): look again now, or this note is lost
      look();
      note = fold(raw); k = note === null ? null : keyFor(note);
    }
    if (!k || !k.el.isConnected) { rescan(); return; }
    if (press(raw, k, vel)) API.last = { on: raw, played: note };
  }
  // Hold / Latch / Sustain switched on: keys stay lit on purpose
  function holdIsOn() {
    return [].some.call(document.querySelectorAll("button,[role=button]"), function (b) {
      return /^\W*(hold|latch|sustain)\b/i.test(b.textContent) && (b.getAttribute("aria-pressed") === "true" || /(^|\s)(on|active|lit|sel|selected)(\s|$)/.test(String(b.className)));
    });
  }
  function goMono(stuck) {                                           // let everything go, free the stuck key, carry on with the newest note
    if (poly || holdIsOn()) return;
    mono = API.mono = true;
    // every key we were holding may be stuck, not only the one we caught: tap each once to make the app let go
    var all = stuck.slice();
    heldNotes().forEach(function (n) { if (all.indexOf(held[n].k) < 0) all.push(held[n].k); release(n); });
    // and so may keys let go earlier: any that still look pressed with no finger on them
    API.keys.forEach(function (k) { if (lit.get(k.el) === String(k.el.className) && !all.some(function (o) { return o.el === k.el; })) all.push(k); });
    all.forEach(function (k) { if (k.el.isConnected && press("tap", k, 60)) release("tap"); });
    if (phys.length) pressNote(phys[phys.length - 1], 90);
  }

  function noteOn(raw, vel) {
    phys = phys.filter(function (n) { return n !== raw; }); phys.push(raw);
    if (held[raw]) release(raw);
    if (mono) heldNotes().forEach(release);
    pressNote(raw, vel);
  }
  function noteOff(raw) {
    phys = phys.filter(function (n) { return n !== raw; });
    if (!held[raw]) return;                                          // one-note-at-a-time page: a later note already took over
    var lifted = held[raw].k.el, rest = mono ? [] : heldNotes().map(function (n) { return held[n]; }).filter(function (o) {
      return o.k.el !== lifted && o.downCls !== o.restCls && String(o.k.el.className) === o.downCls;
    });
    var others = heldNotes().length > 1, was = String(held[raw].k.el.className), h = release(raw), el = h.k.el, n = presses.get(el);
    // letting go of one key made a DIFFERENT key, still under a finger, pop up: this page can only follow one key
    if (rest.some(function (o) { return o.k.el.isConnected && String(o.k.el.className) !== o.downCls; })) { goMono([h.k]); return; }
    // An OLDER key let go, it popped up, and the others stayed down: this page follows every finger, so it is never a one-note page
    // (26 Dec: an organ's Hold button, turned on later, looked like stuck keys).
    if (!poly && rest.length && lifted !== newest && h.downCls !== h.restCls && was === h.downCls && String(el.className) !== was) poly = API.poly = true;
    // a key that pops back up the instant we let go tells us at once that this page un-presses its keys
    if (!kind && h.downCls !== h.restCls && was === h.downCls && String(el.className) !== was) kind = "releases";
    // Judge a moment later, and only if nobody has touched that key since: on a big keyboard two keys an octave
    // apart can share one on-screen key, and some apps let a key glow for a moment after it is let go (26 Dec: an organ
    // was cut down to one note at a time by hands playing perfectly well).
    if (!mono && h.downCls !== h.restCls) setTimeout(function () { judge(h, others, n); }, 450);
    if (mono && phys.length && !heldNotes().length) pressNote(phys[phys.length - 1], 90);   // back to the note still held underneath
  }
  function onKey(el) { return heldNotes().some(function (n) { return held[n].k.el === el; }); }
  function isStuck(x) { return x.k.el.isConnected && !onKey(x.k.el) && presses.get(x.k.el) === x.n && String(x.k.el.className) === x.downCls; }
  function judge(h, others, n) {
    var me = { k: h.k, downCls: h.downCls, n: n };
    if (!mono && kind === "releases" && suspects.length) {
      var old = suspects.filter(isStuck).map(function (x) { return x.k; });
      suspects = [];
      if (old.length) { goMono(old); return; }
    }
    if (mono || onKey(h.k.el) || presses.get(h.k.el) !== n) return;
    var down = isStuck(me);
    if (!others) {
      if (kind || !h.clean) return;                                  // only a note played all by itself shows how the page behaves
      kind = down ? "latches" : "releases";                          // "latches": keys stay lit on purpose (a chosen note, a timed glow)
      var stuck = suspects.filter(isStuck).map(function (x) { return x.k; });
      suspects = [];
      if (kind === "releases" && stuck.length) goMono(stuck);
    } else if (down) {
      if (kind === "releases") goMono([h.k]);
      else if (!kind) suspects.push(me);                             // can't tell yet: wait for a single press to show how this page behaves
    }
  }
  function allOff() { phys = []; heldNotes().forEach(release); }

  /* ---------- drum pads (26 Dec) ----------
     Pads send on MIDI channel 10, numbered from 36. On a page with presets, samples or sound slots, pad 1 picks
     the first, pad 2 the second, and so on. On a page with none, a pad plays a note as before. */
  function padChoices() {
    var ids = ["presets", "bank", "slots"];
    for (var i = 0; i < ids.length; i++) {
      var box = document.getElementById(ids[i]);
      if (!box || box.tagName === "SELECT") continue;
      var B = "button,[role=button]", kids = [].slice.call(box.children), real = kids.filter(function (c) { return c.matches(B) || c.querySelector(B); });
      var list = (real.length > 2 ? real : kids).map(function (c) { return c.matches(B) ? c : c.querySelector(B) || c; });
      // a pad must never save over, load over or delete someone's work (Zonemap's slots are Save 1, Save 2 ...)
      if (list.length > 2 && !list.some(function (c) { return /^\W*(save|load|delete|clear|reset|export|import)\b/i.test(c.textContent.trim()); })) return list;
    }
    var sel = document.querySelector("select#presetSel, select#preset");
    if (sel) return [].filter.call(sel.options, function (o) { return !o.disabled && o.value !== "" && !/^\W*(choose|presets?)\b/i.test(o.textContent.trim()); });
    return null;
  }
  function pad(note) {
    var list = padChoices();
    if (!list) return false;
    var i = note - 36, el = list[i];
    if (!el) return true;                                            // more pads than presets: a spare pad stays quiet
    var sel = el.tagName === "OPTION" ? el.closest("select") : null, words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), name = "";
    while (name.length < 3 && words.nextNode()) name = (name + " " + words.currentNode.data).replace(/\s+/g, " ").trim();
    name = name.slice(0, 24);
    allOff();                                                        // changing the sound under a held key could leave it ringing
    if (sel) {
      sel.value = el.value;
      ["input", "change"].forEach(function (t) { sel.dispatchEvent(new Event(t, { bubbles: true })); });
      var next = (sel.closest("label") || sel).nextElementSibling;   // "Preset [...] LOAD": choosing is not enough on some pages
      if (next && next.tagName === "BUTTON" && /^load$/i.test(next.textContent.trim())) next.click();
    } else {
      var o = { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, button: 0 }, id = nextId++, q = Object.assign({ pointerId: id, pointerType: "mouse", isPrimary: true }, o);
      ourIds[id] = 1;
      if (window.PointerEvent) fire(el, "pointerdown", PointerEvent, q);
      fire(el, "mousedown", MouseEvent, o);
      if (window.PointerEvent) fire(el, "pointerup", PointerEvent, q);
      fire(el, "mouseup", MouseEvent, o); fire(el, "click", MouseEvent, o);
      setTimeout(function () { delete ourIds[id]; }, 500);
    }
    API.lastPad = { pad: i + 1, name: name };
    say("Pad " + (i + 1) + ": " + name, "on");
    return true;
  }

  function onMidi(ev) {
    var d = ev.data;
    if (!d || d.length < 2) return;
    var cmd = d[0] & 0xf0;
    if (cmd === 0x90 && d[2] > 0) { API.heard = (API.heard || 0) + 1; API.lastRaw = { channel: (d[0] & 0x0f) + 1, note: d[1] }; }
    if ((d[0] & 0x0f) === 9 && d[1] >= 36 && d[1] <= 51 && (cmd === 0x90 || cmd === 0x80) && padChoices()) {
      if (cmd === 0x90 && d[2] > 0) pad(d[1]);
      return;
    }
    if (cmd === 0x90 && d[2] > 0) noteOn(d[1], d[2]);
    else if (cmd === 0x80 || (cmd === 0x90 && d[2] === 0)) noteOff(d[1]);
    else if (cmd === 0xb0 && (d[1] === 123 || d[1] === 120)) allOff();   // "all notes off" from the keyboard
  }

  /* ---------- the little chip ---------- */
  var chip = null, access = null;
  function say(text, tone) {
    if (!chip) {
      chip = document.createElement("button");
      chip.type = "button";
      chip.id = "midi-keys-chip";
      chip.setAttribute("style", "position:fixed;top:8px;right:8px;z-index:2147483000;font:600 14px/1.2 system-ui,sans-serif;" +
        "padding:9px 12px;min-height:40px;border-radius:999px;border:2px solid #1b2a4a;background:#fff;color:#14213d;cursor:pointer;" +
        "box-shadow:0 2px 8px rgba(0,0,0,.3);max-width:70vw");
      chip.addEventListener("click", connect);
      document.body.appendChild(chip);
    }
    chip.textContent = "🎹 " + text;
    chip.style.background = tone === "on" ? "#e6f7ec" : "#fff";
    chip.style.opacity = "1";
    clearTimeout(say.t);
    if (tone === "on") say.t = setTimeout(function () { chip.textContent = "🎹"; chip.setAttribute("aria-label", "Music keyboard connected"); chip.style.opacity = ".75"; }, 3500);
  }
  function inputs() { var n = 0; if (access) access.inputs.forEach(function () { n++; }); return n; }
  function wire() {
    access.inputs.forEach(function (inp) { inp.onmidimessage = onMidi; });
    var n = inputs();
    API.state = n ? "on" : "waiting-for-keyboard";
    say(n ? "Keyboard on" : "Plug in your keyboard", n ? "on" : "");
  }
  function connect() {
    if (access) { wire(); return; }
    API.state = "asking";
    navigator.requestMIDIAccess({ sysex: false }).then(function (a) {
      access = a;
      a.onstatechange = function () { wire(); };
      wire();
    }, function () { API.state = "refused"; say("Keyboard blocked: allow MIDI for this site"); });
  }

  /* ---------- look now, and again when the page changes (a piano may appear after Start) ---------- */
  var timer = null;
  function rescan() {
    if (timer) return;                                               // one look per 700 ms, however busy the page is
    timer = setTimeout(function () { timer = null; look(); }, 700);
  }
  function look() {
    var found = null;
    try { found = findPiano(); } catch (e) { found = null; }
    if (!found) { if (!API.keys.length) API.state = access ? API.state : "no-piano"; return; }
    API.keys = found; API.low = found[0].midi; API.high = found[found.length - 1].midi;
    if (!chip) { API.state = "found"; say("Connect keyboard"); }
  }
  function start() {
    rescan();
    // new elements, a panel un-hidden, or a tap (Start, a tab) may bring a piano; so may a slow page
    try { new MutationObserver(function (m) { if (!chip || !m.every(function (x) { return x.target === chip || chip.contains(x.target); })) rescan(); })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); } catch (e) {}
    addEventListener("click", function (e) { if (e.isTrusted) rescan(); }, true);
    [1500, 4000, 10000].forEach(function (ms) { setTimeout(rescan, ms); });
    addEventListener("resize", rescan);
    addEventListener("blur", allOff);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
