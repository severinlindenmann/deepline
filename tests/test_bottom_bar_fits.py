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
