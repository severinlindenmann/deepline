// Personas: who plays, and how they spend in the hangar (PER-343). A persona = a duel bot + a hangar policy.
// PER-332 builds the wider persona/scenario matrix of the game; add its entries here (one registry) and the gate runs them.
import { smartBot, passiveBot, rushBot, idleBot, boostBot } from '../../src/sim/bot.js';
import { paramBot } from './param_bot.mjs';
import * as R from '../../src/sim/run.js';
import { CARDS } from '../../src/sim/data.js';

const CARD_ORDER = ['chain', 'plate', 'salvage', 'twin', 'charge', 'hull', 'miner', 'cache', 'vein', 'quick', 'glass', 'iron'];

// Hangar choice: the same steps as run.js runBotChoose, with knobs (parts: which parts to buy and in what order; cards: preferred order; ai: AI chip level).
export function choose(run, o = {}) {
  if (run.phase === 'map') { const a = R.availableNodes(run); const pick = o.node === 'first' ? a[0] : (a.find(n => n.trait === (o.node || 'rich')) || a[0]); return R.chooseNode(run, pick.id); }
  if (run.phase !== 'hangar') return false;
  if (o.relay) for (const x of run.outposts || []) R.setOutpost(run, x.id, 'relay');
  if (o.ai) while (R.aiLevel(run) < o.ai && R.hangarUpgrade(run, 'ai'));
  for (const part of o.parts || ['field', 'laser', 'hull']) R.hangarUpgrade(run, part);
  while (run.wish) {
    const keep = o.keep ?? 50, left = (c) => run.ore - (c.ore || 0);
    if (o.ai && left(R.wishCost(run, run.wish)) >= keep && R.answerWish(run, 'yes')) continue;
    if (o.ai && left(R.wishCost(run, run.wish, true)) >= keep && R.answerWish(run, 'deal')) continue;
    R.answerWish(run, 'no');
  }
  if (!o.noMerge) while (R.hangarMerge(run)); while (R.hangarBuild(run));
  const order = o.cards || CARD_ORDER, rank = (id) => { const i = order.indexOf(id); return i < 0 ? 99 : i; };
  const i = run.offer.reduce((b, id, k) => (rank(id) < rank(run.offer[b]) ? k : b), 0);
  R.pickCard(run, i); if (!o.noMerge) while (R.hangarMerge(run)); R.leaveHangar(run); return true;
}

// group: smart = a decent first-time player, casual = autopilot + a click or two, idle = autopilot only, broken = must lose
export const PERSONAS = {
  smart:        { group: 'smart',  desc: 'decent first-time player', bot: () => smartBot() },
  'smart-ai':   { group: 'smart',  desc: 'smart, buys the AI chip level 2 and relay outposts', bot: () => smartBot(), hangar: { ai: 2, relay: true }, ai: 2 },
  'param-default': { group: 'smart', desc: 'parametrised bot with the smart defaults (check: equals smart)', bot: (p) => paramBot(p) },
  boost:        { group: 'casual', desc: 'autopilot plus Overdrive when ready', bot: () => boostBot() },
  idle:         { group: 'idle',   desc: 'autopilot only, zero clicks', bot: () => idleBot() },
  passive:      { group: 'broken', desc: 'does nothing (must lose)', bot: () => passiveBot(), quiet: true },
  rush:         { group: 'broken', desc: 'only fighters at the core, no merging (must lose)', bot: () => rushBot() },
  'smart-noparts': { group: 'variant', desc: 'smart, never buys mothership parts', bot: () => smartBot(), hangar: { parts: [] } },
  'smart-hullfirst': { group: 'variant', desc: 'smart, hull part first', bot: () => smartBot(), hangar: { parts: ['hull', 'laser', 'field'] } },
  'smart-nomerge': { group: 'variant', desc: 'smart, never merges in the hangar', bot: () => smartBot(), hangar: { noMerge: true } },
  'smart-firstnode': { group: 'variant', desc: 'smart, always the first map node (no rich sectors)', bot: () => smartBot(), hangar: { node: 'first' } },
  'smart-badcards': { group: 'variant', desc: 'smart, takes the worst card order', bot: () => smartBot(), hangar: { cards: [...CARD_ORDER].reverse() } },
};
// One persona per card: always takes that card first (finds a card that is too strong or never worth taking)
for (const c of CARDS) PERSONAS['card-' + c.id] = { group: 'card', desc: `smart, always takes ${c.id} first`, bot: () => smartBot(), hangar: { cards: [c.id, ...CARD_ORDER] } };

export const SCENARIOS = {
  base:  { rank: 1, hard: false, desc: 'rank 1, normal' },
  rank3: { rank: 3, hard: false, desc: 'rank 3 (more cards unlocked)' },
  hard:  { rank: 4, hard: true,  desc: 'rank 4, veteran (hard)' },
};
