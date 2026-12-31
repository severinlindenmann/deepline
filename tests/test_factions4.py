"""PER-342: the Guild. It is locked until pilot rank 6 (Captain) on the choice screen (eight motherships, key 8); the map shows the price of every
sector for the Guild; its duel has a Hauler button and an outpost cache the Hauler empties; the hangar has the market (sell ore, buy a ship, hire a squad).
The rules are tested in tests/node/factions4.mjs."""


def set_pilot(g, xp):
    g.js("xp => localStorage.setItem('deepline.pilot', JSON.stringify({v: 1, xp, runs: 0, wins: 0, heatMax: 0}))", xp)


def test_guild_is_locked_until_pilot_rank_6_and_all_eight_fit(g):
    g.open('seed=4&hold=1')
    g.js("localStorage.removeItem('deepline.mother')")
    set_pilot(g, 400)  # rank 5 (Ace)
    g.open('seed=4&hold=1')
    g.page.click('#start')
    assert g.js('window.__dl.mode()') == 'ships'
    assert g.page.locator('[data-ms]').count() == 8
    b = g.page.locator('[data-ms=guild]')
    assert 'locked' in b.get_attribute('class') and 'rank 6' in b.inner_text().lower(), b.inner_text()
    b.click()
    assert g.js('window.__dl.mode()') == 'ships', 'the Guild stays locked at rank 5'
    g.key('8')
    assert g.js('window.__dl.mode()') == 'ships', 'the key does not skip the lock either'
    set_pilot(g, 600)  # rank 6 (Captain): all eight are open
    g.open('seed=4&hold=1')
    g.page.click('#start')
    assert g.page.locator('[data-ms].locked').count() == 0
    g.page.wait_for_timeout(700)
    g.shot('choice-eight')
    g.key('8')
    r = g.js('window.__dl.run()')
    assert r['mother'] == 'guild' and g.js('window.__dl.mode()') == 'map', r['mother']
    assert r['credits'] == 30 and r['fleet']['hauler'] == 1, (r['credits'], r['fleet'])
    set_pilot(g, 0)


def test_the_map_shows_the_price_of_every_sector_for_the_guild(g):
    def to_map(mother):
        g.open(f'play=1&map=1&hold=1&seed=7&mode=full&mother={mother}')
        g.js("() => { localStorage.setItem('deepline.save', JSON.stringify(window.__dl.run())); }")
        g.open(f'seed=7&mother={mother}&hold=1')
        g.page.click('#continue')
        assert g.js('window.__dl.mode()') == 'map'
    to_map('guild')
    tags = g.page.locator('.node .px')
    assert tags.count() >= 4, (tags.count(), g.js("() => { const r = window.__dl.run(); return [r.mode, r.mother, r.map[0].map(n => n.price)]; }"))
    assert all(t.startswith('x') for t in tags.all_inner_texts()), tags.all_inner_texts()
    g.page.wait_for_timeout(700)
    g.shot('map-guild-prices')
    to_map('prospector')
    n_market = g.js("() => window.__dl.run().map.flat().filter(n => n.trait === 'market').length")
    assert g.page.locator('.node .px').count() == n_market, 'a Prospector sees a price only at Market sectors'


def test_guild_duel_has_a_hauler_and_a_cache_it_empties(g):
    g.open('play=1&hold=1&seed=3&mother=guild')
    st = g.step(1)
    assert st['mother'] == 'guild' and st['ships']['hauler'] == 1 and st['cache'] == 0, (st['ships'], st['cache'])
    for k in ('hauler', 'mender', 'flare'):
        assert g.page.locator('#b-' + k).is_visible(), k
    g.js('window.__dl.setOutFlow(2)')
    g.step(25)
    st = g.js('window.__dl.state()')
    assert st['cache'] > 0 or st['ore'] > 0
    g.step(60)
    st = g.js('window.__dl.state()')
    assert st['outOre'] > 30, ('the Hauler carried the cache home', st['outOre'])
    g.shot('duel-guild-cache')


def test_guild_hangar_market_sells_buys_and_hires(g):
    g.open('play=1&map=1&hold=1&seed=12&mother=guild')
    g.js('() => { const r = window.__dl.run(); r.nodeId = r.map[0][0].id; r.phase = "hangar"; r.jump = 1; r.ore = 100; r.credits = 0; r.offer = ["twin","chain","salvage"]; r.offerPicked = false; r.map[0][0].price = 1.5; }')
    g.js('() => { localStorage.setItem("deepline.save", JSON.stringify(window.__dl.run())); }')
    g.open('seed=12&mother=guild')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'hangar'
    assert g.page.locator('[data-mk=sell]').is_visible()
    g.page.click('[data-mk=sell]')
    r = g.js('window.__dl.run()')
    assert r['ore'] == 80 and r['credits'] == 30, (r['ore'], r['credits'])
    assert '30 credits' in g.page.inner_text('#hg-parts'), g.page.inner_text('#hg-parts')[:200]
    g.js('() => { window.__dl.run().credits = 400; }')
    g.page.click('[data-mk="buy:hauler"]')
    g.page.click('[data-mk=hire]')
    r = g.js('window.__dl.run()')
    assert r['fleet']['hauler'] == 2 and r['hired'] == 3 and r['credits'] == 400 - 40 - 80, (r['fleet']['hauler'], r['hired'], r['credits'])
    g.page.wait_for_timeout(700)
    g.shot('hangar-guild-market')


def test_a_prospector_sees_no_market_in_an_ordinary_sector(g):
    g.open('play=1&map=1&hold=1&seed=12&mother=prospector')
    g.js('() => { const r = window.__dl.run(); const n = r.map[0].find(x => x.trait !== "market"); r.nodeId = n.id; r.phase = "hangar"; r.jump = 1; r.ore = 100; r.offer = ["twin","chain","salvage"]; r.offerPicked = false; }')
    g.js('() => { localStorage.setItem("deepline.save", JSON.stringify(window.__dl.run())); }')
    g.open('seed=12&mother=prospector')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'hangar'
    assert g.page.locator('[data-mk=sell]').count() == 0
