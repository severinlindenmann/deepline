"""Two separate browsers against the real app server (PER-295): A finishes a run and saves its fleet, B starts a run and meets it.
Usage: uv run --with playwright python tools/ghost_two_browsers.py   (after tools/release.py)"""
import os, subprocess, sys, tempfile, time, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
import dl

APP = pathlib.Path(__file__).resolve().parent.parent / 'publish' / 'deepline'
data = tempfile.mkdtemp(prefix='ghost-')
env = dict(os.environ, PORT='8731', DATA_DIR=data)
srv = subprocess.Popen([sys.executable, 'main.py'], cwd=APP, env=env)
time.sleep(1)
base = 'http://127.0.0.1:8731/'
try:
    with sync_playwright() as p:
        b = dl.browser(p)
        a = b.new_context().new_page(); c = b.new_context().new_page()  # two contexts: two separate browsers
        errs = []
        for pg in (a, c): pg.on('pageerror', lambda e: errs.append(str(e)))
        a.goto(base + '?play=1&hold=1'); a.wait_for_function('window.__dl && window.__dl.ready')
        # A: win the first duel, leave with a fleet, then lose the run (the end of a run sends the fleet)
        a.evaluate("window.__dl.dev('hangar3', 'strong')"); a.wait_for_timeout(300)
        a.evaluate("window.__dl.run().phase = 'lost'; window.__dl.run().dev = false; window.__dl.run().fleet = {fighter: 5, heavy: 2, elite: 1}")
        a.evaluate("document.getElementById('lost-stats') && window.__dl.sendGhostForTest()")
        a.wait_for_timeout(500)
        import json, urllib.request
        n = json.load(urllib.request.urlopen(base + 'api/ghost?pid=zzzzzzzzzz'))
        print('server ghost after A:', n)
        assert n['ghost'] and n['ghost']['fleet'] == {'fighter': 5, 'heavy': 2, 'elite': 1}, n
        c.goto(base + '?hold=1'); c.wait_for_function('window.__dl && window.__dl.ready')
        c.evaluate('window.__dl.start()'); c.wait_for_timeout(1500)
        g = c.evaluate('window.__dl.run().ghost')
        print('browser B run ghost:', g)
        assert g and g['fleet']['heavy'] == 2, g
        assert not errs, errs
        print('OK: browser B meets the ghost fleet saved by browser A')
finally:
    srv.terminate()
