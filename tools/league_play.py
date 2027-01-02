"""Play Ghost League in a real browser, one tap at a time (PER-417): for persona playtests by helpers.
  sh tools/limit.sh browser -- uv run --with playwright python tools/league_play.py serve 8771 390x844 [touch]   (keeps running)
  python3 tools/league_play.py do 8771 look                      -> the screen as text (round, ore, line, dock, tip ...)
  python3 tools/league_play.py do 8771 tap '[data-dock="1"]'     -> tap an element (CSS selector); then the screen as text
  python3 tools/league_play.py do 8771 key Enter | wait 2000 | shot /path/x.png | fightlog | quit
Selectors: [data-dock=i] offer, [data-line=i] slot (0 = front), [data-sys=i] system, [data-pick=i] free pick, [data-mother=k],
#lg-reroll #lg-freeze #lg-sell #lg-buysys #lg-fight #lg-od #lg-speed #lg-skip #lg-next #lg-again #lg-back #lg-tipoff #league-go"""
import http.server, json, pathlib, sys, threading, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
LOOK = r"""() => {
  const L = window.__dlLeague, v = L.view(), out = ['VIEW ' + v + '   (mode ' + window.__dl.mode() + ')'];
  const t = (sel) => [...document.querySelectorAll(sel)].map(e => e.innerText.replace(/\s+/g, ' ').trim());
  if (v === 'dock') {
    const r = L.run(), g = L.ghost();
    out.push(`Round ${r.round} | wins ${r.wins}/10 | hearts ${r.hearts}/4 | ore ${r.ore} | mothership ${r.mother} | systems: ${r.systems.join(', ') || 'none'}`);
    out.push(`Next ghost: ${g.name} (${g.who}), round ${g.round}, ${g.wins} wins, ${g.n} ships`);
    out.push('LINE (slot 0 = front): ' + [...document.querySelectorAll('.lg-line [data-line]')].sort((a, b) => a.dataset.line - b.dataset.line).map(e => `[${e.dataset.line}] ${e.innerText.replace(/\s+/g, ' ').trim()}`).join(' | '));
    out.push('DOCK: ' + [...document.querySelectorAll('.lg-dock [data-dock]')].map(e => `[${e.dataset.dock}] ${e.innerText.replace(/\s+/g, ' ').trim()}`).join(' | '));
    const so = document.querySelector('#lg-buysys'); if (so) out.push('SYSTEM OFFER: ' + so.innerText.replace(/\s+/g, ' '));
    out.push('SYSTEMS: ' + t('.lg-systems .lg-sys').join(' | '));
    const pk = [...document.querySelectorAll('[data-pick]')]; if (pk.length) out.push('FREE PICK: ' + pk.map(e => `[${e.dataset.pick}] ${e.innerText.replace(/\s+/g, ' ')}`).join(' | '));
    out.push('INFO: ' + t('#lg-info').join(''));
    out.push('BUTTONS: ' + [...document.querySelectorAll('.lg-acts button')].map(b => b.id + (b.disabled ? ' (off)' : '') + ': ' + b.innerText.replace(/\s+/g, ' ')).join(' | '));
  } else if (v === 'fight') {
    const f = L.fightState(); out.push(`t ${f.t.toFixed(1)} s | your ships ${f.a} | their ships ${f.b} | Overdrive used ${f.od.used} left ${f.od.left.toFixed(1)} | ${f.phase}`);
    out.push('NOTE: ' + t('#lg-fnote').join('') + ' | OD button: ' + t('#lg-od').join(''));
  } else out.push(t('#lg').join('').slice(0, 900));
  const tip = document.querySelector('#lg-tip'); if (tip) out.push('GUIDE: ' + tip.innerText.replace(/\s+/g, ' '));
  return out.join('\n');
}"""


def serve(port, size, touch):
    sys.path.insert(0, str(ROOT / 'tools'))
    import dl
    from playwright.sync_api import sync_playwright
    w, h = map(int, size.split('x'))
    srv, base = dl.serve()
    q, done = [], threading.Event()

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass

        def do_POST(self):
            c = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            box = {'ev': threading.Event()}; q.append((c, box)); box['ev'].wait(60)
            out = json.dumps(box.get('out', {'error': 'timeout'})).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(out)
    api = http.server.ThreadingHTTPServer(('127.0.0.1', port), H)
    threading.Thread(target=api.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = dl.browser(p)
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, **({'has_touch': True, 'is_mobile': True} if touch else {}))
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'{base}/index.html?hold=1'); pg.wait_for_function('window.__dl && window.__dl.ready', timeout=20000)
        print(f'ready on {port}', flush=True)
        t_end = time.time() + 28 * 60
        while not done.is_set() and time.time() < t_end:
            if not q: pg.wait_for_timeout(50); continue
            c, box = q.pop(0); a = c.get('a'); arg = c.get('arg', '')
            try:
                if a == 'tap':
                    if touch: pg.tap(arg, timeout=5000)
                    else: pg.click(arg, timeout=5000)
                    pg.wait_for_timeout(250)
                elif a == 'key': pg.keyboard.press(arg); pg.wait_for_timeout(250)
                elif a == 'wait': pg.wait_for_timeout(min(20000, int(arg or 1000)))
                elif a == 'shot': pg.screenshot(path=arg)
                elif a == 'quit': done.set()
                elif a == 'js': box['out'] = {'value': pg.evaluate(arg)}
                text = pg.evaluate(LOOK) if a not in ('quit',) else 'bye'
                box.setdefault('out', {})['text'] = text
                if errs: box['out']['errors'] = errs[:5]
            except Exception as e:
                box['out'] = {'error': str(e).splitlines()[0], 'text': pg.evaluate(LOOK)}
            box['ev'].set()
        b.close()
    srv.shutdown(); api.shutdown()


def do(port, a, arg=''):
    body = json.dumps({'a': a, 'arg': arg}).encode()
    r = urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/', body, {'Content-Type': 'application/json'}), timeout=90)
    out = json.loads(r.read())
    if 'error' in out: print('ERROR:', out['error'])
    if 'value' in out: print('VALUE:', json.dumps(out['value'])[:2000])
    if out.get('errors'): print('PAGE ERRORS:', out['errors'])
    print(out.get('text', ''))


if __name__ == '__main__':
    if sys.argv[1] == 'serve': serve(int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else '1280x720', len(sys.argv) > 4)
    else: do(int(sys.argv[2]), sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else '')
