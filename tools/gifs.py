"""Record animated GIFs of play for the README: uv run --with playwright --with pillow python tools/gifs.py OUTDIR
Frames come from headless Brave (live bot play, screenshots every ~110 ms), GIFs are put together with Pillow."""
import io, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import dl
from PIL import Image

CLIPS = {
    # name: (query, game seconds to skip first, frames, wait ms between frames)
    'duel1': ('play=1&bot=smart&seed=3&speed=2', 8, 60, 90),
    'duel-mid': ('play=1&bot=smart&seed=3&speed=2', 50, 60, 90),
    'boss': ('dev=1&at=boss&fleet=strong&bot=smart&speed=2', 0, 60, 90),
}

def record(base, p, name, query, skip, n, wait, out, w=960, h=540):
    b = dl.browser(p)
    ctx = b.new_context(viewport={'width': w, 'height': h})
    g = dl.Game(ctx.new_page(), base, name)
    g.open(query)
    if skip: g.js('t => window.__dl.step(t)', skip)
    frames = []
    for _ in range(n):
        g.page.wait_for_timeout(wait)
        im = Image.open(io.BytesIO(g.page.screenshot())).convert('RGB')
        frames.append(im.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
    b.close()
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=wait + 40, loop=0, optimize=True)
    print(name, out, pathlib.Path(out).stat().st_size // 1024, 'KB', 'errors:', g.errors or 'none')

if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    outdir = pathlib.Path(sys.argv[1]); outdir.mkdir(parents=True, exist_ok=True)
    only = sys.argv[2:] or list(CLIPS)
    srv, base = dl.serve()
    with sync_playwright() as p:
        for k in only:
            q, s, n, w = CLIPS[k]
            record(base, p, k, q, s, n, w, outdir / f'{k}.gif')
    srv.shutdown()
