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
 *   - Knobs, sliders, the wheels, the big knob, Shift and the pads work the page's own controls, and the pads
 *     can light up (see "knobs, sliders" and "pad lights" below). Tapping the chip shows what each one does.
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
  var phys = [], vels = {}, mono = false, kind = "", suspects = [], presses = new WeakMap(), lit = new WeakMap(), poly = false, newest = null;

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
    phys = phys.filter(function (n) { return n !== raw; }); phys.push(raw); vels[raw] = vel;
    if (held[raw]) release(raw);
    if (mono) heldNotes().forEach(release);
    pressNote(raw, vel);
  }
  function noteOff(raw) {
    phys = phys.filter(function (n) { return n !== raw; });
    if (pedalDown && !mono) { if (held[raw] && waiting.indexOf(raw) < 0) waiting.push(raw); return; }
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
  function allOff() { phys = []; waiting = []; heldNotes().forEach(release); }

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
    var keep = phys.filter(function (n) { return held[n]; });
    allOff();                                                        // changing the sound under a held key could leave it ringing
    phys = keep.slice();                                             // ... so play the held keys again with the new sound
    if (keep.length) setTimeout(function () { (mono ? keep.slice(-1) : keep).forEach(function (n) { if (phys.indexOf(n) >= 0 && !held[n]) pressNote(n, vels[n] || 90); }); }, 90);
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
    setTimeout(function () { paint(); }, 30);
    say("Pad " + (i + 1) + ": " + name, "on");
    return true;
  }

  /* One press is one note (27 Dec 2026). A MiniLab shows up as several connections that can all send the same key,
     so one press reached the page twice. The connection that starts a note owns it until it lets go; the same key
     from another connection is an echo. A pad and a key may share a number, so they are kept apart. */
  var owner = {}, lastFrom = {}, lastAt = {};
  function echo(ev, cmd, d) {
    if (cmd !== 0x90 && cmd !== 0x80) return false;
    var id = ((d[0] & 0x0f) === 9 ? "pad" : "key") + d[1], t = ev.target || {}, from = String(t.id || t.name || "keyboard"), now = performance.now();
    if (cmd === 0x90 && d[2] > 0) {
      if (owner[id] ? owner[id] !== from : lastFrom[id] !== undefined && lastFrom[id] !== from && now - lastAt[id] < 40) return true;
      owner[id] = lastFrom[id] = from; lastAt[id] = now;
      return false;
    }
    if (owner[id] !== undefined && owner[id] !== from) return true;
    if (owner[id] === undefined && lastFrom[id] !== undefined && lastFrom[id] !== from) return true;   // the echo of a key already let go
    delete owner[id];
    return false;
  }
  // a connection that went away can no longer let go of its keys
  function dropGone() {
    var here = {}; access.inputs.forEach(function (i) { if (i.state !== "disconnected") here[String(i.id || i.name || "keyboard")] = 1; });
    Object.keys(owner).forEach(function (id) { if (!here[owner[id]]) { delete owner[id]; if (id.slice(0, 3) === "key") noteOff(+id.slice(3)); } });
  }

  function onMidi(ev) {
    var d = ev.data;
    if (!d || d.length < 2) return;
    var side = /MIDIIN\d|\b(din|mcu|alv)\b/i.test((ev.target && ev.target.name) || "");   // the MiniLab's extra ports: keys only, never knobs
    var cmd = d[0] & 0xf0;
    if (echo(ev, cmd, d)) return;
    if (cmd === 0x90 && d[2] > 0) { API.heard = (API.heard || 0) + 1; API.lastRaw = { channel: (d[0] & 0x0f) + 1, note: d[1] }; }
    if ((d[0] & 0x0f) === 9 && d[1] >= 36 && d[1] <= 51 && (cmd === 0x90 || cmd === 0x80) && padChoices()) {
      if (cmd === 0x90 && d[2] > 0) pad(d[1]); else paint(d[1] - 36);
      return;
    }
    if (cmd === 0x90 && d[2] > 0) noteOn(d[1], d[2]);
    else if (cmd === 0x80 || (cmd === 0x90 && d[2] === 0)) noteOff(d[1]);
    else if (cmd === 0xb0 && (d[1] === 123 || d[1] === 120)) { owner = {}; allOff(); }   // "all notes off" from the keyboard
    else if (cmd === 0xb0 && !side) onControl(d[1], d[2]);
    else if (cmd === 0xe0 && !side) pitchBend(d[2] * 128 + d[1]);
  }

  /* ---------- knobs, sliders, wheels and buttons (26 Dec) ----------
     Knobs follow the page's own sliders and drawn knobs, in screen order. The four sliders take Attack, Decay,
     Sustain and Release when the page has them, else Volume, Reverb and the like. Holding Shift reaches the next set.
     Nothing ever jumps: a control moves from where it is, and reaches its end when the knob reaches its own.
     The numbers are the MiniLab 3's two known sets; the Keyboard Set-Up page can save the real ones (MAPKEY). */
  var MAPKEY = "midi-keys.map", LIGHTKEY = "midi-keys.lights";
  var MAP = { knobs: [[74, 71, 76, 77, 93, 18, 19, 16], [86, 87, 89, 90, 110, 111, 116, 117]], faders: [[82, 83, 85, 17], [14, 15, 30, 31]],
    shiftKnobs: [], shiftFaders: [], steps: [], mod: 1, sustain: 64, shift: 27, turn: 28, shiftTurn: 29, press: 118, shiftPress: 119, loop: 105, stop: 106, play: 107, rec: 108, tap: 109 };
  try { var saved = JSON.parse(localStorage.getItem(MAPKEY) || "null"); var known = saved && saved.map && (saved.map.knobs || []).every(function (row) { return MAP.knobs.some(function (k) { return k.join() === row.join(); }); });
    // knobs that match a known set: the built-in numbers are right for every button too (a slip on the Set-Up page can't undo them)
    if (saved && saved.map && !known) Object.keys(saved.map).forEach(function (k) { if (k in MAP) MAP[k] = saved.map[k]; }); } catch (e) {}
  var NEVER = /reset|random|surprise|delete|clear|save|export|import|erase|load|download|remove|undo|replace|again|new\b/i;
  var shift = false, bank = 0, last = {}, aim = new WeakMap(), modBase = null, ctl = [], ctlAt = 0;

  function mine(el) { return !!(el.closest && el.closest("#midi-keys-chip,#midi-keys-map")); }
  function seen(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; }
  function firstWords(el) {
    if (!el) return "";
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), t;
    while (w.nextNode()) { t = w.currentNode.data.trim().replace(/\s+/g, " "); if (/[a-z]{2}/i.test(t) && !/^[-+\d.]/.test(t)) return t; }
    return "";
  }
  function nameOf(el, drawn) {
    var t = el.getAttribute("aria-label");
    if (!t && drawn) { var w = el.closest(".kw,.knobwrap,.knob") || el.parentElement; t = firstWords(w.querySelector(".kl,.knoblabel,.l,.lbl,.lab,.label,.nm,.name")) || firstWords(w) || firstWords(w.parentElement); }
    if (!t) t = firstWords(el.labels && el.labels[0] || el.closest("label")) || el.title || firstWords(el.previousElementSibling) || firstWords(el.parentElement);
    if (!t) t = /vol|gain/i.test(el.id) || /🔊|🔈/.test((el.parentElement || el).textContent) ? "Volume" : el.id || "Control";
    return t.replace(/\s*[:(,].*$/, "").slice(0, 22);
  }
  function controls() {
    var now = Date.now();
    if (now - ctlAt < 1500 && ctl.every(function (c) { return c.el.isConnected; })) return ctl;
    ctlAt = now;
    var dials = [].slice.call(document.querySelectorAll(".kd,.dial,.knob"));
    ctl = [].slice.call(document.querySelectorAll("input[type=range],.kd,.dial,.knob")).filter(function (el) {
      return !mine(el) && !el.disabled && seen(el) && !(el.tagName !== "INPUT" && dials.some(function (d) { return d !== el && el.contains(d); }));
    }).map(function (el) { var d = el.tagName !== "INPUT"; var bar = d && el.closest(".bar"), ft = bar && bar.querySelector(".ft");
      return { el: el, drawn: d, flip: !!ft, name: ft ? "Drawbar " + ft.textContent.trim() : nameOf(el, d) }; });   // an organ drawbar pulls DOWN for louder
    return ctl;
  }
  function layout() {
    var all = controls(), four = [], take = function (re) { for (var i = 0; i < all.length; i++) if (re.test(all[i].name) && four.indexOf(all[i]) < 0) { four.push(all[i]); return; } };
    [/^(amp )?(attack|atk)/i, /^(amp )?(decay|dec\b)/i, /^(amp )?(sustain|sus\b)/i, /^(amp )?(release|rel\b)/i].forEach(take);
    if (four.length < 4) { four = []; [/^volume|^master|swell/i, /reverb|space|room/i, /attack/i, /release/i, /echo|delay/i, /tempo|bpm/i].forEach(function (re) { if (four.length < 4) take(re); });
      if (all.length <= 8) [/^speed/i, /^bounce/i].forEach(function (re) { if (four.length < 4) take(re); }); }   // 27 Dec: Marble Keys, sliders 3 and 4
    var rest = all.length > 8 ? all.filter(function (c) { return four.indexOf(c) < 0; }) : all;
    return { faders: four, knobs: rest, moreFaders: all.length > 8 ? [/^volume|^master|swell/i, /reverb|space|room/i, /echo|delay/i, /tempo|bpm/i].map(function (re) { return rest.filter(function (c) { return re.test(c.name); })[0]; }).filter(Boolean) : [] };
  }
  function getN(el) { var a = +(el.min || 0), b = +(el.max || 100); return b > a ? (el.value - a) / (b - a) : 0; }
  function setN(el, n) {
    var a = +(el.min || 0), b = +(el.max || 100), v = a + Math.max(0, Math.min(1, n)) * (b - a), before = el.value;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
    aim.set(el, { n: n, v: el.value });
    if (el.value === before) return;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    clearTimeout(setN.t); setN.t = setTimeout(function () { if (el.isConnected) el.dispatchEvent(new Event("change", { bubbles: true })); }, 250);
  }
  // a drawn knob: one long up or down drag, let go when the hand rests (short drags would lose a stepped knob's small moves)
  var grip = null;
  function letGo() {
    if (!grip) return;
    var g = grip; grip = null; clearTimeout(g.t);
    if (g.el.isConnected) g.go("pointerup", 0);
    setTimeout(function () { delete ourIds[g.id]; }, 500);
  }
  function drag(el, px) {
    if (!px) return;
    if (grip && (grip.el !== el || (px > 0) !== grip.up)) letGo();
    if (!grip) {
      var r = el.getBoundingClientRect(), g = { el: el, up: px > 0, id: nextId++, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      g.go = function (type, b) { fire(el, type, PointerEvent, { bubbles: true, cancelable: true, composed: true, view: window, pointerId: g.id, pointerType: "mouse", isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons: b, clientX: g.x, clientY: g.y }); };
      ourIds[g.id] = 1; grip = g; g.go("pointerdown", 1);
    }
    grip.y -= px; grip.go("pointermove", 1);
    clearTimeout(grip.t); grip.t = setTimeout(letGo, 400);
  }
  function turn(c, was, v, steps) {
    if (steps) {
      if (c.drawn) drag(c.el, (v - 64) * 1.6 * (c.flip ? -1 : 1));
      else { var p = aim.get(c.el); setN(c.el, Math.max(0, Math.min(1, (p && p.v === c.el.value ? p.n : getN(c.el)) + (v - 64) / 100))); }
    } else if (c.drawn) {
      var edge = v > was ? v > 102 : v < 25;                         // speed up near the knob's own end so the full range is always reachable
      drag(c.el, (v - was) / 127 * 160 * (edge ? 2.5 : 1) * (c.flip ? -1 : 1));
    } else {
      var a = aim.get(c.el), n = a && a.v === c.el.value ? a.n : getN(c.el);
      n = v > was ? n + (1 - n) * (v - was) / (127 - was) : n - n * (was - v) / was;
      setN(c.el, n);
    }
    tell(c);
  }
  /* Some synths read these knobs only when a note STARTS, so a held note would not change while you hunt for a sound.
     For those pages and knobs only, play the held keys again as the knob turns and once when it rests. */
  var AT_START = [[/fm-poly-synth/, /^(attack|decay)/i], [/analog-lead/, /^(octave|detune|mix|noise|env amt|attack|decay|sustain)/i],
    [/timbre-forge/, /^(osc|noise|env|attack|decay|sustain|rate|depth)/i], [/wave-carver/, /^(detune|spread|sub|cutoff|reso|attack|decay|sustain|env amt|key trk)/i],
    [/fm-matrix/, /^(ratio|fine|attack|decay|sustain)/i], [/thicket/, /^(voices|analog drift|octave|sub osc|filter|resonance|attack|decay|sustain)/i],
    [/squelch/, /^(env|decay|accent|attack)/i],   // 27 Dec: these shape a note's start. Not Resonance: the owner chose it smooth
    [/07-11-wave-painter/, /^attack/i]].filter(function (r) { return r[0].test(location.pathname); })[0];
  var againAt = 0;
  function needsAgain(name) { return !!AT_START && AT_START[1].test(name); }
  function playAgain() {
    againAt = Date.now(); clearTimeout(playAgain.t); playAgain.t = null;
    var down = phys.filter(function (n) { return held[n]; });
    if (!down.length) return;
    down.forEach(function (n) { release(n); });
    (mono ? down.slice(-1) : down).forEach(function (n) { pressNote(n, vels[n] || 90); });
    API.again = (API.again || 0) + 1;
  }
  function again(name) {
    if (!phys.length || !needsAgain(name)) return;
    if (Date.now() - againAt > 450) playAgain();
    clearTimeout(playAgain.t); playAgain.t = setTimeout(playAgain, 180);
  }
  // the same when a knob is turned with the mouse while a key is held on the keyboard
  function byMouse(el) { controls().some(function (c) { if (c.el === el || c.el.contains(el)) { again(c.name); return true; } }); }
  if (AT_START) {
    addEventListener("input", function (e) { if (e.isTrusted && phys.length && e.target.type === "range") byMouse(e.target); }, true);
    var knobDown = null;
    addEventListener("pointerdown", function (e) { knobDown = e.isTrusted && e.target.closest ? e.target.closest(".kd,.dial,.knob") : null; }, true);
    addEventListener("pointermove", function (e) { if (e.isTrusted && knobDown && phys.length) byMouse(knobDown); }, true);
    addEventListener("pointerup", function (e) { if (e.isTrusted) knobDown = null; }, true);
  }
  function tell(c, strip) {
    if (!strip) again(c.name);
    API.lastControl = c.name;
    say(c.name + (c.drawn ? "" : " " + Math.round(getN(c.el) * 100) + "%"), "on");
    drawMap(c);
  }
  function modWheel(v) {
    var all = controls(), c = null;
    [/vibrato|wobble|\bmod\b|modulation/i, /depth|lfo/i, /swell|bright|cutoff|\bcut\b|formant|intensity|filter/i].some(function (re) { return (c = all.filter(function (x) { return re.test(x.name); })[0]); });
    if (!c) return;
    var was = last.mod || 0; last.mod = v;
    if (c.drawn) drag(c.el, (v - was) / 127 * 160);
    else {
      if (!modBase || modBase.el !== c.el) modBase = { el: c.el, n: getN(c.el) };
      setN(c.el, modBase.n + (1 - modBase.n) * v / 127);              // back down = back to where the page had it
      if (!v) modBase = null;
    }
    tell(c, true);
  }

  /* pitch strip: bends whatever the page is playing, two notes up or down. Nothing is touched until the first bend. */
  var oscs = [], bends = new Map(), bendTo = 0;
  function bendNode(n) {
    var c = n.context, b = bends.get(c);
    if (!b) { b = c.createConstantSource(); b.offset.value = bendTo; b.start(); bends.set(c, b); }
    try { b.connect(n.detune); } catch (e) {}
  }
  ["OscillatorNode", "AudioBufferSourceNode"].forEach(function (k) {
    var P = window[k] && window[k].prototype, start = P && P.start;
    if (!start || !window.WeakRef || !window.ConstantSourceNode) return;
    P.start = function () {
      var out = start.apply(this, arguments);
      if (chip && !(window.OfflineAudioContext && this.context instanceof OfflineAudioContext)) {
        oscs.push(new WeakRef(this));
        if (oscs.length > 600) oscs = oscs.filter(function (r) { return r.deref(); }).slice(-400);
        if (bends.has(this.context)) bendNode(this);
      }
      return out;
    };
  });
  function pitchBend(v) {
    bendTo = (v - 8192) / 8192 * 200;
    var fresh = new Set();
    oscs.forEach(function (r) { var n = r.deref(); if (n && !bends.has(n.context)) fresh.add(n.context); });
    fresh.forEach(function (c) { oscs.forEach(function (r) { var n = r.deref(); if (n && n.context === c) bendNode(n); }); });
    bends.forEach(function (b, c) { b.offset.setTargetAtTime(bendTo, c.currentTime, 0.008); });
    API.bend = bendTo;
  }

  /* buttons */
  function button(re) {
    return [].filter.call(document.querySelectorAll("button,[role=button]"), function (b) {
      var t = (b.textContent.trim() || b.getAttribute("aria-label") || "").replace(/\s+/g, " ");
      return !mine(b) && !b.disabled && seen(b) && !NEVER.test(t) && !NEVER.test(b.getAttribute("aria-label") || "") && re.test(t);
    })[0];
  }
  function push(b, what) {
    if (!b) { say("No " + what + " button here", "on"); return; }
    API.lastButton = b.textContent.trim().slice(0, 24) || b.getAttribute("aria-label");
    b.click(); say(what, "on"); setTimeout(function () { paint(); }, 60);
  }
  var isOn = function (b) { return b.getAttribute("aria-pressed") === "true" || /playing|pause/i.test(b.textContent); };
  function playStop() {
    var p = button(/^\W*(play|start|run)\b(?!\s*root)/i), s = button(/^\W*(stop|pause)\b/i);
    if (p && !isOn(p)) push(p, "Play"); else if (p && s) push(s, "Stop"); else push(p || button(/^\W*(riff|jam|demo)\b/i) || s, "Play");
  }
  function step(by) {
    var list = padChoices();
    if (!list || !list.length) { say("No presets here", "on"); return; }
    var at = API.lastPad ? API.lastPad.pad - 1 : by > 0 ? -1 : 0;
    pad(36 + (at + by + list.length) % list.length);
  }

  function k0(cc) { return MAP.knobs.some(function (row) { return row.indexOf(cc) >= 0; }); }
  function onControl(cc, v) {
    var at = function (t, flat) { var i = -1; (flat ? [t] : t).forEach(function (row) { if (i < 0) i = row.indexOf(cc); }); return i; };
    var was = last[cc]; last[cc] = v;
    var hit = v > 0 && !was, L, i;
    if (cc === MAP.shift) { shift = v > 0; API.shift = shift; drawMap(); return; }
    if (cc === MAP.mod) return modWheel(v);
    if (cc === MAP.sustain) return pedal(v >= 64);
    if (cc === MAP.turn || cc === MAP.shiftTurn) {
      var by = v === 64 || v === 0 ? 0 : v > 64 ? 1 : -1;
      if (!by || Date.now() - (last.turned || 0) < 90) return;
      last.turned = Date.now();
      if (cc === MAP.shiftTurn || shift) { L = layout().knobs.length; bank = Math.max(0, Math.min(Math.ceil(L / 8) - 1, bank + by)); say("Knobs " + (bank * 8 + 1) + " to " + Math.min(L, bank * 8 + 8), "on"); drawMap(); }
      else step(by);
      return;
    }
    if (cc === MAP.press || cc === MAP.shiftPress) { if (hit) { if (cc === MAP.shiftPress || shift) toggleMap(); else playStop(); } return; }
    if (cc === MAP.play) { if (hit) playStop(); return; }
    if (cc === MAP.stop) { if (hit) { allOff(); push(button(/^\W*(stop|panic|all notes off)\b/i), "Stop"); } return; }
    if (cc === MAP.rec) { if (hit) push(button(/^\W*(rec|record)\b/i), "Record"); return; }
    if (cc === MAP.loop) { if (hit) push(button(/^\W*(loop|riff|arp|arpeggio|hold|latch)\b/i), "Loop"); return; }
    if (cc === MAP.tap) { if (hit) push(button(/^\W*tap\b/i), "Tap"); return; }
    var sk = at(MAP.shiftKnobs, true), sf = at(MAP.shiftFaders, true), k = at(MAP.knobs), f = at(MAP.faders);
    if (sk < 0 && sf < 0 && k < 0 && f < 0) return;
    var steps = MAP.steps.indexOf(cc) >= 0;                          // this knob sends small steps around 64, not a position
    var end = !steps && was === v && k0(cc) && (v === 0 || v === 127);   // an endless knob already at its own end, still being turned
    if (end) was = v ? 125 : 2;
    if (steps ? v === 64 : was === undefined || was === v) return;                      // the first message only tells us where the knob is
    L = layout();
    var up = shift || (k < 0 && sk >= 0) || (f < 0 && sf >= 0);
    if (k >= 0 || (sk >= 0 && f < 0)) { i = (k >= 0 ? k : sk) + 8 * bank + (up ? 8 : 0); if (L.knobs[i]) turn(L.knobs[i], was, v, steps); else say("Nothing on this knob here", "on"); }
    else { i = f >= 0 ? f : sf; var c = (up ? L.moreFaders : L.faders)[i]; if (c) turn(c, was, v, steps); else say("Nothing on this slider here", "on"); }
  }

  var pedalDown = false, waiting = [];
  function pedal(on) {
    pedalDown = on;
    if (!on) { var w = waiting; waiting = []; w.forEach(function (n) { if (phys.indexOf(n) < 0 || !held[n]) noteOff(n); }); }
  }

  /* ---------- pad lights: MIDI back out to the keyboard ----------
     One colour message per pad, only to the MiniLab's main port, only after a tap on "Pad lights" (Chrome asks).
     Two published numberings for the same pads (4-11/20-27 and 52-59/68-75): the Set-Up page finds out which one
     lights them; until then both are sent. The DAW "hello" message is never sent: it could change what the knobs send. */
  var lightOut = null, lit2 = {}, families = [[4, 20], [52, 68]];
  try { if (saved && saved.lights) families = saved.lights; } catch (e) {}
  function hue(i, n) {
    var h = i / Math.max(n, 8) * 6, x = 1 - Math.abs(h % 2 - 1), c = [[1, x, 0], [x, 1, 0], [0, 1, x], [0, x, 1], [x, 0, 1], [1, 0, x]][Math.floor(h) % 6];
    return c;
  }
  function paint(again) {
    if (!lightOut) return;
    var list = padChoices(), on = API.lastPad ? API.lastPad.pad - 1 : -1;
    for (var i = 0; i < 16; i++) {
      var c = [0, 0, 0];
      if (list) { if (i < list.length) c = i === on ? [127, 127, 127] : hue(i, Math.min(list.length, 16)).map(function (x) { return Math.round(x * 45); }); }
      else c = [0, 12, 40];                                          // no presets here: the pads play notes
      var key = c.join();
      if (lit2[i] === key && again !== i) continue;
      lit2[i] = key;
      families.forEach(function (f) { try { lightOut.send([0xf0, 0, 0x20, 0x6b, 0x7f, 0x42, 2, 2, 0x16, f[i < 8 ? 0 : 1] + i % 8, c[0], c[1], c[2], 0xf7]); } catch (e) {} });
    }
  }
  function lights() {
    navigator.requestMIDIAccess({ sysex: true }).then(function (a) {
      lightOut = null;
      a.outputs.forEach(function (o) { if (/minilab/i.test(o.name || "") && !/MIDIOUT\d|din|mcu|alv/i.test(o.name)) lightOut = o; });
      API.lights = lightOut ? "on" : "no-minilab";
      try { if (lightOut) localStorage.setItem(LIGHTKEY, "1"); } catch (e) {}
      lit2 = {}; paint(); say(lightOut ? "Pad lights on" : "No MiniLab lights found", "on"); drawMap();
    }, function () { API.lights = "refused"; say("Pad lights not allowed. Keys still work.", "on"); });
  }

  /* ---------- the map: what each knob does here ---------- */
  var map = null;
  function toggleMap() { if (map) { map.remove(); map = null; } else { map = document.createElement("div"); map.id = "midi-keys-map"; document.body.appendChild(map); drawMap(); } }
  function drawMap(now) {
    if (!map) return;
    var L = layout(), from = bank * 8, more = L.knobs.length > from + 8 || L.moreFaders.length > 0, row = function (label, a, b) {
      var cell = function (c, hot) { return "<td style='padding:3px 8px;border-top:1px solid #dde3ee;" + (hot ? "background:#dff5e6;" : "") + (now && c === now ? "font-weight:800;outline:2px solid #1b8f4d;" : "") + "'></td>"; };
      return { html: "<tr><th style='text-align:left;padding:3px 8px 3px 0;font-weight:600;white-space:nowrap'>" + label + "</th>" + cell(a, !shift) + (more ? cell(b, shift) : "") + "</tr>", names: [a ? a.name : "", b ? b.name : ""] };
    }, rows = [], i;
    for (i = 0; i < 8; i++) if (L.knobs[from + i]) rows.push(row("Knob " + (i + 1), L.knobs[from + i], L.knobs[from + 8 + i]));
    for (i = 0; i < 4; i++) if (L.faders[i]) rows.push(row("Slider " + (i + 1), L.faders[i], L.moreFaders[i]));
    map.setAttribute("style", "position:fixed;top:56px;right:8px;z-index:2147483000;background:#fff;color:#14213d;border:2px solid #1b2a4a;border-radius:14px;padding:10px 12px;" +
      "font:14px/1.3 system-ui,sans-serif;max-height:calc(100vh - 80px);overflow:auto;box-shadow:0 4px 18px rgba(0,0,0,.35);text-align:left");
    map.innerHTML = (rows.length ? "<table style='border-collapse:collapse;color:inherit;font:inherit'><tr><th></th><th style='padding:3px 8px;text-align:left'>Turn it</th>" + (more ? "<th style='padding:3px 8px;text-align:left'>Hold Shift</th>" : "") + "</tr>" + rows.map(function (r) { return r.html; }).join("") + "</table>" : "<p style='margin:0'>No sliders on this page.</p>") +
      "<p style='margin:8px 0 0;max-width:330px'>Pads: " + (padChoices() ? "pick a sound" : "play notes") + ". Big knob: turn for the next sound, press for Play.</p><p style='margin:8px 0 0;display:flex;gap:8px;flex-wrap:wrap'></p>";
    var cells = map.querySelectorAll("td"); rows.forEach(function (r, n) { var w = more ? 2 : 1; cells[n * w].textContent = r.names[0]; if (more) cells[n * w + 1].textContent = r.names[1]; });
    var bar = map.lastElementChild, add = function (t, f) { var b = document.createElement("button"); b.type = "button"; b.textContent = t; b.setAttribute("style", "font:600 14px system-ui,sans-serif;padding:8px 12px;min-height:40px;border-radius:10px;border:2px solid #1b2a4a;background:#fff;color:#14213d;cursor:pointer"); b.addEventListener("click", f); bar.appendChild(b); };
    if (!lightOut) add("Pad lights", lights);
    if (L.knobs.length > 8) add("Next knobs", function () { bank = (bank + 1) % Math.ceil(layout().knobs.length / 8); drawMap(); });
    add("Close", toggleMap);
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
    dropGone();
    var n = inputs();
    API.state = n ? "on" : "waiting-for-keyboard";
    var want = false; try { want = localStorage.getItem(LIGHTKEY) === "1"; } catch (e) {}
    if (n && want && !lightOut && API.lights !== "refused") lights();
    say(n ? "Keyboard on" : "Plug in your keyboard", n ? "on" : "");
  }
  function connect() {
    if (access) { if (API.state === "on") toggleMap(); else wire(); return; }
    if (connect.asking) return; connect.asking = true;          // one connection, ever: a second one hears every key again
    API.state = "asking";
    navigator.requestMIDIAccess({ sysex: false }).then(function (a) {
      connect.asking = false; access = a;
      a.onstatechange = function () { wire(); };
      wire();
    }, function () { connect.asking = false; API.state = "refused"; say("Keyboard blocked: allow MIDI for this site"); });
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
    setTimeout(function () { paint(); }, 0);
    API.keys = found; API.low = found[0].midi; API.high = found[found.length - 1].midi;
    if (!chip) { API.state = "found"; say("Connect keyboard"); }
  }
  function start() {
    rescan();
    // new elements, a panel un-hidden, or a tap (Start, a tab) may bring a piano; so may a slow page
    try { new MutationObserver(function (m) { if (!chip || !m.every(function (x) { return mine(x.target.nodeType === 1 ? x.target : x.target.parentElement || chip) || [].concat([].slice.call(x.addedNodes), [].slice.call(x.removedNodes)).some(function (n) { return n === map || n.id === "midi-keys-map"; }); })) rescan(); })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); } catch (e) {}
    addEventListener("click", function (e) { if (e.isTrusted) rescan(); }, true);
    [1500, 4000, 10000].forEach(function (ms) { setTimeout(rescan, ms); });
    addEventListener("resize", rescan);
    addEventListener("blur", allOff);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
