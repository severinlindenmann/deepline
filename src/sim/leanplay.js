// Lean players and whole lean runs for tests and balance (PER-418). The bots use only what the 4 buttons can do: Fighter, Merge, Overdrive, Recall, and a tap that sends the fleet.
import { hypot } from './dmath.js';
import { smartBot } from './bot.js';
import { createDuel, step, command, summary, mergeOptions, shipOf } from './duel.js';
import { newLeanRun, leanDuelSetup, finishLean, leanNext } from './lean.js';
import { pickCard, suggestCard, currentNode } from './run.js';

// kind 'smart': builds, merges, goes home when a swarm is near, attacks with a big fleet, Overdrive on a crowd. 'tap': only builds and sends everything at the core at once.
export function leanBot(kind = 'smart') {
  if (kind === 'classic') return smartBot(); // the classic smart player; the sim ignores what the lean game has no button for
  let next = 0, attacking = false, sent = false;
  return (s) => {
    if (s.t < next) return [];
    next = s.t + 0.5;
    const m = summary(s), cmds = [], mother = s.units.find(u => u.kind === 'mother'), core = s.units.find(u => u.kind === 'core');
    if (!mother || !core || s.phase !== 'play') return [];
    if (m.ore >= 25 && m.queue.length < 2) cmds.push({ type: 'build', kind: shipOf(s).main });
    if (kind === 'tap') { if (!sent && m.power >= 4) { sent = true; cmds.push({ type: 'order', x: core.x, y: core.y }); } return cmds; }
    if (mergeOptions(s).length) cmds.push({ type: 'merge' });
    const threat = s.units.filter(u => u.side === 1 && u.kind === 'drone' && hypot(u.x - mother.x, u.y - mother.y) < 130).length;
    if (threat >= 3) { cmds.push({ type: 'order', x: mother.x + 40, y: mother.y }); attacking = false; }
    else if (m.power >= (s.level.boss ? 26 : (s.level.k < 0.2 ? 9 : 16)) || (attacking && m.power >= 8)) {
      const t = core; // tap the hive: the core itself
      attacking = true; if (m.order.targetId !== t.id) cmds.push({ type: 'order', x: t.x, y: t.y });
    } else if (attacking) { attacking = false; cmds.push({ type: 'order', x: mother.x + 40, y: mother.y }); }
    if (m.overdrive >= 100 && s.player.odLeft <= 0 && s.units.some(u => u.kind === 'drone' && u.wave)) cmds.push({ type: 'overdrive', mode: 'burst' });
    return cmds;
  };
}
// One whole lean run: { depth, times: [seconds of each sector], won: [..] } until a sector is lost (or maxDepth, a run that could go on for ever).
export function playLean(seed, bot = 'smart', maxDepth = 24, mother = 'prospector') {
  const run = newLeanRun(seed, 1, mother, null, true), times = [];
  while (run.phase === 'duel' && times.length < maxDepth) {
    const d = leanDuelSetup(run), s = createDuel(d.level, d.seed, d.opts), b = leanBot(bot);
    while (s.phase === 'play' && s.t < 900) { for (const c of b(s)) command(s, c); step(s); }
    times.push(Math.round(s.t));
    finishLean(run, s);
    if (run.phase !== 'hangar') break;
    pickCard(run, suggestCard(run)); leanNext(run);
  }
  return { depth: run.phase === 'lost' ? times.length - 1 : times.length, times, node: currentNode(run).col, lost: run.phase === 'lost' };
}
