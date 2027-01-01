# Deepline: one-page design (28 Dec 2026, PER-289)

**One line:** a sci-fi pixel roguelite in the browser. You fly a mothership across a galaxy that a hive is eating, win short real-time duels against hive outposts, and merge your fleet into ever stronger ships between sectors. Single player first; ghosts of other players' fleets later; live multiplayer last.

## Pillars (cut anything that serves none)
1. **Command, never micro.** One click sends the fleet, one key recalls it, Overdrive is a timing choice. No rule editors, no unit-by-unit control.
2. **Every sector gives a merge you want.** Two of a kind make one stronger ship; crystal and cards decide which tree grows.
3. **Pressure you can see.** The hive grows by the clock (waves) and on the map (one column per jump). A loss is never a surprise.
4. **My fleet becomes a story.** Runs end with a fleet you are proud of; later it lives on as a ghost in other players' runs.

## Core loop
- **Second to second (duel):** miners bring ore → build fighter or miner (choice) → merge pairs → click where the fleet goes → recall when a swarm comes → Overdrive at the right moment.
- **Minute to minute (run):** duel → hangar merge → pick 1 of 3 cards → choose the next sector on the map while the hive spreads → boss.
- **Run to run:** unlock new options (motherships, card pools), never raw power.

## What level 1 proves (gate before anything else)
From the research (`pro-gamedev-research-2026-12-28.md` on PER-289):
1. The player is busy: at least 3 meaningful commands per minute (shown on the end screen as Commands / min).
2. After the duel the player wants to merge and can say why.
3. A loss teaches something (the lost screen gives three hints).
4. A new player understands the screen in 5 seconds (5-second test, see `playtest.md`).
5. The player asks for one more duel.

## Level 1: Kessler Belt (built)
- Prospector mothership (laser turret) on the left, hive outpost on the right: core plus 2 spines plus 3 harvesters.
- 22 ore rocks and 3 crystal rocks in the middle (crystal is risky to fetch).
- Hive spawns defenders every 5.5 s, sends swarms from 0:40 every 24 s, each 30 % bigger.
- Merges (PER-322): 2 Mk I → a Mk II of the chosen branch: Lancer (long range, pierces armour), Bulwark (tank, draws fire) or Swarmer (splits when destroyed; the default). The picker beside Merge (duel) and the three branch cards (hangar) choose it. 2 Mk II of a branch + 1 crystal → its Mk III.
- Evolutions: a Mk III plus a matching card or mothership part becomes a named ship at once (duel or hangar): Arc Lancer (Chain lasers card), Rail Lancer (Mining laser turret part), Warden (Reinforced hull card or hull part), Citadel (repair field level 2), Swarm Matron (Twin hangar card), Hornet Queen (Heavy rounds card). Found ones go into the pilot's codex (hangar). The live 1v1 keeps the old fighter → heavy → elite.
- Overdrive fills over time and by kills: 6 s of 1.6x speed, 2x fire rate.
- Objectives teach one thing at a time; the end screen gives 3 stars (win, under 4 minutes, 3 or fewer lost) and a 1-of-3 reward card.
- Balance (`tools/dl.py sim`): smart bot wins about 18 of 20 in about 80 s; doing nothing loses at about 110 s; fighter rush without merging loses 20 of 20.

## One run (built, PER-290)
- **Map:** 4 columns. Columns 1 to 3 hold 2 sectors each (traits: Quiet = weak hive, few rocks; Rich = many rocks and crystal, swarms come early; Nest = strong hive, win it and choose from 4 cards), column 4 is the boss. You pick one sector per jump. The hive eats one column per jump (Hive pressure 0, 25, 50, 75 %), and every later duel has more spines, hive health and damage, bigger swarms (`sectorLevel` in data.js).
- **Duel to duel:** surviving fighters, heavies, elites and crystal come with you; the mothership is repaired.
- **Hangar after each duel:** merge (M), build fighters from leftover ore (B), pick 1 of 3 cards (1 to 3; the first offer shows one common, one rare, one legendary). 9 cards, each changes the next duels.
- **Boss "Brood Heart":** 5000 core health, 5 spines, spines shield the core. Three phases (PER-319, numbers `BOSS` in data.js): spines grow back one at a time; below 66 % core health a shield cycle (core takes 80 % less while it is up, ring and timer show it) and Aegis guards; below 25 % the last stand (enraged: bigger swarm at once, faster spawns, no more shield or regrowth).
- **Save:** after each sector, hangar choice and map choice (`localStorage deepline.save`, plain JSON from `run.js`). Title shows "Continue run". A lost or won run deletes the save. Loss of the mothership ends the run.
- **Balance now:** smart bot (a decent first-time player) wins the run about 30 to 50 % of seeds; passive loses 5 of 5. Bot game time of a run is only 3 to 4 minutes: it plays the duels quicker than a person. Re-balanced in PER-301 (`docs/balance.md`, `CURVE` in data.js): smart bot wins 31 % of runs, fights get longer and harder in order. Open: measure human run time (target 15 to 20 minutes) with `window.__dl.runs()` and `playtest.md`.

## Feedback round 1 (built, PER-290, 30 Dec 2026)
- Combat rules: attack-move, focus, recall as a real escape with guard at home, target order, ships face what they shoot (`docs/combat.md`).
- Repair field on recall, upgradable. Ship levels shown as Mk I / II / III with pips.
- Mothership modules (PER-324): 3 slots and 10 modules fitted in the hangar for ore (35 to 70 each): Heavy laser, Hull plating, AI chip, Repair drones, and six with a rule of their own: Flak turret (shoots down enemy shots), Cloak (nothing hurts the mothership for 6 s once below half hull), Tractor beam (drags the toughest drone in and holds it), Ore refinery (loads pay 15 % more and charge Overdrive), Fast yard, Overdrive capacitor. A full ship swaps one out (no refund) or takes one out. Every module is fitted once, so a run builds a different ship. Data in `src/sim/data/modules.js`. Every won sector gives salvage ore (40 + 20 per jump) for them. Old saves: each part with a level becomes its module.
- Sound effects made with Web Audio, N mutes. Dev mode (` or Shift+D, `?dev=1&at=boss&fleet=strong`) starts at any point; dev runs are never saved.
- Recall (R) is for the miners: they shelter in the repair field, fighters keep fighting. Background music made with Web Audio (calm on menus, more drive in swarms, heavier at the boss), J switches it.
- Ideas from DarkOrbit not built yet (formations as stances, repair drones, boss variants, ore refining in two steps): research file on PER-290; Severin picks on the drafts board per-290-darkorbit-ideas.

## Idle-style play (built, PER-297, 30 Dec 2026)
Autopilot with four switches (Build, Merge, Attack, Recall miners; A = all) in `src/sim/auto.js`, numbers in `AUTO` (data.js). Saved with the run. Slower than a person (decides every second), no Overdrive, waits 6 s after the player's own order. "Auto hangar" button. Details and balance: `docs/idle.md`.

## Not now (kept on the space as later tickets or ideas)
Carrier and Mind motherships, hangar and turret merge trees, legendary cards beyond the teaser, Rust/WASM.

## DarkOrbit picks (built, PER-298, 30 Dec 2026)
Six picks from the drafts board per-290-darkorbit-ideas: formations Wall / Spear / Ring (keys 1 2 3), lock-on lines, Overdrive cooldown ring, repair drones (level 3 of the Repair field), amber and violet elite hive drones, pilot rank across runs (unlocks options, never raw power). Rules and numbers: `docs/combat.md` items 8 to 13. Still later: ammo types, scrap and cores, repair bot card, escort drones, gate sector.

## AI chip and wishes (PER-294)
A mothership module fitted in the hangar (PER-324: 100 ore, straight to level 2; before it was a two-step part, 60 then 100). Level 1 (still the Mind's, and what the wishes build on): miners work 20 % faster, pick rich rocks and each one flees a swarm by itself; fighters finish wounded enemies first. Level 2: pulls the fleet home in a Ring when a swarm reaches the mothership (gives the old formation back after), fires Overdrive when a crowd is close, hints merges (and merges itself after the wish). From level 2 the AI asks for **wishes** in the hangar, three per hangar, never the same twice in a run (8 in `AI_WISHES`, data.js): yes (pay, full effect), deal (half price, weaker) or not now (it sulks, 25 % slower for 2 sectors). Every granted wish makes the next ore price 25 % higher. Rules: `src/sim/ai.js`, numbers in `AI`, tests `tests/test_ai.py`. The chip is for hands-free play, not raw power: with a bot that clicks nothing it doubles the wins; with a bot that plays well it is neutral (see the ticket's balance runs).

## Outpost network (PER-308)
Every won sector becomes your outpost and sends ore into every later duel (a trickle, shown under Ore in the HUD). Taken outposts of neighbouring columns link; the map shows the chain. In the hangar each outpost is a free choice: **Drill** (steady 0.3 ore/s) or **Relay** (0.12 alone, +0.18 per link: better in the middle of the chain). Trait scales it (Quiet x0.8, Rich x1.5, Nest x1.2); every outpost beyond the second adds 10 % to the whole network. Code: `OUTPOST` in data.js, `outpostNet`/`outpostFlow`/`setOutpost` in run.js, flow in duel.js. Balance (30 seeds, whole runs): smart 12 to 17 wins, idle 5 to 7, boost 13 to 18, passive still loses. Tests `tests/test_outposts.py`.

## Live 1v1 duel (PER-309)
Title → Live duel: open a duel and wait, or join a waiting pilot with one click. Two motherships (left and right, each player sees their own on the left) on a mirrored ore field, no hive; destroy the rival mothership. Same controls as a hive duel, autopilot (A) included. From 3:00 both hulls burn (sudden death), so every duel ends. Lockstep over the app server: both browsers run the same simulation and the server only passes commands on and compares fingerprints; the end screen says "Same result in both browsers". Autopilot against autopilot: even (3:3 over 6 seeds), 2.5 to 3.5 minutes. Not yet: rank or rewards from duels, friend invites by link, reconnect after a reload.

## Depth audit and Heat (PER-332, 30 Dec 2026)
Miners above four cost 5 ore more each (`ECON`), because "many miners, then fighters" was a dominant plan (80 % wins). **Heat 0 to 5**: after a won run "Again, harder" adds one hive rule per step (bigger swarms, tougher hive, the hive counters one ship type, 20 ore less, elites and armour), plus one handicap for +50 % pilot xp (Glass fleet, Thin hull, Slow forge, Lean salvage). A win at your highest heat opens the next. Heat never changes your ship. Persona matrix: `tools/dl.py personas`, see `docs/depth-audit.md`. **Cadet help** (PER-366): until the first won run the first sectors of Heat 0 are gentler (`CADET`, docs/balance.md), so a beginner can win the first games.


## The map, node types and run length (PER-320)

- **Full run:** 6 columns of 3 to 4 nodes with crossing routes (each node leads to its nearest node in the next column and often its neighbour; every node has a way in), then the Brood Heart. You can only follow a route from where you are. The first column is all fights.
- **Quick run (phone):** 2 columns and the boss, 3 sectors, about 6 minutes. Own difficulty (`MAPS.quick`).
- **Node types** (`NODE_TYPES`, `NODE_WEIGHTS` in data.js): **Sector** (fight, as before), **Elite** (tier +0.8, +1 spine, 15 % tougher drones; after a win a rare card is guaranteed and salvage is 1.5x), **Trade post** (no fight: 3 cards for ore, 70/120/200 by rarity, crystal for 60 ore (2 per post), mothership parts 25 % off), **Repair dock** (no fight: 4 free fighters and 1 crystal), **Event** (7 events with 2 to 3 choices and a price; some make the next sector's hive up to 25 % tougher), **Unknown** (turns into a sector, event, elite, post or dock when you jump). Each column has at least 2 places to fight; shop, dock and elite appear from the third column; the last column before the boss always has a dock, a fight and an elite (and a trade post in 4-node columns).
- **Difficulty:** every node has a tier `k` (0 = sector 1, 2 = the old third sector, 3 = the old boss); `sectorLevel` mixes the CURVE rows in between (`curveAt`). The last full column is tier 3.2, the boss tier 4 (CURVE row 5). Hive cores have 2.4x the health of the old curve from the second sector on (`MAPS.full.coreMul`): fights last 90 to 120 s instead of 60 to 70 s.
- **Run length:** smart bot, won full runs: 9 to 11 min of fighting (575 s); with 7 hangars, map and events a person needs 15 to 20 min (docs/balance.md, 1.8x rule). Sector xp is halved in a full run (elite 0.75) so a won run pays about what the old act paid.
- **Save format v7:** adds `mode`, node `type`, `k`, `links`, `next`, `event`, `shop`, `seenEvents`, `hangarNote`. `migrateRun` brings v1 to v6 saves up; an old map becomes a `classic` map with links from every node to the whole next column.

## Final balance (PER-359 and PER-327, 1 Jan 2027, v51/v52)
Whole-run bots, 40 seeds each (plan `challenge`, 4400 runs): smart on Heat 0 wins 50 % (target 35 to 55), autopilot with Overdrive 40 %, autopilot alone 13 %, phone tapper 8 % (low, proposal on the drafts board), never-merge and rush 0 %. Heat ladder 50, 43, 18, 8, 3, 3 % from Heat 1 to 10 (no cliff). All eight motherships between 35 and 68 %. A won run is about 10 min of fighting, 15 to 20 min with map, hangars and events. Idle-style play stays possible (13 % wins without a click after setup). Changes of the round: Overdrive charges slower, module prices lower, Heat 9 is bigger swarms (not less ore), **overtime**: a sector still open after 6 minutes enrages the hive (bigger swarms, then +10 % damage every 30 s), so no sector can stall. Bugs found by the detectors: none. Details: `docs/balance/baseline.json`, `docs/balance/targets.json`.

