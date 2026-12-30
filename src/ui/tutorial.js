// Objectives of level 1. Each has: when it shows, when it is done, and its text.
// The UI shows the first objective that is shown and not done; finished ones are ticked in the list.
export const OBJECTIVES = [
  { id: 'build', text: 'Build two fighters. Press <b>F</b> or the Fighter button. The small <b>miners</b> mine the rocks and bring the ore. Keep them alive.',
    done: (m) => m.fighters + m.heavies * 2 + m.elites * 4 >= 2 },
  { id: 'merge', text: 'Two of the same kind merge into one stronger ship. Press <b>M</b>.',
    done: (m) => m.heavies + m.elites >= 1 },
  { id: 'grow', text: 'One ship alone dies. Build until you have <b>4 or more ships</b>, then send them together. Keep them near the mothership while a swarm comes.',
    done: (m) => m.fighters + m.heavies * 2 + m.elites * 4 >= 4 },
  { id: 'send', text: 'Click in space to send the fleet. Click an enemy to focus it. Hunt the hive <b>harvesters</b> to slow the hive.',
    show: (m) => m.fighters + m.heavies * 2 + m.elites * 4 >= 4, done: (m, ui) => ui.orders >= 1 },
  { id: 'swarm', text: 'A swarm is coming for your mothership. Press <b>R</b> to bring the fleet home, or meet it out there.',
    show: (m) => m.waves >= 1, done: (m, ui) => ui.waveClearedAt > 0 },
  { id: 'crystal', text: 'Gold crystal lets two heavy fighters merge into an <b>elite</b> with a shield and chain shots.',
    show: (m) => m.crystal >= 1, done: (m) => m.elites >= 1 },
  { id: 'overdrive', text: 'Overdrive is full. Press <b>Space</b>: faster ships, double fire rate for 6 seconds.',
    show: (m) => m.overdrive >= 100, done: (m, ui) => ui.overdrives >= 1 },
  { id: 'core', text: 'Break the two spines, then destroy the hive <b>core</b>.',
    show: (m) => m.heavies + m.elites >= 1, done: (m) => m.phase === 'won' },
];

export function currentObjective(m, ui) {
  for (const o of OBJECTIVES) {
    if (o.show && !o.show(m) && !ui.seen.has(o.id)) continue;
    ui.seen.add(o.id);
    if (!ui.done.has(o.id) && o.done(m, ui)) ui.done.add(o.id);
  }
  return OBJECTIVES.find(o => ui.seen.has(o.id) && !ui.done.has(o.id)) || null;
}

// Phones have no keys: say Tap and the button name instead of Press and a key (PER-302).
const KEYNAME = { F: 'Fighter', M: 'Merge', R: 'Recall', Space: 'Overdrive' };
export function touchText(t) {
  return t.replace(/Press <b>(\w+)<\/b>( or the Fighter button)?/g, (all, k) => KEYNAME[k] ? `Tap <b>${KEYNAME[k]}</b>` : all);
}
