# Deepline

A sci-fi pixel roguelite for the browser. You fly a mothership across a galaxy that a hive is eating, win short real-time duels against hive outposts, and merge your fleet into stronger ships between sectors. A sector map, a hangar with parts and cards, a boss, ghost fleets of other players and a live 1v1 duel are in.

![A duel: mothership on the left, hive outpost on the right](docs/media/duel-mid.gif)

| Opening a sector | The Brood Heart boss |
|---|---|
| ![First minute of a duel](docs/media/duel1.gif) | ![Boss fight](docs/media/boss.gif) |

Plain JavaScript ES modules and Canvas 2D: **no build step, no engine, no dependencies**. The simulation is pure and deterministic (fixed step, seeded random numbers, own sin/cos), so a seed plus the command log replays a game exactly. That is what makes the ghost fleets and the lockstep live duel possible. Design in `docs/gdd.md`.

Made by [Severin Lindenmann](https://severin.io) together with Claude Code. Licence: [MIT](LICENSE).

## Play it
The plain address is the **lean game** (PER-418, `docs/lean.md`): endless depth, four buttons (Fighter, Merge, Overdrive, Recall), tap to send the fleet. The full classic game is at `?classic=1` (a small Classic button in the menu).

Needs Python 3 and [uv](https://docs.astral.sh/uv/) only for the dev tool; any static server works:
```
python3 -m http.server -b 127.0.0.1 8000    # then open http://127.0.0.1:8000/?play=1
```
ES modules do not load from `file://`. Click to send the fleet, `F` fighter, `B` miner, `M` merge, `R` recall miners, `G` star map and `I` inventory with mid-round upgrades (PER-333; they pause a duel, in a live duel only the map opens and time runs on), `Space` Overdrive, `1 2 3` formations, `Q W E` stances (Aggressive, Protective, Defensive), `N` sound, `J` music, `Y` music style (Classic, Synthwave, Ambient), `X` sound style (Classic, Soft).

## Dev tool
```
uv run --with playwright python tools/dl.py serve          # http://127.0.0.1:8000 (ES modules do not load from file://)
```
URL switches: `?mode=full|quick|classic` (the map of a new run: full = 6 columns of 3 to 4 nodes and the boss, the default; quick = 3 sectors; classic = the old 3 columns of 2, the older tests use it), `?play=1` skip the title and take the safest first sector, `?map=1` (with play=1) stop at the galaxy map, `?seed=N`, `?bot=smart|passive|rush|idle|boost` let a bot play, `?speed=4`, `?hold=1` freeze real time (tests step by hand), `?dev=1` dev mode (also ` or Shift+D on the title), `?dev=1&at=s1|s2|s3|boss|map2|hangar|hangar3|won|lost&fleet=auto|none|strong` start right there. In a dev duel: K win, L lose, O +200 ore, U full Overdrive. N switches sound, J music.

## Test
```
uv run --with playwright python tools/dl.py e2e --jobs 4    # all end-to-end tests in headless Brave, in 4 parallel browsers (--jobs 1 or leave out: one after the other)
sh tools/nodetest.sh                                        # node tests of the sim incl. the golden trace, 2.5 s, no browser
python3 tools/api.py [sim|render|ui]                        # map of every module: header line and exports (ARCHITECTURE.md)
uv run --with playwright python tools/dl.py sim --bot smart # balance runs of the first duel, no drawing
uv run --with playwright python tools/dl.py sim --run --bot smart --seeds 1-20 [--ai 0|1|2] # whole runs (--ai: the bot buys the AI chip to this level and answers wishes): map, 3 duels, hangars, boss
uv run --with playwright python tools/dl.py personas --personas all --scenarios all --seeds 1-40 [--tweak "ECON.minerStep=8"] [--out m.json] # persona x scenario matrix and the dominant-strategy line (docs/depth-audit.md)
uv run --with playwright python tools/dl.py shot out.png --query "play=1&bot=smart" --at 60 --wait 2000
```

Balance gate (every change to `src/sim/` ends with it, PER-343): `sh tools/balance.sh smoke` plays about 630 whole runs on all cores in 15 s, checks for bugs and compares with `docs/balance/baseline.json`; `full`, `sens`, `search`, `tune`: `tools/balance/README.md`.

## Layout
| Path | What |
|---|---|
| `index.html` | Page, HUD panels, screens (title, pause, won, lost) |
| `css/` | All styles, six files in cascade order (ARCHITECTURE.md, Styles) |
| `src/sim/` | **Simulation, pure**: `run.js` (the run: map, fleet and cards carried between duels, hangar, save as JSON), `data.js` (every number, re-exported from `data/` by domain: units, combat, upgrades, cards, map, sectors, ai; `sectorLevel`), `duel.js` (fixed step 1/60 s, commands, events), `rng.js` (seeded), `bot.js` (test players) |
| `src/render/` | `sprites.js` (pixel maps, palette, rocks, hive, glow, pixel font), `background.js` (nebula, planet, stars), `fx.js` (particles), `renderer.js` (frame, scaling, light) |
| `src/ui/overlays.js` | Star map and inventory overlays (HTML builders, `forecast` of next sectors, `moduleSlots`); mid-round upgrades are `FIELD_UPGRADES` in data.js and the `field` command in duel.js |
| `src/ui/tutorial.js` | Objectives of the first duel (only in jump 1) |
| `src/ui/dev.js` | Dev mode: ready-made runs at any point |
| `src/audio.js` | Sound effects (Web Audio, no files), reads events like fx.js |
| `src/main.js` | Entry: loads the shell parts, loop, boot, test hooks `window.__dl` |
| `src/shell/` | Game shell in parts: core, flow (run screens), events, devmode, lobby (live 1v1), panels, input, pause, hud; shared state `S`, cross calls `A` (ARCHITECTURE.md) |
| `tests/` | `test_level1.py` (one duel), `test_run.py` (whole run, map, hangar, save), `test_map.py` (the full map: routes, elite, trade post, repair dock, events, unknown nodes, quick run, old saves), `test_feedback.py` (HUD, combat, parts, salvage), `test_sound.py` (music, sound, styles), `test_devmode.py` (dev mode, old saves), `test_darkorbit.py` (formations, lock-on, Overdrive ring, repair drones, elites, pilot rank),  `sim.html` headless balance runner |
| `tools/dl.py` | Dev tool: serve, e2e, sim, shot |
| `src/sim/pilot.js` | Pilot rank across runs: ranks, xp, what each rank unlocks |
| `src/sim/ai.js` | AI chip level 2: defence, Overdrive timing, merge hints; levels, wishes: `AI`, `AI_WISHES` in data.js, `answerWish` in run.js |
| `src/sim/branch.js`, `src/sim/data/branches.js` | Merge branches (Lancer, Bulwark, Swarmer) and the 6 evolutions with their recipes and traits (split, arc, ward, aura, spawn); picker and codex HTML in `src/ui/branches.js`, sprites in `src/render/branchsprites.js` (PER-322) |
| `src/sim/auto.js` | Autopilot: build, merge, attack, recall, switchable; `docs/idle.md` |
| `src/sim/dmath.js` | Lockstep: own sin, cos, atan2, hypot with only + - * / and sqrt, so every browser gets the same bits. `hash(s)` in duel.js fingerprints the whole state. Check: `tools/lockstep.py` (Brave + WebKit), e2e `tests/test_lockstep.py` with a pinned hash |
| `MOTHERSHIPS` (data.js) | Eight motherships chosen at the start: Prospector, Bulwark, Carrier, Mind and, from pilot rank 2, 3, 5 and 6, Foundry (miners +50 %, alloy and the Smelter), Corsair (Plunder, Raider, Hook) and Scrapper (wrecks, scrap, crane, Salvager, crafting; PER-341: `WRECKS`, `CRAFT`, `MINES`, trait `wreckfield`, ships Minelayer and Flare also for other motherships; duel.js `leaveWreck`, `salvagerThink`, `layerThink`, `mines`, `flareThink`, `craft`; run.js `hangarCraft`, `autoCraft`). Rules in duel.js (`shipOf`, `mergeCost`, `hookThink`, `spawnConvoy`), run.js (`hangarSmelt`, alloy parts); convoys: trait `convoy` and the boss tribute (`CONVOY`); balance: `docs/balance.md`; the Guild (rank 6 Veteran, PER-342: credits, `MARKET` price per sector shown on the map, trait `market`, Hauler and the outpost cache `HAUL`, hired mercenary squads; run.js `marketPrice`, `hangarSell`, `hangarHire`, `hangarBuyShip`, `autoTrade`; duel.js `haulerThink`) |
| `OUTPOST` (data.js) | Outpost network: `outpostNet`, `outpostFlow`, `setOutpost` in run.js; `?net=off|relay` in sim runs |
| Ghost fleets | the end of a run sends its fleet to `api/ghost` (`publish/deepline`, `GhostStore`, one per browser, newest 200); a new run fetches another browser's fleet (`run.ghost`), which guards the hive in sector 2 (`ghostFor`, `opts.ghost` in duel.js). Only in the released app; `?ghost=off`, `?fakeghost=1` for tests. Check: `tools/ghost_two_browsers.py`. PER-326: the fleet sent is your best one of the Hall of fleets; the daily run asks `api/ghost?day=` for a fleet flown the same day |
| Daily run, Hall of fleets (PER-326) | Title button Daily run (or `?daily=1`): seed and mothership from the date (`sim/hall.js dailyRules`), full map, no Heat, no lab, rank 1; the first try of the day counts (`deepline.daily`, taken at the start), later tries are practice. Every finished run goes into `deepline.hall` (newest 100: fleet, cards, route); page Hall of fleets (`ui/hall.js`, `shell/hall.js`). The counting daily try goes on the board `api/daily` (`DailyStore`, first try per browser and day, 14 days). Share card text: `ui/share.js`, no emoji. `?today=YYYY-MM-DD` fixes the day for tests |
| Live 1v1 duel | `src/sim/versus.js` two motherships on a mirrored field, no hive (numbers `VERSUS` in data.js; `viewOf` mirrors the game so each player sees their ship on the left). `src/ui/versus.js` lockstep client: turns of 6 ticks, 3 turns input delay, fingerprint every 10 turns. Relay `publish/deepline/duel.py` (api/duel/open, list, join, sync; rooms in memory). Title button Live duel only in the released app. Checks: `tools/duel_two_browsers.py` (two browsers, real server, `--url` for the live app), `tools/versus_sim.py` (balance + replay), e2e `tests/test_versus.py` |
| `docs/` | `gdd.md` one-page design, `combat.md` fleet rules, `art.md` art rules, `playtest.md` |

## Release checks (PER-327)
Before a release: `sh tools/check.sh` (lint, node tests with golden trace, balance smoke, whole browser suite), `uv run --with playwright python tools/walkthrough.py <outdir>` (a whole run with real clicks on desktop, phone portrait and landscape; when its scripted fleet loses in duel 3 it jumps to the boss in dev mode so the end screens are still shot), and the two live-duel tests on this Mac: `EXTRA_POWER=off sh tools/e2e.sh -k two_browsers`. Then `tools/release.py`.

## Rules
- In `src/sim/` never call `Math.sin/cos/atan2/hypot/pow/exp` (engines may differ in the last digit): use `dmath.js`. A change of rules changes the pinned hash in `tests/test_lockstep.py` on purpose.
- The simulation never touches the DOM, `Math.random` or the clock. The player changes the game only through `command()`; every command is logged with its tick, so a seed plus the log replays a game (ghosts and lockstep later).
- Drawing reads the simulation and its events and never changes it.
- All balance numbers live in `src/sim/data/` by domain (`data.js` re-exports them; ARCHITECTURE.md says which file holds which table). After a change run `tools/dl.py sim` for smart, passive and rush and write the result on the ticket.

## Record the GIFs
`uv run --with playwright --with pillow python tools/gifs.py docs/media` (frames from headless Brave, assembled with Pillow).
