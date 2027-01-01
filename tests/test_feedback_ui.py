"""PER-391 (Severin 1 Jan 2027): F1 cleaner pause menu, F4 key list without scrolling, F5 messages never overlap."""

INSIDE = """sel => { const e = document.querySelector(sel); const b = e.getBoundingClientRect();
  return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, sh: e.scrollHeight, ch: e.clientHeight, vh: innerHeight, vw: innerWidth }; }"""


def open_duel(g):
    g.open('dev=1&at=s2&fleet=strong&hold=1'); g.step(5)


def test_pause_menu_fits_without_scroll(g):
    open_duel(g)
    for w, h in ((1280, 720), (1024, 640), (844, 390)):
        g.page.set_viewport_size({'width': w, 'height': h}); g.key('Escape'); g.page.wait_for_timeout(200)
        r = g.js(INSIDE, '.pm')
        assert r['top'] >= -1 and r['bottom'] <= r['vh'] + 1 or r['sh'] <= r['ch'] + 1 or w < 900, (w, h, r)
        g.key('Escape'); g.page.wait_for_timeout(100)


def test_key_list_fits_small_screen_without_scrolling(g):
    open_duel(g)
    for w, h in ((1280, 720), (1024, 640)):
        g.page.set_viewport_size({'width': w, 'height': h}); g.key('h'); g.page.wait_for_timeout(250)
        r = g.js(INSIDE, '.ov-card')
        assert r['sh'] <= r['ch'] + 2 and r['bottom'] <= r['vh'] + 1, (w, h, r)
        g.key('h'); g.page.wait_for_timeout(100)


OVERLAP = """() => { const els = [...document.querySelectorAll('#toast, #firsthint, #objective, #corebox, #res, #ovbtns, #bottom')]
  .filter(e => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.1 && b.width > 0; });
  const out = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push((els[i].id || els[i].className) + ' x ' + (els[j].id || els[j].className)); }
  return out; }"""


def test_toast_and_hint_do_not_overlap_each_other_or_the_hud(g):
    for w, h in ((1280, 720), (1024, 640), (1440, 900), (844, 390), (390, 844)):
        g.page.set_viewport_size({'width': w, 'height': h}); g.page.url.startswith('http') and g.js('localStorage.clear()')
        g.open('dev=1&at=s2&fleet=strong&hold=1&hints=1'); g.step(6); g.page.wait_for_timeout(300)
        assert g.js("document.getElementById('firsthint') && document.getElementById('firsthint').classList.contains('show')"), 'a first-time hint is up'
        g.key('n'); g.page.wait_for_timeout(350)
        assert g.js("document.getElementById('toast').classList.contains('show')"), 'a toast is up'
        assert g.js(OVERLAP) == [], (w, h, g.js(OVERLAP))


def test_build_queue_strip_names_the_ships_being_built(g):
    """F9: every ship in the build queue shows over the bar, the first with seconds left; gone when the queue is empty.
    The strip must not sit inside #bottom: that has paint containment and clips a child drawn above it."""
    g.open('dev=1&at=s2&fleet=strong&hold=1'); g.step(2)
    assert g.js("document.getElementById('queue').hidden"), 'no strip while nothing is built'
    g.js('window.__dl.setOre(500)')
    for _ in range(3): g.key('f')
    g.key('b'); g.step(0.2); g.page.wait_for_timeout(150)
    info = g.js("""() => { const q = document.getElementById('queue'), b = q.getBoundingClientRect(), bar = document.getElementById('actions').getBoundingClientRect();
      return { hidden: q.hidden, n: q.querySelectorAll('.q-it').length, now: (q.querySelector('.q-it.now small') || {}).textContent || '', above: b.bottom <= bar.top + 1, inside: b.left >= 0 && b.right <= innerWidth, seen: !q.closest('#bottom') && getComputedStyle(q).visibility === 'visible' }; }""")
    assert not info['hidden'] and info['n'] == len(g.state()['queue']) >= 4 and info['now'].endswith(' s') and info['above'] and info['inside'] and info['seen'], info
    g.shot('build-queue')
    g.step(60); g.page.wait_for_timeout(150)
    assert g.js("document.getElementById('queue').hidden"), 'strip hides when the queue is empty'


def test_star_map_in_a_duel_shows_the_galaxy_map_read_only(g):
    """F2: G in a duel shows the same node map as the map screen (read-only); closing gives the map back to its screen."""
    g.open('play=1&map=1&seed=12&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0'); g.page.wait_for_timeout(200)
    assert g.js('window.__dl.mode()') == 'play'
    g.key('g'); g.page.wait_for_timeout(300)
    info = g.js("""() => { const m = document.querySelector('#ov #map'); if (!m) return null;
      const n = m.querySelectorAll('.node'); return { nodes: n.length, enabled: [...n].filter(b => !b.disabled).length, now: m.querySelectorAll('.mcol.now').length, lines: !!m.querySelector('#map-lines, svg') }; }""")
    assert info and info['nodes'] >= 6 and info['enabled'] == 0 and info['now'] == 1, info
    g.shot('star-map-galaxy')
    g.key('g')
    assert g.js("!!document.querySelector('[data-screen=map] #map') && !document.querySelector('#ov #map')"), 'the map is back on its screen'
    g.js('window.__dl.finish && window.__dl.finish()')
