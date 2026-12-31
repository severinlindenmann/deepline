"""PER-350: the pause menu. Esc / P / the Pause button open it in a single-player duel (time stops); Resume, Restart this
sector (with confirm), Back to menu (run stays saved), sound and music volume and mute, game speed, Autopilot, key list.
(In a live duel it opens settings only and time runs on: tools/duel_two_browsers.py checks that with two real browsers.)"""


def open_duel(g, extra=''):
    g.open('dev=1&at=s2&fleet=strong&hold=1' + extra)
    assert g.js('window.__dl.mode()') == 'play'
    g.step(5)


def visible(g, sel):
    return g.js("s => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; }", sel)


def test_esc_p_and_button_open_and_close_and_time_stops(g):
    open_duel(g)
    g.key('Escape'); assert g.js('window.__dl.mode()') == 'paused'
    for sel in ('#resume', '#pm-restart', '#pm-menu', '#pm-sfx', '#pm-mus', '#pm-snd', '#pm-music', '[data-speed="2"]', '#pm-auto', '#pm-keys'):
        assert visible(g, sel), sel
    t0 = g.state()['t']; g.js('window.__dl.hold(false)'); g.page.wait_for_timeout(500)
    assert g.state()['t'] == t0, 'time stops while paused'
    g.key('Escape'); assert g.js('window.__dl.mode()') == 'play'
    g.key('p'); assert g.js('window.__dl.mode()') == 'paused'
    g.page.click('#resume'); assert g.js('window.__dl.mode()') == 'play'
    g.page.click('#b-pause'); assert g.js('window.__dl.mode()') == 'paused'
    g.page.wait_for_timeout(400); g.shot('pause-menu')
    g.page.click('#resume'); assert g.js('window.__dl.mode()') == 'play'


def test_restart_sector_asks_first_then_starts_the_sector_again(g):
    open_duel(g)
    g.step(20); assert g.state()['t'] > 20
    g.key('p'); g.page.click('#pm-restart')
    assert visible(g, '#pm-confirm') and g.js('window.__dl.mode()') == 'paused'
    g.page.click('#pm-no'); assert not visible(g, '#pm-confirm') and g.state()['t'] > 20, 'No changes nothing'
    g.page.click('#pm-restart'); g.key('Escape'); assert not visible(g, '#pm-confirm') and g.js('window.__dl.mode()') == 'paused', 'Esc backs out of the question first'
    g.page.click('#pm-restart'); g.page.click('#pm-yes')
    assert g.js('window.__dl.mode()') == 'play' and g.state()['t'] < 1, g.state()['t']


def test_back_to_menu_keeps_the_run_and_continue_returns(g):
    g.open('hold=1&seed=3'); g.page.click('#start')
    g.key('1')  # PER-339: key 1 picks the first mothership (Prospector)
    # a real run: pick the first sector on the map, then leave from the pause menu
    g.key('1')
    assert g.js('window.__dl.mode()') == 'play'
    jump = g.js('window.__dl.run().jump')
    g.key('p'); g.page.click('#pm-menu'); assert visible(g, '#pm-confirm')
    g.page.click('#pm-yes')
    assert g.js('window.__dl.mode()') == 'title'
    assert visible(g, '#continue'), 'the saved run can be continued'
    assert g.js('window.__dl.save().jump') == jump
    g.page.click('#continue'); assert g.js('window.__dl.mode()') == 'play'


def test_sound_music_volume_and_mute(g):
    open_duel(g); g.key('p')
    assert g.js('window.__dl.sound().on') and g.js('window.__dl.sound().music')
    g.page.click('#pm-snd'); assert not g.js('window.__dl.sound().on')
    assert 'muted' in g.js("document.getElementById('pm-snd').textContent")
    g.key('n'); assert g.js('window.__dl.sound().on'), 'the N key works in the menu and the button follows'
    g.page.click('#pm-music'); assert not g.js('window.__dl.sound().music')
    g.js("() => { const e = document.getElementById('pm-sfx'); e.value = 30; e.dispatchEvent(new Event('input', {bubbles: true})); }")
    g.js("() => { const e = document.getElementById('pm-mus'); e.value = 55; e.dispatchEvent(new Event('input', {bubbles: true})); }")
    assert g.js('window.__dl.sound().sfxVol') == 0.3 and g.js('window.__dl.sound().musicVol') == 0.55
    assert g.js("document.getElementById('pm-sfx-n').textContent") == '30%'
    g.page.reload(); g.page.wait_for_function('window.__dl && window.__dl.ready')
    assert g.js('window.__dl.sound().sfxVol') == 0.3 and g.js('window.__dl.sound().musicVol') == 0.55, 'volumes are kept'


def test_speed_and_autopilot_from_the_menu(g):
    open_duel(g); g.key('p')
    assert g.js('window.__dl.speed()') == 1
    g.page.click('[data-speed="2"]'); assert g.js('window.__dl.speed()') == 2
    assert 'on' in g.js("document.querySelector('[data-speed=\"2\"]').className")
    n = len(g.js('window.__dl.log()'))
    g.page.click('#pm-auto'); assert len(g.js('window.__dl.log()')) == n + 1, 'autopilot command logged'
    assert 'ON' in g.js("document.getElementById('pm-auto').textContent")
    g.page.click('#pm-auto'); assert 'off' in g.js("document.getElementById('pm-auto').textContent")
    g.page.click('[data-speed="1"]')


def test_keys_button_opens_the_key_list_and_menu_blocks_game_keys(g):
    open_duel(g); g.key('p')
    n = g.state()['fighters']; g.key('f'); g.step(0.1); assert g.state()['fighters'] == n, 'F does nothing in the menu'
    g.page.click('#pm-keys'); assert g.js('window.__dl.overlay()') == 'help'
    g.key('Escape'); assert g.js('window.__dl.overlay()') == '' and g.js('window.__dl.mode()') == 'paused'


def test_phone_pause_menu_fits_and_works_by_tap(g):
    open_duel(g)
    g.page.tap('#b-pause'); assert g.js('window.__dl.mode()') == 'paused'
    g.page.wait_for_timeout(400)
    bad = g.js("""() => { const bad = [], w = innerWidth, h = innerHeight;
      if (document.documentElement.scrollWidth > w + 1) bad.push('page wider');
      for (const e of document.querySelectorAll('#pausescr button, #pausescr input')) { const b = e.getBoundingClientRect(); if (!b.width || e.closest('[hidden]')) continue;
        if (b.left < -1 || b.right > w + 1) bad.push((e.id || e.className) + ' sideways'); if (b.height < 30) bad.push((e.id || e.textContent) + ' small ' + Math.round(b.height)); }
      const c = document.querySelector('#pausescr .pm'); const r = c.getBoundingClientRect(); if (r.right > w + 1 || r.left < -1) bad.push('card sideways');
      if (c.scrollHeight > c.clientHeight + 1 && r.height < h - 2) bad.push('card scrolls without filling the screen');
      return bad; }""")
    assert not bad, bad
    g.shot('phone-pause')
    g.page.tap('[data-speed="2"]'); assert g.js('window.__dl.speed()') == 2
    g.page.tap('#pm-restart'); g.page.tap('#pm-no')
    g.page.tap('#resume'); assert g.js('window.__dl.mode()') == 'play'


test_phone_pause_menu_fits_and_works_by_tap.viewport = {'width': 390, 'height': 844}
test_phone_pause_menu_fits_and_works_by_tap.touch = True
