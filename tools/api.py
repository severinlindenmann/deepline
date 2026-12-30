"""Print the map of src/: one header line per module and its exports (for readers who should not open whole files).
Usage: python3 tools/api.py [folder-or-file filter]   e.g. python3 tools/api.py sim"""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent / 'src'
flt = sys.argv[1] if len(sys.argv) > 1 else ''
EXP = re.compile(r'^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)', re.M)
for f in sorted(ROOT.rglob('*.js')):
    rel = f.relative_to(ROOT).as_posix()
    if flt not in rel:
        continue
    t = f.read_text()
    head = next((l[2:].strip() for l in t.splitlines()[:3] if l.startswith('//')), '(no header line)')
    names = EXP.findall(t)
    print(f'{rel}  ({t.count(chr(10)) + 1} lines, {len(t)//1024} KB)\n  {head[:150]}')
    if names:
        print('  exports: ' + ', '.join(names))
