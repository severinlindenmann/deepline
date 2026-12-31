# Cards, sets, relics, reroll and lock (PER-323)

Numbers: `src/sim/data/cards.js`. Rules: `src/sim/run.js` (mergeMods, pickOffer, reroll, lock, relics) and `src/sim/duel.js` (the new mods).

## Cards: 30 in five families
| Family | Cards (rule cards in italics) |
|---|---|
| Laser | Chain lasers, Heavy rounds, Focus lens, Mothership beam, *Spear lances*, Glass cannons (rank 2) |
| Swarm | Twin hangar, Mass production, Brood bay, *Pack hunters*, *Crystal forge* (Mk III merge needs no crystal), Salvage protocol |
| Shield | Reinforced hull, Iron wall (rank 2), Ablative shields, *Bastion*, Field medics, *Last stand* |
| Ore | Extra miners, Ore cache, Big tanks, *Scrap hunters*, Salvage refinery, Crystal vein |
| Overdrive | Overcharge, Quick draw (rank 3), Long burn, Primed core, *Nano burst*, Afterburners |

- Rule cards change a rule, often bound to a formation: Spear lances (Spear shots jump), Pack hunters (Ring hits harder),
  Bastion (Wall takes less), so a family pulls the player towards a way of fighting.
- **Level 2:** a card you hold can be offered again; taking it adds its `up` mods (about half the first effect). Level 2 is the top.
- **Set bonus:** 2 and 3 different cards of one family each switch on a bonus (`CARD_SETS`); a level 2 card counts once,
  so going wide (sets) and going deep (levels) are two different plans.
- The "Suggested" card and the bots score a card by its own worth (`bot`) plus the family you already hold.

## Relics
8 relics, each with a plus and a price (`RELICS`): Fury core (+30 % damage, -20 % mothership hull), Hive cradle, Deep drill,
Crystal heart, Overclock, Long scope, Scrap magnet, Iron bones. An elite sector offers 2 in its hangar: take one or leave both.
The event Sealed vault gives one for a tougher next sector.

## Reroll and lock (card hangar only, not the trade post)
- Reroll: new cards for 25 ore, +15 for every further reroll in the same hangar; the cards you just saw are not shown again.
- Lock: one card of the offer comes back first in the next card hangar. Free, one at a time; lock again to unlock.
