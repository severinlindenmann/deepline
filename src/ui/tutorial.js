// Objectives of level 1. Each has: when it shows, when it is done, and its text.
// The UI shows the first objective that is shown and not done; finished ones are ticked in the list.
import { cap } from './keys.js';
export const OBJECTIVES = [
  { id: 'build', text: 'Build two fighters. {fighter}. The small <b>miners</b> mine the rocks and bring the ore. Keep them alive.',
    done: (m) => m.fighters + m.heavies * 2 + m.elites * 4 >= 2 },
  { id: 'merge', text: 'Two Mk I merge into one stronger Mk II. {merge}, or pick its kind beside Merge: <b>Lancer</b> (long range), <b>Bulwark</b> (tank) or <b>Swarmer</b> (splits when destroyed).',
    done: (m) => m.heavies + m.elites >= 1 },
  { id: 'grow', text: 'One ship alone dies. Build until you have <b>4 or more ships</b>, then send them together. Keep them near the mothership while a swarm comes.',
    done: (m) => m.fighters + m.heavies * 2 + m.elites * 4 >= 4 },
  { id: 'send', text: 'Click in space to send the fleet. Click an enemy to focus it. Hunt the hive <b>harvesters</b> to slow the hive.',
    show: (m) => m.fighters + m.heavies * 2 + m.elites * 4 >= 4, done: (m, ui) => ui.orders >= 1 },
  { id: 'swarm', text: 'A swarm is coming for your mothership. {form3} (order Hold) to keep the fleet at home, or meet it out there.',
    show: (m) => m.waves >= 1, done: (m, ui) => ui.waveClearedAt > 0 },
  { id: 'crystal', text: 'Gold crystal lets two Mk II of one kind merge into a <b>Mk III</b> with a shield. With the matching card or part it evolves into a named ship.',
    show: (m) => m.crystal >= 1, done: (m) => m.elites >= 1 },
  { id: 'overdrive', text: 'Overdrive is full. Pick one. {od} for Burst (faster ships, double fire for 6 seconds), or {odb} for Bulwark (40 % less damage taken, ships repair).',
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

// Key hints come from the one key list (PER-345, PER-358): {id} becomes "Press <b>F</b>" with the real binding, or
// on a phone, which has no keys, "Tap <b>Fighter</b>" with the button name (PER-302).
const BUTTON = { fighter: 'Fighter', merge: 'Merge', recall: 'Recall miners', od: 'Overdrive', odb: 'Bulwark', form3: 'Hold' };
export function keyText(t, touch = false) {
  return t.replace(/\{(\w+)\}/g, (all, id) => BUTTON[id] ? (touch ? `Tap <b>${BUTTON[id]}</b>` : `Press <b>${cap(id)}</b>`) : all);
}
export const touchText = (t) => keyText(t, true);
