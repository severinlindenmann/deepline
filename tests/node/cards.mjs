// Cards in families, level 2, set bonuses, relics, reroll and lock (PER-323): the run rules and the duel rules they switch on.
import { CARDS, CARD_FAMILIES, CARD_SETS, RELICS, REROLL, LEVELS, UNITS, OVERDRIVE } from '../../src/sim/data.js';
import { newRun, mergeMods, pickOffer, pickCard, rerollCards, rerollCost, lockCard, takeRelic, pickRelics, eventChoose, familyCount, activeSets, cardScore, runMergeCost, hangarBuildCost } from '../../src/sim/run.js';
import { createDuel, step, hash, buildCost, mergeOptions } from '../../src/sim/duel.js';
import { MERGES } from '../../src/sim/data.js';

const must = (c, m) => { if (!c) throw new Error(m); };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// 30 cards, 6 in each of the 5 families, each with a level 2 and a bot value; every family has a 2 and a 3 set bonus
// PER-325: plus 2 side-grade cards that open with pilot rank 6 and 8
// PER-409: plus the special Autopilot core (not in the pool, offered as an extra card)
must(CARDS.length === 33 && CARDS.filter(c => c.special).length === 1 && CARDS.filter(c => (c.rank || 1) >= 6).length === 2, `33 cards (1 special, 2 rank cards), got ${CARDS.length}`);
must(new Set(CARDS.map(c => c.id)).size === CARDS.length, 'card ids are unique');
for (const f of Object.keys(CARD_FAMILIES).filter(f => f !== 'auto')) {
  must(CARDS.filter(c => c.fam === f && (c.rank || 1) < 6).length === 6, `6 ${f} cards`);
  must(CARD_SETS[f][2] && CARD_SETS[f][3], `${f} has a set bonus at 2 and 3`);
}
for (const c of CARDS) must(c.up && c.upText && c.bot && c.text, `${c.id} has up, upText, bot and text`);
must(CARDS.filter(c => c.rule).length >= 6, 'at least 6 rule cards');
for (const r of RELICS) must(r.text && r.cost && Object.keys(r.mods).length >= 2, `${r.id} has a plus and a price`);

// level 2 adds `up`; sets switch on at 2 and 3 different cards of a family (a level 2 card counts once)
must(near(mergeMods(['plate', 'plate']).dmg, 1.25 * 1.12), 'Heavy rounds level 2');
must(familyCount(['plate', 'plate']).laser === 1 && !activeSets(['plate', 'plate']).length, 'a level 2 card counts once for its set');
const two = mergeMods(['chain', 'plate']);
must(near(two.dmg, 1.25 * 1.1) && two.chain === 1, `laser set 2: ${JSON.stringify(two)}`);
const three = mergeMods(['chain', 'plate', 'lens']);
must(three.chain === 2 && near(three.fRange, 1.2), `laser set 3: ${JSON.stringify(three)}`);
must(near(mergeMods([], {}, [], ['fury']).dmg, 1.25) && near(mergeMods([], {}, [], ['fury']).motherHp, 0.8), 'a relic adds its plus and its price');

// offers: never a card already at level 2; the locked card comes first next time and the lock is used up
const run = newRun(11, 3, 0, '', 'full');
run.cards = ['chain', 'chain']; run.jump = 2;
for (let j = 0; j < 30; j++) { run.jump = j; must(!pickOffer(run, 4).includes('chain'), 'a level 2 card is never offered'); }
run.locked = 'mass'; const off = pickOffer(run, 3);
must(off[0] === 'mass' && run.locked === '', `locked card first: ${off}`);

// reroll: costs REROLL.ore, then REROLL.step more; shows other cards; not after the pick; lock: toggles, one at a time
run.phase = 'hangar'; run.shop = false; run.offer = pickOffer(run, 3); run.offerPicked = false; run.rerolls = 0; run.ore = 100;
const first = [...run.offer];
must(rerollCost(run) === REROLL.ore && rerollCards(run) && run.ore === 100 - REROLL.ore, 'first reroll');
must(run.offer.every(id => !first.includes(id)), `reroll shows new cards: ${first} -> ${run.offer}`);
must(rerollCost(run) === REROLL.ore + REROLL.step, 'second reroll costs more');
must(lockCard(run, 1) && run.locked === run.offer[1] && lockCard(run, 1) && run.locked === '', 'lock toggles');
lockCard(run, 2); const keep = run.locked;
must(pickCard(run, 0) && !rerollCards(run) && run.locked === keep, 'no reroll after the pick; the lock stays');
run.shop = true; run.offerPicked = false; must(!rerollCards(run) && !lockCard(run, 0), 'no reroll or lock at the trade post');

// relics: two different ones you do not hold; take one, or -1 leaves both; the vault event gives one
const r2 = newRun(12, 1, 0, '', 'full'); r2.phase = 'hangar'; r2.relics = ['fury'];
r2.relicOffer = pickRelics(r2);
must(r2.relicOffer.length === 2 && new Set(r2.relicOffer).size === 2 && !r2.relicOffer.includes('fury'), `relic offer: ${r2.relicOffer}`);
const got = r2.relicOffer[1]; must(takeRelic(r2, 1) && r2.relics.includes(got) && !r2.relicOffer.length, 'take a relic');
r2.relicOffer = pickRelics(r2); must(takeRelic(r2, -1) && r2.relics.length === 2 && !r2.relicOffer.length, 'leave both');
const r3 = newRun(13, 1, 0, '', 'full'); r3.phase = 'event'; r3.event = 'vault'; r3.jump = 2;
must(eventChoose(r3, 0) && r3.relics.length === 1 && r3.next.hiveHp === 0.2, 'the vault gives a relic for a tougher sector');

// the bots and the Suggested mark like cards of a family you already hold
const r4 = newRun(14, 1, 0, '', 'full'); r4.cards = ['twin', 'mass'];
must(cardScore(r4, 'brood') > cardScore(r4, 'lens'), 'a third Swarm card scores above a lone Laser card of a similar worth');

// duel rules: start fighters, shield, Overdrive at the start, cheaper Mk I, Mk III merge without crystal, ore per kill
const L = LEVELS[1];
const plain = createDuel(L, 5, {}), withM = createDuel(L, 5, { mods: { fighters: 3, shieldStart: 6, odStart: 1, fighterCost: 0.8 } });
const fl = (s) => s.units.filter(u => u.side === 0 && u.kind === 'fighter');
must(fl(withM).length === fl(plain).length + 3, 'Brood bay: 3 more Mk I');
must(fl(withM).every(u => u.shield === 6), 'Ablative shields on every own fighter');
must(withM.player.overdrive === OVERDRIVE.max && plain.player.overdrive === 0, 'Primed core: Overdrive full at the start');
must(buildCost(withM, 'fighter') === Math.round(UNITS.fighter.cost * 0.8), 'Mass production: cheaper Mk I');
const mk3 = MERGES.find(m => m.to === 'elite');
const sm = createDuel(L, 5, { fleet: { heavy: 2 }, mods: { mk3Free: 1 } }); sm.player.crystal = 0;
must(mergeOptions(sm).includes(mk3), 'Crystal forge: Mk III merge with no crystal');
const rr = newRun(15, 1, 0, '', 'full'); rr.cards = ['forge', 'mass'];
must(runMergeCost(rr, mk3).crystal === 0 && hangarBuildCost(rr) === Math.round(UNITS.fighter.cost * 0.8), 'the hangar knows Crystal forge and Mass production');

// same seed and cards: the same game (the lockstep rule)
const play = () => { const s = createDuel(L, 9, { formation: 'spear', mods: mergeMods(['lance', 'chain', 'plate', 'nano', 'scrap', 'bastion'], {}, [], ['fury']) }); for (let i = 0; i < 60 * 90; i++) step(s); return hash(s); };
must(play() === play(), 'same seed and cards give the same hash');
console.log('cards ok: 30 cards, sets, level 2, relics, reroll, lock, duel rules');
