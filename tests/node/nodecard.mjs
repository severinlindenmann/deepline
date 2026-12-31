// Detail card of every map node type (PER-349): name, tag, one line, and the rows that belong to the type.
import { nodeCard, swarmText } from '../../src/ui/nodecard.js';
const ok = (c, m) => { if (!c) throw new Error(m); };
const cases = [
  ['fight', 'rich', 'Rich', ['Rocks', 'Crystal', 'First swarm', 'After a win'], '8 s earlier'],
  ['fight', 'quiet', 'Quiet', ['Rocks', 'First swarm'], 'smaller'],
  ['fight', 'nest', 'Nest', ['After a win'], '4 cards'],
  ['elite', 'rich', 'Elite · Rich', ['Rocks', 'After a win'], 'rare card'],
  ['shop', undefined, 'Trade post', ['Sells', 'Ship parts'], '25 % cheaper'],
  ['dock', undefined, 'Repair dock', ['Free', 'Crystal'], '4 new fighters'],
  ['event', undefined, 'Event', ['You choose'], 'story'],
  ['unknown', undefined, 'Unknown', ['Could be'], 'repair dock'],
  ['boss', undefined, 'Act boss', ['Swarms', 'After a win'], 'act is won'],
];
for (const [type, trait, tag, rows, text] of cases) {
  const h = nodeCard({ name: 'Kessler Belt', trait }, type, tag);
  ok(h.includes('Kessler Belt') && h.includes(`>${tag}<`), `${type}: name and tag`);
  for (const r of rows) ok(h.includes(`<em>${r}</em>`), `${type}: row ${r}`);
  ok(h.includes(text), `${type}: text "${text}" in ${h}`);
  ok(h.includes('class="nt"'), `${type}: one-line text`);
}
{ const h = nodeCard({ name: 'Kessler Belt', trait: 'convoy' }, 'fight', 'Sector'); ok(h.includes('<em>Convoy</em>') && h.includes('60 ore, 4 escorts'), 'convoy row on a Convoy sector (PER-340)'); }
ok(swarmText('rich').text === '8 s earlier', 'rich swarm');
ok(swarmText('nest').text.includes('2 ships bigger'), 'nest swarm');
console.log('nodecard ok: ' + cases.length + ' types');
