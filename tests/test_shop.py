"""PER-406: one shop in the inventory. In the hangar it swaps modules, sells ore and buys ships, squads and supplies in one
place, with the same sim calls as the hangar screen; in a duel its Buy column holds the mid-round upgrades."""


def guild_hangar(g, seed=12):
    g.open(f'play=1&map=1&hold=1&seed={seed}&mother=guild')
    g.js('() => { const r = window.__dl.run(); r.nodeId = r.map[0][0].id; r.phase = "hangar"; r.jump = 1; r.ore = 400; r.credits = 0; r.offer = ["twin","chain","salvage"]; r.offerPicked = false; r.map[0][0].price = 1.5; }')
    g.js('() => { localStorage.setItem("deepline.save", JSON.stringify(window.__dl.run())); }')
    g.open(f'seed={seed}&mother=guild')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'hangar'


def test_hangar_shop_swaps_sells_and_buys_in_one_place(g):
    guild_hangar(g)
    g.page.click('#hg-shop')
    assert g.js('window.__dl.overlay()') == 'inv'
    for col in ('swap', 'sell', 'buy'):
        assert g.page.is_visible(f'#ov .sh-col.{col}'), col
    assert g.page.locator('#ov .sh-slot').count() == 3
    # swap: fill the three slots, then replace one
    for m in ('hull', 'flak', 'yard'):
        g.page.click(f'#ov [data-shop="fit:{m}"]')
    r = g.js('window.__dl.run()')
    assert r['modules'] == ['hull', 'flak', 'yard'], r['modules']
    g.page.click('#ov [data-shop="fit:cloak"]')
    assert g.page.locator('#ov [data-shop^="replace:"]').count() == 3 and g.page.locator('#ov .sh-item.armed').count() == 1
    g.page.click('#ov [data-shop="replace:yard"]')
    assert g.js('window.__dl.run().modules') == ['hull', 'flak', 'cloak']
    g.page.click('#ov [data-shop="take:flak"]')
    assert g.js('window.__dl.run().modules') == ['hull', 'cloak']
    # sell: 20 ore at x1.5
    ore = g.js('window.__dl.run().ore')
    g.page.click('#ov [data-shop="sell:ore"]')
    r = g.js('window.__dl.run()')
    assert r['ore'] == ore - 20 and r['credits'] == 30, (r['ore'], r['credits'])
    assert '30' in g.page.inner_text('#ov .sh-wallet .cred')
    # buy: a Hauler and a squad with credits, a ship with ore
    g.js('() => { window.__dl.run().credits = 400; }')
    g.page.click('#ov [data-shop="hire:squad"]')     # any click redraws the shop with the new credits
    haul = g.js('window.__dl.run().fleet.hauler || 0')
    g.page.click('#ov [data-shop="ship:hauler"]')
    r = g.js('window.__dl.run()')
    assert r['fleet']['hauler'] == haul + 1 and r['hired'] == 3, (r['fleet'], r['hired'])
    ore, fl = r['ore'], dict(r['fleet'])
    g.page.click('#ov [data-shop="build:main"]')
    r = g.js('window.__dl.run()')
    assert r['ore'] < ore and sum(r['fleet'].values()) > sum(fl.values())
    g.page.wait_for_timeout(300)
    g.shot('shop-hangar')
    # the hangar screen behind shows the same state, and the save has it
    g.key('i'); assert g.js('window.__dl.overlay()') == ''
    assert g.page.locator('.mslot:not(.empty)').count() == 2
    saved = g.js('() => JSON.parse(localStorage.getItem("deepline.save")).modules')
    assert saved == ['hull', 'cloak'], saved


def test_shop_says_what_is_short_and_keys_wait(g):
    guild_hangar(g)
    g.js('() => { const r = window.__dl.run(); r.ore = 0; r.credits = 0; }')
    g.key('i')
    assert g.js('window.__dl.overlay()') == 'inv'
    assert 'short' in g.page.inner_text('#ov .sh-col.buy')
    g.page.click('#ov [data-shop="ship:hauler"]')
    assert (g.js('window.__dl.run().fleet.hauler') or 0) == 1, 'no credits: nothing bought'
    g.key('Enter')                                  # hangar keys do not reach the hangar while the shop is open
    assert g.js('window.__dl.mode()') == 'hangar'


def test_duel_shop_buys_upgrades_and_points_to_the_hangar(g):
    g.open('dev=1&at=s2&fleet=strong&hold=1'); g.step(5)
    g.js('window.__dl.setOre(400)')
    g.key('i')
    assert g.page.locator('#ov .sh-col.buy [data-field]').count() == 5
    assert 'in the hangar' in g.page.inner_text('#ov .sh-col.swap') and g.page.locator('#ov [data-shop]').count() == 0
    g.page.click('[data-field=guns]')
    assert g.state()['field'] == ['guns']
    g.page.wait_for_timeout(400)
    g.shot('shop-duel')


def test_phone_shop_fits(g):
    guild_hangar(g)
    g.page.tap('#hg-shop')
    assert g.js('window.__dl.overlay()') == 'inv'
    bad = g.js("""() => { const bad = [], w = innerWidth;
      if (document.documentElement.scrollWidth > w + 1) bad.push('page wider');
      for (const e of document.querySelectorAll('#ov button')) { const b = e.getBoundingClientRect(); if (!b.width) continue;
        if (b.left < -1 || b.right > w + 1) bad.push((e.dataset.shop || e.id || e.className) + ' sideways'); if (b.height < 30 || b.width < 30) bad.push((e.dataset.shop || e.id || e.className) + ' small ' + Math.round(b.width) + 'x' + Math.round(b.height)); }
      return bad; }""")
    assert not bad, bad
    g.page.wait_for_timeout(300)
    g.shot('shop-phone-top')
    g.page.tap('#ov [data-shop="sell:ore"]')
    assert g.js('window.__dl.run().credits') == 30
    g.shot('shop-phone')


test_phone_shop_fits.viewport = {'width': 390, 'height': 844}
test_phone_shop_fits.touch = True
