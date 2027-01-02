// Ghost League (PER-417): the numbers of the auto-battler mode - rules of a run, the dock, ships, systems, motherships, fight and ghosts. Re-exported by data.js.
// A run: 10 ore a round, ships at 3, line of 6 (7 from round 10), auto fight against a ghost fleet, 10 wins = crown, 4 hearts.
export const LEAGUE = {
  wins: 10, hearts: 4, ore: 10, shipCost: 3, reroll: 1, sysCost: 4,
  slots: 6, slots7From: 10, sysSlots: 5, sysFrom: 3,
  offers: [[1, 4], [5, 5]],          // [from round, ships offered]
  tiers: [[1, 1], [3, 2], [6, 3]],   // [from round, tier opens]
  tierWeight: { 1: 3, 2: 3, 3: 2 },  // how often a tier shows up in the dock once it is open
  need: { 1: 2, 2: 3 },              // copies to add onto a Mk I (Mk II) to merge it one level up
  mk: { 1: 1, 2: 2, 3: 3.2 },        // stat factor per merge level
  stackBonus: { atk: 1, hull: 5 },   // +1 attack and +5 hull for every copy stacked onto a ship
  sellBack: { 1: 1, 2: 2, 3: 3 },
  comeback: 2,                       // after this many losses in a row the next dock has one ship of the top open tier
  sysPickOf: 2,                      // a Mk II or Mk III merge offers a free pick of 1 of 2 systems
  keep: 2,                           // unspent ore carried into the next round, at most (veteran: tempo vs. greed)
  fitPick: 0.5,                      // how often one of the two fits the ship you merged (Severin persona: picks should react to the fleet)
};
// Ships: attack (damage per shot), hull, fire interval in s, one special word, role (where bots put it), tier, sprite.
export const LSHIPS = {
  fighter: { name: 'Fighter', tier: 1, atk: 3, hull: 23, rate: 2.0, sp: '', role: 'mid', sprite: 'fighter', mk3: 'Vanguard' },
  dart: { name: 'Dart', tier: 1, atk: 1, hull: 21, rate: 0.88, sp: 'fast', role: 'mid', sprite: 'dart', mk3: 'Needle' },
  bulwark: { name: 'Bulwark', tier: 1, atk: 1, hull: 42, rate: 2.0, sp: 'armour', role: 'front', sprite: 'bulwark', mk3: 'Citadel' },
  swarmer: { name: 'Swarmer', tier: 1, atk: 2, hull: 14, rate: 1.6, sp: 'splits', role: 'front', sprite: 'swarmer', mk3: 'Brood Ark' },
  miner: { name: 'Miner', tier: 1, atk: 1, hull: 30, rate: 2.0, sp: 'ore', role: 'back', sprite: 'miner', mk3: 'Deep Rig' },
  lancer: { name: 'Lancer', tier: 2, atk: 4, hull: 26, rate: 1.88, sp: 'pierce', role: 'mid', sprite: 'lancer', mk3: 'Arc Lancer' },
  mender: { name: 'Mender', tier: 2, atk: 1, hull: 40, rate: 1.88, sp: 'repair', role: 'back', sprite: 'mender', mk3: 'Lifeline' },
  longbow: { name: 'Longbow', tier: 2, atk: 6, hull: 22, rate: 2.25, sp: 'snipe', role: 'back', sprite: 'longbow', mk3: 'Farshot' },
  warden: { name: 'Warden', tier: 2, atk: 2, hull: 48, rate: 2.0, sp: 'taunt', role: 'front', sprite: 'warden', mk3: 'Aegis' },
  flare: { name: 'Flare', tier: 2, atk: 2, hull: 28, rate: 1.75, sp: 'rally', role: 'mid', sprite: 'flare', mk3: 'Beacon' },
  anvil: { name: 'Anvil', tier: 3, atk: 7, hull: 54, rate: 3.7, sp: 'heavy', role: 'front', sprite: 'anvil', mk3: 'Forge Hammer' },
  raillancer: { name: 'Rail Lancer', tier: 3, atk: 4, hull: 34, rate: 2.12, sp: 'chain', role: 'mid', sprite: 'raillancer', mk3: 'Storm Rail' },
  matron: { name: 'Swarm Matron', tier: 3, atk: 2, hull: 60, rate: 2.0, sp: 'spawn', role: 'back', sprite: 'matron', mk3: 'Hive Queen' },
  minelayer: { name: 'Minelayer', tier: 3, atk: 2, hull: 38, rate: 2.0, sp: 'mines', role: 'back', sprite: 'minelayer', mk3: 'Field Maker' },
};
export const LSHIP_KEYS = Object.keys(LSHIPS);
// What each special word does, shown on the card and in the fight (one short line each). n = merge level.
export const SPECIALS = {
  '': 'No special: a steady gun.',
  fast: 'Fires twice as often.',
  armour: 'Takes 1 less damage per hit (2 at Mk II, 3 at Mk III).',
  splits: 'When it dies, 2 small swarmlings take its place.',
  ore: 'While in your line: +1 ore every round (+2 Mk II, +3 Mk III).',
  pierce: 'Each shot also hits the ship behind the target.',
  repair: 'Each shot also repairs the ship in front of it.',
  snipe: 'Shoots the last enemy ship, not the front one.',
  taunt: 'Enemies must shoot it first (snipers still aim at the back).',
  rally: 'Fight start: the ships next to it get +1 attack (+2 Mk II, +3 Mk III).',
  heavy: 'Slow, but every shot hits hard.',
  chain: 'Each shot jumps on to the next 2 enemy ships for half damage.',
  spawn: 'Every 4 s it launches a swarmling to the front (3 per fight).',
  mines: 'Fight start: 6 damage to every enemy ship (12 Mk II, 18 Mk III).',
};
export const SP = { armour: 1, splitCount: 2, splitAtk: 1, splitHull: 9, pierceFrac: 0.5, repair: 12, rally: 1, chainJumps: 2, chainFrac: 0.4, spawnEvery: 4, spawnMax: 3, mines: 6, ore: 1 };
// Motherships: one rule for the whole run.
export const LMOTHERS = {
  prospector: { name: 'Prospector', text: '+1 ore every round', sprite: 'mother', ore: 1 },
  carrier: { name: 'Carrier', text: 'From round 5 one more slot in your line (7 ships, 8 from round 10)', sprite: 'mother_carrier', slots: 1, slotsFrom: 5 },
  bulwark: { name: 'Bulwark', text: 'Your front ship has +50 % hull', sprite: 'mother_bulwark', frontHull: 0.5 },
};
export const LMOTHER_KEYS = Object.keys(LMOTHERS);
// Systems: rule benders, 5 slots. kind = the ship they help (bots and the dock use it); eco systems change ore.
export const LSYSTEMS = {
  refinery: { name: 'Refinery', text: '+1 ore every round.', eco: { ore: 1 } },
  salvage: { name: 'Salvage Crane', text: '+1 ore next round for every 2 of your ships lost in the fight.', eco: { salvage: 2 } },
  broker: { name: 'Broker', text: 'Your first reroll each round is free.', eco: { freeRoll: 1 } },
  bounty: { name: 'Bounty Board', text: '+2 ore next round after a won fight.', eco: { winOre: 2 } },
  plating: { name: 'Hull Plating', text: 'All your ships: +10 hull.', all: { hull: 10 } },
  gunnery: { name: 'Gunnery Deck', text: 'All your ships: +1 attack but -6 hull.', all: { atk: 1, hull: -6 } },
  ram: { name: 'Ram Prow', text: 'Your front ship: +4 attack.', front: { atk: 4 } },
  bastion: { name: 'Bastion Plate', text: 'Your front ship: +40 hull.', front: { hull: 40 } },
  rearguard: { name: 'Rear Guns', text: 'Your last ship: +3 attack and +18 hull.', back: { atk: 3, hull: 18 } },
  capacitor: { name: 'Capacitor', text: 'Overdrive recharges in 4 s instead of 6 s.', od: { recharge: 4 } },
  coolant: { name: 'Coolant Loop', text: 'During your Overdrive your ships take 30 % less damage.', od: { taken: 0.7 } },
  echo: { name: 'Echo Core', text: 'Each of your ships fires one last shot when it dies.', echo: 1 },
  chainlink: { name: 'Chain Link', text: 'Lancers also pierce a third ship; Rail Lancers jump one more.', kind: ['lancer', 'raillancer'], chainlink: 1 },
  brood: { name: 'Brood Pods', text: 'Swarmers arrive as two: each gets a swarmling in front at fight start.', kind: ['swarmer'], brood: 1 },
  hive: { name: 'Hive Mind', text: 'Swarmlings get +1 attack and +8 hull.', kind: ['swarmer', 'matron'], hive: { atk: 1, hull: 8 } },
  bulwarks: { name: 'Shield Wall', text: 'Bulwarks and Wardens: +1 armour and +16 hull.', kind: ['bulwark', 'warden'], wall: { armour: 1, hull: 16 } },
  medbay: { name: 'Med Bay', text: 'Menders repair double.', kind: ['mender'], medbay: 2 },
  spotter: { name: 'Spotter', text: 'Longbows and Minelayers: +3 attack.', kind: ['longbow', 'minelayer'], boost: { kinds: ['longbow', 'minelayer'], atk: 3 } },
  deepcore: { name: 'Deep Core', text: 'Miners give +1 more ore and have +24 hull.', kind: ['miner'], deepcore: 1, boost: { kinds: ['miner'], hull: 24 } },
  afterburn: { name: 'Afterburner', text: 'Darts and Fighters: +6 hull.', kind: ['dart', 'fighter'], boost: { kinds: ['dart', 'fighter'], hull: 6 } },
  forge: { name: 'Forge', text: 'Anvils fire 30 % faster and have +30 hull.', kind: ['anvil'], boost: { kinds: ['anvil'], hull: 30, rate: 0.7 } },
};
export const LSYSTEM_KEYS = Object.keys(LSYSTEMS);
// The fight: fixed step, first shots staggered along the line, sudden death so a fight always ends.
export const LFIGHT = {
  dt: 0.05, firstShot: 0.5, stagger: 0.12, suddenAt: 16, suddenEvery: 4, maxT: 40,
  od: { from: 2, time: 3, recharge: 6, fire: 2, taken: 1, ghostFrontBelow: 0.5, ghostWait: 2 },
};
// Bot ghosts: built by the league bots shopping round by round; a ghost with more wins shopped a little better.
export const GHOST = { early: [[1, -2], [3, 0]], orePerWin: 0.5, oreBase: -1.5, names: ['Kestrel', 'Vela', 'Orin', 'Kessa', 'Tarn', 'Lyra', 'Corvo', 'Ismay', 'Rook', 'Sable', 'Juno', 'Pike', 'Hale', 'Nyx', 'Brann', 'Quill'] };
// Leagues shown on the end screen, by wins.
export const LEAGUES = [[0, 'Bronze'], [4, 'Silver'], [7, 'Gold'], [10, 'Crown']];
