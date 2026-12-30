"""store json: one JSON file in DATA_DIR (key -> string), written to a temporary file first and then renamed, so a
crash never leaves half a file. Holds the game's save, run log and settings (keys start with "deepline.")."""

import json
import threading
from pathlib import Path


class Store:
    writable = True

    def __init__(self, folder: str):
        Path(folder).mkdir(parents=True, exist_ok=True)
        self.file = Path(folder) / "kv.json"
        self.lock = threading.Lock()

    def all(self) -> dict:
        try:
            d = json.loads(self.file.read_text())
            return d if isinstance(d, dict) else {}
        except (FileNotFoundError, json.JSONDecodeError):
            return {}

    def put(self, key: str, value):
        with self.lock:
            d = self.all()
            if value is None:
                d.pop(key, None)
            else:
                d[key] = value
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(json.dumps(d))
            tmp.replace(self.file)


class GhostStore:
    """Saved ghost fleets, one JSON list in DATA_DIR/ghosts.json; one per browser (a new one replaces its old one), newest 200 kept."""
    LIMIT = 200

    def __init__(self, folder: str):
        Path(folder).mkdir(parents=True, exist_ok=True)
        self.file = Path(folder) / "ghosts.json"
        self.lock = threading.Lock()

    def all(self) -> list:
        try:
            d = json.loads(self.file.read_text())
            return d if isinstance(d, list) else []
        except (FileNotFoundError, json.JSONDecodeError):
            return []

    def put(self, g: dict):
        with self.lock:
            d = [x for x in self.all() if x.get("pid") != g["pid"]] + [g]
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(json.dumps(d[-self.LIMIT:]))
            tmp.replace(self.file)


def open_store(folder: str) -> Store:
    return Store(folder)
