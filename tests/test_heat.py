"""Heat ladder and handicaps (PER-332): the "play again, harder" option after a run, and the old Veteran hive as Heat 1."""


def run_js(g, code):
    if not g.page.url.startswith('http'):
        g.open('play=1&hold=1')
    return g.js(f'(async () => {{ {code} }})()')


def test_heat_rules_add_up_and_only_change_the_hive(g):
    q = '''
    const D = await import('/src/sim/data.js'), R = await import('/src/sim/run.js');
    const node = { id: 'x', col: 2, idx: 0, name: 'T', trait: 'rich', seed: 5 };
    const L = [0, 1, 2, 3, 4, 5].map(h => D.sectorLevel(node, 2, h));
    const a = R.newRun(7, 1, 0), b = R.newRun(7, 1, 5, 'glass'), t = R.newRun(7, 1, true, 'nope');
    return { hp: L.map(l => l.hiveHp), ws: L.map(l => l.hive.waveStart), ad: L.map(l => l.adaptViolet), ore: L.map(l => l.startOre), el: L.map(l => l.hive.elite.amber),
      aShip: a.ship, bShip: b.ship, heat: [a.heat, b.heat, t.heat], hard: [a.hard, b.hard, t.hard], mut: [a.mutator, b.mutator, t.mutator], max: R.newRun(1, 1, 99).heat };'''
    x = run_js(g, q)
    assert x['hp'][1] == x['hp'][0] and x['hp'][2] > x['hp'][1] and x['hp'][5] > x['hp'][2], x   # Heat 2 and 5 add hive health
    assert x['ws'][1] == x['ws'][0] + 1 and x['ws'][2] == x['ws'][1], x                         # Heat 1: bigger swarms
    assert x['ad'][2] == x['ad'][0] and x['ad'][3] > x['ad'][2], x                              # Heat 3: the hive counters one ship type
    assert x['ore'][3] == x['ore'][0] and x['ore'][4] == -20 and x['ore'][5] == -20, x          # Heat 4: less ore
    assert x['el'][5] > x['el'][4] and x['el'][4] == x['el'][0], x                              # Heat 5: more elite drones
    assert x['aShip'] == x['bShip'], 'Heat never changes your ship'
    assert x['heat'] == [0, 5, 1] and x['hard'] == [False, True, True], x
    assert x['mut'] == ['', 'glass', ''], 'a handicap needs Heat 1 or more and a real id'
    assert x['max'] == 10, x   # PER-325: the ladder goes to Heat 10


def test_a_won_run_at_the_top_heat_opens_the_next_one(g):
    q = '''
    const P = await import('/src/sim/pilot.js'), D = await import('/src/sim/data.js'), n = D.HEAT.length;
    const p = P.newPilot(), seen = [P.heatAvailable(p, n)];
    p.wins = 1; seen.push(P.heatAvailable(p, n));                      // first win: Heat 1 opens
    const o1 = P.heatWon(p, { heat: 0 }, n), o2 = P.heatWon(p, { heat: 1 }, n); seen.push(P.heatAvailable(p, n));
    const o3 = P.heatWon(p, { heat: 1 }, n);                           // an old heat does not open more
    for (let h = 2; h < 12; h++) P.heatWon(p, { heat: h }, n);
    return { seen, o1, o2, o3, top: P.heatAvailable(p, n), xp: [P.xpFactor({ heat: 0 }), P.xpFactor({ heat: 1 }), P.xpFactor({ heat: 2, mutator: 'glass' })], migrated: P.migratePilot({ v: 1, xp: 5, runs: 1, wins: 0 }).heatMax };'''
    x = run_js(g, q)
    assert x['seen'] == [0, 1, 2] and x['o1'] is True and x['o2'] is True and x['o3'] is False, x
    assert x['top'] == 10 and x['xp'] == [1, 2, 4.5] and x['migrated'] == 0, x


def test_title_offers_heat_and_handicap_and_the_run_carries_them(g):
    g.open('hold=1')
    g.js('window.__dl.setPilot(0)')
    assert g.page.is_hidden('#hard') and g.page.is_hidden('#mut')
    g.js('window.__dl.setPilot(260)')
    g.page.click('#hard')
    assert 'Heat 1' in g.page.inner_text('#hard')
    assert g.page.is_visible('#mut')
    g.page.click('#mut')
    assert 'Glass fleet' in g.page.inner_text('#mut')
    g.page.click('#start')
    g.page.click('[data-ms=prospector]')  # PER-339: a new run first asks for the mothership
    r = g.js('window.__dl.run()')
    assert r['heat'] == 1 and r['mutator'] == 'glass' and r['hard'] is True, r
    d = g.js("import('/src/sim/run.js').then(R => { const run = window.__dl.run(); R.chooseNode(run, R.availableNodes(run)[0].id); return R.duelSetup(run).opts.mods.fighterHp; })")
    assert d == 0.7, d
    g.js('window.__dl.setPilot(0)'); g.js('window.__dl.heat(0)')
    g.js("localStorage.removeItem('deepline.save')")


def test_old_v5_save_gets_a_heat(g):
    q = '''const r = await import('/src/sim/run.js'); const a = r.newRun(2); a.v = 5; delete a.heat; delete a.mutator; a.hard = true;
    const b = r.newRun(2); b.v = 5; delete b.heat; delete b.mutator; b.hard = false;
    const x = r.migrateRun(a), y = r.migrateRun(b); return { x: [x.v, x.heat, x.mutator], y: [y.v, y.heat] };'''
    assert run_js(g, q) == {'x': [9, 1, ''], 'y': [9, 0]}


def test_won_screen_offers_again_harder(g):
    g.open('hold=1')
    g.js('window.__dl.setPilot(260)')
    g.open('dev=1&at=won&hold=1&rank=4')
    assert g.js('window.__dl.mode()') == 'runwon', g.js('window.__dl.mode()')
    assert g.page.is_visible('#won-harder'), 'a Commander can go again on Heat 1'
    assert 'Heat 1' in g.page.inner_text('#won-harder')
    g.page.click('#won-harder')
    assert g.js('window.__dl.run().heat') == 1
    g.js('window.__dl.setPilot(0)'); g.js('window.__dl.heat(0)')
    g.js("localStorage.removeItem('deepline.save')")


def test_a_new_pilot_gets_cadet_help_until_the_first_win(g):
    # PER-366: persona playtests lost sector 1 every time; a pilot without a won run starts gentler at Heat 0 (not in play=1 tests, not on Heat)
    g.open('hold=1')
    g.js("localStorage.removeItem('deepline.save')")
    g.js('window.__dl.setPilot(0)'); g.js('window.__dl.heat(0)')
    g.page.click('#start')
    g.page.click('[data-ms=prospector]')
    r = g.js('window.__dl.run()')
    assert r.get('cadet') is True, r
    assert 'Cadet help' in g.page.inner_text('#net-line'), 'the map tells the new pilot'
    lv = g.js("import('/src/sim/run.js').then(R => { const run = window.__dl.run(); R.chooseNode(run, R.availableNodes(run)[0].id); return R.duelSetup(run).level; })")
    assert lv['cadet'] == 1 and lv['startOre'] == 20, lv
    g.js("localStorage.removeItem('deepline.save')")


def test_tests_with_play1_keep_the_normal_hive(g):
    g.open('play=1&hold=1')
    assert not g.js('window.__dl.run()').get('cadet'), 'play=1 keeps the normal hive unless cadet=1'
    g.open('play=1&hold=1&cadet=1')
    assert g.js('window.__dl.run()').get('cadet') is True
    g.js("localStorage.removeItem('deepline.save')")
