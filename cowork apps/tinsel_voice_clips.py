"""tinsel_voice_clips.py - record Tinsel's Tree Lights' spoken lines in Amigo's own voice (22 Dec 2026).

The game first read its lines with the browser's built-in voice, which came out as a robotic
female voice. Every line in the game's LINES table is recorded here with the Piper voice and
speed in Amigo's amigo-speech.json, and written into the game as its CLIPS table.

    py -3.13 tinsel_voice_clips.py            (the Python that has piper)
"""
import base64
import io
import json
import re
import subprocess
import wave
from pathlib import Path

from amigo_voice_clips import AMIGO, FFMPEG, TRIM
from piper import PiperVoice, SynthesisConfig

GAME = Path(__file__).parent / "kids_apps" / "2026-12-21-tinsel-tree-lights-one-wire.html"


def lines_in(html):
    block = re.search(r"const LINES = \{(.*?)\r?\n\};", html, re.S).group(1)
    return dict(re.findall(r'^\s*(\w+): "((?:[^"\\]|\\.)*)"', block, re.M))


def main():
    html = GAME.read_bytes().decode("utf-8")
    cfg = json.loads((AMIGO / "amigo-speech.json").read_text(encoding="utf-8"))
    voice = PiperVoice.load(str(AMIGO / "voices" / (cfg["voice"] + ".onnx")))
    syn = SynthesisConfig(length_scale=1.0 / float(cfg.get("speed") or 1.0))
    clips = {}
    for key, text in lines_in(html).items():
        # one sentence at a time: this voice rushes some long lines when given them whole
        out, rate = b"", None
        for part in re.split(r"(?<=[.!?]) ", text):
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                voice.synthesize_wav(part, w, syn_config=syn)
            with wave.open(io.BytesIO(buf.getvalue())) as w:
                rate = w.getframerate()
                out += w.readframes(w.getnframes()) + b"\0\0" * int(rate * 0.12)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(rate)
            w.writeframes(out)
        mp3 = subprocess.run([FFMPEG, "-v", "error", "-f", "wav", "-i", "pipe:0", "-af", TRIM, "-ac", "1",
                              "-ar", "22050", "-b:a", "32k", "-f", "mp3", "pipe:1"],
                             input=buf.getvalue(), capture_output=True, check=True).stdout
        clips[key] = base64.b64encode(mp3).decode("ascii")
    row = "/*CLIPS*/const CLIPS = " + json.dumps(clips, separators=(",", ":")) + ";"
    html, n = re.subn(r"^/\*CLIPS\*/[^\r\n]*", lambda m: row, html, flags=re.M)
    assert n == 1, "expected one /*CLIPS*/ line, found %d" % n
    GAME.write_bytes(html.encode("utf-8"))
    print("%d lines recorded, %.0f KB, written into %s" % (len(clips), sum(map(len, clips.values())) / 1024, GAME.name))


if __name__ == "__main__":
    main()
