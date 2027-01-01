// Shell part: daily run, run history and the Hall of fleets page (PER-326). Pure rules in sim/hall.js, HTML in ui/hall.js.
import { S, A } from './state.js';
import { $, Q, setMode, save, sfx } from './core.js';
import { kv } from '../kv.js';
import { newRun } from '../sim/run.js';
import { isDay, dailyRules, dailyCounts, hallEntry, bestEntry, addEntry } from '../sim/hall.js';
import { hallHtml, shareBox } from '../ui/hall.js';
import { rankOf } from '../sim/pilot.js';
import { cap } from '../ui/keys.js';

const pad = (n) => String(n).padStart(2, '0');
// the day in this browser's own time zone; ?today=YYYY-MM-DD fixes it for tests
export function today() { const q = Q.get('today'); if (isDay(q)) return q; const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const stamp = () => { const d = new Date(); return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const read = (k, dflt) => { try { const v = JSON.parse(kv.get(k) || 'null'); return v ?? dflt; } catch (e) { return dflt; } };
export const hallList = () => { const a = read('deepline.hall', []); return Array.isArray(a) ? a : []; };
const taken = () => read('deepline.daily', null); // { day } of the last daily try that counted
let board = null; // api/daily answer for today, fetched when the page opens

// title button: one click starts today's daily (first try counts: the try is taken at the start)
function dailyLabel() { const t = taken(), b = $('daily'); if (!b) return; const used = !dailyCounts(t, today()); b.innerHTML = (used ? 'Daily run · practice' : 'Daily run') + ` <kbd data-kbd="daily">${cap('daily')}</kbd>`; b.title = used ? 'Your try of today is used; this one is practice' : 'Same sectors for every pilot today; only the first try counts'; }
function startDaily() {
  const day = today(), R = dailyRules(day), counts = dailyCounts(taken(), day);
  if (counts) kv.set('deepline.daily', JSON.stringify({ day }));
  S.run = newRun(R.seed, R.rank, R.heat, R.mutator, R.mode, R.mother, R.lab);
  S.run.daily = { day, counts }; S.run.autoLock = true; // PER-409
  A.toast(counts ? 'Daily run: the same sectors for every pilot today. This try counts.' : 'Daily run as practice: your try of today is used.');
  A.meetGhost(); save(); dailyLabel(); A.enter();
}
// at the end of a run (runEnd): save it once in the history; the daily's first try also goes on the board of the day
function hallSave() {
  const run = S.run; if (!run || run.dev || run.hallSaved || Q.get('bot')) return;
  run.hallSaved = true;
  const e = hallEntry(run, stamp());
  kv.set('deepline.hall', JSON.stringify(addEntry(hallList(), e))); save();
  if (e.daily && e.counts && A.hasApi()) {
    const body = { pid: A.pid(), name: rankOf(S.pilot.xp).name, rank: rankOf(S.pilot.xp).rank, day: e.daily, won: e.won, jump: e.jump, sectors: e.sectors, total: e.total, time: e.time, fleet: e.fleet };
    fetch('api/daily', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).then(b => { if (b && b.board) board = b; }).catch(() => {});
  }
}
const bestRun = () => bestEntry(hallList());
const todayEntry = () => { const d = today(); return hallList().slice().reverse().find(e => e.daily === d && e.counts) || null; };

function render() {
  const day = today(), list = hallList();
  $('hall-body').innerHTML = hallHtml({ day, rules: dailyRules(day), mine: todayEntry(), taken: !dailyCounts(taken(), day), board: board && board.day === day ? board : null, list, best: bestEntry(list) });
  $('hall-daily').onclick = startDaily;
}
function open() {
  render(); setMode('hall');
  if (A.hasApi()) fetch('api/daily?day=' + today() + '&pid=' + A.pid(), { cache: 'no-store' }).then(r => r.json()).then(b => { if (b && b.board) { board = b; if (S.mode === 'hall') render(); } }).catch(() => {});
}
// the share card on the run end screens (daily or not) and on the Hall page
function shareShow(id) {
  const el = $(id); if (!el) return;
  const e = S.run && S.run.hallSaved ? hallList()[hallList().length - 1] : null;
  el.innerHTML = e ? shareBox(e, id) : ''; el.hidden = !e;
}
async function copyShare(textId) {
  const t = $(textId); if (!t) return;
  try { await navigator.clipboard.writeText(t.value); A.toast('Share card copied.'); sfx.play('card'); return; } catch (e) { /* the app's safe frame may block the clipboard */ }
  t.focus(); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  A.toast(ok ? 'Share card copied.' : 'Select the text and copy it.');
}
document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-share]'); if (b) copyShare(b.dataset.share); });
$('daily').onclick = startDaily;
$('hall-open').onclick = open;
$('hall-back').onclick = () => setMode('title');
Object.assign(A, { today, hallSave, hallList, bestRun, startDaily, openHall: open, shareShow, dailyLabel });
