"""PER-314: fixes from the 30 Dec playtest: map label, no soft-lock, rally for new ships, Auto switch, hangar keys."""


def play_duel(g, seconds=420):
    s = g.step(seconds)
    assert s['phase'] == 'won', f'duel not won: {s}'
    return g.js('window.__dl.finish()')


SIM = """async (code) => { const d = await import('/src/sim/duel.js'); const data = await import('/src/sim/data.js');
  return await (new Function('d', 'data', 'return (async () => {' + code + '})()'))(d, data); }"""


def sim(g, code):
    g.page.goto(f'{g.base}/tests/blank.html')   # any page of the same origin: the sim modules are loaded from source, also in the bundle run
    return g.page.evaluate(SIM, code)


def test_won_sector_is_your_outpost_not_lost_to_the_hive(g):
    g.open('play=1&map=1&seed=3&bot=smart&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    assert play_duel(g) == 'hangar'
    g.key('3'); g.key('1')
    g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map'
    lbl = g.page.inner_text('.mcol >> nth=0 >> .lbl')
    lbl = lbl.lower(); assert 'your outpost' in lbl and 'lost to the hive' not in lbl, lbl
    assert g.page.locator('.mcol.taken').count() == 1 and g.page.locator('.mcol.eaten').count() == 0
    g.page.wait_for_timeout(900); g.shot('map-outpost')


def test_no_soft_lock_without_miners(g):
    r = sim(g, """const s = d.createDuel(1, 3);
      s.units = s.units.filter(u => u.kind !== 'miner'); s.player.ore = 0;
      for (let i = 0; i < 60 * 12; i++) d.step(s);
      const sm = d.summary(s); return { miners: sm.miners, rescued: s.player.stats.rescued };""")
    assert r['miners'] >= 1 and r['rescued'] >= 1, r


def test_no_free_miner_when_you_can_still_pay_for_one(g):
    r = sim(g, """const s = d.createDuel(1, 3);
      s.units = s.units.filter(u => u.kind !== 'miner'); s.player.ore = 40;
      for (let i = 0; i < 60 * 8; i++) d.step(s);
      return { rescued: s.player.stats.rescued || 0 };""")
    assert r['rescued'] == 0, r


def test_new_ships_gather_then_fly_out_together(g):
    r = sim(g, """const s = d.createDuel(1, 5);
      d.command(s, { type: 'order', x: 540, y: 180 });
      const m = s.units.find(u => u.kind === 'mother'); s.player.ore = 500;
      d.command(s, { type: 'build', kind: 'fighter' });
      for (let i = 0; i < 60 * 5; i++) d.step(s);
      const one = s.units.filter(u => u.rally);
      const lone = one.length === 1 ? Math.round(Math.hypot(one[0].x - m.x, one[0].y - m.y)) : -1;
      d.command(s, { type: 'build', kind: 'fighter' }); d.command(s, { type: 'build', kind: 'fighter' });
      for (let i = 0; i < 60 * 9; i++) d.step(s);
      return { waiting: one.length, lone, after: s.units.filter(u => u.rally).length };""")
    assert r['waiting'] == 1 and 0 <= r['lone'] < 90, f'a lone new ship waits at the mothership: {r}'
    assert r['after'] == 0, f'three ships gathered, so they all go: {r}'


def test_a_lone_ship_goes_after_a_wait_and_home_orders_need_no_rally(g):
    r = sim(g, """const s = d.createDuel(1, 5);
      s.player.ore = 500;
      d.command(s, { type: 'build', kind: 'fighter' });
      for (let i = 0; i < 60 * 4; i++) d.step(s);
      const near = s.units.filter(u => u.rally).length;   // order is at home: nobody waits
      d.command(s, { type: 'order', x: 540, y: 180 });
      d.command(s, { type: 'build', kind: 'fighter' });
      for (let i = 0; i < 60 * 5; i++) d.step(s);
      const waiting = s.units.filter(u => u.rally).length;
      for (let i = 0; i < 60 * 8; i++) d.step(s);
      return { near, waiting, later: s.units.filter(u => u.rally).length };""")
    assert r == {'near': 0, 'waiting': 1, 'later': 0}, r


def test_auto_is_a_big_on_off_switch(g):
    g.open('play=1&hold=1&seed=3')
    assert g.page.inner_text('#auto-state') == 'OFF'
    g.key('a'); g.step(0.2)
    assert g.page.inner_text('#auto-state') == 'ON'
    assert 'Autopilot ON' in g.page.text_content('#toast')
    g.key('a'); g.step(0.2)
    assert g.page.inner_text('#auto-state') == 'OFF'
    assert 'Autopilot OFF' in g.page.text_content('#toast')


def test_auto_button_on_the_phone_says_on_or_off(g):
    g.open('play=1&hold=1&seed=3')
    assert g.page.is_visible('#b-auto')
    assert g.page.inner_text('#auto-b') == 'Auto OFF'
    g.page.click('#b-auto'); g.step(0.2)
    assert g.page.inner_text('#auto-b') == 'Auto ON'
    assert g.js("document.getElementById('b-auto').classList.contains('full')")
    g.page.wait_for_timeout(300); g.shot('auto-on')
test_auto_button_on_the_phone_says_on_or_off.viewport = {'width': 390, 'height': 780}
test_auto_button_on_the_phone_says_on_or_off.touch = True


def test_hangar_number_keys_switch_steps_and_pick_cards_only_on_the_card_step(g):
    g.open('play=1&hold=1&dev=1&at=hangar&fleet=strong')
    n0 = g.js('window.__dl.run().cards.length')
    g.key('1'); g.key('2')
    assert g.js('window.__dl.run().cards.length') == n0, 'number keys on the fleet and parts steps never pick a card'
    assert g.page.get_attribute('.hangar', 'data-step') == '2'
    g.key('3')
    assert g.page.get_attribute('.hangar', 'data-step') == '3'
    assert g.js('window.__dl.run().cards.length') == n0
    g.key('2')
    assert g.js('window.__dl.run().cards.length') == n0 + 1 and g.page.is_visible('.card.picked')
