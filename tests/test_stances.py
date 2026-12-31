"""PER-346: fleet stances. The rules are in tests/node/stances.mjs; here the keys, the button, the bar and the live duel."""


def test_keys_and_button_switch_the_stance(g):
    g.open('play=1&seed=3')
    assert g.state()['stance'] == 'aggressive'
    g.key('w'); g.step(1)
    assert g.state()['stance'] == 'protective'
    assert g.page.inner_text('#stance-lab') == 'Follow' and 'Protective' in g.page.inner_text('#stance-now')
    g.key('e'); g.step(1)
    s = g.state()
    assert s['stance'] == 'defensive' and s['formation'] == 'ring', 'Defensive is the Ring'
    g.key('q'); g.step(1)
    assert g.state()['stance'] == 'aggressive' and g.state()['formation'] == 'wall'
    g.page.click('#b-stance'); g.step(1)
    assert g.state()['stance'] == 'protective', 'the button goes to the next stance'
    g.page.click('#b-stance'); g.step(1)
    assert g.state()['stance'] == 'defensive'
    assert any(c.get('type') == 'stance' for c in g.js('window.__dl.log()')), 'stance is a logged command'
    g.shot('stance-defensive')


def test_help_lists_the_stance_keys(g):
    g.open('play=1&seed=3')
    g.key('h')
    assert 'Stance' in g.page.inner_text('body')


def test_autopilot_picks_stances(g):
    g.open('play=1&hold=1&seed=5')
    g.key('a'); s = g.step(2)
    assert s['stance'] == 'defensive', 'at home the autopilot is Defensive'
    seen = set()
    for _ in range(90):
        seen.add(g.step(1)['stance'])
    assert 'aggressive' in seen, 'on the way out it is Aggressive'
