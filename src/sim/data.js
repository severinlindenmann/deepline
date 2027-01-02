// All numbers of the game: one import point, the tables live by domain in src/sim/data/ (units, combat, upgrades, cards, map, sectors, ai).
// Units: pixels of the 640x360 world, seconds, hit points.
// Split by domain in PER-347: import from this file as before, edit the numbers in the domain file (python3 tools/api.py data).
export * from './data/units.js';
export * from './data/combat.js';
export * from './data/upgrades.js';
export * from './data/cards.js';
export * from './data/map.js';
export * from './data/sectors.js';
export * from './data/ai.js';
export * from './data/lab.js';
export * from './data/hall.js';
export * from './data/branches.js';
export * from './data/modules.js';
export * from './data/league.js';
