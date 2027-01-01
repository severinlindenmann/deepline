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
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); g = dl.Game(pg, base, tag); g.open('hold=1&bot=smart&seed=3')
        n = [0]
        def snap(name, check=True):
            n[0] += 1; pg.wait_for_timeout(700)
            if check:
                try: check_screen(g, w, h, name)
                except AssertionError as e:
                    if not touch:  # the 30 px size rule is for fingers; on a desktop only "sideways" and "wider" count (PER-327)
                        e = AssertionError(str([x for x in eval(str(e).split(': ', 1)[1]) if 'too small' not in x]) if 'too small' in str(e) else str(e))
                        if str(e) == '[]': return pg.screenshot(path=str(out / f'{tag}-{n[0]:02d}-{name}.png'))
                    problems.append(f'{tag}: {e}')
            pg.screenshot(path=str(out / f'{tag}-{n[0]:02d}-{name}.png'))
        click = (lambda s: pg.tap(s)) if touch else (lambda s: pg.click(s))
        snap('title')
        if pg.locator('#hard').is_visible(): click('#hard'); snap('veteran-on'); click('#hard')
        pg.keyboard.press('Escape')
        click('#start'); snap('ships')          # PER-339: the mothership choice
        click('[data-ms=prospector]'); snap('map')
        for jump in range(3):
            click('.mcol.now .node:not([disabled]) >> nth=0'); snap(f'map{jump+1}-card')   # PER-349: first click shows the planet card
            if g.js('window.__dl.mode()') == 'map': click('.mcol.now .node.peek')
            g.step(1); snap(f'duel{jump+1}-start')
            for bsel in ['#b-miner', '#b-fighter', '#b-fighter', '#b-fighter']:
                click(bsel); g.step(3)
            click('[data-form=spear]'); g.step(2); snap(f'duel{jump+1}-formation-spear')
            click('#b-merge'); click('#b-od'); g.step(2); snap(f'duel{jump+1}-merge-overdrive')
            click('#b-auto' if touch else '#autobox [data-auto=build]'); g.step(20); snap(f'duel{jump+1}-autopilot')
            if jump == 0:
                if not touch:
                    pg.keyboard.press('g'); snap('starmap', False); pg.keyboard.press('Escape')
                    pg.keyboard.press('i'); snap('inventory', False); pg.keyboard.press('Escape')
                    pg.keyboard.press('h'); snap('keys', False); pg.keyboard.press('Escape')
                    pg.keyboard.press('p'); snap('pause', False); pg.keyboard.press('p')
                else:
                    click('#b-pause'); snap('pause', False); click('#resume')
            s = g.step(420)
            if s['phase'] != 'won':
                g.js('window.__dl.finish()'); snap('run-lost'); print(tag, 'lost in duel', jump+1, '(scripted clicks are weak; boss and end screens follow in dev mode)')
                g.open('dev=1&at=boss&fleet=strong&hold=1&seed=3'); pg.wait_for_timeout(500); break
            assert g.js('window.__dl.finish()') == 'hangar'
            snap(f'hangar{jump+1}')
            click('[data-screen=hangar] [data-r] >> nth=0'); snap(f'hangar{jump+1}-card-taken')
            if pg.locator('#hg-go').is_visible(): click('#hg-go')
            mode = g.js('window.__dl.mode()'); snap(f'after-hangar{jump+1}-{mode}')
            if mode != 'map': print(tag, 'after hangar', mode); pg.keyboard.press('Escape')
        if g.js('window.__dl.mode()') == 'map':
            click('.node.boss'); snap('boss-card')
            if g.js('window.__dl.mode()') == 'map': click('.node.boss.peek')
        g.step(1); snap('boss-start')
        s = g.step(450); g.js('window.__dl.finish()'); pg.wait_for_timeout(1200); snap('run-end')
        print(tag, 'final', g.js('window.__dl.mode()'), s.get('phase'), 'errors', g.errors or 'none')
        if g.errors: problems.append(f'{tag}: errors {g.errors}')
        b.close()
run('desk', 1280, 720, False); run('portrait', 390, 844, True); run('landscape', 844, 390, True)
srv.shutdown()
print('PROBLEMS:' if problems else 'no problems'); [print(' ', x) for x in problems]
