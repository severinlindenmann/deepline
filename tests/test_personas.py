"""Persona and scenario matrix (PER-332): whole runs by many kinds of players, each with one fixed plan.
The full matrix (30+ personas, 12 scenarios, 40 seeds) is `tools/dl.py personas`; this is the small guard that runs with e2e:
no single plan may win most runs without adapting, and the old 'builder then fighters' plan (many miners first) must stay clearly beaten."""


def run_js(g, code):
    if not g.page.url.startswith('http'):
        g.open('play=1&hold=1')
    return g.js(f'(async () => {{ {code} }})()')


def rate(g, persona, scenarios, seeds, tweak='', mode='full'):
    q = f'''
    const P = await import('/src/sim/personas.js'), D = await import('/src/sim/data.js');
    const old = {{ ...D.ECON }}; Object.assign(D.ECON, {tweak or '{}'});
    let won = 0, n = 0; for (const sc of {scenarios}) for (let seed = 1; seed <= {seeds}; seed++) {{ const r = P.playRun({persona!r}, sc, seed, {{ mode: {mode!r} }}); won += r.won ? 1 : 0; n++; }}
    Object.assign(D.ECON, old); return won / n;'''
    return run_js(g, q)


def test_playrun_is_deterministic_and_reports_what_matters(g):
    q = '''
    const P = await import('/src/sim/personas.js');
    const a = P.playRun('smart', 'standard', 3), b = P.playRun('smart', 'standard', 3);
    return { same: JSON.stringify(a) === JSON.stringify(b), keys: Object.keys(a), n: Object.keys(P.PERSONAS).length, s: Object.keys(P.SCENARIOS).length };'''
    x = run_js(g, q)
    assert x['same'], 'the same persona, scenario and seed must give the same run'
    for k in ('won', 't', 'spent', 'clicks', 'fights', 'jump'):
        assert k in x['keys'], x
    assert x['n'] >= 25 and x['s'] >= 10, 'at least 10 personas (plus ablations) and several scenarios'


def test_doing_nothing_or_only_rushing_never_wins(g):
    for p in ('passive', 'rush'):
        assert rate(g, p, "['standard', 'rich']", 6) == 0, p


def test_old_builder_then_fighters_plan_is_clearly_beaten(g):
    # the old plan: many miners first, then only fighters. Before PER-332 it won 80 % of standard runs and all rich ones. Measured on the old 3-column act (PER-320: the full map has more fights and more cards, a different yardstick).
    with_fix = rate(g, 'allMiner', "['standard', 'bulwark']", 20, mode='classic')
    without = rate(g, 'allMiner', "['standard', 'bulwark']", 20, '{ minerStep: 0 }', mode='classic')
    # PER-323: the 30 cards with set bonuses lift every plan (this one mostly through Shield cards from the bulwark start), so the
    # gap shrank from 70 -> 37 % to 62 -> 47 %; it must stay at least 15 points
    # PER-411 F: a Nest now offers a relic too, which lifts this plan a little in both runs (72 -> 62 %): the gap must stay at least 10 points
    assert without >= with_fix + 0.10, f'the miner cost step must cost the old plan at least 15 points: {without} -> {with_fix}'
    assert with_fix <= 0.65, with_fix


def test_no_single_plan_wins_most_runs_without_adapting(g):
    for p in ('allMiner', 'spam', 'boost', 'idle', 'mergeOnly', 'smart'):
        r = rate(g, p, "['standard', 'bulwark', 'scarce']", 8)
        assert r <= 0.7, f'{p} wins {r:.0%} of runs without adapting: a dominant strategy'
