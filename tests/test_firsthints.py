"""PER-358: first-time hints. One card per new idea (map, stances, star map and inventory, boss), shown once per browser,
closed with Got it; it never blocks clicks on the field. Automated browsers see none unless the address has hints=1."""


def hint(g):
    return g.js("() => { const e = document.getElementById('firsthint'); return e && e.classList.contains('show') ? e.dataset.id : ''; }")


def seen(g):
    return g.js("() => localStorage.getItem('deepline.hints')")


def test_no_hints_in_tests_without_the_flag(g):
    g.open('dev=1&at=s2&fleet=strong&hold=1'); g.step(6)
    assert hint(g) == ''


def test_duel_hint_once_then_never_again(g):
    g.open('dev=1&at=s2&fleet=strong&hold=1&hints=1'); g.step(6); g.page.wait_for_timeout(200)
    assert hint(g) == 'stances', (hint(g), seen(g))
    pe = g.js("() => getComputedStyle(document.getElementById('firsthint')).pointerEvents")
    assert pe == 'none', 'the hint card must let field clicks through'
    g.page.click('#firsthint .fh-ok'); g.page.wait_for_timeout(200)
    assert hint(g) == '', ('no second hint right away', hint(g))
    g.step(22); g.page.wait_for_timeout(100)
    g.page.wait_for_timeout(200)
    assert hint(g) == 'overlays', ('the next unseen hint follows', hint(g), seen(g))
    g.open('dev=1&at=s2&fleet=strong&hold=1&hints=1'); g.step(6); g.page.wait_for_timeout(100)
    assert hint(g) == '', ('seen hints never come back', hint(g), seen(g))


def test_map_hint_once(g):
    g.open('dev=1&at=map2&fleet=auto&hints=1'); g.page.wait_for_timeout(300)
    assert hint(g) == 'map'
    g.page.click('#firsthint .fh-ok'); g.page.wait_for_timeout(100)
    assert hint(g) == ''


def test_hint_keys_come_from_the_key_list(g):
    g.open('play=1')
    if '/dist/' in g.page.url:
        return  # the one-file build has no separate modules to import
    out = g.js("""async () => { const h = await import('./src/ui/firsthints.js'), k = await import('./src/ui/keys.js');
      k.setBinding('stance1', 'u'); const t = h.FIRST_HINTS.stances(false); k.setBinding('stance1', null); return [t, h.FIRST_HINTS.stances(true)]; }""")
    assert '<b>U</b>' in out[0], out[0]
    assert '<b>Q</b>' not in out[1] and 'Tap' in out[1], out[1]
