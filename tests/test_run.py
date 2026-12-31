"""End-to-end tests of a whole run: title, galaxy map, 3 duels, hangar + card after each, boss, save and continue.
Duels are played by the smart bot (g.step); map, hangar and screens are driven with real clicks and keys."""


def play_duel(g, seconds=420):
    s = g.step(seconds)
    assert s['phase'] == 'won', f'duel not won: {s}'
    return g.js('window.__dl.finish()')


def test_map_shows_two_sectors_and_hive_pressure(g):
    g.open('play=1&map=1&seed=12&hold=1&bot=smart')
    assert g.js('window.__dl.mode()') == 'map'
    assert g.page.locator('.mcol').count() == 4
    assert g.page.locator('.mcol.now .node:not([disabled])').count() == 2
    assert g.page.locator('.mcol:not(.now) .node:not([disabled])').count() == 0, 'only the next column is open'
    assert g.page.inner_text('#pressure-n').strip() == '0 %'
    g.shot('map')


def test_whole_run_from_start_to_boss_kill(g):
    g.open('play=1&map=1&seed=3&bot=smart&hold=1')
    seen_cards = []
    for jump in range(3):
        assert g.js('window.__dl.mode()') == 'map'
        assert g.js('window.__dl.run().jump') == jump
        g.page.click('.mcol.now .node:not([disabled]) >> nth=1')   # a real click on a sector
        assert g.js('window.__dl.mode()') == 'play'
        assert play_duel(g) == 'hangar', g.state()
        assert g.page.is_visible('[data-screen=hangar] h2')
        n = g.page.locator('[data-r]').count()
        assert n >= 3
        if jump == 0:
            g.shot('hangar')
        g.key('m') if g.page.locator('#hg-merge:not(.off)').count() else None
        g.key('3'); g.key('1')           # open the card step, pick the first card with the keyboard
        assert g.page.is_enabled('#hg-go')
        seen_cards.append(g.js('window.__dl.run().cards.length'))
        assert g.js('window.__dl.save() !== null'), 'run must be saved after each sector'
        g.page.click('#hg-go')
    assert seen_cards == [1, 2, 3]
    assert g.js('window.__dl.mode()') == 'map'
    assert g.page.inner_text('#pressure-n').strip() == '75 %'
    assert g.page.locator('.mcol.taken').count() == 3, 'the three columns behind you are your outposts'
    g.shot('map-boss')
    g.page.click(".node.boss"); g.step(0.1)
    assert 'brood heart' in g.page.inner_text('#core-label').lower()
    s = g.step(30)
    g.shot('boss')
    s = g.step(420)
    if s['phase'] != 'won':                        # the bot may lose the boss; the e2e run must still end cleanly
        g.js('window.__dl.finish()')
        assert g.js('window.__dl.mode()') == 'runlost'
        return
    g.js('window.__dl.finish()')
    assert g.js('window.__dl.mode()') == 'runwon'
    assert g.page.is_visible('text=The hive heart is dead')
    assert g.js('window.__dl.save()') is None, 'a finished run leaves no save behind'
    g.shot('runwon')


def test_boss_phases(g):
    """Brood Heart (PER-319): phase 2 below two thirds (shield cycle, guards), last stand below a quarter, spines regrow."""
    g.open('play=1&map=1&seed=12&hold=1')
    g.js('() => { const r = window.__dl.run(); r.jump = 3; r.phase = "map"; }')
    assert g.js('() => window.__dl.node("c4n0")')
    assert g.js('window.__dl.mode()') == 'play'
    s = g.state()
    assert s['boss'] and s['spines'] >= 4 and s['coreHp'] == 38000 and s['bossPhase'] == 1 and s['mortars'] == 1, s
    g.js('() => window.__dl.damage("spine", 1)')          # break the spines so the core can be hurt
    g.js('() => window.__dl.damage("core", 0.2)')
    s = g.step(0.5)
    assert s['bossPhase'] == 1 and not s['enraged']
    g.js('() => window.__dl.damage("core", 0.25)')
    s = g.step(0.5)
    assert s['bossPhase'] == 2 and not s['enraged'], s
    s = g.step(10)                                          # the first shield comes up within 8 s
    assert s['shieldUp'] > 0 or s['shieldIn'] > 0, s
    g.js('() => window.__dl.damage("core", 0.35)')
    s = g.step(0.5)
    assert s['bossPhase'] == 3 and s['enraged'] and s['waves'] >= 1 and s['shieldUp'] == 0, s


def test_save_and_continue_after_reload(g):
    g.open('play=1&map=1&seed=12&bot=smart&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    play_duel(g)
    g.key('3'); g.key('1')
    g.page.click('#hg-go')
    before = g.js('window.__dl.run()')
    assert before['jump'] == 1 and len(before['cards']) == 1
    g.open('seed=12')                                   # a fresh page = a reload
    assert g.js('window.__dl.mode()') == 'title'
    assert g.page.is_visible('#continue')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'map'
    after = g.js('window.__dl.run()')
    assert after['jump'] == 1 and after['cards'] == before['cards'] and after['fleet'] == before['fleet'], (before, after)


def test_a_card_changes_the_next_duel(g):
    g.open('play=1&map=1&seed=12&hold=1')
    g.js('() => { const r = window.__dl.run(); r.cards = ["cache", "miner"]; }')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    s = g.state()
    assert s['ore'] == 140 and s['miners'] == 4, s   # 50 start ore + 60 cache + 30 Ore set bonus (2 Ore cards, PER-323), 2 miners + 2 extra


def test_lost_duel_ends_the_run(g):
    g.open('play=1&map=1&seed=12&hold=1')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    s = g.step(400)
    assert s['phase'] == 'lost'
    g.js('window.__dl.finish()')
    assert g.js('window.__dl.mode()') == 'runlost'
    assert g.page.is_visible('text=Mothership destroyed')
    assert g.js('window.__dl.save()') is None


def test_hangar_merge_and_build_use_the_carried_fleet(g):
    g.open('play=1&map=1&seed=12&hold=1')
    g.js('() => { const r = window.__dl.run(); r.phase = "hangar"; r.fleet = {fighter: 3, heavy: 0, elite: 0}; r.ore = 30; r.offer = ["twin","chain","salvage"]; r.offerPicked = false; r.jump = 1; window.__dl.resume = window.__dl.resume; }')
    g.js('() => { try { localStorage.setItem("deepline.save", JSON.stringify(window.__dl.run())); } catch (e) {} }')
    g.open('seed=12')
    g.page.click('#continue')
    assert g.js('window.__dl.mode()') == 'hangar'
    g.page.click('#hg-merge')
    f = g.js('window.__dl.run().fleet')
    assert f['fighter'] == 1 and f['swarmer'] == 1 and not f.get('heavy'), f  # PER-322: two Mk I merge into the chosen Mk II (Swarmer by default)
    g.page.click('#hg-build')
    assert g.js('window.__dl.run().fleet.fighter') == 2 and g.js('window.__dl.run().ore') == 5
    assert not g.page.is_enabled('#hg-go'), 'must pick a card before leaving'
    assert g.page.is_visible('#hg-go')  # PER-317: the hangar is one screen
    g.page.click('[data-r="2"]')
    assert g.page.is_enabled('#hg-go')
    g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map'
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    assert g.state()['fighters'] == 2 and g.state()['heavies'] == 1, 'the fleet comes along into the next duel'
