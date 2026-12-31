"""Draw the ship and hive sprites big on a dark plate: uv run --with playwright python tools/sprite_zoom.py out.png [scale]
Used to judge sprite changes (PER-315). Left to right: friend ships, then hive."""
import base64, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from dl import serve, browser, Game
from playwright.sync_api import sync_playwright

JS = """async (scale) => {
  const m = await import('/src/render/sprites.js'); const sh = await import('/src/render/sheet.js'); const fc = (f) => f ? sh.frameCanvas(f, 1) : null; const K = (await import('/src/render/palette.js')).K;
  const rows = [['fighter','heavy','elite','miner','mother'], ['drone','brute','harvester','spine','core'], ['aegis','splitter','raider','mite','mortar'], ['boss','boss2']];
  const items = rows.map(r => r.map(k => { try { return [k, fc(k === 'core' ? m.sprite('core','0') : k === 'boss' || k === 'boss2' ? m.sprite(k,'0') : m.sprite(k,'base'))]; } catch (e) { return [k, null]; } }));
  let W = 0, H = 12;
  const rh = items.map(r => Math.max(...r.map(([k, c]) => c ? c.height : 0)) * scale + 24);
  items.forEach((r, i) => { W = Math.max(W, r.reduce((a, [k, c]) => a + (c ? c.width * scale : 0) + 30, 20)); });
  H = rh.reduce((a, b) => a + b, 10);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = K.void; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
  let y = 10;
  items.forEach((r, i) => { let x = 20; r.forEach(([k, s]) => { if (s) { g.drawImage(s, x, y, s.width * scale, s.height * scale); x += s.width * scale + 30; } }); y += rh[i]; });
  return c.toDataURL('image/png');
}"""

def main():
    out = sys.argv[1]; scale = int(sys.argv[2]) if len(sys.argv) > 2 else 6
    srv, base = serve()
    with sync_playwright() as p:
        b = browser(p)
        g = Game(b.new_context(viewport={'width': 1280, 'height': 720}).new_page(), base, 'zoom')
        g.open('hold=1')
        r = g.js(JS, scale)
        open(out, 'wb').write(base64.b64decode(r.split(',')[1]))
        print('saved', out, '| errors:', g.errors or 'none')
        b.close()
    srv.shutdown()
main()
