"""Sample the host while a job runs (PER-360): python3 tools/hostload.py [--minutes 20] [--every 15] [--out file.csv]
Each row: time, host CPU busy % (top), load average, used RAM GB, python / node / Brave process counts, and the CPU % of the 5 busiest processes.
Ends with a summary line: mean and peak CPU busy, peak counts."""
import argparse, re, subprocess, sys, time

def sample():
    t = subprocess.run(['top', '-l', '2', '-n', '5', '-o', 'cpu', '-s', '1', '-stats', 'pid,command,cpu'], capture_output=True, text=True).stdout
    part = t[t.rfind('Processes:'):]  # the second sample: the first has no CPU split
    m = re.search(r'CPU usage: ([\d.]+)% user, ([\d.]+)% sys', part); busy = float(m[1]) + float(m[2]) if m else -1
    la = re.search(r'Load Avg: ([\d.]+)', part); mem = re.search(r'PhysMem: (\d+)([GM]) used', part)
    used = (int(mem[1]) / (1024 if mem[2] == 'M' else 1)) if mem else -1
    top5 = [' '.join(l.split()[:3]) for l in part.splitlines()[part.splitlines().index(next(l for l in part.splitlines() if l.startswith('PID'))) + 1:][:5]]
    ps = subprocess.run(['ps', '-axo', 'command='], capture_output=True, text=True).stdout.splitlines()
    py = sum(1 for c in ps if re.match(r'\S*[Pp]ython', c)); node = sum(1 for c in ps if re.match(r'\S*/node\b|node\b', c))
    brave = sum(1 for c in ps if '/MacOS/Brave Browser' in c and '--type=' not in c)
    return dict(t=time.strftime('%H:%M:%S'), busy=round(busy, 1), load=float(la[1]) if la else -1, used_gb=round(used, 1), python=py, node=node, brave=brave, top=' | '.join(top5))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--minutes', type=float, default=20); ap.add_argument('--every', type=float, default=15); ap.add_argument('--out')
    a = ap.parse_args(); rows = []; end = time.time() + a.minutes * 60
    out = open(a.out, 'w') if a.out else sys.stdout
    print('time,busy_pct,load,used_gb,python,node,brave,top5', file=out, flush=True)
    while time.time() < end:
        r = sample(); rows.append(r)
        print(','.join(str(r[k]) for k in ('t', 'busy', 'load', 'used_gb', 'python', 'node', 'brave')) + ',"' + r['top'] + '"', file=out, flush=True)
        time.sleep(max(0, a.every - 2))
    b = [r['busy'] for r in rows]
    print(f"SUMMARY samples={len(rows)} busy_mean={sum(b) / len(b):.0f}% busy_peak={max(b):.0f}% load_peak={max(r['load'] for r in rows)} python_peak={max(r['python'] for r in rows)} node_peak={max(r['node'] for r in rows)} brave_peak={max(r['brave'] for r in rows)}", file=out, flush=True)

if __name__ == '__main__':
    main()
