"""Numbers in sim code that are not in src/sim/data/ (PER-347, step 7): candidates to move into a data table when a
ticket touches that code anyway (never all at once: each move must keep the golden trace and the balance baseline).
Skips 0, 1, 2, -1, 0.5, 60 (ticks per second), 100 (percent), array indexes and comments.
Usage: python3 tools/magic_numbers.py [file-filter] [--all]   (without --all: counts per file and the 12 busiest lines)"""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'sim'
SKIP = {'0', '1', '2', '0.5', '60', '100', '1e9', '1e-9'}
PURE_MATH = {'dmath.js', 'rng.js'}  # constants of the maths, not of the game
flt = next((a for a in sys.argv[1:] if not a.startswith('--')), '')
NUM = re.compile(r'(?<![\w.$\[])(\d+\.\d+|\.\d+|\d+)(?![\w.\]])')
total, per, lines = 0, {}, []
for f in sorted(ROOT.glob('*.js')):
    if f.name in PURE_MATH or flt not in f.name:
        continue
    for i, l in enumerate(f.read_text().splitlines(), 1):
        c = re.sub(r"//.*$|'(?:\\.|[^'])*'|\"(?:\\.|[^\"])*\"|`[^`]*`", "''", l)
        nums = [n for n in NUM.findall(c) if n not in SKIP]
        if nums:
            per[f.name] = per.get(f.name, 0) + len(nums); total += len(nums); lines.append((len(nums), f.name, i, nums))
print(f'{total} numbers outside src/sim/data/ in ' + ', '.join(f'{k} {v}' for k, v in sorted(per.items(), key=lambda x: -x[1])))
for n, f, i, nums in (lines if '--all' in sys.argv else sorted(lines, reverse=True)[:12]):
    print(f'  {f}:{i}  {" ".join(nums[:10])}')
