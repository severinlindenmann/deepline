"""End-to-end tests of one duel (the first sector of a run; `play=1` skips title and map). Run: uv run --with playwright python tools/dl.py e2e
Each test gets `g` (tools/dl.py Game): g.open(query), g.state(), g.step(seconds), g.key(k), g.click_world(x, y), g.shot(label).
Any browser error or failed resource load fails the test by itself."""


def phone(fn):
    fn.viewport = {'width': 390, 'height': 844}
    return fn


def test_title_screen_draws_the_scene(g):
    g.open()
    assert g.js('window.__dl.mode()') == 'title'
    g.page.wait_for_timeout(500)
    assert g.canvas_colours() > 60, 'canvas looks blank'
    assert g.page.is_visible('text=Launch')
    assert not g.page.is_visible('#objective'), 'HUD must be hidden on the title screen'
    g.shot('title')


def test_launch_and_miners_bring_ore(g):
    g.open('seed=3')   # a fixed seed: with a random one a first trip can take over 10 s (seed 8)
    g.page.click('text=Launch')
    g.page.click('[data-ms=prospector]')  # PER-339: a new run first asks for the mothership
    assert g.js('window.__dl.mode()') == 'map'
    g.page.click('.mcol.now .node >> nth=0')
    assert g.js('window.__dl.mode()') == 'play'
    s = g.step(20)
    assert s['stats']['ore'] > 0, 'miners brought no ore in 20 s'
    assert g.page.is_visible('#objective')


def test_keyboard_builds_a_fighter_and_hud_follows(g):
    g.open('play=1')
    before = g.state()['ore']
    g.key('f')
    s = g.state()
    assert s['queue'] == ['fighter'] and s['ore'] == before - 25
    s = g.step(2)
    assert s['fighters'] == 1
    assert g.page.inner_text('#ore') == str(s['ore'])


def test_merge_button_makes_a_heavy_and_tutorial_moves_on(g):
    g.open('play=1')
    g.key('f'); g.key('f')
    g.step(4)
    assert g.state()['fighters'] == 2
    g.page.click('#b-merge')
    g.page.wait_for_selector('#branch-ask [data-branch="swarmer"]', state='visible')   # PER-410: the first merge of a run asks for the branch
    assert g.state()['heavies'] == 0
    g.page.click('#branch-ask [data-branch="swarmer"]')
    s = g.step(0.1)
    assert s['heavies'] == 1 and s['fighters'] == 0
    assert '4 or more ships' in g.js('window.__dl.objective()')   # PER-291: a lone ship dies, so grow first
    for _ in range(6):
        g.step(10); g.key('f'); g.key('f')
    g.step(10)
    assert 'Click in space' in g.js('window.__dl.objective()')


def test_click_sends_fleet_and_click_on_enemy_focuses_it(g):
    g.open('play=1')
    g.click_world(300, 180)
    o = g.state()['order']
    assert o['mode'] == 'move' and abs(o['x'] - 300) <= 2 and abs(o['y'] - 180) <= 2
    core = [u for u in g.js('window.__dl.units()') if u['kind'] == 'core'][0]
    g.click_world(core['x'], core['y'])
    o = g.state()['order']
    assert o['mode'] == 'attack' and o['targetId'] == core['id']


def test_recall_and_overdrive(g):
    g.open('play=1')
    g.key('r')
    assert g.state()['recall'] is True, 'R recalls the miners'
    assert g.state()['order']['mode'] != 'retreat', 'fighters keep their order'
    g.key(' ')
    assert g.state()['odLeft'] == 0, 'overdrive must not fire before it is full'
    g.js('window.__dl.step(90)')
    s = g.state()
    if s['phase'] == 'play' and s['overdrive'] >= 100:
        g.key(' ')
        assert g.state()['odLeft'] > 0


def test_smart_player_wins_and_picks_a_reward(g):
    g.open('play=1&bot=smart&seed=3')
    s = g.step(300)
    assert s['phase'] == 'won', f'smart bot did not win: {s}'
    assert g.js('window.__dl.finish()') == 'hangar'
    assert g.js('window.__dl.mode()') == 'hangar'
    assert g.page.is_visible('[data-screen=hangar] h2')
    g.key('3'); g.key('2')
    assert g.page.is_visible('.card.picked')
    assert g.js('window.__dl.run().cards.length') == 1
    runs = g.js('window.__dl.runs()')
    assert runs and runs[-1]['won'] and runs[-1].get('reward'), runs[-1:]
    g.shot('won')


def test_doing_nothing_loses(g):
    g.open('play=1&seed=3')
    s = g.step(300)
    assert s['phase'] == 'lost', f'passive player did not lose: {s}'
    g.js('window.__dl.finish()')
    assert g.page.is_visible('text=Mothership destroyed')
    g.page.click('[data-screen=runlost] .go')
    assert g.js('window.__dl.mode()') == 'play' and g.state()['t'] < 1


def test_same_seed_and_inputs_give_the_same_game(g):
    hashes = []
    for _ in range(2):
        g.open('play=1&bot=smart&seed=11&hold=1')
        g.step(60)
        hashes.append(g.js('window.__dl.hash()'))
    assert hashes[0] == hashes[1], hashes


def test_frame_time_stays_low(g):
    g.open('play=1&bot=smart&seed=5')
    g.step(70)  # a busy moment with many ships
    g.page.wait_for_timeout(2500)
    p = g.js('window.__dl.perf()')
    assert p['frames'] > 30, p
    assert p['avgMs'] < 8, f'too slow: {p}'

test_frame_time_stays_low.local_only = True  # frame time means nothing on a shared VM without a GPU (PER-377)


@phone
def test_phone_layout_shows_all_actions(g):
    g.open()
    g.page.click('text=Launch')
    g.page.click('[data-ms=prospector]')  # PER-339: a new run first asks for the mothership
    g.page.click('.mcol.now .node >> nth=0')
    for b in ['#b-fighter', '#b-miner', '#b-merge', '#b-recall', '#b-od']:
        box = g.page.locator(b).bounding_box()
        assert box and box['y'] + box['height'] <= 844 and box['x'] >= 0 and box['x'] + box['width'] <= 390, f'{b} off screen: {box}'
    g.step(40)
    g.shot('phone')


def landscape(fn):
    fn.viewport = {'width': 844, 'height': 390}
    return fn


@landscape
def test_phone_landscape_hud_is_one_row_and_title_fits(g):   # PER-299
    g.open()
    box = g.page.locator('#start').bounding_box()
    assert box and box['y'] + box['height'] <= 390, f'Launch off screen: {box}'
    g.page.click('text=Launch')
    g.page.click('[data-ms=prospector]')  # PER-339: a new run first asks for the mothership
    g.page.click('.mcol.now .node >> nth=0')
    for b in ['#b-fighter', '#b-miner', '#b-merge', '#b-recall', '#b-od', '#b-auto', '[data-form=ring]']:
        bx = g.page.locator(b).bounding_box()
        assert bx and bx['y'] + bx['height'] <= 390 and bx['x'] >= 0 and bx['x'] + bx['width'] <= 844 and bx['height'] >= 40, f'{b}: {bx}'
    top = g.page.locator('#actions').bounding_box()
    assert top['y'] > 390 * 0.7, f'bottom bar too tall: {top}'


def test_tutorial_says_tap_on_touch_screens(g):
    """PER-302: a phone has no keys, so the objectives must not tell the player to press M."""
    g.open('play=1')
    if '/dist/' in g.page.url:
        return  # the one-file build has no separate modules to import
    out = g.js("""async () => { const t = await import('./src/ui/tutorial.js');
      return t.OBJECTIVES.map(o => t.touchText(o.text)); }""")
    for text in out:
        assert 'Press' not in text, text
    assert 'Tap <b>Fighter</b>' in out[0] and 'Tap <b>Merge</b>' in out[1]


def test_tutorial_keys_come_from_the_key_list(g):
    """PER-358: tutorial key hints are the real bindings (PER-345), so a rebound key shows in the objective."""
    g.open('play=1')
    if '/dist/' in g.page.url:
        return  # the one-file build has no separate modules to import
    out = g.js("""async () => { const t = await import('./src/ui/tutorial.js'), k = await import('./src/ui/keys.js');
      const a = t.OBJECTIVES.map(o => t.keyText(o.text)); k.setBinding('fighter', 'g'); const b = t.keyText(t.OBJECTIVES[0].text); k.setBinding('fighter', null);
      return { a, b }; }""")
    assert 'Press <b>F</b>' in out['a'][0] and 'Press <b>M</b>' in out['a'][1] and 'Press <b>Space</b>' in ' '.join(out['a'])
    assert 'Press <b>G</b>' in out['b']
    assert not any('{' in t for t in out['a']), out['a']
