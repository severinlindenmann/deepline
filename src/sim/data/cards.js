// Cards, sector traits and names. Part of the game's numbers (src/sim/data.js re-exports every file here).

// ---------- the run (one act: map, 3 duels, hangar and a card after each, then the boss) ----------
// Cards change the next duels. `mods` keys are read in duel.js (and run.js for salvageMult, fighterCost, mk3Free).
// PER-323: 30 cards in five families (fam). Taking a card you hold again raises it to level 2: `up` is added on top (upText says what).
// `rule` marks a card that changes how a rule works instead of a plain number. `bot` is how much the balance bots like a card (1 to 10).
export const CARD_FAMILIES = {
  laser:     { name: 'Laser',     text: 'harder and longer shots' },
  swarm:     { name: 'Swarm',     text: 'more ships, sooner' },
  shield:    { name: 'Shield',    text: 'ships and mothership last longer' },
  ore:       { name: 'Ore',       text: 'more ore and crystal' },
  overdrive: { name: 'Overdrive', text: 'more and stronger Overdrive' },
  auto:      { name: 'Autopilot', text: 'the game plays the repeating parts' },
};
export const CARDS = [
  // Autopilot (PER-409): not in the normal pool; it comes as an extra card after the first sectors (`special`) and switches the autopilot on for the rest of the run.
  { id: 'autopilot', fam: 'auto', special: 1, rarity: 'rare', bot: 1, name: 'Autopilot core', text: 'Unlocks the autopilot: it plays the plan you pick.', mods: { autopilot: 1 }, up: {}, upText: 'nothing more: you hold it once' },
  // Laser
  { id: 'chain',   fam: 'laser', rarity: 'rare',      bot: 9, name: 'Chain lasers',     text: 'Every laser hit jumps to one more enemy.',    mods: { chain: 1 }, up: { dmg: 1.1 }, upText: 'fighters also hit 10 % harder' },
  { id: 'plate',   fam: 'laser', rarity: 'rare',      bot: 8, name: 'Heavy rounds',     text: 'All your fighters hit 25 % harder.',          mods: { dmg: 1.25 }, up: { dmg: 1.12 }, upText: '12 % harder again' },
  { id: 'lens',    fam: 'laser', rarity: 'common',    bot: 5, name: 'Focus lens',       text: 'Fighters shoot 20 % farther.',                mods: { fRange: 1.2 }, up: { fRange: 1.1 }, upText: '10 % farther again' },
  { id: 'beam',    fam: 'laser', rarity: 'common',    bot: 4, name: 'Mothership beam',  text: 'The mothership laser hits 60 % harder and reaches 20 farther.', mods: { motherDmg: 1.6, motherRange: 20 }, up: { motherDmg: 1.3 }, upText: '30 % harder again' },
  { id: 'lance', lab: 3,   fam: 'laser', rarity: 'rare', rule: 1, bot: 6, name: 'Spear lances', text: 'In Spear formation every shot jumps to one more enemy and hits 15 % harder.', mods: { spearChain: 1, spearDmg: 1.15 }, up: { spearDmg: 1.15 }, upText: 'Spear shots 15 % harder again' },
  { id: 'glass',   fam: 'laser', rarity: 'rare', rank: 2, bot: 5, name: 'Glass cannons', text: 'Fighters hit 40 % harder but have 25 % less health.', mods: { dmg: 1.4, fighterHp: 0.75 }, up: { dmg: 1.1 }, upText: '10 % harder again' },
  // Swarm
  { id: 'twin',    fam: 'swarm', rarity: 'common',    bot: 7, name: 'Twin hangar',      text: 'Fighters build 30 % faster.',                 mods: { fastBuild: 0.7 }, up: { fastBuild: 0.85 }, upText: '15 % faster again' },
  { id: 'mass',    fam: 'swarm', rarity: 'common',    bot: 6, name: 'Mass production',  text: 'Mk I fighters cost 20 % less ore.',           mods: { fighterCost: 0.8 }, up: { fighterCost: 0.9 }, upText: '10 % cheaper again' },
  { id: 'brood',   fam: 'swarm', rarity: 'rare',      bot: 6, name: 'Brood bay',        text: 'Every duel starts with 3 more Mk I fighters.', mods: { fighters: 3 }, up: { fighters: 2 }, upText: '2 more Mk I' },
  { id: 'pack', lab: 3,    fam: 'swarm', rarity: 'rare', rule: 1, bot: 6, name: 'Pack hunters', text: 'In Ring formation your fighters hit 30 % harder.', mods: { ringDmg: 1.3 }, up: { ringDmg: 1.15 }, upText: '15 % harder again in Ring' },
  { id: 'forge',   fam: 'swarm', rarity: 'legendary', rule: 1, bot: 7, name: 'Crystal forge', text: 'Merging two Mk II into a Mk III needs no crystal.', mods: { mk3Free: 1 }, up: { fastBuild: 0.9 }, upText: 'fighters also build 10 % faster' },
  { id: 'salvage', fam: 'swarm', rarity: 'legendary', bot: 8, name: 'Salvage protocol', text: 'Destroyed hive drones may join your fleet.',  mods: { salvage: 0.14 }, up: { salvage: 0.2 }, upText: 'drones join more often' },
  // Shield
  { id: 'hull',    fam: 'shield', rarity: 'common',   bot: 5, name: 'Reinforced hull',  text: 'Mothership has 40 % more hit points.',        mods: { motherHp: 1.4 }, up: { motherHp: 1.2 }, upText: '20 % more again' },
  { id: 'iron',    fam: 'shield', rarity: 'common', rank: 2, bot: 4, name: 'Iron wall', text: 'Fighters have 25 % more health but build 25 % slower.', mods: { fighterHp: 1.25, fastBuild: 1.25 }, up: { fighterHp: 1.1 }, upText: '10 % more health again' },
  { id: 'ablative', fam: 'shield', rarity: 'rare',    bot: 6, name: 'Ablative shields', text: 'Every fighter starts each duel with a 6 point shield.', mods: { shieldStart: 6 }, up: { shieldStart: 4 }, upText: '4 more shield points' },
  { id: 'bastion', lab: 3, fam: 'shield', rarity: 'rare', rule: 1, bot: 6, name: 'Bastion', text: 'In Wall formation your fighters take 15 % less damage.', mods: { wallTaken: 0.85 }, up: { wallTaken: 0.9 }, upText: '10 % less again in Wall' },
  { id: 'medics',  fam: 'shield', rarity: 'common',   bot: 5, name: 'Field medics',     text: 'The repair field works one level better.',    mods: { repairPlus: 1 }, up: { fighterHp: 1.1 }, upText: 'fighters also 10 % more health' },
  { id: 'stand', lab: 4,   fam: 'shield', rarity: 'legendary', rule: 1, bot: 6, name: 'Last stand', text: 'Below a third of its hull the mothership takes half damage.', mods: { lastStand: 0.5 }, up: { motherHp: 1.2 }, upText: 'mothership also 20 % more hull' },
  // Ore
  { id: 'miner',   fam: 'ore', rarity: 'common',      bot: 5, name: 'Extra miners',     text: 'Start every duel with 2 more miners.',        mods: { miners: 2 }, up: { miners: 1 }, upText: '1 more miner' },
  { id: 'cache',   fam: 'ore', rarity: 'common',      bot: 4, name: 'Ore cache',        text: 'Start every duel with 60 more ore.',          mods: { ore: 60 }, up: { ore: 40 }, upText: '40 more ore' },
  { id: 'tanks',   fam: 'ore', rarity: 'common',      bot: 5, name: 'Big tanks',        text: 'Miners carry 30 % more ore a trip.',          mods: { minerCargo: 1.3 }, up: { minerCargo: 1.15 }, upText: '15 % more again' },
  { id: 'scrap', lab: 3,   fam: 'ore', rarity: 'rare', rule: 1, bot: 6, name: 'Scrap hunters', text: 'Every hive ship you destroy drops 2 ore.',   mods: { killOre: 2 }, up: { killOre: 1 }, upText: '1 more ore a kill' },
  { id: 'refine',  fam: 'ore', rarity: 'rare',        bot: 5, name: 'Salvage refinery', text: 'Salvage after each sector pays 60 % more ore.', mods: { salvageMult: 1.6 }, up: { salvageMult: 1.25 }, upText: '25 % more again' },
  { id: 'vein',    fam: 'ore', rarity: 'legendary',   bot: 6, name: 'Crystal vein',     text: 'Start with 3 crystal, 3 more crystal rocks.', mods: { crystal: 3, crystalRocks: 3 }, up: { crystal: 1 }, upText: '1 more crystal' },
  // Pilot rank cards (PER-325): side-grades, never plain power
  { id: 'siege',   fam: 'laser', rarity: 'rare', rank: 6, bot: 4, name: 'Siege optics', text: 'Fighters shoot 30 % farther but fly 15 % slower.', mods: { fRange: 1.3, shipSpeed: 0.85 }, up: { fRange: 1.1 }, upText: '10 % farther again' },
  { id: 'hoard',   fam: 'ore', rarity: 'rare', rank: 8, bot: 4, name: 'War chest', text: 'Start every duel with 120 more ore, but fighters build 20 % slower.', mods: { ore: 120, fastBuild: 1.2 }, up: { ore: 60 }, upText: '60 more ore' },
  // Overdrive
  { id: 'charge',  fam: 'overdrive', rarity: 'rare',  bot: 7, name: 'Overcharge',       text: 'Overdrive fills 80 % faster.',                mods: { odRate: 1.8 }, up: { odRate: 1.2 }, upText: '20 % faster again' },
  { id: 'quick',   fam: 'overdrive', rarity: 'rare', rank: 3, bot: 5, name: 'Quick draw', text: 'Overdrive fills twice as fast but lasts 40 % shorter.', mods: { odRate: 2, odTime: 0.6 }, up: { odTime: 1.2 }, upText: 'lasts 20 % longer' },
  { id: 'burn',    fam: 'overdrive', rarity: 'common', bot: 5, name: 'Long burn',       text: 'Overdrive lasts 50 % longer.',                mods: { odTime: 1.5 }, up: { odTime: 1.2 }, upText: '20 % longer again' },
  { id: 'primed',  fam: 'overdrive', rarity: 'common', bot: 5, name: 'Primed core',     text: 'Every duel starts with Overdrive full.', mods: { odStart: 1 }, up: { odRate: 1.15 }, upText: 'Overdrive also fills 15 % faster' },
  { id: 'nano', lab: 3,    fam: 'overdrive', rarity: 'rare', rule: 1, bot: 6, name: 'Nano burst', text: 'In Overdrive your ships repair 4 hit points a second.', mods: { odHeal: 4 }, up: { odHeal: 3 }, upText: '3 more a second' },
  { id: 'thrust',  fam: 'overdrive', rarity: 'common', bot: 4, name: 'Afterburners',    text: 'All your ships fly 20 % faster.',             mods: { shipSpeed: 1.2 }, up: { shipSpeed: 1.1 }, upText: '10 % faster again' },
];
// Cards of one family held at the same time give a set bonus (a level 2 card counts once).
export const CARD_SETS = {
  laser:     { 2: { text: 'Fighters hit 10 % harder.', mods: { dmg: 1.1 } },               3: { text: 'Every laser hit jumps to one more enemy.', mods: { chain: 1 } } },
  swarm:     { 2: { text: 'Fighters build 15 % faster.', mods: { fastBuild: 0.85 } },      3: { text: 'Every duel starts with 2 more Mk I.', mods: { fighters: 2 } } },
  shield:    { 2: { text: 'Fighters have 15 % more health.', mods: { fighterHp: 1.15 } },  3: { text: 'Every fighter starts with a 4 point shield.', mods: { shieldStart: 4 } } },
  ore:       { 2: { text: 'Start every duel with 30 more ore.', mods: { ore: 30 } },       3: { text: 'Every hive ship you destroy drops 1 ore.', mods: { killOre: 1 } } },
  overdrive: { 2: { text: 'Overdrive fills 25 % faster.', mods: { odRate: 1.25 } },        3: { text: 'Overdrive starts a quarter full and repairs 2 hit points a second.', mods: { odStart: 0.25, odHeal: 2 } } },
};
export const CARD_MAX_LEVEL = 2;
// Hangar reroll and lock (PER-323): a reroll costs ore (more for each reroll in the same hangar); one card can be locked for the next card hangar, free.
export const REROLL = { ore: 25, step: 15 };

// Relics (PER-323): rare passive items, each with a trade-off. An elite sector offers two (take one or leave both); some events give one.
export const RELICS = [
  { id: 'fury',    bot: 6, name: 'Fury core',        text: 'Fighters hit 25 % harder.',          cost: 'The mothership has 20 % less hull.',   mods: { dmg: 1.25, motherHp: 0.8 } },
  { id: 'cradle',  bot: 6, name: 'Hive cradle',      text: 'Fighters build 30 % faster.',        cost: 'Fighters have 10 % less health.',      mods: { fastBuild: 0.7, fighterHp: 0.9 } },
  { id: 'drill', lab: 3,   bot: 5, name: 'Deep drill',       text: 'Miners carry 40 % more ore.',        cost: 'Start every duel with 40 ore less.',   mods: { minerCargo: 1.4, ore: -40 } },
  { id: 'heart',   bot: 5, name: 'Crystal heart',    text: 'Start every duel with 3 crystal.',   cost: 'The mothership has 10 % less hull.',   mods: { crystal: 3, motherHp: 0.9 } },
  { id: 'clock',   bot: 5, name: 'Overclock',        text: 'Overdrive fills 70 % faster.',       cost: 'Fighters have 5 % less health.',       mods: { odRate: 1.7, fighterHp: 0.95 } },
  { id: 'scope', lab: 3,   bot: 5, name: 'Long scope',       text: 'Fighters shoot 30 % farther.',       cost: 'All your ships fly 10 % slower.',      mods: { fRange: 1.3, shipSpeed: 0.9 } },
  { id: 'magnet',  bot: 5, name: 'Scrap magnet',     text: 'Every hive ship you destroy drops 2 ore.', cost: 'Fighters hit 10 % softer.',   mods: { killOre: 2, dmg: 0.9 } },
  { id: 'wings',   rank: 10, bot: 5, name: 'Ace wings',        text: 'Overdrive fills 40 % faster and your ships fly 10 % faster.', cost: 'The mothership has 15 % less hull.', mods: { odRate: 1.4, shipSpeed: 1.1, motherHp: 0.85 } },
  { id: 'bones', lab: 3,   bot: 5, name: 'Iron bones',       text: 'Fighters have 15 % more health.',    cost: 'Fighters build 20 % slower.',          mods: { fighterHp: 1.15, fastBuild: 1.2 } },
];
export const RELIC_OFFER = 2;

export const SECTOR_NAMES = ['Kessler Belt', 'Ash Reach', 'Lumen Drift', 'Cinder Gate', 'Veil Fields', 'Orrery', 'Hollow Run', 'Tide Nine',
  'Brass Halo', 'Mire Cross', 'Sable Rim', 'Quill Deep', 'Ember Stair', 'Pale Anchor', 'Rook Verge', 'Tallow Reef', 'Glass Meridian', 'Nine Lanterns',
  'Fenwick Gap', 'Ossa Drift', 'Vesper Yard', 'Crown of Salt', 'Low Aphelion', 'Dust Choir', 'Harrow Light', 'Pitch Arc', 'Neon Grave', 'Saint Orbit'];

export const BOSS_NAME = 'Brood Heart';

// Sector traits: what a node on the map offers and what it costs.
export const TRAITS = {
  quiet: { label: 'Quiet', text: 'Few rocks, weak hive. Safe, thin.',          field: { rocks: 17, crystals: 2 }, hive: { waveStart: -1, waveEvery: 4 } },
  rich:  { label: 'Rich',  text: 'Many rocks and crystal. Swarms come early.', field: { rocks: 28, crystals: 5 }, hive: { firstWave: -8 } },
  convoy: { label: 'Convoy', text: 'A hive supply ship crosses the field with 60 ore and 4 escorts. Kill it, or the hive builds drones from its ore.', field: { rocks: 21, crystals: 3 }, hive: {}, convoy: { first: 80, ore: 60, escorts: 4 } },
  wreckfield: { label: 'Wreckfield', text: 'Wrecks of an old battle: free scrap for a Scrapper. Few rocks, a weak hive, a few drones on guard.', field: { rocks: 17, crystals: 2 }, hive: { waveStart: -1, waveEvery: 4 }, wrecks: 1, garrison: 3 },
  market: { label: 'Market', text: 'A trading stop: every ship sells ore here at 1.5 credits each. Few rocks, a weak hive.', field: { rocks: 17, crystals: 2 }, hive: { waveStart: -1, waveEvery: 4 } },
  nest:  { label: 'Nest',  text: 'Strong hive. Win it and take 4 cards and pick a relic.', field: { rocks: 22, crystals: 3 }, hive: { waveStart: 2, waveGrow: 0.08 }, spines: 1, cards: 4, relic: true }, // PER-411 F: a Nest also offers a relic
  // PER-411 C: sector traits that demand a formation. Raid: raiders hunt the miners early and often; a Ring fleet at home guards them (miners take `ring` x, else `open` x).
  // Armoured: the core's plating cuts what a fleet deals to it (x `plate`) unless the fleet flies Spear.
  raid:  { label: 'Raid',  text: 'Raiders hunt your miners from the start. Keep the fleet in Ring at home, or lose miners.', field: { rocks: 21, crystals: 3 }, hive: {}, raidTrait: { first: 30, every: 24, n: 2, ring: 0.4, open: 1.5 } },
  armored: { label: 'Armoured core', text: 'The core is plated: only a Spear fleet breaks it fast. Other formations deal 25 % less to it.', field: { rocks: 22, crystals: 3 }, hive: {}, plate: 0.75 },
};
