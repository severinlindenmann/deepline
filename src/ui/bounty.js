// Words for sector bounties and for what an event left on the next sector (PER-321). Pure text builders: read run and duel data only.
import { BOUNTY } from '../sim/data.js';
import { bountyRewardText } from '../sim/run.js';

const pct = (x) => Math.round(Math.abs(x) * 100);
// What the next fight carries from an event choice, as short phrases ('' when nothing): shown on the map and in the duel.
export function nextText(run) {
  const nx = run && run.next;
  if (!nx) return [];
  const out = [];
  if (nx.hiveHp) out.push(nx.hiveHp > 0 ? `hive ${pct(nx.hiveHp)} % tougher` : `hive ${pct(nx.hiveHp)} % weaker`);
  if (nx.k) out.push('the hive one step ahead');
  for (const m of nx.mods || []) {
    if (m.ore) out.push(`${m.ore} ore at the start`);
    if (m.odRate) out.push(`Overdrive fills ${pct(m.odRate - 1)} % faster`);
    if (m.dmg) out.push(`fighters hit ${pct(m.dmg - 1)} % harder`);
    if (m.motherHp) out.push(`mothership ${pct(1 - m.motherHp)} % less hull`);
    if (m.miners) out.push(`${m.miners} more miners`);
  }
  return out;
}
// Row text for the map card of a sector.
export const bountyCardText = (b) => `${b.text}. Pays ${bountyRewardText(b)}`;
// The bounty block in the duel objective panel: an offer with a Take button (key T), or the goal with its live state.
export function bountyHud(b, bs, cap = '') {
  if (!b || !bs || bs.state === 'none') return '';
  if (bs.state === 'offer') return `<div class="bty offer"><span><b>Bounty:</b> ${b.text}. Pays ${bountyRewardText(b)}. The hive gets ${pct(BOUNTY.hiveHp)} % tougher.</span><button class="bty-take" data-bounty="1">Take it ${cap}<small>${bs.text}</small></button></div>`;
  const word = { open: 'Bounty taken', kept: 'Bounty kept', failed: 'Bounty failed' }[bs.state];
  return `<div class="bty ${bs.state}"><span><b>${word}:</b> ${b.text} · ${bs.text}</span></div>`;
}
