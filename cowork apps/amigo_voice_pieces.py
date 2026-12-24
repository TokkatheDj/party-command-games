"""amigo_voice_pieces.py - Amigo's recorded voice for games that make up their sentences as they go (22 Dec 2026).

amigo_voice_joined.js lists every line such a game can say, with | where a sentence may be cut. Each piece is spoken
inside a sentence (so it keeps the right tune), cut out at the pauses, and checked with speech recognition; the player
joins the pieces again. Sentences without a | are recorded whole.
    py -3.13 amigo_voice_pieces.py part I N FOLDER [part of a file name]    record share I of N; run again to retry unclear ones
    py -3.13 amigo_voice_pieces.py apply FOLDER [part of a file name]       put them into the games
"""
import base64, difflib, io, json, re, subprocess, sys, time, wave
from pathlib import Path

from amigo_voice_clips import AMIGO, FFMPEG
from amigo_voice_games import END, HERE, START, clips_in, key, parts, spoken
from amigo_voice_retake import flat

GAME = HERE / "kids_apps" / "2026-11-10-poppy-flower-stall-bouquets.html"
CARRY = "I would like a big sunflower, "        # never end this in s: that leaves a hiss on the front of the piece
DAY = dict(Mon="Monday", Tue="Tuesday", Wed="Wednesday", Thu="Thursday", Fri="Friday", Sat="Saturday", Sun="Sunday")
NUMW = "zero one two three four five".split()


def flower_pieces():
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



def wanted(want=""):
    """[(game file, name of the clip, words, words before, words after)] for every game whose name contains want"""
    out = []
    if want and want in GAME.name:                        # only when asked for: its takes are approved
        out += [(GAME.name, key(t), t, *c) for t, c in flower_pieces().items()]
    lines = json.loads(subprocess.run(["node", str(HERE / "amigo_voice_joined.js"), want], capture_output=True, check=True).stdout)
    for game, said in lines.items():
        mid, end = {}, {}
        for s in (s for line in said for s in parts(line)):
            p = [x.strip() for x in s.split("|")]
            while len(p) > 1 and not key(p[0]):               # "Yes!|3!" is cut at the ! first, which leaves an empty start
                p.pop(0)
            for i, x in enumerate(p[:-1]):
                mid.setdefault(key(x), (x, ("" if len(x.split()) > 2 else "Hello there my friend, ") if i == 0 else CARRY, ", " + spoken(p[i + 1])))
            if key(p[-1]) not in ("", "?"):
                short = "And then the little frog said, " if len(p[0].split()) < 4 else ""
                end.setdefault(key(p[-1]), (p[-1], CARRY if len(p) > 1 else short, ""))
        for k, (x, pre, post) in [*mid.items(), *((k + " ." if k in mid else k, v) for k, v in end.items())]:
            x = re.sub(r"for (%s)!" % "|".join(DAY), lambda m: "for " + DAY[m.group(1)] + "!", spoken(x))
            out.append((Path(game).name, k, x, pre, post))
    return out


def part(i, n, folder, want="", limit=3000):
    import numpy as np
    import onnxruntime as ort
    from faster_whisper import WhisperModel
    from piper import PiperVoice, SynthesisConfig
    t0 = time.time()
    model = str(AMIGO / "voices" / (json.loads((AMIGO / "amigo-speech.json").read_text(encoding="utf-8"))["voice"] + ".onnx"))
    voice, few = PiperVoice.load(model), ort.SessionOptions()
    few.intra_op_num_threads = 2                          # by default every worker grabs every processor and they all crawl
    voice.session = ort.InferenceSession(model, sess_options=few, providers=["CPUExecutionProvider"])
    ear = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=4)

    def hear(a16, words=False):
        seg, _ = ear.transcribe(a16, beam_size=2, language="en", temperature=0, condition_on_previous_text=False, word_timestamps=words)
        seg = list(seg)
        return [w for s in seg for w in s.words] if words else " ".join(s.text for s in seg).strip()

    def ff(data, *args):
        return subprocess.run([FFMPEG, "-v", "error", "-i", "pipe:0", *args, "pipe:1"], input=data, capture_output=True, check=True).stdout


    old = {k: v for q in Path(folder).glob("pc_*.json") for k, v in json.loads(q.read_text()).items()}       # keep good takes, redo the rest
    todo = [(g + "|" + k, *r) for g, k, *r in wanted(want)[i::n] if old.get(g + "|" + k, [0])[0] <= .9]
    out = {}
    for name, text, pre0, post0 in todo:                                              # shared out by place in the list: other workers are ticking things off
        best = (-1, "", None)
        for j in range(12):
            if best[0] > (.999 if j < 5 else .97) or (best[2] and time.time() - t0 > limit):
                break
            pre, post = pre0, post0
            if j > 2:                                     # no clean pause so far: try stronger ones, and other words in front
                pre = [pre0, "Now, look over there, ", "Well my friend, "][j % 3] if pre0 or post0 else pre0
                if j > 7 and not post0:                # a whole short sentence that keeps losing its first word: say it on its own
                    pre = ""
                post = post0.replace(", ", (", ", "; ", ": ", "... ")[j % 4], 1)
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                voice.synthesize_wav((pre + text + post).replace("eighing", "ay-ing").replace("aren't", "are not"), w, syn_config=SynthesisConfig(length_scale=1.15, noise_scale=.4 + .06 * j, noise_w_scale=.5))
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
            starts = [(abs((g[1] - on[0]) / span - a0), g[1]) for g in gaps] if pre else [(0, on[0])]
            ends = [(abs((g[0] - on[0]) / span - a1), g[0]) for g in gaps] if post else [(0, on[-1] + 1)]
            pairs = sorted((x + y, s, e) for x, s in starts for y, e in ends if e - s >= 12)
            for _, s, e in pairs[:1 if j < 3 else 3 if j < 8 else 6]:
                lead = 0                                  # soft first sounds (g, th, h, squ) sit below the loudness line: reach back into the pause
                while lead < 9 and s - lead > 0 and quiet[s - lead - 1]:
                    lead += 1
                c = a[max(0, s - max(3, lead - 2)) * f:min(len(a), (e + 4) * f)].copy()
                r = min(len(c) // 4, 2 * f)
                c[:r] *= np.linspace(0, 1, r); c[-r:] *= np.linspace(1, 0, r)
                v = c[np.abs(c) > 300]
                c *= min(3000 / max(1, np.sqrt((v ** 2).mean())), 30000 / max(1, np.abs(c).max()))    # same loudness for every piece
                if not post:
                    c = np.concatenate([c, np.zeros(int(rate * .16), np.float32)])                  # a breath before the next sentence
                b = io.BytesIO()
                with wave.open(b, "wb") as w:
                    w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(c.astype(np.int16).tobytes())
                mp3 = ff(b.getvalue(), "-ac", "1", "-ar", "22050", "-b:a", "32k", "-f", "mp3")
                back = np.frombuffer(ff(mp3, "-f", "f32le", "-ar", "16000", "-ac", "1"), np.float32)
                t = hear(np.concatenate([np.zeros(6400, np.float32), back, np.zeros(8000, np.float32)]))
                q = difflib.SequenceMatcher(None, flat(text), flat(t)).ratio()
                if q > best[0]:
                    best = (q, t, base64.b64encode(mp3).decode("ascii"))
                if q > .999:
                    break
        out[name] = best
        (Path(folder) / ("pc_%s_%d.json" % (want or "all", i))).write_text(json.dumps(out))


def apply(folder, want=""):
    got, games = {}, {}
    for p in Path(folder).glob("pc_*.json"):
        for k, v in json.loads(p.read_text()).items():
            if v[0] > got.get(k, [-2])[0]:
                got[k] = v
    for g, k, *_ in wanted(want):
        assert (g + "|" + k) in got or g == GAME.name, "not recorded yet: " + g + " " + k
        games.setdefault(g, {})[k] = got.get(g + "|" + k, [0, 0, None])[2]
    player = (HERE / "amigo_voice_player.js").read_text(encoding="utf-8").rstrip()
    for name, clips in games.items():
        game = next(g for g in (HERE / d / name for d in ("kids_apps", "party_apps")) if g.exists())      # party games too (24 Dec 2026)
        html = game.read_bytes().decode("utf-8")
        have = clips_in(html)
        clips = {k: v or have[k] for k, v in clips.items()}
        nl = "\r\n" if html.count("\r\n") > html.count("\n") / 2 else "\n"
        html = re.sub(re.escape(START) + r".*?" + re.escape(END) + r"\r?\n", "", html, flags=re.S)
        html = html.replace("SpeechSynthesisUtterance", "AmigoLine").replace("speechSynthesis", "AmigoVoice")
        block = "\n".join([START, "<script>", "const AMIGO_CLIPS = " + json.dumps(clips, separators=(",", ":")) + ";", player, "</script>", END, ""])
        tag = re.compile(r"^[ \t]*<script\b", re.M)
        at = (tag.search(html, html.index("</head>")) or tag.search(html)).start()      # after the head, so its charset line stays near the top; a built React app has its only scripts in the head
        game.write_bytes((html[:at] + block.replace("\n", nl) + html[at:]).encode("utf-8"))
        print("%4d recordings %5d KB  %s" % (len(clips), sum(map(len, clips.values())) // 1024, name))


def listen(game, lines):
    """Hear whole sentences the way the player joins them. "Seat 6" was clear alone and a rude word after "Fox sits"."""
    import numpy as np
    from faster_whisper import WhisperModel
    clips, ear, out = clips_in(Path(game).read_text(encoding="utf-8")), WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=6), []
    pcm = lambda k: np.frombuffer(subprocess.run([FFMPEG, "-v", "error", "-i", "pipe:0", "-f", "f32le", "-ar", "16000", "-ac", "1", "pipe:1"],
                                                 input=base64.b64decode(clips[k]), capture_output=True, check=True).stdout, np.float32)
    for text, keys in json.loads(Path(lines).read_text(encoding="utf-8")):
        a = np.concatenate([np.zeros(3000, np.float32)] + [x for k in keys for x in (pcm(k), np.zeros(500, np.float32))] + [np.zeros(6000, np.float32)])
        out.append((text, " ".join(s.text for s in ear.transcribe(a, beam_size=2, language="en", temperature=0)[0]).strip()))
    print(json.dumps(out))


if __name__ == "__main__":
    if sys.argv[1] == "listen":
        sys.exit(listen(*sys.argv[2:]))
    part(int(sys.argv[2]), int(sys.argv[3]), *sys.argv[4:]) if sys.argv[1] == "part" else apply(*sys.argv[2:])
