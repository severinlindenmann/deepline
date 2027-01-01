// PER-411: C sector traits that demand a formation (Raid, Armoured core), D Easy, F Nest relic.
import { sectorLevel, TRAITS, EASY } from '../../src/sim/data.js';
import { createDuel } from '../../src/sim/duel.js';
import { easyAvailable, heatWon } from '../../src/sim/pilot.js';
const must = (c, m) => { if (!c) throw new Error(m); };
const node = (trait) => ({ id: 'n', name: 'T', trait, type: 'fight', k: 1, seed: 9 });

{ // C: armoured core takes less from non-Spear fleets, the Raid sector sends raiders early and guards miners in Ring
  const L = sectorLevel(node('armored'), 2), P = sectorLevel(node('quiet'), 2), R = sectorLevel(node('raid'), 2);
  must(L.corePlate === TRAITS.armored.plate && !P.corePlate, 'armoured level has the plating');
  must(R.raidGuard && R.hive.raid && R.hive.raid.first === TRAITS.raid.raidTrait.first, 'raid level raids from its first seconds');
  must(TRAITS.armored.plate < 1, 'plate is a cut');
}
{ // raiders hit miners harder outside Ring
  const s = createDuel(sectorLevel(node('raid'), 2), 3, { formation: 'wall' }), g = s.level.raidGuard;
  must(g.ring < 1 && g.open > 1, 'Ring guards, others do not');
}
{ // D: Easy makes the hive 10 % weaker and gives 20 ore; Heat 0 only
  const a = sectorLevel(node('quiet'), 2, 0, false, false), e = sectorLevel(node('quiet'), 2, 0, false, true);
  must(e.hiveHp < a.hiveHp && e.hiveDmg < a.hiveDmg, 'Easy hive is weaker');
  must(e.startOre - a.startOre === EASY.ore, 'Easy gives ore');
  must(!easyAvailable({ runs: 0, wins: 0 }) && easyAvailable({ runs: 1, wins: 0 }) && !easyAvailable({ runs: 3, wins: 3 }), 'offered after a lost run');
  must(heatWon({ heatMax: 0 }, { heat: 0, easy: true }, 11) === false, 'an Easy win opens no harder heat');
}
{ // F: a Nest win offers cards and a relic
  must(TRAITS.nest.relic && TRAITS.nest.cards === 4, 'Nest: 4 cards and a relic');
}
console.log('formation_traits ok');
{ // the new sectors really appear on some maps, and never on the old-act pool
  const { newRun } = await import('../../src/sim/run.js');
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) for (const n of (newRun(seed, 1, 0, '', 'full', 'prospector', null).map || []).flat()) seen.add(n.trait);
  must(seen.has('raid') && seen.has('armored'), 'Raid and Armoured sectors appear on some maps: ' + [...seen]);
}
