// Game shell: screens, input, HUD, fixed-step loop, and the test hooks (window.__dl).
import { buildCost, createDuel, step, command, summary, hash, mergeOptions, spawnHive, DT, shipOf } from './sim/duel.js';
import { stanceOf } from './sim/stance.js';
import { stanceSvg } from './render/stanceicons.js';
import { TELEGRAPH, UNITS, OVERDRIVE, CARDS, TRAITS, ACT, NODE_TYPES, SHOP, sectorLevel, SHIP_PARTS, AI_WISHES, MARK, FORMATIONS, FORMATION_KEYS, STANCES, STANCE_KEYS, ELITES, OUTPOST, HEAT, MUTATORS, FIELD_UPGRADES, MOTHERSHIPS, MOTHERSHIP_KEYS, COMBAT_KINDS, SMELTER } from './sim/data.js';
import { RANKS, newPilot, migratePilot, rankOf, nextRank, sectorXp, lostXp, addXp, heatAvailable, heatWon, xpFactor } from './sim/pilot.js';
import { newRun, chooseNode, duelSetup, finishDuel, pickCard, hangarMerge, hangarBuild, hangarMergeOptions, leaveHangar, availableNodes, currentNode, pressure, totalJumps, migrateRun, cleanGhost, ghostFor, hangarUpgrade, partCost, hangarAuto, suggestCard, buyCard, buyCrystal, cardPrice, currentEvent, eventChoose, eventCanPay, answerWish, wishCost, wishAffordable, aiLevel, outpostNet, outpostFlow, setOutpost, motherOf, hangarBuildCost, hangarSmelt } from './sim/run.js';
import { makeAudio } from './audio.js';
import { kv, loadKv } from './kv.js';
import { devPresets, devRun } from './ui/dev.js';
import { smartBot, passiveBot, rushBot, idleBot, boostBot } from './sim/bot.js';
import { makeRenderer } from './render/renderer.js';
import { makeFx } from './render/fx.js';
import { spriteDataUrl } from './render/sprites.js';
import { currentObjective, OBJECTIVES, touchText } from './ui/tutorial.js';
import { duelApi, makeLockstep } from './ui/versus.js';
import { planetUrl, drawRoutes, cardArt, hangarShip, fleetPicture } from './ui/look.js';
import { nodeCard } from './ui/nodecard.js';
import { toGame, mergeOptions as vsMergeOptions } from './sim/versus.js';
import { mapHtml, inventoryHtml, versusMapHtml, helpHtml } from './ui/overlays.js';
import { is, cap, keyOf, setOverrides, getOverrides, setBinding, KEYS, helpRows } from './ui/keys.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
// Change the page only when the text really changed (rewriting the HUD 12 times a second made it flicker).
const put = (id, html, prop = 'innerHTML') => { const el = $(id); if (el && el[prop] !== String(html)) el[prop] = html; };
const BOTS = { smart: smartBot, passive: passiveBot, rush: rushBot, idle: idleBot, boost: boostBot };
const screen = $('screen'), R = makeRenderer(screen), sfx = makeAudio();

let hold = Q.get('hold') === '1';
let sim, fx, ui, bot = null, mode = 'title', acc = 0, freeze = 0, last = 0, wall = 0, speed = 1;
const perf = { frames: 0, ms: 0, worst: 0, sim: 0, hud: 0, draw: 0, log: [] }; // log: per frame [gap, work, sim, hud, draw] ms, when window.__dlPerfLog is on

let run = null;
const SAVE = 'deepline.save';
// Pilot rank across runs (PER-298): xp is kept in its own key, so it survives a lost or won run.
const PILOT = 'deepline.pilot';
let pilot = newPilot(), heatSel = 0, mutSel = '';
function loadPilot() { try { pilot = migratePilot(JSON.parse(kv.get(PILOT) || 'null')); } catch (e) { pilot = newPilot(); } }
function savePilot() { try { kv.set(PILOT, JSON.stringify(pilot)); } catch (e) { /* private mode */ } }
function pilotHtml() {
  const r = rankOf(pilot.xp), nx = nextRank(pilot.xp);
  put('pilot-rank', r.name, 'textContent');
  put('pilot-xp', nx ? `${pilot.xp} / ${nx.xp} xp` : `${pilot.xp} xp · top rank`, 'textContent');
  $('pilot-bar').style.width = (nx ? (pilot.xp - r.xp) / (nx.xp - r.xp) * 100 : 100) + '%';
  put('pilot-next', nx ? `Next: ${nx.name} unlocks ${nx.unlock.charAt(0).toLowerCase() + nx.unlock.slice(1)}` : 'You have unlocked everything. Rank never makes the ship stronger, only gives more ways to play.', 'textContent');
  const avail = heatAvailable(pilot, HEAT.length); if (heatSel > avail) heatSel = avail;
  const h = $('hard'); h.hidden = avail < 1; h.classList.toggle('on', heatSel > 0);
  h.textContent = heatSel > 0 ? `${HEAT[heatSel].name}: ${HEAT[heatSel].text} Pilot xp x${xpFactor({ heat: heatSel, mutator: mutSel })}.` : `Harder run: off (${avail} step${avail === 1 ? '' : 's'} open)`;
  const mu = $('mut'); mu.hidden = heatSel < 1; if (heatSel < 1) mutSel = '';
  mu.classList.toggle('on', !!mutSel); mu.textContent = mutSel ? `Handicap: ${MUTATORS[mutSel].name}. ${MUTATORS[mutSel].text}` : 'Handicap: none (pick one for more xp)';
}
// A dev run (dev mode) is never saved over the real run.
// Phones have no keys: the tutorial says Tap instead of Press (PER-302).
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function save() { if (!run || run.dev) return; try { if (run.phase === 'won' || run.phase === 'lost') kv.remove(SAVE); else kv.set(SAVE, JSON.stringify(run)); } catch (e) { /* private mode */ } }
function loadSave() { try { const r = JSON.parse(kv.get(SAVE) || 'null'); return migrateRun(r); } catch (e) { return null; } }

// A duel from the title screen demo (plain level 1) or from the run (level object, fleet and cards).
function newGame(seed, withBot, setup) {
  sim = setup ? createDuel(setup.level, setup.seed, setup.opts) : createDuel(1, seed); fx = makeFx();
  ui = { done: new Set(), seen: new Set(), orders: 0, overdrives: 0, waveClearedAt: 0, waveSeen: 0, lastHud: 0, shownObjective: '', ended: false };
  bot = withBot ? (BOTS[withBot] || smartBot)() : null;
  acc = 0;
}

function setMode(m) {
  if (m !== 'play' && m !== 'versus') ovHide();
  mode = m; document.body.dataset.mode = m === 'versus' ? 'play' : m; document.body.classList.toggle('vs', m === 'versus');
  if (m !== 'play' && m !== 'paused') sfx.setMood('calm');
  for (const el of document.querySelectorAll('[data-screen]')) el.hidden = el.dataset.screen !== m;
}

// ---------- the run: title -> map -> duel -> hangar -> map ... -> boss ----------
// Ghost fleets (PER-295): at the end of a run the final fleet goes to the server; a new run asks for another player's fleet.
const hasApi = () => kv.where === 'server' || !!window.DEEPLINE_VERSION; // the released app has api/ghost; the dev server does not
function pid() { let p = kv.get('deepline.pid'); if (!p) { p = Array.from({ length: 12 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[(Math.random() * 31) | 0]).join(''); kv.set('deepline.pid', p); } return p; }
async function fetchGhost() {
  if (!hasApi() || Q.get('ghost') === 'off') return null;
  try { const r = await fetch('api/ghost?pid=' + pid(), { cache: 'no-store' }); const j = await r.json(); return cleanGhost(j.ghost); } catch (e) { return null; }
}
function sendGhost() {
  if (!hasApi() || run.dev || run.ghostSent || Q.get('bot')) return;
  const f = run.fleet; if (!COMBAT_KINDS.some(k => f[k] > 0)) return;
  run.ghostSent = true; save();
  fetch('api/ghost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid: pid(), name: rankOf(pilot.xp).name, rank: rankOf(pilot.xp).rank, jump: run.jump, won: run.phase === 'won', fleet: f }) }).catch(() => {});
}
// A new run first asks for the mothership (PER-339), unless the address names one (?mother=bulwark) or the game starts at once (?play=1).
let shipMode = 'full';
const NAMES = { fighter: 'Fighter', swarmling: 'Swarm x3', dart: 'Dart', anvil: 'Anvil', longbow: 'Longbow', mender: 'Mender', raider: 'Raider', hook: 'Hook', heavy: 'Mk II', elite: 'Mk III', miner: 'Miner' };
// Motherships past the first four open with pilot rank (MOTHERSHIPS.rank). A named mothership in the address (?mother=, tests) and dev mode skip the lock.
const rankNow = () => rankOf(pilot.xp).rank;
const shipOpen = (id) => !(MOTHERSHIPS[id].rank > rankNow()) || Q.get('dev') === '1' || !!Q.get('mother') || dev;
const lastMother = () => { const m = kv.get('deepline.mother'); return MOTHERSHIPS[m] && shipOpen(m) ? m : 'prospector'; };
function chooseShip(runMode) {
  shipMode = runMode || Q.get('mode') || 'full';
  const last = lastMother();
  $('ms-sub').textContent = shipMode === 'quick' ? 'Quick run · 3 sectors' : 'Full run';
  $('ms-list').innerHTML = MOTHERSHIP_KEYS.map((id, i) => { const M = MOTHERSHIPS[id];
    const open = shipOpen(id), rk = RANKS.find(r => r.rank === M.rank);
    return `<button class="ms ${id === last ? 'last' : ''} ${open ? '' : 'locked'}" data-ms="${id}" ${open ? '' : 'data-locked="1" title="Locked until you reach this pilot rank"'}><span class="art"><img src="${spriteDataUrl(M.look, 2)}" alt=""></span><b>${M.name}</b><span class="msrule">${M.rule}</span><span class="weak">Weak: ${M.weak}</span>`
      + `<span class="roster">${['miner', ...M.ships].map(k => `<img src="${spriteDataUrl(k, 2)}" alt="" title="${NAMES[k]}">`).join('')}</span><span class="tag">${!open ? `Locked · pilot rank ${M.rank}${rk ? ' (' + rk.name + ')' : ''}` : id === last ? 'Last flown · ' + cap('launch') : ''}</span><kbd>${cap('ms' + (i + 1))}</kbd></button>`; }).join('');
  for (const b of document.querySelectorAll('[data-ms]')) b.onclick = () => { if (shipOpen(b.dataset.ms)) start(false, shipMode, b.dataset.ms); else { sfx.play('nope'); nudge(null, b); toast(`Reach pilot rank ${MOTHERSHIPS[b.dataset.ms].rank} to fly the ${MOTHERSHIPS[b.dataset.ms].name}`, 'warn'); } };
  setMode('ships');
}
// "New run" after a run: the same mothership again, no choice screen (one click; the title screen has the choice)
function again() { start(false, undefined, (run && run.mother) || lastMother()); }
function start(resume, runMode, mother) {
  if (!resume && !mother && !Q.get('mother') && Q.get('play') !== '1') { chooseShip(runMode); return; }
  mother = mother || Q.get('mother') || lastMother();
  if (MOTHERSHIPS[mother]) kv.set('deepline.mother', mother);
  const seed = Number(Q.get('seed') || ((Math.random() * 1e6) | 0));
  const rank = rankOf(pilot.xp).rank, m = runMode || Q.get('mode') || 'full';
  run = resume ? loadSave() : newRun(seed, rank, heatSel, mutSel, m, mother);
  if (!run) run = newRun(seed, rank, heatSel, mutSel, m, mother);
  if (!('ghost' in run)) {
    run.ghost = Q.get('fakeghost') ? cleanGhost({ name: 'Test pilot', rank: 1, fleet: { fighter: 4, heavy: 1, elite: 0 } }) : null;
    if (!run.ghost && !Q.get('fakeghost')) { const mine = run; fetchGhost().then(g => { if (g && run === mine && !mine.ghost) { mine.ghost = g; save(); } }); }
  }
  save(); enter();
}
function enter() {
  if (run.phase === 'map') {
    if (Q.get('play') === '1' && Q.get('map') !== '1' && run.jump === 0) chooseNode(run, ['quiet', 'rich', 'nest'].map(t => availableNodes(run).find(n => n.trait === t && n.type === 'fight')).find(Boolean).id);
    else { renderMap(); setMode('map'); return; }
  }
  if (run.phase === 'event') { renderEvent(); setMode('event'); return; }
  if (run.phase === 'duel') { save(); startDuel(); }
  else if (run.phase === 'hangar') { renderHangar(); setMode('hangar'); }
  else if (run.phase === 'won') { runEnd(true); }
  else if (run.phase === 'lost') { runEnd(false); }
}
let retrySnap = null; // PER-317: the run as it was when the duel began, for "Retry this sector"
function startDuel() {
  retrySnap = run.dev ? null : JSON.stringify(run);
  newGame(0, Q.get('bot'), duelSetup(run));
  setMode('play');
}
function duelEnd() {
  if (ui.ended) return; ui.ended = true;
  const won = sim.phase === 'won', m = summary(sim), st = m.stats;
  const cpm = Math.round(sim.log.length / Math.max(1, m.t / 60));
  logRun({ at: new Date().toISOString(), sector: currentNode(run).name, jump: run.jump + 1, seed: sim.seed, won, t: m.t, cpm, stats: st, cmds: countCmds(sim.log) });
  ui.last = { won, t: m.t, st, cpm, name: currentNode(run).name };
  const node = currentNode(run), xp = run.dev ? 0 : won ? sectorXp(run, node) : lostXp(run);
  finishDuel(run, sim);
  if (xp) {
    const r = addXp(pilot, xp); run.xpGained = (run.xpGained || 0) + xp; if (r.rankUp) run.rankUp = r.rankUp.rank;
    if (run.phase === 'won' || run.phase === 'lost') { pilot.runs++; if (run.phase === 'won') { pilot.wins++; run.heatOpened = heatWon(pilot, run, HEAT.length); } }
    savePilot();
  }
  save(); enter();
}
const chips = (ids) => ids.map(id => { const c = CARDS.find(x => x.id === id); return `<i class="${c.rarity}" title="${c.text}">${c.name}</i>`; }).join('');
function nodeLabel(n) {
  const t = TRAITS[n.trait] || {};
  if (n.boss) return 'Act boss';
  if (n.type === 'fight') return t.label;
  if (n.type === 'elite') return 'Elite · ' + t.label;
  return NODE_TYPES[n.type].label;
}
let touchPointer = false; // set by the last pointer on the screen (PER-349)
function nodeSheet() { let e = document.getElementById('node-sheet'); if (!e) { e = document.createElement('div'); e.id = 'node-sheet'; e.className = 'ncard'; e.hidden = true; document.body.appendChild(e); } return e; }
function unpeek() { for (const o of document.querySelectorAll('.node.peek')) o.classList.remove('peek'); const e = document.getElementById('node-sheet'); if (e) e.hidden = true; }
document.addEventListener('pointerdown', (e) => { touchPointer = e.pointerType === 'touch'; if (!e.target.closest('.node')) unpeek(); }, true);
function renderMap() {
  const jump = run.jump, avail = availableNodes(run).map(n => n.id), boss = run.map.length - 1;
  const visited = run.history.map(h => h.node);
  $('map-sub').textContent = `${run.mode === 'quick' ? 'Quick run' : 'Act 1'} · jump ${jump + 1} of ${totalJumps(run)}`;
  $('map-title').textContent = jump >= boss ? 'The hive heart is waiting' : 'Choose the next stop';
  const pr = pressure(run); $('pressure-bar').style.width = Math.max(4, pr) + '%'; $('pressure-n').textContent = pr + ' %'; $('map').style.setProperty('--pr', pr);
  $('map').innerHTML = `<div id="map-you"><img src="${spriteDataUrl(motherOf(run).look, 2)}" alt=""><span>Your fleet</span></div>` + run.map.map((col, c) => {
    const cls = c < jump ? 'taken' : c === jump ? 'now' : '';
    return `<div class="mcol ${cls}"><div class="lbl">${c === boss ? 'Boss' : 'Sector ' + (c + 1)}${c < jump ? (col.some(n => visited.includes(n.id) && (n.type === 'fight' || n.type === 'elite')) ? ' · your outpost' : ' · passed') : ''}</div>` + col.map(n => {
      const t = TRAITS[n.trait] || {}, won = visited.includes(n.id), type = n.boss ? 'boss' : n.type || 'fight', fightish = type === 'fight' || type === 'elite';
      const d = nodeCard(n, type, nodeLabel(n), ghostFor(run, n) ? `<br>Ghost fleet of ${run.ghost.name} guards it.` : '');
      const pic = won ? 'won' : n.boss ? 'boss' : fightish && type === 'fight' ? n.trait : type;
      return `<button class="node ${type} ${fightish ? n.trait || '' : ''} ${won ? 'visited' : ''}" data-node="${n.id}" data-to="${(n.links || []).join(' ')}" ${avail.includes(n.id) ? '' : 'disabled'}><img class="pl" src="${planetUrl(pic, c === jump ? 9 : 7)}" alt=""><b>${n.name}</b><span class="tag">${nodeLabel(n)}</span><small class="ncard">${d}</small>${avail.includes(n.id) ? `<kbd>${cap('node' + (avail.indexOf(n.id) + 1))}</kbd>` : ''}</button>`;
    }).join('') + '</div>';
  }).join('');
  requestAnimationFrame(() => { const cur = $('map').querySelector('.mcol.now'); if (cur && $('map').scrollWidth > $('map').clientWidth) $('map').scrollLeft = Math.max(0, cur.offsetLeft - 8); drawRoutes($('map')); });
  // PER-349: on touch the first tap on a sector shows its detail card (a sheet at the bottom of the screen), the second tap jumps; mouse and keys jump at once
  unpeek();
  for (const b of document.querySelectorAll('[data-node]')) {
    b.onmouseenter = b.onfocus = () => { if (touchPointer) return; const sh = nodeSheet(), r = b.getBoundingClientRect(); sh.innerHTML = b.querySelector('small.ncard').innerHTML; sh.className = 'ncard float'; sh.hidden = false; const w = sh.offsetWidth, h = sh.offsetHeight; sh.style.left = Math.max(8, r.right + 10 + w > innerWidth ? r.left - w - 10 : r.right + 10) + 'px'; sh.style.top = Math.max(8, Math.min(r.top, innerHeight - h - 8)) + 'px'; };
    b.onmouseleave = b.onblur = () => { if (!touchPointer) nodeSheet().hidden = true; };
  }
  for (const b of document.querySelectorAll('[data-node]')) b.onclick = () => {
    if (touchPointer && !b.classList.contains('peek')) { unpeek(); b.classList.add('peek'); const sh = nodeSheet(); sh.className = 'ncard'; sh.style.left = sh.style.top = ''; sh.innerHTML = b.querySelector('small.ncard').innerHTML; sh.hidden = false; return; }
    unpeek(); nodeSheet().hidden = true;
    if (chooseNode(run, b.dataset.node)) { sfx.play('jump'); save(); enter(); }
  };
  const net = outpostNet(run);
  $('net-line').textContent = net.length ? `Outpost network: ${net.length} outpost${net.length === 1 ? '' : 's'}, ${Math.max(0, net.length - 1)} link${net.length === 2 ? '' : 's'}, ${outpostFlow(run).toFixed(1)} ore per second in every duel` : 'Take a sector and it becomes an outpost that sends you ore.';
  $('net').innerHTML = net.map((o, i) => `${i ? '<i class="nlink"></i>' : ''}<span class="nd">${o.name}<small>${OUTPOST[o.type].name} · ${o.flow.toFixed(1)}/s</small></span>`).join('');
  $('map-cards').innerHTML = (run.cards.length ? '<span class="lbl" style="width:100%;text-align:center">Your cards</span>' : '') + chips(run.cards);
}
// Autopilot switch: a big ON / OFF state (PER-314), also on the phone button
function autoState(m) {
  const v = Object.values(m.auto), all = v.every(Boolean), any = v.some(Boolean), t = all ? 'ON' : any ? 'PART' : 'OFF';
  put('auto-b', 'Auto ' + t, 'textContent'); put('auto-s', all ? 'autopilot is on' : any ? 'some parts on' : 'tap to turn on', 'textContent'); put('auto-state', t, 'textContent');
  $('b-auto').classList.toggle('on', any); $('b-auto').classList.toggle('full', all); $('auto-state').classList.toggle('on', any);
}
function hangarStep(n) {
  n = Math.max(1, Math.min(3, n));
  document.querySelector('.hangar').dataset.step = n;
  for (const b of document.querySelectorAll('[data-hgstep]')) { b.classList.toggle('on', +b.dataset.hgstep === n); b.classList.toggle('todo', +b.dataset.hgstep === 3 && !run.offerPicked); }
  return n;
}
function renderHangar() {
  const l = ui.last || { st: { kills: 0, lost: 0, ore: 0 }, t: 0, name: '' };
  $('hg-sub').textContent = run.hangarNote ? `${run.hangarNote} · jump ${run.jump} of ${totalJumps(run)}` : `${l.name} clear · jump ${run.jump} of ${totalJumps(run)}`;
  const stop = !!run.hangarNote && !run.hangarNote.startsWith('Elite');
  $('hg-stats').innerHTML = stop ? '' : [['Time', fmt(l.t)], ['Hive kills', l.st.kills], ['Ships lost', l.st.lost], ['Salvage', '+' + (run.salvage || 0) + ' ore']].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  hangarRefresh(); hangarStep(1);
  $('rewards').className = run.offer.length === 4 ? 'four' : '';
  renderRewards();
}
function renderRewards() {
  const shop = !!run.shop;
  $('rewards').innerHTML = run.offer.map((id, i) => { const r = CARDS.find(c => c.id === id), sold = shop && (run.sold || []).includes(id); return `<button class="card ${r.rarity} ${sold ? 'sold' : ''}" data-r="${i}">${cardArt(id)}<b>${r.name}</b><span>${r.text}</span><small>${r.rarity.charAt(0).toUpperCase() + r.rarity.slice(1)}${shop ? ` · ${sold ? 'bought' : cardPrice(id) + ' ore'}` : ''}</small><kbd>${cap('card' + (i + 1))}</kbd></button>`; }).join('')
    + (shop ? `<button class="act" id="shop-crystal"><b>Crystal</b><small>${SHOP.crystal} ore · up to ${SHOP.crystalMax} here</small></button>` : '')
    + (!run.offer.length ? '<p class="hg-explain">No card here. Spend your ore on ships and parts, then fly on.</p>' : '');
  for (const b of document.querySelectorAll('[data-r]')) b.onclick = () => chooseReward(+b.dataset.r);
  const cb = $('shop-crystal'); if (cb) cb.onclick = () => { if (buyCrystal(run)) { sfx.play('upgrade'); hangarRefresh(); renderRewards(); save(); } else { sfx.play('nope'); nudge(null, cb); } };
  syncReward();
}
// events: a short story with a choice and a price
function renderEvent() {
  const e = currentEvent(run);
  $('ev-sub').textContent = `Event · jump ${run.jump} of ${totalJumps(run)}`; $('ev-title').textContent = e.name; $('ev-text').textContent = e.text;
  $('ev-choices').innerHTML = e.choices.map((c, i) => `<button class="act ev-choice ${eventCanPay(run, c) ? '' : 'off'}" data-ev="${i}"><b>${c.label}</b><small>${c.text}</small><kbd>${i + 1}</kbd></button>`).join('');
  $('ev-have').textContent = `You have ${run.ore} ore, ${run.crystal} crystal, ${run.fleet.fighter} Mk I and ${run.fleet.heavy} Mk II.`;
  for (const b of document.querySelectorAll('[data-ev]')) b.onclick = () => eventPick(+b.dataset.ev);
}
function eventPick(i) {
  if (eventChoose(run, i)) { sfx.play('upgrade'); save(); enter(); } else { sfx.play('nope'); nudge(null, document.querySelector(`[data-ev="${i}"]`)); }
}
for (const b of document.querySelectorAll('[data-hgstep]')) b.onclick = () => hangarStep(+b.dataset.hgstep);
$('hg-next').onclick = () => hangarStep(+document.querySelector('.hangar').dataset.step + 1);
function hangarRefresh() {
  const f = run.fleet, mo = hangarMergeOptions(run);
  $('hg-fleet').innerHTML = COMBAT_KINDS.filter(k => ['fighter', 'heavy', 'elite'].includes(k) || f[k] > 0 || motherOf(run).ships.includes(k)).map(k => `<div class="mk ${k}"><img src="${spriteDataUrl(k, 3)}" alt=""><b>${f[k] || 0}</b><span>${MARK[k] || NAMES[k]}</span></div>`).join('');
  $('hg-res').innerHTML = `<div><b style="color:var(--ore)">${run.ore} ore</b><span>pays for ships and upgrades</span></div><div><b style="color:var(--gold)">${run.crystal} crystal</b><span>${motherOf(run).alloy ? 'for Hooks and other specials' : 'needed to merge into Mk III'}</span></div>`
    + (motherOf(run).alloy ? `<div><b style="color:#9fd3ff">${run.alloy || 0} alloy</b><span>Mk III costs ${SMELTER.mk3}, parts are paid in alloy</span></div><button class="smelt" id="hg-smelt" title="The Smelter: ${SMELTER.ore} ore make 1 alloy">Smelter: ${SMELTER.batch * SMELTER.ore} ore to ${SMELTER.batch} alloy</button>` : '');
  if ($('hg-smelt')) { $('hg-smelt').classList.toggle('off', run.ore < SMELTER.batch * SMELTER.ore); $('hg-smelt').onclick = () => { if (hangarSmelt(run)) { sfx.play('upgrade'); hangarRefresh(); save(); } else { sfx.play('nope'); nudge('hg-smelt'); } }; }
  if (!$('hg-ship').firstChild) $('hg-ship').innerHTML = hangarShip();
  $('hg-parts').innerHTML = Object.entries(SHIP_PARTS).map(([id, P]) => {
    const l = run.ship[id] || 0, c = partCost(run, id);
    const pips = P.mods.map((_, i) => `<i class="${i <= l ? 'on' : ''}"></i>`).join('');
    return `<button class="part ${c === null ? 'max' : run.ore < c ? 'off' : ''}" data-part="${id}"><small>${P.name}</small><span class="pips">${pips}</span><b>${P.text[l]}</b>` +
      `<em>${c === null ? 'Top level' : `Next: ${P.text[l + 1]} · ${c} ore`}</em></button>`;
  }).join('');
  for (const b of document.querySelectorAll('[data-part]')) b.onclick = () => { if (hangarUpgrade(run, b.dataset.part)) { sfx.play('upgrade'); hangarRefresh(); save(); } else { sfx.play('nope'); nudge(null, b); } };
  const net = outpostNet(run);
  $('hg-net-flow').textContent = `${outpostFlow(run).toFixed(1)} ore per second in every duel`;
  $('hg-net').innerHTML = net.map(o => `<div class="ob"><span>${o.name}<small> ${o.links} link${o.links === 1 ? '' : 's'} · ${o.flow.toFixed(1)}/s</small></span>` + ['drill', 'relay'].map(t => `<button class="${o.type === t ? 'on' : ''}" data-ob="${o.id}:${t}" title="${OUTPOST[t].text}">${OUTPOST[t].name}</button>`).join('') + '</div>').join('');
  for (const b of document.querySelectorAll('[data-ob]')) b.onclick = () => { const [id, t] = b.dataset.ob.split(':'); if (setOutpost(run, id, t)) { sfx.play('upgrade'); hangarRefresh(); save(); } };
  $('hg-merge').classList.toggle('off', !mo.length);
  $('hg-merge-what').textContent = mo.length ? (mo[mo.length - 1].to === 'elite' ? (motherOf(run).alloy ? `2 Mk II and ${SMELTER.mk3} alloy into a Mk III` : '2 Mk II and 1 crystal into a Mk III') : mo[mo.length - 1].to === 'fighter' ? '3 Swarmlings into a Mk I' : '2 Mk I into a Mk II') : 'need 2 of a kind';
  const bc = hangarBuildCost(run); put('hg-build-name', NAMES[motherOf(run).main], 'textContent');
  $('hg-ore').textContent = `${bc} ore`;
  $('hg-build').classList.toggle('off', run.ore < bc);
}
const costText = (c) => [c.ore && c.ore + ' ore', c.crystal && c.crystal + ' crystal'].filter(Boolean).join(' + ');
function renderWish() {
  const w = run.wish && AI_WISHES.find(x => x.id === run.wish), box = $('hg-wish');
  if (box.parentElement !== document.body) document.body.appendChild(box); // PER-317: a dialog over the hangar, outside its clipped panel
  box.hidden = !w;
  if (!w) return;
  $('wish-title').textContent = `Message from your AI chip · ${w.name}`;
  $('wish-say').textContent = `“${w.say}”`;
  const y = wishCost(run, w.id), d = wishCost(run, w.id, true);
  $('wish-yes').innerHTML = `<b>Give ${costText(y)}</b><small>${w.yesText}</small>`; $('wish-yes').classList.toggle('off', !wishAffordable(run));
  $('wish-deal').innerHTML = `<b>Offer ${costText(d)}</b><small>${w.dealText}</small>`; $('wish-deal').classList.toggle('off', !wishAffordable(run, true));
}
function wishAnswer(c) {
  const text = { yes: 'Your AI is pleased and works for you.', deal: '“Fine.” It takes the smaller deal.', no: 'The AI sulks and works 25 % slower for 2 sectors.' }[c];
  if (answerWish(run, c)) { sfx.play(c === 'no' ? 'nope' : 'upgrade'); toast(text); hangarRefresh(); renderWish(); syncReward(); save(); } else { sfx.play('nope'); nudge(c === 'yes' ? 'wish-yes' : 'wish-deal'); }
}
$('wish-yes').onclick = () => wishAnswer('yes'); $('wish-deal').onclick = () => wishAnswer('deal'); $('wish-no').onclick = () => wishAnswer('no');
function syncReward() {
  renderWish();
  $('hg-go').disabled = !run.offerPicked || !!run.wish;
  { const lab = !run.offerPicked ? 'Pick a card' : run.wish ? 'Answer your AI first' : 'Next sector', b = $('hg-go');
    if (b.dataset.lab !== lab) { b.dataset.lab = lab; b.innerHTML = lab === 'Next sector' ? lab + ' <kbd data-kbd="next"></kbd>' : lab; fillCaps(); } }
  $('hg-pick').textContent = run.shop ? 'Trade post: buy cards for ore (as many as you can pay)' : !run.offer.length ? 'Your fleet is ready' : run.offerPicked ? (run.wish ? 'Card chosen. Your AI is waiting for an answer.' : 'Card chosen. Your fleet is ready.') : 'Choose one card for the rest of the run';
  $('map-cards2').innerHTML = chips(run.cards);
  $('rewards').closest('.sec').classList.toggle('done', !!run.offerPicked);
  if (!run.shop) for (const b of document.querySelectorAll('[data-r]')) { b.disabled = run.offerPicked; b.style.pointerEvents = run.offerPicked ? 'none' : ''; if (run.offerPicked) b.style.opacity = b.classList.contains('picked') ? 1 : 0.35; }
  else for (const b of document.querySelectorAll('[data-r]')) { const id = run.offer[+b.dataset.r], sold = run.sold.includes(id); b.classList.toggle('off', !sold && run.ore < cardPrice(id)); b.style.opacity = sold ? 0.4 : ''; }
}
function chooseReward(i) {
  if (run.shop) { const b = document.querySelector(`[data-r="${i}"]`); if (buyCard(run, i)) { sfx.play('card'); hangarRefresh(); renderRewards(); save(); } else { sfx.play('nope'); nudge(null, b); } return; }
  if (!pickCard(run, i)) return;
  sfx.play('card');
  for (const b of document.querySelectorAll('[data-r]')) b.classList.toggle('picked', +b.dataset.r === i);
  syncReward(); hangarStep(3); save();
  try { const a = JSON.parse(kv.get('deepline.runs') || '[]'); if (a.length) { a[a.length - 1].reward = CARDS.find(c => c.id === run.cards[run.cards.length - 1]).name; kv.set('deepline.runs', JSON.stringify(a)); } } catch (e) { /* ignore */ }
}
function hangarAct(what) {
  let ok = what === 'merge' ? hangarMerge(run) : what === 'build' ? hangarBuild(run) : false;
  if (what === 'auto') { ok = hangarAuto(run); if (ok && !run.offerPicked && !run.shop) chooseReward(suggestCard(run)); if (ok) { renderHangar(); sfx.play('upgrade'); save(); } return; }
  if (ok) { sfx.play(what === 'merge' ? 'merge' : 'launch'); hangarRefresh(); save(); } else { sfx.play('nope'); nudge(what === 'merge' ? 'hg-merge' : 'hg-build'); }
}
function leave() { if (leaveHangar(run)) { save(); enter(); } }
function runEnd(won) {
  sendGhost();
  const s = run.stats, box = won ? $('won-stats') : $('lost-stats');
  const last = run.history[run.history.length - 1];
  $(won ? 'won-fleet' : 'lost-fleet').innerHTML = fleetPicture(run.fleet, motherOf(run).look);
  box.innerHTML = [['Run time', fmt(s.time)], ['Sectors won', s.duels], ['Ships lost', s.lost]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  const ru = run.rankUp ? RANKS.find(x => x.rank === run.rankUp) : null;
  $(won ? 'won-rank' : 'lost-rank').innerHTML = '<span class="saved">Run saved.</span> ' + (run.xpGained ? `Pilot xp +${run.xpGained}${run.heat ? ` (${HEAT[run.heat].name}${run.mutator ? ', ' + MUTATORS[run.mutator].name : ''})` : ''}. ` : '') + (ru ? `<b>New rank: ${ru.name}.</b> ${ru.unlock}` : `Rank ${rankOf(pilot.xp).name}, ${pilot.xp} xp.`);
  if (!won) $('lost-tip').textContent = s.merged === 0 ? 'Merge early: one heavy fighter beats two small ones.' : s.lost > 8 ? 'Recall the miners (R) when a swarm comes near them. Press R again to send them back.' : 'Kill the hive harvesters first: fewer drones later.';
  if (won) { const nx = Math.min(HEAT.length - 1, (run.heat || 0) + 1), can = nx > (run.heat || 0) && nx <= heatAvailable(pilot, HEAT.length); $('won-harder').hidden = !can; $('won-harder').textContent = can ? `Again, harder: ${HEAT[nx].name}` : ''; if (can) $('won-hard-text').textContent = HEAT[nx].text; $('won-hard-text').hidden = !can; }
  if (won) $('won-cards').innerHTML = chips(run.cards); else $('lost-sub').textContent = `Lost in ${last ? last.name : 'the dark'} · jump ${run.jump + 1} of ${totalJumps(run)}`;
  if (!won) { const snap = retrySnap && JSON.parse(retrySnap); $('lost-retry').hidden = !(snap && snap.jump === 0); }
  setMode(won ? 'runwon' : 'runlost');
}
$('lost-retry').onclick = () => { if (!retrySnap) return; run = migrateRun(JSON.parse(retrySnap)); save(); enter(); };

// ---------- dev mode (` or Shift+D, or ?dev=1) ----------
let dev = Q.get('dev') === '1';
function devToggle() { dev = !dev; syncDev(); toast(dev ? 'Dev mode on' : 'Dev mode off'); }
function syncDev() {
  document.body.classList.toggle('dev', dev);
  $('dev').hidden = !dev;
}
function devStart(where, fleet) {
  run = devRun(where, fleet, Number(Q.get('seed') || 1), Q.get('mode') || 'classic'); run.rank = Number(Q.get('rank') || 1); enter();
}
function devDuel(what) { // only in dev mode: end the duel or add ore at once
  if (!dev || mode !== 'play' || sim.phase !== 'play') return;
  if (what === 'win') { const c = sim.units.find(u => u.kind === 'core'); if (c) { for (const u of sim.units) if (u.kind === 'spine') u.hp = 0; c.hp = 1; c.shield = 0; sim.units = sim.units.filter(u => u.hp > 0); c.hp = -1; c.dead = true; } step(sim); }
  if (what === 'lose') { const m = sim.units.find(u => u.kind === 'mother'); if (m) { m.dead = true; } step(sim); }
  if (what === 'ore') sim.player.ore += 200;
  if (what === 'od') sim.player.overdrive = OVERDRIVE.max;
}


// ---------- live 1v1 duel (PER-309): lobby -> versus -> vsend ----------
// Only in the released app (it has the relay api/duel/*). The duel itself runs in src/ui/versus.js (lockstep) and src/sim/versus.js.
let vs = null, vsEndAt = 0, vsListT = 0, vsOk = false;
const vsName = () => rankOf(pilot.xp).name;
function lobby() {
  if (vs) { vs.close(); vs = null; }
  $('vs-open-box').hidden = false; $('vs-wait-box').hidden = true; $('vs-note').textContent = 'Open a duel and wait, or join a pilot who is waiting. Both motherships start the same; destroy the rival\'s.';
  setMode('lobby'); vsList();
}
async function vsList() {
  vsListT = wall;
  const open = await duelApi.list();
  if (mode !== 'lobby' || vs) return;
  put('vs-list', open.length ? open.map(r => `<button class="vs-row" data-room="${r.room}"><b>${r.name}</b><small>waiting ${r.age < 60 ? r.age + ' s' : Math.floor(r.age / 60) + ' min'}</small><span>Join</span></button>`).join('') : '<div class="none">Nobody is waiting yet. Open a duel, then a rival can join it.</div>');
  for (const b of document.querySelectorAll('[data-room]')) b.onclick = () => vsJoin(b.dataset.room);
}
async function vsOpen() {
  const seat = await duelApi.open(vsName());
  if (seat.error) { toast(seat.error, 'warn'); return; }
  vs = makeLockstep(seat);
  $('vs-room').textContent = seat.room; $('vs-open-box').hidden = true; $('vs-wait-box').hidden = false;
}
async function vsJoin(room) {
  const seat = await duelApi.join(room, vsName());
  if (seat.error) { $('vs-note').textContent = 'That duel is gone or has started. Pick another one, or open your own.'; vsList(); return; }
  vs = makeLockstep(seat); vsStart();
}
function vsStart() {
  fx = makeFx(); vsEndAt = 0; ui = { ...(ui || {}), ended: false, lastHud: 0, shownObjective: '', vsSeen: {} };
  setMode('versus'); sfx.play('jump'); toast(`Live duel against ${vs.st.rival || 'your rival'}. Destroy the rival mothership.`);
}
function vsAct(c) {
  if (c.type === 'order') c = { ...c, x: toGame(c.x, vs.me) };
  const m = vs.summary();
  const fail = (c.type === 'build' && m.ore < UNITS[c.kind].cost) || (c.type === 'merge' && !vsMergeOptions(vs.s, vs.me).length) || (c.type === 'overdrive' && (m.overdrive < OVERDRIVE.max || m.odLeft > 0));
  if (fail) { sfx.play('nope'); nudge(c.type === 'build' ? (c.kind === 'miner' ? 'b-miner' : 'b-fighter') : c.type === 'merge' ? 'b-merge' : 'b-od'); return false; }
  vs.cmd(c);
  if (c.type === 'auto') toast(Object.values(m.auto).every(Boolean) ? 'Autopilot OFF' : 'Autopilot ON');
  if (c.type === 'formation') toast(`${FORMATIONS[c.key].name}: ${FORMATIONS[c.key].text}`);
  if (c.type === 'stance') toast(`${STANCES[c.key].name}: ${STANCES[c.key].text}`);
  return true;
}
function vsHud() {
  if (wall - ui.lastHud < 0.08) return;
  ui.lastHud = wall;
  const m = vs.summary(), st = vs.st;
  put('ore', m.ore, 'textContent'); put('ore-flow', '', 'textContent'); put('crystal', m.crystal, 'textContent');
  put('fl-n-fighter', m.fighters, 'textContent'); put('fl-n-heavy', m.heavies, 'textContent'); put('fl-n-elite', m.elites, 'textContent'); put('miners', m.miners, 'textContent');
  $('mother-bar').style.width = m.motherHp / m.motherMax * 100 + '%'; put('mother-n', Math.round(m.motherHp / m.motherMax * 100) + ' %', 'textContent'); put('obj-name', 'Live duel', 'textContent');
  $('core-bar').style.width = m.rivalHp / m.rivalMax * 100 + '%';
  put('core-label', `Rival · ${st.rival || 'pilot'} · fleet power ${m.rivalPower}`, 'textContent');
  const net = st.gone ? 'rival signal lost' : st.stalled > 0.5 ? 'waiting for the rival signal' : `link ${st.ping} ms`;
  put('wave', m.sudden ? `Sudden death: both hulls burn · ${net}` : `Sudden death in ${m.suddenIn} s · ${net}`, 'textContent');
  $('wave').classList.toggle('hot', m.sudden || st.stalled > 0.5);
  sfx.setMood(m.power + m.rivalPower > 0 ? 'fight' : 'play');
  put('recall-what', m.recall ? 'Miners to work' : 'Recall miners', 'textContent'); put('recall-sub', m.recall ? 'miners are home' : 'home, repair field', 'textContent');
  $('b-recall').classList.toggle('active', m.recall);
  for (const b of document.querySelectorAll('[data-auto]')) b.classList.toggle('on', !!m.auto[b.dataset.auto]);
  autoState(m);
  $('b-fighter').classList.toggle('off', m.ore < UNITS.fighter.cost); $('b-miner').classList.toggle('off', m.ore < UNITS.miner.cost);
  const mo = vsMergeOptions(vs.s, vs.me);
  $('b-merge').classList.toggle('off', !mo.length);
  put('merge-what', mo.length ? (mo[mo.length - 1].to === 'elite' ? 'to Mk III, 1 crystal' : 'to Mk II') : 'need 2 alike', 'textContent');
  const odPct = m.odLeft > 0 ? m.odLeft / m.odTotal * 100 : m.overdrive;
  $('od-ring').style.setProperty('--p', Math.round(odPct));
  put('od-sub', m.odLeft > 0 ? `${m.odLeft.toFixed(0)} s left` : m.overdrive >= 100 ? 'ready: 2x fire' : 'charging, or kills', 'textContent');
  $('b-od').classList.toggle('ready', m.overdrive >= 100 && m.odLeft <= 0); $('b-od').classList.toggle('active', m.odLeft > 0); $('b-od').classList.toggle('off', m.overdrive < 100 && m.odLeft <= 0);
  for (const b of document.querySelectorAll('[data-form]')) b.classList.toggle('on', b.dataset.form === m.formation);
  put('fm-text', FORMATIONS[m.formation].text, 'textContent');
  paintStance(m.stance);
  const box = $('queue'), kinds = m.queue.join(',');
  if (box.dataset.k !== kinds) { box.dataset.k = kinds; box.innerHTML = m.queue.map(k => `<i class="${k}"></i>`).join(''); }
  const html = m.power < 4 ? 'Build fighters and merge them. Press <b>A</b> and the autopilot builds, merges and attacks for you.' : 'Click the rival mothership to send the fleet. <b>R</b> pulls your miners home when ships come.';
  if (html !== ui.shownObjective) { ui.shownObjective = html; $('obj-text').innerHTML = html; }
  put('obj-list', '');
  put('clock', fmt(m.t), 'textContent');
}
function vsEnd() {
  const m = vs.summary(), st = vs.st, won = m.winner === vs.me, draw = m.winner === 2;
  const panel = document.querySelector('[data-screen=vsend]');
  panel.classList.toggle('won', won);
  put('vs-end-title', st.gone && m.phase === 'play' ? 'Rival left' : draw ? 'Draw' : won ? 'Victory' : 'Defeat', 'textContent');
  put('vs-end-sub', `Live duel against ${st.rival || 'a rival'} · ${fmt(m.t)}`, 'textContent');
  put('vs-end-stats', [['Built', m.stats.built], ['Merges', m.stats.merged], ['Kills', m.stats.kills], ['Ships lost', m.stats.lost], ['Ore mined', m.stats.ore]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join(''));
  vsCheck();
  if (mode !== 'vsend') { setMode('vsend'); sfx.play(won ? 'won' : 'lost'); }
}
function vsCheck() {
  const st = vs.st, el = $('vs-check');
  const text = st.agree === true ? `Same result in both browsers · fingerprint ${st.endHash}` : st.agree === false ? 'The two browsers disagree about the result. The duel does not count.' : st.desync !== null && st.desync !== undefined ? 'The two browsers got out of step. The duel does not count.' : st.gone ? 'Your rival left before the result was checked.' : 'Checking the result with your rival';
  put('vs-check', text, 'textContent');
  el.className = 'vs-check ' + (st.agree === true ? 'ok' : st.agree === false || (st.desync !== null && st.desync !== undefined) ? 'bad' : '');
}

// ---------- in-run overlays (PER-333): star map G, inventory I ----------
// In a single-player duel they pause the game (the loop skips its steps), in a live duel only the map opens and time runs on.
const ovCan = (which) => which === 'help' || (mode === 'play' && !!run) || (mode === 'versus' && which === 'map');
function ovRender() {
  if (!ui.ov) return;
  let html;
  if (ui.ov === 'help') html = helpHtml();
  else if (mode === 'versus') html = versusMapHtml(vs.summary(), vs.st, vs.view().units, 0);
  else if (ui.ov === 'map') { html = mapHtml(run, sim); }
  else html = inventoryHtml(run, sim, summary(sim));
  const body = $('ov-body'), keep = $('ov').querySelector('.ov-card').scrollTop;
  body.innerHTML = html; $('ov').querySelector('.ov-card').scrollTop = keep;
  $('ov').dataset.kind = ui.ov;
  $('b-map').classList.toggle('on', ui.ov === 'map'); $('b-inv').classList.toggle('on', ui.ov === 'inv');
  fillCaps();
  ui.ovAt = wall;
}
// Key caps (PER-345): every <kbd data-kbd="id"> shows the real binding; a touch device has no caps.
function fillCaps() {
  for (const el of document.querySelectorAll('[data-kbd]')) { const t = cap(el.dataset.kbd); if (el.textContent !== t) el.textContent = t; }
  for (const el of document.querySelectorAll('[data-kbd-list]')) { const t = el.dataset.kbdList.split(' ').map(cap).join(''); if (el.textContent !== t) el.textContent = t; }
  for (const b of document.querySelectorAll('.b-music')) b.title = (sfx.music ? 'Music on (' : 'Music off (') + cap('music') + ')';
}
const touchQ = matchMedia('(pointer: coarse)');
let kbUsed = false;   // a real key press means a keyboard exists, even on a coarse-pointer device
const syncTouch = () => document.body.classList.toggle('touch', touchQ.matches && !kbUsed);
function ovHide() { if (typeof ui === 'undefined' || !ui) return; ui.ov = ''; const el = $('ov'); if (el) el.hidden = true; $('b-map').classList.remove('on'); $('b-inv').classList.remove('on'); }
function ovToggle(which) {
  if (ui.ov === which) { ovHide(); return true; }
  if (!ovCan(which)) return false;
  ui.ov = which; $('ov').hidden = false; ovRender(); sfx.play('card'); return true;
}
function ovBuy(id) {
  if (mode !== 'play' || !act({ type: 'field', id })) { if (mode === 'play') sfx.play('nope'); return false; }
  sfx.play('upgrade'); toast('Fitted: ' + id); ovRender(); hud(true); return true;
}
$('b-help').onclick = () => ovToggle('help'); $('b-help-top').onclick = () => ovToggle('help');
$('b-map').onclick = () => ovToggle('map'); $('b-inv').onclick = () => ovToggle('inv'); $('ov-x').onclick = ovHide;
$('ov').addEventListener('pointerdown', (e) => { if (e.target === $('ov')) ovHide(); });
$('ov-body').addEventListener('click', (e) => { const b = e.target.closest('[data-field]'); if (b && !b.disabled) ovBuy(b.dataset.field); });

// Stance buttons and the name on the bar (PER-346).
const STANCE_SHORT = { aggressive: 'Attack', protective: 'Follow', defensive: 'Guard' };
function paintStance(key) {
  const b = $('b-stance');
  put('stance-now', STANCES[key].name, 'textContent');
  if (b.dataset.k !== key) { b.dataset.k = key; $('stance-ico').innerHTML = stanceSvg(key); put('stance-lab', STANCE_SHORT[key], 'textContent'); b.classList.toggle('on', key !== 'aggressive'); }
  b.title = STANCES[key].name + ': ' + STANCES[key].text + ' Tap to change the stance.';
}

// ---------- input ----------
function act(c) {
  if (mode === 'versus') return vsAct(c);
  if (mode !== 'play') return false;
  const ok = command(sim, c);
  if (ok && (c.type === 'order' || c.type === 'retreat')) ui.orders++;
  if (ok && c.type === 'overdrive') ui.overdrives++;
  if (ok && c.type === 'auto') toast(Object.values(sim.player.auto).every(Boolean) ? 'Autopilot ON' : Object.values(sim.player.auto).some(Boolean) ? 'Autopilot ON for: ' + Object.keys(sim.player.auto).filter(k => sim.player.auto[k]).join(', ') : 'Autopilot OFF');
  if (ok && c.type === 'formation' && !c.auto) toast(`${FORMATIONS[c.key].name}: ${FORMATIONS[c.key].text}`);
  if (ok && c.type === 'stance' && !c.auto) toast(`${STANCES[c.key].name}: ${STANCES[c.key].text}`);
  if (ok && c.type === 'retreat') toast(sim.player.recall ? 'Miners recalled to the repair field' : 'Miners back to work');
  if (!ok) sfx.play('nope');
  if (!ok) nudge(c.type === 'build' ? (c.kind === 'miner' ? 'b-miner' : c.kind === mainKind() ? 'b-fighter' : 'b-' + c.kind) : c.type === 'merge' ? 'b-merge' : c.type === 'overdrive' ? 'b-od' : null);
  return ok;
}
// The fighter button builds the mothership's main ship; the roster row has its other ships (PER-339). The live duel stays Prospector.
const mainKind = () => (mode === 'versus' || !sim ? 'fighter' : shipOf(sim).main);
const rosterKinds = () => (mode === 'versus' || !sim ? [] : shipOf(sim).ships.filter(k => k !== shipOf(sim).main));
function paintRoster(m) {
  const box = $('roster'), kinds = rosterKinds(), key = (sim.mother || '') + kinds.join(',');
  if (box.dataset.k !== key) {
    box.dataset.k = key;
    box.innerHTML = kinds.map((k, i) => `<button class="rs" id="b-${k}" data-build="${k}" title="${NAMES[k]}: ${UNITS[k].cost} ore${UNITS[k].crystal ? ' + ' + UNITS[k].crystal + ' crystal' : ''} (key ${cap('ship' + (i + 1))})" aria-label="Build ${NAMES[k]}"><img src="${spriteDataUrl(k, 2)}" alt=""><b id="n-${k}">0</b><kbd>${cap('ship' + (i + 1))}</kbd></button>`).join('');
    put('b-fighter-name', NAMES[mainKind()], 'textContent');
  }
  for (const k of kinds) { const b = $('b-' + k); if (b) b.classList.toggle('off', m.ore < buildCost(sim, k) || m.crystal < (UNITS[k].crystal || 0)); put('n-' + k, m.ships ? m.ships[k] : 0, 'textContent'); }
  const mc = buildCost(sim, mainKind()); put('b-fighter-cost', mc + ' ore', 'textContent'); $('b-fighter').classList.toggle('off', m.ore < mc);
}
function nudge(id, node) { const el = node || (id && $(id)); if (!el) return; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') return;
  if (!kbUsed) { kbUsed = true; syncTouch(); }
  const k = e.key.toLowerCase();
  if (ui.ov === 'help') { if (is('close', k) || is('help', k)) ovHide(); return; }   // the key list is open: it only closes
  if (is('help', k)) { ovToggle('help'); return; }
  if (is('sound', k)) { soundToggle(); return; }
  if (is('music', k)) { musicToggle(); return; }
  if (is('mstyle', k)) { sfx.unlock(); toast('Music style: ' + sfx.nextMusicStyle()); syncSound(); return; }
  if (is('sstyle', k)) { sfx.unlock(); toast('Sound style: ' + sfx.nextSfxStyle()); syncSound(); return; }
  if (k === '`' || (e.shiftKey && k === 'd')) { devToggle(); return; }
  if (mode === 'title' && is('launch', k)) { e.preventDefault(); start(false); return; }
  if (mode === 'ships') { const n = [1, 2, 3, 4, 5, 6].find((i) => is('ms' + i, k)); if (n) document.querySelector(`[data-ms="${MOTHERSHIP_KEYS[n - 1]}"]`).click(); else if (is('launch', k)) { e.preventDefault(); start(false, shipMode, lastMother()); } else if (k === 'escape') setMode('title'); return; }
  if ((mode === 'runwon' || mode === 'runlost') && is('again', k)) { again(); return; }
  if (mode === 'hangar') {
    const step = +document.querySelector('.hangar').dataset.step;
    const cardN = [1, 2, 3, 4].find((n) => is('card' + n, k)), stepN = [1, 2, 3].find((n) => is('step' + n, k));
    if (step === 3 && cardN) chooseReward(cardN - 1);
    else if (step !== 3 && stepN) hangarStep(stepN);
    else if (is('hgmerge', k)) hangarAct('merge'); else if (is('hgbuild', k)) hangarAct('build'); else if (is('hgauto', k)) hangarAct('auto'); else if (is('next', k)) leave();
    return;
  }
  if (mode === 'event') { if (['1', '2', '3'].includes(k)) eventPick(+k - 1); return; }
  if (mode === 'map') { const a = availableNodes(run), n = [1, 2, 3, 4].find((i) => is('node' + i, k)); if (n && a[n - 1]) { chooseNode(run, a[n - 1].id); sfx.play('jump'); save(); enter(); } return; }
  if (mode === 'lobby' && k === 'escape') { if (vs) lobby(); else setMode('title'); return; }
  if (mode === 'vsend' && k === 'enter') { lobby(); return; }
  if (mode !== 'play' && mode !== 'paused' && mode !== 'versus') return;
  if (is('starmap', k)) { ovToggle('map'); return; }
  if (is('inv', k)) { ovToggle('inv'); return; }
  if (ui.ov) { // an overlay is open: Escape closes it; in the inventory the number keys buy the upgrades; nothing else reaches the game
    if (is('close', k)) { ovHide(); return; }
    if (mode === 'play' && ui.ov === 'inv') { const n = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((i) => is('upg' + i, k)); const u = n && FIELD_UPGRADES[n - 1]; if (u) ovBuy(u.id); }
    if (mode === 'play') return;
  }
  if (is('close', k) || is('pause', k)) { e.preventDefault(); pauseToggle(); return; }
  if (pmOpen()) return;   // the pause menu is modal: nothing else reaches the game
  if (dev && ['k', 'l', 'o', 'u'].includes(k)) { devDuel({ k: 'win', l: 'lose', o: 'ore', u: 'od' }[k]); return; }
  const f = [1, 2, 3].find((n) => is('form' + n, k)), st = [1, 2, 3].find((n) => is('stance' + n, k));
  if (f) act({ type: 'formation', key: FORMATION_KEYS[f - 1] });
  else if (st) act({ type: 'stance', key: STANCE_KEYS[st - 1] });
  else if (is('fighter', k)) act({ type: 'build', kind: mainKind() });
  else if ([1, 2, 3].some((n) => is('ship' + n, k))) { const kk = rosterKinds()[[1, 2, 3].find((n) => is('ship' + n, k)) - 1]; if (kk) act({ type: 'build', kind: kk }); }
  else if (is('miner', k)) act({ type: 'build', kind: 'miner' });
  else if (is('merge', k)) act({ type: 'merge' });
  else if (is('recall', k)) act({ type: 'retreat' });
  else if (is('auto', k)) act({ type: 'auto', key: 'all' });
  else if (is('od', k)) { e.preventDefault(); act({ type: 'overdrive' }); }
});
screen.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' && mode !== 'versus') return;
  const r = screen.getBoundingClientRect(), w = R.toWorld(e.clientX - r.left, e.clientY - r.top);
  if (w.x < 0 || w.y < 0 || w.x > 640 || w.y > 360) return;
  act({ type: 'order', x: Math.round(w.x), y: Math.round(w.y) });
});
screen.addEventListener('contextmenu', (e) => { e.preventDefault(); act({ type: 'retreat' }); });
$('b-fighter').onclick = () => act({ type: 'build', kind: mainKind() });
$('ms-back').onclick = () => setMode('title');
$('roster').addEventListener('click', (e) => { const b = e.target.closest('[data-build]'); if (b) act({ type: 'build', kind: b.dataset.build }); });
$('b-miner').onclick = () => act({ type: 'build', kind: 'miner' });
$('b-merge').onclick = () => act({ type: 'merge' });
$('b-recall').onclick = () => act({ type: 'retreat' });
$('b-od').onclick = () => act({ type: 'overdrive' });
$('b-auto').onclick = () => { if (act({ type: 'auto', key: 'all' })) sfx.play('card'); };
for (const b of document.querySelectorAll('[data-form]')) b.onclick = () => act({ type: 'formation', key: b.dataset.form });
$('b-stance').onclick = () => { const cur = mode === 'versus' ? vs.summary().stance : sim.player && stanceOf(sim.player); act({ type: 'stance', key: STANCE_KEYS[(STANCE_KEYS.indexOf(cur) + 1) % 3] }); };
$('hard').onclick = () => { const a = heatAvailable(pilot, HEAT.length); heatSel = heatSel >= a ? 0 : heatSel + 1; pilotHtml(); };
$('mut').onclick = () => { const ids = ['', ...Object.keys(MUTATORS)]; mutSel = ids[(ids.indexOf(mutSel) + 1) % ids.length]; pilotHtml(); };
$('won-harder').onclick = () => { heatSel = Math.min(HEAT.length - 1, (run.heat || 0) + 1); mutSel = ''; again(); };
$('hg-auto').onclick = () => hangarAct('auto');
for (const b of document.querySelectorAll('[data-auto]')) b.onclick = () => { if (act({ type: 'auto', key: b.dataset.auto })) sfx.play('card'); };
$('start').onclick = () => start(false);
$('quick').onclick = () => start(false, 'quick');
$('vs-go').onclick = lobby; $('vs-open').onclick = vsOpen; $('vs-back').onclick = () => setMode('title'); $('vs-cancel').onclick = lobby;
$('vs-again').onclick = lobby; $('vs-title').onclick = () => { if (vs) vs.close(); vs = null; setMode('title'); };
$('dev-where').innerHTML = devPresets.where.map(w => `<option value="${w.id}">${w.label}</option>`).join('');
$('dev-fleet').innerHTML = devPresets.fleet.map(w => `<option value="${w.id}">${w.label}</option>`).join('');
$('dev-go').onclick = () => devStart($('dev-where').value, $('dev-fleet').value);
$('continue').onclick = () => start(true);
$('hg-merge').onclick = () => hangarAct('merge'); $('hg-build').onclick = () => hangarAct('build'); $('hg-go').onclick = leave;
for (const b of document.querySelectorAll('[data-again]')) b.onclick = () => again();
// ---------- pause menu (PER-350) ----------
// Single-player: pauses the game (mode 'paused', the loop skips its steps). Live duel: time cannot stop, so the same menu
// opens as settings only (sound, music, keys) and the duel runs on behind it.
const SPEEDS = [0.5, 1, 2, 3];
function pmOpen() { return !$('pausescr').hidden; }
function pmSync() {
  const vsm = mode === 'versus', menuMode = !!$('pausescr') && pmOpen();
  put('pm-title', vsm ? 'Settings' : 'Paused', 'textContent');
  put('pm-note', vsm ? 'The live duel runs on. You cannot pause it.' : run && run.dev ? 'Dev run: not saved.' : '', 'textContent');
  $('pm-run').hidden = vsm; $('pm-speed-line').hidden = vsm; $('pm-auto-line').hidden = vsm; if (vsm) $('pm-confirm').hidden = true;
  put('resume', (vsm ? 'Back to the duel' : 'Resume') + ' <kbd data-kbd="pause"></kbd>');
  $('pm-sfx').value = Math.round(sfx.sfxVol * 100); $('pm-mus').value = Math.round(sfx.musicVol * 100);
  put('pm-sfx-n', Math.round(sfx.sfxVol * 100) + '%', 'textContent'); put('pm-mus-n', Math.round(sfx.musicVol * 100) + '%', 'textContent');
  put('pm-snd', (sfx.on ? 'Sound on' : 'Sound muted') + ' <kbd data-kbd="sound"></kbd>'); $('pm-snd').classList.toggle('off', !sfx.on);
  put('pm-music', (sfx.music ? 'Music on' : 'Music off') + ' <kbd data-kbd="music"></kbd>'); $('pm-music').classList.toggle('off', !sfx.music);
  for (const b of document.querySelectorAll('[data-speed]')) b.classList.toggle('on', Number(b.dataset.speed) === speed);
  const on = !vsm && sim && Object.values(sim.player.auto).some(Boolean);
  put('pm-auto', (on ? 'Autopilot ON' : 'Autopilot off') + ' <kbd data-kbd="auto"></kbd>'); $('pm-auto').classList.toggle('hot', !!on);
  const tag = $('speedtag'); tag.textContent = speed + 'x speed'; tag.classList.toggle('show', speed !== 1);
  fillCaps();
}
function pmConfirm(kind) {
  const el = $('pm-confirm'); el.hidden = !kind; el.dataset.kind = kind || '';
  put('pm-ask', kind === 'restart' ? 'Restart this sector from the start? Progress in this fight is lost.' : kind === 'menu' ? 'Back to the menu? The run stays saved; this fight starts again when you continue.' : '', 'textContent');
  if (kind) $('pm-yes').focus();
}
function pauseOpen() {
  if (mode === 'versus') { $('pausescr').hidden = false; pmSync(); $('resume').focus(); return; }
  if (mode !== 'play') return;
  setMode('paused'); pmConfirm(''); pmSync(); $('resume').focus();
}
function pauseClose() {
  pmConfirm('');
  if (mode === 'versus') { $('pausescr').hidden = true; return; }
  if (mode === 'paused') setMode('play');
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
}
function pauseToggle() {
  if (mode !== 'play' && mode !== 'paused' && mode !== 'versus') return;
  if (pmOpen()) { if (!$('pm-confirm').hidden) { pmConfirm(''); return; } pauseClose(); } else pauseOpen();
}
$('resume').onclick = pauseClose; $('b-pause').onclick = pauseToggle;
$('pm-restart').onclick = () => pmConfirm('restart'); $('pm-menu').onclick = () => pmConfirm('menu'); $('pm-no').onclick = () => pmConfirm('');
$('pm-yes').onclick = () => {
  const kind = $('pm-confirm').dataset.kind; pmConfirm('');
  if (kind === 'restart' && run) { setMode('play'); startDuel(); toast('Sector restarted'); }
  else if (kind === 'menu') backToMenu();
};
function backToMenu() {
  save();   // the run is saved when each sector starts; a dev run is never saved
  newGame((Math.random() * 1e6) | 0, 'smart'); setMode('title');
  const sv = loadSave(); $('continue').hidden = !sv;
  if (sv) $('continue').textContent = `Continue run · jump ${sv.jump + 1} of ${totalJumps()}`;
}
$('pm-sfx').oninput = (e) => { sfx.unlock(); sfx.setSfxVol(e.target.value / 100); put('pm-sfx-n', e.target.value + '%', 'textContent'); };
$('pm-sfx').onchange = (e) => { sfx.play('card'); e.target.blur(); };
$('pm-mus').oninput = (e) => { sfx.unlock(); sfx.setMusicVol(e.target.value / 100); put('pm-mus-n', e.target.value + '%', 'textContent'); };
$('pm-mus').onchange = (e) => e.target.blur();
$('pm-snd').onclick = () => soundToggle(); $('pm-music').onclick = () => musicToggle();
for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => { setSpeed(Number(b.dataset.speed)); };
function setSpeed(x) { speed = SPEEDS.includes(x) ? x : 1; kv.set('deepline.speed', String(speed)); if (pmOpen()) pmSync(); else put('speedtag', speed + 'x speed', 'textContent'), $('speedtag').classList.toggle('show', speed !== 1); }
$('pm-auto').onclick = () => { if (sim && command(sim, { type: 'auto', key: 'all' })) { sfx.play('card'); } pmSync(); };
$('pm-keys').onclick = () => ovToggle('help');
for (const b of document.querySelectorAll('.b-sound:not(.b-music):not(.b-style):not(#b-help-top)')) b.onclick = soundToggle;
function soundToggle() { sfx.unlock(); const on = sfx.toggle(); syncSound(); if (pmOpen()) pmSync(); toast(on ? 'Sound on' : 'Sound off'); }
for (const b of document.querySelectorAll('.b-music')) b.onclick = musicToggle;
for (const b of document.querySelectorAll('[data-mstyle]')) b.onclick = () => { sfx.unlock(); toast('Music style: ' + sfx.setMusicStyle(b.dataset.mstyle)); syncSound(); };
for (const b of document.querySelectorAll('[data-sstyle]')) b.onclick = () => { sfx.unlock(); toast('Sound style: ' + sfx.setSfxStyle(b.dataset.sstyle)); syncSound(); };
function musicToggle() { sfx.unlock(); const on = sfx.toggleMusic(); syncSound(); if (pmOpen()) pmSync(); toast(on ? 'Music on' : 'Music off'); }
function syncSound() {
  for (const b of document.querySelectorAll('[data-mstyle]')) b.classList.toggle('on', b.dataset.mstyle === sfx.musicStyle);
  for (const b of document.querySelectorAll('[data-sstyle]')) b.classList.toggle('on', b.dataset.sstyle === sfx.sfxStyle);
  for (const b of document.querySelectorAll('.b-music')) { b.classList.toggle('muted', !sfx.music); b.title = (sfx.music ? 'Music on (' : 'Music off (') + cap('music') + ')'; } for (const b of document.querySelectorAll('.b-sound:not(.b-music):not(.b-style):not(#b-help-top)')) { b.classList.toggle('muted', !sfx.on); b.title = (sfx.on ? 'Sound on (' : 'Sound off (') + cap('sound') + ')'; } }

// ---------- HUD ----------
function hud(force) {
  if (!force && wall - ui.lastHud < 0.08) return; // summary() is not free: only build it when the HUD is redrawn (about 12 times a second)
  const m = summary(sim);
  ui.lastHud = wall;
  put('ore', m.ore, 'textContent'); put('ore-flow', m.outFlow ? `+${m.outFlow.toFixed(1)}/s from outposts` : '', 'textContent'); put('crystal', m.crystal, 'textContent');
  $('alloy-box').hidden = m.alloy === null; if (m.alloy !== null) put('alloy', m.alloy, 'textContent');
  put('fleet', `${m.fighters} · ${m.heavies} · ${m.elites}`, 'textContent');
  put('fl-n-fighter', m.fighters, 'textContent'); put('fl-n-heavy', m.heavies, 'textContent'); put('fl-n-elite', m.elites, 'textContent');
  put('miners', m.miners, 'textContent');
  if (ui.minersPrev > m.miners && mode === 'play') toast('A miner was lost, so less ore. Build another (B)', 'warn');
  ui.minersPrev = m.miners;
  const mom = sim.units.find(u => u.kind === 'mother'), core = sim.units.find(u => u.kind === 'core');
  $('mother-bar').style.width = (mom ? mom.hp / mom.maxhp * 100 : 0) + '%';
  $('core-bar').style.width = (core ? core.hp / core.maxhp * 100 : 0) + '%';
  const nm = sim.level.name || 'Hive outpost';
  put('obj-name', run ? nm : 'Deepline', 'textContent'); put('mother-n', (mom ? Math.round(mom.hp / mom.maxhp * 100) : 0) + ' %', 'textContent');
  const bossTag = !m.boss ? '' : m.enraged ? ' · last stand' : m.bossPhase === 2 ? (m.shieldUp > 0 ? ' · phase 2 · SHIELD UP' : ` · phase 2 · shield in ${Math.ceil(m.shieldIn)} s`) : ' · phase 1' + (m.regrowing ? ` · ${m.regrowing} spine${m.regrowing > 1 ? 's' : ''} regrowing` : '');
  put('core-label', (m.boss ? nm + bossTag : 'Hive outpost') + (m.spines ? ` · ${m.spines} ${m.mortars ? 'guns' : m.spines > 1 ? 'spines' : 'spine'}${m.boss ? '' : ' guard the core'}` : ' · core open'), 'textContent');
  const drones = sim.units.filter(u => u.kind === 'drone' && u.wave).length;
  if (m.convoys > (ui.convoySeen || 0)) { const cv = sim.units.find(u => u.kind === 'convoy'); toast(`Hive convoy with ${cv ? cv.cargo : '?'} ore and escorts: kill it before it reaches the core` + (sim.mods.plunder ? ' (plunder it!)' : ''), 'warn'); }
  ui.convoySeen = m.convoys;
  if (m.waves > ui.waveSeen) {
    ui.waveSeen = m.waves; const am = sim.units.filter(u => u.elite === 1 && u.wave).length, vi = sim.units.filter(u => u.elite === 2 && u.wave).length;
    toast(`Swarm of ${Math.round(sim.hive.waveSize / sim.level.hive.waveGrow)} drones incoming` + (am || vi ? ` · ${[am && am + ' amber', vi && vi + ' violet'].filter(Boolean).join(', ')} elite` : ''), 'warn');
  }
  sfx.setMood(m.boss ? 'boss' : drones > 0 ? 'fight' : 'play');
  if (m.waves > 0 && drones === 0 && !ui.waveClearedAt) ui.waveClearedAt = m.t;
  put('wave', drones ? `${drones} drones attacking` : m.nextWave <= TELEGRAPH.lead && !m.enraged ? `swarm of ${m.nextWaveSize} in ${Math.ceil(m.nextWave)} s` : `next swarm in ${Math.ceil(m.nextWave)} s`, 'textContent');
  $('wave').classList.toggle('hot', drones > 0 || m.nextWave < TELEGRAPH.lead);
  put('recall-what', m.recall ? 'Miners to work' : 'Recall miners', 'textContent'); put('recall-sub', m.recall ? 'miners are home' : 'home, repair field', 'textContent');
  $('b-recall').classList.toggle('active', m.recall);
  for (const b of document.querySelectorAll('[data-auto]')) b.classList.toggle('on', !!m.auto[b.dataset.auto]);
  autoState(m);
  paintRoster(m);
  { const mc = buildCost(sim, 'miner'); $('b-miner').classList.toggle('off', m.ore < mc); put('miner-cost', mc + ' ore', 'textContent'); }
  const mo = mergeOptions(sim);
  $('b-merge').classList.toggle('off', !mo.length);
  put('merge-what', mo.length ? (mo[mo.length - 1].to === 'elite' ? (shipOf(sim).alloy ? `to Mk III, ${SMELTER.mk3} alloy` : 'to Mk III, 1 crystal') : mo[mo.length - 1].to === 'fighter' ? '3 Swarmlings to Mk I' : 'to Mk II') : shipOf(sim).main === 'swarmling' ? 'need 3 Swarmlings' : 'need 2 alike', 'textContent');
  const odPct = m.odLeft > 0 ? m.odLeft / m.odTotal * 100 : m.overdrive;
  $('od-ring').style.setProperty('--p', Math.round(odPct));
  const odLeftToFull = Math.ceil((OVERDRIVE.max - m.overdrive) / (OVERDRIVE.perSecond * (sim.mods.odRate || 1)));
  put('od-sub', m.odLeft > 0 ? `${m.odLeft.toFixed(0)} s left` : m.overdrive >= 100 ? 'ready: 2x fire' : `full in ${odLeftToFull} s`, 'textContent');
  $('b-od').classList.toggle('run', m.odLeft > 0);
  for (const b of document.querySelectorAll('[data-form]')) b.classList.toggle('on', b.dataset.form === m.formation);
  put('fm-text', FORMATIONS[m.formation].text, 'textContent');
  paintStance(m.stance);
  $('b-od').classList.toggle('ready', m.overdrive >= 100 && m.odLeft <= 0);
  $('b-od').classList.toggle('active', m.odLeft > 0);
  $('b-od').classList.toggle('off', m.overdrive < 100 && m.odLeft <= 0);
  syncQueue();
  const tut = run && run.jump === 0 && !Q.get('bot');
  const o = tut || !run ? currentObjective(m, ui) : null;
  const html = o ? (TOUCH ? touchText(o.text) : o.text) : tut ? 'Outpost clear.' : sectorText(m);
  if (html !== ui.shownObjective) { ui.shownObjective = html; $('obj-text').innerHTML = html; $('objective').classList.remove('pop'); void $('objective').offsetWidth; $('objective').classList.add('pop'); }
  put('obj-list', OBJECTIVES.filter(x => ui.seen.has(x.id)).map(x => `<li class="${ui.done.has(x.id) ? 'done' : x === o ? 'now' : ''}"></li>`).join(''));
  put('clock', fmt(m.t), 'textContent');
  return m;
}
// build queue: keep the same boxes and only move their fill
function syncQueue() {
  const box = $('queue'), q = sim.player.queue;
  const kinds = q.map(x => x.kind).join(',');
  if (box.dataset.k !== kinds) { box.dataset.k = kinds; box.innerHTML = q.map(x => `<i class="${x.kind}"></i>`).join(''); }
  const first = box.firstElementChild;
  if (first && q[0]) first.style.setProperty('--p', Math.round((1 - q[0].left / q[0].total) * 100) + '%');
}
function sectorText(m) {
  const L = sim.level;
  if (L.boss) return m.enraged ? 'Last stand: bigger swarms, faster spawns, no more shield or regrowth. Use <b>Overdrive</b> now and finish it.' : m.bossPhase === 2 ? 'Phase 2: the core raises a <b>shield</b> in cycles (watch the ring and the timer). Click the <b>Aegis guard</b> to focus it; save Overdrive for when the shield is down.' : 'The hive heart. Break the <b>spines</b> and the <b>mortars</b>, then the core. Spines grow back, so press on. Below two thirds it shields; at a quarter it makes its last stand.';
  return `${(TRAITS[L.trait] || {}).text || ''} Break the <b>spines</b>, then the core.` + (L.hive.elite && (L.hive.elite.amber || L.hive.elite.violet) ? ' <b>Amber</b> and <b>violet</b> drones are elites: tougher, and they pay ore when they fall.' : '')
    + (L.hive.variants && L.hive.variants.aegis ? ' <b>Grey Aegis</b>: shield regrows, click it to focus.' : '') + (L.hive.variants && L.hive.variants.splitter ? ' <b>Green Splitters</b> burst: use Ring.' : '')
    + (L.hive.raid ? ' <b>Raiders</b> hunt miners: Recall (R).' : '') + (L.mortars && L.mortars.length ? ' <b>Mortars</b> outrange you: use Spear.' : '');
}
// Short toasts for the new hive moves (PER-319): what it is and the answer.
const HINTS = {
  raid: (e) => `${e.n > 1 ? e.n + ' raiders' : 'A raider'} hunting your miners: Recall them (R) under the mothership's guns`,
  phase: (e) => e.n === 2 ? 'Phase 2: the heart raises a shield in cycles. Hit the guard and the drones while it is up' : 'Last stand: no more shield, no more regrowth. Overdrive and finish it',
  shield: (e) => e.on ? 'Core shield up: shots barely hurt it. Clear the guards and drones' : 'Shield down: hit the core now',
  regrow: () => 'A spine grew back',
};
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let toastT = 0;
function toast(text, kind = '') { const el = $('toast'); el.textContent = text; el.className = 'show ' + kind; toastT = wall + 2.6; }

// run log (telemetry, kept in this browser only): read it with window.__dl.runs()
function logRun(r) { try { const a = JSON.parse(kv.get('deepline.runs') || '[]'); a.push(r); kv.set('deepline.runs', JSON.stringify(a.slice(-200))); } catch (e) { /* private mode */ } }
function countCmds(log) { const c = {}; for (const x of log) { const k = x.type + (x.kind ? ':' + x.kind : ''); c[k] = (c[k] || 0) + 1; } return c; }
// ---------- loop ----------
function frame(now) {
  const gap = now - last;
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; wall += dt;
  const t0 = performance.now(); let t1 = t0, t2 = t0;
  if (mode === 'lobby') {
    if (vs && vs.st.started) vsStart();
    else if (!vs && wall - vsListT > 2) vsList();
  }
  if (mode === 'versus' || mode === 'vsend') {
    vs.update(dt * (Q.get('speed') ? speed : 1), dt);   // a saved game speed never reaches a live duel
    const view = vs.view();
    for (const e of vs.drain()) { fx.onEvent(e, view); if (mode === 'versus') sfx.onEvent(e); }
    fx.takeStop(); fx.update(dt); t1 = performance.now();
    if (mode === 'versus') { vsHud(); if (ui.ov && wall - ui.ovAt > 0.25) ovRender(); if ((vs.s.phase !== 'play' || vs.st.gone) && !vsEndAt) vsEndAt = wall; if (vsEndAt && wall > vsEndAt + 2.2) vsEnd(); }
    else vsCheck();
    t2 = performance.now();
    if (wall > toastT) $('toast').className = '';
    R.draw(view, fx, wall, { dim: mode === 'vsend' ? 0.5 : 0 });
    requestAnimationFrame(frame); return;
  }
  if (mode === 'play' || mode === 'title') {
    const held = freeze > 0 && speed <= 2; if (held) freeze -= dt; // hit stop (renderer only: the game steps just wait)
    if (!held && !(hold && mode === 'play') && !(ui.ov && mode === 'play')) acc += dt * speed;
    while (acc >= DT) {
      acc -= DT;
      if (bot) for (const c of bot(sim)) { const ok = command(sim, c); if (ok && c.type === 'order') ui.orders++; if (ok && c.type === 'overdrive') ui.overdrives++; }
      step(sim);
    }
    for (const e of sim.events) { fx.onEvent(e, sim); if (mode === 'play') { sfx.onEvent(e); if (e.type === 'ai') toast('AI: ' + e.text); if (e.type === 'rescue') toast('No miners left: the hangar builds one for free'); if (HINTS[e.type]) toast(HINTS[e.type](e), 'warn'); } }
    sim.events.length = 0;
    { const st = fx.takeStop(); if (st && mode === 'play') freeze = Math.max(freeze, st); }
    fx.update(held ? dt * 0.12 : dt); t1 = performance.now();
    if (mode === 'title' && sim.phase !== 'play' && sim.t > sim.tEnd + 4) newGame((Math.random() * 1e6) | 0, 'smart');
    if (sim.phase !== 'play' && !sim.tEnd) sim.tEnd = sim.t;
    if (mode === 'play') { hud(); if (ui.ov === 'map' && wall - ui.ovAt > 0.5) ovRender(); if (sim.phase !== 'play' && sim.t > sim.tEnd + 2.2) duelEnd(); }
    t2 = performance.now();
  } else { fx.update(dt * 0.3); t1 = t2 = performance.now(); }
  if (wall > toastT) $('toast').className = '';
  R.draw(sim, fx, wall, { dim: mode === 'title' ? 0.35 : mode === 'paused' ? 0.5 : mode === 'play' ? 0 : 0.55, hideOrder: mode !== 'play' });
  const t3 = performance.now(), ms = t3 - t0; perf.frames++; perf.ms += ms; perf.worst = Math.max(perf.worst, ms);
  perf.sim += t1 - t0; perf.hud += t2 - t1; perf.draw += t3 - t2;
  if (window.__dlPerfLog) perf.log.push([+gap.toFixed(1), +ms.toFixed(2), +(t1 - t0).toFixed(2), +(t2 - t1).toFixed(2), +(t3 - t2).toFixed(2), mode]);
  requestAnimationFrame(frame);
}

async function boot() {
  await loadKv(); sfx.readMuted(); { const sp = Number(Q.get('speed') || kv.get('deepline.speed') || 1); speed = Q.get('speed') ? sp : [0.5, 1, 2, 3].includes(sp) ? sp : 1; } loadPilot(); pilotHtml();
  try { setOverrides(JSON.parse(kv.get('deepline.keys') || '{}')); } catch (e) { setOverrides({}); }
  fillCaps(); syncTouch(); touchQ.addEventListener && touchQ.addEventListener('change', syncTouch);
  for (const [id, k] of [['i-miner', 'miner'], ['i-hg-merge', 'heavy'], ['i-hg-build', 'fighter'], ['i-hg-auto', 'elite'], ['logo-ship', 'mother'], ['fl-fighter', 'fighter'], ['fl-heavy', 'heavy'], ['fl-elite', 'elite']]) {
    const el = $(id); if (el) el.src = spriteDataUrl(k, id === 'logo-ship' ? 4 : 2);
  }
  R.warm(['mother', 'mother_bulwark', 'mother_carrier', 'mother_mind', 'mother_corsair', 'mother_foundry', 'raider', 'hook', 'convoy', 'hraider', 'fighter', 'heavy', 'elite', 'swarmling', 'dart', 'anvil', 'longbow', 'mender', 'drone', 'harvester', 'miner', 'brute', 'spine']);
  R.resize(); addEventListener('resize', () => { R.resize(); if (mode === 'map') drawRoutes($('map')); });
  newGame(Number(Q.get('seed') || 3), 'smart'); // title screen: the AI plays behind the menu
  setMode('title');
  const sv = loadSave(); $('continue').hidden = !sv;
  if (sv) $('continue').textContent = `Continue run · jump ${sv.jump + 1} of ${totalJumps(sv)}`;
  syncDev(); syncSound();
  if (hasApi()) duelApi.available().then(ok => { vsOk = ok; $('vs-go').hidden = !ok; }); // the dev server has no relay
  if (window.DEEPLINE_VERSION) $('ver').innerHTML = `${window.DEEPLINE_VERSION} · <a href="versions" target="_top">all versions</a>`;
  if (Q.get('dev') && Q.get('at')) devStart(Q.get('at'), Q.get('fleet') || 'auto');
  else if (Q.get('play') === '1') start(false);
  requestAnimationFrame(frame);
  // ---------- test hooks (used by tools/dl.py and the e2e tests) ----------
  window.__dl = {
    overlay: () => (ui && ui.ov) || '', keyOf, cap, keyRows: () => KEYS.map((k) => ({ id: k.id, key: keyOf(k.id), scope: k.scope })), helpRows: () => helpRows(), rebind: (id, key) => { setBinding(id, key); kv.set('deepline.keys', JSON.stringify(getOverrides())); fillCaps(); if (ui.ov) ovRender(); }, setOre: (n) => { sim.player.ore = n; }, setCrystal: (n) => { sim.player.crystal = n; }, log: () => sim.log.map(c => ({ ...c })),
    hangarStep: (n) => hangarStep(n), ready: true, version: 'run-2026-12-30', storage: () => kv.where, dev: (where, fleet) => { dev = true; syncDev(); devStart(where, fleet); }, upgrade: (part) => { const ok = hangarUpgrade(run, part); if (ok) hangarRefresh(); return ok; }, sound: () => ({ sfxVol: sfx.sfxVol, musicVol: sfx.musicVol, on: sfx.on, started: sfx.started, music: sfx.music, mood: sfx.mood, musicStyle: sfx.musicStyle, sfxStyle: sfx.sfxStyle }), run: () => run, save: () => (loadSave()), resume: () => start(true), hangar: (w) => hangarAct(w), pick: (i) => chooseReward(i), leave, node: (id) => { if (chooseNode(run, id)) { save(); enter(); return true; } return false; },
    pilot: () => ({ ...pilot, rank: rankOf(pilot.xp).rank }), setPilot: (xp) => { pilot.xp = xp; savePilot(); pilotHtml(); }, hard: (on) => { heatSel = on ? 1 : 0; pilotHtml(); }, heat: (n, m = '') => { heatSel = n; mutSel = m; pilotHtml(); },
    sendGhostForTest: () => sendGhost(),
    vs: () => vs && { st: { ...vs.st }, m: vs.summary(), hash: vs.hash(), turns: vs.turns(), log: vs.s.log.length, seed: vs.s.seed }, vsOk: () => vsOk, lobby: () => lobby(), vsOpen: () => vsOpen(), vsJoin: (r) => vsJoin(r), setSpeed: (x) => { speed = x; }, pauseMenu: () => ({ open: pmOpen(), mode }), speed: () => speed, mode: () => mode, level: (id) => sectorLevel(run.map.flat().find(n => n.id === id), run.jump + 1, run.heat || 0), rarity: (id) => CARDS.find(c => c.id === id).rarity, start: (m) => start(false, m), eventPick: (i) => eventPick(i), state: () => summary(sim), hash: () => hash(sim),
    step: (seconds) => { const n = Math.round(seconds / DT); for (let i = 0; i < n && (sim.phase === 'play' || i < 200); i++) { if (bot) for (const c of bot(sim)) command(sim, c); step(sim); } for (const e of sim.events) fx.onEvent(e, sim); sim.events.length = 0; if (mode === 'play') hud(true); return summary(sim); },
    cmd: (c) => act(c), hold: (on = true) => { hold = on; }, setBot: (name) => { bot = name ? BOTS[name]() : null; },
    redraw: () => { if (mode === 'map') renderMap(); }, // test hook (PER-349): draw the map again after a test changed a node
    finish: () => { if (mode === 'play' && sim.phase !== 'play') duelEnd(); return mode; },
    worldToScreen: (x, y) => R.toScreen(x, y), colourCount: () => R.colourCount(),
    perfLog: (clear) => { const l = perf.log; if (clear) perf.log = []; return l; },
    perf: () => ({ frames: perf.frames, simMs: +(perf.sim / Math.max(1, perf.frames)).toFixed(2), hudMs: +(perf.hud / Math.max(1, perf.frames)).toFixed(2), drawMs: +(perf.draw / Math.max(1, perf.frames)).toFixed(2), avgMs: +(perf.ms / Math.max(1, perf.frames)).toFixed(2), worstMs: +perf.worst.toFixed(1) }),
    runs: () => JSON.parse(kv.get('deepline.runs') || '[]'),
    objective: () => $('obj-text').textContent, damage: (kind, frac) => { for (const u of sim.units) if (u.kind === kind) u.hp = Math.max(1, kind === 'spine' && frac >= 1 ? 0 : u.hp - u.maxhp * frac); sim.units = sim.units.filter(u => u.hp > 0); },
    spawnHive: (vk, n = 1) => { for (let i = 0; i < n; i++) spawnHive(sim, vk); },
    units: () => sim.units.map(u => ({ id: u.id, kind: u.kind, v: u.v, side: u.side, x: Math.round(u.x), y: Math.round(u.y), hp: Math.round(u.hp), maxhp: u.maxhp, elite: u.elite, lock: u.lock })),
    rdrones: () => sim.rdrones.map(d => ({ x: Math.round(d.x), y: Math.round(d.y), target: d.target, healing: d.healing })),
  };
}
boot();
