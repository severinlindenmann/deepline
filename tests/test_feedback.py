"""End-to-end tests from Severin's feedback round (PER-290, 30 Dec 2026): quiet HUD, combat rules, ship levels,
mothership parts and salvage. Sound is in test_sound.py, dev mode and old saves in test_devmode.py (split in PER-347)."""


def test_hud_does_not_rewrite_itself_when_nothing_changes(g):
    # The bottom menu flickered: the HUD rebuilt its boxes 12 times a second. Now it changes only what changed.
    g.open('play=1&seed=3&hold=1')
    g.step(1)
    n = g.js('''() => new Promise(done => {
        let n = 0; const mo = new MutationObserver(l => { n += l.length; });
        mo.observe(document.getElementById('bottom'), { childList: true, subtree: true, characterData: true });
        setTimeout(() => { mo.disconnect(); done(n); }, 1200);
    })''')
    assert n == 0, f'{n} changes in the bottom menu while the game stood still'
    panel = g.js("getComputedStyle(document.querySelector('#actions')).backdropFilter")
    assert panel in ('none', ''), 'no blur behind the panels over the live canvas'


def test_recall_brings_miners_home_and_fighters_keep_fighting(g):
    # Severin, 30 Dec: recall is for the miners; fighters stay in the fight.
    g.open('dev=1&at=s2&fleet=auto&seed=4&hold=1')
    assert g.js('window.__dl.mode()') == 'play'
    g.step(6)
    g.cmd(type='order', x=420, y=180)
    g.step(2)
    g.js("window.__dl.damage('miner', 0.6)")
    g.key('r')
    s = g.state()
    assert s['recall'] is True and s['order']['mode'] == 'move', s['order']
    g.step(6)
    us = g.js('window.__dl.units()')
    mo = next(u for u in us if u['kind'] == 'mother')
    miners = [u for u in us if u['kind'] == 'miner']
    ships = [u for u in us if u['kind'] in ('fighter', 'heavy', 'elite')]
    assert miners and all(abs(u['x'] - mo['x']) < 60 and abs(u['y'] - mo['y']) < 60 for u in miners), f'miners are home: {miners}'
    assert all(u['hp'] == 18 for u in miners), f'miners are repaired in the field: {miners}'
    assert sum(1 for u in ships if u['x'] > mo['x'] + 150) >= len(ships) * 0.7, f'fighters stayed out: {ships}'
    assert 'work' in g.page.inner_text('#recall-what').lower()
    g.shot('recall-miners')
    ore = g.state()['stats']['ore']
    g.key('r')
    assert g.state()['recall'] is False
    s = g.step(12)
    assert s['stats']['ore'] > ore, 'miners went back to work'


def test_fighters_do_not_chase_far_on_a_move_order(g):
    # A move order: ships go where they are sent and fight only what comes close on the way.
    g.open('dev=1&at=s1&fleet=strong&seed=5&hold=1')
    g.step(0.2)
    g.cmd(type='order', x=200, y=300)
    g.step(5)
    us = g.js('window.__dl.units()')
    ships = [u for u in us if u['side'] == 0 and u['kind'] in ('fighter', 'heavy', 'elite')]
    near = [u for u in ships if abs(u['x'] - 200) < 90 and abs(u['y'] - 300) < 90]
    assert len(near) >= len(ships) * 0.7, f'most ships went to the point: {len(near)} of {len(ships)}'
    g.cmd(type='order', x=520, y=180); g.step(9); g.page.wait_for_timeout(400)
    g.shot('fight-mk')


def test_ship_levels_are_shown_as_mk(g):
    g.open('dev=1&at=hangar&fleet=auto&seed=2&hold=1')
    assert g.js('window.__dl.mode()') == 'hangar'
    txt = g.page.inner_text('#hg-fleet')
    assert 'Mk I' in txt and 'Swarmer' in txt, txt  # PER-322: a Mk II is named by its branch (the default is Swarmer)
    assert 'Mk III' in g.page.inner_text('#fleet-mk')


def test_mothership_module_is_fitted_with_ore_and_changes_the_duel(g):
    g.open('dev=1&at=hangar&fleet=none&seed=2&hold=1')
    r = g.js('window.__dl.run()')
    ore0 = r['ore']
    assert r['modules'] == [] and g.page.locator('.mslot').count() == 3
    g.page.click('[data-part=hull]')
    r = g.js('window.__dl.run()')
    assert r['modules'] == ['hull'] and r['ship']['hull'] == 2 and r['ore'] < ore0, r
    assert g.page.locator('[data-part=hull].max').count() == 1 and g.page.locator('.mslot:not(.empty)').count() == 1
    g.shot('hangar-parts')
    g.key('3'); g.key('1'); g.page.click('#hg-go')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    assert g.js('window.__dl.mode()') == 'play'
    hp = next(u['hp'] for u in g.js('window.__dl.units()') if u['kind'] == 'mother')
    assert hp >= 420 * 1.5 - 1, f'hull upgrade gives the mothership more hit points: {hp}'


def test_won_sector_gives_salvage_ore_for_the_hangar(g):
    g.open('play=1&seed=13&bot=smart&hold=1')  # seed 13 (PER-346: seed 12 now loses to the real retreat)
    s = g.step(420)
    assert s['phase'] == 'won'
    left = s['ore']
    g.js('window.__dl.finish()')
    r = g.js('window.__dl.run()')
    assert r['ore'] == left + r['salvage'] and r['salvage'] > 0
    assert 'salvage' in g.page.inner_text('#hg-stats').lower()
