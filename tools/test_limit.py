"""Tests of the limiter (PER-360): python3 tools/test_limit.py   (no browser, about 25 s)
Checks: worker env, leftovers killed, RSS cap kills the hog, timeout, slot queue holds a second job, nested job keeps the outer caps, reap spares young/non-Deepline processes."""
import os, subprocess, sys, tempfile, time, pathlib
LIM = str(pathlib.Path(__file__).with_name('limit.py')); REAP = str(pathlib.Path(__file__).with_name('reap.py'))
LOCKS = tempfile.mkdtemp(prefix='dl-locks-')
ENV = dict(os.environ, DL_LOCKS=LOCKS, DL_SLOTS='1', EXTRA_POWER='off')  # the checks below are about local behaviour; routing is tested as a pure function; ENV.pop('DL_LIMIT_ACTIVE', None)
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
# routing decision (PER-377): pure, no Mac needed
R = limit.route
os.environ.pop('EXTRA_POWER', None)
check('extra-e2e goes to a Mac when one answers', R('extra-e2e', on=True)[0] == 'remote')
check('e2e goes to a Mac by itself when one answers', R('e2e', on=True)[0] == 'remote')
check('e2e stays here when no Mac answers (fallback, never waits)', R('e2e', on=False) == ('local', 'no extra-power Mac answers'))
check('extra-smoke falls back here when no Mac answers', R('extra-smoke', on=False)[0] == 'local')
check('smoke goes to a Mac when the host load is high', R('smoke', on=True, load=0.9, free=True)[0] == 'remote')
check('smoke goes to a Mac when the heavy slot is taken', R('smoke', on=True, load=0.1, free=False)[0] == 'remote')
check('smoke stays here when the host is quiet and the slot is free', R('smoke', on=True, load=0.1, free=True)[0] == 'local')
check('smoke stays here when load is high but no Mac answers', R('smoke', on=False, load=2.0, free=False)[0] == 'local')
check('real Brave/Chrome (browser) never goes remote', R('browser', on=True, load=5, free=False)[0] == 'local')
check('--local wins', R('extra-e2e', local=True, on=True)[0] == 'local')
check('a nested job stays where its outer job runs', R('e2e', nested=True, on=True)[0] == 'local')
check('qa goes remote only when asked (extra-qa)', R('qa', on=True)[0] == 'local' and R('extra-qa', on=True)[0] == 'remote')
os.environ['EXTRA_POWER'] = 'off'
check('EXTRA_POWER=off forces local', R('extra-e2e', on=True)[0] == 'local')
os.environ.pop('EXTRA_POWER')
cmd, self_run = limit.remote_command('e2e', ['uv', 'run', 'python', 'tools/dl.py', 'e2e', '--jobs', '2'])
check('e2e command becomes remote shards (jobs dropped)', self_run and '--jobs' not in cmd and cmd[-2:] == ['--remote', str(limit.REMOTE_SHARDS)], cmd)
cmd, self_run = limit.remote_command('full', ['node', 'x.js'])
check('other commands are sent to the Mac as they are', not self_run and 'run' in cmd and cmd[-2:] == ['node', 'x.js'], cmd)
cmd, _ = limit.remote_command('qa', ['uv', 'run', '--with', 'playwright', 'python', 'tools/qa.py'])
check('remote commands pin the Playwright version of the Macs', 'playwright==1.64.1' in cmd and 'playwright' not in cmd[cmd.index('--with') + 1:cmd.index('--with') + 2], cmd)
r = lim('e2e', '--', 'sh', '-c', 'echo P=$DL_PROFILE', env={k: v for k, v in dict(ENV, DL_EXTRA_POWER='/nonexistent').items() if k != 'EXTRA_POWER'})
check('e2e falls back to the local profile when extra-power is missing', 'P=e2e' in r.stdout, r.stdout + r.stderr)
print(f'{ok} checks passed'); sys.exit(1 if check.bad else 0)
