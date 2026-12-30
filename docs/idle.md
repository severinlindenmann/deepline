# Deepline: idle-style play (PER-297, 30 Dec 2026)

Severin: "work a bit like an idle game: never too many mouse presses, easy next to other things; clicking gives an advantage but is not needed."

## What the research games teach (from what is known of them)
- **Melvor Idle, Nomad Idle:** the player sets a goal and an order of work once; the game does the repetitive part, progress goes on while you look away. Attention is spent on a few meaningful choices per visit (what to train next, what to buy), not on repeating one action.
- **Super Auto Pets:** the fight itself is fully automatic. All player choices sit between fights (what to buy, merge, place). Fights are short and readable.
- **Vampire Survivors:** the attack is automatic; the only live input is where to stand. Choices come as 1 of 3 level-up cards. A run can be played with one hand.
- **Common rule:** automate the repeating verbs (build, merge, fire), keep the *choices* (card, route, part) and offer a small active boost that a present player can use to be faster, never needed to survive.

## Rules we took for Deepline
1. Four switches, each on or off: **Build, Merge, Attack, Recall miners**. All four on = a run with zero clicks in a duel. Switches are saved with the run and stay between sectors.
2. The choices stay with the player and are few per run: 1 map click per jump, 1 card per hangar. The hangar button "Auto hangar" (A) does parts, merge, build and takes the suggested card in one click; pick a card yourself first to choose it.
3. **Clicks are a boost, never a need.** The autopilot is slower and plainer than a person: it decides every 1.5 s, attacks only with a big enough fleet, and never uses Overdrive. A click on the map (move/attack/focus) is respected for 6 s before the autopilot takes over again. Overdrive is a manual boost.
4. Balance (20 seeds, 30 Dec): first duel idle 9/20, idle + Overdrive clicks 18/20, click-heavy smart bot 20/20, passive and rush 0/20. Whole run: idle 4/20, idle + Overdrive 9/20, smart 11/20. So zero clicks finishes the run and can win; a click a minute doubles the wins.
5. No rule editors (IF/THEN), no watching-only: the player still picks the route and the card, and may step in any time.

## With formations (PER-298)
The autopilot also picks the formation: Ring while the fleet waits at home, Wall when it goes out. Spear is the click-a-minute boost (hits 25 % harder, costs ships), best together with Overdrive. Balance 30 Dec after the picks: first duel idle 12/20, idle + Overdrive clicks 16/20, smart 17/20; whole run idle 4/20, idle + Overdrive 12/20, smart 9/20.
