"""Tests for the nightly check's scheduling (no browser): python test_new_app_check.py"""
import json, os, subprocess, sys, tempfile, threading, time, unittest
from unittest import mock
import new_app_check as n


def res(apps):
    return {"checked_at": "x", "apps": [{"app": a, "title": a, "ok": True, "problems": []} for a in apps]}


class T(unittest.TestCase):
    def setUp(s):
        s.d = tempfile.TemporaryDirectory(); s.addCleanup(s.d.cleanup); d = s.d.name
        os.makedirs(d + "/kids_apps")
        s.apps = ["kids_apps/a%02d.html" % i for i in range(10)]
        for a in s.apps: open(d + "/" + a, "w").write("<html>" + a)
        s.said = []
        for k, v in dict(HERE=d, REPORTS=d, STATE=d + "/s.json", REVIEWS=d, REPORT_TO=d + "/none", log=s.said.append, give_voices=lambda: None,
                         waiting_apps=lambda: [], recent_apps=lambda look: list(s.recent), private=lambda r: set(r),
                         queue_arcade_step=lambda k: None, workers=lambda: 3).items():
            p = mock.patch.object(n, k, v); p.start(); s.addCleanup(p.stop)
        s.recent = s.apps

    def state(s): return json.load(open(n.STATE, encoding="utf-8"))

    def test_plays_all_side_by_side(s):
        now, most, lock = [0], [0], threading.Lock()

        def play(b):
            with lock: now[0] += 1; most[0] = max(most[0], now[0])
            time.sleep(.1)
            with lock: now[0] -= 1
            return res(b)
        with mock.patch.object(n, "play", play): s.assertEqual(n.main(), 0)
        s.assertEqual((len(s.state()["apps"]), s.state()["left"], most[0]), (10, [], 3))

    def test_out_of_time_reports_and_carries_over(s):
        with mock.patch.object(n, "STOP_AFTER", -1), mock.patch.object(n, "play", res): n.main()
        s.assertEqual(len(s.state()["left"]), 10); s.assertIn("10 left for tomorrow", s.said[0])
        s.recent = []                                   # too old for the usual list by now
        with mock.patch.object(n, "play", res): n.main()
        s.assertEqual((len(s.state()["apps"]), s.state()["left"]), (10, []))

    def test_one_bad_app_does_not_hide_the_rest(s):
        with mock.patch.object(n, "play", lambda b: None if s.apps[2] in b else res(b)): s.assertEqual(n.main(), 1)
        a = s.state()["apps"]; s.assertEqual(len(a), 10); s.assertEqual([k for k in a if not a[k]["ok"]], [s.apps[2]])

    def test_unchanged_is_not_played_again(s):
        with mock.patch.object(n, "play", res): n.main()
        with mock.patch.object(n, "play", side_effect=AssertionError): n.main()
        s.assertIn("played 0", s.said[-1])

    def test_a_hung_checker_is_ended(s):
        js = s.d.name + "/hang.js"; open(js, "w").write("setInterval(()=>{},1000)"); t = time.time()
        with s.assertRaises(subprocess.TimeoutExpired): n.node([js], 1)
        s.assertLess(time.time() - t, 8)


if __name__ == "__main__": unittest.main()
