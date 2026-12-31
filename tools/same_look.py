"""Same look check (PER-347): for many screens at desktop and phone size, record the computed style of every visible
element and a screenshot; compare two records. A pure move of CSS or code must give identical results.
Usage: uv run --with playwright --with pillow python tools/same_look.py record OUT_DIR
       uv run --with playwright --with pillow python tools/same_look.py compare BEFORE_DIR AFTER_DIR"""
import hashlib, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import dl

SCREENS = ['hold=1', 'play=1&hold=1', 'play=1&map=1&hold=1', 'dev=1&at=s1&hold=1', 'dev=1&at=boss&fleet=strong&hold=1',
           'dev=1&at=map2&hold=1', 'dev=1&at=hangar&hold=1', 'dev=1&at=hangar3&hold=1', 'dev=1&at=won&hold=1', 'dev=1&at=lost&hold=1']
SIZES = {'desk': (1280, 720, False), 'phone': (390, 844, True), 'land': (844, 390, True)}
STYLES = """() => { const out = []; for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect();
  if (!r.width && !r.height) continue; const cs = getComputedStyle(el), names = [];
  for (let i = 0; i < cs.length; i++) names.push(cs[i]);
  const s = names.sort().map(n => n + ':' + cs.getPropertyValue(n) + ';').join('');
  out.push((el.id || el.tagName) + '|' + [r.x, r.y, r.width, r.height].map(Math.round).join(',') + '|' + s); } return out; }"""


def record(out):
    from playwright.sync_api import sync_playwright
    out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    srv, base = dl.serve(); res = {}
    with sync_playwright() as p:
        b = dl.browser(p)
        for sz, (w, h, touch) in SIZES.items():
            for q in SCREENS:
                ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, **({'has_touch': True, 'is_mobile': True} if touch else {}))
                pg = ctx.new_page(); pg.goto(f'{base}/index.html?seed=3&{q}')
                pg.wait_for_function('window.__dl && window.__dl.ready', timeout=15000)
                pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(1500)  # screens fade in
                # freeze motion on both sides, so two records of the same code are equal (end state of every animation)
                pg.add_style_tag(content='*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition: none !important; caret-color: transparent !important; } canvas { visibility: hidden !important; }')  # the game canvas moves by real time: pixels compare the HTML layer only
                pg.wait_for_timeout(300)
                st = pg.evaluate(STYLES); name = f'{sz}-{q.replace("&", "_").replace("=", "-")}'
                pg.screenshot(path=str(out / f'{name}.png'))
                (out / f'{name}.styles.txt').write_text('\n'.join(st))
                res[name] = {'elements': len(st), 'styles': hashlib.sha1('\n'.join(st).encode()).hexdigest()[:12]}
                ctx.close()
        b.close()
    srv.shutdown()
    (out / 'record.json').write_text(json.dumps(res, indent=1))
    print(f'recorded {len(res)} screens in {out}')


def compare(a, b):
    from PIL import Image, ImageChops
    a, b = pathlib.Path(a), pathlib.Path(b)
    ra, rb = json.loads((a / 'record.json').read_text()), json.loads((b / 'record.json').read_text())
    bad = 0
    for k in ra:
        sa, sb = ra[k], rb.get(k)
        ia, ib = Image.open(a / f'{k}.png').convert('RGB'), Image.open(b / f'{k}.png').convert('RGB')
        box = ImageChops.difference(ia, ib).getbbox() if ia.size == ib.size else 'size'
        same = sb and sa['styles'] == sb['styles']
        if not same:
            la, lb = (a / f'{k}.styles.txt').read_text().splitlines(), (b / f'{k}.styles.txt').read_text().splitlines()
            diff = f'{len(la)} vs {len(lb)} elements'
            for x, y in zip(la, lb):
                if x != y:
                    px, py = dict(kv.split(':', 1) for kv in x.split('|')[2].split(';') if ':' in kv), dict(kv.split(':', 1) for kv in y.split('|')[2].split(';') if ':' in kv)
                    d = [f'{n}: {px.get(n)} -> {py.get(n)}' for n in sorted(set(px) | set(py)) if px.get(n) != py.get(n)]
                    diff = x.split('|')[0] + ' ' + x.split('|')[1] + ' vs ' + y.split('|')[1] + ' ' + '; '.join(d)[:300]
                    break
        print(f"{'SAME' if same else 'DIFF'} styles  {'same' if box is None else 'pixels differ ' + str(box)}  {k}" + ('' if same else '\n   ' + diff))
        bad += not same
    print(f'{len(ra) - bad} of {len(ra)} screens with identical computed styles')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(record(sys.argv[2]) if sys.argv[1] == 'record' else compare(sys.argv[2], sys.argv[3]))
