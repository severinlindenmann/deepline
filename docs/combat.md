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
8. **Formations (keys 1 2 3, buttons next to Overdrive):** Wall (takes 20 % less, hits 5 % softer, a line across the way), Spear (hits 25 % harder, takes 20 % more, arrow head, goes closer), Ring (takes 30 % less, circles the mothership and fights only inside a 100 px leash; clicks and focus do not pull it away). Free to change any time. Numbers in `FORMATIONS` (data.js). The autopilot goes Ring at home and Wall on the way out, once per change; your own pick stays until then. Saved with the run.
9. **Lock-on:** a thin dotted line from every ship to the enemy it shoots, a ring on each locked enemy (gold when 3 or more ships lock it).
10. **Overdrive ring:** a ring of dots around the mothership and a ring around the button fill while Overdrive charges, glow when ready, drain while it runs. The button says the seconds left.
11. **Repair drones:** the third level of the hangar part Repair field (190 ore). Two small drones fly to the most hurt own ship (fleet inside 170 px of the mothership, or the mothership itself), mend it, and wait in orbit otherwise. Enemies cannot shoot them.
12. **Elite drones:** the hive's drones come in amber (2x health, 1.4x damage, +10 ore when killed, from sector 2) and violet (3.5x health, 1.8x damage, small shield, +25 ore, bigger sprite, from sector 3); the boss brings the most. Killing one also gives 3x or 6x the Overdrive charge. Numbers in `ELITES` and `sectorLevel`.
13. **Pilot rank:** see `src/sim/pilot.js`. Xp is kept between runs (15 per won sector, 90 for the boss and the win, 5 for a lost one, double on the Veteran hive). Rank unlocks options only: Wingman two side-grade cards (Glass cannons, Iron wall), Lancer Quick draw, Commander the Veteran hive switch on the title screen. A rank 1 and a rank 4 pilot start with the same ship.
