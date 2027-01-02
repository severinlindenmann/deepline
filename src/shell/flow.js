// The run: title -> mothership choice -> map -> duel -> hangar -> map ... -> boss; ghost fleets; autopilot switch and hangar.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { summary } from '../sim/duel.js';
import { AUTO_PLANS, AUTO_SWITCH_TEXT, TRAITS, NODE_TYPES, SHOP, OUTPOST, HEAT, CADET, MOTHERSHIPS, MOTHERSHIP_KEYS, COMBAT_KINDS, BRANCH_MARK } from '../sim/data.js';
import { RANKS, rankOf, sectorXp, lostXp, addXp, heatWon, easyAvailable, coresFor } from '../sim/pilot.js';
import { bountyFor } from '../sim/run.js';
import { nextText } from '../ui/bounty.js';
import { newRun, chooseNode, duelSetup, finishDuel, availableNodes, currentNode, pressure, totalJumps, cleanGhost, ghostFor, buyCrystal, cardPrice, outpostNet, outpostFlow, motherOf } from '../sim/run.js';
import { leanDuelSetup } from '../sim/lean.js';
import { kv } from '../kv.js';
import { spriteDataUrl } from '../render/sprites.js';
import { planetUrl, drawRoutes } from '../ui/look.js';
import { nodeCard } from '../ui/nodecard.js';
import { cardButton, cardBar, relicOffer, moduleOffer, cardChips } from '../ui/cardui.js';
import { cap } from '../ui/keys.js';
import { Q, $, put, sfx, savePilot, save, loadSave, newGame, setMode } from './core.js';
// ---------- the run: title -> map -> duel -> hangar -> map ... -> boss ----------
// Ghost fleets (PER-295): at the end of a run the final fleet goes to the server; a new run asks for another player's fleet.
const hasApi = () => kv.where === 'server' || !!window.DEEPLINE_VERSION; // the released app has api/ghost; the dev server does not
function pid() { let p = kv.get('deepline.pid'); if (!p) { p = Array.from({ length: 12 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[(Math.random() * 31) | 0]).join(''); kv.set('deepline.pid', p); } return p; }
async function fetchGhost(day) {
  if (!hasApi() || Q.get('ghost') === 'off') return null;
  try { const r = await fetch('api/ghost?pid=' + pid() + (day ? '&day=' + day : ''), { cache: 'no-store' }); const j = await r.json(); return cleanGhost(j.ghost); } catch (e) { return null; }
}
function sendGhost() {
  if (!hasApi() || S.run.dev || S.run.ghostSent || Q.get('bot')) return;
  const best = A.bestRun && A.bestRun(), f = best ? best.fleet : S.run.fleet; if (!COMBAT_KINDS.some(k => f[k] > 0)) return;
  S.run.ghostSent = true; save(); // PER-326: your best fleet of the Hall of fleets goes out as your ghost
  fetch('api/ghost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid: pid(), name: rankOf(S.pilot.xp).name, rank: rankOf(S.pilot.xp).rank, jump: best ? best.jump : S.run.jump, won: best ? best.won : S.run.phase === 'won', fleet: f }) }).catch(() => {});
}
// A new run first asks for the mothership (PER-339), unless the address names one (?mother=bulwark) or the game starts at once (?play=1).
S.shipMode = 'full';
const NAMES = { fighter: 'Fighter', swarmling: 'Swarm x3', dart: 'Dart', anvil: 'Anvil', longbow: 'Longbow', mender: 'Mender', raider: 'Raider', hook: 'Hook', salvager: 'Salvager', minelayer: 'Minelayer', flare: 'Flare', hauler: 'Hauler', merc: 'Mercenary', heavy: 'Mk II', elite: 'Mk III', miner: 'Miner', ...BRANCH_MARK };
// Motherships past the first four open with pilot rank (MOTHERSHIPS.rank). A named mothership in the address (?mother=, tests) and dev mode skip the lock.
const rankNow = () => rankOf(S.pilot.xp).rank;
const shipOpen = (id) => !(MOTHERSHIPS[id].rank > rankNow()) || Q.get('dev') === '1' || !!Q.get('mother') || S.dev;
const lastMother = () => { const m = kv.get('deepline.mother'); return MOTHERSHIPS[m] && shipOpen(m) ? m : 'prospector'; };
function chooseShip(runMode) {
  S.shipMode = runMode || Q.get('mode') || 'full';
  const last = lastMother();
  $('ms-sub').textContent = S.shipMode === 'quick' ? 'Quick run · 3 sectors' : 'Full run';
  $('ms-list').innerHTML = MOTHERSHIP_KEYS.map((id, i) => { const M = MOTHERSHIPS[id];
    const open = shipOpen(id), rk = RANKS.find(r => r.rank === M.rank);
    return `<button class="ms ${id === last ? 'last' : ''} ${open ? '' : 'locked'}" data-ms="${id}" ${open ? '' : 'data-locked="1" title="Locked until you reach this pilot rank"'}><span class="art"><img src="${spriteDataUrl(M.look, 2)}" alt=""></span><b>${M.name}</b><span class="msrule">${M.rule}</span><span class="weak">Weak: ${M.weak}</span>`
      + `<span class="roster">${['miner', ...M.ships].map(k => `<img src="${spriteDataUrl(k, 2)}" alt="" title="${NAMES[k]}">`).join('')}</span><span class="tag">${!open ? `Locked · pilot rank ${M.rank}${rk ? ' (' + rk.name + ')' : ''}` : id === last ? 'Last flown · ' + cap('launch') : ''}</span><kbd>${cap('ms' + (i + 1))}</kbd></button>`; }).join('');
  for (const b of document.querySelectorAll('[data-ms]')) b.onclick = () => { if (shipOpen(b.dataset.ms)) start(false, S.shipMode, b.dataset.ms); else { sfx.play('nope'); A.nudge(null, b); A.toast(`Reach pilot rank ${MOTHERSHIPS[b.dataset.ms].rank} to fly the ${MOTHERSHIPS[b.dataset.ms].name}`, 'warn'); } };
  setMode('ships');
}
// "New run" after a run: the same mothership again, no choice screen (one click; the title screen has the choice)
function again() { start(false, undefined, (S.run && S.run.mother) || lastMother()); }
function start(resume, runMode, mother) {
  if (!resume && !mother && !Q.get('mother') && Q.get('play') !== '1') { chooseShip(runMode); return; }
  mother = mother || Q.get('mother') || lastMother();
  if (MOTHERSHIPS[mother]) kv.set('deepline.mother', mother);
  const seed = Number(Q.get('seed') || ((Math.random() * 1e6) | 0));
  const rank = rankOf(S.pilot.xp).rank, m = runMode || Q.get('mode') || 'full';
  S.run = resume ? loadSave() : newRun(seed, rank, S.heatSel, S.mutSel, m, mother, S.pilot.lab);
  if (!S.run) S.run = newRun(seed, rank, S.heatSel, S.mutSel, m, mother, S.pilot.lab);
  if (!resume && S.easySel && !(S.run.heat > 0) && easyAvailable(S.pilot)) S.run.easy = true; // PER-411 D: Easy, picked on the title after a lost run
  if (!resume && (Q.get('play') !== '1' || Q.get('autolock') === '1')) S.run.autoLock = true; // PER-409: a player's run earns the Autopilot card first; tests with play=1 keep it open
  // Cadet help (PER-366): until the first won run, Heat 0 starts gentler (sectorLevel). Tests and bots start with play=1 and keep the
  // normal hive unless they ask for it with cadet=1; cadet=0 turns it off.
  const cadetQ = Q.get('cadet'), cadetOn = cadetQ === '1' || (cadetQ !== '0' && Q.get('play') !== '1' && !Q.get('bot'));
  if (!resume && cadetOn && !(S.run.heat > 0) && !(S.pilot.wins > 0)) S.run.cadet = true; // the map says so (net-line); toasts only show in a duel
  meetGhost(); save(); enter();
}
// A new run asks the server for a rival's fleet; the daily run asks for a fleet flown the same day (PER-326)
function meetGhost() {
  if ('ghost' in S.run) return;
  S.run.ghost = Q.get('fakeghost') ? cleanGhost({ name: 'Test pilot', rank: 1, fleet: { fighter: 4, heavy: 1, elite: 0 } }) : null;
  if (!S.run.ghost && !Q.get('fakeghost')) { const mine = S.run; fetchGhost(mine.daily && mine.daily.day).then(g => { if (g && S.run === mine && !mine.ghost) { mine.ghost = g; save(); } }); }
}
function enter() {
  if (S.run && S.run.lean) { A.leanEnter(); return; } // PER-418
  if (S.run.phase === 'map') {
    if (Q.get('play') === '1' && Q.get('map') !== '1' && S.run.jump === 0) chooseNode(S.run, (['quiet', 'rich', 'nest'].map(t => availableNodes(S.run).find(n => n.trait === t && n.type === 'fight')).find(Boolean) || availableNodes(S.run).find(n => n.type === 'fight') || availableNodes(S.run)[0]).id); // PER-413: a seed with no quiet, rich or nest first sector took any fight
    else { renderMap(); setMode('map'); mapToNow(); return; } // PER-357: scroll now, not a frame later (a late frame left the boss column outside the strip)
  }
  if (S.run.phase === 'event') { A.renderEvent(); setMode('event'); return; }
  if (S.run.phase === 'duel') { save(); startDuel(); }
  else if (S.run.phase === 'hangar') { renderHangar(); setMode('hangar'); }
  else if (S.run.phase === 'won') { A.runEnd(true); }
  else if (S.run.phase === 'lost') { A.runEnd(false); }
}
S.retrySnap = null; // PER-317: the run as it was when the duel began, for "Retry this sector"
function startDuel() {
  S.retrySnap = S.run.dev ? null : JSON.stringify(S.run);
  newGame(0, Q.get('bot'), S.run.lean ? leanDuelSetup(S.run) : duelSetup(S.run));
  setMode('play');
}
function duelEnd() {
  if (S.ui.ended) return; S.ui.ended = true;
  if (S.run && S.run.lean) { A.leanDuelEnd(); return; } // PER-418
  const won = S.sim.phase === 'won', m = summary(S.sim), st = m.stats;
  const cpm = Math.round(S.sim.log.length / Math.max(1, m.t / 60));
  A.logRun({ at: new Date().toISOString(), sector: currentNode(S.run).name, jump: S.run.jump + 1, seed: S.sim.seed, won, t: m.t, cpm, stats: st, cmds: A.countCmds(S.sim.log) });
  S.ui.last = { won, t: m.t, st, cpm, name: currentNode(S.run).name };
  const node = currentNode(S.run), xp = S.run.dev ? 0 : won ? sectorXp(S.run, node) : lostXp(S.run);
  finishDuel(S.run, S.sim);
  // PER-325: data cores for a won sector (and the run win and kept bounties when the run is over), and the codex
  if (!S.run.dev) {
    let c = won ? coresFor(S.run, 'sector', node) : 0;
    if (S.run.phase === 'won') c += coresFor(S.run, 'win') + (S.run.stats.bounties || 0) * coresFor(S.run, 'bounty');
    if (c) { S.pilot.cores += c; S.run.coresGained = (S.run.coresGained || 0) + c; savePilot(); }
    A.noteCodex(S.run, S.sim);
  }
  if (xp) {
    const r = addXp(S.pilot, xp); S.run.xpGained = (S.run.xpGained || 0) + xp; if (r.rankUp) S.run.rankUp = r.rankUp.rank;
    if (S.run.phase === 'won' || S.run.phase === 'lost') { S.pilot.runs++; if (S.run.phase === 'won') { S.pilot.wins++; S.run.heatOpened = heatWon(S.pilot, S.run, HEAT.length); } }
    savePilot();
  }
  save(); enter();
}
const chips = (ids, relics = []) => cardChips(ids, relics);
function nodeLabel(n) {
  const t = TRAITS[n.trait] || {};
  if (n.boss) return 'Act boss';
  if (n.type === 'fight') return t.label;
  if (n.type === 'elite') return 'Elite · ' + t.label;
  return NODE_TYPES[n.type].label;
}
S.touchPointer = false; // set by the last pointer on the screen (PER-349)
function nodeSheet() { let e = document.getElementById('node-sheet'); if (!e) { e = document.createElement('div'); e.id = 'node-sheet'; e.className = 'ncard'; e.hidden = true; document.body.appendChild(e); } return e; }
function unpeek() { for (const o of document.querySelectorAll('.node.peek')) o.classList.remove('peek'); const e = document.getElementById('node-sheet'); if (e) e.hidden = true; }
document.addEventListener('pointerdown', (e) => { S.touchPointer = e.pointerType === 'touch'; if (!e.target.closest('.node')) unpeek(); }, true);
// the phone map scrolls sideways: show the current column (needs the map screen visible to measure)
function mapToNow() { const m = $('map'), cur = m.querySelector('.mcol.now'); if (cur && m.scrollWidth > m.clientWidth) m.scrollLeft = Math.max(0, cur.offsetLeft - 8); }
function renderMap() {
  const jump = S.run.jump, avail = availableNodes(S.run).map(n => n.id), boss = S.run.map.length - 1;
  const visited = S.run.history.map(h => h.node);
  $('map-sub').textContent = `${S.run.mode === 'quick' ? 'Quick run' : 'Act 1'} · jump ${jump + 1} of ${totalJumps(S.run)}`;
  $('map-title').textContent = jump >= boss ? 'The hive heart is waiting' : 'Choose the next stop';
  const pr = pressure(S.run); $('pressure-bar').style.width = Math.max(4, pr) + '%'; $('pressure-n').textContent = pr + ' %'; $('map').style.setProperty('--pr', pr);
  $('map').innerHTML = `<div id="map-you"><img src="${spriteDataUrl(motherOf(S.run).look, 2)}" alt=""><span>Your fleet</span></div>` + S.run.map.map((col, c) => {
    const cls = c < jump ? 'taken' : c === jump ? 'now' : '';
    return `<div class="mcol ${cls}"><div class="lbl">${c === boss ? 'Boss' : 'Sector ' + (c + 1)}${c < jump ? (col.some(n => visited.includes(n.id) && (n.type === 'fight' || n.type === 'elite')) ? ' · your outpost' : ' · passed') : ''}</div>` + col.map(n => {
      const t = TRAITS[n.trait] || {}, won = visited.includes(n.id), type = n.boss ? 'boss' : n.type || 'fight', fightish = type === 'fight' || type === 'elite';
      const px = !won && !n.boss && n.price && (motherOf(S.run).market || n.trait === 'market') ? n.price : 0; // the market price of the sector (Guild: every sector, others: Market sectors)
      const d = nodeCard(n, type, nodeLabel(n), (ghostFor(S.run, n) ? `<br>Ghost fleet of ${S.run.ghost.name} guards it.` : '') + (px ? `<br>Ore sells here at x${px.toFixed(2)}.` : ''), won ? null : bountyFor(S.run, n));
      const pic = won ? 'won' : n.boss ? 'boss' : fightish && type === 'fight' ? n.trait : type;
      return `<button class="node ${type} ${fightish ? n.trait || '' : ''} ${won ? 'visited' : ''}" data-node="${n.id}" data-to="${(n.links || []).join(' ')}" ${avail.includes(n.id) ? '' : 'disabled'}><img class="pl" src="${planetUrl(pic, c === jump ? 9 : 7)}" alt=""><b>${n.name}</b><span class="tag">${nodeLabel(n)}</span>${px ? `<span class="px ${px >= 1.2 ? 'hi' : px < 0.9 ? 'lo' : ''}" title="Price of ore here">x${px.toFixed(2)}</span>` : ''}<small class="ncard">${d}</small>${avail.includes(n.id) ? `<kbd>${cap('node' + (avail.indexOf(n.id) + 1))}</kbd>` : ''}</button>`;
    }).join('') + '</div>';
  }).join('');
  requestAnimationFrame(() => { mapToNow(); drawRoutes($('map')); });
  // PER-349: on touch the first tap on a sector shows its detail card (a sheet at the bottom of the screen), the second tap jumps; mouse and keys jump at once
  unpeek();
  for (const b of document.querySelectorAll('[data-node]')) {
    b.onmouseenter = b.onfocus = () => { if (S.touchPointer) return; const sh = nodeSheet(), r = b.getBoundingClientRect(); sh.innerHTML = b.querySelector('small.ncard').innerHTML; sh.className = 'ncard float'; sh.hidden = false; const w = sh.offsetWidth, h = sh.offsetHeight; sh.style.left = Math.max(8, r.right + 10 + w > innerWidth ? r.left - w - 10 : r.right + 10) + 'px'; sh.style.top = Math.max(8, Math.min(r.top, innerHeight - h - 8)) + 'px'; };
    b.onmouseleave = b.onblur = () => { if (!S.touchPointer) nodeSheet().hidden = true; };
  }
  for (const b of document.querySelectorAll('[data-node]')) b.onclick = () => {
    if (S.touchPointer && !b.classList.contains('peek')) { unpeek(); b.classList.add('peek'); const sh = nodeSheet(); sh.className = 'ncard'; sh.style.left = sh.style.top = ''; sh.innerHTML = b.querySelector('small.ncard').innerHTML; sh.hidden = false; return; }
    unpeek(); nodeSheet().hidden = true;
    if (chooseNode(S.run, b.dataset.node)) { sfx.play('jump'); save(); enter(); }
  };
  { const nx = nextText(S.run); $('map-next').hidden = !nx.length; $('map-next').innerHTML = nx.length ? `<b>Next sector:</b> ${nx.join(', ')}.` : ''; }
  const net = outpostNet(S.run);
  $('net-line').textContent = net.length ? `Outpost network: ${net.length} outpost${net.length === 1 ? '' : 's'}, ${Math.max(0, net.length - 1)} link${net.length === 2 ? '' : 's'}, ${outpostFlow(S.run).toFixed(1)} ore per second in every duel` : 'Take a sector and it becomes an outpost that sends you ore.';
  if (S.run.cadet && S.run.jump < 2) $('net-line').textContent += ` ${CADET.name}: ${CADET.text.charAt(0).toLowerCase()}${CADET.text.slice(1)}`;
  $('net').innerHTML = net.map((o, i) => `${i ? '<i class="nlink"></i>' : ''}<span class="nd">${o.name}<small>${OUTPOST[o.type].name} · ${o.flow.toFixed(1)}/s</small></span>`).join('');
  $('map-cards').innerHTML = (S.run.cards.length ? '<span class="lbl" style="width:100%;text-align:center">Your cards</span>' : '') + chips(S.run.cards, S.run.relics);
}
// Autopilot switch: a big ON / OFF state (PER-314), also on the phone button
function autoState(m) {
  const v = Object.values(m.auto), all = v.every(Boolean), any = v.some(Boolean), t = all ? 'ON' : any ? 'PART' : 'OFF', lock = !!m.autoLock;
  put('auto-b', lock ? 'Auto locked' : 'Auto ' + t, 'textContent'); put('auto-s', lock ? 'earn the Autopilot card' : all ? 'autopilot is on' : any ? 'some parts on' : 'tap to turn on', 'textContent'); put('auto-state', lock ? 'LOCKED' : t, 'textContent');
  $('b-auto').classList.toggle('on', any); $('b-auto').classList.toggle('full', all); $('auto-state').classList.toggle('on', any); $('b-auto').classList.toggle('locked', lock);
  $('g-auto').classList.toggle('locked', lock);
  // PER-409: what each switch enables, and the plan the autopilot follows (plain words; the plan's weak spot is shown too)
  const keys = Object.keys(AUTO_PLANS), cur = m.plan || 'balanced', bp = $('b-plan');
  if (!bp.onclick) {
    bp.onclick = () => { const k = Object.keys(AUTO_PLANS), i = k.indexOf((S.sim.player.plan || 'balanced')); A.act({ type: 'autoplan', plan: k[(i + 1) % k.length] }); };
    for (const b of document.querySelectorAll('[data-auto]')) b.title = AUTO_SWITCH_TEXT[b.dataset.auto];
    const h = $('auto-help'), g = $('g-auto'); document.body.appendChild(h); // outside the bar: its clip-path would cut the popover
    const show = (on) => h.classList.toggle('show', on);
    g.addEventListener('mouseenter', () => show(true)); g.addEventListener('mouseleave', () => show(false)); g.addEventListener('focusin', () => show(true)); g.addEventListener('focusout', () => show(false));
  }
  put('b-plan', 'Plan: ' + AUTO_PLANS[cur].name, 'textContent'); bp.title = keys.map(k => `${AUTO_PLANS[k].name}: ${AUTO_PLANS[k].text} Weak spot: ${AUTO_PLANS[k].weak}`).join('\n') + '\n(click for the next plan)';
  const pl = AUTO_PLANS[m.plan || 'balanced'];
  put('auto-help', lock ? 'Pick the Autopilot core card after a sector to unlock it.' : `<b>Plan ${pl.name}:</b> ${pl.text} <i>Weak spot: ${pl.weak}</i><u>${Object.values(AUTO_SWITCH_TEXT).map(x => '<span>' + x.replace(':', '</span> ')).join('<br>')}</u>`, 'innerHTML');
}
function hangarStep(n) {
  n = Math.max(1, Math.min(3, n));
  document.querySelector('.hangar').dataset.step = n;
  for (const b of document.querySelectorAll('[data-hgstep]')) { b.classList.toggle('on', +b.dataset.hgstep === n); b.classList.toggle('todo', +b.dataset.hgstep === 3 && !S.run.offerPicked); }
  return n;
}
function renderHangar() {
  const l = S.ui.last || { st: { kills: 0, lost: 0, ore: 0 }, t: 0, name: '' };
  $('hg-sub').textContent = S.run.hangarNote ? `${S.run.hangarNote} · jump ${S.run.jump} of ${totalJumps(S.run)}` : `${l.name} clear · jump ${S.run.jump} of ${totalJumps(S.run)}`;
  const stop = !!S.run.hangarNote && !S.run.hangarNote.startsWith('Elite');
  $('hg-stats').innerHTML = stop ? '' : [['Time', A.fmt(l.t)], ['Hive kills', l.st.kills], ['Ships lost', l.st.lost], ['Salvage', '+' + (S.run.salvage || 0) + ' ore']].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  { const bn = S.run.bountyNote, el = $('hg-bounty'); el.hidden = !bn; el.className = bn ? (bn.kept ? 'kept' : 'failed') : ''; el.textContent = bn ? bn.text : ''; }
  A.hangarRefresh(); hangarStep(1);
  $('rewards').className = S.run.offer.length === 4 ? 'four' : '';
  renderRewards();
}
function renderRewards() {
  const shop = !!S.run.shop;
  $('rewards').innerHTML = S.run.offer.map((id, i) => { const sold = shop && (S.run.sold || []).includes(id); return cardButton(S.run, id, i, { shop, sold, price: shop ? (sold ? 'bought' : cardPrice(id) + ' ore') : '' }); }).join('')
    + (shop ? `<button class="act" id="shop-crystal"><b>Crystal</b><small>${SHOP.crystal} ore · up to ${SHOP.crystalMax} here</small></button>` : '')
    + (!S.run.offer.length ? '<p class="hg-explain">No card here. Spend your ore on ships and parts, then fly on.</p>' : '');
  for (const b of document.querySelectorAll('[data-r]')) b.onclick = () => A.chooseReward(+b.dataset.r);
  for (const l of document.querySelectorAll('[data-lock]')) l.onclick = (e) => { e.stopPropagation(); A.cardLock(+l.dataset.lock); };
  renderCardBar();
  const cb = $('shop-crystal'); if (cb) cb.onclick = () => { if (buyCrystal(S.run)) { sfx.play('upgrade'); A.hangarRefresh(); renderRewards(); save(); } else { sfx.play('nope'); A.nudge(null, cb); } };
  A.syncReward();
}

// PER-323: relics of an elite sector above the cards, reroll and lock below them
function renderCardBar() {
  $('hg-relics').innerHTML = relicOffer(S.run) + moduleOffer(S.run);
  for (const b of document.querySelectorAll('[data-modfind]')) b.onclick = () => A.modulePick(+b.dataset.modfind);
  for (const b of document.querySelectorAll('[data-relic]')) b.onclick = () => A.relicPick(+b.dataset.relic);
  $('hg-cardbar').innerHTML = cardBar(S.run);
  const rr = $('hg-reroll'); if (rr) rr.onclick = () => A.cardReroll();
}
Object.assign(A, { renderCardBar, hasApi, pid, meetGhost, sendGhost, NAMES, lastMother, again, start, enter, startDuel, duelEnd, chips, renderMap, autoState, hangarStep, renderHangar, renderRewards });
