"""Deepline dev tool: balance runs, end-to-end tests and screenshots in headless Brave (Playwright).

Run from the deepline folder:
  uv run --with playwright python tools/dl.py sim [--bot smart|passive|rush] [--seeds 1-20] [--max 600]
  uv run --with playwright python tools/dl.py e2e [-k name] [--headed] [--bundle]
  uv run --with playwright python tools/dl.py shot OUT.png [--w 1280 --h 720] [--query "seed=3&bot=smart"] [--at 45]
  uv run --with playwright python tools/dl.py serve [--port 8000]

No node is needed: Playwright for Python brings its own driver, the browser is the installed Brave.
"""
import re, urllib.parse, argparse, functools, http.server, importlib.util, json, os, pathlib, socketserver, sys, threading, time, traceback

ROOT = pathlib.Path(__file__).resolve().parent.parent
BRAVE = os.environ.get('DL_BROWSER', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser')
OUT = pathlib.Path(os.environ.get('DL_OUT') or ('/Volumes/Scratch/Personal/deepline' if sys.platform == 'darwin' else str(ROOT / 'tmp' / 'out')))  # PER-377: no /Volumes on an extra-power Mac
ARGS = ['--use-mock-keychain', '--password-store=basic', '--disable-gpu-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--window-size=1280,800']


def guard():
    """PER-360: browsers only start through tools/limit.sh (it sets DL_LIMIT_ACTIVE). DL_ALLOW_UNLIMITED=1 only for a person at the keyboard."""
    if os.environ.get('DL_LIMIT_ACTIVE') != '1' and os.environ.get('DL_ALLOW_UNLIMITED') != '1':
        sys.exit('Start browsers through the limiter: sh tools/limit.sh e2e -- <command>  (PER-360, ARCHITECTURE.md)')


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def serve(port=0):
    h = functools.partial(Quiet, directory=str(ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    socketserver.TCPServer.request_queue_size = 128  # default 5 dropped module loads (ERR_SOCKET_NOT_CONNECTED, 30 Dec)
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', port), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{srv.server_address[1]}'


def browser(p, headed=False):
    guard()
    eng = os.environ.get('DL_ENGINE', 'chromium')  # PER-377: chromium | firefox | webkit; on Linux (an extra-power Mac) Playwright's own build
    if eng == 'chromium' and os.path.exists(BRAVE):
        return p.chromium.launch(executable_path=BRAVE, headless=not headed, args=ARGS)
    return getattr(p, eng).launch(headless=not headed, **({'args': [x for x in ARGS if 'keychain' not in x and 'password-store' not in x]} if eng == 'chromium' else {}))


def local_only(fn):
    """Mark a test that needs this Mac (real Brave, WebKit next to it, the publish app): skipped on a Linux extra-power Mac (PER-377)."""
    fn.local_only = True
    return fn


class Game:
    """What a test gets: a page with the game, and short helpers around window.__dl (see src/main.js)."""

    PAGE = 'index.html'

    def __init__(self, page, base, name):
        self.page, self.base, self.name, self.errors = page, base, name, []
        page.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))
        page.on('console', lambda m: m.type == 'error' and self.errors.append(f'console: {m.text}'))

    def open(self, query='', wait_ready=True):
        # PER-310: tests never run on a random seed (a random one made first-trip timings flaky); ask for another with seed=N
        if 'seed=' not in query: query = (query + '&' if query else '') + 'seed=3'
        # PER-320: the older tests are written for the old 3-column act; the new map has its own tests (tests/test_map.py)
        if 'mode=' not in query: query += '&mode=classic'
        self.page.goto(f'{self.base}/{Game.PAGE}?{query}')
        if wait_ready:
            try:
                self.page.wait_for_function('window.__dl && window.__dl.ready', timeout=8000)
            except Exception:
                # Now and then headless Brave stalls on a module load from the local test server (seen 30 Dec,
                # the page stays on the plain HTML). One reload fixes it; a real boot error still fails below.
                print('  note: first load stalled, reloaded once', flush=True)
                self.page.reload()
                self.page.wait_for_function('window.__dl && window.__dl.ready', timeout=15000)
        return self

    def js(self, code, arg=None):
        return self.page.evaluate(code, arg)

    def state(self):
        return self.js('window.__dl.state()')

    def step(self, seconds):
        """Advance the simulation by game seconds right now (no waiting)."""
        return self.js('s => window.__dl.step(s)', seconds)

    def cmd(self, **c):
        return self.js('c => window.__dl.cmd(c)', c)

    def key(self, k):
        self.page.keyboard.press(k)

    def click_world(self, x, y):
        """Click on a world point (640x360 world pixels)."""
        p = self.js('([x, y]) => window.__dl.worldToScreen(x, y)', [x, y])
        self.page.mouse.click(p['x'], p['y'])

    def shot(self, label):
        OUT.mkdir(parents=True, exist_ok=True)
        f = OUT / f'{self.name}-{label}.png'
        self.page.screenshot(path=str(f))
        return f

    def canvas_colours(self):
        """How many different colours the game canvas shows (a blank or broken canvas shows very few)."""
        return self.js('window.__dl.colourCount()')


def cmd_sim(a):
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    with sync_playwright() as p:
        b = browser(p)
        pg = b.new_page()
        pg.goto(f'{base}/tests/sim.html?bot={a.bot}&seeds={a.seeds}&max={a.max}&level={a.level}&run={int(a.run)}&ai={a.ai}&net={a.net}')
        pg.wait_for_function('window.__result', timeout=300000)
        r = pg.evaluate('window.__result')
        b.close()
    srv.shutdown()
    if a.json:
        print(json.dumps(r))
    else:
        if r.get('mode') == 'run':
            print(f"run bot {r['bot']}: won {r['won']} of {r['of']}, average run time {r['avgWinTime']} game s, {r['ms']} ms")
            for x in r['runs']:
                print(f"  seed {x['seed']:>3} {x['phase']:<5} jump={x['jump']} t={x['t']:>6} lost={x['lost']:>3} cards={x['cards']} ai={x.get('ai','')} wishes={x.get('wishes','')} | {x['history']} | fleet {x.get('fleets','')}")
            return 0
        print(f"bot {r['bot']}: won {r['won']} of {r['of']}, average win time {r['avgWinTime']} s, {r['ms']} ms")
        for x in r['runs']:
            print(f"  seed {x['seed']:>3} {x['phase']:<5} t={x['t']:>6} mother={x['motherHp']:>4} core={x['coreHp']:>4} "
                  f"lost={x['lost']:>3} kills={x['kills']:>3} merged={x['merged']:>2} elites={x['elites']} crystal={x['crystal']}")
    return 0


def cmd_formations(a):
    """Wall, Spear and Ring in three situations (PER-318): the same fleet, the same enemy, once per formation."""
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    with sync_playwright() as p:
        b = browser(p)
        pg = b.new_page()
        pg.goto(f'{base}/tests/blank.html')
        r = pg.evaluate(f"(async () => {{ const S = await import('/src/sim/situations.js'); return S.table({a.seeds}); }})()")
        b.close()
    srv.shutdown()
    if a.json:
        print(json.dumps(r))
        return 0
    print(f"{'situation':<10} {'formation':<8} {'hp lost':>8} {'seconds':>8} {'won':>4} {'cost':>6}")
    for kind, row in r.items():
        for f in ('wall', 'spear', 'ring'):
            x = row[f]
            print(f"{kind:<10} {f:<8} {x['lostHp']:>8} {x['t']:>8} {x['won']:>4} {x['cost']:>6}{'   <- best' if row['best'] == f else ''}")
    return 0


def cmd_personas(a):
    """Persona x scenario matrix over whole runs (PER-332) and the dominant-strategy report."""
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    with sync_playwright() as p:
        b = browser(p)
        pg = b.new_page()
        pg.goto(f'{base}/tests/personas.html?personas={a.personas}&scenarios={a.scenarios}&seeds={a.seeds}&net={a.net}&rows={int(bool(a.out))}&tweak={urllib.parse.quote(a.tweak)}', wait_until='commit')
        pg.wait_for_function('window.__result', timeout=1800000)
        r = pg.evaluate('window.__result')
        b.close()
    srv.shutdown()
    if a.out:
        pathlib.Path(a.out).write_text(json.dumps(r))
    if a.json:
        print(json.dumps({k: v for k, v in r.items() if k != 'rows'}))
        return 0
    sc = r['scenarios']
    print(f"{len(r['personas'])} personas x {len(sc)} scenarios x seeds {r['seeds'][0]}-{r['seeds'][1]}, {r['ms'] / 1000:.0f} s")
    print(f"{'persona':<16}" + ''.join(f'{s[:9]:>10}' for s in sc) + f"{'ALL':>8}{'>70%':>6}{'win min':>9}{'clicks':>8}{'ore':>7}")
    for p in r['personas']:
        row = r['personas'][p]
        print(f'{p:<16}' + ''.join(f"{round(r['cells'][p + '|' + s]['rate'] * 100):>9}%" for s in sc)
              + f"{round(row['rate'] * 100):>7}%{row['above70']:>4}/{row['scenarios']}{(row['winT'] or 0) // 60:>6}:{(row['winT'] or 0) % 60:02d}{row['clicks']:>8}{row['spent']:>7}")
    dom = [p for p, x in r['personas'].items() if x['above70'] >= max(1, x['scenarios'] * 0.75) and x['rate'] > 0.7 and x['clicks'] > 0]
    print('DOMINANT (wins above 70 % overall and in 3 of 4 scenarios, without adapting):', ', '.join(dom) or 'none')
    return 0


TIMES = ROOT / 'tmp' / 'e2e-times.json'   # seconds per test from the last runs (not in git), so shards get equal work
PLAN = ROOT / 'tmp' / 'e2e-plan.json'


def save_times(took, shard):
    f = TIMES.with_name(f"e2e-times-{shard.split('/')[0]}.json") if shard else TIMES
    f.parent.mkdir(exist_ok=True)
    old = json.loads(f.read_text()) if f.exists() and not shard else {}
    f.write_text(json.dumps({**old, **took}, indent=0, sort_keys=True))


def e2e_parallel(a):
    """--jobs N: N child processes, each with its own server and browser, each runs every N-th test."""
    import subprocess
    guard()
    a.jobs = max(1, min(a.jobs, int(os.environ.get('DL_BRAVE_MAX', a.jobs))))  # PER-360: at most DL_BRAVE_MAX browsers
    if a.bundle:
        subprocess.run([sys.executable, str(ROOT / 'tools' / 'bundle.py'), str(ROOT / 'dist')], check=True)
    t0 = time.time()
    # longest tests first, each to the shard with the least work so far (tests never seen count 2 s)
    names = []
    for f in sorted((ROOT / 'tests').glob('test_*.py')):
        names += [f'{f.stem}.{m}' for m in re.findall(r'^def (test_\w+)', f.read_text(), re.M) if not a.k or a.k in m]
    times = json.loads(TIMES.read_text()) if TIMES.exists() else {}
    load, plan = [0.0] * a.jobs, {}
    for n in sorted(names, key=lambda n: -times.get(n, 2)):
        j = load.index(min(load)); plan[n] = j; load[j] += times.get(n, 2)
    PLAN.parent.mkdir(exist_ok=True); PLAN.write_text(json.dumps(plan))
    for i in range(a.jobs):
        TIMES.with_name(f'e2e-times-{i}.json').unlink(missing_ok=True)
    procs = []
    for i in range(a.jobs):
        cmd = [sys.executable, str(pathlib.Path(__file__)), 'e2e', '--shard', f'{i}/{a.jobs}'] + (['-k', a.k] if a.k else []) + (['--bundle'] if a.bundle else []) + (['-v'] if a.verbose else [])
        procs.append(subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True))
    total = passed = 0
    bad = 0
    for pr in procs:
        out = pr.communicate()[0]
        for line in out.splitlines():
            if line.startswith('FAIL') or line.startswith('     ') or line.startswith('PASS') and a.verbose:
                print(line)
            if ' of ' in line and ' passed in ' in line:
                x, y = line.split(' of ')[0], line.split(' of ')[1].split()[0]
                passed += int(x); total += int(y)
        bad += pr.returncode != 0
    PLAN.unlink(missing_ok=True)
    merged = json.loads(TIMES.read_text()) if TIMES.exists() else {}
    for i in range(a.jobs):
        f = TIMES.with_name(f'e2e-times-{i}.json')
        if f.exists():
            merged.update(json.loads(f.read_text())); f.unlink()
    TIMES.write_text(json.dumps(merged, indent=0, sort_keys=True))
    print(f'{passed} of {total} passed in {time.time() - t0:.1f} s ({a.jobs} parallel browsers)')
    return 1 if bad or passed != total else 0


def e2e_remote(a):
    """--remote N (PER-377): N shards, each an extra-power run, all at once; extra-power puts each on the least busy Mac (a waiting run counts as load), so both Macs
    get work, and runs a shard here if no Mac answers. The plan travels in an env var (tmp/ is not copied). Output of the shards is merged like --jobs."""
    import subprocess
    from concurrent.futures import ThreadPoolExecutor
    ep = os.environ.get('DL_EXTRA_POWER', '/Volumes/2TB_M2/Personal/.agents/skills/extra-power/extra-power')
    pw = os.environ.get('DL_REMOTE_PLAYWRIGHT', 'playwright==1.64.1')  # the version whose browsers are installed on the Macs
    t0 = time.time()
    names = []
    for f in sorted((ROOT / 'tests').glob('test_*.py')):
        names += [f'{f.stem}.{m}' for m in re.findall(r'^def (test_\w+)', f.read_text(), re.M) if not a.k or a.k in m]
    times = json.loads(TIMES.read_text()) if TIMES.exists() else {}
    load, plan = [0.0] * a.remote, {}
    for n in sorted(names, key=lambda n: -times.get(n, 2)):
        j = load.index(min(load)); plan[n] = j; load[j] += times.get(n, 2)
    engines = [e for e in (a.engines or os.environ.get('DL_ENGINE', 'chromium')).split(',') if e]  # PER-377: the QA matrix = the suite once per Playwright engine (chromium, firefox, webkit)
    def one(job):
        eng, i = job
        cmd = ['bash', ep, 'run', '--name', f'dl-e2e-{eng}-{i}', '--ref', f'Deepline e2e {eng} shard {i}/{a.remote}', '--', 'env', 'DL_LIMIT_ACTIVE=1', f'DL_ENGINE={eng}', 'DL_PLAN=' + json.dumps(plan),
               'uv', 'run', '--quiet', '--with', pw, 'python', 'tools/dl.py', 'e2e', '--shard', f'{i}/{a.remote}', '-v'] + (['-k', a.k] if a.k else []) + (['--bundle'] if a.bundle else [])
        env = dict(os.environ)
        if eng == 'firefox' and os.environ.get('DL_FIREFOX_SKIP', 'extra-power-battlepad.nb.severin.io'):  # PER-377: Firefox is installed on alcmb0004 only (1 Jan 2027: asked Management to add it on battlepad); extra-power skips the names in PICK_SKIP
            env['PICK_SKIP'] = os.environ.get('DL_FIREFOX_SKIP', 'extra-power-battlepad.nb.severin.io')
        for attempt in range(3):  # a Mac may switch off or restart mid-run (battlepad did, 1 Jan 2027): a shard that dies without its summary line runs again, and extra-power picks a Mac that answers
            r = subprocess.run(cmd, capture_output=True, text=True, cwd=str(ROOT), env=env)
            out = r.stdout + r.stderr
            if ' passed in ' in out or attempt == 2: break
            print(f'[{eng}] shard {i} died without a result (attempt {attempt + 1}): running it again', flush=True)
        return eng, r.returncode, out
    jobs = [(e, i) for e in engines for i in range(a.remote)]
    with ThreadPoolExecutor(len(jobs)) as ex:
        results = list(ex.map(one, jobs))
    total = passed = bad = 0
    took = {}
    per = {}
    for eng, rc, out in results:
        bad += rc != 0
        for line in out.splitlines():
            m = re.match(r'PASS (\S+) \(([\d.]+) s\)', line)
            if m and eng == engines[0]: took[m.group(1)] = float(m.group(2))
            if line.startswith('FAIL') or line.startswith('     ') or 'Traceback' in line:
                print(f'[{eng}] {line}')
            if ' of ' in line and ' passed in ' in line:
                x, y = line.split(' of ')[0], line.split(' of ')[1].split()[0]
                passed += int(x); total += int(y)
                q = per.setdefault(eng, [0, 0]); q[0] += int(x); q[1] += int(y)
        if rc != 0 and not any(' passed in ' in l for l in out.splitlines()):
            print(f'[{eng}] shard died: ' + ' | '.join(out.strip().splitlines()[-3:]))
    if len(engines) > 1:
        for eng, (x, y) in per.items(): print(f'MATRIX {eng}: {x} of {y} passed')
    if took:
        TIMES.parent.mkdir(exist_ok=True)
        TIMES.write_text(json.dumps({**times, **took}, indent=0, sort_keys=True))
    print(f'{passed} of {total} passed in {time.time() - t0:.1f} s ({a.remote} shards on extra power)')
    return 1 if bad or passed != total else 0


def cmd_e2e(a):
    if a.remote and not a.shard:
        return e2e_remote(a)  # the parent only starts the shards on the Macs
    from playwright.sync_api import sync_playwright
    if a.bundle:
        import subprocess
        if not a.shard:  # a shard child gets the build its parent made
            subprocess.run([sys.executable, str(ROOT / 'tools' / 'bundle.py'), str(ROOT / 'dist')], check=True)
        Game.PAGE = 'dist/index.html'
    if a.remote and not a.shard:
        return e2e_remote(a)
    if a.jobs > 1 and not a.shard:
        return e2e_parallel(a)
    tests = []
    for f in sorted((ROOT / 'tests').glob('test_*.py')):
        spec = importlib.util.spec_from_file_location(f.stem, f)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        for n in dir(mod):
            if n.startswith('test_') and (not a.k or a.k in n or a.k in f.stem):
                if getattr(getattr(mod, n), 'local_only', False) and sys.platform != 'darwin': continue
                if os.environ.get('DL_ENGINE', 'chromium') in getattr(getattr(mod, n), 'skip_engines', ()): continue
                tests.append((f.stem, n, getattr(mod, n)))
    if a.shard:  # 'i/n': this process's part of the suite (PER-347): the plan of e2e_parallel, else every n-th test
        i, n_ = map(int, a.shard.split('/'))
        plan = json.loads(os.environ['DL_PLAN']) if os.environ.get('DL_PLAN') else json.loads(PLAN.read_text()) if PLAN.exists() else {}
        tests = [t for k, t in enumerate(tests) if plan.get(f'{t[0]}.{t[1]}', k % n_) == i]
    took = {}
    srv, base = serve()
    fails = 0
    t0 = time.time()
    with sync_playwright() as p:
        b = browser(p, a.headed)
        for mod, n, fn in tests:
            size = getattr(fn, 'viewport', {'width': 1280, 'height': 720})
            ctx = b.new_context(viewport=size, device_scale_factor=1, **({'has_touch': True, 'is_mobile': True} if getattr(fn, 'touch', False) else {}))
            g = Game(ctx.new_page(), base, n)
            t = time.time()
            try:
                fn(g)
                if g.errors:
                    raise AssertionError('browser errors: ' + ' | '.join(g.errors[:5]))
                took[f'{mod}.{n}'] = round(time.time() - t, 2)
                print(f'PASS {mod}.{n} ({took[f"{mod}.{n}"]:.1f} s)')
            except Exception as e:
                fails += 1
                f = g.shot('FAILED')
                print(f'FAIL {mod}.{n}: {e}\n     screenshot: {f}')
                if a.verbose:
                    traceback.print_exc()
            ctx.close()
        b.close()
    srv.shutdown()
    save_times(took, a.shard)
    print(f'{len(tests) - fails} of {len(tests)} passed in {time.time() - t0:.1f} s')
    return 1 if fails else 0


def cmd_shot(a):
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    with sync_playwright() as p:
        b = browser(p)
        ctx = b.new_context(viewport={'width': a.w, 'height': a.h}, device_scale_factor=a.scale)
        g = Game(ctx.new_page(), base, 'shot')
        g.open(a.query)
        if a.at:
            g.js('t => window.__dl.step(t)', a.at)
        if a.js:
            g.js(a.js)
        g.page.wait_for_timeout(a.wait)
        g.page.screenshot(path=a.out)
        print('saved', a.out, '| errors:', g.errors or 'none')
        b.close()
    srv.shutdown()
    return 1 if g.errors else 0


def cmd_sheet(a):
    """Write the whole sprite sheet (all frames, after the boot warm-up) as a PNG, plus a count of frames per group."""
    import base64
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    with sync_playwright() as p:
        b = browser(p)
        g = Game(b.new_context(viewport={'width': 1280, 'height': 720}).new_page(), base, 'sheet')
        g.open('hold=1')
        r = g.js("""import('/src/render/sheet.js').then(s => { const st = s.sheetStats(); const c = document.createElement('canvas'); c.width = st.w; c.height = st.used + 2; c.getContext('2d').drawImage(s.sheet.canvas, 0, 0); return { png: c.toDataURL('image/png'), st }; })""")
        open(a.out, 'wb').write(base64.b64decode(r['png'].split(',')[1]))
        print('saved', a.out, r['st'], '| errors:', g.errors or 'none')
        b.close()
    srv.shutdown()
    return 1 if g.errors else 0


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd', required=True)
    s = sp.add_parser('sim'); s.add_argument('--bot', default='smart'); s.add_argument('--seeds', default='1-20')
    s.add_argument('--max', type=int, default=600); s.add_argument('--level', type=int, default=1); s.add_argument('--json', action='store_true'); s.add_argument('--ai', type=int, default=0, help='AI chip level the bot buys (whole runs)'); s.add_argument('--net', default='on', help='outposts: on (drill), relay, off'); s.add_argument('--run', action='store_true', help='whole runs (map, 3 duels, boss) instead of one duel')
    f = sp.add_parser('formations'); f.add_argument('--seeds', type=int, default=6); f.add_argument('--json', action='store_true')
    q = sp.add_parser('personas'); q.add_argument('--personas', default='main', help='comma list, main (all but ablations) or all'); q.add_argument('--scenarios', default='main'); q.add_argument('--seeds', default='1-10'); q.add_argument('--net', default='on'); q.add_argument('--tweak', default='', help='numbers of data.js to set for this run, e.g. ECON.minerStep=10;UNITS.fighter.cost=30'); q.add_argument('--json', action='store_true'); q.add_argument('--out', help='write the full result with every run as JSON')
    e = sp.add_parser('e2e'); e.add_argument('-k'); e.add_argument('--headed', action='store_true'); e.add_argument('-v', '--verbose', action='store_true'); e.add_argument('--bundle', action='store_true', help='test the one-file build in dist/'); e.add_argument('--jobs', type=int, default=1, help='run the suite in N parallel browsers (PER-347)'); e.add_argument('--shard', help='i/n: run only every n-th test (used by --jobs)'); e.add_argument('--engines', help='with --remote: comma list of chromium,firefox,webkit (the QA matrix); default chromium'); e.add_argument('--remote', type=int, default=0, help='N shards on the extra-power Macs at once, merged (PER-377)')
    h = sp.add_parser('sheet'); h.add_argument('out')
    h = sp.add_parser('shot'); h.add_argument('out'); h.add_argument('--w', type=int, default=1280); h.add_argument('--h', type=int, default=720)
    h.add_argument('--scale', type=float, default=1); h.add_argument('--query', default='')
    h.add_argument('--at', type=float, default=0); h.add_argument('--js'); h.add_argument('--wait', type=int, default=600)
    v = sp.add_parser('serve'); v.add_argument('--port', type=int, default=8000)
    a = ap.parse_args()
    if a.cmd == 'serve':
        srv, base = serve(a.port)
        print('serving', base)
        threading.Event().wait()
    sys.exit({'sim': cmd_sim, 'personas': cmd_personas, 'formations': cmd_formations, 'e2e': cmd_e2e, 'shot': cmd_shot, 'sheet': cmd_sheet}[a.cmd](a))


if __name__ == '__main__':
    main()
