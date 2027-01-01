// Simple players for tests and balance runs. Each returns commands for the current state.
import { hypot } from './dmath.js';
import { summary, mergeOptions } from './duel.js';

// "smart": plays like a decent first-time player who follows the hints.
export function smartBot() {
  let nextThink = 0, attacking = false;
  return (s) => {
    if (s.t < nextThink) return [];
    nextThink = s.t + 0.5;
    const m = summary(s), cmds = [];
    const mother = s.units.find(u => u.kind === 'mother');
    if (!mother || s.phase !== 'play') return []; // lost: the title demo bot used to throw here and stop the loop
    if (m.miners < 4 && m.ore >= 30 && m.queue.length === 0) cmds.push({ type: 'build', kind: 'miner' });
    else if (m.ore >= 25 && m.queue.length < 2) cmds.push({ type: 'build', kind: 'fighter' });
    if (mergeOptions(s).length) cmds.push({ type: 'merge' });
    const threat = s.units.filter(u => u.side === 1 && u.kind === 'drone' && hypot(u.x - mother.x, u.y - mother.y) < 130).length;
    const raiders = s.level.raidGuard && s.units.some(u => u.side === 1 && u.v === 'raider'); // PER-411: a Raid sector wants Ring while raiders are about
    if (raiders && s.player.formation !== 'ring') cmds.push({ type: 'formation', key: 'ring' });
    if (threat >= 3) { cmds.push({ type: 'order', x: mother.x + 40, y: mother.y }); if (attacking || s.player.formation !== 'ring') cmds.push({ type: 'formation', key: 'ring' }); attacking = false;
      if (m.overdrive >= 100 && s.player.odLeft <= 0 && threat >= 4) cmds.push({ type: 'overdrive', mode: 'bulwark' }); // PER-410: a big swarm at home: Bulwark (less damage, repair); at the core: Burst
    }
    else if ((m.power >= (s.level.boss ? 26 : 16) && (attacking || !s.units.some(u => u.side === 1 && u.elite))) || (attacking && m.power >= 8)) { // a careful player brings a bigger fleet to the boss
      const want = (s.player.odLeft > 0 || s.level.corePlate) && !s.units.some(u => u.kind === 'spine') ? 'spear' : 'wall'; // PER-411: an armoured core wants Spear // PER-318: Wall against spines and drones, Spear for the Overdrive burst at the open core
      if (s.player.formation !== want) cmds.push({ type: 'formation', key: want });
      attacking = true;
      const harv = s.units.find(u => u.kind === 'harvester');
      const spine = s.units.filter(u => u.kind === 'spine')[0];
      const core = s.units.find(u => u.kind === 'core');
      const t = harv && m.t < 200 ? harv : spine || core;
      if (t && (m.order.targetId !== t.id)) cmds.push({ type: 'order', x: t.x, y: t.y });
      if (m.overdrive >= 100) cmds.push({ type: 'overdrive' });
    } else if (attacking) { attacking = false; cmds.push({ type: 'order', x: mother.x + 40, y: mother.y }, { type: 'formation', key: 'ring' }); }
    // recall the miners while a swarm is close to them, send them back to work when it is gone
    const miners = s.units.filter(u => u.kind === 'miner');
    const danger = s.units.some(d => d.kind === 'drone' && d.wave && miners.some(m => hypot(m.x - d.x, m.y - d.y) < 80));
    if (danger !== s.player.recall) cmds.push({ type: 'retreat' });
    return cmds;
  };
}

// "passive": never does anything (the level must be lost this way).
export const passiveBot = () => () => [];

// "rush": only builds fighters and sends them at the core at once, no merging.
export function rushBot() {
  let next = 0;
  return (s) => {
    if (s.t < next) return []; next = s.t + 0.5;
    const cmds = [], core = s.units.find(u => u.kind === 'core');
    if (s.player.ore >= 25) cmds.push({ type: 'build', kind: 'fighter' });
    if (core) cmds.push({ type: 'order', x: core.x, y: core.y });
    return cmds;
  };
}

// "idle": switches the whole autopilot on once and never clicks again (a run with zero clicks in a duel).
export function idleBot() {
  let done = false;
  return () => { if (done) return []; done = true; return [{ type: 'auto', key: 'all', on: true }]; };
}
// "boost": autopilot plus the cheap clicks of a present player: Overdrive whenever it is ready (about 1 click a minute).
export function boostBot() {
  let done = false;
  return (s) => {
    const c = [];
    if (!done) { done = true; c.push({ type: 'auto', key: 'all', on: true }); }
    if (s.player.overdrive >= 100 && s.player.odLeft <= 0 && s.units.some(u => u.kind === 'drone' && u.wave)) c.push({ type: 'overdrive' });
    return c;
  };
}
