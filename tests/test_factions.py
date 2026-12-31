"""PER-339: the mothership choice. Launch shows four starters (Prospector, Bulwark, Carrier, Mind) with rule, weakness and
ships; a click (or key 1-4) starts the run with that ship; the duel bar shows that mothership's own ships as small buttons;
"New run" after a run keeps the mothership; ?mother= skips the choice. The rules themselves are tested in tests/node/factions.mjs."""
UNITS_DART_BUILD = 1.0  # data.js UNITS.dart.build


def test_launch_shows_the_motherships_and_a_click_starts_that_run(g):
    g.open('seed=4&hold=1')
    g.js("localStorage.removeItem('deepline.mother')")
    g.page.click('#start')
    assert g.js('window.__dl.mode()') == 'ships'
    cards = g.page.locator('[data-ms]')
    assert cards.count() == 8
    assert [cards.nth(i).get_attribute('data-ms') for i in range(8)] == ['prospector', 'bulwark', 'carrier', 'mind', 'foundry', 'corsair', 'scrapper', 'guild']  # PER-340, PER-341: three more, locked by pilot rank
    for i in range(8):
        t = cards.nth(i).inner_text()
        assert 'Weak:' in t and len(t) > 40, t
        assert cards.nth(i).locator('.msrule').is_visible(), 'the rule text shows'
    g.shot('mothership-choice')
    g.page.click('[data-ms=carrier]')
    r = g.js('window.__dl.run()')
    assert g.js('window.__dl.mode()') == 'map', g.js('window.__dl.mode()')
    assert r['mother'] == 'carrier' and r['fleet']['swarmling'] > 0, (r['mother'], r['fleet'])
    # the duel: Swarmling batches from the main button, Dart and Mender as roster buttons, no Longbow
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0') if g.js('window.__dl.mode()') == 'map' else None
    assert g.js('window.__dl.mode()') == 'play'
    g.step(1)
    assert 'Swarm' in g.page.inner_text('#b-fighter-name'), g.page.inner_text('#b-fighter-name')
    assert g.page.locator('#b-dart').is_visible() and g.page.locator('#b-mender').is_visible() and g.page.locator('#b-longbow').count() == 0
    g.js('window.__dl.setOre(200)')
    s0 = g.js('window.__dl.state()')['ships']['dart']
    g.key('z')  # first roster ship: Dart
    g.step(UNITS_DART_BUILD + 0.5)
    st = g.js('window.__dl.state()')
    assert st['mother'] == 'carrier' and st['ships']['dart'] == s0 + 1, st['ships']
    g.key('c')  # second: Mender
    g.step(3)
    assert g.js('window.__dl.state()')['ships']['mender'] == 1
    g.shot('duel-carrier')


def test_keys_pick_a_mothership_and_esc_goes_back(g):
    g.open('seed=4&hold=1')
    g.page.click('#start')
    g.key('Escape')
    assert g.js('window.__dl.mode()') == 'title'
    g.page.click('#start')
    g.key('2')
    assert g.js('window.__dl.run().mother') == 'bulwark'
    assert g.js("localStorage.getItem('deepline.mother')") == 'bulwark', 'the last pick is remembered'


def test_address_names_the_mothership_and_each_duel_starts(g):
    for m, own in [('prospector', 'longbow'), ('bulwark', 'anvil'), ('carrier', 'dart'), ('mind', 'anvil')]:
        g.open(f'play=1&hold=1&seed=3&mother={m}')
        assert g.js('window.__dl.run().mother') == m
        assert g.js('window.__dl.mode()') == 'play', m  # play=1 goes straight into the first duel
        st = g.step(10)
        assert st['mother'] == m and st['phase'] == 'play', (m, st['phase'])
        assert g.page.locator('#b-' + own).is_visible(), (m, own)
        if m == 'bulwark':
            assert st['dome'] and st['dome'] > 0


def test_new_run_after_a_run_keeps_the_mothership(g):
    g.open('dev=1&at=won&hold=1')
    assert g.js('window.__dl.mode()') == 'runwon'
    g.js("window.__dl.run().mother = 'mind'")  # the run just won was flown with the Mind
    g.page.click('#runwon [data-again], [data-screen=runwon] [data-again]')
    assert g.js('window.__dl.mode()') == 'map', 'no choice screen after New run'
    assert g.js('window.__dl.run().mother') == 'mind'
    g.js("localStorage.removeItem('deepline.save')")
