"""Live 1v1 duel end to end (PER-309): two separate browsers play one whole duel against each other over the real app
server (publish/deepline/main.py with the relay duel.py) and must end with the same result and the same fingerprint.
Usage: uv run --with playwright python tools/duel_two_browsers.py [--speed 6] [--url <live app url>] [--headed]
Without --url it builds the game (tools/bundle.py) into a temp folder and starts its own server on a free port."""
import argparse, json, os, pathlib, socket, subprocess, sys, tempfile, time
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
import dl

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = ROOT / 'publish' / 'deepline'


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def run(url=None, speed=6, headed=False, timeout=240, shots=None):
    srv = None
    if not url:
        static = tempfile.mkdtemp(prefix='duel-static-', dir='/Volumes/Scratch/Personal') if os.path.isdir('/Volumes/Scratch/Personal') else tempfile.mkdtemp()
        subprocess.run([sys.executable, str(ROOT / 'tools' / 'bundle.py'), static], check=True, capture_output=True)
        page = pathlib.Path(static, 'index.html')  # stamp a version like tools/release.py does: the game then looks for the relay
        page.write_text(page.read_text().replace('<script', '<script>window.DEEPLINE_VERSION = "duel test";</script>\n<script', 1))
        port = free_port()
        env = dict(os.environ, PORT=str(port), DATA_DIR=tempfile.mkdtemp(prefix='duel-data-'), STATIC_DIR=static)
        srv = subprocess.Popen([sys.executable, 'main.py'], cwd=APP, env=env)
        url = f'http://127.0.0.1:{port}/?mode=classic'  # PER-418: a plain address is the lean game; the live 1v1 lobby is on the classic title
        for _ in range(50):
            try: socket.create_connection(('127.0.0.1', port), 0.2).close(); break
            except OSError: time.sleep(0.1)
    try:
        with sync_playwright() as p:
            b = dl.browser(p, headed)
            pages = [b.new_context(viewport={'width': 1280, 'height': 720}).new_page() for _ in range(2)]  # two contexts = two browsers
            errs = []
            for i, pg in enumerate(pages):
                pg.on('pageerror', lambda e, i=i: errs.append(f'{i}: {e}'))
                # a live duel takes its speed only from the address (main.js: a saved speed never reaches a live duel)
                pg.goto(url + ('&' if '?' in url else '?') + f'speed={speed:g}'); pg.wait_for_function('window.__dl && window.__dl.ready && window.__dl.vsOk()', timeout=15000)
                pg.evaluate(f'window.__dl.setSpeed({speed})')
            a, c = pages
            # A opens a duel with two clicks, B sees it in the list and joins with two clicks
            a.click('#vs-go'); a.click('#vs-open'); a.wait_for_selector('#vs-room:not(:empty)')
            room = a.inner_text('#vs-room')
            c.click('#vs-go'); c.wait_for_selector(f'[data-room="{room}"]', timeout=10000); 
            if shots: c.wait_for_timeout(600); c.screenshot(path=f'{shots}/duel-lobby.png')
            c.click(f'[data-room="{room}"]')
            for pg in pages: pg.wait_for_function("window.__dl.mode() === 'versus'", timeout=10000)
            # A plays on autopilot from the start; B starts it later and also sends its fleet by a click on the field
            a.keyboard.press('a')
            c.wait_for_timeout(int(6000 / speed)); c.keyboard.press('f'); c.keyboard.press('f')
            # PER-333: in a live duel the map opens with G (time runs on, no pause) and the inventory does not open at all
            t_a = c.evaluate('window.__dl.vs().m.t'); c.keyboard.press('g'); c.wait_for_selector('#ov:not([hidden]) svg.field')
            assert c.evaluate('window.__dl.overlay()') == 'map'
            c.keyboard.press('i'); assert c.evaluate('window.__dl.overlay()') == 'map', 'no inventory in a live duel'
            c.wait_for_timeout(int(3000 / speed)); t_b = c.evaluate('window.__dl.vs().m.t')
            assert t_b > t_a, ('the live duel must not pause behind the map', t_a, t_b)
            if shots: c.screenshot(path=f'{shots}/duel-map-open.png')
            c.keyboard.press('g'); assert c.evaluate('window.__dl.overlay()') == ''
            # PER-350: P opens the settings only; the live duel keeps running behind it
            c.keyboard.press('p'); assert c.evaluate('window.__dl.pauseMenu().open') and c.evaluate('window.__dl.mode()') == 'versus', 'settings open, still a live duel'
            assert c.evaluate("document.getElementById('pm-run').hidden") and c.evaluate("document.getElementById('pm-speed-line').hidden"), 'no restart, menu or speed in a live duel'
            t_c = c.evaluate('window.__dl.vs().m.t'); c.wait_for_timeout(int(3000 / speed)); t_d = c.evaluate('window.__dl.vs().m.t')
            assert t_d > t_c, ('the live duel must not pause behind the settings', t_c, t_d)
            if shots: c.screenshot(path=f'{shots}/duel-settings-open.png')
            c.keyboard.press('Escape'); assert not c.evaluate('window.__dl.pauseMenu().open')
            c.wait_for_timeout(int(6000 / speed)); c.keyboard.press('a')
            c.wait_for_timeout(int(30000 / speed))
            box = c.locator('#screen').bounding_box(); c.mouse.click(box['x'] + box['width'] * 0.8, box['y'] + box['height'] * 0.5)
            if shots:
                c.wait_for_timeout(int(30000 / speed)); a.screenshot(path=f'{shots}/duel-left-player.png'); c.screenshot(path=f'{shots}/duel-right-player.png')
            t0 = time.time()
            while time.time() - t0 < timeout:
                v = [pg.evaluate('window.__dl.vs()') for pg in pages]
                if all(x['st']['agree'] is not None for x in v) and all(pg.evaluate('window.__dl.mode()') == 'vsend' for pg in pages): break
                time.sleep(1)
            v = [pg.evaluate('window.__dl.vs()') for pg in pages]
            texts = [(pg.inner_text('#vs-end-title'), pg.inner_text('#vs-check')) for pg in pages]
            if shots:
                pages[0].wait_for_timeout(1200)
                for i, pg in enumerate(pages): pg.screenshot(path=f'{shots}/duel-end-{"left" if i == 0 else "right"}.png')
            out = {'room': room, 'seed': v[0]['seed'], 'winner': [x['m']['winner'] for x in v], 'tick': [x['st']['endTick'] for x in v],
                   'hash': [x['st']['endHash'] for x in v], 'agree': [x['st']['agree'] for x in v], 'desync': [x['st']['desync'] for x in v],
                   'gameTime': v[0]['m']['t'], 'stallSeconds': [round(x['st']['stallTotal'], 1) for x in v], 'pingMax': [x['st']['pingMax'] for x in v], 'commands': [x['log'] for x in v], 'screens': texts, 'errors': errs}
            print(json.dumps(out))
            assert not errs, errs
            assert v[0]['m']['phase'] == 'over' and v[1]['m']['phase'] == 'over', out
            assert out['winner'][0] == out['winner'][1] and out['hash'][0] == out['hash'][1] and out['tick'][0] == out['tick'][1], out
            assert out['agree'] == [True, True] and out['desync'] == [None, None], out
            w = out['winner'][0]
            want = ['Draw', 'Draw'] if w == 2 else ['Victory', 'Defeat'] if w == 0 else ['Defeat', 'Victory']
            assert [t[0].lower() for t in texts] == [x.lower() for x in want], texts
            assert all('Same result in both browsers' in t[1] for t in texts), texts
            return out
    finally:
        if srv: srv.terminate()


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--speed', type=float, default=6); ap.add_argument('--url'); ap.add_argument('--headed', action='store_true'); ap.add_argument('--shots')
    a = ap.parse_args()
    r = run(a.url, a.speed, a.headed, shots=a.shots)
    print('OK: both browsers played the same duel to the end:', ['left wins', 'right wins', 'draw'][r['winner'][0]], 'at', r['gameTime'], 's, fingerprint', r['hash'][0])
