// Cards, sector traits and names. Part of the game's numbers (src/sim/data.js re-exports every file here).

// ---------- the run (one act: map, 3 duels, boss) ----------
// Cards change the next duels. `mods` keys are read in duel.js.
export const CARDS = [
  { id: 'twin',    rarity: 'common',    name: 'Twin hangar',      text: 'Fighters build 30 % faster.',                 mods: { fastBuild: 0.7 } },
  { id: 'hull',    rarity: 'common',    name: 'Reinforced hull',  text: 'Mothership has 40 % more hit points.',        mods: { motherHp: 1.4 } },
  { id: 'miner',   rarity: 'common',    name: 'Extra miners',     text: 'Start every duel with 2 more miners.',        mods: { miners: 2 } },
  { id: 'cache',   rarity: 'common',    name: 'Ore cache',        text: 'Start every duel with 60 more ore.',          mods: { ore: 60 } },
  { id: 'chain',   rarity: 'rare',      name: 'Chain lasers',     text: 'Every laser hit jumps to one more enemy.',    mods: { chain: 1 } },
  { id: 'charge',  rarity: 'rare',      name: 'Overcharge',       text: 'Overdrive fills 60 % faster.',                mods: { odRate: 1.6 } },
  { id: 'plate',   rarity: 'rare',      name: 'Heavy plating',    text: 'All your fighters hit 25 % harder.',          mods: { dmg: 1.25 } },
  { id: 'salvage', rarity: 'legendary', name: 'Salvage protocol', text: 'Destroyed hive drones may join your fleet.',  mods: { salvage: 0.14 } },
  // Unlocked by pilot rank (PER-298): side-grades, a different way to play, never plain extra power.
  { id: 'glass',   rarity: 'rare',      rank: 2, name: 'Glass cannons',  text: 'Fighters hit 40 % harder but have 25 % less health.', mods: { dmg: 1.4, fighterHp: 0.75 } },
  { id: 'iron',    rarity: 'common',    rank: 2, name: 'Iron wall',      text: 'Fighters have 50 % more health but build 15 % slower.', mods: { fighterHp: 1.5, fastBuild: 1.15 } },
  { id: 'quick',   rarity: 'rare',      rank: 3, name: 'Quick draw',     text: 'Overdrive fills twice as fast but lasts 40 % shorter.', mods: { odRate: 2, odTime: 0.6 } },
  { id: 'vein',    rarity: 'legendary', name: 'Crystal vein',     text: 'Start with 2 crystal, 2 more crystal rocks.', mods: { crystal: 2, crystalRocks: 2 } },
];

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
  nest:  { label: 'Nest',  text: 'Strong hive. Win it and take 4 cards.',      field: { rocks: 22, crystals: 3 }, hive: { waveStart: 2, waveGrow: 0.08 }, spines: 1, cards: 4 },
};
