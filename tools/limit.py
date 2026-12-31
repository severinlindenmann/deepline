"""The one limiter for every Deepline job that starts workers or browsers (PER-360).
Usage: sh tools/limit.sh <profile> [--timeout S] [--no-slot] [--local] -- command ...   (extra / extra-test: on an extra-power Mac when one is on)      (profiles: python3 tools/limit.py --profiles)
What it does, in this order:
  1. reaps old Deepline leftovers (tools/reap.py)
  2. takes the host-wide slot (heavy profiles, 1 by default; fcntl locks in the lock dir, so a dead job frees its slot by itself; waiting jobs queue and say who holds it)
  3. runs the command in its own process group, niced (nice 15, plus taskpolicy: background QoS for full, utility for the rest), with env DL_WORKERS / DL_JOBS / DL_BRAVE_MAX / NODE_OPTIONS
  4. a watchdog samples the process tree: kills a process over its RSS cap, kills the whole group over the total RSS, process-count or wall-clock cap
  5. kills the whole group on exit, Ctrl-C, SIGTERM; prints and records peak procs / RSS / CPU / Brave count.
No RLIMIT_AS (unreliable on macOS) and no RLIMIT_NPROC (it counts the whole user); the watchdog does that work."""
import fcntl, json, os, signal, subprocess, sys, time, pathlib, shutil

LOCKS = pathlib.Path(os.environ.get('DL_LOCKS', '/Volumes/Scratch/Personal/deepline-locks'))
SLOTS = int(os.environ.get('DL_SLOTS', '1'))  # Management PER-364: one heavy test run at a time on BATTLEBOX across all helpers
NODE_MAX = 4  # Management PER-364: at most 4 node workers per job
CORES = os.cpu_count() or 4
GB = 1 << 30
# name: workers, Brave shards (the job is stopped above twice that: a test may drive its own browser), slot needed, total RSS cap, per-process RSS cap, max processes, timeout s
PROFILES = {
    'test':  dict(workers=max(1, min(NODE_MAX, CORES // 4)), brave=0, slot=False, total=6 * GB, per=2 * GB, procs=60, timeout=600),
    'smoke': dict(workers=max(1, min(NODE_MAX, CORES // 4)), brave=0, slot=True, total=6 * GB, per=4 * GB, procs=60, timeout=2400),
    'full':  dict(workers=max(1, min(NODE_MAX, CORES // 2)), brave=0, slot=True, total=10 * GB, per=6 * GB, procs=80, timeout=4 * 3600),
    'e2e':   dict(workers=2, brave=2, slot=True, total=6 * GB, per=1500 << 20, procs=60, timeout=1800),
    'qa':    dict(workers=2, brave=2, slot=True, total=6 * GB, per=1500 << 20, procs=60, timeout=1800),
    'browser': dict(workers=1, brave=1, slot=True, total=4 * GB, per=1500 << 20, procs=40, timeout=1800),
    'measure': dict(workers=CORES, brave=0, slot=False, total=1 << 50, per=1 << 50, procs=10 ** 6, timeout=3 * 3600),  # no caps: only to measure a baseline
}


def ps_table():
    out = subprocess.run(['ps', '-axo', 'pid=,ppid=,pgid=,rss=,pcpu=,command='], capture_output=True, text=True).stdout
    rows = []
    for l in out.splitlines():
        p = l.split(None, 5)
        if len(p) == 6:
            rows.append((int(p[0]), int(p[1]), int(p[2]), int(p[3]) * 1024, float(p[4]), p[5]))
    return rows


def tree(rows, root, pgid):
    kids, seen = {}, {root}
    for r in rows: kids.setdefault(r[1], []).append(r[0])
    todo = [root]
    while todo:
        for k in kids.get(todo.pop(), []):
            if k not in seen: seen.add(k); todo.append(k)
    return [r for r in rows if r[0] in seen or r[2] == pgid]


def kill_group(pgid, root=None):
    """TERM then KILL for the whole group and every descendant (a group whose leader is dead can refuse killpg on macOS, so pids go one by one too)."""
    for sig in (signal.SIGTERM, signal.SIGKILL):
        pids = [r[0] for r in tree(ps_table(), root or pgid, pgid)]
        if not pids: return
        try: os.killpg(pgid, sig)
        except OSError: pass
        for pid in pids:
            try: os.kill(pid, sig)
            except OSError: pass
        if sig == signal.SIGTERM:
            time.sleep(1.0)


def take_slot(name, cmd, wait_max=5 * 3600):
    LOCKS.mkdir(parents=True, exist_ok=True)
    t0, last = time.time(), 0
    while True:
        for i in range(SLOTS):
            f = open(LOCKS / f'slot-{i}.lock', 'a+')
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError:
                f.close(); continue
            f.seek(0); f.truncate()
            f.write(json.dumps(dict(pid=os.getpid(), profile=name, cwd=os.getcwd(), cmd=' '.join(cmd)[:120], since=int(time.time())))); f.flush()
            return f
        if time.time() - t0 > wait_max: sys.exit('limit: no slot after waiting 5 h')
        if time.time() - last > 30:
            last = time.time()
            who = []
            for i in range(SLOTS):
                try: who.append(json.loads((LOCKS / f'slot-{i}.lock').read_text() or '{}'))
                except Exception: pass
            print(f'limit: waiting for a heavy-job slot ({SLOTS} host-wide); held by ' + '; '.join(f"pid {w.get('pid')} {w.get('profile')} in {w.get('cwd')} for {int(time.time() - w.get('since', time.time()))} s" for w in who), file=sys.stderr, flush=True)
        time.sleep(2)


def run(profile, cmd, timeout=None, slot=None):
    P = dict(PROFILES[profile])
    if timeout: P['timeout'] = timeout
    nested = os.environ.get('DL_LIMIT_ACTIVE') == '1'  # already inside a limited job: that one holds the slot and the caps
    env = dict(os.environ, DL_PROFILE=profile)
    if not nested:
        env.update(DL_LIMIT_ACTIVE='1', DL_WORKERS=str(P['workers']), DL_JOBS=str(P['brave'] or 1), DL_BRAVE_MAX=str(P['brave'] or (0 if profile != 'measure' else 100)),
                   NODE_OPTIONS=(env.get('NODE_OPTIONS', '') + f" --max-old-space-size={min(P['per'], 4 * GB) >> 20}").strip())
    else:
        P['timeout'] = int(os.environ.get('DL_DEADLINE', '0')) and max(60, int(os.environ['DL_DEADLINE']) - int(time.time())) or P['timeout']
    if not nested:
        subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name('reap.py'))], check=False)
    lockf = take_slot(profile, cmd) if (P['slot'] if slot is None else slot) and not nested else None
    if not nested: env['DL_DEADLINE'] = str(int(time.time() + P['timeout']))
    pre = ['nice', '-n', '15']
    # background QoS keeps a job on the efficiency cores only: right for the long full run, far too slow for a gate a helper waits on (PER-360)
    if sys.platform == 'darwin' and shutil.which('taskpolicy'): pre = (['taskpolicy', '-b'] if profile == 'full' else ['taskpolicy', '-c', 'utility']) + pre
    t0 = time.time()
    child = subprocess.Popen(pre + cmd, env=env, start_new_session=True)
    pgid = child.pid
    stop = {'why': None}
    def on_sig(n, f): stop['why'] = f'signal {n}'; kill_group(pgid)
    for s in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP): signal.signal(s, on_sig)
    peak = dict(procs=0, rss=0, cpu=0.0, brave=0)
    while child.poll() is None:
        time.sleep(1.0)
        rows = tree(ps_table(), child.pid, pgid)
        rss = sum(r[3] for r in rows); cpu = sum(r[4] for r in rows)
        brave = sum(1 for r in rows if '/MacOS/Brave Browser' in r[5] and '--type=' not in r[5])  # the browser itself, not its helpers or crashpad
        peak.update(procs=max(peak['procs'], len(rows)), rss=max(peak['rss'], rss), cpu=max(peak['cpu'], cpu), brave=max(peak['brave'], brave))
        big = max(rows, key=lambda r: r[3], default=None)
        if nested: continue
        if big and big[3] > P['per'] and 'Brave' not in big[5]:
            print(f'limit: killing pid {big[0]} ({big[3] >> 20} MB over the {P["per"] >> 20} MB cap): {big[5][:80]}', file=sys.stderr, flush=True)
            try: os.kill(big[0], signal.SIGKILL)
            except ProcessLookupError: pass
        why = None
        if rss > P['total']: why = f'group RSS {rss >> 20} MB over the {P["total"] >> 20} MB cap'
        elif len(rows) > P['procs']: why = f'{len(rows)} processes over the cap of {P["procs"]}'
        elif P['brave'] and brave > 2 * P['brave']: why = f'{brave} Brave instances over the cap of {2 * P["brave"]}'  # shards may each run a test that drives its own browser (lockstep, versus)
        elif time.time() - t0 > P['timeout']: why = f'timeout of {P["timeout"]} s'
        if why:
            print(f'limit: stopping the job: {why}', file=sys.stderr, flush=True); stop['why'] = why; kill_group(pgid); break
    child.wait()
    kill_group(pgid)  # leftovers of a normal exit too
    rc = child.returncode if not stop['why'] else 124
    line = dict(profile=profile, rc=rc, wall_s=round(time.time() - t0, 1), peak_procs=peak['procs'], peak_rss_mb=peak['rss'] >> 20, peak_cpu_pct=round(peak['cpu']), peak_brave=peak['brave'], cmd=' '.join(cmd)[:100], at=int(time.time()), stopped=stop['why'])
    print('LIMIT ' + ' '.join(f'{k}={v}' for k, v in line.items() if k not in ('cmd', 'at', 'stopped') or v), file=sys.stderr)
    try:
        with open(LOCKS / 'stats.jsonl', 'a') as f: f.write(json.dumps(line) + '\n')
    except Exception: pass
    if lockf: lockf.close()
    return rc


# Work that may run on the owner's spare MacBooks (extra power, Linux VMs) when one answers (PER-360, PER-377).
# Forced by name: 'extra' (balance full/search/tune/sens), 'extra-test' (sim unit tests), 'extra-smoke' (balance smoke on request),
# 'extra-e2e' / 'extra-qa' (browser suites with Playwright's own Linux Chromium/Firefox/WebKit, shards on both Macs).
# Automatic: the e2e suite (dl.py e2e) goes to a Mac whenever one answers; smoke goes only when the host is busy (load per core over DL_REMOTE_LOAD) or the heavy slot is taken.
# Always local: 'browser' (real Brave/Chrome, interactive) and 'measure'. No Mac on, or --local, or EXTRA_POWER=off: the local profile with its slot.
EXTRA = {'extra': 'full', 'extra-test': 'test', 'extra-smoke': 'smoke', 'extra-e2e': 'e2e', 'extra-qa': 'qa'}
AUTO_ALWAYS = ('e2e',)  # only the dl.py e2e suite; a QA matrix may use real Chrome or devices, so it goes remote only when asked (extra-qa)
AUTO_WHEN_BUSY = ('smoke',)  # the gate only prints; 'full' and 'test' stay local (they write baselines/files here, or take seconds)
LOCAL_ONLY = ('browser', 'measure')
EXTRA_POWER = os.environ.get('DL_EXTRA_POWER', '/Volumes/2TB_M2/Personal/.agents/skills/extra-power/extra-power')
EXTRA_WORKERS = 4  # the VM shares its 10 processors with other jobs (one job per 2 processors)
REMOTE_SHARDS = int(os.environ.get('DL_REMOTE_SHARDS', '4'))  # e2e shards at once on the Macs (extra-power spreads them: a Mac runs one job per 2 CPUs and 4 GB)
REMOTE_LOAD = float(os.environ.get('DL_REMOTE_LOAD', '0.5'))  # host load average per core above which smoke/full/test go to a Mac


def extra_on():
    if os.environ.get('EXTRA_POWER') == 'off' or not os.path.exists(EXTRA_POWER): return False
    try:
        return ': ON' in subprocess.run(['bash', EXTRA_POWER, 'status'], capture_output=True, text=True, timeout=25).stdout
    except Exception:
        return False


def slot_free():
    """True when a heavy-job slot can be taken right now (no waiting)."""
    LOCKS.mkdir(parents=True, exist_ok=True)
    for i in range(SLOTS):
        f = open(LOCKS / f'slot-{i}.lock', 'a+')
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); fcntl.flock(f, fcntl.LOCK_UN); f.close(); return True
        except OSError:
            f.close()
    return False


def route(name, local=False, nested=False, on=None, load=None, free=None):
    """The routing decision, pure (tested in test_limit.py): returns ('remote'|'local', why). on / load / free are callables or values for tests."""
    val = lambda x, f: x() if callable(x) else (f() if x is None else x)
    if local: return 'local', '--local'
    if nested: return 'local', 'already inside a limited job'
    if os.environ.get('EXTRA_POWER') == 'off': return 'local', 'EXTRA_POWER=off'
    if name in LOCAL_ONLY: return 'local', 'needs this Mac (real Brave/Chrome, interactive)'
    if name not in EXTRA and name not in AUTO_ALWAYS and name not in AUTO_WHEN_BUSY: return 'local', 'not a remote profile'
    if not val(on, extra_on): return 'local', 'no extra-power Mac answers'
    if name in EXTRA or name in AUTO_ALWAYS: return 'remote', 'a Mac answers'
    ld = val(load, lambda: os.getloadavg()[0] / CORES)
    if ld > REMOTE_LOAD: return 'remote', f'host load {ld:.2f} per core is over {REMOTE_LOAD}'
    if not val(free, slot_free): return 'remote', 'the heavy slot is taken'
    return 'local', 'host is quiet and the slot is free'


def remote_command(base, cmd):
    """The command as it runs on the Mac: e2e suites become N remote shards (the parent here only starts them and merges), the rest is sent as it is."""
    if base == 'e2e' and 'dl.py' in ' '.join(cmd) and ' e2e' in ' '.join(cmd):
        out, skip = [], False
        for k, w in enumerate(cmd):
            if skip: skip = False; continue
            if w == '--jobs': skip = True; continue
            out.append(w)
        return out + ['--remote', str(REMOTE_SHARDS)], True  # True = the command itself starts the remote runs
    pw = os.environ.get('DL_REMOTE_PLAYWRIGHT', 'playwright==1.64.1')  # the Macs have the browsers of this version only
    cmd = [pw if w == 'playwright' and k and cmd[k - 1] == '--with' else w for k, w in enumerate(cmd)]
    return ['bash', EXTRA_POWER, 'run', '--name', f'deepline-{base}', '--', 'env', 'DL_LIMIT_ACTIVE=1', f'DL_WORKERS={EXTRA_WORKERS}', f'DL_PROFILE={base}', *cmd], False


def main(argv):
    if argv[:1] == ['--profiles']:
        for k, v in PROFILES.items(): print(k, v)
        return 0
    if len(argv) < 3 or '--' not in argv:
        sys.exit(__doc__)
    i = argv.index('--'); head, cmd = argv[:i], argv[i + 1:]
    timeout = int(head[head.index('--timeout') + 1]) if '--timeout' in head else None
    name = head[0]
    base = EXTRA.get(name, name)
    if base in PROFILES and (name in EXTRA or name in AUTO_ALWAYS or name in AUTO_WHEN_BUSY or name in LOCAL_ONLY):
        remote = None
        where, why = route(name, local='--local' in head, nested=os.environ.get('DL_LIMIT_ACTIVE') == '1')
        if where == 'remote':
            remote, self_run = remote_command(base, cmd)
            if name in AUTO_ALWAYS and not self_run: remote = None
        if where == 'remote' and remote:
            print(f'limit: {name}: on extra power ({why})' + (f', {REMOTE_SHARDS} shards' if self_run else ''), file=sys.stderr, flush=True)
            return run(base, remote, timeout, False)  # for e2e the parent here only starts the shards and merges: no slot, no browser; the local caps still watch it
        if name in EXTRA and where == 'local': print(f'limit: {name}: running here as {base} ({why})', file=sys.stderr, flush=True)
        head[0] = base
    if head[0] not in PROFILES: sys.exit(f'limit: unknown profile {head[0]}; known: {", ".join(list(PROFILES) + list(EXTRA))}')
    return run(head[0], cmd, timeout, False if '--no-slot' in head else None)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
