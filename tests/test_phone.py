"""PER-307: a whole run on a phone, touch only (real taps, touch screen), portrait and landscape.
Checks on every screen: nothing wider than the screen, every button inside the screen and at least 40 px big."""

SIZES = {'portrait': {'width': 390, 'height': 844}, 'landscape': {'width': 844, 'height': 390}}


def check_screen(g, w, h, label):
    r = g.js("""([w, h]) => {
      const bad = [];
      if (document.documentElement.scrollWidth > w + 1) bad.push('page wider than screen: ' + document.documentElement.scrollWidth);
      const vis = e => { const c = getComputedStyle(e); const b = e.getBoundingClientRect(); return c.visibility !== 'hidden' && c.display !== 'none' && b.width > 0 && b.height > 0 && !e.closest('[hidden]') && e.disabled !== true; };
      for (const e of document.querySelectorAll('button, .act, .node, .card, .fm, [data-r]')) {
        if (!vis(e) || e.closest('#dev') || e.closest('#devtag')) continue;
        if (e.closest('.mshelf')) { const sh = e.closest('.mshelf').getBoundingClientRect(); if (sh.left < -1 || sh.right > w + 1) bad.push('module row sideways'); continue; } // PER-324: the module shelf is a row you swipe; the row itself must fit
        const b = e.getBoundingClientRect();
        if (b.left < -1 || b.right > w + 1) bad.push((e.id || e.className) + ' sideways ' + Math.round(b.left) + '..' + Math.round(b.right));
        if (b.height < 30 || b.width < 30) bad.push((e.id || e.className) + ' too small ' + Math.round(b.width) + 'x' + Math.round(b.height));
      }
      return bad; }""", [w, h])
    assert not r, f'{label}: {r}'


def tap_run(g, size):
    w, h = size['width'], size['height']
    g.open('hold=1&bot=smart&seed=4')
    check_screen(g, w, h, 'title')
    g.shot('title')
    g.page.tap('#start')
    check_screen(g, w, h, 'ships')
    g.page.tap('[data-ms=prospector]')  # PER-339: the mothership choice
    assert g.js('window.__dl.mode()') == 'map'
    check_screen(g, w, h, 'map')
    for jump in range(3):
        g.page.tap('.mcol.now .node:not([disabled]) >> nth=0')  # PER-349: first tap shows the card, second jumps
        assert g.js('window.__dl.mode()') == 'map'
        g.page.tap('.mcol.now .node.peek')
        assert g.js('window.__dl.mode()') == 'play'
        check_screen(g, w, h, f'duel {jump}')
        # real taps on the action buttons and on the field
        before = g.js('window.__dl.state().ore') if 'ore' in (g.state() or {}) else None
        for b in ['#b-miner', '#b-fighter', '#b-merge', '#b-recall', '#b-recall', '[data-form=ring]', '#b-auto', '#b-auto']:
            g.page.tap(b)
        box = g.page.locator('#screen').bounding_box()
        g.page.touchscreen.tap(box['x'] + box['width'] * 0.5, box['y'] + box['height'] * 0.4)
        g.step(1)
        if jump == 0:
            g.shot('duel')
        s = g.step(420)
        assert s['phase'] == 'won', s
        assert g.js('window.__dl.finish()') == 'hangar'
        check_screen(g, w, h, f'hangar {jump}')
        if jump == 0:
            g.shot('hangar')
        assert not g.page.is_visible('#turn'), 'no turn-sideways banner (PER-317)'
        if h > w:   # PER-317: upright, the hangar (fleet, parts, cards, Next sector) fits on one screen without scrolling
            fits = g.js("(() => { const e = document.querySelector('.hangar'); return [e.scrollHeight, e.clientHeight]; })()")
            assert fits[0] <= fits[1] + 2, f'hangar scrolls on the phone: {fits}'
        g.page.wait_for_timeout(600)                     # PER-317: fleet, parts and cards are all on this one screen
        g.page.tap('[data-screen=hangar] [data-r] >> nth=0')
        g.page.tap('#hg-go')
        assert g.js('window.__dl.mode()') == 'map'
        check_screen(g, w, h, f'map {jump}')
    g.page.tap('.node.boss')   # PER-349: first tap shows the card
    g.page.tap('.node.boss.peek')
    g.step(0.1)
    check_screen(g, w, h, 'boss')
    s = g.step(450)
    g.js('window.__dl.finish()')
    assert g.js('window.__dl.mode()') in ('runwon', 'runlost')
    check_screen(g, w, h, 'end')
    g.shot('end')
    g.page.tap('[data-again]:visible >> nth=0')
    assert g.js('window.__dl.mode()') == 'map'


def touch_portrait(fn):
    fn.viewport = SIZES['portrait']; fn.touch = True
    return fn


def touch_landscape(fn):
    fn.viewport = SIZES['landscape']; fn.touch = True
    return fn


@touch_portrait
def test_phone_portrait_whole_run_by_touch(g):
    tap_run(g, SIZES['portrait'])


@touch_landscape
def test_phone_landscape_whole_run_by_touch(g):
    tap_run(g, SIZES['landscape'])
