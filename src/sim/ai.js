// AI chip level 2 in a duel (PER-294): defence, Overdrive timing, merge hints (and merging by itself after the "merge" wish).
// Pure like auto.js: it acts only through the commands the player has too. Level 1 (mining, targeting) lives in duel.js.
import { hypot } from './dmath.js';
import { AI, MARK } from './data.js';

const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);

// api = { apply(s, cmd), merge(s), options(s), isFighter } from duel.js
export function aiThink(s, api) {
  const lvl = s.mods.ai || 0, P = s.player;
  if (lvl < 2 || s.t < (P.aiNext || 0)) return;
  P.aiNext = s.t + AI.every * (s.mods.aiSlow || 1) * (s.mods.autoEvery || 1);
  const mother = s.units.find(u => u.kind === 'mother');
  if (!mother) return;
  const fleet = s.units.filter(u => u.side === 0 && api.isFighter(u));
  const near = s.units.filter(u => u.side === 1 && u.kind === 'drone' && dist(u, mother) < 130).length;

  // Defence: a swarm at the mothership pulls the fleet home in a Ring; when it is gone the old formation comes back.
  // Never overrides a click of the player (manualUntil), like the autopilot.
  if (s.t >= (P.manualUntil || 0)) {
    if (near >= AI.homeDrones && !P.aiDefending) {
      P.aiDefending = true; P.aiFormation = P.formation === 'ring' ? (P.openForm || 'wall') : P.formation; // remember the open formation, never Ring itself
      api.apply(s, { type: 'formation', key: 'ring' });
      api.apply(s, { type: 'order', x: mother.x + 40, y: mother.y });
      say(s, 'Swarm at the mothership: fleet home');
    } else if (near === 0 && P.aiDefending) {
      P.aiDefending = false;
      if (P.aiFormation && P.aiFormation !== P.formation) api.apply(s, { type: 'formation', key: P.aiFormation });
    }
  }
  // Overdrive timing: fire it when it is full and a crowd is close to the fleet (or the mothership).
  if (P.overdrive >= 100 && P.odLeft <= 0 && fleet.length) {
    const cx = fleet.reduce((a, u) => a + u.x, 0) / fleet.length, cy = fleet.reduce((a, u) => a + u.y, 0) / fleet.length;
    const crowd = s.units.filter(u => u.side === 1 && u.kind !== 'core' && (dist(u, { x: cx, y: cy }) < 90 || dist(u, mother) < 100)).length;
    if (crowd >= AI.odCrowd && api.apply(s, { type: 'overdrive' })) say(s, 'Overdrive now');
  }
  // Merge: a hint now and then; after the "merge" wish the AI does it itself (a deal wish: every second time).
  const opts = api.options(s);
  if (opts.length) {
    const w = s.mods.aiMerge || 0;
    if (w >= 1 || (w > 0 && (P.aiMergeN = (P.aiMergeN || 0) + 1) % 2 === 0)) { if (api.merge(s)) say(s, 'Merged two ships'); }
    else if (s.t >= (P.aiHintAt || 0)) { P.aiHintAt = s.t + AI.hintEvery; P.hint = { text: mergeHint(opts[opts.length - 1], s.evo), until: s.t + 8 }; s.events.push({ type: 'ai', t: s.t, text: P.hint.text, hint: true }); }
  }
}
function say(s, text) { s.player.aiActs = (s.player.aiActs || 0) + 1; s.events.push({ type: 'ai', t: s.t, text }); }

// The hint names the ships (PER-322): 2 Mk I → Swarmer, 2 Lancer + crystal → Lancer III.
const mergeHint = (m, evo = {}) => `Merge ready: ${m.n || 2} ${MARK[m.from] || m.from}${m.crystal ? " + crystal" : ""} → ${MARK[evo[m.to] || m.to] || m.to} (M)`; // names the evolution when a card or part makes one (PER-322)
