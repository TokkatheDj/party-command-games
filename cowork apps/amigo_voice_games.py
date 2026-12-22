"""amigo_voice_games.py - give kids' games Amigo's recorded voice instead of the browser's robot voice (22 Dec 2026).

1. amigo_voice_lines.js lists every line each game can say, from the game's own tables.
2. Each different sentence is recorded once with Amigo's Piper voice, and stored inside the game.
3. amigo_voice_player.js goes in ahead of the game, and the game's browser-speech calls point at it.

    py -3.13 amigo_voice_games.py [part of a file name ...]      (the Python that has piper; NODE_PATH needs playwright)
Safe to run again: it replaces the player and keeps good recordings (--fresh records everything again).
Then run amigo_voice_retake.py: this voice garbles short lines said cold, so unclear ones are retaken. To add a game, list its lines in amigo_voice_lines.js.
"""
import base64, io, json, re, subprocess, sys, wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from amigo_voice_clips import AMIGO, FFMPEG, TRIM

HERE = Path(__file__).parent
START, END = "<!--AMIGO VOICE-->", "<!--/AMIGO VOICE-->"


def parts(text):
    return re.findall(r"[^.!?…]+[.!?…]*", re.sub(r"\b(Mrs?|Dr)\.", r"\1", text))


def key(s):                                    # must match key() in amigo_voice_player.js
    s = re.sub(r"['’]", "", s.lower())
    return re.sub(r" \?", "?", re.sub(r"[^a-z0-9?]+", " ", s)).strip()


def spoken(s):
    s = s.replace("+", " plus ").replace("=", " equals ")
    s = re.sub(r"[^\w\s.,!?'’:;&…-]", " ", s).replace("’", "'").replace("&", "and").replace("…", ".").replace("_", " ")
    s = re.sub(r"\b[A-Z]{2,}\b", lambda m: m.group().lower(), s)            # "PUSH" is a word, not letters
    s = re.sub(r"\s+-\s+", ", ", s)
    return re.sub(r"\s+", " ", s).strip(" ,-")


def clips_in(html):
    m = re.search(r"^const AMIGO_CLIPS = (\{.*?\});\r?$", html, re.M)
    return json.loads(m.group(1)) if m else {}


def main():
    from piper import PiperVoice, SynthesisConfig
    lines = json.loads(subprocess.run(["node", str(HERE / "amigo_voice_lines.js")], capture_output=True, check=True).stdout)
    want = sys.argv[1:]
    cfg = json.loads((AMIGO / "amigo-speech.json").read_text(encoding="utf-8"))
    voice = PiperVoice.load(str(AMIGO / "voices" / (cfg["voice"] + ".onnx")))
    syn = SynthesisConfig(length_scale=1.0 / float(cfg.get("speed") or 1.0))
    player = (HERE / "amigo_voice_player.js").read_text(encoding="utf-8")
    done = {}
    if "--fresh" in want:                      # otherwise a recording already in a game is kept, retakes included
        want.remove("--fresh")
    else:
        for rel in lines:
            done.update(clips_in((HERE / rel).read_text(encoding="utf-8")))

    def mp3(wav):
        return base64.b64encode(subprocess.run([FFMPEG, "-v", "error", "-f", "wav", "-i", "pipe:0", "-af", TRIM + ",apad=pad_dur=0.12", "-ac", "1",
            "-ar", "22050", "-b:a", "32k", "-f", "mp3", "pipe:1"], input=wav, capture_output=True, check=True).stdout).decode("ascii")

    with ThreadPoolExecutor(6) as pool:
        for rel, said in lines.items():
            if want and not any(w in rel for w in want):
                continue
            sentences = {}
            for line in said:
                for s in parts(line):
                    k = key(s)
                    if k and k != "?":
                        sentences.setdefault(k, spoken(s))
            for k, text in sentences.items():
                if k not in done:
                    buf = io.BytesIO()
                    with wave.open(buf, "wb") as w:
                        voice.synthesize_wav(text, w, syn_config=syn)
                    done[k] = pool.submit(mp3, buf.getvalue())
            clips = {k: v if isinstance(v, str) else v.result() for k, v in ((k, done[k]) for k in sentences)}
            assert all(len(c) > 800 for c in clips.values()), "an empty recording in " + rel
            game = HERE / rel
            raw = game.read_bytes().decode("utf-8")
            nl = "\r\n" if raw.count("\r\n") > raw.count("\n") / 2 else "\n"
            html = re.sub(re.escape(START) + r".*?" + re.escape(END) + r"\r?\n", "", raw, flags=re.S)
            html = html.replace("SpeechSynthesisUtterance", "AmigoLine").replace("speechSynthesis", "AmigoVoice")
            block = "\n".join([START, "<script>", "const AMIGO_CLIPS = " + json.dumps(clips, separators=(",", ":")) + ";", player.rstrip(), "</script>", END, ""])
            at = re.compile(r"^[ \t]*<script\b", re.M).search(html, html.index("</head>")).start()      # after the head, so its charset line stays near the top
            html = html[:at] + block.replace("\n", nl) + html[at:]
            game.write_bytes(html.encode("utf-8"))
            print("%4d sentences %5.0f KB  %s" % (len(clips), sum(map(len, clips.values())) / 1024, game.name), flush=True)


if __name__ == "__main__":
    main()
