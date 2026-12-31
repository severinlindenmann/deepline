"""deepline: the Deepline game as a permanent orch app (python, store json), PER-290.

static/index.html is the newest one-file build of the game (made by deepline/tools/release.sh, never edited by hand).
static/versions/vN/index.html keeps every released build; static/versions.json lists them with date and notes.
The game cannot use localStorage inside the app's safe frame, so it keeps its save, run log and settings here:
GET api/kv -> {key: value}, POST api/kv {key, value|null}. Old builds under versions/vN/ use the same store.
The host gives HOST, PORT, BASE_PATH, DATA_DIR and APP_ENV; requests arrive without the prefix; pages use relative links.
"""

from __future__ import annotations

import html
import json
import os
import random
import re
import socketserver
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from store import open_store, GhostStore, DailyStore
from duel import Duels

STATIC = Path(os.environ.get("STATIC_DIR") or Path(__file__).resolve().parent / "static")  # STATIC_DIR: tests serve a fresh build
STORE = open_store(os.environ.get("DATA_DIR", ".data"))
GHOSTS = GhostStore(os.environ.get("DATA_DIR", ".data"))
DAILY = DailyStore(os.environ.get("DATA_DIR", ".data"))  # daily run board (PER-326)
DUELS = Duels()  # live 1v1 duels (PER-309), in memory only
PID = re.compile(r"^[a-z0-9]{8,40}$")
KEY = re.compile(r"^deepline\.[a-z0-9_.-]{1,40}$")
DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VER = re.compile(r"^/versions/(v\d{1,4})/(index\.html)?$")


def versions() -> list:
    try:
        return json.loads((STATIC / "versions.json").read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def versions_page() -> str:
    rows = "".join(
        f'<li><a href="versions/{html.escape(v["id"])}/">{html.escape(v["id"])}</a> <span>{html.escape(v.get("date", ""))}</span>'
        f'<p>{html.escape(v.get("notes", ""))}</p></li>' for v in reversed(versions()))
    return ('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            '<title>Deepline versions</title><style>body{font:14px/1.5 ui-monospace,Menlo,monospace;background:#04050b;color:#d8e2f4;'
            'margin:0;padding:28px 18px}main{max-width:44rem;margin:auto}a{color:#5ef0f0}h1{letter-spacing:.3em}li{margin:14px 0;'
            'list-style:none;border-left:2px solid #2c3650;padding-left:12px}span{color:#7d8aa8}p{margin:4px 0 0}</style>'
            f'<main><h1>DEEPLINE</h1><p><a href="./">Play the newest version</a></p><h2>All versions</h2><ul>{rows}</ul></main></html>')


def clean_ghost(d) -> dict | None:
    """Ghost fleets (PER-295): the final fleet of a run, saved by one browser (pid) and met as a rival by another."""
    try:
        pid = d["pid"]
        f = d["fleet"]
        fleet = {k: max(0, min(30, int(f.get(k, 0)))) for k in ("fighter", "heavy", "elite")}
        name = re.sub(r"[^A-Za-z0-9 .'-]", "", str(d.get("name", "")))[:20].strip() or "Unknown pilot"
        rank = max(1, min(9, int(d.get("rank", 1))))
        jump = max(0, min(9, int(d.get("jump", 0))))
    except (KeyError, TypeError, ValueError, AttributeError):
        return None
    if not isinstance(pid, str) or not PID.match(pid) or sum(fleet.values()) < 1:
        return None
    return {"pid": pid, "name": name, "rank": rank, "jump": jump, "won": bool(d.get("won")), "fleet": fleet}


def clean_daily(d) -> dict | None:
    """A daily run result (PER-326): the ghost fields (an empty fleet is allowed here) plus the day, sectors, total and time."""
    if not isinstance(d, dict) or not isinstance(d.get("fleet"), dict):
        return None
    g = clean_ghost({**d, "fleet": {**d["fleet"], "fighter": 1}})  # same checks; the real fleet is set below
    try:
        g and g.update(fleet={k: max(0, min(30, int(d["fleet"].get(k, 0)))) for k in ("fighter", "heavy", "elite")})
        day = str(d["day"])
        sectors = max(0, min(9, int(d.get("sectors", 0))))
        total = max(1, min(9, int(d.get("total", 7))))
        time = max(0, min(36000, int(d.get("time", 0))))
    except (KeyError, TypeError, ValueError):
        return None
    if not g or not DAY.match(day):
        return None
    return {**g, "day": day, "sectors": sectors, "total": total, "time": time}


def board(day: str, pid: str) -> dict:
    rows = sorted(DAILY.day(day), key=lambda r: (-r["won"], -r["sectors"], r["time"]))
    mine = next((i + 1 for i, r in enumerate(rows) if r["pid"] == pid), 0)
    keys = ("name", "rank", "won", "sectors", "total", "time", "fleet")
    return {"day": day, "count": len(rows), "mine": mine, "board": [{**{k: r[k] for k in keys}, "you": r["pid"] == pid} for r in rows[:20]]}


class App(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, status: int, body: bytes = b"", ctype: str = "text/plain", headers: dict | None = None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def file(self, f: Path):
        if not f.is_file():
            return self.send(404, b"not found")
        self.send(200, f.read_bytes(), "text/html; charset=utf-8", {"Cache-Control": "no-cache"})

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/health":
            return self.send(200, b"ok")
        if path.endswith("/api/ghost"):
            q = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            pid = (q.get("pid") or [""])[0]
            day = (q.get("day") or [""])[0]
            # the daily run meets a fleet of another pilot who flew the same day (first tries); else any saved ghost
            daily = [g for g in DAILY.day(day) if g["pid"] != pid and sum(g["fleet"].values()) > 0] if DAY.match(day) else []
            others = daily or [g for g in GHOSTS.all() if g["pid"] != pid]
            g = random.choice(others) if others else None
            body = json.dumps({"ghost": g and {k: g[k] for k in ("name", "rank", "jump", "won", "fleet")}, "count": len(others)})
            return self.send(200, body.encode(), "application/json", {"Cache-Control": "no-store"})
        if path.endswith("/api/daily"):
            q = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            day = (q.get("day") or [""])[0]
            if not DAY.match(day):
                return self.json({"error": "bad day"}, 400)
            return self.json(board(day, (q.get("pid") or [""])[0]))
        if path.endswith("/api/duel/list"):
            return self.json({"open": DUELS.waiting()})
        if path.endswith("/api/kv"):
            return self.send(200, json.dumps(STORE.all()).encode(), "application/json", {"Cache-Control": "no-store"})
        if path in ("/", "/index.html"):
            return self.file(STATIC / "index.html")
        if path in ("/versions", "/versions/"):
            return self.send(200, versions_page().encode(), "text/html; charset=utf-8", {"Cache-Control": "no-cache"})
        if path == "/versions.json":
            return self.send(200, json.dumps(versions()).encode(), "application/json", {"Cache-Control": "no-cache"})
        m = VER.match(path)
        if m:
            return self.file(STATIC / "versions" / m.group(1) / "index.html")
        self.send(404, b"not found")

    def json(self, d: dict, status: int = 200):
        return self.send(status, json.dumps(d, separators=(",", ":")).encode(), "application/json", {"Cache-Control": "no-store"})

    def do_POST(self):
        p = urllib.parse.urlsplit(self.path).path
        if "/api/duel/" in p:
            length = int(self.headers.get("Content-Length") or 0)
            if length > 200_000:
                return self.send(413, b"too large")
            try:
                d = json.loads(self.rfile.read(length) or b"{}")
                assert isinstance(d, dict)
            except (ValueError, AssertionError):
                return self.json({"error": "bad request"}, 400)
            what = p.rsplit("/", 1)[-1]
            out = DUELS.open(d.get("name")) if what == "open" else DUELS.join(d.get("room"), d.get("name")) if what == "join" else DUELS.sync(d) if what == "sync" else {"error": "not found"}
            return self.json(out, 400 if "error" in out else 200)
        if p.endswith("/api/daily"):
            length = int(self.headers.get("Content-Length") or 0)
            if length > 4000:
                return self.send(413, b"too large")
            try:
                r = clean_daily(json.loads(self.rfile.read(length) or b"{}"))
            except ValueError:
                r = None
            if not r:
                return self.json({"error": "bad result"}, 400)
            return self.json({"kept": DAILY.put(r), **board(r["day"], r["pid"])})
        if urllib.parse.urlsplit(self.path).path.endswith("/api/ghost"):
            length = int(self.headers.get("Content-Length") or 0)
            if length > 4000:
                return self.send(413, b"too large")
            try:
                g = clean_ghost(json.loads(self.rfile.read(length) or b"{}"))
            except ValueError:
                g = None
            if not g:
                return self.send(400, b"bad ghost")
            GHOSTS.put(g)
            return self.send(204)
        if not urllib.parse.urlsplit(self.path).path.endswith("/api/kv"):
            return self.send(404, b"not found")
        length = int(self.headers.get("Content-Length") or 0)
        if length > 400_000:
            return self.send(413, b"too large")
        try:
            data = json.loads(self.rfile.read(length) or b"{}")
            key, value = data["key"], data.get("value")
        except (ValueError, KeyError, TypeError):
            return self.send(400, b"bad request")
        if not isinstance(key, str) or not KEY.match(key) or not (value is None or isinstance(value, str)):
            return self.send(400, b"bad key or value")
        STORE.put(key, value)
        self.send(204)


class _Server(ThreadingHTTPServer):
    request_queue_size = 128  # the default backlog of 5 resets connections when a page loads many files

    def server_bind(self):
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = str(self.server_address[0]), self.server_address[1]


def make_server(port: int) -> ThreadingHTTPServer:
    return _Server((os.environ.get("HOST", "127.0.0.1"), port), App)


if __name__ == "__main__":
    make_server(int(os.environ.get("PORT", "8000"))).serve_forever()
