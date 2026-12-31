// Fleet stances (PER-346): a move click breaks the fleet off in every stance, Aggressive still swarms, Defensive stays near the mothership.
import { createDuel, command, step } from '../../src/sim/duel.js';
import { LEVELS, STANCES, UNITS } from '../../src/sim/data.js';

const L1 = LEVELS[1];
const must = (c, m) => { if (!c) throw new Error(m); };

// A fleet at the mothership and three frozen enemy drones `dx` in front of it.
function setup(stance, dx, seed = 3) {
  const lvl = { ...L1, spines: [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0 } };
  const s = createDuel(lvl, seed, { fleet: { fighter: 5, heavy: 2 } });
  s.hive.spawnT = 1e6;
  const mo = s.units.find(u => u.kind === 'mother');
  for (const u of s.units) if (u.side === 1 && u.kind !== 'core') u.dead = true;
  s.units = s.units.filter(u => !u.dead);
  const fl = s.units.filter(u => u.side === 0 && u.kind !== 'miner' && u.kind !== 'mother');
  fl.forEach((u, i) => { u.x = mo.x + 30; u.y = mo.y + (i - 3) * 10; });
  const foes = [-12, 0, 12].map(dy => { const f = s.units.find(u => u.side === 1 && u.kind === 'core'); return { ...f, id: s.nextId++, kind: 'drone', hp: 9999, maxhp: 9999, x: mo.x + dx, y: mo.y + dy, vx: 0, vy: 0, side: 1, state: 'seek' }; });
  s.units.push(...foes);
  const freeze = () => { for (const f of foes) { f.x = mo.x + dx; f.vx = f.vy = 0; f.hp = f.maxhp; } };
  if (stance !== 'aggressive') command(s, { type: 'stance', key: stance });
  return { s, mo, fl, foes, freeze, run(n) { for (let i = 0; i < n; i++) { step(s); freeze(); } } };
}
const fighters = (s) => s.units.filter(u => u.side === 0 && u.kind !== 'miner' && u.kind !== 'mother');
const dmo = (u, mo) => Math.hypot(u.x - mo.x, u.y - mo.y);

// 1. The stance command: three stances, Defensive is the Ring, unknown does nothing, the same one again does nothing.
{
  const { s } = setup('aggressive', 100);
  must(!command(s, { type: 'stance', key: 'aggressive' }), 'same stance again does nothing');
  must(!command(s, { type: 'stance', key: 'turbo' }), 'unknown stance does nothing');
  must(command(s, { type: 'stance', key: 'protective' }) && s.player.stance === 'protective' && s.player.formation === 'wall', 'protective keeps the wall');
  must(command(s, { type: 'stance', key: 'defensive' }) && s.player.formation === 'ring', 'defensive is the ring');
  must(command(s, { type: 'stance', key: 'aggressive' }) && s.player.formation === 'wall', 'back to the open formation');
  command(s, { type: 'formation', key: 'spear' }); command(s, { type: 'formation', key: 'ring' });
  command(s, { type: 'stance', key: 'aggressive' });
  must(s.player.formation === 'spear', 'the open formation (spear) comes back');
}
// 2. Aggressive still swarms: sent forward it goes for enemies 150 away from the mothership (beyond any leash).
{
  const t = setup('aggressive', 150); command(t.s, { type: 'order', x: t.mo.x + 110, y: t.mo.y }); t.run(180);
  must(fighters(t.s).every(u => u.target), 'aggressive ships all have a target at 150');
  must(Math.max(...fighters(t.s).map(u => dmo(u, t.mo))) > 100, 'aggressive ships leave the mothership');
}
// 3. Defensive hovers: enemies 180 away never pull the fleet out of its leash.
{
  const t = setup('defensive', 180); let far = 0;
  for (let i = 0; i < 600; i++) { t.run(1); far = Math.max(far, ...fighters(t.s).map(u => dmo(u, t.mo))); }
  must(far <= STANCES.defensive.leash + 10, `defensive ships stay within the leash, went ${far.toFixed(0)}`);
}
// 4. Protective fights only near the click or the mothership: far enemies are ignored, enemies at the click are fought.
{
  const t = setup('protective', 180); t.run(240);
  must(fighters(t.s).every(u => !u.target), 'protective ignores enemies far from the click and the mothership');
  command(t.s, { type: 'order', x: t.mo.x + 170, y: t.mo.y }); t.run(300);
  must(fighters(t.s).some(u => u.target), 'protective fights what is at the click');
}
// 5. A move click breaks the fleet off in every stance, within 10 ticks, and the ships fly away from the fight.
for (const stance of ['aggressive', 'protective', 'defensive']) {
  const t = setup(stance, stance === 'defensive' ? 85 : 110);
  if (stance !== 'defensive') command(t.s, { type: 'order', x: t.mo.x + 110, y: t.mo.y });
  t.run(150);
  must(fighters(t.s).some(u => u.target), `${stance}: the fleet fights before the click`);
  const x0 = Math.min(...fighters(t.s).map(u => dmo(u, t.mo)));
  command(t.s, { type: 'order', x: t.mo.x - 90, y: t.mo.y });
  t.run(10);
  must(fighters(t.s).every(u => !u.target), `${stance}: every ship let go of its target within 10 ticks`);
  t.run(100);
  must(fighters(t.s).every(u => !u.target), `${stance}: ships do not take up the chase again right away`);
  t.run(60);
  must(Math.max(...fighters(t.s).map(u => dmo(u, t.mo))) <= 125, `${stance}: ships came back, not out`);
}
// 6. Deterministic: the same commands on the same seed give the same hash.
{
  const run = () => { const t = setup('protective', 150); t.run(30); command(t.s, { type: 'order', x: 300, y: 200 }); t.run(60); return JSON.stringify(fighters(t.s).map(u => [u.x.toFixed(3), u.y.toFixed(3), u.hp])); };
  must(run() === run(), 'the same run twice is the same');
}
// 7. The live 1v1 uses the same rules: both sides can pick stances, a move click breaks off, and a replay from the log is identical.
{
  const V = await import('../../src/sim/versus.js');
  const run = () => {
    const s = V.createVersus(7);
    for (let i = 0; i < 1800; i++) {
      if (i === 5) { V.command(s, 0, { type: 'stance', key: 'protective' }); V.command(s, 1, { type: 'stance', key: 'defensive' }); }
      if (i % 120 === 60) { V.command(s, 0, { type: 'build', kind: 'fighter' }); V.command(s, 1, { type: 'build', kind: 'fighter' }); }
      if (i % 300 === 100) V.command(s, 0, { type: 'order', x: 200 + (i % 600), y: 150 });
      if (i === 900) V.command(s, 0, { type: 'stance', key: 'aggressive' });
      V.step(s);
    }
    return s;
  };
  const a = run(), b = run();
  must(V.hash(a) === V.hash(b), 'versus with stances is deterministic');
  must(V.summary(a, 0).stance === 'aggressive' && V.summary(a, 1).stance === 'defensive', 'versus summary shows each side\'s stance');
  const r = V.replay(7, a.log, a.tick);
  must(V.hash(r) === V.hash(a), 'versus replay from the log with stance commands is identical');
}
console.log('stances ok');
