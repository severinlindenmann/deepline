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


def test_bar_labels_stay_inside_their_buttons_on_every_size(g):
    """PER-317 polish: no label (Auto OFF/PART/ON, Overdrive, costs) runs out of its button, desktop to small phone."""
    g.open('dev=1&at=s1&fleet=auto&seed=3')
    js = """() => [...document.querySelectorAll('#actions button, #ovbtns button')].filter(e => e.offsetWidth > 0 && getComputedStyle(e).display !== 'none')
      .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => (e.id || e.dataset.form || e.dataset.auto) + ' ' + e.scrollWidth + '>' + e.clientWidth)"""
    for w, h in [(1920, 1080), (1280, 720), (1024, 640), (844, 390), (740, 360), (390, 844), (360, 740)]:
        g.page.set_viewport_size({'width': w, 'height': h})
        for st in [None, "document.querySelector('[data-auto=build]').click()", "document.querySelector('#b-auto').click()"]:
            if st: g.js(st)
            g.page.wait_for_timeout(400)  # PER-357: 120 ms was flaky (b-stance 40>38 at 390x844 on a busy machine): the bar animates its width after a resize
            bad = g.js(js)
            assert not bad, f'{w}x{h} {st}: {bad}'


test_bar_labels_stay_inside_their_buttons_on_every_size.skip_engines = ('webkit', 'firefox')  # WebKit and Firefox text is 2 px wider (b-od 90>88, b-auto 88>86); Brave and Chromium are the target browsers (PER-377)
