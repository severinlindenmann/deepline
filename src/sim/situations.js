// Formation situations (PER-318): the same fleet fights the same enemy three times, once in each formation. Wall must win against
// spines, Spear against the open core, Ring against a swarm. Pure and deterministic; read by tests/test_formations.py and `tools/dl.py formations`.
import { createDuel, step, command } from './duel.js';
import { LEVELS, FORMATION_KEYS } from './data.js';

const FLEET = { fighter: 5, heavy: 2 };
const L1 = LEVELS[1];

// kind: 'spines' (two spines guard the core), 'core' (only the core and its drones), 'swarm' (a swarm flies at the mothership)
function setup(kind, form, seed) {
  const lvl = { ...L1, spines: kind === 'spines' ? L1.spines : [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0 } };
  const s = createDuel(lvl, seed, { fleet: FLEET, formation: form });
  s.hive.spawnT = 1e6;
  const mo = s.units.find(u => u.kind === 'mother'), core = s.units.find(u => u.kind === 'core');
  const fl = s.units.filter(u => u.side === 0 && u.kind !== 'miner' && u.kind !== 'mother');
  if (kind === 'swarm') {
    return { s, mo, core, fl };
  }
  fl.forEach((u, i) => { u.x = core.x - 150 + (i % 4) * 8; u.y = core.y - 20 + (i / 4 | 0) * 9; });
  const target = s.units.find(u => u.kind === 'spine') || core;
  command(s, { type: 'order', x: target.x, y: target.y });
  return { s, mo, core, fl };
}

export function fight(kind, form, seed = 1) {
  const { s, mo, core, fl } = setup(kind, form, seed);
  const hp0 = fl.reduce((a, u) => a + u.hp, 0), mhp0 = mo.hp;
  if (kind === 'swarm') { // 14 drones spawn at the core and fly at the mothership; the fleet waits at home
    s.hive.waveSize = 14; s.hive.waveT = 0.05;
    const L = s.level; L.hive = { ...L.hive, waveEvery: 1e6 };
  }
  const done = () => kind === 'spines' ? !s.units.some(u => u.kind === 'spine') : kind === 'core' ? !s.units.some(u => u.kind === 'core') : s.t > 3 && !s.units.some(u => u.kind === 'drone' && u.wave);
  while (s.phase === 'play' && s.t < 90 && !done()) step(s);
  const fleetHp = fl.reduce((a, u) => a + Math.max(0, u.hp), 0);
  return { kind, form, t: +s.t.toFixed(1), won: done(), lostHp: Math.round(hp0 - fleetHp + Math.max(0, mhp0 - mo.hp)), alive: fl.filter(u => u.hp > 0 && !u.dead).length };
}

// cost = hp lost + 2 x seconds (a slow fight lets the hive grow), +1000 when it was not won.
// average over seeds: { spines: { wall: {t, lostHp}, ... }, ... } and the best formation per situation (least hp lost, then time)
export function table(seeds = 6) {
  const out = {};
  for (const kind of ['spines', 'core', 'swarm']) {
    out[kind] = {};
    for (const f of FORMATION_KEYS) {
      let t = 0, lost = 0, won = 0;
      for (let seed = 1; seed <= seeds; seed++) { const r = fight(kind, f, seed); t += r.t; lost += r.lostHp; won += r.won ? 1 : 0; }
      out[kind][f] = { t: +(t / seeds).toFixed(1), lostHp: Math.round(lost / seeds), won };
    }
    for (const f of FORMATION_KEYS) { const x = out[kind][f]; x.cost = Math.round(x.lostHp + 2 * x.t + (x.won < seeds ? 1000 : 0)); }
    out[kind].best = FORMATION_KEYS.slice().sort((a, b) => out[kind][a].cost - out[kind][b].cost)[0];
  }
  return out;
}
