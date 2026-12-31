"""PER-349: the planet detail card on the map: hover on desktop, first tap on touch (second tap jumps)."""
FULL = 'play=1&map=1&seed=12&hold=1&mode=full&bot=smart'
CARD = '.mcol.now .node:not([disabled]) >> nth=0'


def test_hover_shows_the_card_with_rows(g):
    g.open(FULL)
    assert not g.page.locator('#node-sheet').is_visible()
    g.page.hover(CARD)
    assert g.page.locator('#node-sheet').is_visible()
    t = g.page.locator('#node-sheet').inner_text()
    assert 'Tap again' not in t
    node = g.js('window.__dl.run().map[0][0]')
    assert node['name'] in t, t
    for word in ('Rocks', 'Crystal', 'First swarm', 'After a win') if node['type'] in ('fight', 'elite') else ():
        assert word in t, t
    g.shot('card-desktop')
    assert g.js('window.__dl.mode()') == 'map', 'hover alone never jumps'
    g.page.mouse.move(5, 5)
    assert not g.page.locator('#node-sheet').is_visible(), 'the card goes away with the mouse'


def test_every_node_of_the_map_has_a_card(g):
    g.open(FULL)
    g.js('() => document.querySelector(".mcol.now .node:not([disabled])").scrollIntoView()')
    cards = g.js("Array.from(document.querySelectorAll('.node')).map(n => [n.querySelector('b').textContent, n.querySelector('.tag').textContent, n.querySelector('small.ncard .nt') ? n.querySelector('small.ncard').textContent : ''])")
    assert len(cards) >= 15
    for name, tag, text in cards:
        assert name in text and tag in text and len(text) > len(name) + len(tag) + 20, (name, tag, text)


def test_click_with_mouse_still_jumps(g):
    g.open(FULL)
    g.page.click(CARD)
    assert g.js('window.__dl.mode()') == 'play'


def tap_test(g, w, h, label):
    g.open(FULL)
    g.page.tap(CARD)
    n = g.js('window.__dl.run().map[0][0]')
    assert g.js('window.__dl.mode()') == 'map', 'the first tap only shows the card'
    sheet = g.page.locator('#node-sheet')
    assert sheet.is_visible() and g.page.locator('.node.peek').count() == 1
    b = sheet.bounding_box()
    assert b['x'] >= 0 and b['x'] + b['width'] <= w + 1 and b['y'] >= 0 and b['y'] + b['height'] <= h + 1, b
    assert n['name'] in sheet.inner_text() and 'Tap again to jump' in sheet.inner_text()
    g.shot(f'card-{label}')
    # a tap on empty sky closes it, a tap on another sector moves it
    g.page.touchscreen.tap(w / 2, h - 3)
    assert g.page.locator('.node.peek').count() == 0 and not g.page.locator('#node-sheet').is_visible()
    g.page.tap(CARD)
    g.page.tap('.mcol.now .node:not([disabled]) >> nth=1')
    assert g.page.locator('.node.peek').count() == 1 and g.js('window.__dl.mode()') == 'map'
    g.page.tap('.mcol.now .node.peek')
    assert g.js('window.__dl.mode()') == 'play', 'the second tap jumps'


def test_phone_portrait_first_tap_shows_card_second_jumps(g):
    tap_test(g, 390, 844, 'portrait')
test_phone_portrait_first_tap_shows_card_second_jumps.viewport = {'width': 390, 'height': 844}
test_phone_portrait_first_tap_shows_card_second_jumps.touch = True


def test_phone_landscape_first_tap_shows_card_second_jumps(g):
    tap_test(g, 844, 390, 'landscape')
test_phone_landscape_first_tap_shows_card_second_jumps.viewport = {'width': 844, 'height': 390}
test_phone_landscape_first_tap_shows_card_second_jumps.touch = True
