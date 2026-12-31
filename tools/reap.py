"""Kill Deepline leftovers: orphans (parent is init) older than 30 minutes that are headless Brave with the mock-keychain flag,
python or node processes started from a Deepline checkout (tools/dl.py, tools/balance/, tests/). Nothing else. Usage: python3 tools/reap.py [--dry] [--age SECONDS]"""
import os, re, subprocess, sys

def secs(e):  # ps etime: [[dd-]hh:]mm:ss
    d = 0
    if '-' in e: d, e = e.split('-'); d = int(d)
    p = [int(x) for x in e.split(':')]
    while len(p) < 3: p.insert(0, 0)
    return d * 86400 + p[0] * 3600 + p[1] * 60 + p[2]

def mine(cmd):
    if 'Brave Browser' in cmd and '--use-mock-keychain' in cmd and '--headless' in cmd: return True
    if re.search(r'(python[\d.]*|node)\b', cmd) and re.search(r'deepline.*/(tools/(dl|balance|nodetest|playtest|duel_two_browsers|ghost_two_browsers|gifs|perf|walkthrough)|tests/)|tools/balance/(worker|balance)\.m?js|tools/dl\.py', cmd): return True
    return False

def main(argv):
    dry = '--dry' in argv
    age = int(argv[argv.index('--age') + 1]) if '--age' in argv else 1800
    out = subprocess.run(['ps', '-axo', 'pid=,ppid=,etime=,command='], capture_output=True, text=True).stdout
    n = 0
    for l in out.splitlines():
        p = l.split(None, 3)
        if len(p) < 4: continue
        pid, ppid, et, cmd = int(p[0]), int(p[1]), p[2], p[3]
        if pid == os.getpid() or ppid != 1 or secs(et) < age or not mine(cmd): continue
        n += 1
        print(f'reap: {"would kill" if dry else "killing"} pid {pid} ({secs(et) // 60} min): {cmd[:90]}', file=sys.stderr)
        if not dry:
            try: os.kill(pid, 9)
            except OSError: pass
    return 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
