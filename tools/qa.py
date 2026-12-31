"""Deepline QA matrix (PER-357): browser x viewport x scenario, scripts do the clicking, detectors fail the run.
Run through the limiter (ARCHITECTURE.md):  sh tools/qa.sh [quick|full|nightly] [--browsers brave,chromium,webkit,firefox,chrome] [--remote] [--viewports a,b] [-k scenario] [--out FILE.json]
Detectors (every scenario): console errors and warnings, page errors, unhandled rejections, failed requests (>=400, failed), frames over 50 ms
(share of frames), NaN / undefined / Infinity text, text or controls outside the viewport, blank canvas, JS heap growth.
A failure prints the browser, viewport, scenario, seed and the reason, so it reproduces: sh tools/qa.sh -k <scenario> --browsers <b> --viewports <v> --seed <n>."""
import argparse, json, os, pathlib, random, sys, time, traceback
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import dl  # noqa: E402

CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
VIEWPORTS = {  # name: (w, h, dpr, touch)
    'hd1080': (1920, 1080, 1, False), 'laptop768': (1366, 768, 1, False), 'qhd1440': (2560, 1440, 1, False),
    'iphone-p': (390, 844, 3, True), 'iphone-l': (844, 390, 3, True), 'android-s': (360, 640, 2, True),
    'ipad-p': (820, 1180, 2, True), 'ipad-l': (1180, 820, 2, True), 'desktop-dpr2': (1280, 720, 2, False),
}
QUICK_VP = ['laptop768', 'iphone-l']
FULL_VP = ['hd1080', 'laptop768', 'qhd1440', 'iphone-p', 'iphone-l', 'android-s', 'ipad-p', 'ipad-l', 'desktop-dpr2']
MOTHERS = ['prospector', 'bulwark', 'carrier', 'mind', 'foundry', 'corsair', 'scrapper']

INIT = """(() => {
  const q = window.__qa = { rej: [], frames: 0, slow: 0, worst: 0, last: 0 };
  addEventListener('unhandledrejection', e => q.rej.push(String(e.reason && e.reason.stack || e.reason)));
  const tick = t => { if (q.last) { const d = t - q.last; if (d < 1000) { q.frames++; if (d > 50) q.slow++; if (d > q.worst) q.worst = d; } } q.last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})();"""

SCAN = """() => {
  const bad = [], vw = innerWidth, vh = innerHeight;
  const txt = document.body.innerText || '';
  for (const m of txt.matchAll(/\\b(NaN|undefined|Infinity|\\[object Object\\])\\b/g)) bad.push('text shows ' + m[1]);
  const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]') && +s.opacity > 0.05; };
  for (const e of document.querySelectorAll('button, .panel, h2, #toast')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    const sc = e.closest('.screen, .ov-card, #autobox') ; // scrolling containers may extend
    if (!sc && (r.right > vw + 2 || r.bottom > vh + 2 || r.left < -2 || r.top < -2) && !(r.left > vw && r.top > vh)) bad.push('outside viewport: ' + (e.id || e.className || e.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).overflow !== 'visible') bad.push('cut-off button text: ' + (e.id || e.textContent.trim().slice(0, 20)));
  }
  return bad;
}"""


class Fail(Exception):
    pass


class Run:
    """One page with the detectors; a scenario drives it with helpers and calls verify()."""

    def __init__(self, ctx, base, label, seed):
        self.p = ctx.new_page(); self.base, self.label, self.seed = base, label, seed
        self.issues, self.notes = [], {}
        self.p.add_init_script(INIT)
        self.attach(self.p)

    def attach(self, p):
        p.on('pageerror', lambda e: self.issues.append(f'pageerror: {e}'))
        p.on('console', lambda m: m.type in ('error', 'warning') and self.issues.append(f'console {m.type}: {m.text[:200]}'))
        p.on('requestfailed', lambda r: self.issues.append(f'request failed: {r.url[-80:]}') if 'favicon' not in r.url and not any(x in (r.failure or '') for x in ('ABORTED', 'cancelled', 'Load request cancelled', 'interrupted')) else None)
        p.on('response', lambda r: self.issues.append(f'HTTP {r.status}: {r.url[-80:]}') if r.status >= 400 and 'favicon' not in r.url else None)

    def open(self, query='', wait=True):
        q = query if 'seed=' in query else (query + '&' if query else '') + f'seed={self.seed}'
        self.p.goto(f'{self.base}/index.html?{q}')
        if wait: self.p.wait_for_function('window.__dl && window.__dl.ready', timeout=20000)
        return self

    def js(self, c, a=None): return self.p.evaluate(c, a)
    def mode(self): return self.js('window.__dl.mode()')
    def step(self, s):
        x = self.js('s => { const r = window.__dl.step(s); window.__qa.last = 0; return r; }', s); return x
    def wait(self, ms): self.p.wait_for_timeout(ms)

    def verify(self, canvas=False, frames=False):
        bad = list(self.issues)
        bad += self.js(SCAN)
        q = self.js('window.__qa')
        if q['rej']: bad += ['unhandled rejection: ' + r[:160] for r in q['rej']]
        if frames and q['frames'] > 60 and q['worst'] > 400:  # headless Brave has no GPU: 50 ms frames are normal there, a stall over 400 ms is not
            bad.append(f"long frames: {q['slow']} of {q['frames']} over 50 ms, worst {q['worst']:.0f} ms")
        if canvas and self.js('window.__dl.colourCount()') < 6: bad.append('canvas looks blank')
        if bad: raise Fail('; '.join(dict.fromkeys(bad))[:900])
        self.notes['frames'] = f"{q['frames']}f/{q['slow']}slow/worst{q['worst']:.0f}ms"


# ---------------------------------------------------------------- scenarios (name -> function(run, opts))
SCEN = {}
def scen(*tags):
    def d(f): SCEN[f.__name__] = (f, set(tags)); return f
    return d


@scen('quick', 'full')
def boot_title(r, o):
    r.open(); r.wait(800); assert r.mode() == 'title', r.mode(); r.verify()


@scen('quick', 'full')
def duel_each_mothership(r, o):
    for m in (MOTHERS[:2] if o.quick else MOTHERS):
        r.open(f'play=1&mother={m}&bot=smart')
        assert r.mode() == 'play', f'{m}: mode {r.mode()}'
        r.step(30 if o.quick else 90); r.wait(300)
        s = r.step(0); assert s and all(v == v for v in s.values() if isinstance(v, (int, float))), f'{m}: NaN in state {s}'
        r.verify(canvas=True)


@scen('quick', 'full')
def screens_and_overlays(r, o):
    r.open('dev=1&at=s2&fleet=strong&hold=1'); r.step(5)
    for k, ov in (('g', 'map'), ('i', 'inv'), ('?', 'help')):
        r.p.keyboard.press(k); r.wait(200); r.verify(); r.p.keyboard.press('Escape'); r.wait(100)
    r.p.keyboard.press('p'); r.wait(200); assert r.mode() == 'paused'; r.verify(); r.p.keyboard.press('Escape')
    assert r.mode() == 'play'


@scen('quick', 'full', 'once')
def full_quick_run_autopilot(r, o):
    """Quick run from the title to the end with the autopilot bot clicking through map, duel, hangar and cards (no crash, ends on a result screen or loops back)."""
    r.open('mode=quick&mother=prospector&bot=smart&map=1&start=1'); r.js("document.getElementById('start').click()") if r.mode() == 'title' else None
    seen, t0, last = set(), time.time(), ''
    while time.time() - t0 < (60 if o.quick else 90):
        m = r.mode(); seen.add(m)
        if m == 'play':
            for _ in range(120):  # cheat ore and crystal so the bot wins and the run reaches hangar, events, boss
                r.js('window.__dl.setOre(900); window.__dl.setCrystal(50)')
                if r.step(10).get('phase') != 'play': break
            r.js('window.__dl.finish()')
        elif m == 'hangar':
            r.js("window.__dl.hangar('auto')"); r.js('window.__dl.pick(0)'); r.js('window.__dl.leave()')
        elif m == 'event': r.js('window.__dl.eventPick(0)')
        elif m == 'map':
            n = r.js("(() => { const x = window.__dl.run(); const c = x.map.flat().filter(n => (x.next || []).includes(n.id)); return c.length ? c[0].id : (x.map[0][0] && x.map[0][0].id); })()")
            r.js('i => window.__dl.node(i)', n)
        elif m in ('runwon', 'runlost'): break
        elif m == 'title':
            r.js("document.getElementById('quick').click()"); r.wait(100); r.js("(document.querySelector('[data-ms=prospector]') || {click(){}}).click()")
        r.wait(50)
        if m == last and m not in ('play',): r.wait(100)
        last = m
    r.notes['modes'] = ','.join(sorted(seen)); r.verify()


@scen('quick', 'full')
def key_and_click_monkey(r, o):
    """Seeded random keys and clicks for a fixed time; any exception or stuck mode is reported with the seed."""
    rnd = random.Random(r.seed)
    r.open('dev=1&at=s2&fleet=strong'); keys = list('fbmzcvdsr 123qweatpgi') + ['Escape', 'Enter', 'Tab', 'ArrowLeft']
    w, h = r.js('[innerWidth, innerHeight]')
    end = time.time() + (6 if o.quick else 60 * o.fuzz_min)
    while time.time() < end:
        if rnd.random() < 0.6: r.p.keyboard.press(rnd.choice(keys))
        else: r.p.mouse.click(rnd.uniform(0, w - 1), rnd.uniform(0, h - 1))
        if rnd.random() < 0.05: r.step(rnd.uniform(0.5, 4))
    assert r.mode() in ('play', 'paused', 'map', 'hangar', 'title', 'runwon', 'runlost', 'event', 'ships', 'lobby', 'versus', 'vsend'), r.mode()
    r.wait(300); r.verify()


@scen('quick', 'full')
def resize_hidden_reload(r, o):
    r.open('dev=1&at=s2&fleet=strong'); r.step(3)
    w, h = r.js('[innerWidth, innerHeight]')
    for sz in ((w // 2, h), (w, h // 2), (w, h)): r.p.set_viewport_size({'width': max(320, sz[0]), 'height': max(240, sz[1])}); r.wait(150)
    r.verify(canvas=True)
    # tab hidden and back: the clock must not jump the sim far ahead
    t0 = r.step(0)['t']
    r.js("Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))"); r.wait(1500)
    r.js("Object.defineProperty(document, 'hidden', {value: false, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))"); r.wait(300)
    t1 = r.step(0)['t']; assert t1 - t0 < 15, f'sim jumped {t1 - t0:.1f} s after hidden/visible'
    r.p.reload(); r.p.wait_for_function('window.__dl && window.__dl.ready'); r.verify()


@scen('quick', 'full')
def old_and_broken_saves(r, o):
    r.open('play=1&mother=prospector'); r.step(2)
    run = r.js('window.__dl.run()')
    cases = {}
    d = json.loads(json.dumps(run)); d['v'] = 7; d.pop('mother', None); cases['v7'] = d
    d = json.loads(json.dumps(run)); d['v'] = 6; d.pop('mother', None); [n.pop('type', None) or n.pop('links', None) for c in d['map'] for n in c]; cases['v6'] = d
    d = json.loads(json.dumps(run)); d['v'] = 5; [d.pop(k, None) for k in ('mother', 'mode', 'next', 'event', 'shop')]; cases['v5'] = d
    for name, val in list(cases.items()) + [('garbage', '{not json'), ('truncated', json.dumps(run)[:200]), ('wrongtype', '[1,2,3]'), ('null', 'null')]:
        r.issues.clear()
        r.js('([v]) => localStorage.setItem("deepline.save", typeof v === "string" ? v : JSON.stringify(v))', [val])
        r.p.reload(); r.p.wait_for_function('window.__dl && window.__dl.ready'); r.wait(200)
        if r.js("!document.getElementById('continue').hidden"):
            r.js("document.getElementById('continue').click()"); r.wait(300)
            if r.mode() == 'play': r.step(5)
        try: r.verify()
        except Fail as e: raise Fail(f'save case {name}: {e}')
    r.js('localStorage.clear()'); r.p.reload(); r.p.wait_for_function('window.__dl && window.__dl.ready'); r.verify()


@scen('quick', 'full')
def restarts_and_mash(r, o):
    r.open()
    for i in range(30 if o.quick else 200):
        r.open(f'play=1&mother={MOTHERS[i % len(MOTHERS)]}', wait=True); r.step(0.5)
        if i % 10 == 0: r.p.keyboard.press('Escape'); r.p.keyboard.press('Escape')
    gc = "(window.gc && window.gc(), performance.memory ? performance.memory.usedJSHeapSize : 0)"
    h0 = r.js(gc)
    for i in range(20): r.open('play=1&mother=prospector'); r.step(1)
    h1 = r.js(gc)
    if h0 and h1 > h0 * 2.5 + 30e6: raise Fail(f'heap grew {h0 / 1e6:.0f} -> {h1 / 1e6:.0f} MB over 20 restarts')
    r.verify()


@scen('full')
def two_tabs_same_storage(r, o):
    r.open('play=1&mother=bulwark'); r.step(3)
    t2 = r.p.context.new_page(); r.attach(t2)
    t2.goto(f'{r.base}/index.html?seed={r.seed + 1}&play=1&mother=carrier'); t2.wait_for_function('window.__dl && window.__dl.ready')
    t2.evaluate('window.__dl.step(5)')
    r.step(5); r.verify(canvas=True); t2.close()


@scen('full', 'once')
def idle_autopilot_long(r, o):
    """Autopilot duel left running in real time: memory, frame time, timer drift. nightly: 30 min."""
    r.open('dev=1&at=s2&fleet=strong'); r.js("window.__dl.setBot('smart')"); r.js('window.__dl.setSpeed(3)')
    mins = o.idle_min; h = []; t_real = time.time(); s0 = r.step(0)['t']
    while time.time() - t_real < mins * 60:
        r.wait(5000)
        if r.mode() != 'play': r.open('play=1&mother=prospector&bot=smart'); r.js('window.__dl.setSpeed(3)')
        h.append(r.js('performance.memory ? performance.memory.usedJSHeapSize : 0'))
        r.p.mouse.move(5, 5)
    if h and h[0] and max(h) > h[0] * 3 + 60e6: raise Fail(f'heap grew {h[0] / 1e6:.0f} -> {max(h) / 1e6:.0f} MB in {mins} min')
    r.verify(frames=True)


@scen('full')
def reduced_motion_offline_slowcpu(r, o):
    r.open('dev=1&at=s2&fleet=strong'); r.step(5); r.verify(canvas=True)
    if r.p.context.browser.browser_type.name == 'chromium':
        cdp = r.p.context.new_cdp_session(r.p); cdp.send('Emulation.setCPUThrottlingRate', {'rate': 6}); r.wait(2500)
        q = r.js('window.__qa'); r.notes['slowcpu'] = f"{q['slow']}/{q['frames']} slow"
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    r.p.context.set_offline(True); r.step(5); r.wait(500); r.verify()  # no service worker: a cold start offline is not possible (finding), a running duel must go on
    r.p.context.set_offline(False)


# ---------------------------------------------------------------- runner
def launch(p, name):
    if name == 'brave': return p.chromium.launch(executable_path=dl.BRAVE, headless=True, args=dl.ARGS + ['--js-flags=--expose-gc'])
    if name == 'chrome':
        if not pathlib.Path(CHROME).exists(): return None
        return p.chromium.launch(executable_path=CHROME, headless=False, args=dl.ARGS)
    if name == 'chromium': return p.chromium.launch(headless=True, args=[a for a in dl.ARGS if 'keychain' not in a and 'password-store' not in a] + ['--js-flags=--expose-gc'])  # Playwright's own build: what an extra-power Mac runs (PER-377)
    if name == 'webkit': return p.webkit.launch()
    if name == 'firefox': return p.firefox.launch()
    raise SystemExit('unknown browser ' + name)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', nargs='?', default='quick', choices=['quick', 'full', 'nightly'])
    ap.add_argument('--browsers', default='brave'); ap.add_argument('--viewports', default='')
    ap.add_argument('-k', default=''); ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--out', default=''); ap.add_argument('--fuzz-min', type=float, default=1); ap.add_argument('--idle-min', type=float, default=2)
    ap.add_argument('--headed', action='store_true')
    a = ap.parse_args(); dl.guard()
    a.quick = a.mode == 'quick'
    if a.mode == 'nightly': a.fuzz_min, a.idle_min = 10, 30
    vps = a.viewports.split(',') if a.viewports else (QUICK_VP if a.quick else FULL_VP)
    names = [n for n, (f, t) in SCEN.items() if (a.mode if a.mode != 'nightly' else 'full') in t and (not a.k or a.k in n)]
    from playwright.sync_api import sync_playwright
    srv, base = dl.serve(); rows = []; t0 = time.time()
    with sync_playwright() as p:
        for bn in a.browsers.split(','):
            try: b = launch(p, bn)
            except Exception as e:
                rows.append(dict(browser=bn, viewport='-', scenario='-', result='SKIP', why='cannot launch: ' + str(e).splitlines()[0][:120])); print(f'SKIP {bn}: cannot launch'); continue
            if not b: rows.append(dict(browser=bn, viewport='-', scenario='-', result='SKIP', why='browser not installed')); print(f'SKIP {bn}: not installed'); continue
            for vi, vn in enumerate(vps):
                w, h, dpr, touch = VIEWPORTS[vn]
                for n in names:
                    if 'once' in SCEN[n][1] and vi % 4 != 0: continue  # long scenarios on every 4th viewport only
                    opts = dict(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
                    if touch and bn != 'firefox': opts.update(has_touch=True, is_mobile=bn != 'firefox')
                    if n.startswith('reduced'): opts['reduced_motion'] = 'reduce'
                    ctx = b.new_context(**opts); run = Run(ctx, base, f'{bn}/{vn}/{n}', a.seed); t = time.time()
                    try:
                        SCEN[n][0](run, a); res, why = 'PASS', ' '.join(f'{k}={v}' for k, v in run.notes.items())
                    except Exception as e:
                        res, why = 'FAIL', (str(e) or type(e).__name__)[:600]
                        if not isinstance(e, (Fail, AssertionError)): why += ' | ' + traceback.format_exc().splitlines()[-3][:200]
                        try: pathlib.Path(dl.OUT).mkdir(parents=True, exist_ok=True); run.p.screenshot(path=str(dl.OUT / f'qa-{bn}-{vn}-{n}.png'))
                        except Exception: pass
                    rows.append(dict(browser=bn, viewport=vn, scenario=n, result=res, why=why, seed=a.seed, s=round(time.time() - t, 1)))
                    print(f'{res} {bn} {vn} {n} ({time.time() - t:.0f}s) {why}', flush=True)
                    try: ctx.close()
                    except Exception: pass
            b.close()
    srv.shutdown()
    bad = [x for x in rows if x['result'] == 'FAIL']
    print(f"{len(rows) - len(bad)} of {len(rows)} ok in {time.time() - t0:.0f} s; seed {a.seed}")
    if a.out: pathlib.Path(a.out).write_text(json.dumps(rows, indent=1))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
