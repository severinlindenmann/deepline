// Share card (PER-326): a few plain text lines about one finished run, without emoji, for a chat or a mail.
// Sectors as plain block characters (won, lost, not reached), then time, fleet and mothership. Pure text builder.
import { MOTHERSHIPS } from '../sim/data.js';
import { fleetSize } from '../sim/hall.js';

export const SHIP_WORDS = { fighter: 'Fighter', heavy: 'Mk II', elite: 'Mk III', swarmling: 'Swarm', dart: 'Dart', anvil: 'Anvil', longbow: 'Longbow', mender: 'Mender', raider: 'Raider', hook: 'Hook', salvager: 'Salvager', minelayer: 'Minelayer' };
export const BLOCK = { won: '\u25A0', lost: '\u25A3', none: '\u25A1' }; // filled, crossed, empty square (geometric shapes, not emoji)
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const fleetWords = (f) => fleetSize(f) ? Object.entries(f).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${SHIP_WORDS[k] || k}`).join(', ') : 'none left';
export function sectorBlocks(e) {
  const out = [];
  for (let i = 0; i < e.total; i++) { const r = e.route[i]; out.push(!r ? BLOCK.none : r.won ? BLOCK.won : BLOCK.lost); }
  return out.join('');
}
// e: a history entry (sim/hall.js hallEntry); returns the card as text lines joined by \n
export function shareText(e) {
  const head = e.daily ? `DEEPLINE daily ${e.daily}${e.counts ? '' : ' (practice)'}` : `DEEPLINE run ${e.seed}`;
  const result = e.won ? 'Hive heart destroyed' : `Lost at sector ${Math.min(e.jump + 1, e.total)} of ${e.total}`;
  return [
    head,
    `${sectorBlocks(e)}  ${e.sectors}/${e.total} sectors`,
    result,
    `Time ${clock(e.time)}  Kills ${e.kills}  Ships lost ${e.lost}`,
    `Fleet ${fleetWords(e.fleet)}`,
    `Mothership ${(MOTHERSHIPS[e.mother] || {}).name || e.mother}`,
  ].join('\n');
}
