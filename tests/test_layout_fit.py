"""PER-358: the duel command bar and the map header fit every desktop and phone size (the bar was cut off at 1280x720,
the Music/Sound buttons covered the hive pressure on a phone held sideways)."""

FIT = """() => { const bad = [], w = innerWidth;
  for (const e of document.querySelectorAll('#actions .act, #actions .fm, #actions #b-od, #autobox button')) {
    const c = getComputedStyle(e), b = e.getBoundingClientRect();
    if (c.display === 'none' || !b.width || e.closest('[hidden]')) continue;
    if (b.left < -1 || b.right > w + 1) bad.push((e.id || e.textContent.trim()) + ' ' + Math.round(b.left) + '..' + Math.round(b.right));
  }
  return bad; }"""


def test_command_bar_fits_desktop_sizes(g):
    g.open('play=1&bot=smart&seed=3'); g.step(5)
    for w, h in ((1024, 640), (1280, 720), (1366, 768), (1440, 900), (1920, 1080)):
        g.page.set_viewport_size({'width': w, 'height': h}); g.page.wait_for_timeout(150)
        assert g.js(FIT) == [], f'{w}x{h}: {g.js(FIT)}'


def test_map_pressure_not_under_top_buttons_on_phone(g):
    g.page.set_viewport_size({'width': 844, 'height': 390})
    g.open('dev=1&at=map2&fleet=auto'); g.page.wait_for_timeout(300)
    hit = g.js("""() => { const p = document.getElementById('pressure-n').getBoundingClientRect();
      for (const e of document.querySelectorAll('button')) { const c = getComputedStyle(e), b = e.getBoundingClientRect();
        if (c.display === 'none' || c.visibility === 'hidden' || !b.width || e.closest('[hidden]') ) continue;
        if (!e.closest('#sound-top')) continue;
        if (b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top) return e.id || e.textContent.trim(); }
      return ''; }""")
    assert hit == '', f'pressure number covered by {hit}'
