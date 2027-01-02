"""PER-418: the lean game. The plain address opens straight in a fight, one new button at a time (Fighter, Merge, Overdrive, Recall),
4 buttons and tap to send, endless depth with a boss every 3rd depth and a best depth, a small Classic button for the old game."""
ALL = "['fighter','merge','od','recall']"


def fresh(g, tut=None):
    """A clean browser for the test (the shard's browser may hold a dive from an earlier test); cleared once per tab, so a reload keeps the save."""
    g.page.add_init_script("if (!sessionStorage.getItem('leanclr')) { sessionStorage.setItem('leanclr', '1'); for (const k of ['deepline.lean', 'deepline.lean.tut', 'deepline.lean.best', 'deepline.lean.mother']) localStorage.removeItem(k); "
                           + (f"localStorage.setItem('deepline.lean.tut', JSON.stringify({tut}))" if tut else '') + " }")


def all_buttons(g):
    fresh(g, ALL)


def shown(g, sel):
    return g.js("s => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0; }", sel)


def bar(g):
    return [b for b in ('b-fighter', 'b-merge', 'b-od', 'b-recall') if shown(g, '#' + b)]


def finish_sector(g, secs=12):
    for _ in range(40):
        g.step(secs)
        if g.state()['phase'] != 'play':
            break
    assert g.state()['phase'] == 'won', g.state()['phase']
    g.js('window.__dl.finish()'); g.page.wait_for_function("window.__dl.mode() !== 'play'", timeout=5000)  # the 1.3 s win line first


def test_first_run_opens_in_a_fight_with_one_word(g):
    fresh(g)
    g.open('mode=lean&hold=1')
    assert g.js('window.__dl.mode()') == 'play', 'no title screen, no ship choice: a fight'
    info = g.js('window.__dl.lean()')
    assert info['depth'] == 1 and info['phase'] == 'duel' and info['tut'] == []
    assert bar(g) == [], 'nothing to press yet'
    g.page.wait_for_timeout(300)
    assert 'TAP THE HIVE' in g.js("document.getElementById('lean-say').textContent").upper()
    assert not shown(g, '#b-miner') and not shown(g, '#actions') and not shown(g, '#b-auto'), 'miners and autopilot are gone'
    g.shot('first-second')


def test_one_new_button_at_a_time(g):
    fresh(g)
    g.open('mode=lean&hold=1&bot=smart')
    g.step(1); g.page.wait_for_timeout(150)
    assert bar(g) == []
    g.step(4); g.page.wait_for_timeout(150)
    assert bar(g) == ['b-fighter'] and g.js('window.__dl.lean().tut') == ['fighter'], bar(g)
    seen = [tuple(bar(g))]
    for _ in range(30):
        g.step(4); g.page.wait_for_timeout(60)
        cur = tuple(bar(g))
        if cur != seen[-1]:
            assert len(cur) == len(seen[-1]) + 1 and cur[:len(seen[-1])] == seen[-1], f'only one button more at a time: {seen[-1]} -> {cur}'
            seen.append(cur)
        if len(cur) == 4 or g.state()['phase'] != 'play':
            break
    assert [len(x) for x in seen][:3] == [1, 2, 3], seen
    assert seen[1][-1] == 'b-merge' and seen[2][-1] == 'b-od', seen
    g.shot('buttons-3')


def test_four_buttons_and_tap_to_send(g):
    all_buttons(g)
    g.open('mode=lean&hold=1')
    g.step(1); g.page.wait_for_timeout(150)
    assert bar(g) == ['b-fighter', 'b-merge', 'b-od', 'b-recall'], 'a returning player has all four from the start'
    for sel in ('#b-miner', '#b-auto', '#formbox', '#b-map', '#b-inv', '#g-miners'):
        assert not shown(g, sel), sel
    assert g.js("document.getElementById('recall-what').textContent") == 'Recall'
    g.click_world(300, 180); g.step(0.2)
    assert g.state()['order']['x'] == 300, 'a tap sends the fleet'
    g.page.click('#b-recall'); g.step(0.2)
    assert g.state()['order']['x'] < 200, 'Recall brings the fleet home'
    g.cmd(type='build', kind='miner'); assert g.js('window.__dl.lean().depth') == 1
    g.shot('four-buttons')


def test_plain_address_is_lean_and_classic_button_opens_the_old_game(g):
    fresh(g)
    g.page.goto(f'{g.base}/index.html?seed=3&hold=1')
    g.page.wait_for_function('window.__dl && window.__dl.ready', timeout=15000)
    assert g.js('document.body.dataset.lean') == '1' and g.js('window.__dl.mode()') == 'play'
    g.page.click('#b-pause'); g.page.wait_for_timeout(200)
    assert shown(g, '#pm-classic') and not shown(g, '#pm-menu')
    g.shot('menu')
    g.page.click('#pm-classic')
    g.page.wait_for_function("window.__dl && window.__dl.ready && window.__dl.mode() === 'title'", timeout=15000)
    assert g.js('document.body.dataset.lean') is None and shown(g, '#start') and shown(g, '#to-lean'), 'the classic title, with a way back'
    g.page.click('#to-lean')
    g.page.wait_for_function("window.__dl && window.__dl.ready && window.__dl.mode() === 'play'", timeout=15000)
    assert g.js('window.__dl.lean().depth') == 1


def test_endless_depth_boss_every_third_and_best_depth(g):
    all_buttons(g)
    g.open('mode=lean&hold=1&bot=smart&seed=5')
    for depth in (1, 2):
        assert g.js('window.__dl.lean().depth') == depth and not g.js('window.__dl.lean().boss')
        finish_sector(g)
        info = g.js('window.__dl.lean()')
        assert g.js('window.__dl.mode()') == 'leanhangar' and len(info['offer']) == 3
        assert g.js("document.getElementById('lh-sub').textContent") == f'Depth {depth} cleared'
        if depth == 1: g.shot('cards')
        g.key('1'); g.page.wait_for_timeout(250)
    info = g.js('window.__dl.lean()')
    assert info['depth'] == 3 and info['boss'], 'the Brood Heart waits at depth 3'
    assert 'Brood Heart' in g.js("document.getElementById('obj-name').textContent")
    assert len(info['cards']) == 2
    # fall here: the score is the depth, and it is kept
    g.js("window.__dl.setBot('passive')"); g.js("window.__dl.damage('mother', 1)")
    for _ in range(40):
        g.step(10)
        if g.state()['phase'] != 'play': break
    g.js('window.__dl.finish()'); g.page.wait_for_function("window.__dl.mode() !== 'play'", timeout=5000)
    assert g.js('window.__dl.mode()') == 'leanend'
    assert g.js("document.getElementById('le-title').textContent") == 'You fell at depth 3'
    assert g.js("localStorage.getItem('deepline.lean.best')") == '3', 'best depth saved'
    g.shot('fell')
    g.page.click('#le-again'); g.page.wait_for_timeout(300)
    assert g.js('window.__dl.lean().depth') == 1 and g.js('window.__dl.lean().best') == 3 and g.js('window.__dl.mode()') == 'play'


def test_the_dive_is_saved_between_sectors(g):
    all_buttons(g)
    g.open('mode=lean&hold=1&bot=smart&seed=5')
    finish_sector(g)
    offer = g.js('window.__dl.lean().offer')
    g.page.reload(); g.page.wait_for_function('window.__dl && window.__dl.ready', timeout=15000)
    assert g.js('window.__dl.mode()') == 'leanhangar' and g.js('window.__dl.lean().offer') == offer, 'the cards screen comes back'
    g.key('2'); g.page.wait_for_timeout(250)
    g.page.reload(); g.page.wait_for_function('window.__dl && window.__dl.ready', timeout=15000)
    assert g.js('window.__dl.mode()') == 'play' and g.js('window.__dl.lean().depth') == 2 and len(g.js('window.__dl.lean().cards')) == 1


def test_phone_bar_fits_and_is_big_enough(g):
    all_buttons(g)
    g.page.set_viewport_size({'width': 390, 'height': 780})
    g.open('mode=lean&hold=1')
    g.step(1); g.page.wait_for_timeout(200)
    rects = g.js("['b-fighter','b-merge','b-od','b-recall'].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; })")
    for l, r, t, b in rects:
        assert l >= 0 and r <= 390 and b <= 780 and b - t >= 44, rects
    g.shot('phone-bar')


def test_phone_upright_tap_at_the_arrow_sends_the_fleet_at_the_hive(g):
    """PER-418 round 1: on a phone held upright the hive is off screen; a thumb tap at the arrow (right edge) attacks it."""
    fresh(g)
    g.open('mode=lean&hold=1')
    g.step(1); g.page.wait_for_timeout(200)
    off = g.js('innerWidth')
    assert 'ARROW' in g.js("document.getElementById('lean-say').textContent").upper(), 'the hint points at the arrow'
    g.page.touchscreen.tap(off - 12, 390)
    g.page.wait_for_timeout(200)
    o = g.js('window.__dl.order()')
    assert o and o['mode'] == 'attack' and o['x'] > 560, o
    g.shot('phone-arrow')


test_phone_upright_tap_at_the_arrow_sends_the_fleet_at_the_hive.viewport = {'width': 390, 'height': 780}
test_phone_upright_tap_at_the_arrow_sends_the_fleet_at_the_hive.touch = True
