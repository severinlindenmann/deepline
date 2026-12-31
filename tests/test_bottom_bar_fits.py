"""PER-357 (QA bug B1): the bottom command bar must fit the window. In Safari/WebKit at 1366 wide it was 1514 px wide and cut off on both sides
(a flex item with min-width auto). Every button of the bar must lie inside the viewport and inside the bar, at common desktop widths."""

CHECK = """() => { const vw = innerWidth, bar = document.getElementById('actions').getBoundingClientRect(), bad = [];
  if (bar.left < -1 || bar.right > vw + 1) bad.push('bar ' + Math.round(bar.left) + '..' + Math.round(bar.right) + ' of ' + vw);
  for (const e of document.querySelectorAll('#actions button')) { const r = e.getBoundingClientRect(); if (r.width < 2) continue;
    if (r.left < bar.left - 2 || r.right > bar.right + 2 || r.left < -1 || r.right > vw + 1) bad.push((e.id || e.className) + ' ' + Math.round(r.left) + '..' + Math.round(r.right)); }
  return bad; }"""


def test_bottom_bar_fits_at_desktop_widths(g):
    for w in (1100, 1280, 1366, 1440, 1600, 1920):
        g.page.set_viewport_size({'width': w, 'height': 768})
        g.open('dev=1&at=s2&fleet=strong&hold=1'); g.page.wait_for_timeout(150)
        bad = g.js(CHECK)
        assert not bad, f'{w}px: {bad}'


def test_top_buttons_fit_on_tablets(g):
    """QA bug B3: on an iPad in portrait (820 wide) the Map / Inventory / Keys / Pause buttons ran off the right edge."""
    for w, h in ((820, 1180), (768, 1024), (1024, 768), (1180, 820), (900, 600)):
        g.page.set_viewport_size({'width': w, 'height': h})
        g.open('dev=1&at=s2&fleet=strong&hold=1'); g.page.wait_for_timeout(150)
        bad = g.js("() => { const vw = innerWidth, out = []; for (const e of document.querySelectorAll('#top .panel, #top button, #corebox')) { const r = e.getBoundingClientRect(); if (r.width > 2 && (r.right > vw + 1 || r.left < -1)) out.push((e.id || e.className) + ' ' + Math.round(r.left) + '..' + Math.round(r.right)); } return out; }")
        assert not bad, f'{w}x{h}: {bad}'


def test_bottom_bar_buttons_do_not_overlap(g):
    """QA bug B4: on an iPad in portrait the Ring button and Auto OFF were drawn on top of each other."""
    for w, h in ((820, 1180), (1024, 768), (1100, 700), (1280, 720), (1366, 768)):
        g.page.set_viewport_size({'width': w, 'height': h})
        g.open('dev=1&at=s2&fleet=strong&hold=1'); g.page.wait_for_timeout(150)
        bad = g.js("""() => { const bs = [...document.querySelectorAll('#actions button')].filter(e => e.getBoundingClientRect().width > 2 && getComputedStyle(e).visibility !== 'hidden'), out = [];
          const hid = e => { const g = e.closest('#g-fighters, #g-miners'); return g && g.scrollWidth > g.clientWidth && e.getBoundingClientRect().right > g.getBoundingClientRect().right; };
          for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { if (bs[i].contains(bs[j]) || bs[j].contains(bs[i]) || hid(bs[i]) || hid(bs[j])) continue;
            const a = bs[i].getBoundingClientRect(), b = bs[j].getBoundingClientRect(), ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 3 && oy > 3) out.push((bs[i].id || bs[i].textContent.trim().slice(0, 10)) + ' x ' + (bs[j].id || bs[j].textContent.trim().slice(0, 10))); } return out; }""")
        assert not bad, f'{w}x{h}: {bad}'
