"""Runs with `python -m unittest discover -s tests` (orch-apps test sets DATA_DIR to a fresh temporary folder)."""

import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.setdefault("DATA_DIR", tempfile.mkdtemp(prefix="deepline-"))

import main  # noqa: E402


class AppTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = main.make_server(0)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def get(self, path):
        return urllib.request.urlopen(self.base + path)

    def post(self, path, data):
        req = urllib.request.Request(self.base + path, json.dumps(data).encode(), {"Content-Type": "application/json"})
        return urllib.request.urlopen(req)

    def test_health_game_and_versions(self):
        self.assertEqual(self.get("/health").status, 200)
        self.assertIn("DEEPLINE", self.get("/").read().decode().upper())
        self.assertIn("All versions", self.get("/versions").read().decode())
        for v in main.versions():
            self.assertEqual(self.get(f"/versions/{v['id']}/").status, 200)

    def test_kv_keeps_the_save_and_old_builds_share_it(self):
        self.post("/api/kv", {"key": "deepline.save", "value": "{\"v\":2}"})
        self.assertEqual(json.loads(self.get("/api/kv").read())["deepline.save"], "{\"v\":2}")
        self.assertIn("deepline.save", json.loads(self.get("/versions/v1/api/kv").read()))
        self.post("/api/kv", {"key": "deepline.save", "value": None})
        self.assertNotIn("deepline.save", json.loads(self.get("/api/kv").read()))

    def test_kv_refuses_other_keys(self):
        with self.assertRaises(urllib.error.HTTPError):
            self.post("/api/kv", {"key": "../etc", "value": "x"})


if __name__ == "__main__":
    unittest.main()


class GhostTest(AppTest):
    def test_ghost_saved_by_one_browser_met_by_another(self):
        g = {"pid": "aaaaaaaa1", "name": "Ada <b>", "rank": 2, "jump": 3, "won": True, "fleet": {"fighter": 5, "heavy": 2, "elite": 99}}
        self.assertEqual(self.post("/api/ghost", g).status, 204)
        own = json.load(self.get("/api/ghost?pid=aaaaaaaa1"))
        self.assertIsNone(own["ghost"])  # never meets itself
        other = json.load(self.get("/api/ghost?pid=bbbbbbbb2"))["ghost"]
        self.assertEqual(other["name"], "Ada b")
        self.assertEqual(other["fleet"], {"fighter": 5, "heavy": 2, "elite": 30})
        self.assertNotIn("pid", other)
        with self.assertRaises(urllib.error.HTTPError):
            self.post("/api/ghost", {"pid": "x", "fleet": {}})


class DuelTest(AppTest):
    """Live 1v1 relay (PER-309): open, list, join, turns only when both sides sent them, fingerprints, results."""

    def j(self, path, data=None):
        return json.loads((self.post(path, data) if data is not None else self.get(path)).read())

    def test_two_players_meet_and_turns_pass_on(self):
        a = self.j("/api/duel/open", {"name": "Cadet"})
        self.assertIn(a["room"], [r["room"] for r in self.j("/api/duel/list")["open"]])
        s = self.j("/api/duel/sync", {"room": a["room"], "side": 0, "key": a["key"], "have": -1, "noWait": True})
        self.assertFalse(s["started"])
        b = self.j("/api/duel/join", {"room": a["room"], "name": "Ace"})
        self.assertEqual((b["side"], b["seed"], b["rival"]), (1, a["seed"], "Cadet"))
        self.assertNotIn(a["room"], [r["room"] for r in self.j("/api/duel/list")["open"]])
        with self.assertRaises(urllib.error.HTTPError):
            self.post("/api/duel/join", {"room": a["room"], "name": "Third"})
        cmd = {"type": "order", "x": 900, "y": 100, "evil": "x"}
        s = self.j("/api/duel/sync", {"room": a["room"], "side": 0, "key": a["key"], "have": -1, "batches": [{"t": 0, "c": [cmd]}, {"t": 1, "c": []}]})
        self.assertTrue(s["started"])
        self.assertEqual((s["turns"], s["acked"], s["rival"]), ([], 1, "Ace"))
        s = self.j("/api/duel/sync", {"room": a["room"], "side": 1, "key": b["key"], "have": -1, "batches": [{"t": 0, "c": [{"type": "merge"}]}]})
        self.assertEqual(s["turns"], [{"t": 0, "c": [[{"type": "order", "x": 640, "y": 100}], [{"type": "merge"}]]}])
        # wrong key, and a fingerprint that differs
        with self.assertRaises(urllib.error.HTTPError):
            self.post("/api/duel/sync", {"room": a["room"], "side": 1, "key": a["key"]})
        self.j("/api/duel/sync", {"room": a["room"], "side": 0, "key": a["key"], "have": 0, "hashes": [{"t": 0, "h": "aa"}], "noWait": True})
        s = self.j("/api/duel/sync", {"room": a["room"], "side": 1, "key": b["key"], "have": 0, "hashes": [{"t": 0, "h": "aa"}], "noWait": True})
        self.assertIsNone(s["desync"])
        s = self.j("/api/duel/sync", {"room": a["room"], "side": 1, "key": b["key"], "have": 0, "hashes": [{"t": 1, "h": "bb"}], "result": {"winner": 0, "tick": 600, "hash": "cc"}, "noWait": True})
        self.assertIsNone(s["agree"])
        s = self.j("/api/duel/sync", {"room": a["room"], "side": 0, "key": a["key"], "have": 0, "hashes": [{"t": 1, "h": "b0"}], "result": {"winner": 0, "tick": 600, "hash": "cc"}, "noWait": True})
        self.assertEqual((s["desync"], s["agree"]), (1, True))


class DailyTest(AppTest):
    """Daily run board (PER-326): the first try of a browser per day counts, the board sorts, the daily meets that day's fleets."""

    def j(self, path, data=None):
        return json.loads((self.post(path, data) if data is not None else self.get(path)).read())

    def test_first_try_counts_and_daily_ghost(self):
        day = "2031-01-02"
        a = {"pid": "dddddddd1", "name": "Ada", "rank": 2, "day": day, "won": False, "jump": 2, "sectors": 2, "total": 7, "time": 300, "fleet": {"fighter": 3, "heavy": 1}}
        r = self.j("/api/daily", a)
        self.assertTrue(r["kept"])
        self.assertEqual((r["count"], r["mine"]), (1, 1))
        r = self.j("/api/daily", {**a, "sectors": 7, "won": True})  # a second try the same day does not count
        self.assertFalse(r["kept"])
        self.assertFalse(r["board"][0]["won"])
        b = {**a, "pid": "eeeeeeee2", "name": "Bo", "sectors": 4, "time": 500, "fleet": {}}  # no ships left still goes on the board
        r = self.j("/api/daily", b)
        self.assertEqual([x["name"] for x in r["board"]], ["Bo", "Ada"])
        self.assertEqual((r["mine"], r["board"][0]["you"]), (1, True))
        self.assertNotIn("pid", r["board"][0])
        # Bo meets Ada's daily fleet; Ada meets nobody of the day (Bo had no ships) and falls back to the normal pool
        g = self.j(f"/api/ghost?pid=eeeeeeee2&day={day}")["ghost"]
        self.assertEqual((g["name"], g["fleet"]), ("Ada", {"fighter": 3, "heavy": 1, "elite": 0}))
        self.assertEqual(self.j(f"/api/daily?day={day}&pid=zzzzzzzz9")["mine"], 0)
        with self.assertRaises(urllib.error.HTTPError):
            self.post("/api/daily", {**a, "day": "tomorrow"})
        with self.assertRaises(urllib.error.HTTPError):
            self.get("/api/daily?day=x")
