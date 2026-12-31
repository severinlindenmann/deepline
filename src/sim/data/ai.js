// Autopilot, AI chip levels and wishes, live 1v1 numbers. Part of the game's numbers (src/sim/data.js re-exports every file here).

// Autopilot (PER-297): the repeating verbs done by the game, slower and plainer than a person.
// mixAfter (PER-339): below this fleet power (a full strike fleet) the autopilot builds only the main ship, which merges; then the mothership's build cycle.
// elitePower (PER-339): with this much fleet power the autopilot attacks even while an elite drone lives.
export const AUTO = { mixAfter: 16, elitePower: 40, every: 1.0, manualHold: 6, minersWanted: 4, attackPower: 16, bossPower: 22, fee: 0.07, keepAttack: 8, homeDrones: 3, dangerRange: 80 };

// AI chip (PER-294, scenes 5 and 6 of the concept). Level 1: mining and targeting. Level 2: defence, Overdrive timing, merge hints, wishes.
export const AI = {
  mineTime: 0.8,        // level 1: miners work 20 % faster (also: they pick rich rocks, and each miner flees a swarm on its own)
  fleeRange: 70,        // level 1: a miner turns home when a swarm drone is this close
  focus: 22,            // level 1: fighters prefer wounded targets: score bonus up to this for an almost dead enemy
  every: 1.0,           // level 2: seconds between its decisions
  homeDrones: 3,        // level 2: this many drones near the mothership and the AI pulls the fleet home in a Ring
  odCrowd: 5,           // level 2: Overdrive goes off when this many enemies are near the fleet
  hintEvery: 12,        // level 2: seconds between two merge hints
  sulk: 1.25,           // a refused AI thinks 25 % slower ...
  sulkSectors: 2,       // ... for this many sectors
  greed: 0.25,          // every granted wish makes the next ones this much dearer
  wishesPerHangar: 3,
};

// AI wishes: after a won sector the AI asks for ore or crystal. yes = pay, get `yes`; deal = pay `dealCost`, get the smaller `deal`; no = it sulks.
// `yes` and `deal` are duel modifiers (same keys as cards, see mergeMods in run.js).
export const AI_WISHES = [
  { id: 'merge',   name: 'Merge in battle',     say: 'I found a faster way to merge drones. Give me 2 crystal for my core and I will merge fighters during battle by myself.', cost: { crystal: 2 }, dealCost: { crystal: 1 }, yes: { aiMerge: 1 },   deal: { aiMerge: 0.5 },  yesText: 'Merges fighters by itself in every duel.', dealText: 'Merges, but only every second time.' },
  { id: 'mining',  name: 'Tuned mining lasers', say: 'My miners waste a third of every swing. Give me 30 ore and I will tune them.',                                              cost: { ore: 30 },     dealCost: { ore: 15 },     yes: { aiMine: 0.85 },  deal: { aiMine: 0.93 },  yesText: 'Miners work 15 % faster.', dealText: 'Miners work 7 % faster.' },
  { id: 'rhythm',  name: 'Hive rhythm',         say: 'I can read when the hive swarms. One crystal and your Overdrive charges quicker.',                                         cost: { crystal: 1 },  dealCost: { ore: 20 },     yes: { odRate: 1.3 },   deal: { odRate: 1.12 },  yesText: 'Overdrive fills 30 % faster.', dealText: 'Overdrive fills 12 % faster (pay 20 ore).' },
  { id: 'shield',  name: 'Shield reroute',      say: 'Let me reroute the engines into the hull plating. 25 ore.',                                                               cost: { ore: 25 },     dealCost: { ore: 12 },     yes: { motherHp: 1.2 }, deal: { motherHp: 1.1 }, yesText: 'Mothership has 20 % more hit points.', dealText: 'Mothership has 10 % more hit points.' },
  { id: 'aim',     name: 'Aim overlay',         say: 'I could paint the weak spots of every drone for your fighters. It costs 2 crystal.',                                       cost: { crystal: 2 },  dealCost: { crystal: 1 },  yes: { dmg: 1.15 },     deal: { dmg: 1.07 },     yesText: 'Fighters hit 15 % harder.', dealText: 'Fighters hit 7 % harder.' },
  { id: 'queue',   name: 'Spare hangar bay',    say: 'There is a spare bay behind the hangar. Give me 35 ore and I will open it.',                                              cost: { ore: 35 },     dealCost: { ore: 18 },     yes: { fastBuild: 0.8 }, deal: { fastBuild: 0.9 }, yesText: 'Fighters build 20 % faster.', dealText: 'Fighters build 10 % faster.' },
  { id: 'scan',    name: 'Deep scan',           say: 'I can scan the next sectors for crystal. 20 ore and you start with 1 crystal and one more crystal rock.',                 cost: { ore: 20 },     dealCost: { ore: 10 },     yes: { crystal: 1, crystalRocks: 1 }, deal: { crystalRocks: 1 }, yesText: 'Start with 1 crystal, 1 more crystal rock.', dealText: '1 more crystal rock.' },
  { id: 'reclaim', name: 'Wreck reclaim',       say: 'Dead drones are good parts. Pay 40 ore and I will rebuild some of them as ours.',                                          cost: { ore: 40 },     dealCost: { ore: 20 },     yes: { salvage: 0.08 }, deal: { salvage: 0.04 }, yesText: 'Some destroyed drones join your fleet.', dealText: 'A few destroyed drones join your fleet.' },
];

// Live 1v1 duel (PER-309): two motherships face each other on a mirrored field, no hive. Both browsers run versus.js.
// turnTicks: ticks per lockstep turn; delay: turns between a click and when it happens (hides the network);
// hashEvery: turns between fingerprint checks; sudden: from then on both motherships lose `decay` hull per second.
export const VERSUS = {
  mother: { x: 70, y: 180 },
  start: { ore: 60, crystal: 0, miners: 2 },
  field: { rocks: 11, crystals: 2, x0: 128, x1: 300, y0: 72, y1: 292 },
  sudden: 180, decay: 4,
  turnTicks: 6, delay: 3, hashEvery: 10,
  auto: { every: 1, miners: 4, attackPower: 10, keepAttack: 5, homeRange: 120 },
};
