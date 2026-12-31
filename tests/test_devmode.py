"""Dev mode (jump to the boss, end a duel) and old saves kept and updated (PER-290 feedback round).
Split out of test_feedback.py (PER-347)."""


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
    assert sv and sv['v'] == 9 and sv['mother'] == 'prospector' and sv['heat'] == 0 and sv['ai']['sulk'] == 0 and sv['ship'] == {'laser': 0, 'hull': 0, 'field': 0, 'ai': 0} and sv['modules'] == []
    assert sv['formation'] == 'wall' and sv['rank'] == 1 and sv['hard'] is False
    assert g.page.is_visible('#continue')
    g.page.evaluate("localStorage.removeItem('deepline.save')")
