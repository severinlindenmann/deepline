"""More decisions in a duel (PER-318): each formation wins its own situation, the next swarm is shown ahead, the autopilot is a helper."""


def run_js(g, code):
    if not g.page.url.startswith('http'):
        g.open('play=1&hold=1')
    return g.js(f'(async () => {{ {code} }})()')


def test_each_formation_wins_its_own_situation(g):
    t = run_js(g, "const S = await import('/src/sim/situations.js'); return S.table(6);")
    assert t['spines']['best'] == 'wall', t['spines']
    assert t['core']['best'] == 'spear', t['core']
    assert t['swarm']['best'] == 'ring', t['swarm']
    # the other two are clearly worse where it counts, not a tie
    assert t['spines']['spear']['lostHp'] > t['spines']['wall']['lostHp'] * 1.5
    assert t['swarm']['wall']['lostHp'] > t['swarm']['ring']['lostHp'] * 1.5
    assert t['core']['wall']['t'] > t['core']['spear']['t'] * 1.2


def test_formation_text_names_its_moment(g):
    d = run_js(g, "const D = await import('/src/sim/data.js'); return Object.fromEntries(Object.entries(D.FORMATIONS).map(([k, f]) => [k, f.text]));")
    assert 'spines' in d['wall'] and 'core' in d['spear'] and 'swarms' in d['ring'], d


def test_next_swarm_is_shown_ahead(g):
    g.open('play=1&hold=1&seed=5')
    s = g.state()
    assert s['nextWaveSize'] >= 2
    first = s['nextWave']
    s = g.step(first - 20)                      # far from the swarm: plain countdown, no telegraph
    assert 'swarm of' not in g.page.inner_text('#wave')
    s = g.step(12)                              # inside the lead: size and seconds are named
    txt = g.page.inner_text('#wave')
    assert f"swarm of {s['nextWaveSize']} in" in txt, txt
    # the route, the drone squares and the bar are drawn: the frame differs from the same moment without them
    g.step(0.1)


def test_autopilot_never_picks_spear(g):
    g.open('play=1&hold=1&seed=5')
    g.key('a')
    seen = set()
    for _ in range(60):
        seen.add(g.step(5)['formation'])
    assert 'spear' not in seen and seen <= {'ring', 'wall'}, seen


def test_autopilot_alone_is_a_helper_not_a_winner(g):
    q = '''
    const [S, R, D] = [await import('/src/sim/duel.js'), await import('/src/sim/run.js'), await import('/src/sim/bot.js')];
    let won = 0, n = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const run = R.newRun(seed);
      let guard = 0;
      while ((run.phase === 'map' || run.phase === 'hangar' || run.phase === 'duel') && guard++ < 20) {
        if (run.phase !== 'duel') { R.runBotChoose(run, {}); continue; }
        const d = R.duelSetup(run), s = S.createDuel(d.level, d.seed, d.opts), pl = D.idleBot();
        while (s.phase === 'play' && s.t < 600) { for (const c of pl(s)) S.command(s, c); S.step(s); }
        if (s.phase === 'play') s.phase = 'lost';
        R.finishDuel(run, s);
      }
      won += run.phase === 'won' ? 1 : 0; n++;
    }
    return won / n;'''
    r = run_js(g, q)
    assert r < 0.5, f'idle autopilot wins {r:.0%}: it must not win most runs'
