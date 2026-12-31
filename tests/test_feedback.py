"""End-to-end tests for Severin's feedback round (PER-290, 30 Dec 2026): quiet HUD, combat rules, repair field,
ship levels, mothership parts, sound switch and dev mode."""


def test_hud_does_not_rewrite_itself_when_nothing_changes(g):
    # The bottom menu flickered: the HUD rebuilt its boxes 12 times a second. Now it changes only what changed.
    g.open('play=1&seed=3&hold=1')
    g.step(1)
    n = g.js('''() => new Promise(done => {
        let n = 0; const mo = new MutationObserver(l => { n += l.length; });
        mo.observe(document.getElementById('bottom'), { childList: true, subtree: true, characterData: true });
        setTimeout(() => { mo.disconnect(); done(n); }, 1200);
    })''')
    assert n == 0, f'{n} changes in the bottom menu while the game stood still'
    panel = g.js("getComputedStyle(document.querySelector('#actions')).backdropFilter")
    assert panel in ('none', ''), 'no blur behind the panels over the live canvas'


def test_recall_brings_miners_home_and_fighters_keep_fighting(g):
    # Severin, 30 Dec: recall is for the miners; fighters stay in the fight.
    g.open('dev=1&at=s2&fleet=auto&seed=4&hold=1')
    assert g.js('window.__dl.mode()') == 'play'
    g.step(6)
    g.cmd(type='order', x=420, y=180)
    g.step(2)
    g.js("window.__dl.damage('miner', 0.6)")
    g.key('r')
    s = g.state()
    assert s['recall'] is True and s['order']['mode'] == 'move', s['order']
    g.step(6)
    us = g.js('window.__dl.units()')
    mo = next(u for u in us if u['kind'] == 'mother')
    miners = [u for u in us if u['kind'] == 'miner']
    ships = [u for u in us if u['kind'] in ('fighter', 'heavy', 'elite')]
    assert miners and all(abs(u['x'] - mo['x']) < 60 and abs(u['y'] - mo['y']) < 60 for u in miners), f'miners are home: {miners}'
    assert all(u['hp'] == 18 for u in miners), f'miners are repaired in the field: {miners}'
    assert sum(1 for u in ships if u['x'] > mo['x'] + 150) >= len(ships) * 0.7, f'fighters stayed out: {ships}'
    assert 'work' in g.page.inner_text('#recall-what').lower()
    g.shot('recall-miners')
    ore = g.state()['stats']['ore']
    g.key('r')
    assert g.state()['recall'] is False
    s = g.step(12)
    assert s['stats']['ore'] > ore, 'miners went back to work'


def test_fighters_do_not_chase_far_on_a_move_order(g):
    # A move order: ships go where they are sent and fight only what comes close on the way.
    g.open('dev=1&at=s1&fleet=strong&seed=5&hold=1')
    g.step(0.2)
    g.cmd(type='order', x=200, y=300)
    g.step(5)
    us = g.js('window.__dl.units()')
    ships = [u for u in us if u['side'] == 0 and u['kind'] in ('fighter', 'heavy', 'elite')]
    near = [u for u in ships if abs(u['x'] - 200) < 90 and abs(u['y'] - 300) < 90]
    assert len(near) >= len(ships) * 0.7, f'most ships went to the point: {len(near)} of {len(ships)}'
    g.cmd(type='order', x=520, y=180); g.step(9); g.page.wait_for_timeout(400)
    g.shot('fight-mk')


def test_ship_levels_are_shown_as_mk(g):
    g.open('dev=1&at=hangar&fleet=auto&seed=2&hold=1')
    assert g.js('window.__dl.mode()') == 'hangar'
    txt = g.page.inner_text('#hg-fleet')
    for mk in ('Mk I', 'Mk II', 'Mk III'):
        assert mk in txt
    assert 'Mk III' in g.page.inner_text('#fleet-mk')


def test_mothership_parts_upgrade_with_ore_and_change_the_duel(g):
    g.open('dev=1&at=hangar&fleet=none&seed=2&hold=1')
    r = g.js('window.__dl.run()')
    ore0, hull0 = r['ore'], r['ship']['hull']
    g.page.click('[data-part=hull]')
    r = g.js('window.__dl.run()')
    assert r['ship']['hull'] == hull0 + 1 and r['ore'] < ore0, r
    assert g.page.locator('[data-part=hull] .pips i.on').count() == 2
    g.shot('hangar-parts')
    g.key('3'); g.key('1'); g.page.click('#hg-go')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    assert g.js('window.__dl.mode()') == 'play'
    hp = next(u['hp'] for u in g.js('window.__dl.units()') if u['kind'] == 'mother')
    assert hp >= 420 * 1.25 - 1, f'hull upgrade gives the mothership more hit points: {hp}'


def test_won_sector_gives_salvage_ore_for_the_hangar(g):
    g.open('play=1&seed=13&bot=smart&hold=1')  # seed 13 (PER-346: seed 12 now loses to the real retreat)
    s = g.step(420)
    assert s['phase'] == 'won'
    left = s['ore']
    g.js('window.__dl.finish()')
    r = g.js('window.__dl.run()')
    assert r['ore'] == left + r['salvage'] and r['salvage'] > 0
    assert 'salvage' in g.page.inner_text('#hg-stats').lower()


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


def test_dev_mode_jumps_to_the_boss_and_ends_a_duel(g):
    g.open('seed=3&hold=1')
    g.key('`')
    assert g.page.is_visible('#dev')
    g.page.select_option('#dev-where', 'boss')
    g.page.select_option('#dev-fleet', 'strong')
    g.page.click('#dev-go')
    assert g.js('window.__dl.mode()') == 'play'
    s = g.state()
    assert s['boss'] and s['elites'] == 3, s
    assert g.js("localStorage.getItem('deepline.save')") is None, 'a dev run is never saved'
    g.key('k'); g.step(3); g.js('window.__dl.finish()')
    assert g.js('window.__dl.mode()') == 'runwon'


def test_old_save_is_kept_and_updated(g):
    g.open('seed=3&hold=1')
    g.js('''(() => { const r = window.__dl.run() || null; })()''')
    g.page.evaluate('''() => {
        const old = { v: 1, seed: 9, phase: 'map', jump: 1, nodeId: 'c1n0', map: null, fleet: { fighter: 2, heavy: 1, elite: 0 },
          crystal: 1, ore: 10, cards: ['plate'], offer: [], offerPicked: true, stats: { duels: 1, kills: 5, lost: 0, merged: 1, time: 60, ore: 50 }, history: [] };
        localStorage.setItem('deepline.save', JSON.stringify(old));
    }''')
    g.page.reload(); g.page.wait_for_function('window.__dl && window.__dl.ready')
    sv = g.js('window.__dl.save()')
    assert sv and sv['v'] == 8 and sv['mother'] == 'prospector' and sv['heat'] == 0 and sv['ai']['sulk'] == 0 and sv['ship'] == {'laser': 0, 'hull': 0, 'field': 0}
    assert sv['formation'] == 'wall' and sv['rank'] == 1 and sv['hard'] is False
    assert g.page.is_visible('#continue')
    g.page.evaluate("localStorage.removeItem('deepline.save')")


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
