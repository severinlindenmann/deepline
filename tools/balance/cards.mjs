// Card spread (PER-323): is there a single best card? For every card, a persona starts the run already holding it
// (level 1) and plays SEEDS whole runs; the table shows its win rate next to the run with no extra card.
// node tools/balance/cards.mjs [persona=smart] [seeds=40] [workers=4]   (through tools/balance.sh is not needed: plain node)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { CARDS, RELICS } from '../../src/sim/data.js';
import { playRun } from '../../src/sim/personas.js';

if (!isMainThread) {
  const { persona, items, seeds } = workerData;
  for (const it of items) {
    let w = 0;
    for (let seed = 1; seed <= seeds; seed++) w += playRun(persona, 'standard', seed, { fix: (r) => { if (it.card) r.cards.push(it.card); if (it.relic) r.relics.push(it.relic); } }).won ? 1 : 0;
    parentPort.postMessage({ ...it, w });
  }
} else {
  const persona = process.argv[2] || 'smart', seeds = +(process.argv[3] || 40), nw = +(process.argv[4] || 4);
  const items = [{ id: '(none)' }, ...CARDS.map(c => ({ id: c.id, card: c.id, fam: c.fam })), ...RELICS.map(r => ({ id: 'relic:' + r.id, relic: r.id, fam: 'relic' }))];
  const parts = Array.from({ length: nw }, (_, i) => items.filter((_, k) => k % nw === i)), out = [];
  await Promise.all(parts.map(p => new Promise((res, rej) => { const w = new Worker(new URL(import.meta.url), { workerData: { persona, items: p, seeds } }); w.on('message', m => out.push(m)); w.on('exit', res); w.on('error', rej); })));
  const base = out.find(x => x.id === '(none)').w / seeds;
  const rows = out.filter(x => x.id !== '(none)').map(x => ({ ...x, rate: x.w / seeds })).sort((a, b) => b.rate - a.rate);
  console.log(`persona ${persona}, ${seeds} seeds, no extra card: ${Math.round(base * 100)} %`);
  for (const r of rows) console.log(`${r.id.padEnd(16)} ${(r.fam || '').padEnd(10)} ${String(Math.round(r.rate * 100)).padStart(3)} %  ${r.rate - base >= 0 ? '+' : ''}${Math.round((r.rate - base) * 100)}`);
  const cards = rows.filter(r => r.card), top = cards[0], second = cards[1], med = cards[Math.floor(cards.length / 2)];
  console.log(`CARDS: top ${top.id} ${Math.round(top.rate * 100)} %, second ${second.id} ${Math.round(second.rate * 100)} %, median ${Math.round(med.rate * 100)} %, top minus second ${Math.round((top.rate - second.rate) * 100)} points`);
}
