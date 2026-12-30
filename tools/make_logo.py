"""Make the Deepline icon and logo (PER-306) from pixel maps in the game palette.
Usage (in deepline/): python3 tools/make_logo.py
Writes assets/icon.svg, assets/logo.svg, assets/icon-180.png, assets/icon-512.png and patches the data between
<!--logo:start--> and <!--logo:end--> style markers in index.html (favicon, touch icon, title logo)."""
import base64, pathlib, re, struct, zlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
pal = dict(re.findall(r"(\w+): '(#[0-9a-fA-F]{6})'", (ROOT / 'src/render/palette.js').read_text()))
C = {'.': None, 'k': pal['ink'], 'v': pal['void'], 's': pal['steel2'], 'S': pal['steel4'], 'w': pal['steel6'],
     'c': pal['cyan1'], 'C': pal['cyan2'], 'W': pal['cyan3'], 'd': pal['cyan0'],
     'o': pal['fire1'], 'y': pal['fire4'], 'p': pal['hive7'], 'P': pal['hive9'], 'h': pal['hive5'], 'H': pal['hive3']}

# 24x24 icon built in layers: tile, hive planet, stars, deep line, fighter
def blank(n=24): return [['.'] * n for _ in range(n)]
def put(g, x, y, rows):
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch != '.' and 0 <= y + j < len(g) and 0 <= x + i < len(g[0]): g[y + j][x + i] = ch
g = blank()
# background tile: dark with steel border
for y in range(24):
    for x in range(24):
        g[y][x] = 'k'
for i in range(24):
    for e in (0, 23): g[e][i] = 's'; g[i][e] = 's'
for a, b in ((0, 0), (0, 23), (23, 0), (23, 23)): g[a][b] = '.'
# hive planet, lower right
HIVE = [
 "...HHHH...",
 ".HHhhhhHH.",
 ".HhppppphH",
 "Hhppp PPpH".replace(' ', 'P'),
 "HhpPPPPppH",
 "hpPPPPPpph",
 "hppPPPppph",
 "HhppppphhH",
 ".HhhhhhhH.",
 "..HHHHHH..",
]
put(g, 12, 12, HIVE)
# stars
for x, y in ((4, 4), (9, 3), (18, 5), (3, 11), (7, 17), (14, 20)): g[y][x] = 'S'
for x, y in ((6, 7), (16, 3)): g[y][x] = 'w'
# deep line: cyan streak from the left
for x in range(2, 13): g[13][x] = 'd'
for x in range(5, 12): g[12][x] = 'd'; g[14][x] = 'd'
for x in range(8, 13): g[13][x] = 'c'
# fighter facing right, flame behind
SHIP = [
 "...ss.....",
 "..sSSs....",
 "ooSSwwSs..",
 "yoCCwWWCs.",
 "ooSSwwSs..",
 "..sSSs....",
 "...ss.....",
]
put(g, 5, 10, [r.replace('s', 'S') for r in SHIP])

def svg_rects(grid, px=1, ox=0, oy=0):
    out = []
    for y, row in enumerate(grid):
        x = 0
        while x < len(row):
            ch = row[x]
            if C.get(ch):
                x2 = x
                while x2 + 1 < len(row) and row[x2 + 1] == ch: x2 += 1
                out.append(f'<rect x="{ox + x * px}" y="{oy + y * px}" width="{(x2 - x + 1) * px}" height="{px}" fill="{C[ch]}"/>')
                x = x2 + 1
            else: x += 1
    return ''.join(out)

icon_body = svg_rects(g)
icon_svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="240" height="240" shape-rendering="crispEdges">{icon_body}</svg>'
(ROOT / 'assets').mkdir(exist_ok=True)
(ROOT / 'assets/icon.svg').write_text(icon_svg)

# 5x7 pixel font for the wordmark
F = {
 'D': ["1111.", "1...1", "1...1", "1...1", "1...1", "1...1", "1111."],
 'E': ["11111", "1....", "1....", "1111.", "1....", "1....", "11111"],
 'P': ["1111.", "1...1", "1...1", "1111.", "1....", "1....", "1...."],
 'L': ["1....", "1....", "1....", "1....", "1....", "1....", "11111"],
 'I': ["111", ".1.", ".1.", ".1.", ".1.", ".1.", "111"],
 'N': ["1...1", "11..1", "11..1", "1.1.1", "1..11", "1..11", "1...1"],
}
for k, v in F.items(): F[k] = [r.replace('.', '0') for r in v]
word = 'DEEPLINE'
cols = []
for ch in word:
    rows = F[ch]; w = len(rows[0])
    cols.append((rows, w))
total = sum(w for _, w in cols) + len(cols) - 1
S = 4  # logo pixel size
W = total * S + 2 * S; H = 7 * S + 8 * S
parts = []
shade = ['W', 'C', 'C', 'c', 'c', 'd', 'd']  # vertical ramp top to bottom
x0 = S
for rows, w in cols:
    for j, r in enumerate(rows):
        for i, b in enumerate(r):
            if b == '1':
                parts.append(f'<rect x="{x0 + i * S}" y="{j * S}" width="{S}" height="{S}" fill="{C[shade[j]]}"/>')
    x0 += (w + 1) * S
# the deep line under the word, with a spark at the end
ly = 7 * S + 3 * S
parts.append(f'<rect x="{S}" y="{ly}" width="{total * S}" height="{S}" fill="{C["d"]}"/>')
parts.append(f'<rect x="{S}" y="{ly}" width="{total * S // 3}" height="{S}" fill="{C["C"]}"/>')
parts.append(f'<rect x="{total * S - 2 * S}" y="{ly}" width="{3 * S}" height="{S}" fill="{C["P"]}"/>')
logo_svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W + S} {ly + 2 * S}" shape-rendering="crispEdges" role="img" aria-label="Deepline">{"".join(parts)}</svg>'
(ROOT / 'assets/logo.svg').write_text(logo_svg)

# PNGs (no libraries): nearest-neighbour scale of the grid
def png(grid, size):
    n = len(grid); k = size // n; size = k * n
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            col = C.get(grid[y // k][x // k]) or pal['void']
            raw += bytes(int(col[i:i + 2], 16) for i in (1, 3, 5))
    def ch(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(bytes(raw), 9)) + ch(b'IEND', b'')
# full-bleed square for home screen (corners filled)
gs = [r[:] for r in g]
for a, b in ((0, 0), (0, 23), (23, 0), (23, 23)): gs[a][b] = 's'
p180 = png(gs, 180); p512 = png(gs, 504)
(ROOT / 'assets/icon-180.png').write_bytes(p180)
(ROOT / 'assets/icon-512.png').write_bytes(p512)

# patch index.html
html = (ROOT / 'index.html').read_text()
fav = 'data:image/svg+xml;base64,' + base64.b64encode(icon_svg.encode()).decode()
touch = 'data:image/png;base64,' + base64.b64encode(p180).decode()
head = (f'<!--logo:start--><link rel="icon" type="image/svg+xml" href="{fav}">'
        f'<link rel="apple-touch-icon" href="{touch}"><meta name="theme-color" content="{pal["void"]}"><!--logo:end-->')
if '<!--logo:start-->' in html: html = re.sub(r'<!--logo:start-->.*?<!--logo:end-->', lambda m: head, html, flags=re.S)
else: html = html.replace('<link rel="icon" href="data:,">', head)
logo_html = f'<!--logo2:start--><div class="logo" role="img" aria-label="Deepline">{logo_svg}</div><!--logo2:end-->'
if '<!--logo2:start-->' in html: html = re.sub(r'<!--logo2:start-->.*?<!--logo2:end-->', lambda m: logo_html, html, flags=re.S)
else: html = html.replace('<h1>DEEPLINE</h1>', logo_html + '<h1 class="sr">DEEPLINE</h1>', 1)
(ROOT / 'index.html').write_text(html)
print('ok', len(html))
