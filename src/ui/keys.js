// The one list of keys (PER-345). The keydown handler in main.js, every key cap on a button and the help
// overlay all read this list, so what a cap says and what the key does can never differ.
// A binding is a lower-case value of KeyboardEvent.key. Players may rebind (see setBinding); caps follow.

// scope: where the key works. 'duel' = in a sector, 'hangar', 'map' (galaxy map screen), 'ov' (in-run map/inventory
// overlay open), 'title', 'end' (run won / lost), 'all' (everywhere).
export const KEYS = [
  { id: 'fighter', key: 'f', scope: 'duel', group: 'Build', text: 'Build a fighter' },
  { id: 'miner', key: 'b', scope: 'duel', group: 'Build', text: 'Build a miner' },
  { id: 'merge', key: 'm', scope: 'duel', group: 'Build', text: 'Merge two ships of a kind' },
  ...[['z', 1], ['c', 2], ['v', 3], ['d', 4]].map(([key, n]) => ({ id: 'ship' + n, key, scope: 'duel', group: 'Build', text: 'Build mothership ship ' + n, help: n === 1 })),
  { id: 'rebuild', key: 's', scope: 'duel', group: 'Build', text: 'Scrapper: 3 scrap turn the nearest wreck into a fighter' },
  { id: 'recall', key: 'r', scope: 'duel', group: 'Build', text: 'Miners home or back to work' },
  { id: 'od', key: ' ', scope: 'duel', group: 'Fight', text: 'Overdrive Burst: faster ships, double fire' },
  { id: 'odb', key: 'e', scope: 'duel', group: 'Fight', text: 'Overdrive Bulwark: 40 % less damage taken, ships repair' },
  { id: 'form1', key: '1', scope: 'duel', group: 'Fight', text: 'Order Attack: wall, hunts what comes near' },
  { id: 'form2', key: '2', scope: 'duel', group: 'Fight', text: 'Order Focus: spear at the core' },
  { id: 'form3', key: '3', scope: 'duel', group: 'Fight', text: 'Order Hold: ring at the mothership' },
  { id: 'form4', key: '4', scope: 'duel', group: 'Fight', text: 'Order Guard: follow my clicks' },
  { id: 'bounty', key: 't', scope: 'duel', group: 'Fight', text: 'Take the sector bounty (first 20 seconds)' },
  { id: 'auto', key: 'a', scope: 'duel', group: 'Fight', text: 'Autopilot on or off' },
  { id: 'pause', key: 'p', scope: 'duel', group: 'Fight', text: 'Pause' },
  { id: 'starmap', key: 'g', scope: 'duel', group: 'Overlays', text: 'Star map' },
  { id: 'inv', key: 'i', scope: 'duel', group: 'Overlays', text: 'Inventory and upgrades' },
  { id: 'close', key: 'escape', scope: 'ov', group: 'Overlays', text: 'Close the map, inventory or help' },
  ...Array.from({ length: 9 }, (_, i) => ({ id: 'upg' + (i + 1), key: String(i + 1), scope: 'ov', group: 'Overlays', text: 'Buy upgrade ' + (i + 1) + ' (inventory open)', help: i === 0 })),
  { id: 'step1', key: '1', scope: 'hangar', group: 'Hangar', text: 'Fleet step' },
  { id: 'step2', key: '2', scope: 'hangar', group: 'Hangar', text: 'Parts step' },
  { id: 'step3', key: '3', scope: 'hangar', group: 'Hangar', text: 'Card step' },
  { id: 'hgmerge', key: 'm', scope: 'hangar', group: 'Hangar', text: 'Merge in the hangar' },
  { id: 'hgbuild', key: 'b', scope: 'hangar', group: 'Hangar', text: 'Build a fighter in the hangar' },
  { id: 'hgauto', key: 'a', scope: 'hangar', group: 'Hangar', text: 'Auto hangar' },
  ...[1, 2, 3, 4].map((n) => ({ id: 'card' + n, key: String(n), scope: 'hangar', group: 'Hangar', text: 'Take card ' + n + ' (card step)', help: n === 1 })),
  { id: 'next', key: 'enter', scope: 'hangar', group: 'Hangar', text: 'Next sector' },
  { id: 'node1', key: '1', scope: 'map', group: 'Map', text: 'First sector on the map' },
  { id: 'node2', key: '2', scope: 'map', group: 'Map', text: 'Second sector on the map' },
  { id: 'node3', key: '3', scope: 'map', group: 'Map', text: 'Third stop on the map' },
  { id: 'node4', key: '4', scope: 'map', group: 'Map', text: 'Fourth stop on the map' },
  { id: 'launch', key: 'enter', scope: 'title', group: 'Menu', text: 'Launch', alt: [' '] },
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: 'ms' + n, key: String(n), scope: 'ships', group: 'Menu', text: 'Choose mothership ' + n, help: n === 1 })),
  { id: 'again', key: 'enter', scope: 'end', group: 'Menu', text: 'New run' },
  // PER-366 / PER-391: every button on the menus has a key
  { id: 'league', key: 'g', scope: 'title', group: 'Menu', text: 'Ghost League (new mode, PER-417)' },
  { id: 'quick', key: 'q', scope: 'title', group: 'Menu', text: 'Quick run (3 sectors)' },
  { id: 'daily', key: 'd', scope: 'title', group: 'Menu', text: 'Daily run' },
  { id: 'cont', key: 'c', scope: 'title', group: 'Menu', text: 'Continue the saved run' },
  { id: 'vsgo', key: 'l', scope: 'title', group: 'Menu', text: 'Live duel' },
  { id: 'pfile', key: 'p', scope: 'title', group: 'Menu', text: 'Pilot file' },
  { id: 'hall', key: 'f', scope: 'title', group: 'Menu', text: 'Hall of fleets' },
  { id: 'back', key: 'escape', scope: 'menu', group: 'Menu', text: 'Back' },
  { id: 'retry', key: 'r', scope: 'end', group: 'Menu', text: 'Retry the sector, or again harder' },
  { id: 'restart', key: 'r', scope: 'pause', group: 'Menu', text: 'Restart the sector (pause menu)' },
  { id: 'tomenu', key: 'm', scope: 'pause', group: 'Menu', text: 'Back to the menu (pause menu)' },
  { id: 'yes', key: 'enter', scope: 'pause', group: 'Menu', text: 'Yes (pause menu)' },
  { id: 'speed', key: 's', scope: 'pause', group: 'Menu', text: 'Next game speed (pause menu)' },
  { id: 'sound', key: 'n', scope: 'all', group: 'Sound', text: 'Sound on or off' },
  { id: 'music', key: 'j', scope: 'all', group: 'Sound', text: 'Music on or off' },
  { id: 'mstyle', key: 'y', scope: 'all', group: 'Sound', text: 'Next music style' },
  { id: 'sstyle', key: 'x', scope: 'all', group: 'Sound', text: 'Next sound style' },
  { id: 'help', key: 'h', scope: 'all', group: 'Menu', text: 'This key list', alt: ['?'] },
];
// Mouse and touch, shown in the help only (not keys).
export const POINTER = [
  { cap: 'Click', text: 'Send the fleet to a spot (ships in a fight break off)' },
  { cap: 'Right click', text: 'Miners home' },
];

const byId = Object.fromEntries(KEYS.map((k) => [k.id, k]));
let over = {};   // player rebinds { id: key }, kept in the save store by main.js
export const setOverrides = (o) => { over = o && typeof o === 'object' ? { ...o } : {}; };
export const getOverrides = () => ({ ...over });
export const setBinding = (id, key) => { if (!byId[id]) return false; if (key) over[id] = String(key).toLowerCase(); else delete over[id]; return true; };

export const keyOf = (id) => over[id] || byId[id].key;
// The text on the cap.
export function capText(k) {
  return { ' ': 'Space', enter: 'Enter', escape: 'Esc' }[k] || (k.length === 1 ? k.toUpperCase() : k);
}
export const cap = (id) => capText(keyOf(id));
export const hasId = (id) => !!byId[id];
// " (R)" after a word in a tip, or nothing on a touch screen (body.touch: no keys there). PER-358: never write a key by hand.
export const capNote = (id) => (typeof document !== 'undefined' && document.body && document.body.classList.contains('touch') ? '' : ` (${cap(id)})`);
// Does this pressed key (lower-case e.key) trigger action id? Default alternates (Space for Launch, ? for help) stay valid.
export const is = (id, k) => keyOf(id) === k || (!over[id] && (byId[id].alt || []).includes(k));
// Rows for the help overlay: [{group, rows:[{caps, text}]}]; numbered runs (formations, cards, upgrades) become one row.
export function helpRows() {
  const groups = [], seen = new Map();
  const push = (g, caps, text) => { if (!seen.has(g)) { const o = { group: g, rows: [] }; seen.set(g, o); groups.push(o); } seen.get(g).rows.push({ caps, text }); };
  for (const k of KEYS) {
    if (k.id.startsWith('upg') && k.id !== 'upg1') continue;
    if (k.id.startsWith('card') && k.id !== 'card1') continue;
    if (k.id.startsWith('form') && k.id !== 'form1') continue;
    if (k.id.startsWith('step') && k.id !== 'step1') continue;
    if (k.id === 'node2' || k.id === 'league') continue; // PER-417: the Ghost League key shows on its title button (the list must fit 1024x640)
    if (/^ms\d$/.test(k.id) && k.id !== 'ms1') continue;
    if (['quick', 'daily', 'cont', 'vsgo', 'pfile', 'hall', 'back', 'retry', 'restart', 'tomenu', 'yes', 'speed'].includes(k.id)) continue;   // menu keys: shown on their own buttons, not in the in-duel key list
    if (k.id === 'form1') push(k.group, [cap('form1'), cap('form2'), cap('form3'), cap('form4')], 'Orders: attack, focus, hold, guard');
    else if (k.id === 'step1') push(k.group, [cap('step1'), cap('step2'), cap('step3')], 'Hangar steps: fleet, parts, card');
    else if (k.id === 'card1') push(k.group, [1, 2, 3, 4].map((n) => cap('card' + n)), 'Take a card (card step)');
    else if (k.id === 'upg1') push(k.group, [cap('upg1') + '-' + cap('upg9')], 'Buy an upgrade (inventory open)');
    else if (k.id === 'ms1') push(k.group, [cap('ms1') + '-' + cap('ms8')], 'Choose a mothership')
    else if (k.id === 'node1') push(k.group, [cap('node1'), cap('node2')], 'Choose a sector on the map');
    else push(k.group, [cap(k.id), ...(over[k.id] ? [] : (k.alt || []).map(capText))], k.text);
  }
  for (const p of POINTER) push('Mouse', [p.cap], p.text);
  return groups;
}
