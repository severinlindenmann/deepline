"""Tests of the limiter (PER-360): python3 tools/test_limit.py   (no browser, about 25 s)
Checks: worker env, leftovers killed, RSS cap kills the hog, timeout, slot queue holds a second job, nested job keeps the outer caps, reap spares young/non-Deepline processes."""
import os, subprocess, sys, tempfile, time, pathlib
LIM = str(pathlib.Path(__file__).with_name('limit.py')); REAP = str(pathlib.Path(__file__).with_name('reap.py'))
LOCKS = tempfile.mkdtemp(prefix='dl-locks-')
ENV = dict(os.environ, DL_LOCKS=LOCKS, DL_SLOTS='1'); ENV.pop('DL_LIMIT_ACTIVE', None)
def lim(*a, **kw): return subprocess.run([sys.executable, LIM, *a], capture_output=True, text=True, env=kw.pop('env', ENV), **kw)
def alive(pid):
    try: os.kill(pid, 0); return True
    except OSError: return False
ok = 0
def check(name, cond, info=''):
    global ok; print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else f'  {info}')); ok += bool(cond)
    if not cond: check.bad += 1
check.bad = 0

r = lim('smoke', '--', 'sh', '-c', 'echo W=$DL_WORKERS J=$DL_JOBS A=$DL_LIMIT_ACTIVE')
cores = os.cpu_count() or 4
check('workers are cores/4 (at most 4) for smoke', f'W={max(1, min(4, cores // 4))} ' in r.stdout and 'A=1' in r.stdout, r.stdout + r.stderr)
check('peak numbers are printed', 'LIMIT profile=smoke' in r.stderr and 'peak_rss_mb=' in r.stderr, r.stderr)
r = lim('full', '--', 'sh', '-c', 'echo $DL_WORKERS')
check('workers are cores/2 (at most 4) for full, never all', int(r.stdout) == max(1, min(4, cores // 2)) < cores or cores == 1, r.stdout)

pidf = tempfile.mktemp()
lim('test', '--', 'sh', '-c', f'sleep 300 & echo $! > {pidf}; exit 0')
time.sleep(0.5); pid = int(open(pidf).read())
check('leftover child is killed when the job ends', not alive(pid))

t = time.time(); r = lim('test', '--timeout', '3', '--', 'sleep', '60')
check('timeout stops the job', r.returncode == 124 and time.time() - t < 15, r.stderr)


# RSS cap: a profile with a tiny cap through a test env override is not offered, so use the module directly
sys.path.insert(0, str(pathlib.Path(LIM).parent)); import limit
limit.LOCKS = pathlib.Path(LOCKS)
limit.PROFILES['tiny'] = dict(workers=1, brave=0, slot=False, total=1 << 40, per=150 << 20, procs=50, timeout=60)
t = time.time(); rc = limit.run('tiny', [sys.executable, '-c', 'x = bytearray(600 << 20); [x.__setitem__(i, 1) for i in range(0, len(x), 4096)]; import time; time.sleep(30)'])
check('process over its RSS cap is killed', time.time() - t < 20 and rc != 0, f'rc={rc} t={time.time() - t:.0f}')
limit.PROFILES['few'] = dict(workers=1, brave=0, slot=False, total=1 << 40, per=1 << 40, procs=5, timeout=60)
t = time.time(); rc = limit.run('few', ['sh', '-c', 'for i in 1 2 3 4 5 6 7 8; do sleep 30 & done; wait'])
check('too many processes stops the job', rc == 124 and time.time() - t < 20, f'rc={rc}')

# slot queue: one slot, the second job waits until the first is done
a = subprocess.Popen([sys.executable, LIM, 'smoke', '--', 'sleep', '4'], env=ENV, stderr=subprocess.DEVNULL); time.sleep(1.5)
t = time.time(); r = lim('smoke', '--', 'echo', 'second')
check('second heavy job waits for the slot', time.time() - t > 1.5 and 'second' in r.stdout, f'{time.time() - t:.1f}')
a.wait()
r = lim('smoke', '--', 'python3', LIM, 'full', '--', 'sh', '-c', 'echo W=$DL_WORKERS')
check('nested limiter keeps the outer caps and takes no second slot', f'W={max(1, min(4, cores // 4))}' in r.stdout, r.stdout + r.stderr)

# reap spares young and foreign processes
r = subprocess.run([sys.executable, REAP, '--dry', '--age', '0'], capture_output=True, text=True)
check('reap lists only Deepline orphans', all('deepline' in l.lower() or 'Brave' in l or 'tools/' in l for l in r.stderr.splitlines()), r.stderr)
sp = subprocess.Popen(['sleep', '100']); r = subprocess.run([sys.executable, REAP, '--age', '0'], capture_output=True, text=True); alive_ = sp.poll() is None; sp.kill()
check('reap never touches other processes', alive_)
r = lim('extra-test', '--', 'sh', '-c', 'echo P=$DL_PROFILE', env=dict(ENV, EXTRA_POWER='off'))
check('extra profile runs here when extra power is off', 'P=test' in r.stdout and 'running here as test' in r.stderr, r.stdout + r.stderr)
print(f'{ok} checks passed'); sys.exit(1 if check.bad else 0)
