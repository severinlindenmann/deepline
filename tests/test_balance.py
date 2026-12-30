"""Balance gate (PER-343): the bug detectors fire on injected faults, and a smoke run of hundreds of whole games finds no bug and matches the baseline."""
import subprocess, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent


def balance(*args):
    r = subprocess.run(['sh', str(ROOT / 'tools' / 'balance.sh'), *args], capture_output=True, text=True, cwd=ROOT, timeout=300)
    return r.returncode, r.stdout + r.stderr


def test_detectors_fire_on_injected_faults(g):
    code, out = balance('selftest')
    assert code == 0 and 'checks passed' in out, out[-800:]


def test_smoke_gate_passes_against_baseline(g):
    code, out = balance('smoke')
    assert 'BUGS: none' in out, out[-1500:]
    assert code == 0 and 'GATE: PASS' in out, out[-1500:]
