"""Live 1v1 duel (PER-309): the two-player simulation is fair and replays exactly; two separate browsers play one whole
duel over the real app server (relay) and both end with the same result and fingerprint."""
import json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def run_js(g, code):
    if not g.page.url.startswith('http'):
        g.open('hold=1')
    return g.js(f'(async () => {{ {code} }})()')


def test_versus_field_is_mirrored_and_replay_matches(g):
    x = run_js(g, '''
    const V = await import('/src/sim/versus.js'); const D = await import('/src/sim/data.js');
    const s = V.createVersus(11);
    const left = s.rocks.filter(r => r.side === 0), right = s.rocks.filter(r => r.side === 1);
    const mirrored = left.every((r, i) => right[i].x === D.WORLD.w - r.x && right[i].y === r.y && right[i].ore === r.ore);
    V.command(s, 0, { type: 'auto', key: 'all' }); V.command(s, 1, { type: 'build', kind: 'fighter' });
    while (s.phase === 'play' && s.t < 900) { if (s.tick === 600) V.command(s, 1, { type: 'auto', key: 'all' }); if (s.tick === 2400) V.command(s, 1, { type: 'order', x: 560, y: 180 }); V.step(s); s.events.length = 0; }
    const r = V.replay(11, s.log, s.tick);
    const view = V.viewOf(s, 1), m0 = s.units.find(u => u.kind === 'mother');
    return { mirrored, n: left.length, phase: s.phase, winner: s.winner, t: s.t, same: V.hash(r) === V.hash(s), log: s.log.length,
             viewMine: view.units.filter(u => u.side === 0).length === s.units.filter(u => u.side === 1).length,
             noMathSin: !(await (await fetch('/src/sim/versus.js')).text()).match(/Math\\.(sin|cos|atan2|hypot|pow|exp)\\(/) };''')
    assert x['mirrored'] and x['n'] >= 10, x
    assert x['phase'] == 'over' and x['winner'] in (0, 1, 2) and x['t'] < 600, x
    assert x['same'] and x['log'] >= 3, x
    assert x['viewMine'] and x['noMathSin'], x


def test_no_live_duel_button_without_the_relay(g):
    g.open('')
    g.page.wait_for_timeout(500)
    assert g.js("document.getElementById('vs-go').hidden") is True


def test_two_browsers_play_one_live_duel_to_the_end(g):
    r = subprocess.run([sys.executable, str(ROOT / 'tools' / 'duel_two_browsers.py'), '--speed', '6'], capture_output=True, text=True, timeout=600, cwd=str(ROOT))
    assert r.returncode == 0, (r.stdout[-800:], r.stderr[-800:])
    out = json.loads([l for l in r.stdout.splitlines() if l.startswith('{')][-1])
    assert out['agree'] == [True, True] and out['hash'][0] == out['hash'][1] and out['winner'][0] == out['winner'][1], out


test_two_browsers_play_one_live_duel_to_the_end.local_only = True  # needs this Mac (Brave + WebKit side by side / the publish app): skipped on an extra-power Mac (PER-377)
