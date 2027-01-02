// HUD: top and bottom bar, build queue, toasts, hive hints; run log (telemetry).
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { buildCost, summary, mergeOptions, shipOf, craftBlocked } from '../sim/duel.js';
import { TELEGRAPH, OVERDRIVE, TRAITS, SMELTER, MARK } from '../sim/data.js';
import { branchOf } from '../sim/branch.js';
import { branchPickHtml } from '../ui/branches.js';
import { kv } from '../kv.js';
import { BOUNTIES } from '../sim/data.js';
import { bountyState } from '../sim/run.js';
import { bountyHud, nextText } from '../ui/bounty.js';
import { cap, capNote } from '../ui/keys.js';
import { currentObjective, OBJECTIVES, keyText } from '../ui/tutorial.js';
import { FIRST_HINTS, seenHints, markHint } from '../ui/firsthints.js';
import { Q, $, put, sfx, TOUCH } from './core.js';
import { spriteDataUrl } from '../render/sprites.js';
// ---------- HUD ----------
function hud(force) {
  if (!force && S.wall - S.ui.lastHud < 0.08) return; // summary() is not free: only build it when the HUD is redrawn (about 12 times a second)
  const m = summary(S.sim), lean = !!(S.run && S.run.lean);
  S.ui.lastHud = S.wall;
  put('ore', m.ore, 'textContent'); put('ore-flow', m.outFlow ? `+${m.outFlow.toFixed(1)}/s from outposts` : '', 'textContent'); put('crystal', m.crystal, 'textContent');
  $('alloy-box').hidden = m.alloy === null; if (m.alloy !== null) put('alloy', m.alloy, 'textContent');
  $('scrap-box').hidden = m.scrap === null; if (m.scrap !== null) { put('scrap', m.scrap, 'textContent'); $('b-rebuild').classList.toggle('off', craftBlocked(S.sim, 'rebuild') !== ''); } // Scrapper (PER-341)
  put('fleet', `${m.fighters} · ${m.heavies} · ${m.elites}`, 'textContent');
  put('fl-n-fighter', m.fighters, 'textContent'); put('fl-n-heavy', m.heavies, 'textContent'); put('fl-n-elite', m.elites, 'textContent');
  put('miners', m.miners, 'textContent');
  if (S.ui.minersPrev > m.miners && S.mode === 'play' && !lean) toast(`A miner was lost, so less ore. Build another${capNote('miner')}`, 'warn');
  S.ui.minersPrev = m.miners;
  const mom = S.sim.units.find(u => u.kind === 'mother'), core = S.sim.units.find(u => u.kind === 'core');
  $('mother-bar').style.width = (mom ? mom.hp / mom.maxhp * 100 : 0) + '%';
  $('core-bar').style.width = (core ? core.hp / core.maxhp * 100 : 0) + '%';
  const nm = S.sim.level.name || 'Hive outpost';
  put('obj-name', lean ? A.leanName() : S.run ? nm : 'Deepline', 'textContent'); put('mother-n', (mom ? Math.round(mom.hp / mom.maxhp * 100) : 0) + ' %', 'textContent');
  const bossTag = !m.boss ? '' : m.enraged ? ' · last stand' : m.bossPhase === 2 ? (m.shieldUp > 0 ? ' · phase 2 · SHIELD UP' : ` · phase 2 · shield in ${Math.ceil(m.shieldIn)} s`) : ' · phase 1' + (m.regrowing ? ` · ${m.regrowing} spine${m.regrowing > 1 ? 's' : ''} regrowing` : '');
  put('core-label', (m.boss ? nm + bossTag : m.enraged ? 'Hive outpost · enraged' : 'Hive outpost') + (m.spines ? ` · ${m.spines} ${m.mortars ? 'guns' : m.spines > 1 ? 'spines' : 'spine'}${m.boss ? '' : ' guard the core'}` : ' · core open') + (lean ? ((c) => c ? ` · ${Math.max(1, Math.round(c.hp / c.maxhp * 100))} %` : '')(S.sim.units.find(u => u.kind === 'core')) : ''), 'textContent'); // PER-418: the hive bar says how much is left
  const drones = S.sim.units.filter(u => u.kind === 'drone' && u.wave).length;
  if (m.convoys > (S.ui.convoySeen || 0)) { const cv = S.sim.units.find(u => u.kind === 'convoy'); toast(`Hive convoy with ${cv ? cv.cargo : '?'} ore and escorts: kill it before it reaches the core` + (S.sim.mods.plunder ? ' (plunder it!)' : ''), 'warn'); }
  S.ui.convoySeen = m.convoys;
  if (m.enraged && !m.boss && S.ui.enragedSim !== S.sim) { S.ui.enragedSim = S.sim; toast('Overtime: the hive is enraged, its swarms come bigger and faster. Break the core now.', 'warn'); } // PER-359
  if (m.waves > S.ui.waveSeen && S.sim.phase === 'play') {
    S.ui.waveSeen = m.waves; const am = S.sim.units.filter(u => u.elite === 1 && u.wave).length, vi = S.sim.units.filter(u => u.elite === 2 && u.wave).length;
    toast(`Swarm of ${Math.round(S.sim.hive.waveSize / S.sim.level.hive.waveGrow)} drones incoming` + (am || vi ? ` · ${[am && am + ' amber', vi && vi + ' violet'].filter(Boolean).join(', ')} elite` : ''), 'warn');
  }
  sfx.setMood(m.boss ? 'boss' : drones > 0 ? 'fight' : 'play');
  if (m.waves > 0 && drones === 0 && !S.ui.waveClearedAt) S.ui.waveClearedAt = m.t;
  const over = S.sim.phase !== 'play'; // PER-359: after the last blow the banners say the result, not the next swarm
  if (over && S.ui.overSim !== S.sim) { S.ui.overSim = S.sim; toast(S.sim.phase === 'won' ? 'Hive core destroyed: sector won' : 'Mothership lost'); }
  if (over) put('wave', S.sim.phase === 'won' ? 'hive core destroyed' : 'mothership lost', 'textContent');
  else put('wave', drones ? `${drones} drones attacking` : m.nextWave <= TELEGRAPH.lead && !m.enraged ? `swarm of ${m.nextWaveSize} in ${Math.ceil(m.nextWave)} s` : `next swarm in ${Math.ceil(m.nextWave)} s`, 'textContent');
  $('wave').classList.toggle('hot', !over && (drones > 0 || m.nextWave < TELEGRAPH.lead));
  put('recall-what', lean ? 'Recall' : m.recall ? 'Miners to work' : 'Recall miners', 'textContent'); put('recall-sub', lean ? 'fleet home' : m.recall ? 'miners are home' : 'home, repair field', 'textContent');
  $('b-recall').classList.toggle('active', m.recall);
  for (const b of document.querySelectorAll('[data-auto]')) b.classList.toggle('on', !!m.auto[b.dataset.auto]);
  A.autoState(m);
  A.paintRoster(m);
  { const mc = buildCost(S.sim, 'miner'); $('b-miner').classList.toggle('off', m.ore < mc); put('miner-cost', mc + ' ore', 'textContent'); }
  const mo = mergeOptions(S.sim), br = branchOf(S.sim), last = mo[mo.length - 1];
  $('b-merge').classList.toggle('off', !mo.length);
  // PER-322: the Merge button says what it makes (the chosen Mk II branch, a Mk III, or its evolution); the three branch buttons beside it
  const to = last ? S.sim.evo[last.to] || last.to : '', cost = last && last.crystal ? (shipOf(S.sim).alloy ? `, ${shipOf(S.sim).mk3 || SMELTER.mk3} alloy` : ', 1 crystal') : '';
  put('merge-what', last ? (last.to === 'fighter' ? '3 Swarmlings to Mk I' : `to ${MARK[to] || to}${cost}`) : shipOf(S.sim).main === 'swarmling' ? 'need 3 Swarmlings' : 'need 2 alike', 'textContent');
  const can = mergeOptions(S.sim, br).some(m => m.branch), key = br + (can ? '+' : '-') + innerWidth + 'x' + innerHeight; // PER-413: the bar is placed again after a resize or turn (it stayed at its first place, below a phone landscape screen)
  if ($('b-branch') && S.ui.branchKey !== key) {
    S.ui.branchKey = key; $('b-branch').innerHTML = branchPickHtml(br, can);
    const mb = $('b-merge').getBoundingClientRect(), ab = $(lean ? 'lean-bar' : 'actions').getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).zoom) || 1; // float above the Merge button (the bar clips what is outside it)
    $('b-branch').style.setProperty('--bx', Math.round(mb.left / z) + 'px'); $('b-branch').style.setProperty('--by', Math.round(ab.top / z - 40) + 'px'); messageLane();
  }
  const odPct = m.odLeft > 0 ? m.odLeft / m.odTotal * 100 : m.overdrive;
  $('od-ring').style.setProperty('--p', Math.round(odPct));
  const odLeftToFull = Math.ceil((OVERDRIVE.max - m.overdrive) / (OVERDRIVE.perSecond * (S.sim.mods.odRate || 1)));
  put('od-sub', lean && m.odLeft <= 0 && m.overdrive >= 100 ? 'ready: 2x fire' : m.odLeft > 0 ? `${m.odMode === 'bulwark' ? 'Bulwark ' : ''}${m.odLeft.toFixed(0)} s left` : m.overdrive >= 100 ? 'ready: Burst or Bulwark' : `full in ${odLeftToFull} s`, 'textContent');
  $('b-od').classList.toggle('run', m.odLeft > 0);
  if (m.overdrive < 100 || m.odLeft > 0) $('od-ask').hidden = true; // PER-410: the pick closes when Overdrive is not ready
  if (S.run && S.run.branchAsked) $('branch-ask').hidden = true;
  A.paintOrder(m.formation, m.stance);
  $('b-od').classList.toggle('ready', m.overdrive >= 100 && m.odLeft <= 0);
  $('b-od').classList.toggle('active', m.odLeft > 0);
  $('b-od').classList.toggle('off', m.overdrive < 100 && m.odLeft <= 0);
  syncQueue();
  const tut = S.run && S.run.jump === 0 && !Q.get('bot') && !lean;
  const o = tut || !S.run ? currentObjective(m, S.ui) : null;
  const html = lean ? '' : o ? keyText(o.text, TOUCH) : tut ? 'Outpost clear.' : sectorText(m);
  if (html !== S.ui.shownObjective) { S.ui.shownObjective = html; $('obj-text').innerHTML = html; $('objective').classList.remove('pop'); void $('objective').offsetWidth; $('objective').classList.add('pop'); }
  put('obj-list', OBJECTIVES.filter(x => S.ui.seen.has(x.id)).map(x => `<li class="${S.ui.done.has(x.id) ? 'done' : x === o ? 'now' : ''}"></li>`).join(''));
  if (S.mode === 'play' && S.run && !tut && !lean && S.sim.t > 3) firstHint(m.boss ? ['boss'] : S.run.jump >= 1 ? ['stances', 'overlays'] : []); // PER-358
  { const b = S.sim.bounty && BOUNTIES.find(x => x.id === S.sim.bounty.id), nx = S.run && !S.sim.level.boss ? nextText(S.run) : [];
    put('bty', bountyHud(b, bountyState(S.sim, b), `<kbd>${cap('bounty')}</kbd>`) + (nx.length && S.sim.t < 30 ? `<div class="bty next"><span><b>From the event:</b> ${nx.join(', ')}.</span></div>` : '')); }
  put('clock', fmt(m.t), 'textContent');
  if (lean) A.leanHud(m);
  return m;
}
// build queue (F9, PER-391): a strip over the command bar names every ship being built, the first with its progress and seconds left.
// Keeps the same boxes and only moves the fill while the kinds stay the same.
function syncQueue() {
  const box = $('queue'), q = S.mode === 'play' ? S.sim.player.queue : [];
  const kinds = q.map(x => x.kind).join(',');
  if (box.dataset.k !== kinds) {
    box.dataset.k = kinds; box.hidden = !q.length;
    box.innerHTML = q.length ? '<span class="q-lbl">Building</span>' + q.map((x, i) => `<span class="q-it ${x.kind}${i ? '' : ' now'}" title="${A.NAMES[x.kind] || x.kind}"><img src="${spriteDataUrl(x.kind, 2)}" alt=""><b>${A.NAMES[x.kind] || x.kind}</b>${i ? '' : '<small></small>'}<i></i></span>`).join('') : '';
    messageLane();
  }
  const first = box.querySelector('.q-it'), q0 = q[0];
  if (first && q0) {
    first.style.setProperty('--p', Math.round((1 - q0.left / q0.total) * 100) + '%');
    const sec = Math.max(0, Math.ceil(q0.left)) + ' s', sm = first.querySelector('small');
    if (sm.textContent !== sec) sm.textContent = sec;
  }
}
function sectorText(m) {
  const L = S.sim.level;
  if (L.boss) return m.enraged ? 'Last stand: bigger swarms, faster spawns, no more shield or regrowth. Use <b>Overdrive</b> now and finish it.' : m.bossPhase === 2 ? 'Phase 2: the core raises a <b>shield</b> in cycles (watch the ring and the timer). Click the <b>Aegis guard</b> to focus it; save Overdrive for when the shield is down.' : 'The hive heart. Break the <b>spines</b> and the <b>mortars</b>, then the core. Spines grow back, so press on. Below two thirds it shields; at a quarter it makes its last stand.';
  return `${(TRAITS[L.trait] || {}).text || ''} Break the <b>spines</b>, then the core.` + (L.hive.elite && (L.hive.elite.amber || L.hive.elite.violet) ? ' <b>Amber</b> and <b>violet</b> drones are elites: tougher, and they pay ore when they fall.' : '')
    + (L.hive.variants && L.hive.variants.aegis ? ' <b>Grey Aegis</b>: shield regrows, click it to focus.' : '') + (L.hive.variants && L.hive.variants.splitter ? ' <b>Green Splitters</b> burst: use Ring.' : '')
    + (L.hive.raid ? ` <b>Raiders</b> hunt miners: Recall${capNote('recall')}.` : '') + (L.mortars && L.mortars.length ? ' <b>Mortars</b> outrange you: use Spear.' : '');
}
// Short toasts for the new hive moves (PER-319): what it is and the answer.
const HINTS = {
  raid: (e) => `${e.n > 1 ? e.n + ' raiders' : 'A raider'} hunting your miners: Recall them${capNote('recall')} under the mothership's guns`,
  phase: (e) => e.n === 2 ? 'Phase 2: the heart raises a shield in cycles. Hit the guard and the drones while it is up' : 'Last stand: no more shield, no more regrowth. Overdrive and finish it',
  shield: (e) => e.on ? 'Core shield up: shots barely hurt it. Clear the guards and drones' : 'Shield down: hit the core now',
  regrow: () => 'A spine grew back',
};
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
S.toastT = 0;
// F5 (PER-391): one message lane under the HUD: the first-time hint sits below the HUD panels, a toast below the hint, so no two meet
// (phones keep their own bottom positions in css).
function messageLane() {
  let hudB = 0;
  for (const id of ['objective', 'corebox', 'res', 'ovbtns']) { const e = $(id); if (e && e.offsetWidth) hudB = Math.max(hudB, e.getBoundingClientRect().bottom); }
  const h = $('firsthint'), hintUp = !!h && h.classList.contains('show');
  document.body.style.setProperty('--lane-hud', Math.round(hudB) + 'px');
  // Over the command bar sit the Mk II branch picker and the build queue strip; messages go above all of them (PER-366: on a phone
  // the branch picker covered a swarm toast). The queue strip climbs over the branch picker where the two would meet.
  const top = (e) => (e && e.offsetWidth && !e.hidden ? e.getBoundingClientRect().top : innerHeight);
  const bar = $('bottom'), qb = $('queue'), br = $('b-branch'), brOn = !!br && !!br.firstChild && br.offsetWidth > 0, barT = top(bar);
  let qBase = barT;
  if (brOn && qb && !qb.hidden && qb.offsetWidth) { const a = qb.getBoundingClientRect(), b = br.getBoundingClientRect(); if (a.left < b.right && b.left < a.right) qBase = Math.min(qBase, b.top); }
  document.body.style.setProperty('--bar-h', Math.round(innerHeight - qBase) + 'px');
  const barTop = Math.min(barT, top(qb), brOn ? br.getBoundingClientRect().top : innerHeight), up = Math.round(innerHeight - barTop);
  document.body.style.setProperty('--lane-bar', up + 'px');
  document.body.style.setProperty('--lane-bar-toast', Math.round(up + (hintUp ? 8 + h.offsetHeight : 0)) + 'px');
  document.body.style.setProperty('--lane-toast', Math.round(hintUp ? hudB + 8 + h.offsetHeight : hudB) + 'px');
  // In a duel, hint then toast go down from under the top panels; one that would run into the stack over the bar (a tall objective
  // panel on a small window, a phone held sideways) goes up from above that stack instead.
  const t = $('toast');
  for (const e of [h, t]) if (e) { e.style.top = ''; e.style.bottom = ''; }
  if (S.mode !== 'play' && S.mode !== 'paused') return;   // the map and other screens keep the css places
  if (h) h.classList.remove('yield');
  let y = hudB + 8, low = Math.round(innerHeight - barTop) + 8, hintBottom = 0, floor = barTop;   // floor: the top of what sits low
  if (hintUp) {
    const hh = h.offsetHeight;
    if (y + hh <= barTop - 8) { h.style.top = Math.round(y) + 'px'; h.style.bottom = 'auto'; hintBottom = y + hh; y += hh + 8; }
    else { h.style.top = 'auto'; h.style.bottom = low + 'px'; low += hh + 8; floor = innerHeight - low + 8; }   // low: the toast stacks above it
  }
  if (t && t.textContent) {
    const th = t.offsetHeight;
    if (y + th <= floor - 8) { t.style.top = Math.round(y) + 'px'; t.style.bottom = 'auto'; }
    else if (innerHeight - low - th >= Math.max(hudB, hintBottom) + 8) { t.style.top = 'auto'; t.style.bottom = low + 'px'; }
    else { t.style.top = Math.round(hudB + 8) + 'px'; t.style.bottom = 'auto'; if (hintUp) h.classList.add('yield'); }   // no room for both: the hint steps aside while the short toast shows
  }
}
function toast(text, kind = '') { const el = $('toast'); el.textContent = text; el.className = 'show ' + kind; messageLane(); S.toastT = S.wall + 2.6; }

// First-time hints (PER-358): the first unseen id of the list, one card at a time, never again in this browser.
// Automated browsers (tests) see none unless the address has hints=1.
const hintsOff = () => (typeof navigator !== 'undefined' && navigator.webdriver && !Q.get('hints')) || !!Q.get('bot') || Q.get('hints') === '0';
function firstHint(ids) {
  if (!ids.length || hintsOff() || !S.ui || S.ui.hintOpen) return;
  if (S.ui.hintGap && S.ui.hintGap.sim === S.sim && S.sim && S.sim.t < S.ui.hintGap.t) return; // 20 s of play between two hints in one duel
  const seen = seenHints(kv), id = ids.find(x => !seen.has(x) && FIRST_HINTS[x]);
  if (!id) return;
  markHint(kv, id); S.ui.hintOpen = id;
  let el = $('firsthint');
  if (!el) { el = document.createElement('div'); el.id = 'firsthint'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = `<p>${FIRST_HINTS[id](TOUCH)}</p><button type="button" class="fh-ok">Got it</button>`;
  el.dataset.id = id; el.className = 'show'; messageLane();
  const close = () => { if (el.dataset.id !== id) return; el.className = ''; S.ui.hintOpen = null; clearTimeout(S.ui.hintT); S.ui.hintGap = { sim: S.sim, t: S.sim ? S.sim.t + 20 : 0 }; };
  el.querySelector('.fh-ok').onclick = close; S.ui.hintT = setTimeout(close, 15000);
}
function closeHint() { const el = $('firsthint'); if (el) el.className = ''; S.ui.hintOpen = null; clearTimeout(S.ui.hintT); }

// run log (telemetry, kept in this browser only): read it with window.__dl.runs()
function logRun(r) { try { const a = JSON.parse(kv.get('deepline.runs') || '[]'); a.push(r); kv.set('deepline.runs', JSON.stringify(a.slice(-200))); } catch (e) { /* private mode */ } }
function countCmds(log) { const c = {}; for (const x of log) { const k = x.type + (x.kind ? ':' + x.kind : ''); c[k] = (c[k] || 0) + 1; } return c; }

Object.assign(A, { messageLane, hud, HINTS, fmt, toast, logRun, countCmds, firstHint, closeHint });
