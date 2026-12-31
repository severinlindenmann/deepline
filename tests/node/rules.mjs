// The project rules as a test (PER-347), so a slip shows in a second instead of in review:
// 1. src/sim is pure: no Math.sin/cos/tan/atan2/hypot/pow/exp/log/random, no Date, performance, DOM or storage (dmath.js and rng.js instead).
// 2. Layers: src/sim imports only src/sim; src/render and src/ui never import src/shell or main.js.
// 3. A part of src/shell imports no other shell part except state.js and core.js (the one-file bundle cannot do import cycles).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), SRC = join(ROOT, 'src');
const walk = (d) => readdirSync(d).flatMap(n => statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : n.endsWith('.js') ? [join(d, n)] : []);
const code = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/[^\n]*/g, '$1').replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, "''");
const bad = [];
const FORBIDDEN = /\bMath\.(sin|cos|tan|atan2|hypot|pow|exp|log|random)\b|\bDate\b|\bperformance\b|\b(document|window|localStorage|navigator|requestAnimationFrame)\b/;
for (const f of walk(SRC)) {
  const rel = relative(SRC, f), text = readFileSync(f, 'utf8');
  const imps = [...text.matchAll(/^(?:import|export)\s[^'\n]*?from\s*'([^']+)'|^import\s*'([^']+)'/gm)].map(m => relative(SRC, resolve(dirname(f), m[1] || m[2])));
  if (rel.startsWith('sim/')) {
    const lines = code(text).split('\n');
    lines.forEach((l, i) => { const m = FORBIDDEN.exec(l); if (m) bad.push(`${rel}:${i + 1} uses ${m[0]} (the sim must stay pure)`); });
    for (const i of imps) if (!i.startsWith('sim/')) bad.push(`${rel} imports ${i} (sim imports only sim)`);
  }
  if (rel.startsWith('render/') || rel.startsWith('ui/')) for (const i of imps) if (i.startsWith('shell/') || i === 'main.js') bad.push(`${rel} imports ${i} (render and ui never import the shell)`);
  if (rel.startsWith('shell/')) for (const i of imps) if (i.startsWith('shell/') && !['shell/state.js', 'shell/core.js'].includes(i)) bad.push(`${rel} imports ${i} (call it through A instead: no cycles)`);
}
if (bad.length) throw new Error('project rules broken:\n  ' + bad.join('\n  '));
console.log('project rules ok: sim pure, layers kept, no shell cycles');
