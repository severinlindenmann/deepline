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
| Boss | 180 to 240 s | 50 % of those who reach it | hardest and longest, enrage at half health |
| Whole run | 9 to 11 min bot, 15 to 20 min person | smart wins 30 to 40 % of runs | |

Other bots: passive loses sector 1 every time, rush (no merging) loses sector 1 or 2 every time, the autopilot-only bot (idle)
may win sector 1 and 2 but loses sector 3 or the boss (it is for watching, and watching must not win).

## Result (numbers in `CURVE`, data.js; measured with `tools/dl.py sim --run`, smart 80 seeds, others 40)
| Fight | Smart: won / mean time | Boost (autopilot + Overdrive): won | Idle (autopilot only): won |
|---|---|---|---|
| Sector 1 | 90 % / 94 s | 80 % | 60 % |
| Sector 2 | 86 % / 89 s | 78 % | 66 % |
| Sector 3 | 69 % / 106 s | 76 % | 68 % |
| Boss | 58 % / 108 s | 78 % | 36 % |
| Whole run | 31 % of runs, bot about 5.8 min | 38 % | 10 % |

Passive and rush win 0 of 40. Win chance falls and fight time rises along the run; the boss is the longest fight but its win chance
is higher than planned because the fleet that reaches it is strong. A person needs about 1.8x the bot time, so a run is about 11 to 13 min
including map and hangar. That is under the 15 to 20 min goal: check it with `window.__dl.runs()` after real play and raise `coreHp` of
sectors 2 and 3 first (long fights, not harder ones).
What changed: `CURVE` table (core health, hive ship health, damage, swarm size/growth/timing, guard drones, a garrison already at the core when a fight
starts); hive garrison and `defCap` in duel.js; salvage ore 40+20 per jump became 60+30 per jump. Elite merge still costs 1 crystal (2 made the boss unbeatable).
Why the old curve fell: three elites from sector 1 killed a sector in 30 s. A garrison forces a build-up before the push; swarms are gentler in the
long fights so a long fight is not a losing fight.
