"""Playtest driver for AI players (PER-291): play Deepline in small steps, one screenshot per call.

  uv run --with playwright python tools/playtest.py NAME [--new] [--query "hold=1"] [--w 1280 --h 720] ACTION...
Actions: click:X,Y (screen pixels)  key:f  step:5 (game seconds, play mode)  wait:500 (ms)
The session is a list of actions in /Volumes/Scratch/Personal/deepline/playtest-NAME.json; every call replays it
(the game runs frozen between calls, hold=1, so replay is exact) then does the new actions and saves a picture.
"""
import argparse, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import dl
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('name'); ap.add_argument('--new', action='store_true')
ap.add_argument('--query', default='hold=1&seed=7'); ap.add_argument('--w', type=int, default=1280); ap.add_argument('--h', type=int, default=720)
ap.add_argument('actions', nargs='*')
a = ap.parse_args()
dl.OUT.mkdir(parents=True, exist_ok=True)
sf = dl.OUT / f'playtest-{a.name}.json'
sess = {'query': a.query, 'w': a.w, 'h': a.h, 'actions': []}
if sf.exists() and not a.new: sess = json.loads(sf.read_text())
srv, base = dl.serve()
with sync_playwright() as p:
    b = dl.browser(p); pg = b.new_page(viewport={'width': sess['w'], 'height': sess['h']})
    g = dl.Game(pg, base, a.name); g.open(sess['query'])
    def do(act):
        k, _, v = act.partition(':')
        if k == 'click': x, y = v.split(','); pg.mouse.click(float(x), float(y)); pg.wait_for_timeout(150)
        elif k == 'key': pg.keyboard.press(v); pg.wait_for_timeout(100)
        elif k == 'step': g.step(float(v))
        elif k == 'wait': pg.wait_for_timeout(int(v))
        else: raise SystemExit(f'unknown action {act}')
    for act in sess['actions']: do(act)
    for act in a.actions: do(act); sess['actions'].append(act)
    pg.wait_for_timeout(300)
    n = len(sess['actions']); f = dl.OUT / f'playtest-{a.name}-{n:03d}.png'; pg.screenshot(path=str(f))
    sf.write_text(json.dumps(sess))
    try: st = g.state()
    except Exception as e: st = {'note': str(e)}
    print('PICTURE', f); print('STATE', json.dumps(st)[:900])
    print('ERRORS', g.errors)
    b.close()
