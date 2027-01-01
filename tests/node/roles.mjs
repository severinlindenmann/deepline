// Fighter roles (PER-407): Sniper keeps its distance, Bulwark flies in the enemy face, Drones hunt on their own.
import { createDuel, step } from '../../src/sim/duel.js';
import { LEVELS, UNITS } from '../../src/sim/data.js';

const must = (c, m) => { if (!c) throw new Error(m); };
function run(kind, dx, steps) {
  const L = LEVELS[1], lvl = { ...L, spines: [], hive: { ...L.hive, firstWave: 1e6, harvesters: 0 } };
  const s = createDuel(lvl, 3, { fleet: { [kind]: 1 } });
  s.hive.spawnT = 1e6;
  const mo = s.units.find(u => u.kind === 'mother');
  s.units = s.units.filter(u => u.side === 0 || u.kind === 'core');
  const u = s.units.find(x => x.kind === kind);
  u.x = mo.x + 20; u.y = mo.y;
  const core = s.units.find(x => x.kind === 'core');
  const f = { ...core, id: s.nextId++, kind: 'drone', hp: 1e6, maxhp: 1e6, x: mo.x + 20 + dx, y: mo.y, vx: 0, vy: 0, side: 1, state: 'seek' };
  s.units.push(f);
  for (let i = 0; i < steps; i++) { step(s); f.x = mo.x + 20 + dx; f.y = mo.y; f.vx = f.vy = 0; f.hp = f.maxhp; }
  return Math.hypot(u.x - f.x, u.y - f.y);
}
// Bulwark closes to 0.6 of its range; a Lancer (sniper) stays near 0.9 of its much longer range; a Mk I fighter is in between.
const bul = run('bulwark', 90, 600), lan = run('lancer', 90, 600);
must(bul <= UNITS.bulwark.range * 0.7, `bulwark should be in the enemy face, was ${bul}`);
must(lan >= UNITS.lancer.range * 0.75, `lancer should keep its distance, was ${lan}`);
must(lan > bul + 25, 'sniper stands further back than the bulwark');
// A Swarmer drone leaves its spot to hunt a foe 120 px away; a Mk I fighter stays put.
const sw = run('swarmer', 120, 600), fi = run('fighter', 120, 600);
must(sw < UNITS.swarmer.range + 5, `drone should have flown to the foe, was ${sw}`);
must(fi > sw, 'fighter does not roam as far as the drone');
console.log('roles ok', { bul: Math.round(bul), lan: Math.round(lan), sw: Math.round(sw), fi: Math.round(fi) });
