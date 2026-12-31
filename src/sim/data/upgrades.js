// Upgrades and economy pieces: ship parts, mid-round upgrades, outposts, salvage, marks, Overdrive. Part of the game's numbers (src/sim/data.js re-exports every file here).
import { BRANCH_MARK } from './branches.js';

// Mothership parts, upgraded in the hangar with ore. Level 0 is the start. `cost[i]` buys level i+1.
export const SHIP_PARTS = {
  laser:  { name: 'Mining laser turret', text: ['Laser 5 dmg', 'Laser 7 dmg, longer reach', 'Laser 9 dmg, longer reach'], cost: [70, 140], mods: [{}, { motherDmg: 1.4, motherRange: 12 }, { motherDmg: 1.8, motherRange: 24 }] },
  hull:   { name: 'Hull plating',        text: ['420 hull', '+25 % hull', '+50 % hull'],                                    cost: [60, 120], mods: [{}, { motherHp: 1.25 }, { motherHp: 1.5 }] },
  ai:     { name: 'AI chip',            text: ['No AI chip', 'AI 1: mines and aims by itself', 'AI 2: defends, times Overdrive, hints merges, asks for wishes'], cost: [60, 100], mods: [{}, { ai: 1 }, { ai: 2 }] },
  field:  { name: 'Repair field',        text: ['Small field on recall', 'Bigger, faster field', 'Big field, always a little on', 'Two repair drones mend the worst-hit ship'], cost: [60, 130, 190], mods: [{}, { repair: 1 }, { repair: 2 }, { repair: 3 }] },
};

// Mid-round upgrades (PER-333): bought from the inventory during a duel, once each, with ore. Each later buy in the same duel costs `step` more.
// `mods` use the same keys as cards (read in duel.js); `heal` and `charge` are one-time effects on buying.
export const FIELD_UPGRADES = [
  { id: 'plating', name: 'Armour plating', cost: 80,  text: 'Mothership hull +25 % and repaired by a quarter.', mods: { motherHp: 1.25 }, heal: 0.25 },
  { id: 'guns',    name: 'Focus lenses',   cost: 110, text: 'All your ships hit 15 % harder.',                   mods: { dmg: 1.15 } },
  { id: 'cells',   name: 'Overdrive cells', cost: 70, text: 'Overdrive charges 40 % faster, and 25 charge now.', mods: { odRate: 1.4 }, charge: 25 },
  { id: 'yard',    name: 'Fast yard',      cost: 60,  text: 'New fighters build 30 % faster.',                   mods: { fastBuild: 0.7 } },
  { id: 'drones',  name: 'Repair drones',  cost: 100, text: 'Repair field one level better (to the top level).', repairUp: 1 },
];

export const FIELD_STEP = 25;

// Outpost network (PER-308): every won sector becomes your outpost. It sends ore into every later duel, ore per second.
// Drill: steady. Relay: weak alone, strong when linked (linked = the outposts of two neighbouring columns). Trait scales it.
export const OUTPOST = {
  drill: { name: 'Drill', text: 'Steady ore from this outpost.', flow: 0.3, link: 0 },
  relay: { name: 'Relay', text: 'Weak alone, +ore for every link to a neighbour outpost.', flow: 0.12, link: 0.18 },
  trait: { market: 0.8, wreckfield: 0.8, quiet: 0.8, rich: 1.5, nest: 1.2, convoy: 1 },
  chainBonus: 0.1,     // every outpost beyond the second adds this to the whole network (x), the long chain pays
};

// Ore the fleet salvages after a won sector (goes to the hangar): base + per jump.
export const SALVAGE = { base: 60, perJump: 30 };

// Ship levels as the player reads them.
export const MARK = { fighter: 'Mk I', heavy: 'Mk II', elite: 'Mk III', ...BRANCH_MARK };

export const OVERDRIVE = { max: 100, perKill: 7, perSecond: 1.2, time: 6, speed: 1.6, rate: 2 };
