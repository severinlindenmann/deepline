// Merge branches and evolutions (PER-322): numbers of the Mk II branches, their Mk III and the named evolutions. Re-exported by data.js.
// Two Mk I merge into the Mk II branch you choose; two Mk II of one branch and a crystal make its Mk III; a Mk III with the matching
// card or mothership part evolves into a named ship. Traits are the faction ones (units.js) plus:
//  split: on death it bursts into `n` ships of `kind` (they join the fleet). arc: its shot jumps this many times (each jump at `ARC.fall` of the last).
//  ward: own ships within `range` take `taken` x damage. aura: mends own ships within `range` by `heal` hp per second (it keeps fighting).
//  spawn: builds a free ship of `kind` every `every` seconds while fewer than `cap` of its own are alive; they leave with the duel (not kept in the fleet).

export const BRANCHES = {
  lancer:  { name: 'Lancer',  mk2: 'lancer',  mk3: 'lancer3',  role: 'Sniper', text: 'Sniper: stays far back, slow heavy shots that pierce armour.', short: 'Sniper: stays back, slow heavy shots' },
  bulwark: { name: 'Bulwark', mk2: 'bulwark', mk3: 'bulwark3', role: 'Bulwark', text: 'Front line: flies in first, stays in the enemy face and draws the fire away from your fleet.', short: 'Front line: takes the hits' },
  swarmer: { name: 'Swarmer', mk2: 'swarmer', mk3: 'swarmer3', role: 'Drones', text: 'Drones: fly on their own and hunt what is near. Split into small ships when destroyed.', short: 'Drones: roam and hunt on their own' },
};
export const BRANCH_KEYS = ['lancer', 'bulwark', 'swarmer'];

// Mk III of each branch; an evolution is its Mk III plus what the recipe adds (so tuning a Mk III moves its evolutions with it).
const LANCER3 = { hp: 120, speed: 56, radius: 8, range: 96, dmg: 24, rate: 0.8, shield: 40, pierce: true, standoff: 0.9 };
const BULWARK3 = { hp: 230, speed: 50, radius: 9, range: 54, dmg: 11, rate: 0.47, shield: 40, armor: 2, taunt: 70, vanguard: 0.6 };
const SWARMER3 = { hp: 160, speed: 60, radius: 8, range: 62, dmg: 16, rate: 0.5, shield: 40, chain: 1, split: { kind: 'fighter', n: 2 }, roam: { range: 150 } };
export const BRANCH_UNITS = {
  lancer:   { hp: 56, speed: 54, radius: 6, range: 90, dmg: 15, rate: 0.9, pierce: true, standoff: 0.9 },
  bulwark:  { hp: 90, speed: 48, radius: 7, range: 48, dmg: 7,  rate: 0.6,  armor: 1, taunt: 30, vanguard: 0.6 },
  swarmer:  { hp: 54, speed: 62, radius: 6, range: 54, dmg: 9,  rate: 0.55, split: { kind: 'swarmling', n: 2 }, roam: { range: 150 } },
  lancer3: LANCER3, bulwark3: BULWARK3, swarmer3: SWARMER3,
  // evolutions
  arclancer:  { ...LANCER3, dmg: 14, rate: 0.6, arc: 2 },
  raillancer: { ...LANCER3, hp: 110, speed: 52, range: 130, dmg: 46, rate: 1.0, shield: 30, standoff: 0.9 },
  warden:     { ...BULWARK3, taunt: 90, ward: { range: 42, taken: 0.88 } },
  citadel:    { ...BULWARK3, aura: { range: 44, heal: 1 } },
  matron:      { ...SWARMER3, dmg: 15, spawn: { kind: 'fighter', every: 15, cap: 3 } },
  hornet:     { ...SWARMER3, speed: 72, dmg: 15, rate: 0.42 },
};
// Fleet power of each (autopilot and bots attack at a power): Mk II 3, Mk III 8, an evolution 10.
export const BRANCH_TIER = { lancer: 3, bulwark: 3, swarmer: 3, lancer3: 8, bulwark3: 8, swarmer3: 8, arclancer: 10, raillancer: 10, warden: 10, citadel: 10, matron: 10, hornet: 10 };
// A chain shot of an `arc` ship: every jump does this share of the last one and looks this far for the next target.
export const ARC = { fall: 0.25, reach: 45 };

// Evolutions: `from` a Mk III; `needs` one of: { card } in the run, or { part, level } at least that mothership part level. The first recipe that fits wins.
export const EVOLUTIONS = [
  { id: 'arclancer',  name: 'Arc Lancer',    from: 'lancer3',  needs: [{ card: 'chain' }],                    text: 'Its shot jumps on to 2 more enemies.' },
  { id: 'raillancer', name: 'Rail Lancer',   from: 'lancer3',  needs: [{ part: 'laser', level: 1 }],          text: 'A rail gun: the longest reach, one heavy shot a second.' },
  { id: 'warden',     name: 'Warden', from: 'bulwark3', needs: [{ card: 'hull' }, { part: 'hull', level: 1 }], text: 'Draws more fire, and ships close to it take 12 % less.' },
  { id: 'citadel',    name: 'Citadel',       from: 'bulwark3', needs: [{ part: 'field', level: 2 }],          text: 'Mends every ship close to it while it fights.' },
  { id: 'matron',      name: 'Swarm Matron', from: 'swarmer3', needs: [{ card: 'twin' }],                     text: 'Builds a free Mk I every 15 s in a fight (up to 3).' },
  { id: 'hornet',     name: 'Hornet Queen',  from: 'swarmer3', needs: [{ card: 'plate' }],                    text: 'Fast, with quick chain shots. Bursts into 2 Mk I when destroyed.' },
];
// Names on buttons and in the hangar.
export const BRANCH_MARK = { lancer: 'Lancer', bulwark: 'Bulwark', swarmer: 'Swarmer', lancer3: 'Lancer III', bulwark3: 'Bulwark III', swarmer3: 'Swarmer III',
  ...Object.fromEntries(EVOLUTIONS.map(E => [E.id, E.name])) };
