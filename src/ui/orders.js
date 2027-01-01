// Fleet orders (F11, PER-391): four clear orders in one key row instead of stances (Q W E) next to formations (1 2 3).
// Each order is a formation plus a stance of the sim (src/sim/stance.js), so the sim rules, replays and the live duel stay the same.
export const ORDERS = [
  { id: 'attack', key: 'form1', formation: 'wall', stance: 'aggressive', name: 'Attack', text: 'Line abreast, hunts what comes near. Best against spines.' },
  { id: 'focus', key: 'form2', formation: 'spear', stance: 'aggressive', name: 'Focus', text: 'Arrow head that drives at the core. Best with Overdrive and against mortars.' },
  { id: 'hold', key: 'form3', formation: 'ring', stance: 'defensive', name: 'Hold', text: 'Circles the mothership and guards it. Best against swarms.' },
  { id: 'guard', key: 'form4', formation: 'wall', stance: 'protective', name: 'Guard', text: 'Follows your clicks and fights only near them or the mothership.' },
];
export const ORDER = Object.fromEntries(ORDERS.map((o) => [o.id, o]));
// The order the fleet is in now, from the sim's formation and stance (Ring is always Hold).
export const orderOf = (formation, stance) => formation === 'ring' || stance === 'defensive' ? 'hold' : stance === 'protective' ? 'guard' : formation === 'spear' ? 'focus' : 'attack';
// The sim commands that put the fleet into an order: the stance first (it leaves the Ring), then the formation.
export function orderCmds(id) {
  const o = ORDER[id];
  if (!o) return [];
  return o.stance === 'defensive' ? [{ type: 'stance', key: 'defensive' }] : [{ type: 'stance', key: o.stance }, { type: 'formation', key: o.formation }];
}
