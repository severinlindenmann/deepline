"""PER-320: the bigger map. Routes between 3 to 4 nodes per column, the node types (elite, trade post, repair dock, event, unknown),
the quick run of 3 sectors, and old saves. Duels are played by the smart bot; map and screens with real clicks and keys."""
FULL = 'play=1&map=1&seed=12&hold=1&mode=full&bot=smart'


def open_full(g, extra=''):
    g.open(FULL + extra)
    assert g.js('window.__dl.mode()') == 'map'


def set_type(g, node_id, kind):
    g.js('([id, t]) => { const n = window.__dl.run().map.flat().find(x => x.id === id); n.type = t; }', [node_id, kind])


def go_to_second_column(g, kind):
    """Take the first node of column 1 (a real fight, played), then turn the first open node of column 2 into `kind`."""
    first = g.js('window.__dl.run().map[0][0].id')
    g.page.click(f'[data-node="{first}"]')
    s = g.step(420)
    assert s['phase'] == 'won', s
    g.js('window.__dl.finish()')
    g.key('3'); g.key('1')
    g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map'
    nxt = g.js('Array.from(document.querySelectorAll(".mcol.now .node:not([disabled])")).map(n => n.dataset.node)')
    assert nxt, 'a route must lead on'
    set_type(g, nxt[0], kind)
    g.js('() => window.__dl.run().map[1].forEach(n => { n.alt = null; })')
    return nxt[0]


def test_full_map_shape_and_routes(g):
    open_full(g)
    m = g.js('window.__dl.run().map')
    assert len(m) == 7, [len(c) for c in m]
    assert all(3 <= len(c) <= 4 for c in m[:-1]) and len(m[-1]) == 1
    kinds = {n['type'] for c in m for n in c}
    assert {'fight', 'boss'} <= kinds and len(kinds) >= 4, kinds
    ids = {n['id'] for c in m for n in c}
    for c in range(len(m) - 1):
        for n in m[c]:
            assert n['links'] and all(l in ids for l in n['links']), n
        reach = {l for n in m[c] for l in n['links']}
        assert reach == {n['id'] for n in m[c + 1]}, f'column {c + 2} has a node nobody leads to'
        assert sum(1 for n in m[c] if n['type'] in ('fight', 'elite', 'unknown')) >= 2
    assert any(len(n['links']) > 1 for c in m[:-1] for n in c), 'some nodes branch'
    assert g.page.locator('.mcol').count() == 7
    assert g.page.locator('.mcol.now .node:not([disabled])').count() == len(m[0])
    assert g.page.locator('svg#map-lines line').count() >= 10, 'routes are drawn'
    g.shot('map-full')


def test_routes_cross(g):
    # over some seeds at least one pair of neighbouring columns has crossing routes (a1 -> b2 and a2 -> b1)
    found = False
    for seed in range(1, 12):
        g.open(f'play=1&map=1&seed={seed}&hold=1&mode=full')
        m = g.js('window.__dl.run().map')
        for c in range(len(m) - 2):
            idx = {n['id']: n['idx'] for n in m[c + 1]}
            es = [(a['idx'] / len(m[c]), idx[b] / len(m[c + 1])) for a in m[c] for b in a['links']]
            if any((x1 < x2 and y1 > y2) for x1, y1 in es for x2, y2 in es):
                found = True
    assert found


def test_you_can_only_follow_a_route(g):
    g.open(FULL.replace('seed=12', 'seed=16'))  # seed 16 (PER-340: the trait list grew, so the maps changed; before: seed 13, PER-346)
    first = g.page.locator('.mcol.now .node:not([disabled]) >> nth=1').get_attribute('data-node')
    links = g.js('id => window.__dl.run().map.flat().find(n => n.id === id).links', first)
    g.page.click(f'[data-node="{first}"]')
    assert g.js('window.__dl.mode()') == 'play'
    s = g.step(420); assert s['phase'] == 'won'
    g.js('window.__dl.finish()'); g.key('3'); g.key('1'); g.page.click('#hg-go')
    open_ids = g.js('Array.from(document.querySelectorAll(".mcol.now .node:not([disabled])")).map(n => n.dataset.node)')
    assert open_ids and set(open_ids) == set(links), (open_ids, links)
    assert g.page.locator('.node.visited').count() == 1


def test_event_node_shows_choices_and_applies_one(g):
    open_full(g)
    node = go_to_second_column(g, 'event')
    g.js('() => { const r = window.__dl.run(); r.ore = 100; r.fleet = { fighter: 2, heavy: 0, elite: 0 }; }')
    g.page.click(f'[data-node="{node}"]')
    assert g.js('window.__dl.mode()') == 'event'
    assert g.page.locator('[data-ev]').count() >= 2
    assert g.page.inner_text('#ev-title').strip()
    g.shot('event')
    jump = g.js('window.__dl.run().jump')
    assert jump == 2, 'an event is a jump'
    g.key('2')
    assert g.js('window.__dl.mode()') == 'hangar', 'after the choice you land in the hangar'
    r = g.js('window.__dl.run()')
    assert r['event'] is None and r['hangarNote'] and r['offerPicked'] is True
    assert g.page.is_enabled('#hg-go'), 'no card to choose, you can leave'
    g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map'


def test_event_choice_you_cannot_pay_is_refused(g):
    open_full(g)
    node = go_to_second_column(g, 'event')
    g.js('() => { const r = window.__dl.run(); r.ore = 0; r.fleet = { fighter: 0, heavy: 0, elite: 0 }; r.seenEvents = ["distress", "derelict", "defector", "storm", "forge", "smuggler", "colony", "beacon", "graveyard", "oracle", "rift", "refugees", "nursery", "vault"]; }')
    g.page.click(f'[data-node="{node}"]')
    assert g.js('window.__dl.run().event') == 'toll'
    g.key('1')                      # pay 60 ore: not possible with 0 ore
    assert g.js('window.__dl.mode()') == 'event'
    g.key('3')                      # turn around: free, the next sector gets tougher
    assert g.js('window.__dl.run().next')['hiveHp'] == 0.1


def test_trade_post_sells_cards_and_cheaper_parts(g):
    open_full(g)
    node = go_to_second_column(g, 'shop')
    g.js('() => { window.__dl.run().ore = 500; }')
    g.page.click(f'[data-node="{node}"]')
    assert g.js('window.__dl.mode()') == 'hangar'
    assert g.js('window.__dl.run().shop') is True
    assert g.page.locator('[data-r]').count() == 3
    cards = g.js('window.__dl.run().cards.length')
    price = g.page.locator('[data-r] small >> nth=0').inner_text()
    assert 'ore' in price
    g.page.click('[data-r="0"]')
    r = g.js('window.__dl.run()')
    assert len(r['cards']) == cards + 1 and r['ore'] < 500 and len(r['sold']) == 1
    g.page.click('[data-r="0"]')    # bought already: nothing happens
    assert g.js('window.__dl.run().cards.length') == cards + 1
    g.page.click('#shop-crystal')
    assert g.js('window.__dl.run().crystal') >= 1
    base = g.js('window.__dl.run().ship.laser')
    assert g.js('window.__dl.upgrade("laser")') is True
    assert g.page.is_enabled('#hg-go'), 'a shop needs no card'
    g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map' and g.js('window.__dl.run().shop') is False


def test_repair_dock_rebuilds_fighters(g):
    open_full(g)
    node = go_to_second_column(g, 'dock')
    before = g.js('window.__dl.run()')
    g.page.click(f'[data-node="{node}"]')
    after = g.js('window.__dl.run()')
    assert g.js('window.__dl.mode()') == 'hangar'
    assert after['fleet']['fighter'] == before['fleet']['fighter'] + 4 and after['crystal'] == before['crystal'] + 1
    assert after['jump'] == before['jump'] + 1 and after['offer'] == []


def test_elite_node_is_harder_and_pays_a_rare_card(g):
    open_full(g)
    node = go_to_second_column(g, 'elite')
    g.page.click(f'[data-node="{node}"]')
    s = g.state()
    assert g.js('window.__dl.run().phase') == 'duel'
    normal = g.js('(id) => { const r = window.__dl.run(); const n = r.map.flat().find(x => x.id === id); return n.k; }', node)
    lvl = g.js('(id) => window.__dl.level(id)', node)
    assert lvl['subtitle'].startswith('Elite sector'), lvl
    s = g.step(420)
    if s['phase'] == 'won':
        g.js('window.__dl.finish()')
        assert g.js('window.__dl.run().offer.map(id => window.__dl.rarity(id))').count('common') < 3, 'an elite card offer has a rare one'


def test_unknown_node_is_revealed_when_you_jump(g):
    open_full(g)
    node = go_to_second_column(g, 'unknown')
    g.js('(id) => { const n = window.__dl.run().map.flat().find(x => x.id === id); n.alt = { name: "Hidden Reach" }; n.name = "Unknown signal"; }', node)
    g.page.click(f'[data-node="{node}"]')
    r = g.js('(id) => window.__dl.run().map.flat().find(x => x.id === id)', node)
    assert r['type'] != 'unknown' and r['name'] == 'Hidden Reach' and 'alt' not in r, r


def test_quick_run_has_three_sectors(g):
    g.open('seed=7&mode=quick')
    assert g.page.is_visible('#quick')
    g.page.click('#quick')
    g.page.click('[data-ms=prospector]')  # PER-339: a new run first asks for the mothership
    assert g.js('window.__dl.mode()') == 'map'
    r = g.js('window.__dl.run()')
    assert r['mode'] == 'quick' and len(r['map']) == 3 and len(r['map'][2]) == 1 and r['map'][2][0]['boss']
    assert g.page.locator('.mcol').count() == 3
    g.shot('map-quick')


def test_quick_run_from_start_to_boss(g):
    g.open('play=1&map=1&seed=5&hold=1&mode=quick&bot=smart')
    for col in range(2):
        a = g.js('Array.from(document.querySelectorAll(".mcol.now .node:not([disabled])")).map(n => [n.dataset.node, n.className])')
        pick = next((i for i, c in a if ' fight' in c), a[0][0])
        g.page.click(f'[data-node="{pick}"]')
        if g.js('window.__dl.mode()') == 'event':
            g.key('3'); g.key('2') if g.js('window.__dl.mode()') == 'event' else None
        if g.js('window.__dl.mode()') == 'play':
            s = g.step(420)
            if s['phase'] != 'won':
                return                            # the bot may lose; the screens must still end cleanly
            g.js('window.__dl.finish()')
        if g.js('window.__dl.mode()') == 'hangar':
            g.key('3'); g.key('1') if g.js('!window.__dl.run().offerPicked') else None
            g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map' and g.js('window.__dl.run().jump') == 2


def test_old_v6_save_is_migrated(g):
    g.open('seed=12')
    old = {"v": 6, "seed": 12, "rank": 1, "hard": False, "heat": 0, "mutator": "", "formation": "wall", "xpGained": 0, "phase": "map", "jump": 1, "nodeId": "c1n0",
           "map": [[{"id": "c1n0", "col": 1, "idx": 0, "name": "Ash Reach", "trait": "rich", "seed": 1}, {"id": "c1n1", "col": 1, "idx": 1, "name": "Orrery", "trait": "quiet", "seed": 2}],
                   [{"id": "c2n0", "col": 2, "idx": 0, "name": "Hollow Run", "trait": "nest", "seed": 3}, {"id": "c2n1", "col": 2, "idx": 1, "name": "Tide Nine", "trait": "rich", "seed": 4}],
                   [{"id": "c3n0", "col": 3, "idx": 0, "name": "Veil Fields", "trait": "quiet", "seed": 5}, {"id": "c3n1", "col": 3, "idx": 1, "name": "Lumen Drift", "trait": "rich", "seed": 6}],
                   [{"id": "c4n0", "col": 4, "idx": 0, "name": "Brood Heart", "trait": None, "boss": True, "seed": 7}]],
           "fleet": {"fighter": 2, "heavy": 1, "elite": 0}, "crystal": 1, "ore": 40, "salvage": 60, "ship": {"laser": 1, "hull": 0, "field": 0, "ai": 0},
           "ai": {"sulk": 0, "granted": 0, "refused": 0, "deals": 0, "asked": []}, "wish": "", "wishLeft": 0, "wishMods": [], "outposts": [{"id": "c1n0", "name": "Ash Reach", "trait": "rich", "col": 1, "type": "drill"}],
           "cards": ["plate"], "auto": {"build": False, "merge": False, "attack": False, "recall": False}, "offer": [], "offerPicked": True,
           "stats": {"duels": 1, "kills": 10, "lost": 1, "merged": 0, "time": 80, "ore": 50}, "history": [{"node": "c1n0", "name": "Ash Reach", "won": True, "t": 80, "lost": 1, "kills": 10}]}
    g.js('s => localStorage.setItem("deepline.save", s)', __import__('json').dumps(old))
    g.open('seed=12')
    assert g.page.is_visible('#continue')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'map'
    r = g.js('window.__dl.run()')
    assert r['v'] == 9 and r['mother'] == 'prospector' and r['mode'] == 'classic' and r['cards'] == ['plate'] and r['fleet']['heavy'] == 1
    assert g.page.locator('.mcol').count() == 4
    assert g.page.locator('.mcol.now .node:not([disabled])').count() == 2, 'the old map still offers two sectors'
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    assert g.js('window.__dl.mode()') == 'play'


def test_phone_map_scrolls_to_the_current_column_at_once(g):
    """PER-357: on a phone the map scrolled to the current column only in the next animation frame; until then (late on a busy
    phone) the boss column sat outside the map strip (the phone whole-run test saw it now and then: node boss 346..410 at 390x844)."""
    g.page.set_viewport_size({'width': 390, 'height': 844})
    g.open('hold=1&seed=3&mother=prospector&bot=smart')
    g.js('window.__dl.start()'); checked = []
    assert g.js('window.__dl.mode()') == 'map'
    for _ in range(3):  # jump ahead: win sectors without playing them
        nid = g.js("document.querySelector('.mcol.now .node:not([disabled])').dataset.node")
        g.js('i => window.__dl.node(i)', nid); g.step(420)
        if g.js('window.__dl.finish()') != 'hangar': break  # a lost sector ends the walk; the columns before it were checked
        g.js('window.__dl.pick(0)')
        r = g.js("""() => { window.__dl.leave(); const m = document.getElementById('map'), cur = m.querySelector('.mcol.now');
          return { mode: window.__dl.mode(), sl: m.scrollLeft, want: cur ? Math.min(Math.max(0, cur.offsetLeft - 8), m.scrollWidth - m.clientWidth) : 0, over: m.scrollWidth > m.clientWidth }; }""")
        if r['mode'] == 'event': g.js('window.__dl.eventPick(0)'); continue
        assert r['mode'] == 'map', r
        if not r['over']: checked.append(r)  # PER-405: the whole route fits the phone width now, so nothing needs to scroll
        if r['over']: checked.append(r); assert abs(r['sl'] - r['want']) <= 1, f'map not scrolled to the current column in the same frame: {r}'
    assert checked, 'the test did not reach a later column'
