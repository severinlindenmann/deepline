"""Balance gate (PER-343): the bug detectors fire on injected faults, and a smoke run of hundreds of whole games finds no bug and matches the baseline."""
import subprocess, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent


def balance(*args, timeout=300):
    r = subprocess.run(['sh', str(ROOT / 'tools' / 'balance.sh'), *args], capture_output=True, text=True, cwd=ROOT, timeout=timeout)
    return r.returncode, r.stdout + r.stderr


def test_detectors_fire_on_injected_faults(g):
    code, out = balance('selftest')
    assert code == 0 and 'checks passed' in out, out[-800:]


def test_smoke_gate_passes_against_baseline(g):
    # PER-360: check.sh runs smoke first, so this is the cached answer there (instant); alone it computes on 4 workers inside the e2e job
    code, out = balance('smoke', '--cores', '4', timeout=2400)
    assert 'BUGS: none' in out, out[-1500:]
    assert code == 0 and 'GATE: PASS' in out, out[-1500:]
