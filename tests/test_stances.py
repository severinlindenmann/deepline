"""PER-346: fleet stances. The rules are in tests/node/stances.mjs; here the keys, the button, the bar and the live duel."""


def test_order_keys_and_buttons_set_formation_and_stance(g):
    """F11 (PER-391): four orders in one row (1 2 3 4) replace stances Q W E next to formations."""
    g.open('play=1&seed=3'); g.step(0.5); g.page.wait_for_timeout(100)   # let the HUD paint once (the one-file build raced here)
    s = g.state(); assert s['stance'] == 'aggressive' and s['formation'] == 'wall'
    assert 'on' in g.page.get_attribute('[data-order=attack]', 'class') and g.page.inner_text('#stance-now') == 'Attack'
    g.key('4'); g.step(1); s = g.state()
    assert s['stance'] == 'protective' and s['formation'] == 'wall', ('Guard', s['stance'], s['formation'])
    assert 'on' in g.page.get_attribute('[data-order=guard]', 'class') and g.page.inner_text('#stance-now') == 'Guard'
    g.key('3'); g.step(1); s = g.state()
    assert s['stance'] == 'defensive' and s['formation'] == 'ring', 'Hold is the Ring'
    g.key('2'); g.step(1); s = g.state()
    assert s['stance'] == 'aggressive' and s['formation'] == 'spear', ('Focus', s['stance'], s['formation'])
    g.page.click('[data-order=guard]'); g.step(1); s = g.state()
    assert s['stance'] == 'protective' and s['formation'] == 'wall', ('Guard from Focus', s['stance'], s['formation'])
    g.page.click('[data-order=attack]'); g.step(1); s = g.state()
    assert s['stance'] == 'aggressive' and s['formation'] == 'wall'
    n = len(g.js('window.__dl.log()')); g.key('1'); assert len(g.js('window.__dl.log()')) == n, 'the same order again sends nothing'
    for k in 'qwe':
        g.key(k)
    assert g.state()['stance'] == 'aggressive', 'Q W E no longer change the stance'
    assert g.page.query_selector('#b-stance') is None and len(g.page.query_selector_all('#formbox [data-order]')) == 4
    g.shot('orders')


def test_help_lists_the_stance_keys(g):
    g.open('play=1&seed=3')
    g.key('h')
    assert 'Orders: attack, focus, hold, guard' in g.page.inner_text('body')


def test_autopilot_picks_stances(g):
    g.open('play=1&hold=1&seed=5')
    g.key('a'); s = g.step(2)
    assert s['stance'] == 'defensive', 'at home the autopilot is Defensive'
    seen = set()
    for _ in range(90):
        seen.add(g.step(1)['stance'])
    assert 'aggressive' in seen, 'on the way out it is Aggressive'
