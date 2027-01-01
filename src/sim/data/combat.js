// Fighting: rally, combat rules, repair, formations, stances, telegraph, elites, hive variants and the boss. Part of the game's numbers (src/sim/data.js re-exports every file here).

// How fighters fight (PER-290 feedback): engage range, recall, target choice.
// New ships while an attack order stands (PER-314): they gather beside the mothership and fly out together.
export const RALLY = { group: 3, maxWait: 9, minOrder: 110, offset: 48 };

export const COMBAT = {
  overtime: 360,       // PER-359: a normal sector still open after this many seconds: the hive enrages (bigger swarms at once, faster spawns), so no fight stalls forever
  rageEvery: 30, rageStep: 0.1,   // ... and from then on hive ships hit 10 % harder and the core takes 10 % more damage every 30 s
  engage: 14,          // a fighter picks a fight only this far beyond its own weapon range (was 34: ships chased too much)
  rescueDelay: 3,      // no miner and too little ore to build one: after this many seconds a free miner is built (no soft-lock)
  recallSpeed: 1.3,    // recalled miners fly home this much faster
  aimTime: 0.35,       // a ship turns its nose to what it shoots for this long
  // target choice: lower is first. Drones in a swarm hurt now, the core can wait.
  priority: { drone: 0, harvester: 10, convoy: 14, mortar: 18, spine: 24, core: 70 },
};

// Repair field of the mothership, by level (0 = what every run starts with). Full rate while the miners are recalled (R);
// from level 2 it also works at a part of its rate otherwise. It repairs every own ship inside it, fighters too.
export const REPAIR = [
  { radius: 52, rate: 8,  idle: 0 },
  { radius: 66, rate: 13, idle: 0 },
  { radius: 80, rate: 18, idle: 0.4 },
  { radius: 80, rate: 18, idle: 0.4, drones: 2 },   // level 3: two repair drones fly to the most hurt ship and mend it
];

// Repair drones (PER-298, level 3 of the repair field): fly out to the most hurt own ship, mend it, fly home.
export const REPAIR_DRONE = { speed: 95, mend: 15, motherMend: 22, reach: 170, minHurt: 0.92 };

// Fleet formations (PER-298, from DarkOrbit's drone formations and Homeworld's stances): one choice, one shape, a trade-off.
// dmg: what the fighters deal. taken: what they take (below 1 = tougher). near: how close they go to a target (share of weapon range).
// give: x on what the fighters deal to this kind of target. from: x on what they take from this kind of attacker (PER-318: each formation has a moment).
export const FORMATIONS = {
  wall:  { name: 'Wall',  text: 'Line abreast. Takes 55 % less from spines. Best against spines.',   dmg: 0.95, taken: 1.0, near: 0.75, hold: 0.6, from: { spine: 0.45 }, best: 'spines' },
  spear: { name: 'Spear', text: 'Arrow head. Hits 15 % harder, 40 % more on the core, 50 % more on mortars. Best against the core.',     dmg: 1.15, taken: 1.2, near: 0.55, hold: 0.45, give: { core: 1.4, spine: 1.15, mortar: 1.5 }, best: 'the core' },
  ring:  { name: 'Ring',  text: 'Circles the mothership. Takes 20 % less, and 20 % less from drones. Best against swarms.', dmg: 1, taken: 0.8, near: 0.75, hold: 0.6, orbit: 48, give: { drone: 1.2 }, from: { drone: 0.8 }, best: 'swarms' },
};

export const FORMATION_KEYS = ['wall', 'spear', 'ring'];

// Fleet stances (PER-346): how the fleet fights and what a move click does. Defensive = Ring formation (rules: src/sim/stance.js).
// leash: how far from its anchor (Protective: the click or the clicked enemy; Defensive: the mothership) a ship may pick a fight (0 = no leash, Aggressive swarms).
// guard: Protective also fights what comes this close to the mothership.
// disengage: seconds after a move click in which a ship that was fighting picks no new fight and flies where the stance says (Aggressive, Protective: to the click; Defensive: home).
export const STANCES = {
  aggressive: { name: 'Aggressive', text: 'Swarm and fight. A move click breaks the fleet off at once.', leash: 0, disengage: 2 },
  protective: { name: 'Protective', text: 'Follows your clicks. Fights only near the click or the mothership, breaks off when you move.', leash: 90, guard: 60, disengage: 0.6 },
  defensive:  { name: 'Defensive', text: 'Hovers around the mothership, shoots only what comes in.', leash: 100, disengage: 2 },
};

export const STANCE_KEYS = ['aggressive', 'protective', 'defensive'];

// Swarm telegraph (PER-318): this many seconds before a swarm the game shows where it comes from, how big it is and when it arrives.
export const TELEGRAPH = { lead: 10 };

// Elite hive drones (PER-298), told apart by colour: amber and violet. Same ship, more health and bite, and a bounty in ore.
export const ELITES = [
  null,
  { id: 'amber',  name: 'Amber drone',  hp: 2,   dmg: 1.4, shield: 0,  od: 3, bounty: 10, armor: 1 },
  { id: 'violet', name: 'Violet drone', hp: 3.5, dmg: 1.8, shield: 15, od: 6, bounty: 25, armor: 1 },
];

// Hive variants (PER-319): drones of a special kind, each with its own answer. hp/dmg/speed are factors of a plain drone.
//  aegis: a shield that grows back unless hit, so only focus fire (click it) breaks it.   splitter: slow and tough, bursts into mites;
//  Ring and chain lasers clean up the mites.   raider: hunts miners from the first second; Recall (R) puts them under the mothership's guns.
export const VARIANTS = {
  aegis:    { name: 'Aegis drone', hp: 1.3, dmg: 1,   speed: 1,    shield: 20, regen: 11, delay: 1.4, bounty: 18, od: 4, answer: 'focus fire: click it' },
  splitter: { name: 'Splitter',    hp: 4,   dmg: 0.8, speed: 0.75, split: 3,  bounty: 18, od: 5, answer: 'kill it far out; Ring clears the mites' },
  mite:     { name: 'Mite',        hp: 0.45, dmg: 0.8, speed: 1.35, bounty: 0, od: 1 },
  raider:   { name: 'Raider',      hp: 1.6, dmg: 1.6, speed: 1.4,  bounty: 10, od: 4, answer: 'Recall the miners (R)' },
};

// Boss (PER-319), Brood Heart in three phases by core health: 1 spines regrow; 2 (below phases[0]) a shield cycle and guards;
// 3 (below phases[1]) the last stand: no more shield or regrowth, swarms come at once and faster.
export const BOSS = {
  phases: [0.66, 0.25],
  regrowEvery: 50,                               // seconds between one regrown spine and the next
  shield: { first: 10, every: 28, up: 4, warn: 2.5, taken: 0.25 }, // core takes this share of damage while the shield is up
  guards: [1, 2],                                // aegis guards summoned when phase 2 and phase 3 begin
};

// How much of each new hive move a sector brings (balance knobs, tuned with whole-run sims in PER-319): aegis/splitter scale their share of a swarm, raid its rate.
export const HIVE_MIX = { aegis: 0.5, splitter: 0.5, raid: 0.5 };

// Mortars (artillery spines) stand here, in front of the core.
export const MORTAR_SPOTS = [{ x: 506, y: 142 }, { x: 506, y: 218 }, { x: 470, y: 180 }];
