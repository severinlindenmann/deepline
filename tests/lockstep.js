// Lockstep scenario (PER-296): a whole run played by a bot (map, 3 duels, hangars, boss), a second duel with AI chip
// and autopilot, every command logged by tick, then the same games replayed from seed + command log only.
// Returns hashes of the whole simulation state; two machines must return the same list.
import { createDuel, step, command, hash } from '../src/sim/duel.js';
import { smartBot, rushBot } from '../src/sim/bot.js';
import { newRun, duelSetup, finishDuel, runBotChoose } from '../src/sim/run.js';

function play(s, bot, log, samples, max) {
  while (s.phase === 'play' && s.t < max) {
    const cmds = bot ? bot(s) : (log.shift_at(s.tick) || []);
    for (const c of cmds) { command(s, c); if (bot) log.push(s.tick, c); }
    step(s);
    if (s.tick % 300 === 0) samples.push(hash(s));
  }
  samples.push(hash(s));
}
class Log { // commands by tick
  constructor() { this.by = new Map(); }
  push(tick, c) { (this.by.get(tick) || this.by.set(tick, []).get(tick)).push(c); }
  shift_at(tick) { return this.by.get(tick); }
}

export function scenario() {
  const samples = [], replay = [];
  // 1. whole run, smart bot, seed 7; record every duel's seed, setup and command log
  const run = newRun(7, 1, 0, '', 'classic'), duels = [];
  let guard = 0;
  while ((run.phase === 'map' || run.phase === 'hangar' || run.phase === 'duel') && guard++ < 20) {
    if (run.phase !== 'duel') { runBotChoose(run, { ai: 2 }); continue; }
    const d = duelSetup(run), log = new Log(), s = createDuel(d.level, d.seed, JSON.parse(JSON.stringify(d.opts)));
    const own = [];
    play(s, smartBot(), log, own, 600);
    if (s.phase === 'play') s.phase = 'lost';
    samples.push(...own); duels.push({ d: JSON.parse(JSON.stringify({ level: d.level, seed: d.seed, opts: d.opts })), log, own });
    finishDuel(run, s);
  }
  samples.push('run:' + run.phase + ':' + run.jump + ':' + Math.round(run.ore) + ':' + run.cards.join(','));
  // 2. a rush-bot duel on level 1, with autopilot on
  const logR = new Log(), r = createDuel(1, 11, { auto: { build: true, merge: true, attack: true, recall: true } }), ownR = [];
  play(r, rushBot(), logR, ownR, 400);
  samples.push(...ownR); duels.push({ d: { level: 1, seed: 11, opts: { auto: { build: true, merge: true, attack: true, recall: true } } }, log: logR, own: ownR });
  // 3. replay each duel from its seed and command log only (no bot): must match hash for hash
  let replayOk = true;
  for (const x of duels) {
    const s = createDuel(x.d.level, x.d.seed, x.d.opts), got = [];
    play(s, null, x.log, got, 600);
    if (got.join() !== x.own.join()) replayOk = false;
  }
  return { samples, final: hash(r), replayOk, count: samples.length, duels: duels.length };
}
