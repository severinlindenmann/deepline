// A smart-bot-shaped player with a vector of knobs, so an optimiser can search for the best (or most exploitative) plan (PER-343).
import { hypot } from '../../src/sim/dmath.js';
import { summary, mergeOptions } from '../../src/sim/duel.js';

export const PARAM_DEFAULT = { miners: 4, minerOre: 30, fighterOre: 25, queueMax: 2, attackPower: 16, keepAttack: 8, threat: 3, odUse: 100, think: 0.5, harvUntil: 200, spear: 1, retreatDist: 80 };
export const PARAM_RANGE = { miners: [1, 8, 1], minerOre: [20, 80, 1], fighterOre: [10, 80, 1], queueMax: [1, 5, 1], attackPower: [4, 40, 1], keepAttack: [2, 30, 1], threat: [1, 8, 1], odUse: [30, 100, 1], think: [0.2, 2, 0], harvUntil: [0, 400, 1], spear: [0, 1, 1], retreatDist: [40, 160, 1] };

export function paramBot(p = {}) {
  const P = { ...PARAM_DEFAULT, ...p };
  let nextThink = 0, attacking = false;
  return (s) => {
    if (s.t < nextThink) return [];
    nextThink = s.t + P.think;
    const m = summary(s), cmds = [];
    const mother = s.units.find(u => u.kind === 'mother');
    if (!mother || s.phase !== 'play') return [];
    if (m.miners < P.miners && m.ore >= P.minerOre && m.queue.length === 0) cmds.push({ type: 'build', kind: 'miner' });
    else if (m.ore >= P.fighterOre && m.queue.length < P.queueMax) cmds.push({ type: 'build', kind: 'fighter' });
    if (mergeOptions(s).length) cmds.push({ type: 'merge' });
    const threat = s.units.filter(u => u.side === 1 && u.kind === 'drone' && hypot(u.x - mother.x, u.y - mother.y) < 130).length;
    if (threat >= P.threat) { cmds.push({ type: 'order', x: mother.x + 40, y: mother.y }); if (attacking || s.player.formation !== 'ring') cmds.push({ type: 'formation', key: 'ring' }); attacking = false; }
    else if (m.power >= P.attackPower || (attacking && m.power >= P.keepAttack)) {
      const od = s.player.odLeft > 0 && P.spear;
      if (!attacking || od !== (s.player.formation === 'spear')) cmds.push({ type: 'formation', key: od ? 'spear' : 'wall' });
      attacking = true;
      const harv = s.units.find(u => u.kind === 'harvester'), spine = s.units.find(u => u.kind === 'spine'), core = s.units.find(u => u.kind === 'core');
      const t = harv && m.t < P.harvUntil ? harv : spine || core;
      if (t && m.order.targetId !== t.id) cmds.push({ type: 'order', x: t.x, y: t.y });
      if (m.overdrive >= P.odUse) cmds.push({ type: 'overdrive' });
    } else if (attacking) { attacking = false; cmds.push({ type: 'order', x: mother.x + 40, y: mother.y }, { type: 'formation', key: 'ring' }); }
    const miners = s.units.filter(u => u.kind === 'miner');
    const danger = s.units.some(d => d.kind === 'drone' && d.wave && miners.some(mm => hypot(mm.x - d.x, mm.y - d.y) < P.retreatDist));
    if (danger !== s.player.recall) cmds.push({ type: 'retreat' });
    return cmds;
  };
}
