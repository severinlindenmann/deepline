"""Ghost fleets (PER-295): a saved fleet of another player guards the hive in sector 2 and fights."""


def run_js(g, code):
    if not g.page.url.startswith('http'):
        g.open('play=1&hold=1')
    return g.js(f'(async () => {{ {code} }})()')


def test_ghost_only_in_sector_two_and_clean(g):
    x = run_js(g, '''
    const r = await import('/src/sim/run.js');
    const run = r.newRun(5);
    run.ghost = r.cleanGhost({ name: 'Ada <x>', rank: 2, fleet: { fighter: 40, heavy: 2, elite: -3 } });
    const cols = run.map.map(c => c.map(n => !!r.ghostFor(run, n)));
    return { cols, ghost: run.ghost, none: r.cleanGhost({ fleet: { fighter: 0 } }) };''')
    assert x['cols'][0] == [False] * len(x['cols'][0]) and all(x['cols'][1]), x
    assert x['ghost']['name'] == 'Ada x', x
    assert x['ghost']['fleet'] == {'fighter': 12, 'heavy': 2, 'elite': 0}, x
    assert x['none'] is None, x


def test_ghost_ships_fight_the_player(g):
    x = run_js(g, '''
    const d = await import('/src/sim/duel.js');
    const s = d.createDuel(1, 7, { fleet: { fighter: 1 }, ghost: { fighter: 4, heavy: 1, elite: 0 } });
    const plain = d.createDuel(1, 7, { fleet: { fighter: 1 } }), extra = s.units.length - plain.units.length;
    const n = () => s.units.filter(u => u.ghost && !u.dead).length, start = n();
    let hurtPlayer = 0;
    const f = s.units.find(u => u.side === 0 && u.kind === 'fighter'), g0 = s.units.find(u => u.ghost); f.x = g0.x + 30; f.y = g0.y; f.hp = f.maxhp = 9999;
    for (let i = 0; i < 60 * 10; i++) { d.step(s); if (f.hp < 9999) { hurtPlayer = 1; break; } }
    return { start, hurtPlayer, ghostSide: s.units.filter(u => u.ghost).every(u => u.side === 1), extra };''')
    assert x['start'] == 5 and x['ghostSide'] and x['extra'] == 5, x
    assert x['hurtPlayer'] == 1, 'the ghost never shot a player ship near it'
