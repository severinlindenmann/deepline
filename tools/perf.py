"""Deepline performance check: frame gaps, work per frame (sim / HUD / draw), stutter, input delay, loading.

  uv run --with playwright python tools/perf.py [--secs 60] [--json OUT.json] [--bundle]

Plays a whole smart-bot run live (real time, speed 1 unless --speed) at desktop (1280x720, 1920x1080) and phone
(390x844 portrait, 844x390 landscape) size and prints one block per size. Stutter = frame gap over 25 ms (a missed
frame at 60 Hz is 16.7 ms; 25 ms+ is a visible hitch). Headless Brave runs without a GPU, so the numbers are
worse than a real device; compare before and after, not against 60.
"""
import argparse, json, pathlib, statistics, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import dl
from playwright.sync_api import sync_playwright

SIZES = [('desktop 1280x720', 1280, 720, 1), ('desktop 1920x1080', 1920, 1080, 1), ('phone portrait 390x844', 390, 844, 3), ('phone landscape 844x390', 844, 390, 3)]


def pct(a, p):
    a = sorted(a)
    return a[min(len(a) - 1, int(len(a) * p))] if a else 0


def drive_run(page, limit):
    """Play a whole run with real clicks: map, 3 duels, hangars, boss. The smart bot fights (speed from the query)."""
    t0 = time.time(); done = 'timeout'
    while time.time() - t0 < limit:
        m = page.evaluate('window.__dl.mode()')
        try:
            if m == 'map':
                page.click('.mcol.now .node:not([disabled]) >> nth=0', timeout=3000)
            elif m == 'hangar':
                page.keyboard.press('m'); page.keyboard.press('1'); page.wait_for_timeout(400); page.click('#hg-go', timeout=3000)
            elif m in ('runwon', 'runlost'):
                done = m; break
            elif m == 'play':
                page.evaluate('window.__dl.finish()')
        except Exception:
            pass
        page.wait_for_timeout(500)
    return done


def run_one(p, base, name, w, h, dpr, secs, query, whole=False, cpu=1):
    b = dl.browser(p)
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
    page = ctx.new_page()
    if cpu > 1:
        cdp = ctx.new_cdp_session(page); cdp.send('Emulation.setCPUThrottlingRate', {'rate': cpu})
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e) + ' | ' + str(getattr(e, 'stack', ''))[:500]))
    page.add_init_script('window.__dlPerfLog = true;')
    t0 = time.time()
    page.goto(f'{base}/index.html?{query}')
    page.wait_for_function('window.__dl && window.__dl.ready', timeout=20000)
    load = page.evaluate('() => { const n = performance.getEntriesByType("navigation")[0]; return {dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, ready: performance.now()}; }')
    # input delay: key press -> next frame drawn. Measure with a keydown timestamp and the next rAF.
    page.evaluate('window.__dl.perfLog(true)')
    end = drive_run(page, secs) if whole else (page.wait_for_timeout(secs * 1000) or 'timed')
    # input delay probe during play: event timestamp to the frame after the handler
    inp = page.evaluate('''() => new Promise(res => { const out = []; let n = 0;
      const one = () => { const t = performance.now(); document.dispatchEvent(new KeyboardEvent('keydown', {key: 'f', code: 'KeyF', bubbles: true}));
        requestAnimationFrame(() => requestAnimationFrame(() => { out.push(performance.now() - t); if (++n < 20) setTimeout(one, 120); else res(out); })); };
      one(); })''')
    log = page.evaluate('window.__dl.perfLog(true)')
    st = page.evaluate('window.__dl.state()')
    b.close()
    hitches = [(i, r[0], r[1], r[5]) for i, r in enumerate(log) if r[0] > 33 and i > 0][:25]
    gaps = [r[0] for r in log[3:]]
    work = [r[1] for r in log[3:]]
    n = max(1, len(gaps))
    res = {
        'size': name, 'secs': secs, 'frames': len(log), 'fps': round(len(log) * 1000 / max(1, sum(r[0] for r in log)), 1),
        'gap_avg': round(statistics.mean(gaps), 1) if gaps else 0, 'gap_p95': round(pct(gaps, .95), 1), 'gap_p99': round(pct(gaps, .99), 1), 'gap_max': round(max(gaps), 1) if gaps else 0,
        'stutter_over25': sum(1 for g in gaps if g > 25), 'stutter_over50': sum(1 for g in gaps if g > 50),
        'work_avg': round(statistics.mean(work), 2) if work else 0, 'work_p99': round(pct(work, .99), 2), 'work_max': round(max(work), 2) if work else 0,
        'sim_avg': round(sum(r[2] for r in log) / n, 2), 'hud_avg': round(sum(r[3] for r in log) / n, 2), 'draw_avg': round(sum(r[4] for r in log) / n, 2),
        'draw_p99': round(pct([r[4] for r in log], .99), 2), 'hud_p99': round(pct([r[3] for r in log], .99), 2), 'sim_p99': round(pct([r[2] for r in log], .99), 2),
        'input_delay_avg': round(statistics.mean(inp), 1), 'input_delay_max': round(max(inp), 1),
        'load_dcl_ms': round(load['dcl']), 'ready_ms': round(load['ready']), 'errors': errs, 'phase': st.get('phase'), 'end': end, 'hitches': hitches, 'startup_ms': [r[0] for r in log[:12]], 'draw_first_ms': log[0][4] if log else 0,
    }
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--secs', type=int, default=60)
    ap.add_argument('--query', default='play=1&bot=smart&seed=3')
    ap.add_argument('--run', action='store_true', help='play a whole run (map, 3 duels, boss) with real clicks; --secs is the time limit'); ap.add_argument('--cpu', type=int, default=1, help='CPU slow-down factor (4 to 6 is a mid-range phone)'); ap.add_argument('--json'); ap.add_argument('--only')
    a = ap.parse_args()
    srv, base = dl.serve()
    out = []
    with sync_playwright() as p:
        for name, w, h, dpr in SIZES:
            if a.only and a.only not in name:
                continue
            r = run_one(p, base, name, w, h, dpr, a.secs, a.query, a.run, a.cpu)
            out.append(r)
            print(f"{name}: {r['fps']} fps | gap avg {r['gap_avg']} p95 {r['gap_p95']} p99 {r['gap_p99']} max {r['gap_max']} ms | stutter >25ms {r['stutter_over25']}, >50ms {r['stutter_over50']} | work avg {r['work_avg']} p99 {r['work_p99']} max {r['work_max']} ms (sim {r['sim_avg']} hud {r['hud_avg']} draw {r['draw_avg']}; p99 sim {r['sim_p99']} hud {r['hud_p99']} draw {r['draw_p99']}) | input {r['input_delay_avg']}/{r['input_delay_max']} ms | load dcl {r['load_dcl_ms']} ready {r['ready_ms']} ms | errors {len(r['errors'])} | ended {r['end']}", flush=True)
            print('   first frame: gap/draw', r['startup_ms'][:3], r['draw_first_ms'], '| hitches >33ms (frame, gap, work, mode):', r['hitches'][:12], flush=True)
    if a.json:
        pathlib.Path(a.json).write_text(json.dumps(out, indent=1))


main()
