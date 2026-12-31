"""PER-341: Scrapper, wrecks, crafting, Minelayer and Flare. The Scrapper is locked until pilot rank 5 (Ace) on the choice screen;
its duel shows scrap and a Rebuild button, wrecks lie on the field, the crane and the Salvager bring scrap in; the hangar has the
crafting bench; a Wreckfield sector shows on the map; the Bulwark lays mines and the Prospector sends Flares.
The rules are tested in tests/node/factions3.mjs."""


def set_pilot(g, xp):
    g.js("xp => localStorage.setItem('deepline.pilot', JSON.stringify({v: 1, xp, runs: 0, wins: 0, heatMax: 0}))", xp)


def test_scrapper_is_locked_until_pilot_rank_5(g):
    g.open('seed=4&hold=1')
    g.js("localStorage.removeItem('deepline.mother')")
    set_pilot(g, 250)  # rank 4 (Commander)
    g.open('seed=4&hold=1')
    g.page.click('#start')
    assert g.js('window.__dl.mode()') == 'ships'
    b = g.page.locator('[data-ms=scrapper]')
    assert 'locked' in b.get_attribute('class') and 'rank 5' in b.inner_text().lower(), b.inner_text()
    b.click()
    assert g.js('window.__dl.mode()') == 'ships', 'the Scrapper stays locked at rank 4'
    g.key('7')
    assert g.js('window.__dl.mode()') == 'ships', 'the key does not skip the lock either'
    set_pilot(g, 400)  # rank 5 (Ace)
    g.open('seed=4&hold=1')
    g.page.click('#start')
    assert 'locked' not in g.page.locator('[data-ms=scrapper]').get_attribute('class')
    g.page.wait_for_timeout(700)
    g.shot('choice-scrapper')
    g.key('7')
    r = g.js('window.__dl.run()')
    assert r['mother'] == 'scrapper' and g.js('window.__dl.mode()') == 'map', r['mother']
    assert r['scrap'] == 3 and r['fleet']['salvager'] == 1, (r['scrap'], r['fleet'])
    set_pilot(g, 0)


def test_scrapper_duel_scrap_wrecks_and_rebuild(g):
    g.open('play=1&hold=1&seed=3&mother=scrapper')
    st = g.step(2)
    assert st['mother'] == 'scrapper' and st['scrap'] == 3 and st['ships']['salvager'] == 1, (st['scrap'], st['ships'])  # the start kit
    g.js('window.__dl.setScrap(0)')
    g.step(0.2)
    for k in ('salvager', 'anvil', 'longbow', 'minelayer'):
        assert g.page.locator('#b-' + k).is_visible(), k
    assert g.page.is_visible('#scrap-box') and g.page.is_visible('#b-rebuild')
    assert 'off' in g.page.locator('#b-rebuild').get_attribute('class'), 'no scrap: Rebuild is off'
    # a wreck in reach and enough scrap: the S key rebuilds it into a fighter
    g.js('window.__dl.setScrap(3)')
    g.js('window.__dl.addWreck(90, -20)')  # out of the crane's reach (70), in the rebuild's (140)
    g.step(0.3)
    f0 = g.js('window.__dl.state()')['fighters']
    assert 'off' not in g.page.locator('#b-rebuild').get_attribute('class')
    g.key('s')
    g.step(0.3)
    st = g.js('window.__dl.state()')
    assert st['scrap'] == 0 and st['fighters'] == f0 + 1 and st['wrecks'] == 0, st
    # the fleet fights: wrecks appear, the crane and the Salvager bring scrap in
    g.js('window.__dl.setOre(400)')
    g.key('z')  # first roster ship: Salvager
    g.step(60)
    st = g.js('window.__dl.state()')
    assert st['stats'].get('scrap', 0) > 0, st['stats']
    g.shot('duel-scrapper')


def test_scrapper_hangar_crafting_bench(g):
    g.open('play=1&map=1&hold=1&seed=12&mother=scrapper')
    g.js('() => { const r = window.__dl.run(); r.phase = "hangar"; r.fleet.fighter = 2; r.ore = 100; r.scrap = 8; r.alloy = 0; r.offer = ["twin","chain","salvage"]; r.offerPicked = false; r.jump = 1; }')
    g.js('() => { localStorage.setItem("deepline.save", JSON.stringify(window.__dl.run())); }')
    g.open('seed=12&mother=scrapper')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'hangar'
    g.page.click('[data-hgstep="2"]') if g.page.locator('[data-hgstep="2"]').is_visible() else None
    assert g.page.locator('[data-craft=press]').is_visible(), 'the crafting bench shows'
    assert 'off' in g.page.locator('[data-craft=plating]').get_attribute('class'), 'plating needs 4 alloy'
    for _ in range(4):
        g.page.click('[data-craft=press]')
    r = g.js('window.__dl.run()')
    assert r['scrap'] == 4 and r['alloy'] == 4 and r['ore'] == 96, (r['scrap'], r['alloy'], r['ore'])
    g.page.click('[data-craft=plating]')
    r = g.js('window.__dl.run()')
    assert r['crafted'] == ['plating'] and r['alloy'] == 0, r['crafted']
    assert 'max' in g.page.locator('[data-craft=plating]').get_attribute('class'), 'made once per run'
    g.page.wait_for_timeout(700)
    g.shot('hangar-scrapper')


def test_wreckfield_on_the_map_and_its_wrecks_in_the_duel(g):
    g.open('play=1&map=1&hold=1&seed=3&mother=scrapper')
    g.js("""() => { const r = window.__dl.run(); const n = r.map[0].find(x => x.type === 'fight'); n.trait = 'wreckfield'; localStorage.setItem('deepline.save', JSON.stringify(r)); }""")
    g.open('seed=3&mother=scrapper&hold=1')
    g.page.click('#continue')
    assert 'Wreckfield' in g.page.inner_text('#map'), 'the Wreckfield trait shows on the map'
    node = g.js("() => window.__dl.run().map[0].find(x => x.trait === 'wreckfield').id")
    g.page.click(f'[data-node="{node}"]')
    if g.js('window.__dl.mode()') == 'map':
        g.page.click(f'[data-node="{node}"]')
    assert g.js('window.__dl.mode()') == 'play'
    st = g.step(1)
    assert st['wrecks'] >= 8, st['wrecks']
    g.shot('duel-wreckfield')


def test_bulwark_lays_mines_and_prospector_sends_a_flare(g):
    g.open('play=1&hold=1&seed=3&mother=bulwark')
    g.js('window.__dl.setOre(300)')
    g.page.locator('#b-minelayer').wait_for(state='visible', timeout=5000)  # PER-357: the roster button comes with the first HUD frame (late on a busy machine)
    g.page.click('#b-minelayer')
    st = g.step(12)
    assert st['ships']['minelayer'] == 1 and st['mines'] >= 1, (st['ships'], st['mines'])
    g.shot('duel-mines')
    g.open('play=1&hold=1&seed=3&mother=prospector')
    g.js('window.__dl.setOre(300)')
    g.page.locator('#b-flare').wait_for(state='visible', timeout=5000)  # PER-357: the roster button comes with the first HUD frame (late on a busy machine)
    g.key('d')  # fourth roster ship: Flare
    st = g.step(1.5)
    assert st['flares'] == 1, st
    g.shot('duel-flare')
    st = g.step(12)
    assert st['flares'] == 0 and st['stats']['lost'] == 0, 'the Flare burns out and is no loss'
