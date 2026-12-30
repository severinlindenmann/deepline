"""Balance and replay check of the live duel sim (PER-309), headless: two autopilots with a head start for one side.
Usage: uv run --with playwright python tools/versus_sim.py [--seeds 1-10] [--late 0]"""
import argparse, json, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
import dl

ap = argparse.ArgumentParser(); ap.add_argument('--seeds', default='1-10'); ap.add_argument('--late', type=float, default=0)
a = ap.parse_args(); lo, hi = map(int, a.seeds.split('-'))
JS = """async ([lo, hi, late]) => {
  const V = await import('/src/sim/versus.js'); const out = [];
  for (let seed = lo; seed <= hi; seed++) {
    const s = V.createVersus(seed); V.command(s, 0, {type: 'auto', key: 'all'});
    while (s.phase === 'play' && s.t < 900) { if (Math.abs(s.t - late) < 1e-9 || (late === 0 && s.tick === 0)) V.command(s, 1, {type: 'auto', key: 'all'}); V.step(s); s.events.length = 0; }
    const r = V.replay(seed, s.log, s.tick);
    out.push({seed, winner: s.winner, t: +s.t.toFixed(1), hash: V.hash(s), replayOk: V.hash(r) === V.hash(s), a: V.summary(s, 0).stats, b: V.summary(s, 1).stats});
  }
  return out; }"""
with sync_playwright() as p:
    srv, base = dl.serve()
    b = dl.browser(p); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(base + '/tests/sim.html')
    res = pg.evaluate(JS, [lo, hi, a.late])
    for r in res: print(json.dumps(r))
    print('wins side0 %d side1 %d draw %d, replay ok %s' % (sum(r['winner'] == 0 for r in res), sum(r['winner'] == 1 for r in res), sum(r['winner'] == 2 for r in res), all(r['replayOk'] for r in res)))
    assert not errs, errs
