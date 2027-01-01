// Personas and scenarios (PER-332): many kinds of players, each with one fixed plan, played over whole runs in many starting
// situations. Pure: no DOM, no Math.random. Used by tests/personas.html (the matrix), tools/dl.py `personas` and the e2e test.
// A persona never adapts: it plays the same plan in every scenario, so a plan that wins above 70 % everywhere is a dominant strategy.
import { hypot } from './dmath.js';
import { createDuel, step, command, summary, mergeOptions, buildCost, isFighter, shipOf, craftBlocked } from './duel.js';
import { UNITS, TIER, MODULE_KEYS, MODULES } from './data.js';
import { newRun, duelSetup, finishDuel, availableNodes, chooseNode, hangarUpgrade, hangarMerge, hangarBuild, pickCard, leaveHangar,
  answerWish, wishCost, setOutpost, aiLevel, hangarAuto, buyCard, cardPrice, currentEvent, eventChoose, eventCanPay, autoCraft, autoTrade, cardScore, takeRelic, takeModule, rerollCards, rerollCost, lockCard, relicOf, syncShip } from './run.js';

// ---------- the duel plan of a persona ----------
// o: think (seconds between decisions), miners (wanted), minersFirst, merge, attackPower, keepAttack, ring (defend home), forms (Wall/Spear),
//    od (Overdrive), recall (miners shelter), answers (PER-319: focus an Aegis, Spear and mortars first, recall for raiders), auto (autopilot keys, 'all' or ''), rush (fighters at the core at once), idle (does nothing)
export function planBot(o) {
  let nextThink = 0, attacking = false, autoOn = false, mixI = 0;
  return (s) => {
    const cmds = [];
    if (o.auto && !autoOn) { autoOn = true; cmds.push({ type: 'auto', key: o.auto, on: true }); }
    if (s.t < nextThink) return cmds;
    nextThink = s.t + (o.think || 0.5);
    if (o.idle) return cmds;
    const m = summary(s);
    const mother = s.units.find(u => u.kind === 'mother');
    if (!mother || s.phase !== 'play') return cmds;
    if (o.od && m.overdrive >= 100 && m.odLeft <= 0 && s.units.some(u => u.kind === 'drone' && u.wave)) cmds.push({ type: 'overdrive' });
    if (o.auto === 'all') return cmds; // the autopilot builds, merges, attacks and recalls
    const M = shipOf(s), cycle = o.mix ? (M.auto || [M.main]) : [M.main], kind = cycle[mixI % cycle.length]; // what to build next (PER-339: the mothership's ships)
    if (o.rush) {
      const core = s.units.find(u => u.kind === 'core');
      if (m.ore >= buildCost(s, M.main)) cmds.push({ type: 'build', kind: M.main });
      if (core) cmds.push({ type: 'order', x: core.x, y: core.y });
      return cmds;
    }
    const wanted = o.miners ?? 4;
    if (o.hooks && m.power >= 10 && m.crystal >= 1 && (m.ships.hook || 0) + m.queue.filter(k => k === 'hook').length < o.hooks && m.ore >= buildCost(s, 'hook') && m.queue.length < 2) cmds.push({ type: 'build', kind: 'hook' }); // Corsair: a few Hooks once the fleet is out (they cost a crystal)
    if (m.miners + m.queue.filter(k => k === 'miner').length < wanted && m.ore >= buildCost(s, 'miner') && m.queue.length === 0) cmds.push({ type: 'build', kind: 'miner' });
    else if (m.ore >= buildCost(s, kind) && m.queue.length < 2 && (!o.minersFirst || m.miners >= wanted)) { cmds.push({ type: 'build', kind }); mixI++; }
    if (s.cache && !(m.ships.hauler || 0) && !m.queue.includes('hauler') && m.ore >= buildCost(s, 'hauler') && m.queue.length < 2) cmds.push({ type: 'build', kind: 'hauler' }); // Guild (PER-342): a lost Hauler is built again
    if (o.merge !== false && mergeOptions(s).length) cmds.push({ type: 'merge' });
    if (o.craft && craftBlocked(s, 'rebuild') === '') cmds.push({ type: 'craft', id: 'rebuild' }); // Scrapper (PER-341): wrecks near home into fighters
    const threat = s.units.filter(u => u.side === 1 && u.kind === 'drone' && hypot(u.x - mother.x, u.y - mother.y) < 130).length;
    // PER-359: after 5 minutes a person stops waiting for the perfect fleet (a Bulwark turtle held a Quiet sector 600 s, 554 kills, never attacked)
    const need = s.t > 300 ? Math.max(o.keepAttack ?? 8, (o.attackPower ?? 16) - (s.t - 300) / 20) : o.attackPower ?? 16;
    if (o.ring && threat >= 3 && !s.hive.enraged) { // PER-359: in overtime a person stops holding at home and goes for the cracking core
      cmds.push({ type: 'order', x: mother.x + 40, y: mother.y });
      if (s.player.formation !== 'ring') cmds.push({ type: 'formation', key: 'ring' });
      attacking = false;
    } else if (m.power >= need || (attacking && m.power >= (o.keepAttack ?? 8))) {
      if (o.forms) {
        // PER-318: Wall against spines and drones, Spear for the Overdrive burst at the open core (each formation has its moment)
        const f = !s.mods.noSpear && ((s.player.odLeft > 0 && !s.units.some(u => u.kind === 'spine')) || (o.answers && s.units.some(u => u.kind === 'mortar'))) ? 'spear' : 'wall'; // the Bulwark has no Spear (PER-339)
        if (s.player.formation !== f) cmds.push({ type: 'formation', key: f });
      } else if (s.player.formation === 'ring') cmds.push({ type: 'formation', key: s.player.openForm || 'wall' }); // out of its own Ring to attack (PER-339: else a Ring fleet never left home)
      if (o.stance && !attacking && s.player.stance !== o.stance) cmds.push({ type: 'stance', key: o.stance }); // PER-346: Protective for the way out
      attacking = true;
      const harv = s.units.find(u => u.kind === 'harvester');
      const spine = s.units.find(u => u.kind === 'spine');
      const core = s.units.find(u => u.kind === 'core');
      const mortar = o.answers && s.units.find(u => u.kind === 'mortar');
      const lead = s.units.find(u => u.side === 0 && isFighter(u)), aegis = o.answers && lead && s.units.filter(u => u.v === 'aegis' && u.shield > 0 && hypot(u.x - lead.x, u.y - lead.y) < 80)[0]; // click an Aegis: the whole fleet shoots it
      const conv = o.raid && s.units.find(u => u.kind === 'convoy'); // Corsair (PER-340): a convoy first, then the harvesters all game long
      const t = aegis || conv || (harv && (o.raid || m.t < 200) ? harv : mortar || spine || core);
      if (t && m.order.targetId !== t.id) cmds.push({ type: 'order', x: t.x, y: t.y });
    } else if (attacking) {
      attacking = false;
      cmds.push({ type: 'order', x: mother.x + 40, y: mother.y });
      if (o.ring) cmds.push({ type: 'formation', key: 'ring' });
    }
    if (o.recall) {
      const miners = s.units.filter(u => u.kind === 'miner');
      const danger = s.units.some(d => d.kind === 'drone' && d.wave && miners.some(x => hypot(x.x - d.x, x.y - d.y) < 80)) || (o.answers && s.units.some(d => d.v === 'raider')); // a raider alive: miners home under the guns
      if (danger !== s.player.recall) cmds.push({ type: 'retreat' });
    }
    return cmds;
  };
}

// ---------- the hangar and map plan ----------
// h: parts (order of mothership parts to buy), build (spend the rest on fighters), merge, cards ('first' | 'best' | 'last'),
//    ai (chip level to buy), wish ('no' | 'smart'), relay (outposts as Relay), auto (one-click hangar), keep (ore kept back for wishes)
function hangarPlan(run, h) {
  if (run.shop && !h.auto && h.cards !== 'first') { // trade post: the best card you can pay, as long as 40 ore stay for ships
    for (let guard = 0; guard < 3; guard++) {
      let best = -1;
      run.offer.forEach((id, i) => { if (!run.sold.includes(id) && run.ore - cardPrice(id) >= 40 && (best < 0 || cardScore(run, id) > cardScore(run, run.offer[best]))) best = i; });
      if (best < 0 || !buyCard(run, best)) break;
    }
  }
  if (h.relay) for (const o of run.outposts || []) setOutpost(run, o.id, 'relay');
  if (h.auto) hangarAuto(run);
  else {
    if (h.craft) autoCraft(run); // Scrapper (PER-341): Overclock, Armour plating, the press
    if (h.ai) while (aiLevel(run) < h.ai && hangarUpgrade(run, 'ai'));
    for (const p of h.parts || []) hangarUpgrade(run, p);
  }
  while (run.wish) {
    const keep = h.keep ?? 50, left = (c) => run.ore - (c.ore || 0);
    if (h.wish === 'smart' && left(wishCost(run, run.wish)) >= keep && answerWish(run, 'yes')) continue;
    if (h.wish === 'smart' && left(wishCost(run, run.wish, true)) >= keep && answerWish(run, 'deal')) continue;
    answerWish(run, 'no');
  }
  if (h.merge !== false) while (hangarMerge(run));
  if (h.trade) autoTrade(run, h.trade); // Guild (PER-342): sell, buy, hire
  if (h.build !== false) while (hangarBuild(run));
  // relics (PER-323): 'first' takes the first one, 'best' the one bots like most, 'last' leaves them
  const ro = run.relicOffer || [];
  if (ro.length && h.cards !== 'last') takeRelic(run, h.cards === 'first' ? 0 : ro.reduce((b, id, k) => ((relicOf(id).bot || 0) > (relicOf(ro[b]).bot || 0) ? k : b), 0));
  // PER-410 B: a module find: the offered module that comes first in the parts list, else the first; a full hull of slots swaps the last one fitted
  const mo = run.moduleOffer || [];
  if (mo.length && h.cards !== 'last') { const order = h.parts || [], rank = (id) => { const k = order.indexOf(id); return k < 0 ? 99 : k; }, k = mo.reduce((b, id, i) => (rank(id) < rank(mo[b]) ? i : b), 0); takeModule(run, k, (run.modules || [])[(run.modules || []).length - 1]); }
  const sc = (id) => (h.cards === 'last' ? -1 : 1) * cardScore(run, id), best = () => run.offer.reduce((b, id, k) => (sc(id) > sc(run.offer[b]) ? k : b), 0);
  // 'best' rerolls once when nothing on offer fits a family it holds and the ore stays above 60 after paying, and locks a good second card
  if (h.cards === 'best' && !run.offerPicked && run.offer.length && cardScore(run, run.offer[best()]) < 9 && run.ore - rerollCost(run) >= 60) rerollCards(run);
  let pick = 0;
  if (h.cards !== 'first') pick = best();
  if (h.cards === 'best' && run.offer.length > 1) { const rest = run.offer.map((id, k) => k).filter(k => k !== pick), k2 = rest.reduce((b, k) => (sc(run.offer[k]) > sc(run.offer[b]) ? k : b), rest[0]); if (sc(run.offer[k2]) >= 9) lockCard(run, k2); }
  pickCard(run, pick);
  if (h.merge !== false) while (hangarMerge(run));
  leaveHangar(run);
}
// m: trait preference order (first one that is offered wins), or 'first'. A list also means a sensible route: trade post with ore to
// spend, repair dock with a thin fleet, elite with a strong one, else a fight of the preferred trait, else an unknown signal or an event.
function mapPlan(run, m, route) {
  const a = availableNodes(run);
  if (!a.length) return;
  let n = a[0];
  if (route === 'elite') n = a.find(x => x.type === 'elite') || a.find(x => x.type === 'fight') || a[0];
  else if (route === 'price') { const f = a.filter(x => x.type === 'fight' && x.trait !== 'nest'); n = (f.length ? f : a).reduce((b, x) => ((x.price || 0) > (b.price || 0) ? x : b)); } // Guild (PER-342): the best price
  else if (route === 'safe') n = ['shop', 'dock', 'event', 'unknown', 'fight'].map(t => a.find(x => x.type === t)).find(Boolean) || a[0];
  else if (Array.isArray(m)) {
    const f = run.fleet, power = Object.entries(f).reduce((a, [k, n]) => a + (n || 0) * (TIER[k] || 0) / 2, 0), by = (t) => a.find(x => x.type === t), fights = a.filter(x => x.type === 'fight');
    if (by('shop') && run.ore >= 150) n = by('shop');
    else if (by('dock') && power < 8) n = by('dock');
    else if (by('elite') && power >= 14) n = by('elite');
    else if (fights.length) { n = fights[0]; for (const t of [...m].reverse()) n = fights.find(x => x.trait === t) || n; }
    else n = by('unknown') || by('event') || by('dock') || by('shop') || a[0];
  }
  chooseNode(run, n.id);
}
// events: 'first' takes the first choice you can pay; otherwise the choice with the best value (ore 1, fighter 25, Mk II 60, crystal 60, card 100, a tougher hive costs 400 per share)
// (PER-321: Mk III 120, a free part level 80, PER-323: a relic 110, a card given up -100, a tier step of the next hive -300 per step, next-sector modifiers 30)
const fxValue = (fx) => { const nx = fx.next || {};
  return (fx.ore || 0) + 25 * (fx.fighter || 0) + 60 * (fx.heavy || 0) + 120 * (fx.elite || 0) + 60 * (fx.crystal || 0) + (fx.card ? 100 : 0) + (fx.relic ? 110 : 0) + (fx.part ? 80 : 0) - 100 * (fx.cardLose || 0)
    - 400 * (nx.hiveHp || 0) - 300 * (nx.k || 0) + 30 * (nx.mods ? 1 : 0); };
function eventPlan(run, h) {
  const e = currentEvent(run); let best = -1, bv = -1e9;
  e.choices.forEach((c, i) => { if (!eventCanPay(run, c)) return; const v = h.ev === 'first' ? -i : fxValue(c.fx || {}); if (v > bv) { bv = v; best = i; } });
  eventChoose(run, Math.max(0, best));
}

// ---------- personas ----------
const SMART = { think: 0.5, miners: 4, merge: true, attackPower: 16, keepAttack: 8, ring: true, forms: true, od: true, recall: true, answers: true };
const SMART_H = { parts: ['field', 'laser', 'hull'], build: true, merge: true, cards: 'best', wish: 'no' };
// Every persona: d = duel plan, h = hangar plan, m = map plan (trait order). `note` says in plain words what it does.
export const PERSONAS = {
  smart:        { note: 'Reference: a decent first-time player who follows the hints', d: SMART, h: SMART_H, m: ['rich'] },
  spam:         { note: 'Builder then fighters: 4 miners, then only fighters, attack at 16 power, nothing else', d: { think: 0.5, miners: 4, minersFirst: true, merge: true, attackPower: 16, keepAttack: 8 }, h: { parts: [], build: true, merge: true, cards: 'first' }, m: 'first' },
  spamBig:      { note: 'Builder then fighters, waits for a big fleet (power 30) before it attacks', d: { think: 0.5, miners: 5, minersFirst: true, merge: true, attackPower: 30, keepAttack: 14 }, h: { parts: [], build: true, merge: true, cards: 'first' }, m: 'first' },
  allMiner:     { note: 'Economy first: 8 miners, then fighters', d: { ...SMART, miners: 8, minersFirst: true }, h: SMART_H, m: ['rich'] },
  noMerge:      { note: 'Never merges (duel or hangar)', d: { ...SMART, merge: false }, h: { ...SMART_H, merge: false }, m: ['rich'] },
  mergeOnly:    { note: 'Waits for merges: attacks only with a big merged fleet, no hangar fighters', d: { ...SMART, attackPower: 24, keepAttack: 12 }, h: { ...SMART_H, build: false }, m: ['rich'] },
  idle:         { note: 'Autopilot on, never clicks again; hangar by one click', d: { auto: 'all' }, h: { auto: true, cards: 'first' }, m: 'first' },
  boost:        { note: 'Autopilot plus Overdrive when ready', d: { auto: 'all', od: true }, h: { auto: true, cards: 'best' }, m: ['rich'] },
  rush:         { note: 'Fighters at the core from second one, no merging', d: { rush: true }, h: { parts: [], build: true, merge: false, cards: 'first' }, m: 'first' },
  careful:      { note: 'Turtle: big fleet before any attack, Ring at home, all mothership parts', d: { ...SMART, attackPower: 40, keepAttack: 20 }, h: { parts: ['hull', 'field', 'laser'], build: true, merge: true, cards: 'best', wish: 'no' }, m: ['quiet', 'rich'] },
  hoarder:      { note: 'Card hoarder: ore into mothership parts and AI chip, no hangar fighters, Nest sectors for 4 cards', d: SMART, h: { parts: ['field', 'laser', 'hull'], ai: 2, build: false, merge: true, cards: 'best', wish: 'smart' }, m: ['nest', 'rich'] },
  bossFirst:    { note: 'Always takes the hardest sector (Nest)', d: SMART, h: SMART_H, m: ['nest'] },
  quietOnly:    { note: 'Always the safe thin sector', d: SMART, h: SMART_H, m: ['quiet'] },
  protector:    { note: 'Smart, but the fleet is Protective on the way out (follows the clicks, fights only near them)', d: { ...SMART, stance: 'protective' }, h: SMART_H, m: 'first' },
  phone:        { note: 'Phone tapper: decides every 4 s, no formations, no Overdrive', d: { ...SMART, think: 4, forms: false, od: false }, h: SMART_H, m: 'first' },
  partsFirst:   { note: 'Ore into mothership parts first (laser, hull, field), then fighters', d: SMART, h: { parts: ['laser', 'hull', 'field'], build: true, merge: true, cards: 'best', wish: 'no' }, m: ['rich'] },
  aiChip:       { note: 'Buys the AI chip first, says yes to wishes while ore lasts', d: SMART, h: { parts: ['field', 'laser', 'hull'], ai: 2, build: true, merge: true, cards: 'best', wish: 'smart' }, m: ['rich'] },
  relay:        { note: 'Smart, outposts set to Relay', d: SMART, h: { ...SMART_H, relay: true }, m: ['rich'] },
  // Merge branches (PER-322): smart, but every Mk II is one branch; the evolutions come from the cards and parts it happens to get.
  lancer:       { note: 'smart, every merge into a Lancer (long range, pierces armour)', branch: 'lancer', d: SMART, h: SMART_H, m: ['rich'] },
  bulwark:      { note: 'smart, every merge into a Bulwark (tank, draws fire)', branch: 'bulwark', d: SMART, h: SMART_H, m: ['rich'] },
  swarmer:      { note: 'smart, every merge into a Swarmer (splits into Mk I)', branch: 'swarmer', d: SMART, h: SMART_H, m: ['rich'] },
  // Evolutions (PER-322): a branch plus the card or part of one recipe from the start, so every Mk III it makes evolves.
  evoArc:       { note: 'Lancer with Chain lasers: Arc Lancer', branch: 'lancer', gift: { cards: ['chain'] }, d: SMART, h: SMART_H, m: ['rich'] },
  evoRail:      { note: 'Lancer with the laser turret upgraded: Rail Lancer', branch: 'lancer', gift: { modules: ['laser'] }, d: SMART, h: SMART_H, m: ['rich'] },
  evoWarden:    { note: 'Bulwark with Reinforced hull: Warden', branch: 'bulwark', gift: { cards: ['hull'] }, d: SMART, h: SMART_H, m: ['rich'] },
  evoCitadel:   { note: 'Bulwark with the repair field at level 3: Citadel', branch: 'bulwark', gift: { modules: ['field'] }, d: SMART, h: SMART_H, m: ['rich'] },
  evoMatron:     { note: 'Swarmer with Twin hangar: Swarm Matron', branch: 'swarmer', gift: { cards: ['twin'] }, d: SMART, h: SMART_H, m: ['rich'] },
  evoHornet:    { note: 'Swarmer with Heavy plating: Hornet Queen', branch: 'swarmer', gift: { cards: ['plate'] }, d: SMART, h: SMART_H, m: ['rich'] },
  // Controls: the same branch and gift with evolutions switched off, so the evolutions plan shows what each evolution adds.
  passive:      { note: 'Does nothing', d: { idle: true }, h: { parts: [], build: false, merge: false, cards: 'first' }, m: 'first' },
  // ablations of smart: remove one decision and see what changes (a decision that changes nothing is not a decision)
  // PER-324: one persona per module (smart with only that module fitted, in every hangar) and four whole ship builds, against 'no-parts'
  ...Object.fromEntries(MODULE_KEYS.map(id => ['mod-' + id, { ablate: 'module ' + id, note: 'smart with only the ' + MODULES[id].name, d: SMART, h: { ...SMART_H, parts: [id] }, m: ['rich'] }])),
  'build-guard':   { note: 'Ship build: Flak turret, Cloak, Repair drones', d: SMART, h: { ...SMART_H, parts: ['flak', 'cloak', 'field'] }, m: ['rich'] },
  'build-hunter':  { note: 'Ship build: Tractor beam, Heavy laser, Fast yard', d: SMART, h: { ...SMART_H, parts: ['tractor', 'laser', 'yard'] }, m: ['rich'] },
  'build-economy': { note: 'Ship build: Ore refinery, Overdrive capacitor, Fast yard', d: SMART, h: { ...SMART_H, parts: ['refinery', 'capacitor', 'yard'] }, m: ['rich'] },
  'build-tank':    { note: 'Ship build: Hull plating, Cloak, Repair drones', d: SMART, h: { ...SMART_H, parts: ['hull', 'cloak', 'field'] }, m: ['rich'] },
  'no-parts':     { ablate: 'mothership parts', note: 'smart without mothership parts', d: SMART, h: { ...SMART_H, parts: [] }, m: ['rich'] },
  'no-cards':     { ablate: 'card choice', note: 'smart always takes the first card offered', d: SMART, h: { ...SMART_H, cards: 'first' }, m: ['rich'] },
  'bad-cards':    { ablate: 'card choice (worst)', note: 'smart takes the worst card', d: SMART, h: { ...SMART_H, cards: 'last' }, m: ['rich'] },
  'no-map':       { ablate: 'map choice', note: 'smart takes the first sector of every column', d: SMART, h: SMART_H, m: 'first' },
  'no-formation': { ablate: 'formations', note: 'smart never changes formation', d: { ...SMART, forms: false, ring: false }, h: SMART_H, m: ['rich'] },
  'no-overdrive': { ablate: 'Overdrive', note: 'smart never uses Overdrive', d: { ...SMART, od: false }, h: SMART_H, m: ['rich'] },
  'no-recall':    { ablate: 'miner recall', note: 'smart never recalls the miners', d: { ...SMART, recall: false }, h: SMART_H, m: ['rich'] },
  'no-hangar-build': { ablate: 'hangar fighters', note: 'smart does not spend ore on fighters in the hangar', d: SMART, h: { ...SMART_H, build: false }, m: ['rich'] },
  'miners-6':     { ablate: 'miner count', note: 'smart with 6 miners first', d: { ...SMART, miners: 6, minersFirst: true }, h: SMART_H, m: ['rich'] },
  'miners-10':    { ablate: 'miner count', note: 'smart with 10 miners first', d: { ...SMART, miners: 10, minersFirst: true }, h: SMART_H, m: ['rich'] },
  'miners-12':    { ablate: 'miner count', note: 'smart with 12 miners first', d: { ...SMART, miners: 12, minersFirst: true }, h: SMART_H, m: ['rich'] },
  'miners-16':    { ablate: 'miner count', note: 'smart with 16 miners first', d: { ...SMART, miners: 16, minersFirst: true }, h: SMART_H, m: ['rich'] },
  eliteRoad:      { note: 'Smart, always takes the elite node when there is one', d: SMART, h: SMART_H, m: ['rich'], route: 'elite' },
  bountyHunter:   { note: 'Smart, takes every sector bounty at once (PER-321): a tougher hive for an extra reward', d: SMART, h: SMART_H, m: ['rich', 'quiet', 'nest'], bounty: true },
  safeRoad:       { note: 'Smart, avoids elites and fights; prefers trade posts, docks, events and unknown signals', d: SMART, h: SMART_H, m: ['quiet'], route: 'safe' },
  // one persona per mothership (PER-339): each plays its faction's plan; balance rule: each wins 25 to 70 % of full runs, none above 70
  mixed:          { faction: 'prospector', note: 'Prospector: smart, builds the mixed roster (fighters, Longbows, a Dart, a Mender)', d: { ...SMART, mix: true }, h: SMART_H, m: ['rich'], mother: 'prospector' },
  defensive:      { faction: 'bulwark', note: 'Bulwark: holds at home behind the dome with Anvils, Longbows and a Mender, attacks with a big fleet', d: { ...SMART, mix: true, attackPower: 20, keepAttack: 10 }, h: { ...SMART_H, parts: ['hull', 'field', 'laser'] }, m: ['rich'], mother: 'bulwark' },
  aggressive:     { faction: 'carrier', note: 'Carrier: Swarmlings in threes, merges them up, attacks early', d: { ...SMART, mix: true, attackPower: 12, keepAttack: 6 }, h: { ...SMART_H, parts: ['field', 'hull'] }, m: ['rich'], mother: 'carrier' },
  mindIdle:       { faction: 'mind', note: 'Mind: autopilot on, never clicks again; hangar by one click', d: { auto: 'all' }, h: { auto: true, cards: 'first' }, m: 'first', mother: 'mind' },
  // part 2 (PER-340)
  pirate:         { faction: 'corsair', note: 'Corsair: Raiders and Hooks rob harvesters and convoys, the fleet strikes early', d: { ...SMART, mix: true, raid: true, attackPower: 16, keepAttack: 8 }, h: { ...SMART_H, parts: ['hull', 'laser'] }, m: ['convoy', 'rich'], mother: 'corsair' },
  miner:          { faction: 'foundry', note: 'Foundry: five miners, then Anvils, Longbows and fighters; Mk III from alloy', d: { ...SMART, mix: true, miners: 5, attackPower: 16, keepAttack: 8 }, h: { ...SMART_H, parts: ['hull', 'laser', 'field'] }, m: ['rich'], mother: 'foundry' },
  // part 3 (PER-341)
  crafter:        { faction: 'scrapper', note: 'Scrapper: fights near home so the crane gets the wrecks, Salvagers bring the rest; rebuilds wrecks, crafts Overclock and plating', d: { ...SMART, mix: true, craft: true, attackPower: 16, keepAttack: 8 }, h: { ...SMART_H, craft: true, parts: ['hull', 'laser', 'field'] }, m: ['wreckfield', 'rich'], mother: 'scrapper' },
  // part 4 (PER-342)
  trader:         { faction: 'guild', note: 'Guild: routes to high prices, sells spare ore for credits, buys a Hauler, hires a squad every duel and fills the fleet with credits', d: { ...SMART, mix: true, attackPower: 16, keepAttack: 8 }, h: { ...SMART_H, trade: { squads: 1 }, parts: ['hull', 'laser', 'field'] }, m: ['market', 'rich'], route: 'price', mother: 'guild' },
  // cross checks (PER-342, section 9): a faction's plan on the wrong mothership must do worse than on its own
  traderOnProspector: { ablate: 'mothership: the Guild plan on a Prospector (no market, no cache)', d: { ...SMART, mix: true, attackPower: 16, keepAttack: 8 }, h: { ...SMART_H, trade: { squads: 1 }, parts: ['hull', 'laser', 'field'] }, m: ['market', 'rich'], route: 'price', mother: 'prospector' },
  mixedOnGuild:   { ablate: 'mothership: the Prospector plan on a Guild', d: { ...SMART, mix: true }, h: SMART_H, m: ['rich'], mother: 'guild' },
  slow:           { ablate: 'reaction speed', note: 'smart decides only every 3 s', d: { ...SMART, think: 3 }, h: SMART_H, m: ['rich'] },
};
// Controls (PER-322): the same branch and gift as an evolution persona with evolutions switched off, so the evolutions plan shows what each evolution adds.
for (const k of ['evoArc', 'evoRail', 'evoWarden', 'evoCitadel', 'evoMatron', 'evoHornet']) PERSONAS['no' + k.slice(3)] = { ...PERSONAS[k], noEvo: true, note: 'control: ' + PERSONAS[k].note + ', never evolves' };

// ---------- scenarios: different starting situations ----------
// fix(run) changes a fresh run. Numbers go through the same mods as cards and wishes (mergeMods), nothing is hard-coded in the sim.
export const SCENARIOS = {
  standard:  { note: 'The normal start: the full map (6 columns of 3 to 4 nodes, then the boss)', fix: () => {} },
  quick:     { note: 'Quick run: 2 columns and the boss (3 sectors, for the phone)', mode: 'quick', fix: () => {} },
  classic:   { note: 'The old act: 3 columns of 2 sectors and the boss (kept for tests and old saves)', mode: 'classic', fix: () => {} },
  rich:      { note: 'Rich start: Ore cache + Extra miners', fix: (r) => { r.cards.push('cache', 'miner'); } },
  bulwark:   { note: 'Bulwark mothership: hull 2, laser 1, Reinforced hull', fix: (r) => { r.modules = ['hull', 'laser']; syncShip(r); r.cards.push('hull'); } },
  veteran:   { note: 'Veteran fleet: 6 fighters, 1 heavy, 1 crystal, Heavy plating', fix: (r) => { r.fleet = { fighter: 6, heavy: 1, elite: 0 }; r.crystal = 1; r.cards.push('plate'); } },
  heat1:     { note: 'Heat 1: the hive rules of the Heat ladder up to 1', fix: (r) => { r.hard = true; r.heat = 1; } },
  heat2:     { note: 'Heat 2: the hive rules of the Heat ladder up to 2', fix: (r) => { r.hard = true; r.heat = 2; } },
  heat3:     { note: 'Heat 3: the hive rules of the Heat ladder up to 3', fix: (r) => { r.hard = true; r.heat = 3; } },
  heat4:     { note: 'Heat 4: the hive rules of the Heat ladder up to 4', fix: (r) => { r.hard = true; r.heat = 4; } },
  heat5:     { note: 'Heat 5: the hive rules of the Heat ladder up to 5', fix: (r) => { r.hard = true; r.heat = 5; } },
  heat6:    { note: 'Heat 6: the hive rules of the Heat ladder up to 6', fix: (r) => { r.hard = true; r.heat = 6; } },
  heat7:    { note: 'Heat 7: the hive rules of the Heat ladder up to 7', fix: (r) => { r.hard = true; r.heat = 7; } },
  heat8:    { note: 'Heat 8: the hive rules of the Heat ladder up to 8', fix: (r) => { r.hard = true; r.heat = 8; } },
  heat9:    { note: 'Heat 9: the hive rules of the Heat ladder up to 9', fix: (r) => { r.hard = true; r.heat = 9; } },
  heat10:   { note: 'Heat 10: the hive rules of the Heat ladder up to 10', fix: (r) => { r.hard = true; r.heat = 10; } },
  cadet:     { note: 'New pilot with Cadet help (PER-366): the first sectors are gentler until the first win', fix: (r) => { r.cadet = true; } },
  cadetQuick: { note: 'Quick run of a new pilot with Cadet help (the phone start)', mode: 'quick', fix: (r) => { r.cadet = true; } },
  fresh:     { note: 'First run of a new pilot: nothing bought in the lab (PER-325), the pool must still be fair', fix: (r) => { r.lab = []; } },
  scarce:    { note: 'Scarce start: 30 ore less in every duel', fix: (r) => { r.wishMods.push({ ore: -30 }); } },
  nestRoad:  { note: 'Every sector is a Nest (strong hive, 4 cards)', fix: (r) => { for (const col of r.map) for (const n of col) if (!n.boss) n.trait = 'nest'; } },
  convoyRoad: { note: 'Every sector is a Convoy sector: a hive supply ship with 4 escorts crosses the field (PER-340)', fix: (r) => { for (const col of r.map) for (const n of col) if (!n.boss) n.trait = 'convoy'; } },
  wreckRoad: { note: 'Every sector is a Wreckfield: old wrecks in the field, fewer rocks, a few guards (PER-341)', fix: (r) => { for (const col of r.map) for (const n of col) if (!n.boss) n.trait = 'wreckfield'; } },
  quietRoad: { note: 'Every sector is Quiet (thin ore, weak hive)', fix: (r) => { for (const col of r.map) for (const n of col) if (!n.boss) n.trait = 'quiet'; } },
};

// ---------- one whole run ----------
// Returns one row: result, run time (game seconds of duels), ore spent, clicks, and the fights.
export function playRun(personaId, scenarioId, seed, opts = {}) {
  // opts.plan = { d, h, m } replaces the persona's plans (the balance search tries plans); opts.watch(s, run) is called every 30 ticks of a duel
  // and may return true to end that duel (the balance gate's bug detectors, tools/balance); opts.onRun(run) sees the run after every duel and at its end.
  const P = opts.plan ? { ...PERSONAS[personaId], ...opts.plan } : PERSONAS[personaId], S = SCENARIOS[scenarioId];
  const run = newRun(seed, 1, 0, '', opts.mode || S.mode || 'full', opts.mother || P.mother || 'prospector'); S.fix(run);
  if (P.branch) run.branch = P.branch; // PER-322: the Mk II branch this persona merges into
  if (P.noEvo) run.noEvo = true; // a control: Mk III never evolve
  if (P.gift) { run.cards.push(...(P.gift.cards || [])); if (P.gift.modules) { run.modules = [...P.gift.modules]; syncShip(run); } } // starts with a recipe's card or part
  if (opts.fix) opts.fix(run);
  const max = opts.max || 600, row = { persona: personaId, scenario: scenarioId, seed, fights: [], ticks: 0, clicks: 0, spent: 0, hangarSpent: 0, fleetPeak: 0 };
  let guard = 0;
  while ((run.phase === 'map' || run.phase === 'hangar' || run.phase === 'duel' || run.phase === 'event') && guard++ < 80) {
    if (run.phase === 'event') { row.events = (row.events || 0) + 1; eventPlan(run, P.h); continue; }
    if (run.phase === 'map') { mapPlan(run, P.m, P.route); continue; }
    if (run.phase === 'hangar') { const before = run.ore; hangarPlan(run, P.h); row.hangarSpent += Math.max(0, before - run.ore); continue; }
    const d = duelSetup(run); if (run.noEvo) d.opts.evo = {};
    const s = createDuel(d.level, d.seed, d.opts), bot = planBot(P.d);
    if (P.bounty) command(s, { type: 'bounty' });
    row.fleetPeak = Math.max(row.fleetPeak, Object.values(run.fleet).reduce((a, n) => a + n, 0));
    let stopped = false;
    while (s.phase === 'play' && s.t < max) {
      for (const c of bot(s)) command(s, c); step(s); row.ticks++;
      if (opts.watch && s.tick % 30 === 0 && opts.watch(s, run)) { stopped = true; break; }
    }
    if (s.phase === 'play') s.phase = 'lost';
    for (const c of s.log) if (c.type === 'build') row.spent += c.kind === 'miner' ? UNITS.miner.cost : UNITS[c.kind].cost * (c.kind === shipOf(s).main ? shipOf(s).batch || 1 : 1);
    row.clicks += s.log.length;
    row.fights.push({ name: run.map.flat().find(n => n.id === run.nodeId).name, trait: d.level.trait, won: s.phase === 'won', t: Math.round(s.t), lost: s.player.stats.lost, kills: s.player.stats.kills, built: s.player.stats.built, merged: s.player.stats.merged, timeout: !stopped && s.t >= max, stopped });
    finishDuel(run, s);
    if (opts.onRun) opts.onRun(run);
    if (opts.net === false) run.outposts = [];
  }
  row.bountiesTried = run.history.filter(h => h.bounty).length; row.bountiesKept = run.history.filter(h => h.bounty && h.kept).length;
  row.stops = run.history.filter(h => h.kind).length; row.won = run.phase === 'won'; row.phase = run.phase; row.jump = run.jump; row.t = Math.round(run.stats.time);
  row.cards = run.cards.length; row.cardIds = run.cards.slice(); row.ship = { ...run.ship }; row.modules = (run.modules || []).slice(); row.fleetEnd = { ...run.fleet }; row.merged = run.stats.merged;
  row.outposts = (run.outposts || []).length; row.runHash = runHash(run);
  if (opts.onRun) opts.onRun(run);
  return row;
}

// small fingerprint of a finished run (two plays of the same seed must agree)
function runHash(run) {
  const j = JSON.stringify([run.phase, run.jump, run.ore, run.crystal, run.fleet, run.cards, run.ship, run.modules, run.stats, run.history]); let h = 2166136261;
  for (let i = 0; i < j.length; i++) { h ^= j.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16);
}

// ---------- the matrix and the dominant-strategy report ----------
export function summarize(rows) {
  const by = {}, personas = {};
  for (const r of rows) { (by[`${r.persona}|${r.scenario}`] ||= []).push(r); (personas[r.persona] ||= []).push(r); }
  const cell = (list) => {
    const won = list.filter(r => r.won), n = list.length;
    const avg = (f) => Math.round(list.reduce((a, r) => a + f(r), 0) / n);
    return { n, wins: won.length, rate: +(won.length / n).toFixed(3), avgT: avg(r => r.t),
      winT: won.length ? Math.round(won.reduce((a, r) => a + r.t, 0) / won.length) : null,
      spent: avg(r => r.spent + r.hangarSpent), clicks: avg(r => r.clicks), jump: +(list.reduce((a, r) => a + r.jump, 0) / n).toFixed(2) };
  };
  const cells = {}; for (const [k, l] of Object.entries(by)) cells[k] = cell(l);
  const per = {};
  for (const [p, l] of Object.entries(personas)) {
    const sc = [...new Set(l.map(r => r.scenario))], rates = sc.map(s => cells[`${p}|${s}`].rate);
    per[p] = { ...cell(l), scenarios: sc.length, above70: rates.filter(x => x > 0.7).length, min: Math.min(...rates), max: Math.max(...rates) };
  }
  return { cells, personas: per };
}
