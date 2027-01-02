"""Lean game player for AI playtesters (PER-418): one real headless browser with the game, a text view of the screen, taps, keys and pictures.

  start:  sh tools/limit.sh browser -- uv run --with playwright python tools/lean_play.py serve PORT [--query "mode=lean&hold=1&seed=5"] [--w 390 --h 780] [--touch]
  play:   python3 tools/lean_play.py do PORT look | tap '<css selector>' | world X Y | key K | step SECONDS | wait MS | shot PATH | newdive
Time is frozen between your commands (hold=1): `step 3` lets 3 game seconds pass. A sector that ends moves on by itself. `world X Y` taps a
point of the battlefield (640 x 360; your mothership is at the left, the hive at the right, about 584,180): the same as tapping the picture.
"""
import argparse, http.server, json, pathlib, sys, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))

LOOK = """() => {
  const $ = (id) => document.getElementById(id), vis = (e) => !!e && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
  const mode = window.__dl.mode(), L = window.__dl.lean(), out = { mode, lean: L && { depth: L.depth, phase: L.phase, best: L.best, cards: L.cards.length } };
  const txt = (id) => ($(id) && $(id).textContent || '').replace(/\\s+/g, ' ').trim();
  if (mode === 'play' || mode === 'paused') {
    const s = window.__dl.state();
    out.sector = txt('obj-name'); out.time = txt('clock'); out.ore = txt('ore'); out.mothership_hull = txt('mother-n'); out.hive = txt('core-label'); out.swarm = txt('wave'); out.say = txt('lean-say'); out.toast = txt('toast');
    out.fighters = s.fighters; out.heavies = s.heavies; out.elites = s.elites; out.miners = s.miners; out.ore_now = s.ore; out.queue_len = (s.queue || []).length; out.t = s.t;
    out.buttons = ['b-fighter', 'b-merge', 'b-od', 'b-recall'].map(i => { const e = $(i); return vis(e) ? { id: '#' + i, text: e.innerText.replace(/\\s+/g, ' ').trim(), usable: !e.classList.contains('off') } : null; }).filter(Boolean);
    out.branch_choice = vis($('branch-ask')) ? txt('branch-ask') : ''; out.queue = txt('queue');
  } else if (mode === 'leanhangar') { out.title = txt('lh-sub') + ' | ' + txt('lh-title'); out.cards = [...document.querySelectorAll('#lh-cards .card')].map((c, i) => `${i + 1}: ${c.querySelector('b').textContent} - ${c.querySelector('span').textContent} [${c.querySelector('small').textContent}]`); out.fleet = txt('lh-fleet'); out.next = txt('lh-next'); out.pick_with = '#lh-cards [data-r="0"] .. [data-r="2"] or key 1 2 3'; }
  else if (mode === 'leanend') { out.title = txt('le-title'); out.sub = txt('le-sub'); out.stats = txt('le-stats'); out.again = '#le-again'; }
  return out; }"""

def serve(a):
    import dl
    from playwright.sync_api import sync_playwright
    srv, base = dl.serve()
    with sync_playwright() as p:
        b = dl.browser(p)
        ctx = b.new_context(viewport={'width': a.w, 'height': a.h}, has_touch=a.touch, is_mobile=a.touch, device_scale_factor=2 if a.touch else 1)
        pg = ctx.new_page(); g = dl.Game(pg, base, 'leanplay')
        pg.goto(f'{base}/index.html?{a.query}'); pg.wait_for_function('window.__dl && window.__dl.ready', timeout=15000)
        def tap(x, y): pg.touchscreen.tap(x, y) if a.touch else pg.mouse.click(x, y)
        def after():
            if g.js("window.__dl.mode() === 'play' && window.__dl.state().phase !== 'play'"):
                pg.wait_for_timeout(100); g.js('window.__dl.finish()'); pg.wait_for_timeout(1700)
        def do(cmd, args):
            if cmd == 'look': return json.dumps(g.js(LOOK), indent=1)
            if cmd == 'tap':
                r = g.js("s => { const e = document.querySelector(s); if (!e || e.closest('[hidden]')) return null; const r = e.getBoundingClientRect(); const z = parseFloat(getComputedStyle(document.body).zoom) || 1; return r.width ? [(r.left + r.width / 2) * z, (r.top + r.height / 2) * z] : null; }", args[0])
                if not r: return 'nothing to tap there (hidden or not on this screen)'
                tap(*r); pg.wait_for_timeout(250); after(); return 'tapped'
            if cmd == 'world':
                p_ = g.js('([x, y]) => window.__dl.worldToScreen(x, y)', [float(args[0]), float(args[1])]); x_, y_ = min(max(p_['x'], 4), a.w - 4), min(max(p_['y'], 4), a.h - 4); tap(x_, y_)  # off screen: a thumb taps the edge pg.wait_for_timeout(200); return 'tapped at the battlefield point' + (' (it is off screen: tapped the screen edge there)' if (x_, y_) != (p_['x'], p_['y']) else '')
            if cmd == 'key': pg.keyboard.press(args[0]); pg.wait_for_timeout(250); after(); return 'key'
            if cmd == 'step':
                left = float(args[0])
                while left > 0:
                    g.step(min(1, left)); left -= 1; pg.wait_for_timeout(30)
                    if g.js("window.__dl.state().phase !== 'play'"): break
                pg.wait_for_timeout(250); after(); return 'stepped'
            if cmd == 'wait': pg.wait_for_timeout(int(args[0])); return 'waited'
            if cmd == 'shot': pathlib.Path(args[0]).parent.mkdir(parents=True, exist_ok=True); pg.screenshot(path=args[0]); return 'saved ' + args[0]
            if cmd == 'newdive': pg.goto(f'{base}/index.html?{a.query}'); pg.wait_for_function('window.__dl && window.__dl.ready', timeout=15000); return 'reloaded'
            return 'unknown command'
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *x): pass
            def do_POST(self):
                d = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                try: r = do(d['cmd'], d['args'])
                except Exception as e: r = 'error: ' + str(e)[:300]
                self.send_response(200); self.end_headers(); self.wfile.write(str(r).encode())
        print('ready', a.port, flush=True)
        http.server.HTTPServer(('127.0.0.1', a.port), H).serve_forever()

def client(a):
    req = urllib.request.Request(f'http://127.0.0.1:{a.port}/', data=json.dumps({'cmd': a.cmd, 'args': a.args}).encode())
    print(urllib.request.urlopen(req, timeout=120).read().decode())

ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest='mode', required=True)
s = sp.add_parser('serve'); s.add_argument('port', type=int); s.add_argument('--query', default='mode=lean&hold=1&seed=5'); s.add_argument('--w', type=int, default=1280); s.add_argument('--h', type=int, default=720); s.add_argument('--touch', action='store_true')
d = sp.add_parser('do'); d.add_argument('port', type=int); d.add_argument('cmd'); d.add_argument('args', nargs='*')
a = ap.parse_args()
serve(a) if a.mode == 'serve' else client(a)
