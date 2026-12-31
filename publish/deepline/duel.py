"""Live 1v1 duels (PER-309): a lockstep relay. The server never runs the game; it only passes commands on.

One room holds two players (side 0 opens it, side 1 joins). Both browsers run the same simulation with the same seed.
Time is cut into turns (a few ticks each). Every turn each side sends its commands (maybe none); a turn is complete
when both sides have sent it, and only complete turns are played. Every few turns both sides send a fingerprint of
their state (hash); a mismatch marks the room as desynced. At the end both send their result; the room says whether
they agree. Rooms live in memory only and go away after a while.
"""

from __future__ import annotations

import random
import secrets
import threading
import time

ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
MAX_TURN = 40_000           # about 66 minutes at 6 ticks per turn
MAX_CMDS = 8                # commands per side and turn
MAX_BATCHES = 400           # batches in one sync
OPEN_FOR = 10 * 60          # an open room waits this long for a rival
IDLE_FOR = 5 * 60           # a started room with no sync for this long goes away
GONE_AFTER = 20             # a side that has not synced for this many seconds has left
WAIT = 1.0                  # long poll: wait this long for a new complete turn


def clean_name(v) -> str:
    s = "".join(ch for ch in str(v or "") if ch.isalnum() or ch in " .'-")[:20].strip()
    return s or "Unknown pilot"


def clean_cmd(c):
    """Only the fields the game reads, with plain types. Anything else is dropped."""
    if not isinstance(c, dict):
        return None
    t = c.get("type")
    if t not in ("build", "merge", "order", "retreat", "overdrive", "formation", "stance", "auto"):
        return None
    out = {"type": t}
    for k in ("kind", "key"):
        if isinstance(c.get(k), str) and len(c[k]) <= 12:
            out[k] = c[k]
    for k in ("x", "y"):
        if isinstance(c.get(k), (int, float)) and not isinstance(c.get(k), bool):
            out[k] = max(0, min(640, int(c[k])))
    if isinstance(c.get("on"), bool):
        out["on"] = c["on"]
    return out


class Room:
    def __init__(self, code: str, name: str):
        self.code = code
        self.seed = random.randrange(1, 2**31)
        self.names = [name, None]
        self.keys = [secrets.token_hex(12), None]
        self.turns = [{}, {}]          # side -> {turn: [cmds]}
        self.hashes = [{}, {}]         # side -> {turn: hash}
        self.results = [None, None]    # side -> {winner, tick, hash}
        self.seen = [time.time(), 0.0]
        self.made = time.time()
        self.desync = None             # first turn where the fingerprints differ

    def started(self) -> bool:
        return self.keys[1] is not None

    def complete_from(self, have: int, limit: int = 600) -> list:
        out, t = [], have + 1
        while t in self.turns[0] and t in self.turns[1] and len(out) < limit:
            out.append({"t": t, "c": [self.turns[0][t], self.turns[1][t]]})
            t += 1
        return out


class Duels:
    def __init__(self):
        self.rooms: dict[str, Room] = {}
        self.cv = threading.Condition()

    def _sweep(self):
        now = time.time()
        for code, r in list(self.rooms.items()):
            last = max(r.seen)
            if (not r.started() and now - r.made > OPEN_FOR) or (r.started() and now - last > IDLE_FOR):
                del self.rooms[code]

    def open(self, name) -> dict:
        with self.cv:
            self._sweep()
            if len(self.rooms) > 200:
                return {"error": "too many rooms"}
            code = "".join(random.choice(ROOM_CHARS) for _ in range(4))
            while code in self.rooms:
                code = "".join(random.choice(ROOM_CHARS) for _ in range(4))
            r = self.rooms[code] = Room(code, clean_name(name))
            return {"room": code, "side": 0, "key": r.keys[0], "seed": r.seed}

    def waiting(self) -> list:
        with self.cv:
            self._sweep()
            now = time.time()
            return [{"room": r.code, "name": r.names[0], "age": int(now - r.made)}
                    for r in self.rooms.values() if not r.started() and now - r.seen[0] < GONE_AFTER]

    def join(self, code, name) -> dict:
        with self.cv:
            r = self.rooms.get(str(code or "").upper())
            if not r:
                return {"error": "no such duel"}
            if r.started():
                return {"error": "this duel has already started"}
            r.names[1] = clean_name(name)
            r.keys[1] = secrets.token_hex(12)
            r.seen[1] = time.time()
            self.cv.notify_all()
            return {"room": r.code, "side": 1, "key": r.keys[1], "seed": r.seed, "rival": r.names[0]}

    def sync(self, d: dict) -> dict:
        try:
            code, side, key = str(d["room"]).upper(), int(d["side"]), str(d["key"])
            have = int(d.get("have", -1))
            batches = d.get("batches") or []
            hashes = d.get("hashes") or []
        except (KeyError, TypeError, ValueError):
            return {"error": "bad sync"}
        if side not in (0, 1) or not isinstance(batches, list) or not isinstance(hashes, list) or len(batches) > MAX_BATCHES:
            return {"error": "bad sync"}
        deadline = time.time() + WAIT
        with self.cv:
            r = self.rooms.get(code)
            if not r or r.keys[side] != key:
                return {"error": "no such duel"}
            r.seen[side] = time.time()
            new = False
            for b in batches:
                try:
                    t = int(b["t"])
                    cmds = [x for x in (clean_cmd(c) for c in (b.get("c") or [])[:MAX_CMDS]) if x]
                except (KeyError, TypeError, ValueError):
                    continue
                if 0 <= t <= MAX_TURN and t not in r.turns[side]:
                    r.turns[side][t] = cmds
                    new = True
            for h in hashes[:50]:
                try:
                    t, v = int(h["t"]), str(h["h"])[:16]
                except (KeyError, TypeError, ValueError):
                    continue
                r.hashes[side][t] = v
                o = r.hashes[1 - side].get(t)
                if o is not None and o != v and (r.desync is None or t < r.desync):
                    r.desync = t
            res = d.get("result")
            if isinstance(res, dict) and r.results[side] is None:
                try:
                    r.results[side] = {"winner": int(res["winner"]), "tick": int(res["tick"]), "hash": str(res["hash"])[:16]}
                except (KeyError, TypeError, ValueError):
                    pass
                new = True
            if new:
                self.cv.notify_all()
            # long poll: wait a little for the rival (to join, or to finish the next turn) when there is nothing new
            while not new and not r.complete_from(have, 1) and time.time() < deadline and not d.get("noWait"):
                started = r.started()
                self.cv.wait(max(0.01, deadline - time.time()))
                if r.started() != started:
                    break
            other = 1 - side
            mine = r.turns[side]
            acked = -1
            while acked + 1 in mine:
                acked += 1
            res0, res1 = r.results
            return {
                "started": r.started(), "rival": r.names[other], "seed": r.seed,
                "turns": r.complete_from(have), "acked": acked,
                "desync": r.desync,
                "gone": r.started() and r.seen[other] > 0 and time.time() - r.seen[other] > GONE_AFTER,
                "results": [res0, res1],
                "agree": None if not (res0 and res1) else (res0 == res1),
            }
