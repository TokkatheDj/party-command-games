"""amigo_voice_pieces.py - SAMPLE (22 Dec 2026): Poppy's Flower Stall in Amigo's voice, joined from recorded pieces.

The game makes up thousands of different orders, so whole sentences cannot all be recorded. Each piece is spoken
inside a full order (so it keeps the right tune), cut out at the pauses, and checked with speech recognition.
    py -3.13 amigo_voice_pieces.py part I N FOLDER ; py -3.13 amigo_voice_pieces.py apply FOLDER
"""
import base64, difflib, io, json, re, subprocess, sys, time, wave
from pathlib import Path

from amigo_voice_clips import AMIGO, FFMPEG
from amigo_voice_games import END, HERE, START, key
from amigo_voice_retake import flat

GAME = HERE / "kids_apps" / "2026-11-10-poppy-flower-stall-bouquets.html"
NUMW = "zero one two three four five".split()


def pieces():
    """The words before a piece never end in s: that leaves a hiss on its front.
    {piece: (words before it, words after it)}; commas mark where a cut may fall."""
    src = GAME.read_text(encoding="utf-8")
    fl = re.findall(r"\{id:'(\w+)',name:'([^']+)',pl:'([^']+)'", src)
    price = {k: int(v) for k, v in re.findall(r"(\w+):(\d+)", re.search(r"PRICE *= *\{(.*?)\}", src).group(1))}
    many = lambda n, f: NUMW[n] + " " + (f[1] if n == 1 else f[2])
    papers = re.findall(r"name:'(\w+)'", re.search(r"const PAPERS=(.*?);\n", src.replace("\r", "")).group(1))
    bows = re.findall(r"name:'(\w+)'", re.search(r"const RIBBONS=(.*?);\n", src.replace("\r", "")).group(1))
    p = {}
    for i, f in enumerate(fl):
        g = fl[(i + 1) % 6]
        for n in range(1, 6):
            p["May I have " + many(n, f)] = ("Hello there my friend, ", ", and three " + g[2] + ", please?")
        for n in range(2, 5):
            p[many(n, f)] = ("I would like a big sunflower, ", ", and three " + g[2] + ", please?")
        for n in range(1, 5):
            p["and " + many(n, f)] = ("May I have one sunflower, ", ", in a big box, please?")
        p["and " + f[2]] = ("May I have one sunflower, ", ", at least one of each, please?")
        totals = {a * price[f[0]] + b * price[h[0]] for h in fl if price[h[0]] != price[f[0]] for a in (1, 2, 3) for b in (1, 2, 3)}
        for t in sorted(x for x in totals if x <= 10):
            p["May I have %d coins of %s" % (t, f[2])] = ("Hello there my friend, ", ", and " + g[2] + ", please?")
    for a in papers:
        for b in bows:
            p["in %s paper with a %s bow" % (a.lower(), b.lower())] = ("May I have one sunflower, ", ", please?")
    p["please?"] = ("May I have two red tulips, in blue paper, ", "")
    p["at least one of each, and spend every coin, please?"] = ("May I have one sunflower, ", "")
    for nm in re.findall(r"\['[^']+','([^']+)'\]", re.search(r"const CUSTS=(.*?);", src).group(1)):
        p["I'm " + nm + "."] = ("Oh hello, ", "")
    for s in ["Hi!", "Thank you so much!", "Oh wow, it's perfect!", "Yay!", "They're beautiful!", "Thank you, florist!", "Make any bouquet you like!"]:
        p[s] = ("And then the little frog said, ", "")
    return p


def part(i, n, folder, limit=500):
    import numpy as np
    from faster_whisper import WhisperModel
    from piper import PiperVoice, SynthesisConfig
    t0 = time.time()
    voice = PiperVoice.load(str(AMIGO / "voices" / (json.loads((AMIGO / "amigo-speech.json").read_text(encoding="utf-8"))["voice"] + ".onnx")))
    ear = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=4)

    def hear(a16, words=False):
        seg, _ = ear.transcribe(a16, beam_size=2, language="en", condition_on_previous_text=False, word_timestamps=words)
        seg = list(seg)
        return [w for s in seg for w in s.words] if words else " ".join(s.text for s in seg).strip()

    def ff(data, *args):
        return subprocess.run([FFMPEG, "-v", "error", "-i", "pipe:0", *args, "pipe:1"], input=data, capture_output=True, check=True).stdout


    old = {k: v for q in Path(folder).glob("pc_*.json") for k, v in json.loads(q.read_text()).items()}       # keep good takes, redo the rest
    todo = [(t, c) for t, c in pieces().items() if old.get(key(t), [0])[0] <= .9]
    out = {}
    for text, (pre, post) in todo[i::n]:
        best = (-1, "", None)
        for j in range(14):
            if best[0] > .999 or (best[2] and time.time() - t0 > limit):
                break
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                voice.synthesize_wav(pre + text + post, w, syn_config=SynthesisConfig(length_scale=1.15, noise_scale=.4 + .06 * j, noise_w_scale=.5))
            with wave.open(io.BytesIO(buf.getvalue())) as w:
                rate, a = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32)
            f = rate // 100
            loud = np.array([np.sqrt((a[x:x + f] ** 2).mean()) for x in range(0, len(a) - f, f)])
            quiet = loud < 420
            on = np.flatnonzero(~quiet)
            gaps, x = [], on[0]
            while x < on[-1]:
                y = x
                while y < on[-1] and quiet[y]:
                    y += 1
                if y - x >= 5:
                    gaps.append((x, y))
                x = max(y, x + 1)
            # which pauses? try the likely ones, judged by how much of the sentence comes before and after
            whole = len((pre + text + post).replace(" ", ""))
            a0, a1 = len(pre.replace(" ", "")) / whole, 1 - len(post.replace(" ", "")) / whole
            span = on[-1] - on[0]
            near = lambda frac, side: sorted(gaps, key=lambda g: abs((g[side] - on[0]) / span - frac))[:2]
            starts = [g[1] for g in near(a0, 1)] if pre else [on[0]]
            ends = [g[0] for g in near(a1, 0)] if post else [on[-1] + 1]
            for s in starts:
                for e in ends:
                    if e - s < 12:
                        continue
                    c = a[max(0, s - 3) * f:min(len(a), (e + 4) * f)].copy()
                    r = min(len(c) // 4, 2 * f)
                    c[:r] *= np.linspace(0, 1, r); c[-r:] *= np.linspace(1, 0, r)
                    v = c[np.abs(c) > 300]
                    c *= min(3000 / max(1, np.sqrt((v ** 2).mean())), 30000 / max(1, np.abs(c).max()))    # same loudness for every piece
                    b = io.BytesIO()
                    with wave.open(b, "wb") as w:
                        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(c.astype(np.int16).tobytes())
                    mp3 = ff(b.getvalue(), "-ac", "1", "-ar", "22050", "-b:a", "40k", "-f", "mp3")
                    back = np.frombuffer(ff(mp3, "-f", "f32le", "-ar", "16000", "-ac", "1"), np.float32)
                    t = hear(np.concatenate([np.zeros(6400, np.float32), back, np.zeros(8000, np.float32)]))
                    q = difflib.SequenceMatcher(None, flat(text), flat(t)).ratio()
                    if q > best[0]:
                        best = (q, t, base64.b64encode(mp3).decode("ascii"))
                    if q > .999:
                        break
                if best[0] > .999:
                    break
        out[key(text)] = best
        (Path(folder) / ("pc_%d.json" % i)).write_text(json.dumps(out))


def apply(folder):
    clips = {}
    for p in Path(folder).glob("pc_*.json"):
        clips.update({k: v[2] for k, v in json.loads(p.read_text()).items()})
    assert set(clips) == {key(t) for t in pieces()} and all(clips.values()), "some pieces are not recorded yet"
    html = GAME.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in html else "\n"
    html = re.sub(re.escape(START) + r".*?" + re.escape(END) + r"\r?\n", "", html, flags=re.S)
    html = html.replace("SpeechSynthesisUtterance", "AmigoLine").replace("speechSynthesis", "AmigoVoice")
    player = (HERE / "amigo_voice_player.js").read_text(encoding="utf-8").rstrip()
    block = "\n".join([START, "<script>", "const AMIGO_CLIPS = " + json.dumps(clips, separators=(",", ":")) + ";", player, "</script>", END, ""])
    at = re.compile(r"^[ \t]*<script\b", re.M).search(html, html.index("</head>")).start()      # after the head, so its charset line stays near the top
    GAME.write_bytes((html[:at] + block.replace("\n", nl) + html[at:]).encode("utf-8"))
    print(len(clips), "pieces,", sum(map(len, clips.values())) // 1024, "KB")


if __name__ == "__main__":
    part(int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]) if sys.argv[1] == "part" else apply(sys.argv[2])
