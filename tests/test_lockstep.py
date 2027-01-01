"""Lockstep (PER-296): the same seed and inputs give the same end state hash in two different browsers
(Brave = Chromium/V8, and WebKit = Safari's engine/JavaScriptCore), and a replay from seed + command log matches."""
import json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
GOLDEN = '46b73064'  # PER-409 autopilot rework (plans; a hurt mothership is defended first); before: 57d73f4c PER-407 fighter roles (Sniper stays back, Bulwark in front, Drones roam); before: PER-359 balance round (Overdrive, module prices, Heat 9-10, overtime); digest of 115 state hashes of 4 whole-run duels + 1 autopilot duel; change only when the rules change on purpose


def test_same_hash_in_two_browsers(g):
    r = subprocess.run([sys.executable, str(ROOT / 'tools' / 'lockstep.py')], capture_output=True, text=True, timeout=600, cwd=str(ROOT))
    assert r.returncode == 0, r.stderr[-500:]
    out = json.loads(r.stdout.strip().splitlines()[-1])
    ran = {k: v for k, v in out.items() if 'digest' in v}
    assert 'brave' in ran and 'webkit' in ran, f'need Brave and WebKit, got {out}'
    digests = {k: v['digest'] for k, v in ran.items()}
    assert len(set(digests.values())) == 1, f'browsers disagree: {digests}'
    assert all(v['replayOk'] for v in ran.values()), f'replay from the command log differs: {ran}'
    assert next(iter(digests.values())) == GOLDEN, f'hash changed (rules changed?): {digests}'


test_same_hash_in_two_browsers.local_only = True  # needs this Mac (Brave + WebKit side by side / the publish app): skipped on an extra-power Mac (PER-377)
