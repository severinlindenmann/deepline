"""PER-345: every key hint is a real key. One key list (src/ui/keys.js) feeds the key handler, the caps on the buttons
and the help overlay; these tests check that what a cap says is what the key does, on every screen, and that a touch
device shows no caps."""

# kbd elements that are on the page and visible, as [(data-kbd id or '', text, container hint)]
VISIBLE_CAPS = """() => [...document.querySelectorAll('kbd')].filter(e => {
  const c = getComputedStyle(e), b = e.getBoundingClientRect();
  return c.display !== 'none' && c.visibility !== 'hidden' && b.width > 0 && b.height > 0 && !e.closest('[hidden]') && !e.closest('#dev');
}).map(e => ({ id: e.dataset.kbd || '', text: e.textContent.trim(), in: (e.closest('.node') ? 'node' : e.closest('.card') ? 'card' : e.closest('.up') ? 'up' : e.closest('.keylist') ? 'help' : '') }))"""


def caps(g):
    return g.js(VISIBLE_CAPS)


def check_caps(g, label, must=()):
    """Every visible cap shows the real binding; the ids in `must` are all there."""
    seen = caps(g)
    ids = set()
    for c in seen:
        if c['id']:
            ids.add(c['id'])
            want = g.js('(id) => window.__dl.cap(id)', c['id'])
            assert c['text'] == want, f'{label}: cap {c["id"]} says {c["text"]!r}, binding is {want!r}'
    miss = [m for m in must if m not in ids]
    assert not miss, f'{label}: no cap for {miss}; visible {sorted(ids)}'
    for n, c in enumerate([c for c in seen if c['in'] == 'node']):
        assert c['text'] == g.js('(i) => window.__dl.cap("node" + i)', n + 1), f'{label}: node cap {c}'
    for n, c in enumerate([c for c in seen if c['in'] == 'card']):
        assert c['text'] == g.js('(i) => window.__dl.cap("card" + i)', n + 1), f'{label}: card cap {c}'
    for n, c in enumerate([c for c in seen if c['in'] == 'up']):
        assert c['text'] == g.js('(i) => window.__dl.cap("upg" + i)', n + 1), f'{label}: upgrade cap {c}'
    return seen


DUEL_BUTTONS = ['fighter', 'miner', 'merge', 'recall', 'od', 'form1', 'form2', 'form3', 'form4', 'auto', 'starmap', 'inv', 'help']


def test_key_list_has_no_clashes(g):
    g.open('hold=1')
    rows = g.js('window.__dl.keyRows()')
    # two actions on one key may only live on screens that never show together
    groups = {'duel': {'duel', 'ov', 'all'}, 'hangar': {'hangar', 'all'}, 'map': {'map', 'all'}, 'title': {'title', 'all'}, 'end': {'end', 'all'}, 'pause': {'pause', 'all'}, 'menu': {'menu', 'all'}}
    for screen, scopes in groups.items():
        used = {}
        for r in rows:
            if r['scope'] not in scopes: continue
            # overlay keys (1-9 upgrades) only act while the inventory is open; in a duel they are the formations on purpose
            if screen == 'duel' and r['scope'] == 'ov' and r['id'].startswith('upg'): continue
            if screen == 'hangar' and r['id'].startswith('step'): continue   # steps 1-3 take the number keys until the card step, where they take cards
            assert r['key'] not in used, f'{screen}: key {r["key"]!r} is both {used.get(r["key"])} and {r["id"]}'
            used[r['key']] = r['id']


def test_caps_on_title_and_help_keys(g):
    g.open('hold=1')
    check_caps(g, 'title', ['launch', 'music', 'sound', 'help'])
    g.shot('title')
    g.key('?')
    assert g.js('window.__dl.overlay()') == 'help'
    g.page.wait_for_timeout(600)
    g.shot('help-title')
    g.key('Escape')
    assert g.js('window.__dl.overlay()') == ''
    g.key('h')
    assert g.js('window.__dl.overlay()') == 'help'
    g.key('h')
    assert g.js('window.__dl.overlay()') == ''


def test_help_lists_every_key_of_the_list(g):
    g.open('play=1&map=1&seed=12&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    g.key('h')
    assert g.js('window.__dl.overlay()') == 'help'
    shown = {(c['text']) for c in caps(g) if c['in'] == 'help'}
    want = g.js("""() => { const out = new Set();
      for (const r of window.__dl.helpRows()) for (const x of r.rows) for (const c of x.caps) out.add(c); return [...out]; }""")
    assert set(want) <= shown, (want, shown)
    for must in ['F', 'B', 'M', 'R', 'A', 'Space', 'G', 'I', 'P', 'N', 'J', 'Y', 'X', 'H', 'Enter']:
        assert must in shown, f'help misses {must}: {sorted(shown)}'
    g.page.wait_for_timeout(600)
    g.shot('help-duel')
    g.key('Escape')
    assert g.js('window.__dl.overlay()') == ''


def test_duel_caps_and_keys_do_what_they_say(g):
    g.open('play=1&map=1&seed=12&hold=1')
    seen = check_caps(g, 'map')
    assert sum(c['in'] == 'node' for c in seen) == g.js("document.querySelectorAll('.mcol.now .node:not([disabled])').length"), 'every sector you can pick shows its key'
    g.shot('map')
    g.key('1')
    assert g.js('window.__dl.mode()') == 'play'
    check_caps(g, 'duel', DUEL_BUTTONS)
    g.shot('duel')
    g.js('window.__dl.setOre(400)')
    n0 = g.state()['fighters']
    g.key('f'); g.step(4)
    assert g.state()['fighters'] == n0 + 1, 'F builds a fighter'
    m0 = g.state()['miners']
    g.key('b'); g.step(4)
    assert g.state()['miners'] == m0 + 1, 'B builds a miner'
    g.key('1'); g.key('2'); g.key('3')
    assert any(c.get('type') == 'formation' for c in g.js('window.__dl.log()')), 'number keys set a formation'
    g.key('a')
    assert any(c.get('type') == 'auto' for c in g.js('window.__dl.log()')), 'A is autopilot'
    g.key('Space')
    assert any(c.get('type') == 'overdrive' for c in g.js('window.__dl.log()')) or g.state()['overdrive'] is not None
    g.key('g')
    assert g.js('window.__dl.overlay()') == 'map'
    check_caps(g, 'star map overlay', ['close'])
    g.page.wait_for_timeout(600)
    g.shot('overlay-map')
    g.key('g'); g.key('i')
    assert g.js('window.__dl.overlay()') == 'inv'
    check_caps(g, 'inventory', ['close'])
    assert any(c['in'] == 'up' for c in caps(g))
    g.page.wait_for_timeout(600)
    g.shot('overlay-inventory')
    g.key('Escape')
    assert g.js('window.__dl.overlay()') == ''
    g.key('p')
    assert g.js('window.__dl.mode()') == 'paused'
    check_caps(g, 'paused', ['pause'])
    g.page.wait_for_timeout(400)
    g.shot('paused')
    g.key('p')
    assert g.js('window.__dl.mode()') == 'play'


def test_hangar_caps_and_keys(g):
    g.open('dev=1&at=hangar&fleet=auto&seed=2&hold=1')
    g.page.wait_for_timeout(700)
    g.js('window.__dl.hangarStep(1)')
    check_caps(g, 'hangar fleet', ['hgmerge', 'hgbuild', 'hgauto'])
    g.shot('hangar-fleet')
    g.js('window.__dl.hangarStep(3)')
    seen = check_caps(g, 'hangar card')
    assert any(c['in'] == 'card' for c in seen), 'cards show their number'
    g.key('1')
    g.page.wait_for_timeout(500)
    check_caps(g, 'hangar picked', ['next'])
    g.shot('hangar-card')
    g.key('Enter')
    assert g.js('window.__dl.mode()') == 'map', 'Enter leaves the hangar'


def test_end_screen_caps(g):
    g.open('dev=1&at=won&fleet=auto&seed=2&hold=1')
    assert g.js('window.__dl.mode()') == 'runwon'
    check_caps(g, 'run won', ['again'])
    g.shot('run-won')
    g.open('dev=1&at=lost&fleet=auto&seed=2&hold=1')
    assert g.js('window.__dl.mode()') == 'runlost'
    check_caps(g, 'run lost', ['again'])
    g.shot('run-lost')


def test_caps_follow_a_rebind(g):
    g.open('play=1&map=1&seed=12&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    g.js('window.__dl.setOre(400)')
    g.js("window.__dl.rebind('fighter', 'k')")
    assert g.page.inner_text('#b-fighter kbd') == 'K'
    n0 = g.state()['fighters']
    g.key('f'); g.step(4)
    assert g.state()['fighters'] == n0, 'old key does nothing after a rebind'
    g.key('k'); g.step(4)
    assert g.state()['fighters'] == n0 + 1, 'new key builds a fighter'
    g.key('h')
    assert any(c['text'] == 'K' for c in caps(g) if c['in'] == 'help'), 'help shows the new key'
    check_caps(g, 'rebound', ['fighter'])


def test_phone_shows_no_key_caps(g):
    g.open('play=1&map=1&seed=12&hold=1')
    assert g.js("document.body.classList.contains('touch')")
    assert caps(g) == [], caps(g)
    assert not g.page.is_visible('#b-help-top')
    g.page.tap('.mcol.now .node:not([disabled]) >> nth=0')
    assert caps(g) == [], caps(g)
    assert not g.page.is_visible('#b-help')
test_phone_shows_no_key_caps.viewport = {'width': 390, 'height': 844}
test_phone_shows_no_key_caps.touch = True
