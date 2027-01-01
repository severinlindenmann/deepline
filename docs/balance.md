# Deepline: difficulty curve (PER-301, 30 Dec 2026)

Research used (short): Slay the Spire and Into the Breach ramp by giving each act a new pressure while the player's tools grow
in steps, and keep the first fight winnable so the player learns. Roguelites feel fair when a loss is usually the player's last
choice, not the first fight, and when the boss is the hardest, longest fight. Rule here: **every fight longer and sharper than the
one before it, the boss the longest; the carried fleet must never make a later fight shorter than an earlier one.**

Measured before (smart bot, 40 seeds): S1 95 s, S2 43 s, S3 36 s, boss 49 s, run 3.4 min. The carried fleet snowballed, so the
curve fell instead of rising. One real duel (human, 30 Dec): 159 s against the bot's 80 s, so a person needs about 1.8x the bot.

## Target (smart bot = decent first-time player; a person takes about 1.8x, plus map and hangar time)
| Fight | Bot time | Smart bot wins the fight | Feel |
|---|---|---|---|
| Sector 1 | 80 to 100 s | 90 % | teaches, rarely lost |
| Sector 2 | 110 to 140 s | 85 % | first real test, a few ships lost |
| Sector 3 | 140 to 180 s | 75 % | the fleet must be merged and used well |
| Boss | 180 to 240 s | 50 % of those who reach it | hardest and longest, three phases, last stand at 25 % core health |
| Whole run | 9 to 11 min bot, 15 to 20 min person | smart wins 30 to 40 % of runs | |

Other bots: passive loses sector 1 every time, rush (no merging) loses sector 1 or 2 every time, the autopilot-only bot (idle)
may win sector 1 and 2 but loses sector 3 or the boss (it is for watching, and watching must not win).

## Result (30 Dec 2026 measure, PER-314; numbers in `CURVE`, data.js; `tools/dl.py sim --run --bot <bot> --seeds 1-40`, 40 seeds each)
Fight columns: won of those who reached it, mean time of that fight (smart bot).
| Fight | Smart: won / mean time | Boost (autopilot + Overdrive): won | Idle (autopilot only): won |
|---|---|---|---|
| Sector 1 | 35 of 40 (87 %) / 99 s | 31 of 40 (77 %) | 22 of 40 (55 %) |
| Sector 2 | 29 of 35 (82 %) / 96 s | 27 of 31 (87 %) | 19 of 22 (86 %) |
| Sector 3 | 23 of 29 (79 %) / 95 s | 23 of 27 (85 %) | 17 of 19 (89 %) |
| Boss | 21 of 23 (91 %) / 92 s | 18 of 23 (78 %) | 10 of 17 (58 %) |
| Whole run | **21 of 40 runs (52 %)**, a won run takes 5.1 min of bot time | 18 of 40 (45 %) | 10 of 40 (25 %) |

Passive and rush win 0 of 40 (both lose sector 1). So the old note "smart wins 31 %" was out of date: it is **about 52 %** today (52 to 57 % over
several measures), above the 30 to 40 % target. Two things are still off the target above and are the next balance job (proposal 15 and 24):
the autopilot alone (idle) wins a quarter of all runs, and fights do not get longer later (about 95 s each; the boss is as short as sector 3).
A person needs about 1.8x the bot time, so a run is about 9 to 11 min including map and hangar, under the 15 to 20 min goal: raise `coreHp`
of sectors 2, 3 and the boss first (long fights, not harder ones).
Since the last measure (PER-314): a free emergency miner (no soft-lock) and new ships gathering at the mothership; both change the sim, so the lockstep golden hash changed.
What changed: `CURVE` table (core health, hive ship health, damage, swarm size/growth/timing, guard drones, a garrison already at the core when a fight
starts); hive garrison and `defCap` in duel.js; salvage ore 40+20 per jump became 60+30 per jump. Elite merge still costs 1 crystal (2 made the boss unbeatable).
Why the old curve fell: three elites from sector 1 killed a sector in 30 s. A garrison forces a build-up before the push; swarms are gentler in the
long fights so a long fight is not a losing fight.

## Depth audit (PER-332, 30 Dec 2026): economy
`ECON.minerStep = 5` (miners above four cost 5 ore more each). Before: the plan "8 miners, then fighters" won 80 % of normal runs; after: 50 %. Over the seven shared starts 66 to 49 %. Other plans are unchanged because they never build more than four miners. Details, the whole matrix and the experiments: `docs/depth-audit.md`. The smart bot numbers above (52 %) were measured with the old `runBotChoose`; the persona `smart` (`src/sim/personas.js`) plays closer to a first-time player and wins 20 to 30 % on a normal start.


## Full map (PER-320, 31 Dec 2026)

The gate now plays the **full map** (6 fight columns, 3 to 4 nodes each, boss) as `standard`; `quick` and `classic` are scenarios.
Smoke (30 seeds): smart 37 %, idle 3 %, boost 43 to 45 %, passive and rush 0, quick run: smart 47 %, idle 27 %. Fights last 90 to 120 s
(sector 1: 101 s). A won run of the smart bot takes 575 s of fighting (9.6 min); with the stops between a person needs 15 to 20 min.
Knobs for later tuning: `MAPS.full.kMax/bossK/coreMul` (difficulty of the columns), `CURVE` row 5 (the boss tier of a full run), `ELITE`, `SHOP`, `DOCK`, `EVENTS`.
Targets for the full map are in `docs/balance/targets.json`; the baseline was moved on purpose (the run is twice as long). Idle wins only 3 %: PER-318 reworks the autopilot.

## Factions part 1 (PER-339, 31 Dec 2026)
Four motherships, each with its own ships (data.js `MOTHERSHIPS`, the ships in `UNITS`) and one persona in `src/sim/personas.js`:
`mixed` (Prospector, mixed build), `defensive` (Bulwark), `aggressive` (Carrier), `mindIdle` (Mind, autopilot only). Plan `factions` in
`docs/balance/targets.json` (40 seeds); the same four go in smoke (30 seeds) with a band of 25 to 70 % each.

| Mothership | persona | seeds 1-40 | seeds 41-80 |
|---|---|---|---|
| Prospector | mixed | 63 % | 55 % |
| Bulwark | defensive | 63 % | 57 % |
| Carrier | aggressive | 43 % | 43 % |
| Mind | mindIdle | 45 % | 50 % |

Armour rule: a hit does `max(1, dmg - armor)`, unless the shooter `pierce`s (Longbow). Spines and the amber and violet elites have armour 1
(spine hp 200 -> 180 to pay for it); the Anvil has 2. The autopilot builds only the main ship until the fleet power reaches `AUTO.mixAfter`
(16), then the mothership's `auto` cycle: a first fleet of mixed ships merged worse and lost sector 1 more often (boost 60 -> 43 %).

Full run check (`tools/balance.sh full`, 31 Dec 2026) found games that never ended, all new with PER-339 because the fleets now live longer:
- At Heat 5 the hive keeps hatching elite drones, and the autopilot never starts an attack while one lives (PER-318). It waited for ever
  and grew past 400 units. Now it attacks anyway from fleet power `AUTO.elitePower` (40). Autopilot wins come about 40 % sooner.
- The `phone` persona (no formations) went into Ring to defend and never came out. It now leaves its own Ring to attack.
- The `defensive` persona (Bulwark) asked for Spear near a mortar; the Bulwark has none, so it stayed in Ring. It now picks Wall.

## Factions part 2 (PER-340, 31 Dec 2026)
Two more motherships, both locked behind pilot rank (`MOTHERSHIPS.<id>.rank`: Foundry 2, Corsair 3; a named mothership in the address skips it).
Personas `pirate` (Corsair) and `miner` (Foundry); scenario `convoyRoad` (every sector a Convoy sector). Both are in the smoke and factions plans, bands 25 to 70 %.

| Mothership | persona | seeds 1-40 |
|---|---|---|
| Prospector | mixed | 65 % |
| Bulwark | defensive | 50 % |
| Carrier | aggressive | 48 % |
| Mind | mindIdle | 53 % |
| Corsair | pirate | 38 % |
| Foundry | miner | 55 % |

What the numbers taught (40-seed runs, `tmp` scripts that set one number and played whole runs):
- Corsair lost first of all because the Raider and the Dart are weak against armour 1. Raider now pierces armour (damage 5, cost 30) and Plunder pays 4 ore for every
  drone a Corsair ship kills (plus 45 and the load for a harvester, the whole cargo for a convoy). A Hook in the persona's build list lost runs (it costs a crystal that
  a Mk III needs), so the persona builds none; the Hook is a player's tool. Mother hull points never mattered in these runs: fights are lost by too little firepower.
- Foundry: +50 % miner cargo alone gave 63 to 88 % wins. Weakness now: 30 ore less at the start, a laser at 70 %, hull 400 and miners that cost 40 ore (`mods.minerCost`). 55 %.
- Mind (autopilot only) fell to 20 % when the map got a fourth trait (every map changed) and recovered to 53 % with two fighters in its kit.
- Convoy sectors are about as hard as other sectors (smart 33 % on a map of only Convoy sectors, 40 % on the normal map). The autopilot's attack goes for a convoy first.
- Wrong-faction cross check of PER-338 section 9: not met as written. A persona's build list is the mothership's own, so a pirate persona on the Prospector plays the Prospector's ships and wins more (68 %). The rules matter, the persona does not carry them.
- The smoke and full baselines moved on purpose: the new trait shuffles every map (smart 27 to 40 % in smoke). Full run (40 seeds, every persona): bugs none, 20 targets in band, no game that never ends.

## Factions part 3 (PER-341, 31 Dec 2026)
The Scrapper (`MOTHERSHIPS.scrapper`, pilot rank 5, the new rank Ace): every ship that dies, own or hive, leaves a wreck for 20 s (`WRECKS`); the mothership's
crane lifts wrecks within 70 px by itself, Salvagers fetch the rest; scrap pays for crafting (`CRAFT`: Scrap press 1 scrap + 1 ore to 1 alloy, Wreck rebuild
3 scrap in a duel, Armour plating 4 alloy and Overclock 3 scrap + 2 alloy once per run in the hangar). Mk III costs 3 alloy instead of a crystal. Weakness: no fights,
no scrap; miners carry 90 %. Minelayer (`MINES`: a mine every 5 s, 20 damage in 26 px, at most 5 out) for Scrapper and Bulwark; Flare (a 10 s decoy that
lures flying hive ships, no loss when it burns out) for Prospector, Carrier and Corsair. Trait `wreckfield`: plays like a Quiet sector (17 rocks, weak hive)
plus 9 old wrecks of 3 scrap and 3 guards. Persona `crafter` (Scrapper), scenario `wreckRoad`; crafter is in the smoke and factions plans, band 25 to 70 %.

| Mothership | persona | seeds 1-40 | seeds 41-80 |
|---|---|---|---|
| Prospector | mixed | 65 % | 55 % |
| Bulwark | defensive | 50 % | |
| Carrier | aggressive | 45 % | |
| Mind | mindIdle | 53 % | |
| Corsair | pirate | 38 % | |
| Foundry | miner | 53 % | |
| Scrapper | crafter | 43 % | 35 % |

What the numbers taught (40-seed runs with `tmp` scripts; the old main compared seed by seed from a `git archive` of origin/main):
- Putting `wreckfield` into the trait pool reshuffled every map: smart fell from 40 to 27 % and autopilot plus Overdrive rose to 43 % (above smart), with no rule changed.
  Wreckfields are laid over a finished map with their own generator instead (`WRECKFIELDS`, map.js), so every other node stays as it was.
- A Wreckfield in place of any node still cost smart 6 of 18 wins (45 to 30 %): it took the Rich sectors smart heads for. Now a Wreckfield only replaces a Quiet
  sector (`WRECKFIELDS.from`, chance 0.6 per column with one, about 1 per map) and plays like one, so for the other motherships it is the same stop with a few guards:
  smart 16 of 40 (main 18), boost 15 (main 16), Prospector 26 (main 27). The old act has none.
- Scrapper with miners at 80 %: 33 % (seeds 1-40); at 90 %: about 40 %. The crane does most of the work (the fleet fights near home); the persona's plan is
  the autopilot's `auto` cycle plus Wreck rebuild and the one-click crafting (`autoCraft`: Overclock, plating, then the press).
- Prospector sits high (main alone: 27 of 40 = 68 % after PER-321's events); not changed here.

## Factions part 4: the Guild (PER-342, 31 Dec 2026)
The Guild (`MOTHERSHIPS.guild`, pilot rank 6 (Veteran); all eight motherships are open then). Run level: `credits` (30 at the start). Every sector of a full map has
a price in the swing 0.5 to 2.0 (`MARKET`, drawn from the run seed on its own generator, shown on the map as a tag; the old act has none). In the hangar the Guild sells 20 ore
a click at the price of the sector it just won, buys ships for 0.8 credits per ore of their price, and hires a squad of 3 mercenaries for 80 credits (they fight one duel, then
they are gone; at most two squads wait). Trait `market` (laid over Quiet sectors with its own generator like the Wreckfield, 0.5 per column with one): every mothership sells ore
there at 1.5, and may hire a squad for 1.5 times the price; it plays like a Quiet sector. Outposts: the Guild's pay 25 % more and do not send ore straight in: they fill a cache of 90 ore
in the field, a Hauler (hp 40, cargo 30) carries it home, so the Guild needs a living Hauler (it starts with one). Weakness: mothership laser 25 %, hull 320, no repair beyond the
field, kit of one Hauler and one fighter. Persona `trader` (routes to the best price without Nests, sells, buys a Hauler when none is left, hires a squad every duel, turns credits into
fighters), cross checks `traderOnProspector` and `mixedOnGuild`, plans `guild` (40 seeds) and `cross` (100 seeds) in `docs/balance/targets.json`.

| Mothership | persona | seeds 1-40 | seeds 1-100 |
|---|---|---|---|
| Prospector | mixed | 57 % | 58 % |
| Bulwark | defensive | 48 % | |
| Carrier | aggressive | 35 % | |
| Mind | mindIdle | 48 % | |
| Corsair | pirate | 55 % | |
| Foundry | miner | 50 % | |
| Scrapper | crafter | 45 % | |
| Guild | trader | 60 % | 54 % |

No faction wins above 70 % and every one wins at least 35 %. Cross check (100 seeds): the Guild plan on the Guild 54 %, the Prospector plan on the Guild 48 %, the Guild plan on
a Prospector 57 %, the Prospector plan on a Prospector 58 %. The market is worth about 6 points on the Guild; the Prospector, with no weakness, is simply stronger in raw
power, so the Guild plan does not do worse on it (its trade rules do nothing there, and the Prospector is strong). The 95 % ranges overlap: with 100 seeds only a gap above 15 points shows.

What the numbers taught:
- A Guild with outposts from the start, +50 % outposts, a full cache at the start of every duel and two fighters in the kit won 88 % (seeds 1-40); the credits and squads were not
  the cause (a plan with no squads won 78 %). Without starting outposts and the full cache, 70 to 73 %; without the kit fighters, 55 %.
- With the kit Hauler alone the first duel is lost often (S1 62 to 70 %): a Hauler does not fight. One kit fighter brings S1 to 85 % and was needed for the identity ("weak start, strong middle").
- The persona's route first took the highest price, which led into Nests: it must skip Nests (S1 64 -> 84 %).
- Selling at a price of at least 1 only, and buying ships at 0.8, is worth about 10 %; the swing 0.5 to 2.0 matters little for the plan because spare ore at the hangar is small.
- Mercenary squads (3 x hp 22, dmg 4) change little: a plan with no squads wins about the same. They are a safety net for a lost sector, not a strategy.

## Cadet help for new pilots (PER-366, 1 Jan 2027)
Severin wants the first games easy and the game harder only when you dive deeper. Three persona playtests by screenshot (a beginner who never played strategy, a phone player, a strategy veteran) and the bots agreed: a new pilot lost sector 1 (beginner 0 of 3, phone 0 of 2; phone bot wins sector 1 only 70 %, 8 % of runs).
`CADET` (sectors.js): until the pilot's first won run, at Heat 0 and not in the daily run, the first sector has gentler swarms (growth -0.12, one drone smaller, 20 s later, 6 s more between), 20 ore more, core 80 % and hive damage 85 %. Half of it at tier 1, nothing from tier 2 on, never on the boss. The run keeps `run.cadet`; a toast says so when the run starts. Tests and bots that start with `play=1` keep the normal hive (`cadet=1` turns it on, `cadet=0` off).
Plan `cadet` (1280 runs, 40 seeds; whole runs won, sector 1 won):
| Player | Normal | Cadet | Sector 1 normal -> cadet |
|---|---|---|---|
| smart | 50 % | 68 % | 98 -> 100 % |
| autopilot + Overdrive | 40 % | 70 % | 73 -> 98 % |
| autopilot alone | 13 % | 33 % | 50 -> 95 % |
| phone tapper | 8 % | 13 % (quick run 33 -> 55 %) | 70 -> 98 % |
| careful turtle | 33 % | 70 % | 53 -> 100 % |
| passive, rush, spam | 0 % | 0 % | unchanged: doing nothing still loses |
The boss and the later sectors are the same, so the first win still has to be earned; after it the normal Heat 0 and the Heat ladder apply.
