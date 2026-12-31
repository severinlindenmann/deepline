// Shell part: the pilot file page (rank, paint, lab, codex) and what a run adds to it (PER-325): data cores and codex entries.
import { S, A } from './state.js';
import { $, setMode, savePilot, sfx } from './core.js';
import { buyLab, seeCodex, paintOpen } from '../sim/pilot.js';
import { PAINTS, UNITS } from '../sim/data.js';
import { setPaint } from '../render/sprites.js';
import { pilotFileHtml } from '../ui/pilotfile.js';

export function applyPaint() { const a = PAINTS.find(x => x.id === S.pilot.paint); if (!a || !paintOpen(S.pilot, a.id)) { S.pilot.paint = ''; setPaint(''); } else setPaint(a.id ? a.color : ''); }
function render() { const el = $('pf-body'); el.innerHTML = pilotFileHtml(S.pilot); }
function open() { render(); setMode('pilotfile'); }
// what a run has shown the pilot so far: ships of your side and hive kinds seen in the duel, cards, relics and events met, the mothership
// noteLive runs a few times a second in a duel (no save), so ships that die early are seen too; noteCodex saves at the end of a duel
function noteLive(sim) { if (sim) for (const u of sim.units) { const id = u.side === 0 ? (u.kind !== 'mother' && UNITS[u.kind] ? 'ship:' + u.kind : '') : 'enemy:' + u.kind; if (id && !S.pilot.codex[id]) S.pilot.codex[id] = 1; } }
export function noteCodex(run, sim) {
  const ids = []; noteLive(sim);
  if (run) { ids.push('mother:' + (run.mother || 'prospector')); for (const c of [...(run.cards || []), ...(run.offer || [])]) ids.push('card:' + c); for (const r of [...(run.relics || []), ...(run.relicOffer || [])]) ids.push('relic:' + r); for (const e of run.seenEvents || []) ids.push('event:' + e); }
  seeCodex(S.pilot, ids); savePilot();
}
$('pf-open').onclick = open;
$('pf-back').onclick = () => setMode('title');
$('pf-body').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.buy) { if (buyLab(S.pilot, b.dataset.buy, Number(b.dataset.cost))) { sfx.play('upgrade'); savePilot(); render(); } else sfx.play('nope'); }
  else if (b.dataset.paint !== undefined && paintOpen(S.pilot, b.dataset.paint)) { S.pilot.paint = b.dataset.paint; applyPaint(); savePilot(); render(); }
};
Object.assign(A, { noteCodex, noteLive: () => noteLive(S.sim), applyPaint });
