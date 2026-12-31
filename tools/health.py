"""Codebase health numbers (PER-347): size and rough tokens (bytes / 3.6) of every source file, the biggest first,
and what a typical ticket must read. Usage: python3 tools/health.py [--json]"""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
files = [p for p in [ROOT / 'index.html', *sorted((ROOT / 'src').rglob('*.js')), *sorted((ROOT / 'src').rglob('*.css')), *sorted(ROOT.glob('css/*.css'))] if p.exists()]
rows = []
for p in files:
    t = p.read_text()
    rows.append({'file': p.relative_to(ROOT).as_posix(), 'lines': t.count('\n') + 1, 'bytes': len(t.encode()), 'tokens': round(len(t.encode()) / 3.6),
                 'maxline': max((len(l) for l in t.splitlines()), default=0)})
rows.sort(key=lambda r: -r['bytes'])
tot = sum(r['bytes'] for r in rows)
big = [r for r in rows if r['lines'] > 400]
out = {'files': len(rows), 'bytes': tot, 'tokens': round(tot / 3.6), 'biggest': rows[0], 'over400lines': [r['file'] for r in big], 'rows': rows}
if '--json' in sys.argv:
    print(json.dumps(out, indent=1))
else:
    print(f"{out['files']} files, {tot // 1024} KB, about {out['tokens']} tokens; over 400 lines: {', '.join(out['over400lines']) or 'none'}")
    for r in rows[:15]:
        print(f"{r['file']:32} {r['lines']:5} lines {r['bytes'] // 1024:4} KB ~{r['tokens']:6} tokens  longest line {r['maxline']}")
