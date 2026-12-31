"""Sound and music (PER-290 feedback round and later): J music and moods, music and sound styles, the A B C style pickers,
N sound switch, and frame time with sound and music on. Split out of test_feedback.py (PER-347)."""


def test_music_switch_with_j_and_mood(g):
    g.open('seed=3')
    m0 = g.js('window.__dl.sound().music')
    g.key('j')
    assert g.js('window.__dl.sound().music') != m0
    g.key('j')
    assert g.js('window.__dl.sound().mood') == 'calm', 'menus play the calm music'
    g.page.goto(g.base + '/index.html?dev=1&at=boss&fleet=strong&hold=1'); g.page.wait_for_function('window.__dl && window.__dl.ready')
    g.step(0.5)
    assert g.js('window.__dl.sound().mood') == 'boss'


def test_music_and_sound_styles(g):
    g.open('seed=3')
    s0 = g.js('window.__dl.sound()')
    assert s0['musicStyle'] == 'classic' and s0['sfxStyle'] == 'classic'
    seen = {s0['musicStyle']}
    for _ in range(3):
        g.key('y'); seen.add(g.js('window.__dl.sound().musicStyle'))
    assert seen == {'classic', 'synthwave', 'ambient'}, seen
    assert g.js('window.__dl.sound().musicStyle') == 'classic', 'three presses cycle back'
    g.key('x')
    assert g.js('window.__dl.sound().sfxStyle') == 'soft'
    g.key('x')
    assert g.js('window.__dl.sound().sfxStyle') == 'classic'


def test_style_pickers_abc_show_selection(g):
    g.open('seed=3')
    on = "[...document.querySelectorAll('[data-mstyle].on,[data-sstyle].on')].map(b => b.textContent).join('')"
    assert g.js(on) == 'AA', 'A is marked for both at the start'
    g.js("document.querySelector('[data-mstyle=ambient]').click()")
    g.js("document.querySelector('[data-sstyle=soft]').click()")
    assert g.js('window.__dl.sound().musicStyle') == 'ambient' and g.js('window.__dl.sound().sfxStyle') == 'soft'
    assert g.js(on) == 'CB', 'C and B are marked after the click'
    g.open('seed=3')
    assert g.js(on) == 'CB', 'the choice is remembered after a reload'
    g.js("document.querySelector('[data-mstyle=classic]').click()")
    g.js("document.querySelector('[data-sstyle=classic]').click()")


def test_sound_switch_with_n(g):
    g.open('seed=3')
    on0 = g.js('window.__dl.sound().on')
    g.key('n')
    assert g.js('window.__dl.sound().on') != on0
    assert g.js('window.__dl.sound().started'), 'a key press starts the sound'
    g.key('n')
    assert g.js('window.__dl.sound().on') == on0


def test_sound_and_music_on_keep_frame_time_low(g):
    """PER-293: a busy duel with sound and music running still draws fast (60 fps budget)."""
    errors = []
    g.page.on('pageerror', lambda e: errors.append(str(e)))
    g.open('play=1&bot=smart&seed=5')
    g.key('j'); g.key('j')   # toggle music off and on again; the key press also starts the audio
    s = g.js('window.__dl.sound()')
    assert s['started'] and s['on'] and s['music'], s
    g.step(70)
    g.page.wait_for_timeout(2500)
    p = g.js('window.__dl.perf()')
    assert p['frames'] > 30, p
    assert p['avgMs'] < 8, f'too slow with sound: {p}'
    assert not errors, errors


test_sound_and_music_on_keep_frame_time_low.local_only = True  # frame time means nothing on a shared VM without a GPU (PER-377)
