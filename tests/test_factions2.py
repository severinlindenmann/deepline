"""PER-340: Corsair and Foundry. Both are locked behind a pilot rank (Foundry 2, Corsair 3) on the choice screen; the duel bar
shows the Corsair's Raider and Hook (the Hook needs a crystal); the Foundry shows its alloy and has a Smelter in the hangar;
a Convoy sector shows on the map and its supply ship crosses the field. The rules are tested in tests/node/factions2.mjs."""
import json

UNITS_HOOK_BUILD = 2.6  # data.js UNITS.hook.build


def set_pilot(g, xp):
    g.js("xp => localStorage.setItem('deepline.pilot', JSON.stringify({v: 1, xp, runs: 0, wins: 0, heatMax: 0}))", xp)


def test_foundry_and_corsair_are_locked_until_the_pilot_rank(g):
    g.open('seed=4&hold=1')
    g.js("localStorage.removeItem('deepline.mother')")
    set_pilot(g, 0)
    g.open('seed=4&hold=1')
    g.page.click('#start')
    assert g.js('window.__dl.mode()') == 'ships'
    for ms in ('foundry', 'corsair'):
        b = g.page.locator(f'[data-ms={ms}]')
        assert 'locked' in b.get_attribute('class') and 'rank' in b.inner_text().lower(), b.inner_text()
        b.click()
        assert g.js('window.__dl.mode()') == 'ships', f'{ms} must stay locked at rank 1'
    g.key('5')
    assert g.js('window.__dl.mode()') == 'ships', 'the key does not skip the lock either'
    g.page.wait_for_timeout(700)
    g.shot('choice-locked')
    # rank 2 (Wingman, 40 xp) opens the Foundry, rank 3 (Lancer, 120 xp) the Corsair
    set_pilot(g, 40)
    g.open('seed=4&hold=1')
    g.page.click('#start')
    assert 'locked' not in g.page.locator('[data-ms=foundry]').get_attribute('class')
    assert 'locked' in g.page.locator('[data-ms=corsair]').get_attribute('class')
    set_pilot(g, 120)
    g.open('seed=4&hold=1')
    g.page.click('#start')
    assert 'locked' not in g.page.locator('[data-ms=corsair]').get_attribute('class')
    g.page.click('[data-ms=corsair]')
    assert g.js('window.__dl.run().mother') == 'corsair' and g.js('window.__dl.mode()') == 'map'
    g.page.wait_for_timeout(700)
    g.shot('choice-open')
    set_pilot(g, 0)


def test_corsair_duel_has_raider_and_hook_and_the_hook_needs_a_crystal(g):
    g.open('play=1&hold=1&seed=3&mother=corsair')
    st = g.step(5)
    assert st['mother'] == 'corsair' and st['ships']['raider'] == 1 and st['ships']['fighter'] == 2, st['ships']
    for k in ('dart', 'raider', 'hook'):
        assert g.page.locator('#b-' + k).is_visible(), k
    g.js('window.__dl.setOre(300)')
    g.key('c')  # second roster ship: Raider
    g.step(3)
    assert g.js('window.__dl.state()')['ships']['raider'] == 2
    assert 'off' in g.page.locator('#b-hook').get_attribute('class'), 'no crystal: the Hook button is off'
    g.js('window.__dl.setCrystal(1)')
    g.step(0.2)
    assert 'off' not in g.page.locator('#b-hook').get_attribute('class'), 'with a crystal the Hook can be built'
    g.key('v')  # third roster ship: Hook
    g.step(UNITS_HOOK_BUILD + 0.5)
    st = g.js('window.__dl.state()')
    assert st['ships']['hook'] == 1 and st['crystal'] == 0, (st['ships'], st['crystal'])
    g.shot('duel-corsair')


def test_foundry_shows_alloy_and_the_hangar_has_a_smelter(g):
    g.open('play=1&map=1&hold=1&seed=12&mother=foundry')
    assert g.js('window.__dl.run().mother') == 'foundry' and g.js('window.__dl.run().alloy') == 0
    g.js('() => { const r = window.__dl.run(); r.phase = "hangar"; r.fleet = {fighter: 0, heavy: 2, elite: 0}; r.ore = 100; r.crystal = 0; r.offer = ["twin","chain","salvage"]; r.offerPicked = false; r.jump = 1; }')
    g.js('() => { localStorage.setItem("deepline.save", JSON.stringify(window.__dl.run())); }')
    g.open('seed=12&mother=foundry')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'hangar'
    assert g.page.is_visible('#hg-smelt')
    g.page.click('#hg-smelt')
    r = g.js('window.__dl.run()')
    assert r['alloy'] == 2 and r['ore'] == 94, (r['alloy'], r['ore'])
    assert 'alloy' in g.page.inner_text('#hg-res')
    assert '6 alloy' in g.page.inner_text('#hg-merge-what'), g.page.inner_text('#hg-merge-what')
    g.page.click('#hg-merge')  # 2 Mk II to a Mk III: 6 alloy, 2 in stock, 4 smelted from 12 ore
    r = g.js('window.__dl.run()')
    assert r['fleet']['elite'] == 1 and r['alloy'] == 0 and r['ore'] == 94 - 12, (r['fleet'], r['alloy'], r['ore'])
    g.page.wait_for_timeout(700)
    g.shot('hangar-foundry')


def test_foundry_duel_shows_alloy_in_the_hud(g):
    g.open('play=1&hold=1&seed=3&mother=foundry')
    g.step(1)
    assert g.page.is_visible('#alloy-box') and g.page.inner_text('#alloy') == '0'
    g.open('play=1&hold=1&seed=3&mother=prospector')
    g.step(1)
    assert not g.page.is_visible('#alloy-box'), 'only the Foundry has alloy'
    g.shot('duel-prospector-hud')


def test_convoy_sector_on_the_map_and_the_supply_ship_crosses_the_field(g):
    g.open('play=1&map=1&hold=1&seed=3&mother=prospector')
    g.js("""() => { const r = window.__dl.run(); const n = r.map[0].find(x => x.type === 'fight'); n.trait = 'convoy'; localStorage.setItem('deepline.save', JSON.stringify(r)); }""")
    g.open('seed=3&mother=prospector&hold=1')
    g.page.click('#continue')
    assert 'Convoy' in g.page.inner_text('#map'), 'the Convoy trait shows on the map'
    g.shot('map-convoy')
    node = g.js("() => window.__dl.run().map[0].find(x => x.trait === 'convoy').id")
    g.page.click(f'[data-node="{node}"]')
    if g.js('window.__dl.mode()') == 'map':
        g.page.click(f'[data-node="{node}"]')
    assert g.js('window.__dl.mode()') == 'play'
    st = g.step(95)
    assert st['convoys'] >= 1 or st['phase'] != 'play', st
    g.shot('duel-convoy')
