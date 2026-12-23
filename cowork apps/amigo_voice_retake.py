"""amigo_voice_retake.py - listen to the recordings in the games and retake the unclear ones (22 Dec 2026).

Amigo's Piper voice garbles words it says cold ("five" came out as "fine", "socks" as "dux"). Said at the end
of a longer phrase they are clear, so each unclear clip is spoken that way, cut out at the pause, and listened
to with speech recognition. The best take wins; it is only stored if it beats the recording already there.

    py -3.13 amigo_voice_retake.py part I N FOLDER    listen to share I of N, write FOLDER/retake_I.json
    py -3.13 amigo_voice_retake.py apply FOLDER       put the winning takes into the games
"""
import base64, difflib, io, json, re, subprocess, sys, time, wave
from pathlib import Path

from amigo_voice_clips import AMIGO, FFMPEG
from amigo_voice_games import HERE, clips_in, key

GAMES = [f for f in sorted((HERE / "kids_apps").glob("*.html")) if "const AMIGO_CLIPS = " in f.read_text(encoding="utf-8")]
CARRIERS = ["Okay, listen to this, {}.", "Now I will say it for you, {}.", "And then the little frog said, {}.", "Here it comes, my friend, {}!"]
NUM = {str(i): w for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split())} | {"21": "twenty one", "22": "twenty two", "23": "twenty three", "24": "twenty four", "25": "twenty five"}


def flat(s):
    s = re.sub(r"\$0?\.(\d\d)\b", lambda m: str(int(m.group(1))) + " cents", s)      # the listener writes "$0.27" and "$5"
    s = re.sub(r"\$(\d+)\b", lambda m: m.group(1) + (" dollar" if m.group(1) == "1" else " dollars"), s)
    s = " ".join(NUM.get(w, w) for w in re.sub(r"[^a-z0-9 ]", "", s.lower().replace("-", " ").replace("’", "")).split())
    s = {"be": "bee", "b": "bee", "or b": "or bee", "hair": "hare", "pair": "pear", "or pair": "or pear", "son": "sun", "kat": "cat", "and hair": "and hare", "and pair": "and pear", "and be": "and bee"}.get(s, s)      # one word alone: same sound, other spelling
    s = re.sub(r"\b(hum|ham|hm+|um)\b", "hmm", s)                    # the listener spells these many ways
    for a, c in (("coco monkeyz?", "cocomonkey"), ("cocomunkey", "cocomonkey"), ("fenn", "fen"), ("beau", "bo"), ("high", "hi"), ("bunnies", "bunnys"), ("momo s", "momos"), ("mrs mu", "mrs moo"), ("missus", "mrs"), ("grey", "gray"), ("toby s", "tobys")):
        s = re.sub(r"\b%s\b" % a, c, s)
    return re.sub(r"\barent\b", "are not", s).replace("cosy", "cozy").replace("coloured", "colored").replace("aluminium", "aluminum").replace(" ", "")


def part(i, n, folder, limit=420):
    import numpy as np
    from faster_whisper import WhisperModel
    from piper import PiperVoice, SynthesisConfig
    t0, clips = time.time(), {}
    for g in GAMES:
        clips.update(clips_in(g.read_text(encoding="utf-8")))
    voice = PiperVoice.load(str(AMIGO / "voices" / (json.loads((AMIGO / "amigo-speech.json").read_text(encoding="utf-8"))["voice"] + ".onnx")))
    ear = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=4)
    todo = json.loads((Path(folder) / "unclear.json").read_text()) if (Path(folder) / "unclear.json").exists() else sorted(clips)
    out = {}

    def ff(data, *args):
        return subprocess.run([FFMPEG, "-v", "error", "-i", "pipe:0", *args, "pipe:1"], input=data, capture_output=True, check=True).stdout

    def score(k, mp3):
        a = np.frombuffer(ff(mp3, "-f", "f32le", "-ar", "16000", "-ac", "1"), np.float32)
        seg, _ = ear.transcribe(np.concatenate([np.zeros(6400, np.float32), a, np.zeros(8000, np.float32)]), beam_size=3, language="en", condition_on_previous_text=False)
        t = " ".join(s.text for s in seg).strip()
        return difflib.SequenceMatcher(None, flat(k), flat(t)).ratio(), t

    def take(k, j):
        buf = io.BytesIO()
        ask = k.endswith("?")
        line = CARRIERS[j % len(CARRIERS)].format(k.rstrip("?"))
        with wave.open(buf, "wb") as w:
            voice.synthesize_wav(line[:-1] + "?" if ask else line, w, syn_config=SynthesisConfig(length_scale=1.2, noise_scale=0.4 + 0.1 * (j // 4), noise_w_scale=0.5))
        with wave.open(io.BytesIO(buf.getvalue())) as w:
            rate, a = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16)
        f = rate // 100
        quiet = [float(np.sqrt((a[x:x + f].astype(np.float32) ** 2).mean())) < 380 for x in range(0, len(a) - f, f)]
        end = len(quiet) - 1
        while end > 0 and quiet[end]:
            end -= 1
        gaps, x = [], 0                                       # every pause of 60 ms or more: (length, where it ends)
        while x < end:
            y = x
            while y < end and quiet[y]:
                y += 1
            if y - x >= 6 and x > 40:
                gaps.append((y - x, y))
            x = max(y, x + 1)
        if not gaps:
            return None
        commas = k.count(",") if "," in k else 0
        cut = max(gaps[-(2 + commas):])[1] if len(k.split()) > 3 else gaps[-1][1]
        s = a[max(0, cut - 4) * f:min(len(a), (end + 6) * f)].astype(np.float32)
        ramp = min(len(s), 2 * f)
        s[:ramp] *= np.linspace(0, 1, ramp)
        s[-ramp:] *= np.linspace(1, 0, ramp)
        out16 = np.concatenate([s, np.zeros(int(rate * .12), np.float32)]).astype(np.int16)
        b = io.BytesIO()
        with wave.open(b, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(out16.tobytes())
        return ff(b.getvalue(), "-ac", "1", "-ar", "22050", "-b:a", "32k", "-f", "mp3")

    for k in todo[i::n]:
        best = (*score(k, base64.b64decode(clips[k])), None)
        for j in range(10):
            if best[0] >= 0.999 or time.time() - t0 > limit:
                break
            mp3 = take(k, j)
            if mp3 and len(mp3) > 700:
                r = score(k, mp3)
                if r[0] > best[0]:
                    best = (*r, base64.b64encode(mp3).decode("ascii"))
        out[k] = best
        (Path(folder) / ("retake_%d.json" % i)).write_text(json.dumps(out))


def apply(folder):
    new = {}
    for p in Path(folder).glob("retake_*.json"):
        new.update({k: v[2] for k, v in json.loads(p.read_text()).items() if v[2]})
    for g in GAMES:
        html = g.read_bytes().decode("utf-8")
        clips = clips_in(html)
        hit = [k for k in clips if k in new]
        clips.update({k: new[k] for k in hit})
        html = re.sub(r"^const AMIGO_CLIPS = [^\r\n]*", lambda m: "const AMIGO_CLIPS = " + json.dumps(clips, separators=(",", ":")) + ";", html, count=1, flags=re.M)
        g.write_bytes(html.encode("utf-8"))
        print("%3d retakes in %s" % (len(hit), g.name))


if __name__ == "__main__":
    part(int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]) if sys.argv[1] == "part" else apply(sys.argv[2])
