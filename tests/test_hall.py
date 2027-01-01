"""Daily run, run history and Hall of fleets (PER-326): one click starts the day's run, first try counts, the end screen shows the
share card, the history keeps fleet, cards and route, a second try is practice."""

DAY = '2031-01-02'


def end_run(g, won=False):
    g.js('''(() => { const r = window.__dl.run(); r.history = [{ node: 'a', name: 'Vela', won: true, t: 95 }, { node: 'b', name: 'Orin', won: false, t: 70 }];
      r.jump = 1; r.stats.duels = 1; r.stats.time = 165; r.stats.kills = 20; r.stats.lost = 4; r.fleet.fighter = 3; r.fleet.heavy = 1; r.cards = ['plate'];
      r.phase = 'lost'; window.__dl.endRun(); })()''')


def test_daily_first_try_counts_and_share_card(g):
    g.open(f'hold=1&today={DAY}')
    assert g.page.inner_text('#daily').split('\n')[0].strip() in ('Daily run', 'Daily run D'), g.page.inner_text('#daily')
    g.page.click('#daily')
    seed, mother = g.js(f"(async () => {{ const H = await import('/src/sim/hall.js'); return [H.dailySeed('{DAY}'), H.dailyMother('{DAY}')]; }})()")
    run = g.js('window.__dl.run()')
    assert run['seed'] == seed and run['mother'] == mother and run['daily'] == {'day': DAY, 'counts': True}
    assert run['heat'] == 0 and run['rank'] == 1 and run['lab'] is None
    assert g.js('window.__dl.mode()') == 'map'
    end_run(g)
    assert g.js('window.__dl.mode()') == 'runlost'
    assert g.page.is_hidden('#lost-retry'), 'no retry in the counting daily try'
    text = g.page.input_value('#lost-share-text')
    assert text.splitlines()[0] == f'DEEPLINE daily {DAY}' and '1/7 sectors' in text and 'Time 2:45' in text and 'Fleet 3 Mk I, 1 Mk II' in text, text
    assert all(ord(c) < 0x2600 for c in text), 'no emoji in the share card'
    h = g.js('window.__dl.hall()')
    assert len(h) == 1 and h[0]['daily'] == DAY and h[0]['counts'] and [r['name'] for r in h[0]['route']] == ['Vela', 'Orin'] and h[0]['cards'] == ['plate']
    end_run(g)  # the end screen again (a reload of a finished run) saves nothing twice
    assert len(g.js('window.__dl.hall()')) == 1
    # reload: the try is used, the button says practice; the Hall shows the day, the best fleet and the route
    g.open(f'hold=1&today={DAY}')
    assert 'practice' in g.page.inner_text('#daily')
    g.page.click('#hall-open')
    body = g.page.inner_text('#hall-body')
    assert f'Daily run · {DAY}' in body and 'Best fleet' in body and 'Route: Vela > Orin (lost)' in body and 'Cards: Heavy rounds' in body, body[:600]
    assert g.page.input_value('#hall-share-text') == text
    assert g.page.locator('.hall-runs li.best').count() == 1
    g.page.click('#hall-daily')
    assert g.js('window.__dl.run()')['daily'] == {'day': DAY, 'counts': False}
    end_run(g)
    assert g.page.input_value('#lost-share-text').startswith(f'DEEPLINE daily {DAY} (practice)')
    assert g.page.is_visible('#lost-share')


def test_next_day_counts_again_and_normal_runs_go_in_the_history(g):
    g.open(f'hold=1&today={DAY}')
    g.js(f"localStorage.setItem('deepline.daily', JSON.stringify({{ day: '{DAY}' }}))")
    g.open('hold=1&today=2031-01-03')
    assert g.page.inner_text('#daily').split('\n')[0].strip() in ('Daily run', 'Daily run D'), g.page.inner_text('#daily')
    g.page.click('#quick')
    g.page.locator('[data-ms="prospector"]').click()
    end_run(g)
    h = g.js('window.__dl.hall()')
    assert len(h) == 1 and 'daily' not in h[0] and h[0]['mode'] == 'quick'
    assert g.page.input_value('#lost-share-text').startswith('DEEPLINE run ')
    assert g.js('window.__dl.best()')['fleet'] == {'fighter': 3, 'heavy': 1}
