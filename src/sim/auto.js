// Autopilot (PER-297): the repeating verbs (build, merge, attack, recall miners) done by the game, each switchable.
// Pure: reads the duel state, changes it only through the same rules the player uses. Slower and plainer than a person on
// purpose: no Overdrive, never Spear, no attack while an elite drone lives, a bigger fleet wanted before the boss, a short pause after the player's own order, so clicking stays a boost.
import { hypot } from './dmath.js';
import { AUTO, AUTO_PLANS } from './data.js';

export const AUTO_KEYS = ['build', 'merge', 'attack', 'recall'];
const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);

// api = { apply(s, cmd) -> bool, merge(s), options(s), isFighter, tier } supplied by duel.js (avoids a circular import)
export function autoThink(s, api) {
  const P = s.player, A = P.auto;
  if (!A || !AUTO_KEYS.some(k => A[k])) return;
  if (s.t < (P.autoNext || 0)) return;
  P.autoNext = s.t + AUTO.every * (s.mods.autoEvery || 1); // Mind: thinks faster
  const PL = { ...AUTO, ...(AUTO_PLANS[P.plan] || {}) }; // the plan's numbers replace the basic ones (PER-409)
  const mine = s.units.filter(u => u.side === 0);
  const mother = s.units.find(u => u.kind === 'mother');
  if (!mother) return;
  const miners = mine.filter(u => u.kind === 'miner').length;
  const power = mine.filter(api.isFighter).reduce((a, u) => a + api.tier[u.kind], 0);

  if (A.build) {
    const wanted = Math.max(1, AUTO.minersWanted + (PL.miners || 0) + (s.mods.miners || 0));
    if (miners + P.queue.filter(q => q.kind === 'miner').length < wanted && P.queue.length === 0) api.apply(s, { type: 'build', kind: 'miner' });
    else if (P.queue.length < 2) { // the mothership's own build cycle (PER-339): Prospector mostly fighters, Bulwark Anvils, Carrier Swarmlings ...
      const M = api.ship(s), list = power < PL.mixAfter ? [M.main] : M.auto || [M.main], k = list[(P.autoMix || 0) % list.length];
      if (api.apply(s, { type: 'build', kind: k })) P.autoMix = (P.autoMix || 0) + 1;
    }
  }
  if (A.merge && api.options(s).length) api.merge(s);
  if (A.merge && api.craftBlocked && api.craftBlocked(s, 'rebuild') === '') api.apply(s, { type: 'craft', id: 'rebuild' }); // Scrapper (PER-341): a wreck near home becomes a ship
  if (A.attack && s.t >= (P.manualUntil || 0)) {
    const o = P.order, near = s.units.filter(u => u.side === 1 && u.kind === 'drone' && dist(u, mother) < 130).length;
    const home = { x: mother.x + 40, y: mother.y }, elites = s.units.some(u => u.side === 1 && u.elite);
    let to = null;
    if (near >= AUTO.homeDrones || (mother.hp < mother.maxhp * AUTO.homeHp && near > 0)) to = home; // smarter (PER-409): a hurt mothership with raiders at its door is defended first
    else if (elites && !P.autoAttacking && power < Math.max(AUTO.elitePower, PL.attackPower)) to = home; // PER-318: it does not start an attack while an elite drone lives; you pick that moment.
    // PER-339: unless the fleet is far bigger than an attack needs: a hive that keeps hatching elites must not hold it at home for ever
    else if (power >= (s.level.boss ? PL.bossPower : PL.attackPower) || (P.autoAttacking && power >= PL.keepAttack)) {
      const harv = s.units.find(u => u.kind === 'harvester');
      const spine = s.units.find(u => u.kind === 'spine'), core = s.units.find(u => u.kind === 'core');
      const conv = s.units.find(u => u.kind === 'convoy'); // a hive convoy on the way to the core: the attack goes for it first (PER-340)
      to = (conv || (harv && (s.t < 200 || s.mods.plunder) ? harv : spine || core)) || null;
    } else to = home;
    P.autoAttacking = to !== home && !!to;
    // Stance follows the situation, once per change (PER-346): Defensive (Ring) at home, your open stance (Aggressive or Protective) on the way out; a player's own pick stays until then.
    // It never picks Spear: the Spear moment at the open core is yours (PER-318).
    const mode = P.autoAttacking ? 'attack' : 'home';
    if (P.autoMode !== mode) { P.autoMode = mode; api.apply(s, { type: 'stance', key: mode === 'home' ? 'defensive' : (P.stance || 'aggressive') }); }
    if (to && !(o.x === to.x && o.y === to.y)) api.apply(s, { type: 'order', x: to.x, y: to.y });
  }
  if (A.recall) {
    const danger = s.units.some(d => d.kind === 'drone' && d.wave && s.units.some(m => m.side === 0 && m.kind === 'miner' && dist(m, d) < AUTO.dangerRange));
    if (danger !== P.recall) api.apply(s, { type: 'retreat' });
  }
}
