"""Final walkthrough (PER-310): play a whole run with real clicks/taps, one picture per feature.
  uv run --with playwright python tools/walkthrough.py OUTDIR
Desktop 1280x720 and phone portrait 390x844 / landscape 844x390. Prints page errors and layout problems."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'tests'))
import dl
from playwright.sync_api import sync_playwright
from test_phone import check_screen
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
srv, base = dl.serve()
problems = []
def run(tag, w, h, touch):
    with sync_playwright() as p:
        b = dl.browser(p)
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch)
        pg = ctx.new_page(); g = dl.Game(pg, base, tag); g.open('hold=1&bot=smart&seed=3')
        n = [0]
        def snap(name, check=True):
            n[0] += 1; pg.wait_for_timeout(700)
            if check:
                try: check_screen(g, w, h, name)
                except AssertionError as e: problems.append(f'{tag}: {e}')
            pg.screenshot(path=str(out / f'{tag}-{n[0]:02d}-{name}.png'))
        click = (lambda s: pg.tap(s)) if touch else (lambda s: pg.click(s))
        snap('title')
        if pg.locator('#hard').is_visible(): click('#hard'); snap('veteran-on'); click('#hard')
        pg.keyboard.press('Escape')
        click('#start'); snap('map')
        for jump in range(3):
            click('.mcol.now .node:not([disabled]) >> nth=0'); g.step(1)
            snap(f'duel{jump+1}-start')
            for bsel in ['#b-miner', '#b-fighter', '#b-fighter', '#b-fighter']:
                click(bsel); g.step(3)
            click('[data-form=spear]'); g.step(2); snap(f'duel{jump+1}-formation-spear')
            click('#b-merge'); click('#b-od'); g.step(2); snap(f'duel{jump+1}-merge-overdrive')
            click('#b-auto' if touch else '#autobox [data-auto=build]'); g.step(20); snap(f'duel{jump+1}-autopilot')
            if jump == 0 and not touch:
                pg.keyboard.press('p'); snap('pause'); pg.keyboard.press('p')
            s = g.step(420)
            if s['phase'] != 'won':
                g.js('window.__dl.finish()'); snap('run-lost'); print(tag, 'lost in duel', jump+1); return
            assert g.js('window.__dl.finish()') == 'hangar'
            snap(f'hangar{jump+1}-fleet')
            click('#hg-next'); snap(f'hangar{jump+1}-parts')
            click('#hg-next'); snap(f'hangar{jump+1}-card')
            click('[data-screen=hangar] [data-r] >> nth=0'); snap(f'map{jump+2}')
            if pg.locator('#hg-go').is_visible(): click('#hg-go')
        click('.node.boss'); g.step(1); snap('boss-start')
        s = g.step(450); snap('boss-end')
        print(tag, 'final', g.js('window.__dl.mode()'), s.get('phase'), 'errors', g.errors or 'none')
        if g.errors: problems.append(f'{tag}: errors {g.errors}')
        b.close()
run('desk', 1280, 720, False); run('portrait', 390, 844, True); run('landscape', 844, 390, True)
srv.shutdown()
print('PROBLEMS:' if problems else 'no problems'); [print(' ', x) for x in problems]
