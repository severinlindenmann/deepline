"""Screenshots of every screen (desktop + phone) into a folder: python tools/ui_shots.py OUTDIR [tag]  (PER-299)"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import dl
from playwright.sync_api import sync_playwright
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); tag = sys.argv[2] if len(sys.argv) > 2 else 'x'
SHOTS = [('title', ''), ('map', 'dev=1&at=map2&fleet=auto'), ('hangar', 'dev=1&at=hangar&fleet=auto'), ('hud', 'play=1&bot=smart&seed=3'),
         ('won', 'dev=1&at=won&fleet=auto'), ('lost', 'dev=1&at=lost&fleet=auto')]
srv, base = dl.serve()
with sync_playwright() as p:
    b = dl.browser(p)
    for dev, (w, h) in (('desk', (1280, 720)), ('phone', (844, 390)), ('portrait', (390, 844))):
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=dev != 'desk')
        for name, q in SHOTS:
            g = dl.Game(ctx.new_page(), base, name); g.open(q)
            g.js("() => { const d = document.getElementById('dev'); if (d) d.style.display = 'none'; }")
            if name == 'hud': g.js('t => window.__dl.step(t)', 50)
            g.page.wait_for_timeout(900)
            g.page.screenshot(path=str(out / f'{name}-{dev}-{tag}.png')); print(name, dev, g.errors or 'ok'); g.page.close()
    b.close()
srv.shutdown()
