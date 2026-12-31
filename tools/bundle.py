"""Packs the game into one self-contained HTML file (all modules inline, each in its own scope).
Needed for orch publish links, which cannot load ES module imports.
Usage (in deepline/): python3 tools/bundle.py OUT_DIR   ->  OUT_DIR/index.html"""
import base64, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
IMP = re.compile(r"^import\s*\{([^}]*)\}\s*from\s*'([^']+)';\s*$", re.M)
STAR = re.compile(r"^export\s*\*\s*from\s*'([^']+)';\s*$", re.M)  # export * from './x.js'; (data.js, PER-347)
SIDE = re.compile(r"^import\s*'([^']+)';\s*$", re.M)  # import './x.js'; (run it for its effects, PER-347)
EXP = re.compile(r"^export\s+(?:async\s+)?(function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)", re.M)

order, seen = [], set()


def visit(path):
    path = path.resolve()
    if path in seen:
        return
    seen.add(path)
    text = path.read_text()
    for m in sorted([*IMP.finditer(text), *SIDE.finditer(text), *STAR.finditer(text)], key=lambda m: m.start()):  # in source order, like the browser
        visit(path.parent / m.group(m.lastindex))
    order.append(path)


def key(p):
    return p.relative_to(SRC).as_posix()


def convert(path):
    code = path.read_text()
    names = [n for _, n in EXP.findall(code)]
    for m in re.finditer(r'^export\s+(?:const|let)\s+[^\n]*', code, re.M):  # export const a = 1, b = 2: every name, not only the first (PER-347)
        top = m.group(0)
        while True:  # drop brackets and strings, so only top-level commas are left
            t = re.sub(r'\([^()]*\)|\{[^{}]*\}|\[[^\[\]]*\]|'"'"'[^'"'"'\n]*'"'"'|"[^"\n]*"|`[^`]*`', '', top)
            if t == top: break
            top = t
        names += [n for n in re.findall(r',\s*([A-Za-z_$][\w$]*)\s*=', top) if n not in names]
    code = EXP.sub(lambda m: m.group(0).replace('export ', '', 1), code)

    def imp(m):
        parts = []
        for item in m.group(1).split(','):
            item = item.strip()
            if not item:
                continue
            a, _, b = item.partition(' as ')
            parts.append(f'{a.strip()}: {b.strip()}' if b else a.strip())
        dep = key((path.parent / m.group(2)).resolve())
        return f"const {{ {', '.join(parts)} }} = __m['{dep}'];"

    code = IMP.sub(imp, code)
    code = SIDE.sub('', code)  # its module already ran, in order
    stars = [key((path.parent / m).resolve()) for m in STAR.findall(code)]
    code = STAR.sub('', code)
    if re.search(r'^\s*(import|export)\b', code, re.M):
        sys.exit(f'bundle: unsupported import/export form in {path}')
    spread = ''.join(f"...__m['{k}'], " for k in stars)
    return f"__m['{key(path)}'] = (() => {{\n{code}\nreturn {{ {spread}{', '.join(names)} }};\n}})();\n"


def main():
    out = pathlib.Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    visit(SRC / 'main.js')
    js = "(() => {\n'use strict';\nconst __m = {};\n" + ''.join(convert(p) for p in order) + '})();\n'
    html = (ROOT / 'index.html').read_text()
    tag = '<script type="module" src="src/main.js"></script>'
    assert tag in html, 'module script tag not found in index.html'
    # styles (PER-347): every <link rel="stylesheet" href="css/X.css"> becomes a <style> with that file, in the same order
    html = re.sub(r'<link rel="stylesheet" href="(css/[\w.-]+\.css)">', lambda m: '<style>\n' + (ROOT / m.group(1)).read_text() + '</style>', html)
    assert 'rel="stylesheet"' not in html, 'a stylesheet link the bundle does not inline'
    # fonts (PER-331): inline every url(assets/fonts/X.woff2) as a data URI, so the one file needs nothing else
    html = re.sub(r"url\((?:\.\./)?(assets/fonts/[\w.-]+\.woff2)\)", lambda m: 'url(data:font/woff2;base64,' + base64.b64encode((ROOT / m.group(1)).read_bytes()).decode() + ')', html)
    html = html.replace(tag, '<script>\n' + js.replace('</script', '<\\/script') + '</script>')
    (out / 'index.html').write_text(html)
    print(f'bundled {len(order)} modules into {out / "index.html"} ({len(html) // 1024} KB)')


if __name__ == '__main__':
    main()
