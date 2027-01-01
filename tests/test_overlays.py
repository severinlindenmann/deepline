"""PER-333: the star map (G) and the inventory (I) open during a duel. In a single-player duel they pause it; a mid-round
upgrade is bought from the inventory, costs ore, works at once and is logged like any command. (The live duel keeps running
behind the map: tools/duel_two_browsers.py checks that with two real browsers.)"""


def open_duel(g, extra=''):
    g.open('dev=1&at=s2&fleet=strong&hold=1' + extra)
    assert g.js('window.__dl.mode()') == 'play'
    g.step(5)


def test_map_and_inventory_open_pause_and_close_with_the_same_key(g):
    open_duel(g)
    t0 = g.state()['t']
    g.key('g')
    assert g.js('window.__dl.overlay()') == 'map' and g.page.is_visible('#ov .ov-head h2:text("Star map")')
    assert g.page.locator('#ov .route li').count() >= 2 and g.page.locator('#ov .ncol').count() >= 2
    txt = g.page.inner_text('#ov').lower(); assert 'outposts' in txt and 'hive pressure' in txt and 'what comes next' in txt
    assert g.page.locator('#ov svg.field').count() == 1
    g.shot('overlay-map')
    g.key('g')
    assert g.js('window.__dl.overlay()') == '' and not g.page.is_visible('#ov')
    g.key('i')
    assert g.js('window.__dl.overlay()') == 'inv' and g.page.is_visible('#ov .ov-head h2:text("Inventory")')
    assert g.page.locator('#ov [data-field]').count() == 5 and g.page.locator('#ov .sh-slot').count() == 3
    g.key('g')                                  # the other overlay replaces it
    assert g.js('window.__dl.overlay()') == 'map'
    g.key('Escape')
    assert g.js('window.__dl.overlay()') == ''
    g.page.click('#b-inv'); assert g.js('window.__dl.overlay()') == 'inv'
    g.page.click('#ov-x'); assert g.js('window.__dl.overlay()') == ''
    assert g.state()['t'] == t0, 'opening and closing must not move the game'


def test_open_overlay_pauses_the_live_loop(g):
    g.open('dev=1&at=s2&fleet=strong&speed=4')      # the real loop runs (no hold)
    g.page.wait_for_timeout(300)
    g.key('i')
    t0 = g.state()['t']; g.page.wait_for_timeout(700)
    assert g.state()['t'] == t0, 'paused behind the inventory'
    g.key('i'); g.page.wait_for_timeout(700)
    assert g.state()['t'] > t0, 'time runs on after it closes'


def test_buy_a_mid_round_upgrade_state_after_close(g):
    open_duel(g)
    g.key('o')                                   # dev: +200 ore
    before = g.state(); hp0 = [u for u in g.js('window.__dl.units()') if u['kind'] == 'mother'][0]
    g.key('i')
    cost = int(g.page.inner_text('[data-field=plating] i').split()[0])
    g.page.click('[data-field=plating]')
    s = g.state(); hp1 = [u for u in g.js('window.__dl.units()') if u['kind'] == 'mother'][0]
    assert s['ore'] == before['ore'] - cost and s['field'] == ['plating'], s
    assert hp1['maxhp'] > hp0['maxhp'] * 1.2 and hp1['hp'] >= hp0['hp'], (hp0, hp1)
    assert 'Fitted' in g.page.inner_text('[data-field=plating] i') and g.page.is_disabled('[data-field=plating]')
    cost2 = int(g.page.inner_text('[data-field=cells] i').split()[0])
    assert cost2 > 70, 'the next upgrade costs more'
    g.key('3')                                   # number key buys the third one
    s = g.state()
    assert s['field'] == ['plating', 'cells'] and s['overdrive'] >= 25, s
    g.key('i')                                   # close: the game runs on with the upgrades in force
    t0 = s['t']; g.step(2)
    assert g.state()['t'] > t0 and g.state()['field'] == ['plating', 'cells']
    log = g.js('window.__dl.log ? window.__dl.log() : []')
    assert [c['id'] for c in log if c['type'] == 'field'] == ['plating', 'cells'], log


def test_cannot_buy_without_ore_and_not_twice(g):
    open_duel(g, '&fleet=none')
    g.js('window.__dl.setOre(0)')
    g.key('i')
    assert not g.js('window.__dl.cmd({type: "field", id: "guns"})')
    g.page.click('[data-field=guns]')
    assert g.state()['field'] == []
    g.js('window.__dl.setOre(500)')
    assert g.js('window.__dl.cmd({type: "field", id: "guns"})')
    assert not g.js('window.__dl.cmd({type: "field", id: "guns"})'), 'once each'
    assert not g.js('window.__dl.cmd({type: "field", id: "nope"})')


def test_same_upgrades_same_game(g):
    """Deterministic: the same buys at the same ticks give the same fingerprint (what both live browsers rely on)."""
    def play():
        g.open('play=1&hold=1&seed=5&bot=smart')
        g.step(20); g.js('window.__dl.setOre(300)'); assert g.js('window.__dl.cmd({type: "field", id: "guns"})')
        g.step(10); g.js('window.__dl.setOre(300)'); assert g.js('window.__dl.cmd({type: "field", id: "plating"})')
        g.step(30)
        return g.js('window.__dl.hash()')
    assert play() == play()


def test_overlays_are_closed_in_the_title_and_only_the_shop_opens_in_the_hangar(g):
    g.open('hold=1')
    g.key('g'); g.key('i')
    assert g.js('window.__dl.overlay()') == ''
    g.open('dev=1&at=hangar&hold=1')
    g.key('g'); assert g.js('window.__dl.overlay()') == ''
    g.key('i'); assert g.js('window.__dl.overlay()') == 'inv', 'PER-406: the inventory with its shop opens in the hangar'
    g.key('Escape'); assert g.js('window.__dl.overlay()') == ''


def test_map_in_the_boss_fight_shows_no_next_sector(g):
    g.open('dev=1&at=boss&fleet=strong&hold=1')
    g.key('g')
    assert 'last fight' in g.page.inner_text('#ov') or g.page.locator('#ov .ncol').count() == 1
    g.key('g')


def test_phone_map_and_inventory_fit_and_buy_with_a_tap(g):
    g.open('dev=1&at=s2&fleet=strong&hold=1'); g.step(5)
    g.js('window.__dl.setOre(400)')
    for btn, kind in (('#b-map', 'map'), ('#b-inv', 'inv')):
        g.page.tap(btn)
        assert g.js('window.__dl.overlay()') == kind
        bad = g.js("""() => { const bad = [], w = innerWidth;
          if (document.documentElement.scrollWidth > w + 1) bad.push('page wider');
          for (const e of document.querySelectorAll('#ov button')) { const b = e.getBoundingClientRect(); if (!b.width) continue;
            if (b.left < -1 || b.right > w + 1) bad.push((e.id || e.className) + ' sideways'); if (b.height < 30 || b.width < 30) bad.push((e.id || e.className) + ' small ' + Math.round(b.width) + 'x' + Math.round(b.height)); }
          const c = document.querySelector('#ov .ov-card').getBoundingClientRect(); if (c.right > w + 1 || c.left < -1) bad.push('card sideways');
          return bad; }""")
        assert not bad, (kind, bad)
        g.shot('phone-' + kind)
        if kind == 'inv':
            g.page.tap('[data-field=yard]')
            assert g.state()['field'] == ['yard']
        g.page.tap('#ov-x'); assert g.js('window.__dl.overlay()') == ''
    g.key('g'); assert g.js('window.__dl.overlay()') == 'map'; g.key('g'); assert g.js('window.__dl.overlay()') == ''


test_phone_map_and_inventory_fit_and_buy_with_a_tap.viewport = {'width': 390, 'height': 844}
test_phone_map_and_inventory_fit_and_buy_with_a_tap.touch = True
