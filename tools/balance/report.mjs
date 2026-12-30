// One-page HTML report: verdict, win rates with bands, fights, bugs, what moved (PER-343). Plain inline SVG, no dependencies.
import fs from 'node:fs';
const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const P = (x) => (x === null || x === undefined ? '-' : Math.round(x * 100) + ' %');

export function writeReport(file, { res, cmp, tgt, verdict }) {
  const ok = verdict.startsWith('PASS'), rows = Object.entries(res.agg).filter(([k]) => !k.startsWith('card-')).sort(([a], [b]) => a.localeCompare(b));
  const bar = (a) => { const W = 240, x = (v) => (v * W).toFixed(0); return `<svg width="${W + 4}" height="16" role="img" aria-label="win rate ${P(a.winRate)}"><rect width="${W}" height="16" fill="#eef1f5"/><rect width="${x(a.winRate)}" height="16" fill="#1f6feb"/><line x1="${x(a.ci[0])}" x2="${x(a.ci[1])}" y1="8" y2="8" stroke="#0b1f44" stroke-width="2"/></svg>`; };
  const html = `<!doctype html><meta charset="utf-8"><title>Deepline balance ${esc(res.mode)}</title>
<style>body{font:15px/1.45 system-ui,sans-serif;max-width:980px;margin:24px auto;padding:0 16px;color:#16202e}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:22px 0 6px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{padding:3px 8px;border-bottom:1px solid #e3e7ee;text-align:left;white-space:nowrap}th{color:#5a6678;font-weight:600}
.v{display:inline-block;padding:4px 12px;border-radius:4px;color:#fff;font-weight:700;background:${ok ? '#1a7f37' : '#c62828'}}.m{color:#5a6678;font-size:13px}.bad{color:#c62828;font-weight:600}.lo{color:#9a6700}</style>
<h1>Deepline balance: ${esc(res.mode)}</h1>
<p><span class="v">${esc(verdict)}</span></p>
<p class="m">${res.games} runs in ${res.secs} s on ${res.cores} cores, ${res.simHours} h of game time. Code ${esc(res.codeHash)}, git ${esc(res.git)}. Bars: win rate of whole runs with the 95 % range.</p>
<h2>Whole runs by player type</h2>
<table><tr><th>player / scenario</th><th>runs</th><th>win rate</th><th></th><th>fight 1</th><th>fight 2</th><th>fight 3</th><th>boss</th><th>won run, s</th><th>merges</th><th>bugs</th></tr>
${rows.map(([k, a]) => `<tr><td>${esc(k)}</td><td>${a.n}</td><td>${P(a.winRate)}</td><td>${bar(a)}</td>${a.fights.map(f => `<td>${P(f.rate)} <span class="m">${f.meanT ?? '-'}s</span></td>`).join('')}<td>${a.meanWinTime ?? '-'}</td><td>${a.merged}</td><td class="${a.bugs ? 'bad' : ''}">${a.bugs}</td></tr>`).join('')}</table>
<p class="m">Fight cells: share won of those who reached it, and mean fight length.</p>
<h2>Bugs</h2>${res.bugs.length ? `<table><tr><th>kind</th><th>count</th><th>first examples (reproduce: tools/balance repro &lt;player&gt; &lt;seed&gt; &lt;scenario&gt;)</th></tr>${res.bugs.map(b => `<tr><td class="bad">${esc(b.code)}</td><td>${b.count}</td><td style="white-space:normal">${b.examples.map(esc).join('<br>')}</td></tr>`).join('')}</table>` : '<p>None found.</p>'}
<h2>Targets</h2><table><tr><th>what</th><th>now</th><th>wanted</th><th></th></tr>${tgt.map(t => `<tr><td>${esc(t.text)}</td><td>${t.value ?? '-'}</td><td>${t.band[0]} to ${t.band[1]}</td><td class="${t.status === 'ok' ? '' : 'lo'}">${t.status}</td></tr>`).join('')}</table>
<h2>Against the baseline</h2>${cmp ? (cmp.moved.length ? `<table><tr><th>group</th><th>what</th><th>was</th><th>now</th><th></th></tr>${cmp.moved.map(m => `<tr><td>${esc(m.key)}</td><td>${esc(m.what)}</td><td>${esc(m.was ?? '')}</td><td>${esc(m.now ?? '')}</td><td class="${m.over ? 'bad' : ''}">${m.over ? 'over the limit' : ''}</td></tr>`).join('')}</table>` : '<p>Identical to the baseline.</p>') : '<p>No baseline saved for this mode yet.</p>'}
<h2>Content nobody used</h2><p>${res.unused.length ? res.unused.map(esc).join('<br>') : 'Every card, part and ship kind was used.'}</p>`;
  fs.writeFileSync(file, html);
}
