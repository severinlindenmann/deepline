"""PER-317: the redone screens: slim bar, one-screen hangar, retry after a first-sector loss, end screen with the fleet."""


def test_command_bar_is_one_slim_plate(g):
    g.open('play=1&map=1&seed=12&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    assert g.page.locator('#actions').bounding_box()['height'] < 90
    assert g.page.locator('#b-fighter').is_visible() and g.page.locator('#b-miner').is_visible()
    assert not g.page.is_visible('#turn')


def test_hangar_is_one_screen_with_a_next_sector_button(g):
    g.open('dev=1&at=hangar&fleet=auto&seed=2&hold=1')
    for sel in ['#hg-fleet', '#hg-parts', '#rewards .card >> nth=0', '#hg-auto', '#hg-go']:
        assert g.page.locator(sel).is_visible(), sel
    assert g.page.is_disabled('#hg-go') and 'card' in g.page.inner_text('#hg-go').lower()
    g.page.click('#hg-auto')
    assert g.page.is_enabled('#hg-go') and g.page.inner_text('#hg-go').startswith('Next sector')
    g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map'


def test_lost_first_sector_offers_retry_and_a_saved_line(g):
    g.open('play=1&map=1&seed=12&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    node = g.js('window.__dl.run().nodeId')
    assert g.step(400)['phase'] == 'lost'
    g.js('window.__dl.finish()')
    assert g.js('window.__dl.mode()') == 'runlost'
    assert 'Run saved' in g.page.inner_text('#lost-rank')
    assert 'Your fleet' in g.page.inner_text('#lost-fleet') or 'mothership' in g.page.inner_text('#lost-fleet').lower()
    assert g.page.is_visible('#lost-retry')
    g.page.click('#lost-retry')
    assert g.js('window.__dl.mode()') == 'play' and g.js('window.__dl.run().nodeId') == node and g.js('window.__dl.run().phase') == 'duel'
