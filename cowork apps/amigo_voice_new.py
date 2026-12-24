"""amigo_voice_new.py - gives new kids games Amigo's recorded voice, by itself (22 Dec 2026).

The kids-game routine (_scheduler/Routines/Kids-game-developer.txt, block AMIGO'S VOICE) builds games that keep quiet
until this has run: they hand every line to AmigoVoice if it is there, and list every line they can say in
window.AMIGO_LINES. This finds games with that list and no recordings, records each piece on this computer, puts the
recordings into the game, plays it at random and complains about any line with no recording.
new_app_check.py runs it every evening before it plays the new games. Takes survive in amigo-voice-takes, so a night
that runs out of time is finished the next night.
    python amigo_voice_new.py [GAME.html ...]        default: every kids game still waiting for its voice
Exit 0 = nothing left waiting; 1 = something is (the reasons are printed).
"""
import json, os, re, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
os.environ["PATH"] = r"C:\Program Files\nodejs;C:\Windows;" + os.environ.get("PATH", "")      # a scheduled task starts with a short PATH
TAKES = Path(os.environ.get("LOCALAPPDATA", str(HERE))) / "amigo-voice-takes"
WORKERS, MAX_PIECES, LIMIT, GOOD = 4, 350, 900, .8
QUIET = {"creationflags": 0x08000000 | 0x00004000} if os.name == "nt" else {}          # no window, below-normal priority
RUDE = re.compile(r"\b(sex\w*|ass|shit\w*|fuc\w*|dick\w*|cock\w*|bitch\w*|tits?|boob\w*|damn|crap\w*|piss\w*|cum|penis|bastard|naked)\b", re.I)


def waiting():
    out = []
    for p in sorted((HERE / "kids_apps").glob("*.html")):
        b = p.read_text(encoding="utf-8", errors="replace")
        if "AMIGO_LINES" in b and "const AMIGO_CLIPS = " not in b:
            out.append(p)
    return out


def py313(*args, timeout=None):
    """piper and the listener live in Python 3.13; the nightly check runs on another Python"""
    return subprocess.run(["py", "-3.13", "-X", "utf8", *args], cwd=HERE, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, **QUIET)


def best_takes(folder):
    best = {}
    for f in folder.glob("pc_*.json"):
        for k, v in json.loads(f.read_text()).items():
            if v[2] and v[0] > best.get(k, [-2])[0]:
                best[k] = v
    return best


def voice(game):
    """Returns a list of problems; empty means the game now speaks."""
    name = game.name
    code = "import json; from amigo_voice_pieces import wanted; print(json.dumps([w[0] + '|' + w[1] for w in wanted(%r)]))" % name
    r = py313("-c", code, timeout=120)
    if r.returncode:
        return ["its list of lines could not be read: " + (r.stderr.strip().splitlines() or ["?"])[-1][:200]]
    want = json.loads(r.stdout.strip().splitlines()[-1])
    if not want:
        return ["its list of lines is empty"]
    if len(want) > MAX_PIECES:
        return ["needs %d recordings, more than the %d allowed: join sentences with | or say less" % (len(want), MAX_PIECES)]
    folder = TAKES / game.stem
    folder.mkdir(parents=True, exist_ok=True)
    start = time.time()
    for _ in range(2):                                     # the second pass only retries what came out unclear
        left = LIMIT - (time.time() - start)
        if left < 60 or all(best_takes(folder).get(k, [0])[0] > .9 for k in want):
            break
        ps = [subprocess.Popen(["py", "-3.13", "-X", "utf8", "amigo_voice_pieces.py", "part", str(i), str(WORKERS), str(folder), name],
                               cwd=HERE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **QUIET) for i in range(WORKERS)]
        for p in ps:
            try:
                p.wait(max(1, left - (time.time() - start - (LIMIT - left))))
            except subprocess.TimeoutExpired:
                p.kill()                                   # our own recorder; its finished takes are on disk
        keep = best_takes(folder)                          # each pass starts its files afresh, so gather them first
        (folder / "pc_kept.json").write_text(json.dumps(keep))
    got = best_takes(folder)
    none = [k.split("|")[1] for k in want if k not in got]
    if none:
        return ["%d of %d lines are still to be recorded; carries on next time" % (len(none), len(want))]
    rude = [k.split("|")[1] for k in want if RUDE.search(got[k][1]) and not RUDE.search(k)]
    if rude:
        return ["a recording sounds rude, someone must listen: " + ", ".join(rude[:4])]
    bad = [k.split("|")[1] for k in want if got[k][0] < GOOD]
    if len(bad) > max(2, len(want) // 25):
        return ["%d recordings are unclear: %s" % (len(bad), ", ".join(bad[:6]))]
    draft = game.with_name("_voicing-" + name)             # never leave a half-made game behind; _ names are not apps
    before, aside = game.read_bytes(), folder / "original.html"
    aside.write_bytes(before)
    try:
        r = py313("amigo_voice_pieces.py", "apply", str(folder), name, timeout=120)
        if r.returncode:
            raise RuntimeError("could not put the recordings in: " + (r.stderr.strip().splitlines() or ["?"])[-1][:200])
        shutil.copyfile(game, draft)
        game.write_bytes(before)                           # only the draft is tested; the game changes after every check passes
        r = subprocess.run(["node", "amigo_voice_play.cjs", str(draft)], cwd=HERE, capture_output=True, text=True, encoding="utf-8", timeout=120, **QUIET)
        if r.returncode:
            raise RuntimeError("the test player failed: " + r.stderr.strip()[-200:])
        res = json.loads(r.stdout)
        if res["missing"]:
            raise RuntimeError("says %d lines that are not on its list: %s" % (len(res["missing"]), "; ".join(res["missing"][:5])))
        lines = folder / "listen.json"
        lines.write_text(json.dumps(res["listen"]), encoding="utf-8")
        r = py313("amigo_voice_pieces.py", "listen", str(draft), str(lines), timeout=400)
        if r.returncode:
            raise RuntimeError("the listening test failed: " + (r.stderr.strip().splitlines() or ["?"])[-1][:200])
        rude = [t for t, h in json.loads(r.stdout.strip().splitlines()[-1]) if RUDE.search(h) and not RUDE.search(t)]
        if rude:
            raise RuntimeError("a joined sentence can sound rude, someone must listen: " + "; ".join(rude[:4]))
        if not res["said"]:
            raise RuntimeError("never spoke while it was being played")
        os.replace(draft, game)
        before = None
    except Exception as e:
        return ["%s: %s" % (type(e).__name__, str(e)[:300])]
    finally:
        if before is not None and game.read_bytes() != before:
            game.write_bytes(before)
        aside.unlink(missing_ok=True)
        draft.unlink(missing_ok=True)
    print("%s speaks: %d recordings, %d unclear, said %d lines in the test" % (name, len(want), len(bad), res["said"]))
    return []


def tidy():
    """A run that was cut off (shutdown, time limit) may leave a half-made game: put the original back."""
    for aside in TAKES.glob("*/original.html"):
        for d in ("kids_apps", "party_apps"):              # party games too (24 Dec 2026)
            game = HERE / d / (aside.parent.name + ".html")
            if game.exists():
                game.write_bytes(aside.read_bytes())
        aside.unlink()
    for draft in [*(HERE / "kids_apps").glob("_voicing-*.html"), *(HERE / "party_apps").glob("_voicing-*.html")]:
        draft.unlink()


def main(games=()):
    left = {}
    tidy()
    for g in [Path(x).resolve() for x in games] or waiting():
        try:
            problems = voice(g)
        except Exception as e:                             # one bad game must not stop the rest
            problems = ["%s: %s" % (type(e).__name__, str(e)[:160])]
        if problems:
            left[g.name] = problems
            print("%s still waits for its voice: %s" % (g.name, "; ".join(problems)))
    return left


if __name__ == "__main__":
    sys.exit(1 if main(sys.argv[1:]) else 0)
