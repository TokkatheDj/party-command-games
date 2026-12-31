#!/usr/bin/env python3
"""new_app_check.py - the nightly check of NEW Cowork apps (13 Oct 2026).

New apps arrive almost daily and sat unplayed until someone checked them by
hand; of the five from 9-10 Oct, two were broken in ways a load test misses.
This plays, with smoke_new_apps.js, every app that is
  - NEW: made in the last RECENT_DAYS days (date in the file name, or changed since),
    in ANY folder - the routines make ~20 a day, mostly in private (gitignored)
    folders that git status never shows; the first version only saw ~1 in 10, or
  - WAITING: new or changed since the last commit in a public folder (git status),
skipping any it already played unchanged (by hash), and writes:

  test_reports/new-apps.json      every app still new or waiting, with its result
  Reviews/review-<date>.md        a "Played" section under that day's code-reading
                                  review (it can't run the apps; on 10 Oct it passed
                                  Ricochet Arena, which hit GAME OVER on its own)
  test_reports/new-apps.log       one line per run
  the house status page           POST <url>/door/apps - titles and results only,
                                  best effort, never fails the run. The URLs live in
                                  test_reports/report-to.txt (one per line, gitignored -
                                  this repo is public); no file, no report.

    python new_app_check.py            check what's new
    python new_app_check.py --all-again  re-play every new/waiting app, changed or not

A public app leaves the list when it's committed - i.e. once someone has looked at
it; a private one when it's older than RECENT_DAYS. Public waiting apps that passed also get ONE waiting SHIP IT step, "put these on the Games Arcade"
(add_to_arcade.py; the SHIP IT list's path is in test_reports/ship-queue.txt) - tap it
once you've played them. It goes away by itself when nothing that passed is waiting.
Runs from the "CoworkApps-NewAppCheck" scheduled task (pythonw, no window).
"""
import concurrent.futures, hashlib, json, os, re, shutil, socket, subprocess, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
REPORTS = os.path.join(HERE, "test_reports")
STATE = os.path.join(REPORTS, "new-apps.json")
LOG = os.path.join(REPORTS, "new-apps.log")
REPORT_TO = os.path.join(REPORTS, "report-to.txt")
SHIP_QUEUE = os.path.join(REPORTS, "ship-queue.txt")   # path of the SHIP IT list (your-turn.json); gitignored
SAVE_TRIES, SAVE_WAIT = 15, 0.2                         # up to 3 s for a reader to let go of that list
ARCADE = "https://tokkathedj.github.io/party-command-games/"
SKIP_DIRS = ("test_reports/", "node_modules/", "review-kit/", "_retired_launchers/", "_scheduler/",
             "test_results/", "test-results/", "test_screenshots/", "surface-setup/", "Reviews/",
             "vr_prompts/", "__pycache__/")
RECENT_DAYS = 3                 # the least it looks back; see lookback_days()
MAX_LOOKBACK = 21               # the most, so a long-dead state file can't trigger a huge replay
BATCH = 4                       # apps per browser run; progress is saved after each
# 31 Dec 2026: one app at a time (75 s each) fits about 75 in the task's 2 hours. On 28, 29 and 30 Dec more had
# changed, Windows ended the run, and no report was written. Now several browsers play side by side, the run stops
# starting new ones in time to write its report, and what it did not reach is first in line the next night.
STOP_AFTER = 90 * 60            # seconds; the task itself is ended at 2 hours
REVIEWS = os.path.join(HERE, "Reviews")
MARK = "<!-- played by new_app_check.py -->"
NO_WINDOW = 0x08000000
# The IDENTITY block (routines, 30 Oct 2026): every app made from this day on names a style card
# and a sound kit in its CONCEPT header. Older apps have no tag and are left out of the look check.
IDENTITY_FROM = "2026-10-30"
# the scheduled task's PATH can be thinner than a terminal's
NODE = shutil.which("node") or r"C:\Program Files\nodejs\node.exe"
GIT = shutil.which("git") or r"C:\Program Files\Git\cmd\git.exe"


def log(msg):
    os.makedirs(REPORTS, exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write("%s  %s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), msg))


def waiting_apps():
    """HTML files in this folder that git calls new (??) or modified ( M / M ), as paths
    relative to this folder."""
    folder = os.path.relpath(HERE, REPO).replace(os.sep, "/")
    r = subprocess.run([GIT, "-C", REPO, "status", "--porcelain", "--untracked-files=all", "--", folder],
                       capture_output=True, text=True, encoding="utf-8", creationflags=NO_WINDOW)
    if r.returncode:        # an empty answer would read as "nothing waiting" - say so instead
        raise RuntimeError("git status failed: " + r.stderr.strip()[-200:])
    out = []
    for line in r.stdout.splitlines():
        code, p = line[:2], line[3:].strip().strip('"')
        if "D" in code or not p.lower().endswith(".html"):
            continue
        if "->" in p:                                   # a rename: "old -> new"
            p = p.split("->")[-1].strip().strip('"')
        rel = p[len(folder) + 1:] if p.startswith(folder + "/") else p
        if rel.startswith(SKIP_DIRS) or "/" not in rel:   # loose files in the root aren't apps
            continue
        out.append(rel)
    return sorted(set(out))


def lookback_days(state, now=None):
    """Days to look back: back to the LAST RUN, not a fixed 3 (10 Nov 2026).

    From 2 to 9 Nov nothing played new apps; a fixed 3-day window would then have skipped most
    of that week for good. Now a missed night (or week) is covered by the next run. At least
    RECENT_DAYS, at most MAX_LOOKBACK; no readable last run means RECENT_DAYS."""
    now = time.time() if now is None else now
    try:
        last = time.mktime(time.strptime(state["run_at"], "%Y-%m-%dT%H:%M:%S"))
    except (KeyError, TypeError, ValueError, OverflowError):
        return RECENT_DAYS
    gap = int((now - last) // 86400) + 1
    return max(RECENT_DAYS, min(MAX_LOOKBACK, gap + 1))


def recent_apps(look=RECENT_DAYS):
    """Every app made in the last `look` days, in any folder (private ones too)."""
    days = {time.strftime("%Y-%m-%d", time.localtime(time.time() - i * 86400)) for i in range(look)}
    cutoff = time.time() - look * 86400
    out = []
    for root, dirs, files in os.walk(HERE):
        dirs[:] = [d for d in dirs if d not in ("node_modules", ".git", "__pycache__")]
        for f in files:
            if not f.lower().endswith(".html") or f.startswith("_"):
                continue                     # "_" names are scratch/test copies (10 Dec 2026: __padcheck_old.html reached the Arcade)
            rel = os.path.relpath(os.path.join(root, f), HERE).replace(os.sep, "/")
            if "/" not in rel or rel.startswith(SKIP_DIRS):
                continue
            if f[:10] in days or os.path.getmtime(os.path.join(root, f)) >= cutoff:
                out.append(rel)
    return sorted(out)


def private(rels):
    """The ones in gitignored folders - never published, never offered to the Arcade."""
    # the folder's own repo and name, not REPO: tests point REPO at a temp folder, often on another drive,
    # where relpath raises (11 Dec 2026)
    folder = os.path.basename(HERE)
    # -z, NUL-separated: with newlines, Windows text mode sent git "x.html\r\n", git answered with a quoted
    # "x.html\r", and this matched nothing - every private app counted as public until 11 Dec 2026
    r = subprocess.run([GIT, "-C", os.path.dirname(HERE), "check-ignore", "-z", "--stdin"], input="\0".join(folder + "/" + x for x in rels),
                       capture_output=True, text=True, encoding="utf-8", creationflags=NO_WINDOW)
    return {ln[len(folder) + 1:] for ln in r.stdout.split("\0") if ln.startswith(folder + "/")}


GAME_FOLDERS = ("kids_apps/", "party_apps/", "action_games/", "card_games_apps/", "table_games_apps/", "Shooting Games/",
                "sports_games_apps/", "music_game_apps/", "adult_puzzle_apps/")   # the same list as simple_fresh_check.js


def workers():
    """How many browsers side by side: 4 on a big computer, 1 on a small one (the Surface runs out of memory)."""
    try:
        import ctypes

        class Mem(ctypes.Structure):
            _fields_ = [("size", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [(x, ctypes.c_ulonglong) for x in "abcdefg"]
        m = Mem(size=ctypes.sizeof(Mem))
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
        free = m.b / 2 ** 30                       # free memory now, in GB
    except Exception:
        return 1
    return 4 if (os.cpu_count() or 1) >= 16 and free >= 12 else 1


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return str(s.getsockname()[1])


def node(args, timeout):
    """Runs a checker on its own port. One that hangs is ended together with its browsers."""
    env = dict(os.environ, SMOKE_PORT=free_port(), FLASH_PORT=free_port())
    p = subprocess.Popen([NODE] + args, cwd=HERE, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                         encoding="utf-8", errors="replace", creationflags=NO_WINDOW)
    try:
        out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        subprocess.run(["taskkill", "/pid", str(p.pid), "/t", "/f"], capture_output=True, creationflags=NO_WINDOW)
        p.communicate()
        raise
    return subprocess.CompletedProcess(args, p.returncode, out, err)


def play_all(apps, stop_at, n, play_=None):
    """Plays the apps n groups at a time and yields each group's results as they come. Starts nothing after stop_at.
    A group that fails is played again one app at a time, so one bad app can't hide the others."""
    play_ = play_ or play

    def group(batch):
        if time.time() > stop_at:
            return []
        res = play_(batch)
        if res is not None:
            return [(batch, res)]
        if len(batch) == 1:
            return [(batch, None)]
        return [(b, play_(b)) for b in ([a] for a in batch) if time.time() <= stop_at]
    with concurrent.futures.ThreadPoolExecutor(n) as pool:
        for f in concurrent.futures.as_completed([pool.submit(group, apps[i:i + BATCH]) for i in range(0, len(apps), BATCH)]):
            yield from f.result()


def play(apps):
    try:
        r = node([os.path.join(HERE, "smoke_new_apps.js")] + apps, 60 * (2 + 3 * len(apps)))   # 3 min an app since plays_right_check.js (30 Nov 2026)
    except (subprocess.SubprocessError, OSError) as e:      # until 31 Dec 2026 this ended the whole run without a word
        log("checker stopped (%s) on: %s" % (type(e).__name__, ", ".join(os.path.basename(a) for a in apps)))
        return None
    try:
        out = json.loads(r.stdout)
    except ValueError:
        log("checker failed (exit %s): %s" % (r.returncode, (r.stderr or r.stdout)[-300:].strip()))
        return None
    # 10 Nov 2026: also MEASURE fast flashing (seizure risk; Light Jockey strobed the whole screen 8-9 times a
    # second). A breach fails the app. If flash_check itself can't run, say so and keep the smoke results.
    try:
        f = node([os.path.join(HERE, "flash_check.js"), "--seconds", "6"] + apps, 60 + 30 * len(apps))
        fl = {a["app"]: a for a in json.loads(f.stdout)["apps"]}
        for a in out.get("apps", []):
            m = fl.get(a["app"])
            if m and not m["ok"]:
                a["ok"] = False
                a.setdefault("problems", []).append(
                    "flashes a large area %d times a second (seizure limit is 3)" % m["maxPerSec"])
    except (subprocess.SubprocessError, ValueError, KeyError, OSError) as e:
        log("flash check skipped: %s" % type(e).__name__)
    name_problems(out)
    kid_rules(out)
    game_rules(out)
    return out


def give_voices():
    """22 Dec 2026: record Amigo's voice for new kids games before they are played (amigo_voice_new.py). A game that
    still waits is kept off the Arcade by kid_rules, and is tried again tomorrow."""
    try:
        r = subprocess.run([sys.executable, os.path.join(HERE, "amigo_voice_new.py")], cwd=HERE, capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=2700, creationflags=NO_WINDOW)
        for line in r.stdout.strip().splitlines():
            log("voice: " + line[:300])
        if r.returncode and not r.stdout.strip():
            log("voice: failed: " + r.stderr.strip()[-200:])
    except (subprocess.SubprocessError, OSError) as e:
        log("voice: skipped: %s" % type(e).__name__)


def kid_rules(out):
    """16 Dec 2026: the owner's kids-game rules (big_kid_check.js). A kids game needs a big-kid level, and on that
    level its Hint must nudge the thinking, never glow or name the answer; from 17 Dec its CONCEPT line must
    say how ("Big-kid hint: ..."). A failing game is not ok, so add_to_arcade.py keeps it off the Arcade.
    If the check itself can't run, say so and fail nothing."""
    kids = [a["app"] for a in out.get("apps", []) if a.get("app", "").replace("\\", "/").startswith("kids_apps/")]
    if not kids:
        return
    try:
        r = subprocess.run([NODE, os.path.join(HERE, "big_kid_check.js"), "--voiced"] + kids, cwd=HERE,
                           capture_output=True, text=True, encoding="utf-8", timeout=60, creationflags=NO_WINDOW)
        res = {x["app"]: x for x in json.loads(r.stdout)["results"]}
        for a in out.get("apps", []):
            m = res.get(a["app"])
            if m and not m["ok"]:
                a["ok"] = False
                a.setdefault("problems", []).extend("kids rule: " + p for p in m["problems"])
    except (subprocess.SubprocessError, ValueError, KeyError, OSError) as e:
        log("big-kid check skipped: %s" % type(e).__name__)


def game_rules(out):
    """22 Dec 2026: simple_fresh_check.js for every game folder (see GAME_FOLDERS): the CONCEPT carries the whole
    rule as "Rule: <one sentence>", and a kids game is not a sibling of an earlier one. Fails nothing if it can't run."""
    # 22 Dec 2026: simple_fresh_check.js - the rule fits one sentence ("Rule: ...") and the game is not a sibling
    # of an earlier kids game (Toffee's Cookie Tray passed everything else and was turned down as complicated and stale).
    try:
        games = [a["app"] for a in out.get("apps", []) if a.get("app", "").replace("\\", "/").startswith(GAME_FOLDERS)]
        if not games:
            return
        r = subprocess.run([NODE, os.path.join(HERE, "simple_fresh_check.js")] + games, cwd=HERE,
                           capture_output=True, text=True, encoding="utf-8", timeout=60, creationflags=NO_WINDOW)
        res = {x["app"]: x for x in json.loads(r.stdout)["results"]}
        for a in out.get("apps", []):
            m = res.get(a["app"])
            if m and not m["ok"]:
                a["ok"] = False
                a.setdefault("problems", []).extend("game rule: " + p for p in m["problems"])
    except (subprocess.SubprocessError, ValueError, KeyError, OSError) as e:
        log("simple-and-fresh check skipped: %s" % type(e).__name__)
    # 23 Dec 2026: start_screen_check.js - the first screen of a new game is short (110 words to read at most;
    # words on buttons and level tiles are choices and do not count). Day one of the rule above, Lintel showed its
    # one sentence and then a full how-to under it. Games dated before 24 Dec are only noted. Fails nothing if it can't run.
    try:
        r = subprocess.run([NODE, os.path.join(HERE, "start_screen_check.js")] + games, cwd=HERE,
                           capture_output=True, text=True, encoding="utf-8", timeout=45 + 8 * len(games), creationflags=NO_WINDOW)
        res = {x["app"]: x for x in json.loads(r.stdout)["results"]}
        for a in out.get("apps", []):
            m = res.get(a["app"])
            if m and not m["ok"]:
                a["ok"] = False
                a.setdefault("problems", []).extend("start screen: " + p for p in m["problems"])
    except (subprocess.SubprocessError, ValueError, KeyError, OSError) as e:
        log("start-screen check skipped: %s" % type(e).__name__)


def name_problems(out):
    """22 Nov 2026: fail an app that contains a family name (add_to_arcade.py's list and rule). GitHub Pages
    serves this whole repo, so an app is public the moment it's committed - Arcade or not - and the Arcade
    guard alone came too late (Stowaway carried a name in a comment for 3+ weeks). Only the COUNT is written:
    these results go to logs, reviews and the house status page. No list on this machine: log it, fail nothing."""
    try:
        if HERE not in sys.path:   # python -I leaves this folder off the path (10 Dec: 5 runs skipped the check)
            sys.path.insert(0, HERE)
        from add_to_arcade import private_names_in
    except Exception as e:                      # never break the nightly run over this
        log("family-names check skipped: %s" % type(e).__name__)
        return
    for a in out.get("apps", []):
        try:
            text = open(os.path.join(HERE, a["app"]), encoding="utf-8", errors="replace").read()
        except (OSError, KeyError):
            continue
        found = private_names_in(text)
        if found is None:
            log("family-names check: no list on this machine - not checked")
            return
        if found:
            a["ok"] = False
            a.setdefault("problems", []).append(
                "has %d family name(s) in it - take them out before it's committed (GitHub Pages makes it public)"
                % len(found))


def note_reviews(known):
    """A "Played" section in each day's review file (Reviews/ is gitignored), replaced each run."""
    by_day = {}
    for k, v in known.items():
        day = os.path.basename(k)[:10]
        if os.path.isfile(os.path.join(REVIEWS, "review-%s.md" % day)):
            by_day.setdefault(day, []).append((k, v))
    for day, rows in by_day.items():
        path = os.path.join(REVIEWS, "review-%s.md" % day)
        text = open(path, encoding="utf-8").read()
        text = text.split("\n\n" + MARK)[0].rstrip("\n")
        lines = ["", "", MARK, "## Played (nightly check)", "",
                 "Each app loaded and played on a phone and a tablet screen: idle 15 s, then Start and 5 s of play. "
                 "Not a substitute for a person playing it; it catches what code-reading can't.", "",
                 "| App | Played | Look | What happened |", "|---|---|---|---|"]
        for k, v in sorted(rows):
            what = "; ".join(v["problems"][:3] + ["accessibility: " + x for x in v.get("a11y", [])][:2]).replace("|", "/") \
                or "nothing wrong seen"
            looks = " / ".join(x for x in (v.get("style"), v.get("sound")) if x) or "untagged, " + (v.get("font") or "?")
            lines.append("| %s | %s | %s | %s |" % (os.path.basename(k), "✅ plays" if v["ok"] else "❌ broken",
                                                   looks.replace("|", "/"), what[:400]))
        lines.append("")
        lines.append("*%s*" % time.strftime("played %Y-%m-%d %H:%M"))
        open(path, "w", encoding="utf-8").write(text + "\n".join(lines) + "\n")


def look(rel):
    """The app's [style: / sound:] tag and main font, from the top of the file."""
    try:
        s = open(os.path.join(HERE, rel), encoding="utf-8", errors="ignore").read(60000)
    except OSError:
        return {}
    tag = re.search(r"\[style:\s*([^/\]]+?)\s*/\s*sound:\s*([^\]]+?)\s*\]", s[:6000])
    font = re.search(r"font-family:\s*([^;}{]+)", s)
    first = font.group(1).split(",")[0].strip(" '\"") if font else ""
    var = re.match(r"var\((--[\w-]+)", first)
    if var:                                   # font-family: var(--font) -> what --font says
        m = re.search(re.escape(var.group(1)) + r"\s*:\s*([^;}{]+)", s)
        first = m.group(1).split(",")[0].strip(" '\"") if m else first
    return {"style": tag.group(1) if tag else None, "sound": tag.group(2) if tag else None, "font": first or None}


def look_summary(known):
    """Do the apps made since the IDENTITY block still all look and sound alike?
    Warns when one style, sound kit or font is on 3+ apps AND at least half of them, or
    when new apps carry no tag at all (the generator ignored the block)."""
    new = {k: v for k, v in known.items()     # 15 Dec 2026: a dated name only - "card-match-play" sorted after "2026-..."
           if re.match(r"\d{4}-\d{2}-\d{2}-", os.path.basename(k)) and os.path.basename(k)[:10] >= IDENTITY_FROM}
    count = lambda field: dict(sorted(
        ((x, sum(1 for v in new.values() if v.get(field) == x)) for x in {v.get(field) for v in new.values()} if x),
        key=lambda kv: -kv[1]))
    styles, sounds, fonts = count("style"), count("sound"), count("font")
    untagged = sorted(v["title"] for v in new.values() if not v.get("style"))
    warn = []
    for what, seen in (("style", styles), ("sound kit", sounds), ("font", fonts)):
        for name, n in seen.items():
            if n >= 3 and 2 * n >= len(new):
                warn.append("Look: %d of %d new apps share the %s %s" % (n, len(new), what, name))
    if untagged:
        warn.append("Look: %d new app(s) carry no style tag: %s" % (len(untagged), ", ".join(untagged[:3])))
    return {"apps": len(new), "styles": styles, "sounds": sounds, "fonts": fonts,
            "untagged": len(untagged), "warnings": warn}


def sha(rel):
    return hashlib.sha1(open(os.path.join(HERE, rel), "rb").read()).hexdigest()


def main():
    started = time.time()
    try:
        state = json.load(open(STATE, encoding="utf-8"))
    except (OSError, ValueError):
        state = {"apps": {}}
    known = state.get("apps", {})
    give_voices()
    try:
        waiting = waiting_apps()
    except (OSError, RuntimeError) as e:
        log(str(e))
        return 1
    lookback = lookback_days(state)
    recent = recent_apps(lookback)
    left = {a for a in state.get("left", []) if os.path.isfile(os.path.join(HERE, a))}   # not reached last night
    recent = sorted(set(recent) | left)
    every = sorted(set(waiting) | set(recent))
    hidden = private(every)
    redo = "--all-again" in sys.argv
    todo = [a for a in every if redo or known.get(a, {}).get("sha") != sha(a)]

    today = time.strftime("%Y-%m-%d", time.localtime(time.time() - 2 * 86400))
    todo.sort(key=lambda a: (a not in left, a not in waiting, os.path.basename(a)[:10] < today, a))   # the longest wait first, then new apps
    undone = list(todo)

    def save():
        with open(STATE + ".part", "w", encoding="utf-8") as f:
            json.dump({"run_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "left": undone, "apps": known}, f, indent=1)
        os.replace(STATE + ".part", STATE)

    failed = 0
    before = {a: sha(a) for a in todo}      # an app changed while it was being played is played again tomorrow
    for batch, result in play_all(todo, started + STOP_AFTER, workers()):
        if result is None:                  # it failed on its own too: say so, and don't try it every night
            failed += 1
            result = {"checked_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "apps": [
                {"app": batch[0], "title": os.path.basename(batch[0]), "ok": False,
                 "problems": ["the nightly check could not finish playing it"]}]}
        for a in result["apps"]:
            known[a["app"]] = {"sha": before[a["app"]], "title": a["title"], "ok": a["ok"],
                               "problems": a["problems"], "a11y": a.get("a11y", []), "checked": result["checked_at"],
                               **look(a["app"])}
        undone = [a for a in undone if a not in batch]
        save()                  # a long run keeps what it has done
    for k, v in known.items():
        v["public"] = k not in hidden
        v["waiting"] = k in waiting

    # only apps still new, or waiting to be committed, stay on the list
    known = {k: v for k, v in known.items() if k in waiting or k in recent}
    save()
    run_at = time.strftime("%Y-%m-%dT%H:%M:%S")
    bad = [v["title"] for v in known.values() if not v["ok"]]
    log("played %d new/changed%s (%d could not be played), %d on the list, %d need a look%s"
        % (len(todo) - len(undone), ", %d left for tomorrow" % len(undone) if undone else "", failed, len(known), len(bad), (": " + ", ".join(bad)) if bad else ""))
    for k, v in known.items():               # apps checked before the look check existed
        if "font" not in v:
            v.update(look(k))
    looks = look_summary(known)
    if looks["apps"]:
        log("look: %d apps since %s - styles %s, sounds %s%s" % (looks["apps"], IDENTITY_FROM, looks["styles"],
            looks["sounds"], ("; " + "; ".join(looks["warnings"])) if looks["warnings"] else ""))
    try:
        note_reviews(known)
    except OSError as e:
        log("couldn't add to the review files: %s" % e)

    # to the status page: how many were played, and only the ones worth a row -
    # broken ones, and public apps waiting to go on the Arcade. A waiting public app that
    # fails the accessibility scan counts as needing a look (the Arcade is kept clean);
    # private apps' accessibility only goes in the review files.
    def ready(v):
        return v["ok"] and not (v["waiting"] and v["public"] and v.get("a11y"))
    report = {"run_at": run_at, "played": len(known), "days": lookback,
              "apps": [{"title": v["title"][:80], "ok": ready(v), "waiting": v["waiting"],
                        "problems": [p[:200] for p in (v["problems"] + (["accessibility: " + x for x in v.get("a11y", [])]
                                                                        if v["waiting"] and v["public"] else []))[:4]]}
                       for k, v in sorted(known.items()) if not ready(v) or v["waiting"]], "look": looks}
    body = json.dumps(report).encode()
    try:
        urls = [u.strip() for u in open(REPORT_TO, encoding="utf-8") if u.strip() and not u.startswith("#")]
    except OSError:
        urls = []
    for url in urls:
        try:
            urllib.request.urlopen(urllib.request.Request(url, data=body, method="POST",
                                   headers={"Content-Type": "application/json"}), timeout=5).read()
            break
        except Exception:
            continue
    else:
        if urls:
            log("the status page didn't answer - not updated")
    queue_arcade_step({k: v for k, v in known.items() if v["waiting"] and v["public"]})
    return 1 if failed else 0


def ready_for_arcade(known):
    """(ok, unplaced): waiting public apps that passed (no accessibility notes), split by whether their
    folder has an Arcade section. Only apps add_to_arcade.py --waiting will really add go in ok: one whose
    folder has no section made the whole step stop on "which section?" (16 Oct, an Action Games app)."""
    from add_to_arcade import section_for
    # 11 Dec 2026: this took EVERY app that passed - the private ones it only plays for its reports too - and a
    # run cut off mid-way saves apps with no waiting/public flags. The step named 23 apps for one new game and
    # would have stopped on a private-folder one. Now: flagged waiting AND public, and not gitignored right now.
    passed = sorted((k, v) for k, v in known.items() if v.get("ok") and not v.get("a11y")
                    and v.get("waiting") is True and v.get("public") is True)
    hidden = private([k for k, _ in passed]) if passed else set()
    passed = [(k, v) for k, v in passed if k not in hidden]
    ok = [(k, v) for k, v in passed if section_for(k)]
    unplaced = [v["title"][:40] for k, v in passed if not section_for(k)]
    return ok, unplaced


ARCADE_MAIL_STATE = os.path.join(REPORTS, "arcade-email-sent.txt")   # gitignored, like all of test_reports


def github_catalog():
    """The Arcade catalog as it is ON GITHUB, or "" if that can't be had (offline, no upstream). 11 Dec 2026: the
    Surface published Squiggle Swap; the desktop's copy of the catalog was 20 commits behind, so its nightly check
    queued the game again and the SHIP IT step failed on the desktop's identical untracked copy."""
    try:
        subprocess.run(["git", "-C", REPO, "fetch", "-q"], capture_output=True, timeout=60)
        r = subprocess.run(["git", "-C", REPO, "show", "@{u}:index.html"], capture_output=True, timeout=30)
        return r.stdout.decode("utf-8", "replace") if r.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""


def not_on_arcade(ok, index=None, github=None):
    """Drop apps the Arcade catalog already lists - here OR on GitHub. The 'waiting' flags come from the last
    nightly run, and on 22 Nov a hand run off a day-old list emailed 10 apps that had been published that morning.
    github: the catalog text on GitHub; None fetches it (only when reading the real index.html, never in tests)."""
    try:
        cat = open(index or os.path.join(REPO, "index.html"), encoding="utf-8").read()
    except OSError:
        cat = ""
    if github is None:
        github = "" if index else github_catalog()
    cat += "\n" + github
    return [(k, v) for k, v in ok if "src: '%s'" % k not in cat and "src: '%s'" % k.replace(" ", "%20") not in cat]


def email_arcade_ready(known, state=ARCADE_MAIL_STATE, send=None, today=None, index=None):
    """22 Nov 2026: the SHIP IT list lives only on the desktop, so on the Surface - where the factory makes
    the apps - queue_arcade_step never had anywhere to put "put these on the Arcade". Passed apps sat
    untracked until someone noticed (10 of them on 22 Nov). Instead: ONE email a day to owner_email
    (AppVerse's email_config.json) naming the apps and the one step to publish them. Titles only - an app
    with a family name already failed name_problems(), so it is never listed. Never raises.
    send(msg) is for tests; returns "none" | "already" | "sent" | "not-sent"."""
    try:
        ok, unplaced = ready_for_arcade(known)
        ok = not_on_arcade(ok, index)
        if not ok:
            return "none"
        today = today or time.strftime("%Y-%m-%d")
        try:
            if open(state, encoding="utf-8").read().startswith(today):
                return "already"
        except OSError:
            pass
        from email.message import EmailMessage
        cfg = None
        if send is None:
            from serve_apps import load_email_config
            cfg = load_email_config()
            if not cfg or not cfg.get("owner_email"):
                log("Arcade-ready email not sent: no email_config.json / owner_email")
                return "not-sent"
        msg = EmailMessage()
        msg["Subject"] = "Cowork factory: %d new game%s ready for the Games Arcade" % (len(ok), "" if len(ok) == 1 else "s")
        msg["From"] = "%s <%s>" % ((cfg or {}).get("from_name", "AppVerse"), (cfg or {}).get("smtp_user", "factory@localhost"))
        msg["To"] = (cfg or {}).get("owner_email", "owner@localhost")
        lines = ["The nightly check on the Surface played these and found nothing wrong. They're on GitHub's",
                 "doorstep but not on the Arcade yet:", ""]
        lines += ["  - %s   (%s)" % (v["title"][:60], k) for k, v in ok]
        lines += ["", "Play them first. To publish all of them, either ask Claude on the Surface:",
                  "  \"put the waiting games on the Arcade\"",
                  "or, in the cowork apps folder on the Surface, run:",
                  "  python add_to_arcade.py --waiting --dry     (shows what would change)",
                  "  python add_to_arcade.py --waiting           (commits, adds the tiles, pushes - PUBLIC)"]
        if unplaced:
            lines += ["", "Also passed, but their folder has no Arcade section (ask Claude to place them): " + ", ".join(unplaced)]
        lines += ["", "At most one of these a day. Sent by cowork apps/new_app_check.py (email_arcade_ready)."]
        msg.set_content("\n".join(lines) + "\n")
        if send is not None:
            send(msg)
        else:
            import smtplib
            with smtplib.SMTP(cfg["smtp_host"], cfg.get("smtp_port", 587), timeout=15) as smtp:
                smtp.starttls()
                smtp.login(cfg["smtp_user"], cfg["smtp_app_password"])
                smtp.send_message(msg)
        with open(state, "w", encoding="utf-8") as f:
            f.write("%s %d apps\n" % (today, len(ok)))
        log("Arcade-ready email sent: %d app(s)" % len(ok))
        return "sent"
    except Exception as e:                     # never break the nightly run over this
        log("Arcade-ready email failed: %s" % type(e).__name__)
        return "not-sent"


def queue_arcade_step(known):
    """Keep ONE waiting SHIP IT step, "put these on the Arcade", for the apps that passed -
    a phone tap once you've played them (add_to_arcade.py does the work). Updated each
    night; removed when nothing that passed is waiting. No ship-queue.txt (the Surface, where the
    SHIP IT list doesn't live): email the owner instead - see email_arcade_ready."""
    try:
        qpath = open(SHIP_QUEUE, encoding="utf-8").read().strip()
        q = json.load(open(qpath, encoding="utf-8"))
    except (OSError, ValueError):
        email_arcade_ready(known)
        return
    ok, unplaced = ready_for_arcade(known)
    ok = not_on_arcade(ok)     # never queue a game the Arcade - here or on GitHub - already lists (11 Dec)
    # Replace only this script's own waiting step. Matching on the "arcade-add-" id alone
    # threw away a step queued by hand (27 Oct: arcade-add-amigos-candy-math vanished at 21:30).
    steps = [st for st in q.get("steps", []) if not (st.get("from") == "new_app_check.py" and st.get("status") == "waiting")]
    if ok:
        names = ", ".join(v["title"][:40] for _, v in ok)
        files, PY = " ".join('"%s"' % k for k, _ in ok), sys.executable.replace("pythonw", "python")
        steps.append({
            "id": "arcade-add-" + time.strftime("%Y-%m-%d-%H%M"),
            "title": "Put on the Games Arcade - only once you've played them: " + names,
            "why": "The nightly check played these and found nothing wrong. This commits them, adds their tiles "
                   "to the Arcade, pushes, and waits for the live site. PUBLIC."
                   + (" Not included - their folder has no Arcade section, so ask Claude to place them: "
                      + ", ".join(unplaced) + "." if unplaced else ""),
            "from": "new_app_check.py",
            # the exact files the title names, not --waiting (which re-reads the list and can add others)
            "guard": {"cwd": HERE, "run": '"%s" add_to_arcade.py %s --dry' % (PY, files),
                      "explain": "one of these no longer passes the nightly check, or is already on the Arcade"},
            "commands": [{"cwd": HERE, "run": '"%s" add_to_arcade.py %s' % (PY, files)}],
            "verify": [{"label": "%s is on the Arcade" % v["title"][:40], "type": "http", "url": ARCADE, "status": 200,
                        "contains": "src: '%s'" % "/".join(x.replace(" ", "%20") for x in k.split("/")), "patience": 120}
                       for k, v in ok],
            "status": "waiting", "done_at": None, "error": None})
    if unplaced:
        log("passed but not on the Arcade step - no section for their folder: " + ", ".join(unplaced))
    if steps == q.get("steps", []):
        return
    q["steps"] = steps
    q["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    tmp = qpath + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(q, f, indent=2, ensure_ascii=False)
    # Windows refuses to replace a file another program has open at that instant (Amigo's
    # SHIP IT page reads this list; on 28 Oct the same thing killed a ship.py run). Retry for
    # a few seconds; if it stays locked, say so and let the rest of the night's report go on.
    for attempt in range(SAVE_TRIES):
        try:
            os.replace(tmp, qpath)
            break
        except PermissionError:
            if attempt == SAVE_TRIES - 1:
                log("SHIP IT list stayed locked for %.0f s - tonight's step is in %s, not the list"
                    % (SAVE_TRIES * SAVE_WAIT, os.path.basename(tmp)))
                return
            time.sleep(SAVE_WAIT)
    log("SHIP IT: %s" % ("arcade step for %d app(s)" % len(ok) if ok else "arcade step removed - nothing waiting"))


if __name__ == "__main__":
    sys.exit(main())
