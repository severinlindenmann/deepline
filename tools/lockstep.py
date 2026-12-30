"""Lockstep check (PER-296): play the scenario of tests/lockstep.js in several browsers and print one line per browser.

  uv run --with playwright python tools/lockstep.py            # Brave + Playwright Chromium (+ WebKit when installed)
Prints JSON: {"<browser>": {"digest": ..., "replayOk": ..., "count": ...}}. All digests must be equal.
"""
import json, sys, os, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/Volumes/2TB_M2/Projects/playwright-browsers')  # WebKit and Firefox live here (PER-296)
import dl
from playwright.sync_api import sync_playwright

JS = """async () => {
  const m = await import('/tests/lockstep.js'); const r = m.scenario();
  let h = 2166136261; for (const c of r.samples.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return { digest: h.toString(16).padStart(8, '0'), replayOk: r.replayOk, count: r.count, duels: r.duels, first: r.samples[0], last: r.samples[r.samples.length - 1], ua: navigator.userAgent.slice(-60) };
}"""


def main():
    srv, base = dl.serve()
    out = {}
    with sync_playwright() as p:
        engines = [('brave', lambda: dl.browser(p)), ('chromium', lambda: p.chromium.launch(args=dl.ARGS))]
        for name in ('firefox', 'webkit'):
            engines.append((name, (lambda n=name: getattr(p, n).launch())))
        for name, launch in engines:
            try:
                b = launch()
            except Exception as e:
                out[name] = {'skipped': str(e).splitlines()[0][:100]}
                continue
            pg = b.new_page()
            pg.goto(base + '/index.html?hold=1&play=1')
            out[name] = pg.evaluate(JS)
            b.close()
    srv.shutdown()
    print(json.dumps(out))


main()
