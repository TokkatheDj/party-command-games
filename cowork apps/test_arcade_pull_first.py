"""add_to_arcade.py downloads GitHub's updates before it adds or sends anything: python test_arcade_pull_first.py
Throwaway repos only; the live site is faked."""
import importlib.util, io, json, os, shutil, subprocess, sys, tempfile, unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
APP = "party_apps/2026-12-03-pull-first-test.html"


def g(repo, *args):
    r = subprocess.run(["git", "-C", repo] + list(args), capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        raise AssertionError("git %s: %s" % (args, r.stderr))
    return r.stdout.strip()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as fh:
        fh.write(text)


class PullFirst(unittest.TestCase):
    def clone(self, name, bare):
        d = os.path.join(self.tmp, name)
        g(self.tmp, "clone", "-q", "-c", "core.autocrlf=false", bare, d)
        g(d, "config", "user.name", "t"); g(d, "config", "user.email", "t@t"); g(d, "config", "core.autocrlf", "false")
        return d

    def setUp(self):
        self.tmp = tempfile.mkdtemp(); self.addCleanup(shutil.rmtree, self.tmp, True)
        bares = {}
        for name in ("arcade", "profile"):
            bares[name] = os.path.join(self.tmp, name + ".git")
            g(self.tmp, "init", "-q", "--bare", "-b", "master", bares[name])
        seed = self.clone("seed", bares["arcade"])
        for rel in ("index.html", "README.md", "cowork apps/all-games-hub.html", "cowork apps/add_to_arcade.py"):
            os.makedirs(os.path.dirname(os.path.join(seed, rel)), exist_ok=True)
            shutil.copy(os.path.join(REPO, rel), os.path.join(seed, rel))
        write(os.path.join(seed, ".gitignore"), "portfolio-profile/\ntest_reports/\n")
        g(seed, "add", "-A"); g(seed, "commit", "-qm", "seed"); g(seed, "push", "-q", "-u", "origin", "HEAD:master")
        prof = self.clone("pseed", bares["profile"])
        write(os.path.join(prof, "README.md"), "# me\n\n1 party, carnival and kids games\n")
        g(prof, "add", "-A"); g(prof, "commit", "-qm", "seed"); g(prof, "push", "-q", "-u", "origin", "HEAD:master")

        self.other, self.desk = self.clone("other", bares["arcade"]), self.clone("desk", bares["arcade"])
        self.prof = self.clone(os.path.join("desk", "portfolio-profile"), bares["profile"])
        write(os.path.join(self.desk, "cowork apps", APP), "<!doctype html><title>Pull First Test</title>")
        write(os.path.join(self.desk, "cowork apps", "test_reports", "new-apps.json"),
              json.dumps({"apps": {APP: {"ok": True}}}))
        spec = importlib.util.spec_from_file_location("arc_test", os.path.join(self.desk, "cowork apps", "add_to_arcade.py"))
        self.m = importlib.util.module_from_spec(spec); spec.loader.exec_module(self.m)

    def elsewhere(self, rel, text):
        """Someone else (the Surface) sends a change to GitHub."""
        write(os.path.join(self.other, rel), text)
        g(self.other, "add", "-A"); g(self.other, "commit", "-qm", "from the Surface"); g(self.other, "push", "-q", "origin", "HEAD:master")

    def run_it(self, *args):
        live = lambda url, timeout=0: io.BytesIO(open(os.path.join(self.desk, "index.html"), "rb").read())
        with mock.patch.object(sys, "argv", ["add_to_arcade.py", APP] + list(args)), \
                mock.patch.object(self.m, "private_names_in", lambda *a, **k: []), \
                mock.patch.object(self.m.urllib.request, "urlopen", live), mock.patch("builtins.print"):
            try:
                return self.m.main()
            except SystemExit as e:
                return e.code

    def github(self, rel):
        g(self.other, "fetch", "-q")
        return g(self.other, "show", "origin/master:" + rel)

    def test_behind_github_it_still_adds_the_game(self):
        self.elsewhere("notes.txt", "x")
        self.assertEqual(self.run_it(), 0)
        self.assertIn(APP, self.github("index.html"))
        self.assertEqual(self.github("notes.txt"), "x")

    def test_up_to_date_still_works(self):
        self.assertEqual(self.run_it(), 0)
        self.assertIn(APP, self.github("cowork apps/all-games-hub.html"))

    def test_left_half_done_by_a_refused_push_a_second_try_finishes(self):
        self.assertEqual(self.run_it("--no-push"), 0)          # committed here, not sent: what 3 Dec left behind
        self.elsewhere("notes.txt", "x")
        self.assertEqual(self.run_it(), 0)
        self.assertIn(APP, self.github("index.html"))
        self.assertEqual(g(self.prof, "rev-list", "--count", "@{u}..HEAD"), "0")     # the profile count went too

    def test_a_clash_stops_before_anything_is_added(self):
        write(os.path.join(self.desk, "notes.txt"), "desk"); g(self.desk, "add", "notes.txt"); g(self.desk, "commit", "-qm", "desk")
        self.elsewhere("notes.txt", "surface")
        head = g(self.desk, "rev-parse", "HEAD")
        self.assertIn("nothing was added", str(self.run_it()))
        self.assertEqual(g(self.desk, "rev-parse", "HEAD"), head)
        self.assertEqual(g(self.desk, "status", "--porcelain", "-uno"), "")           # no half merge left
        self.assertNotIn(APP, open(os.path.join(self.desk, "index.html"), encoding="utf-8").read())

    def test_a_merge_already_under_way_is_left_alone(self):
        write(os.path.join(self.desk, "notes.txt"), "desk"); g(self.desk, "add", "notes.txt"); g(self.desk, "commit", "-qm", "desk")
        self.elsewhere("notes.txt", "surface")
        subprocess.run(["git", "-C", self.desk, "pull", "-q", "--no-rebase", "--no-edit"], capture_output=True)
        self.assertIn("half done", str(self.run_it()))
        self.assertTrue(g(self.desk, "rev-parse", "-q", "--verify", "MERGE_HEAD"))

    def test_offline_stops_before_anything_is_added(self):
        g(self.desk, "remote", "set-url", "origin", os.path.join(self.tmp, "gone.git"))
        self.assertIn("nothing was added", str(self.run_it()))
        self.assertNotIn(APP, open(os.path.join(self.desk, "index.html"), encoding="utf-8").read())

    SURFACE_GAME = "cowork apps/party_apps/2026-12-10-published-on-the-surface.html"

    def test_an_identical_copy_here_no_longer_blocks_the_download(self):
        """11 Dec 2026: the Surface published a game; the desktop had the same file, untracked, and git refused
        to download over it. Identical (line endings aside) means nothing is lost: use GitHub's and carry on."""
        self.elsewhere(self.SURFACE_GAME, "<!doctype html>\n<title>Same</title>\n")
        write(os.path.join(self.desk, self.SURFACE_GAME), "<!doctype html>\r\n<title>Same</title>\r\n")   # CRLF copy
        self.assertEqual(self.run_it(), 0)
        self.assertEqual(g(self.desk, "status", "--porcelain", "--", self.SURFACE_GAME), "")     # now tracked, clean
        self.assertIn(APP, self.github("index.html"))

    def test_a_different_copy_here_still_stops_and_is_kept(self):
        self.elsewhere(self.SURFACE_GAME, "<!doctype html><title>Surface version</title>")
        write(os.path.join(self.desk, self.SURFACE_GAME), "<!doctype html><title>Desktop edits</title>")
        head = g(self.desk, "rev-parse", "HEAD")
        self.assertIn("nothing was added", str(self.run_it()))
        self.assertEqual(g(self.desk, "rev-parse", "HEAD"), head)
        self.assertEqual(open(os.path.join(self.desk, self.SURFACE_GAME), encoding="utf-8").read(),
                         "<!doctype html><title>Desktop edits</title>")

    def test_one_different_among_identical_copies_clears_nothing(self):
        other = "cowork apps/kids_apps/2026-12-10-also-from-the-surface.html"
        self.elsewhere(self.SURFACE_GAME, "same")
        self.elsewhere(other, "surface")
        write(os.path.join(self.desk, self.SURFACE_GAME), "same")
        write(os.path.join(self.desk, other), "desktop")
        self.assertIn("nothing was added", str(self.run_it()))
        self.assertTrue(os.path.isfile(os.path.join(self.desk, self.SURFACE_GAME)))           # not removed

    def test_a_dry_run_downloads_nothing(self):
        self.elsewhere("notes.txt", "x")
        head = g(self.desk, "rev-parse", "HEAD")
        self.assertEqual(self.run_it("--dry"), 0)
        self.assertEqual(g(self.desk, "rev-parse", "HEAD"), head)


if __name__ == "__main__":
    unittest.main()
