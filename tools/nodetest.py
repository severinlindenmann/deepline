"""Run the node tests (tests/node/*.mjs, sim only, no browser) in parallel. Node comes from PATH or the nodejs-wheel-binaries package.
Usage: uv run --quiet --with nodejs-wheel-binaries python tools/nodetest.py [name-filter]   (or: sh tools/nodetest.sh)"""
import concurrent.futures as cf, os, pathlib, shutil, subprocess, sys, time
ROOT = pathlib.Path(__file__).resolve().parent.parent
node = shutil.which('node')
if not node:
    import nodejs_wheel.executable as ex
    node = os.path.join(os.path.dirname(ex.__file__), 'bin', 'node')
if sys.argv[1:2] == ['--run']:  # run one node script with its arguments (tools/league_balance.sh, PER-417)
    sys.exit(subprocess.call([node, *sys.argv[2:]], cwd=str(ROOT)))
flt = sys.argv[1] if len(sys.argv) > 1 else ''
files = [f for f in sorted((ROOT / 'tests' / 'node').glob('*.mjs')) if flt in f.name]

def run(f):
    t = time.time()
    r = subprocess.run([node, str(f)], capture_output=True, text=True, cwd=str(ROOT), timeout=600)
    return f, r, time.time() - t

t0 = time.time(); bad = 0
with cf.ThreadPoolExecutor(max_workers=int(os.environ.get('DL_WORKERS', 2))) as ex_:
    for f, r, dt in ex_.map(run, files):
        ok = r.returncode == 0
        bad += not ok
        print(f"{'PASS' if ok else 'FAIL'} {f.name} ({dt:.1f} s)" + ('' if ok else '\n' + (r.stderr or r.stdout)[-800:]))
print(f'{len(files) - bad} of {len(files)} node tests passed in {time.time() - t0:.1f} s')
sys.exit(1 if bad else 0)
