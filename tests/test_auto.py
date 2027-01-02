"""Autopilot (PER-297): build, merge, attack and miner recall by themselves, each switchable; clicks stay a boost."""


def test_autopilot_toggles_with_real_clicks_and_key(g):
    g.open('play=1&hold=1')
    assert not any(g.state()['auto'].values())
    g.page.click('[data-auto=merge]')
    assert g.state()['auto'] == {'build': False, 'merge': True, 'attack': False, 'recall': False}
    g.step(0.2)
    assert 'on' in g.page.get_attribute('[data-auto=merge]', 'class')
    g.key('a')                                   # A = all on
    assert all(g.state()['auto'].values())
    g.key('a')                                   # A again = all off
    assert not any(g.state()['auto'].values())


def test_zero_clicks_autopilot_builds_merges_and_attacks(g):
    g.open('play=1&hold=1&seed=5')
    g.key('a')
    s = g.step(90)
    assert s['stats']['built'] >= 6, s
    assert s['stats']['merged'] >= 1, 'autopilot merges by itself'
    assert s['miners'] >= 4
    assert s['order']['x'] > 200, 'autopilot sent the fleet at the hive'


def test_each_part_alone(g):
    g.open('play=1&hold=1&seed=5')
    g.page.click('[data-auto=build]')
    s = g.step(40)
    assert s['stats']['built'] >= 3 and s['stats']['merged'] == 0 and s['order']['x'] < 200
    g.page.click('[data-auto=merge]')
    s = g.step(30)
    assert s['stats']['merged'] >= 1


def test_manual_order_is_respected_then_autopilot_resumes(g):
    g.open('play=1&hold=1&seed=5')
    g.key('a'); g.step(60)
    g.click_world(300, 250)                       # the player sends the fleet somewhere else
    s = g.step(3)
    assert abs(s['order']['x'] - 300) < 3, 'autopilot waits after the player gives an order'
    s = g.step(10)
    assert abs(s['order']['x'] - 300) > 3 or s['order']['y'] != 250, 'then it takes over again'


def test_recall_auto_pulls_miners_home_during_a_swarm(g):
    g.open('play=1&hold=1&seed=5')
    g.page.click('[data-auto=recall]')
    seen = False
    for _ in range(120):
        s = g.step(1)
        if s['recall']: seen = True; break
    assert seen, 'miners were recalled when a swarm came'


def test_idle_bot_is_deterministic(g):
    g.open('play=1&hold=1&seed=7&bot=idle')
    a = g.step(60); h1 = g.js('window.__dl.hash()')
    g.open('play=1&hold=1&seed=7&bot=idle')
    b = g.step(60); h2 = g.js('window.__dl.hash()')
    assert h1 == h2 and a['stats'] == b['stats']


def test_hangar_auto_button_does_parts_merge_build_and_card(g):
    g.open('dev=1&at=hangar&fleet=auto&hold=1')
    assert not g.js('window.__dl.run().offerPicked')
    n = g.js('window.__dl.run().cards.length')
    g.page.click('#hg-auto')
    r = g.js('window.__dl.run()')
    assert r['offerPicked'] and len(r['cards']) == n + 1
    assert g.page.is_enabled('#hg-go')


def test_autopilot_setting_follows_the_run_into_the_next_sector(g):
    g.open('dev=1&at=s1&fleet=strong&bot=idle&hold=1')
    s = g.step(420)
    assert s['phase'] == 'won', s
    g.js('window.__dl.finish()')
    assert all(g.js('window.__dl.run().auto').values())


def test_autopilot_is_locked_until_the_card_is_earned(g):   # PER-409
    g.open('dev=1&at=s1&fleet=auto&autolock=1&hold=1')
    assert g.state()['autoLock']
    g.step(0.1)   # PER-413: the HUD text comes with the first frame (the one-file build raced)
    assert 'locked' in g.page.text_content('#auto-b').lower()
    g.key('a')
    assert not any(g.state()['auto'].values()), 'locked: the key does nothing'
    g.page.click('#b-plan', force=True)
    assert g.state()['plan'] == 'balanced'
    assert 'locked' in g.page.text_content('#auto-help').lower() or 'card' in g.page.text_content('#auto-help').lower()


def test_plan_buttons_and_explanations(g):                  # PER-409
    g.open('play=1&hold=1&seed=5')
    assert not g.state()['autoLock']
    g.step(0.1)   # PER-413: the HUD text comes with the first frame (the one-file build raced)
    assert g.page.text_content('#b-plan') == 'Plan: Balanced'
    g.page.click('#b-plan'); g.step(0.2)
    assert g.state()['plan'] == 'eco' and g.page.text_content('#b-plan') == 'Plan: Eco'
    g.page.hover('#g-auto')
    assert 'Weak spot' in g.page.text_content('#auto-help') and 'miners' in g.page.text_content('#auto-help').lower()
    assert g.page.is_visible('#auto-help')
    for _ in range(2): g.page.click('#b-plan')
    g.step(0.2)
    assert g.state()['plan'] == 'turtle'
    for k in ['build', 'merge', 'attack', 'recall']:
        assert len(g.page.get_attribute(f'[data-auto={k}]', 'title')) > 40, k
    g.page.click('#b-plan'); g.page.click('#b-plan')   # turtle -> balanced -> eco
    assert g.state()['plan'] == 'eco'
    g.key('a')
    s = g.step(60)
    assert s['miners'] >= 6, 'Eco keeps six miners'
