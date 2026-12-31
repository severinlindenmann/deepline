# Deepline: how the fleet fights (PER-290, 30 Dec 2026)

Rules from Severin's feedback ("in which direction it shoots, when it attacks, I tell it to come back") and the research on
PER-290 (`darkorbit-and-combat-research-2026-12-30.md`: StarCraft attack-move, Homeworld stances, DarkOrbit). All numbers in `COMBAT` and `REPAIR` (data.js).

1. **Click a point = go and fight on the way** (attack-move). Ships pick a fight only with enemies just beyond their own weapon range (`COMBAT.engage`, 14 px; was 34 and they chased everything). No chasing across the map.
2. **Click an enemy = focus.** That enemy first, as long as it is within 200 px; the red brackets sit on it.
3. **R = recall the miners** (Severin, 30 Dec: fighters stay in the fight). Miners hand in their cargo, wait in the repair field behind the mothership and fly there 30 % faster (`recallSpeed`); R again sends them back to work. Fighters keep their order; to pull them back, click near the mothership.
4. **Target order when several are close:** drone, harvester, spine, core (`priority` adds a distance penalty, so a near spine still beats a far drone).
5. **The nose points at what it shoots** for `aimTime` after each shot; a small muzzle flash shows each shot.
6. **Repair field:** a dotted green ring around the mothership while the miners are recalled; every own ship inside heals (fighters too) and shows a green cross. Level 1 and 2 (hangar part "Repair field") make it bigger and faster; level 2 also heals a little without recall.
7. **Ship levels:** one, two or three pips above each ship (Mk I fighter, Mk II heavy, Mk III elite); the HUD and the hangar use the same names.

## DarkOrbit picks (PER-298, 30 Dec 2026)
8. **Formations (keys 1 2 3, buttons next to Overdrive):** Wall (takes 20 % less, hits 5 % softer, a line across the way), Spear (hits 25 % harder, takes 20 % more, arrow head, goes closer), Ring (takes 30 % less, circles the mothership; its leash is the Defensive stance, see 9). Free to change any time. Numbers in `FORMATIONS` (data.js). The autopilot goes Ring at home and Wall on the way out, once per change; your own pick stays until then. Saved with the run.
9. **Stances (keys Q W E, button next to the formations, PER-346):** how the fleet fights and what a move click does (`STANCES` in data.js, rules in `src/sim/stance.js`, used by the hive duel and the live 1v1). **Aggressive** (Q): swarm and fight as before. **Protective** (W): follows your clicks, picks a fight only within 90 px of the click (or the clicked enemy) or 60 px of the mothership. **Defensive** (E) is the Ring formation: hovers at the mothership, fights only inside its 100 px leash. A move click (not an attack click) makes every ship that is fighting let go and pick no new fight for `disengage` seconds (Aggressive 2.5, Protective 0.6, Defensive 2.5); in that time Aggressive and Protective fly to the click, Defensive flies home. The same spot clicked again does not restart it. The autopilot is Defensive at home and Aggressive (or your open stance) on the way out.
9. **Lock-on:** a thin dotted line from every ship to the enemy it shoots, a ring on each locked enemy (gold when 3 or more ships lock it).
10. **Overdrive ring:** a ring of dots around the mothership and a ring around the button fill while Overdrive charges, glow when ready, drain while it runs. The button says the seconds left.
11. **Repair drones:** the third level of the hangar part Repair field (190 ore). Two small drones fly to the most hurt own ship (fleet inside 170 px of the mothership, or the mothership itself), mend it, and wait in orbit otherwise. Enemies cannot shoot them.
12. **Elite drones:** the hive's drones come in amber (2x health, 1.4x damage, +10 ore when killed, from sector 2) and violet (3.5x health, 1.8x damage, small shield, +25 ore, bigger sprite, from sector 3); the boss brings the most. Killing one also gives 3x or 6x the Overdrive charge. Numbers in `ELITES` and `sectorLevel`.
13. **Pilot rank:** see `src/sim/pilot.js`. Xp is kept between runs (15 per won sector, 90 for the boss and the win, 5 for a lost one, double on the Veteran hive). Rank unlocks options only: Wingman two side-grade cards (Glass cannons, Iron wall), Lancer Quick draw, Commander the Veteran hive switch on the title screen. A rank 1 and a rank 4 pilot start with the same ship.

## Hive variety (PER-319, 31 Dec 2026)
Four new hive moves, each with one answer the player can see and do. Numbers: `VARIANTS`, `HIVE_MIX`, `UNITS.mortar`, `BOSS` in data.js; they arrive one by one on the map (raiders from tier 0.7, Aegis 1.1, mortars 1.4, splitters 1.7).
| Enemy | What it does | Answer |
|---|---|---|
| Aegis drone (grey, steel ring) | shield grows back 1.4 s after the last hit (11 per second), so thin fire never breaks it | click it: the whole fleet focuses it (or the AI chip) |
| Splitter (green, big) | slow and tough, bursts into 3 fast mites when it dies | kill it far from the mothership; Ring and chain lasers clear the mites |
| Raider (orange dart) | spawns on a timer, flies to the nearest miner and kills it | Recall the miners (R): they shelter under the mothership's guns |
| Mortar (barrel on a ball, faint reach ring) | artillery spine, range 150: outranges every ship, 10 damage per shot | Spear closes in fast and hits it 50 % harder; Wall does not help (only against spines) |
Brood Heart: phase 1 spines grow back (one every 50 s); phase 2 (below 66 %) shield for 4 s every 28 s (warning ring 2.5 s before) and 1 Aegis guard; phase 3 (below 25 %) last stand: 2 more guards, enraged swarm, no shield, no regrowth. Mites give no salvage and no ore.
