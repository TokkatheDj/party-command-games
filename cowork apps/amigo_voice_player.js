// Amigo's recorded voice (amigo_voice_games.py). Stands in for the browser's speech: the game hands it a
// line, it plays one recording per sentence. Every sentence the game can say is in AMIGO_CLIPS.
(() => {
  const parts = t => String(t).match(/[^.!?…]+[.!?…]*/g) || [];
  const key = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9?]+/g, ' ').replace(/ \?/g, '?').trim();
  // a sentence with no recording of its own is joined from the longest pieces that fit it exactly
  const join = w => { if (!w.length) return []; for (let n = w.length; n; n--) if (AMIGO_CLIPS[w.slice(0, n).join(' ')]) { const rest = join(w.slice(n)); if (rest) return [w.slice(0, n).join(' '), ...rest]; } return null; };
  const box = new Audio(); let queue = [], line = null, unlocked = false;
  const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
  const next = () => {
    if (!queue.length) { const l = line; line = null; if (l && l.onend) l.onend({}); return; }
    box.src = 'data:audio/mpeg;base64,' + AMIGO_CLIPS[queue.shift()];
    box.preservesPitch = box.webkitPreservesPitch = !(line && line.shift);
    box.playbackRate = box.defaultPlaybackRate = (line && line.shift) || 1;
    const p = box.play(); if (p) p.catch(() => {});
  };
  box.onended = () => { if (line) next(); };
  window.AmigoLine = function (text) { this.text = text; };
  window.AmigoVoice = {
    missing: [], said: [], box, parts, key,
    get speaking() { return !!line; },
    getVoices: () => [], addEventListener() {}, resume() {}, pause() {},
    cancel() { queue = []; line = null; box.pause(); },
    speak(l) {
      this.cancel(); line = l; unlocked = true;
      for (const s of parts(l.text)) { const k = key(s); if (!k || k === '?') continue; const got = AMIGO_CLIPS[k] ? [k] : join(k.split(' ')); if (got) queue.push(...got); else { this.missing.push(k); console.warn('no recording: ' + k); } }
      this.said.push(l.text); if (this.said.length > 50) this.said.shift();
      next();
    }
  };
  // phones only allow later sound from a player first used during a tap
  const unlock = () => { if (unlocked || line) return; unlocked = true; box.src = SILENCE; const p = box.play(); if (p) p.catch(() => { unlocked = false; }); };
  for (const e of ['pointerup', 'touchend', 'keydown']) window.addEventListener(e, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) window.AmigoVoice.cancel(); });
})();
