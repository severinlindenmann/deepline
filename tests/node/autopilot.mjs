// Autopilot rework (PER-409): the Autopilot core card is earned, the plan changes how the autopilot plays, every plan and switch has words.
import { AUTO_PLANS, AUTO_PLAN_KEYS, AUTO_SWITCH_TEXT } from '../../src/sim/data.js';
import { newRun, chooseNode, duelSetup, finishDuel, pickCard, autoLocked } from '../../src/sim/run.js';
import { createDuel, command, step } from '../../src/sim/duel.js';

const must = (c, m) => { if (!c) throw new Error(m); };
for (const k of AUTO_PLAN_KEYS) must(AUTO_PLANS[k].name && AUTO_PLANS[k].text && AUTO_PLANS[k].weak, `plan ${k} has a name, text and weak spot`);
for (const k of ['build', 'merge', 'attack', 'recall']) must(AUTO_SWITCH_TEXT[k] && AUTO_SWITCH_TEXT[k].length > 30, `switch ${k} is explained`);

// a player's run: locked at the start
const run = newRun(7, 1, 0, '', 'full'); run.autoLock = true;
must(autoLocked(run), 'a player run starts with the autopilot locked');
chooseNode(run, run.map[0][0].id);
let { level, opts } = duelSetup(run);
must(opts.autoLock === true, 'the duel knows it is locked');
const s = createDuel(level, run.seed, opts);
must(!command(s, { type: 'auto', key: 'all', on: true }) && !Object.values(s.player.auto).some(Boolean), 'the locked autopilot cannot be switched on');
must(!command(s, { type: 'autoplan', plan: 'rush' }), 'the locked autopilot takes no plan');

// the card comes as an extra card after the first sector, and unlocks it
const won = createDuel(level, run.seed, opts); won.phase = 'won';
finishDuel(run, won);
must(run.offer.includes('autopilot') && run.offer.length >= 4, `the offer has the Autopilot core as an extra card: ${run.offer}`);
pickCard(run, run.offer.indexOf('autopilot'));
must(!autoLocked(run) && run.cards.includes('autopilot'), 'taking the card unlocks the autopilot');
run.phase = 'map'; chooseNode(run, run.map[1][0].id);
({ level, opts } = duelSetup(run));
const u = createDuel(level, run.seed, opts);
must(u.mods.autopilot === 1 && !u.autoLock, 'the next duel has the autopilot');
must(command(u, { type: 'auto', key: 'all', on: true }) && command(u, { type: 'autoplan', plan: 'rush' }) && u.player.plan === 'rush', 'switches and plan work with the card');
must(!command(u, { type: 'autoplan', plan: 'nope' }), 'an unknown plan is refused');
must(opts.plan === 'balanced', 'the plan comes from the run (balanced by default)');

// the plan changes what it does: Eco keeps more miners, Rush fewer; Rush attacks earlier than Turtle
const play = (plan, secs) => {
  const d = createDuel(1, 5, { mods: {} });
  command(d, { type: 'autoplan', plan }); command(d, { type: 'auto', key: 'all', on: true });
  for (let i = 0; i < secs * 30; i++) step(d);
  return d;
};
const miners = (d) => d.units.filter(x => x.side === 0 && x.kind === 'miner').length;
const a = play('eco', 70), b = play('rush', 70), c = play('turtle', 70);
must(miners(a) > miners(b), `Eco has more miners than Rush (${miners(a)} vs ${miners(b)})`);
must(b.player.order.x > c.player.order.x || b.player.autoAttacking || !c.player.autoAttacking, 'Rush does not attack later than Turtle');
console.log('autopilot ok');
