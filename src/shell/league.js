// Ghost League shell (PER-417): the mode's screens (mothership pick, dock, fight, result, run end), taps and drag, the
// fight loop with Overdrive, Speed and Skip, the save after every round, the ghost pool and the guided first run.
import { S, A } from './state.js';
import { $, Q, sfx, setMode } from './core.js';
import { kv } from '../kv.js';
import { oreParts, newRun, leagueCmd, finishRound, fleetOf, ghostEntry, migrateLeague, pickGhost, runOver, mix, canBuy, autoSlot, sellPrice } from '../sim/league.js';
import { createFight, step, command, canOverdrive, whyLine, runFight, hash, fightFacts, shipName } from '../sim/leaguefight.js';
import { botGhost, botShop } from '../sim/leaguebot.js';
import { LEAGUE, LFIGHT, LMOTHER_KEYS, LSYSTEMS } from '../sim/data/league.js';
import { dockHtml, pickHtml, motherHtml, resultHtml, endHtml, scoutHtml, ICON } from '../ui/league.js';
import { makeLeagueView } from '../render/leaguefight.js';

const SAVE = 'deepline.league', META = 'deepline.league.meta', POOL = 'deepline.league.ghosts';
const L = { run: null, view: '', sel: {}, ghost: null, f: null, fv: null, speed: [1, 2, 4].includes(Number(kv.get('deepline.league.speed'))) ? Number(kv.get('deepline.league.speed')) : 1, acc: 0, last: 0, endAt: 0, res: null, info: '', tip: null, dev: false, raf: 0 };
S.league = L;
const root = () => $('lg');
const read = (k, d) => { try { return JSON.parse(kv.get(k) || 'null') ?? d; } catch (e) { return d; } };
const meta = () => ({ runs: 0, crowns: 0, best: 0, guide: true, opened: ['prospector'], ...read(META, {}) });
const saveMeta = (m) => kv.set(META, JSON.stringify(m));
function save() { if (!L.run || L.dev) return; if (runOver(L.run)) kv.remove(SAVE); else kv.set(SAVE, JSON.stringify(L.run)); }
export const leagueSave = () => migrateLeague(read(SAVE, null));

// ---------- the ghost for this round: a saved fleet of this game (same round, same wins) or a bot fleet ----------
function ghostFor(run) {
  const pool = read(POOL, []).filter(g => g.runSeed !== run.seed);
  return pickGhost(run, pool) || botGhost(run.round, run.wins, mix(run.seed, run.round, 11));
}
function keepGhost(run) {
  if (L.dev || !run.line.some(Boolean)) return;
  const m = meta(), pool = read(POOL, []), e = ghostEntry(run, `Your fleet, run ${m.runs + 1}`, 'you');
  e.id = `you-${run.seed}-${run.round}`; e.runSeed = run.seed;
  const next = [...pool.filter(g => g.id !== e.id), e].slice(-80);
  kv.set(POOL, JSON.stringify(next));
}

// ---------- screens ----------
function show(view) { L.view = view; root().dataset.view = view; render(); }
function render() {
  const el = root(); if (!el) return;
  if (L.view === 'start') el.innerHTML = motherHtml(meta().opened, meta().guide);
  else if (L.view === 'dock') { el.innerHTML = dockHtml(L.run, { sel: L.sel, ghost: L.ghost, info: L.info, tip: L.tip }) + (L.run.pick ? pickHtml(L.run, { pickI: L.pickI }) : L.scout ? scoutHtml(L.ghost) : '') + tipHtml(); }
  else if (L.view === 'fight') el.innerHTML = fightHtml();
  else if (L.view === 'result') el.innerHTML = resultHtml(L.res, L.run);
  else if (L.view === 'end') el.innerHTML = endHtml(L.run, L.endInfo || {});
  if (L.view === 'fight') startFightView();
}
function fightHtml() {
  const g = L.ghost;
  return `<div class="lg-fight"><div class="lg-fhud"><div class="lg-side you"><small>You</small><b>Your line</b><span class="bar"><i id="lg-hpa"></i></span><small id="lg-na"></small></div>`
    + `<div class="lg-clock"><b id="lg-t">0:00</b><small>about 0:20</small></div>`
    + `<div class="lg-side them"><small>${g.who === 'bot' ? 'Bot fleet' : 'Saved fleet'}, round ${g.round}</small><b>${g.name.replace(/[<>&]/g, '')}</b><span class="bar"><i id="lg-hpb"></i></span><small id="lg-nb"></small></div></div>`
    + `<canvas id="lg-cv"></canvas><div class="lg-fnote" id="lg-fnote">Your front ship is hit first (gold ring).</div>`
    + `<div class="lg-fbar"><button class="lg-b od" id="lg-od">${ICON.bolt} Overdrive <small id="lg-odsub">charging</small></button>`
    + `<button class="lg-b" id="lg-speed">Speed x${L.speed}</button><button class="lg-b" id="lg-skip">Skip</button></div>${tipHtml()}</div>`;
}

// ---------- the guided first run (skippable, switch in the start screen) ----------
const TIPS = [
  { id: 'pick', round: 1, text: 'Tap a ship in the dock below.', target: 'dock', done: () => L.sel.dock != null || L.run.stats.bought > 0 },
  { id: 'place', round: 1, text: 'Now tap a glowing slot in your line. The right one is in front and is hit first.', target: 'line-0', done: () => L.run.stats.bought > 0 },
  { id: 'more', round: 1, text: 'Good. Spend the rest: only 2 unspent ore carry over. A copy of a ship you have stacks onto it (3 make a Mk II).', target: 'dock', done: () => L.run.ore < LEAGUE.shipCost || L.run.stats.bought >= 3 },
  { id: 'fight', round: 1, text: 'Press Fight. The fight plays by itself.', target: 'fight', done: () => L.view !== 'dock' },
  { id: 'od', round: 1, view: 'fight', text: 'Your choice in the fight: Overdrive. Tap an enemy ship (gold brackets): for 3 s all your ships fire twice as fast at it. It recharges in 6 s, so pick again and again.', target: 'od', done: () => L.f && L.f.sides[0].od.uses > 1 },
  { id: 'merge', round: 2, text: 'Buy the same ship 3 times: it merges into a Mk II with double attack and hull, and you get a free system.', target: 'dock', done: () => L.run.stats.merged > 0 || L.run.round > 3 },
  { id: 'reroll', round: 2, text: 'No good offer? Reroll for 1 ore. Freeze keeps the offers for next round.', target: 'reroll', done: () => L.run.stats.rerolls > 0 || L.run.round > 2 },
  { id: 'sys', round: 3, text: 'From now on the dock offers a system for 4 ore. It changes a rule for the whole run.', target: 'sys', done: () => L.run.systems.length > 0 || L.run.round > 3 },
];
function tipNow() {
  const m = meta(); if (!m.guide || !L.run || L.dev) return null;
  const seen = L.run.tips || (L.run.tips = []);
  for (const t of TIPS) {
    if (seen.includes(t.id)) continue;
    if (t.done()) { seen.push(t.id); continue; }
    if (L.run.round < t.round) return null;
    if ((t.view || 'dock') !== L.view) return null;
    return t;
  }
  return null;
}
function tipHtml() { L.tip = tipNow(); return L.tip ? `<div class="lg-tip" id="lg-tip"><span>${L.tip.text}</span><button class="lg-b" id="lg-tipoff">Skip guide</button></div>` : ''; }

// ---------- dock taps ----------
function dockTap(el) {
  const run = L.run; L.info = '';
  if (el.dataset.swap != null) { if (leagueCmd(run, { t: 'pick', i: L.pickI, drop: +el.dataset.swap })) { sfx.play('upgrade'); save(); } L.pickI = null; return render(); }
  if (el.dataset.pick != null) {
    const i = +el.dataset.pick;
    if (i >= 0 && run.systems.length >= LEAGUE.sysSlots) { L.pickI = i; return render(); } // full: ask which one goes
    if (leagueCmd(run, { t: 'pick', i })) { sfx.play('upgrade'); save(); } L.pickI = null; return render();
  }
  if (run.pick) { nope('Take your free system first, or No thanks.'); return render(); }
  if (el.dataset.dock != null) { const i = +el.dataset.dock; if (L.sel.dock === i) { const slot = autoSlot(run, run.dock[i] && run.dock[i].k); if (slot >= 0) return buyInto(i, slot); L.sel = {}; nope('Your line is full: sell a ship first, or tap the same ship to merge.'); return render(); } L.sel = { dock: i }; sfx.play('card'); return render(); }
  if (el.dataset.line != null) {
    const i = +el.dataset.line;
    if (L.sel.dock != null) { buyInto(L.sel.dock, i); return; }
    if (L.sel.line != null && L.sel.line !== i) { if (leagueCmd(run, { t: 'move', a: L.sel.line, b: i })) { sfx.play(run.last && run.last.type === 'move' ? 'formation' : 'merge'); L.sel = {}; afterMerge(); save(); } return render(); }
    L.sel = L.sel.line === i || !run.line[i] ? {} : { line: i }; return render();
  }
  if (el.dataset.sys != null) { const i = +el.dataset.sys; L.sel = L.sel.sys === i ? {} : { sys: i }; return render(); }
  switch (el.id) {
    case 'lg-reroll': if (leagueCmd(run, { t: 'reroll' })) { sfx.play('card'); L.sel = {}; save(); } else nope('No ore left for a reroll.'); return render();
    case 'lg-freeze': leagueCmd(run, { t: 'freeze' }); save(); return render();
    case 'lg-sell':
      if (L.sel.line != null && leagueCmd(run, { t: 'sell', slot: L.sel.line })) { sfx.play('scrap'); L.sel = {}; save(); }
      else if (L.sel.sys != null && leagueCmd(run, { t: 'drop', i: L.sel.sys })) { L.sel = {}; save(); }
      return render();
    case 'lg-buysys': {
      // full slots: a selected system is swapped for the offer (commuter: full systems were a dead end)
      const swap = run.systems.length >= LEAGUE.sysSlots && L.sel.sys != null && run.ore >= LEAGUE.sysCost && run.sysOffer;
      if (swap) { const old = run.systems[L.sel.sys]; leagueCmd(run, { t: 'drop', i: L.sel.sys }); L.info = `Swapped ${LSYSTEMS[old].name} for ${LSYSTEMS[run.sysOffer].name}.`; L.sel = {}; }
      if (leagueCmd(run, { t: 'sys' })) { sfx.play('upgrade'); save(); } else nope(run.systems.length >= LEAGUE.sysSlots ? 'All 5 system slots are full: tap one of yours, then Buy to swap it.' : `A system costs ${LEAGUE.sysCost} ore.`); return render();
    }
    case 'lg-fight': return fight();
    case 'lg-ghostbox': L.scout = true; return render();
    case 'lg-scoutclose': L.scout = false; return render();
    case 'lg-tipoff': { const m = meta(); m.guide = false; saveMeta(m); return render(); }
  }
}
function nope(text) { L.info = text; sfx.play('nope'); }
function buyInto(i, slot) {
  const run = L.run, old = run.line[slot], o = run.dock[i];
  if (run.pick) return nope('Pick your free system first (the two cards at the top).'), render();
  // a different ship in that slot: sell it and put the new one there, on a second tap (newcomer: replacing was hard to
  // find; veteran: one tap replaced a Mk II by accident)
  if (old && o && old.k !== o.k && run.ore + sellPrice(old) >= LEAGUE.shipCost) {
    if (L.sel.replace !== slot) { L.sel = { dock: i, replace: slot }; L.info = `Tap again to replace your ${shipName(old)} (you get ${sellPrice(old)} ore back).`; return render(); }
    leagueCmd(run, { t: 'sell', slot }); leagueCmd(run, { t: 'buy', i, slot }); L.sel = {}; sfx.play('scrap');
    L.info = `Replaced: sold ${shipName(old)} for ${sellPrice(old)} ore and put the ${shipName(run.line[slot])} there.`; afterMerge(); save(); return render();
  }
  if (!canBuy(run, i, slot)) { nope(run.ore < LEAGUE.shipCost ? `Not enough ore: a ship costs ${LEAGUE.shipCost}.` : old && o && old.k === o.k && old.mk >= 3 ? `Your ${shipName(old)} is Mk III already, the top: put this one in another slot.` : 'That slot holds another ship: pick an empty slot or the same ship to merge.'); return render(); }
  leagueCmd(run, { t: 'buy', i, slot }); L.sel = {}; sfx.play(run.last && run.line[slot].n === 0 && run.line[slot].mk > 1 ? 'merge' : 'launch');
  afterMerge(); save(); render();
}
function afterMerge() { const l = L.run.last; if (l && l.type === 'merge') L.info = `Merged: ${l.mk === 3 ? 'a Mk III' : 'Mk II'}! Double attack and hull.`; }

// drag a card from the dock or the line onto a slot (mouse and touch); a short tap stays a tap
let drag = null;
function onDown(e) {
  const card = e.target.closest('[data-dock],[data-line]'); if (!card || L.view !== 'dock' || L.run.pick) return;
  drag = { el: card, x: e.clientX, y: e.clientY, moved: false, ghost: null };
}
function onMove(e) {
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 10) {
    drag.moved = true; const r = drag.el.getBoundingClientRect(), gh = drag.el.cloneNode(true); gh.classList.add('lg-drag');
    gh.style.width = r.width + 'px'; gh.style.height = r.height + 'px'; document.body.appendChild(gh); drag.ghost = gh; drag.dx = e.clientX - r.left; drag.dy = e.clientY - r.top;
  }
  if (drag.ghost) { drag.ghost.style.left = e.clientX - drag.dx + 'px'; drag.ghost.style.top = e.clientY - drag.dy + 'px'; e.preventDefault(); }
}
function onUp(e) {
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.moved) return; // a click follows
  d.ghost.remove(); S.lgNoClick = true; setTimeout(() => { S.lgNoClick = false; }, 0);
  const over = document.elementFromPoint(e.clientX, e.clientY), slot = over && over.closest('[data-line]');
  if (!slot) return;
  if (d.el.dataset.dock != null) buyInto(+d.el.dataset.dock, +slot.dataset.line);
  else if (d.el.dataset.line != null) { L.sel = { line: +d.el.dataset.line }; dockTap(slot); }
}

// ---------- the fight ----------
function fight() {
  const run = L.run; L.scout = false;
  if (!run.line.some(Boolean)) { nope('Your line is empty: buy at least one ship first.'); return render(); }
  keepGhost(run); save();
  L.f = createFight(fleetOf(run), L.ghost.fleet, mix(run.seed, run.round, 13)); L.acc = 0; L.endAt = 0; L.last = performance.now();
  sfx.play('launch'); sfx.setMood && sfx.setMood('fight');
  show('fight');
}
function startFightView() {
  const cv = $('lg-cv'); L.fv = makeLeagueView(cv); L.fv.resize(); cv.addEventListener('pointerdown', canvasTap);
  cancelAnimationFrame(L.raf); L.last = performance.now(); L.raf = requestAnimationFrame(loop);
}
let shotT = 0;
function drain(f, live) {
  for (const e of f.events) {
    L.fv && L.fv.onEvent(e, f);
    if (!live) continue;
    if (e.type === 'shot' && f.t - shotT > 0.09) { shotT = f.t; sfx.play('shot'); }
    if (e.type === 'die') sfx.play(e.mini ? 'split' : 'explode');
    if (e.type === 'od') { sfx.play('overdrive'); const n = $('lg-fnote'); if (n) { const u = L.f.all.find(x => x.id === e.target); n.textContent = e.side ? `Their Overdrive: they focus your ${u ? u.name : 'ship'} for 3 s.` : `Overdrive: all your ships focus their ${u ? u.name : 'ship'}, twice as fast, for 3 s.`; } }
    if (e.type === 'spawn') sfx.play('spawn');
    if (e.type === 'die' && !e.mini) note(e);
  }
  f.events.length = 0;
}
const NOTE = { splits: 'split into swarmlings', taunt: 'was the taunt', armour: 'held with its armour' };
function note(e) {
  const u = L.f.all.find(x => x.id === e.id); if (!u) return;
  const el = $('lg-fnote'); if (el) el.textContent = `${e.side ? 'Their' : 'Your'} ${u.name} is down${NOTE[u.sp] ? ` (${NOTE[u.sp]})` : ''}. ${L.f.sides[e.side].line.length} ${e.side ? 'of theirs' : 'of yours'} left.`;
}
function loop(now) {
  if (L.view !== 'fight' || !L.f) return;
  const dt = Math.min(0.05, (now - L.last) / 1000); L.last = now;
  const f = L.f;
  if (f.phase === 'play') {
    L.acc += dt * L.speed;
    while (L.acc >= LFIGHT.dt && f.phase === 'play') { L.acc -= LFIGHT.dt; step(f, [false, true]); drain(f, true); }
  } else if (!L.endAt) { L.endAt = now; sfx.play(f.phase === 'won' ? 'won' : f.phase === 'lost' ? 'lost' : 'card'); }
  L.fv.update(dt, f); L.fv.draw(f, now / 1000);
  hud(f);
  if (L.endAt && now - L.endAt > 1100) { endFight(); return; }
  L.raf = requestAnimationFrame(loop);
}
function hud(f) {
  const hp = (s) => f.sides[s].line.reduce((a, u) => a + u.hp, 0);
  L.hp0 = L.hp0 || [Math.max(1, hp(0)), Math.max(1, hp(1))];
  const set = (id, v) => { const el = $(id); if (el) el.style.width = Math.max(0, Math.min(100, v * 100)) + '%'; };
  set('lg-hpa', hp(0) / L.hp0[0]); set('lg-hpb', hp(1) / L.hp0[1]);
  const t = $('lg-t'); if (t) t.textContent = `0:${String(Math.floor(f.t)).padStart(2, '0')}`;
  const na = $('lg-na'), nb = $('lg-nb'); if (na) na.textContent = `${f.sides[0].line.length} ships`; if (nb) nb.textContent = `${f.sides[1].line.length} ships${f.sides[1].od.left > 0 ? ' · Overdrive' : ''}`;
  const od = $('lg-od'), sub = $('lg-odsub'), s0 = f.sides[0].od;
  if (od) { od.disabled = !canOverdrive(f); od.classList.toggle('ready', canOverdrive(f)); od.classList.toggle('on', s0.left > 0); }
  if (sub) sub.textContent = s0.left > 0 ? `focus fire ${s0.left.toFixed(1)} s` : canOverdrive(f) ? 'ready: tap an enemy ship' : `charging ${Math.max(0, s0.next - f.t).toFixed(1)} s`;
  if (f.t > LFIGHT.suddenAt && f.phase === 'play') { const n = $('lg-fnote'); if (n && !n.dataset.sd) { n.dataset.sd = 1; n.textContent = 'Sudden death: every shot now hits twice as hard.'; } }
}
// the Overdrive button aims at their hardest hitter; a tap on an enemy ship aims at that one
function overdrive(target) {
  const f = L.f; if (!f) return;
  if (!target) { const best = f.sides[1].line.reduce((a, u) => (!a || u.atk / u.rate > a.atk / a.rate ? u : a), null); target = best ? best.id : 0; }
  if (command(f, { type: 'od', side: 0, target })) { drain(f, true); render0Tip(); }
}
function canvasTap(e) {
  const f = L.f, cv = $('lg-cv'); if (!f || !cv || !L.fv || !canOverdrive(f)) return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
  const id = L.fv.pick(x, y); if (id && f.sides[1].line.some(u => u.id === id)) overdrive(id);
}
function render0Tip() { const t = $('lg-tip'); if (t && tipNow() === null) t.remove(); }
function skip() {
  const f = L.f; if (!f || f.phase !== 'play') return;
  while (f.phase === 'play') { step(f, [true, true]); drain(f, false); }
}
function endFight() {
  cancelAnimationFrame(L.raf); sfx.setMood && sfx.setMood('calm');
  const f = L.f, run = L.run, g = L.ghost;
  L.res = { phase: f.phase, why: whyLine(f), t: f.t, lost: f.sides[0].lost, facts: fightFacts(f) };
  finishRound(run, { phase: f.phase, lost: f.sides[0].lost, ghost: g.name, who: g.who, ghostId: g.id, why: L.res.why, t: f.t });
  L.hp0 = null; L.sel = {}; L.info = '';
  if (!runOver(run)) L.ghost = ghostFor(run);
  save(); show('result');
}
function toDock() {
  if (runOver(L.run)) return runEnd();
  const p = oreParts(L.run); if (L.run.kept) p.push({ what: 'last round', n: L.run.kept }); if (p.length > 1) L.info = `Ore this round: ${p.map(x => x.what === 'base' ? x.n : `${x.n} from ${x.what}`).join(' + ')}.`;
  show('dock');
}
function runEnd() {
  const run = L.run, m = meta(), won = run.phase === 'won', first = m.runs === 0;
  if (!L.dev) {
    m.runs++; if (won) m.crowns++; m.best = Math.max(m.best, run.wins);
    for (const k of LMOTHER_KEYS) if (!m.opened.includes(k)) m.opened.push(k);
    saveMeta(m); keepGhost(run); kv.remove(SAVE);
  }
  L.endInfo = { ghostNote: `Your final fleet is saved as a ghost of round ${run.round} with ${run.wins} win${run.wins === 1 ? '' : 's'}: later runs on this game can meet it.`, unlock: first && !L.dev ? 'New: the Carrier and the Bulwark motherships are open.' : '' };
  show('end');
}

// ---------- entry points ----------
function begin(mother, seed) {
  L.dev = false; L.run = newRun(seed ?? ((Math.random() * 1e9) >>> 0), mother); L.sel = {}; L.info = ''; L.ghost = ghostFor(L.run);
  save(); show('dock');
}
export function leagueOpen() {
  setMode('league'); sfx.setMood && sfx.setMood('calm');
  const sv = leagueSave();
  if (sv) { L.run = sv; L.dev = false; L.sel = {}; L.ghost = ghostFor(sv); return show('dock'); }
  const m = meta();
  if (m.runs === 0) return begin('prospector', Q.get('seed') ? Number(Q.get('seed')) : undefined); // cold open: the first run starts in the dock at once
  show('start');
}
function leagueBack() { cancelAnimationFrame(L.raf); save(); L.view = ''; setMode('title'); A.leagueLabel(); }
function leagueLabel() {
  const b = $('league-go'); if (!b) return;
  const sv = leagueSave();
  b.innerHTML = sv ? `Ghost League <small>continue: round ${sv.round}, ${sv.wins} wins</small> <kbd data-kbd="league">G</kbd>` : `Ghost League <small class="lg-newtag">new</small> <kbd data-kbd="league">G</kbd>`;
}
// dev entry: ?league=1&dev=1&lat=<round> starts at a round with a bot-built line (never saved)
function devAt(round, style = 'smart') {
  const run = newRun(Number(Q.get('seed') || 5), Q.get('mother') || 'prospector');
  while (run.round < round) { botShop(run, style); finishRound(run, { phase: run.round % 3 ? 'won' : 'lost' }); }
  L.run = run; L.dev = true; L.sel = {}; L.ghost = ghostFor(run); setMode('league'); show('dock');
}

function onClick(e) {
  if (S.lgNoClick) return;
  const el = e.target.closest('button');
  if (!el && L.view === 'dock' && L.run && L.run.pick) { const m = document.querySelector('.lg-pickbox .lg-panel'); if (m) { m.classList.remove('lg-pulse'); void m.offsetWidth; m.classList.add('lg-pulse'); } sfx.play('nope'); return; }
  if (!el || el.disabled) return;
  sfx.unlock && sfx.unlock();
  if (L.view === 'start') {
    if (el.dataset.mother) begin(el.dataset.mother);
    else if (el.id === 'lg-guide') { const m = meta(); m.guide = !m.guide; saveMeta(m); render(); }
    else if (el.id === 'lg-back') leagueBack();
    return;
  }
  if (L.view === 'dock') return dockTap(el);
  if (L.view === 'fight') {
    if (el.id === 'lg-od') overdrive();
    else if (el.id === 'lg-speed') { L.speed = L.speed === 1 ? 2 : L.speed === 2 ? 4 : 1; kv.set('deepline.league.speed', L.speed); el.textContent = `Speed x${L.speed}`; }
    else if (el.id === 'lg-skip') skip();
    else if (el.id === 'lg-tipoff') { const m = meta(); m.guide = false; saveMeta(m); const t = $('lg-tip'); if (t) t.remove(); }
    return;
  }
  if (L.view === 'result' && el.id === 'lg-next') return toDock();
  if (L.view === 'end') { if (el.id === 'lg-again') { L.view = 'start'; show('start'); } else if (el.id === 'lg-back') leagueBack(); }
}
function leagueKey(e, k) {
  if (k === 'escape' && L.scout) { L.scout = false; return render(); }
  if (k === 'escape') { if (L.view === 'fight') return; if (L.sel && (L.sel.dock != null || L.sel.line != null || L.sel.sys != null)) { L.sel = {}; return render(); } return leagueBack(); }
  const click = (id) => { const b = $(id); if (b && !b.disabled) { e.preventDefault(); b.click(); } };
  if (L.view === 'start') { const n = [1, 2, 3].find(i => k === String(i)); if (n) click2(`[data-mother="${LMOTHER_KEYS[n - 1]}"]`); return; }
  if (L.view === 'dock') {
    if (L.run.pick) { if (k === '1' || k === '2') click2(`[data-pick="${+k - 1}"]`); return; }
    if (k === 'enter') click('lg-fight'); else if (k === 'r') click('lg-reroll'); else if (k === 'f') click('lg-freeze'); else if (k === 's') click('lg-sell');
    return;
  }
  if (L.view === 'fight') { if (k === ' ' || k === 'o') { e.preventDefault(); overdrive(); } else if (k === 'x') click('lg-speed'); else if (k === 'enter') click('lg-skip'); return; }
  if (L.view === 'result') { if (k === 'enter' || k === ' ') { e.preventDefault(); toDock(); } return; }
  if (L.view === 'end' && k === 'enter') click('lg-again');
}
const click2 = (sel) => { const b = document.querySelector(sel); if (b && !b.disabled) b.click(); };

function wire() {
  const el = root(); if (!el || el.dataset.wired) return; el.dataset.wired = 1;
  el.addEventListener('click', onClick);
  el.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove, { passive: false });
  addEventListener('pointerup', onUp);
  addEventListener('resize', () => { if (L.view === 'fight' && L.fv) L.fv.resize(); });
  const go = $('league-go'); if (go) go.addEventListener('click', () => leagueOpen());
  leagueLabel();
}
wire();

// test hooks (tools/dl.py and tests/test_league.py)
window.__dlLeague = {
  open: () => leagueOpen(), view: () => L.view, run: () => L.run && JSON.parse(JSON.stringify(L.run)), ghost: () => L.ghost && { name: L.ghost.name, who: L.ghost.who, round: L.ghost.round, wins: L.ghost.wins, n: L.ghost.fleet.line.length },
  cmd: (c) => { const ok = leagueCmd(L.run, c); if (ok) save(); render(); return ok; }, bot: (style = 'smart') => { botShop(L.run, style); save(); render(); },
  fight: () => fight(), skip: () => skip(), od: () => overdrive(), next: () => toDock(), speed: (x) => { L.speed = x; },
  fightState: () => L.f && { t: L.f.t, phase: L.f.phase, od: { ...L.f.sides[0].od }, enemies: L.f.sides[1].line.map((u, i) => ({ i, id: u.id, name: u.name, hp: u.hp, atk: u.atk })), a: L.f.sides[0].line.length, b: L.f.sides[1].line.length, hash: hash(L.f) },
  dev: (round, style) => devAt(round, style), begin: (m, seed) => begin(m, seed), meta: () => meta(), tip: () => L.tip && L.tip.id, back: () => leagueBack(),
  replay: () => L.f && hash(runFight(L.f.fleets[0], L.f.fleets[1], L.f.seed, L.f.log.filter(x => x.side === 0))),
  tapEnemy: (i = 0) => { const line = L.f ? L.f.sides[1].line : [], u = typeof i === 'string' ? line.find(x => x.name.toLowerCase().includes(i.toLowerCase())) : line[i]; if (u) overdrive(u.id); return u ? u.name : null; },
};
Object.assign(A, { leagueOpen, leagueKey, leagueLabel, leagueDev: devAt });
