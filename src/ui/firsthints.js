// First-time hints (PER-358): one short card per new idea, shown once per browser, closed with its button or by itself.
// Keys come from the key list (PER-345); a touch screen gets tap words and no keys.
import { cap } from './keys.js';

const ONE = (touch, id, word) => (touch ? `tap <b>${word}</b>` : `press <b>${cap(id)}</b>`);

// id: when the shell asks for it; text(touch) the words. Order matters inside one place: the first unseen one shows.
export const FIRST_HINTS = {
  map: (t) => `Each planet is a sector. ${t ? 'Tap' : 'Click'} one to see its card: rocks, crystal, the first swarm and the reward. ${t ? 'Tap' : 'Click'} it again to jump. Gold routes are the ones you can take.`,
  stances: (t) => `Four orders tell the fleet how to fight: <b>Attack</b> hunts what comes near, <b>Focus</b> drives at the core, <b>Hold</b> guards the mothership, <b>Guard</b> follows your ${t ? 'taps' : 'clicks'}.${t ? ' Tap an order in the bar.' : ` Keys <b>${cap('form1')}</b> <b>${cap('form2')}</b> <b>${cap('form3')}</b> <b>${cap('form4')}</b>.`}`,
  overlays: (t) => `Lost track? ${t ? 'Tap <b>Map</b> or <b>Inventory</b> at the top' : `${ONE(false, 'starmap', 'Map')} for the star map, ${ONE(false, 'inv', 'Inventory')} for fleet, cards and upgrades`}. The duel pauses while one is open.`,
  boss: (t) => `The hive heart fights in phases: below two thirds it raises a shield in cycles, at a quarter it makes a last stand. Keep Overdrive (${ONE(t, 'od', 'Overdrive')}) for that.`,
};

const KEY = 'deepline.hints';
export function seenHints(kv) { try { return new Set(JSON.parse(kv.get(KEY) || '[]')); } catch (e) { return new Set(); } }
export function markHint(kv, id) { const s = seenHints(kv); s.add(id); try { kv.set(KEY, JSON.stringify([...s])); } catch (e) { /* private mode */ } }
