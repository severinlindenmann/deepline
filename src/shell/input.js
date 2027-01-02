// Input: act() for every player action, keys, touch, mouse, button wiring.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { buildCost, command, shipOf, mergeOptions } from '../sim/duel.js';
import { stanceOf } from '../sim/stance.js';
import { BRANCHES, UNITS, HEAT, MUTATORS, FIELD_UPGRADES, MOTHERSHIP_KEYS } from '../sim/data.js';
import { heatAvailable } from '../sim/pilot.js';
import { chooseNode, availableNodes } from '../sim/run.js';
import { devPresets } from '../ui/dev.js';
import { spriteDataUrl } from '../render/sprites.js';
import { is, cap } from '../ui/keys.js';
import { ORDERS, ORDER, orderOf, orderCmds } from '../ui/orders.js';
import { $, put, screen, R, sfx, pilotHtml, save, setMode } from './core.js';
// ---------- input ----------
function act(c) {
  if (S.mode === 'versus') return A.vsAct(c);
  if (S.mode !== 'play') return false;
  if (S.run && S.run.lean && c.type === 'build' && c.kind === 'miner') return false; // PER-418: the game looks after the miners
  if (c.type === 'merge' && !c.branch && S.run && !S.run.branchAsked && (mergeOptions(S.sim).slice(-1)[0] || {}).branch) { askBranch(); return false; } // PER-410 E: the first Mk I merge of a run asks once (a pick in the hangar counts)
  if (c.type === 'overdrive' && !c.mode && S.sim.player.overdrive >= 100 && S.sim.player.odLeft <= 0 && c.ask) { askOverdrive(); return false; } // PER-410 A: from the button
  const ok = command(S.sim, c);
  if (!ok && (c.type === 'auto' || c.type === 'autoplan') && S.sim.autoLock) A.toast('Autopilot is locked: take the Autopilot core card after a sector to earn it');
  if (ok && c.type === 'autoplan') A.toast('Autopilot plan: ' + S.sim.player.plan);
  if (ok && (c.type === 'order' || c.type === 'retreat')) S.ui.orders++;
  if (ok && c.type === 'overdrive') S.ui.overdrives++;
  if (ok && c.type === 'auto') A.toast(Object.values(S.sim.player.auto).every(Boolean) ? 'Autopilot ON' : Object.values(S.sim.player.auto).some(Boolean) ? 'Autopilot ON for: ' + Object.keys(S.sim.player.auto).filter(k => S.sim.player.auto[k]).join(', ') : 'Autopilot OFF');
  if (ok && c.type === 'bounty') A.toast('Bounty taken: the hive is tougher from now on. Keep the goal and win');
  if (ok && c.type === 'retreat') A.toast(S.sim.player.recall ? 'Miners recalled to the repair field' : 'Miners back to work');
  if (!ok) sfx.play('nope');
  if (!ok) nudge(c.type === 'build' ? (c.kind === 'miner' ? 'b-miner' : c.kind === mainKind() ? 'b-fighter' : 'b-' + c.kind) : c.type === 'merge' ? 'b-merge' : c.type === 'overdrive' ? 'b-od' : c.type === 'craft' ? 'b-rebuild' : null);
  return ok;
}
// PER-410 E: the first Merge of a run shows the three branches with their text; the pick merges and is kept for every later merge (M).
function askBranch() {
  const box = $('branch-ask'); if (!box.hidden) return;
  box.innerHTML = '<b>Pick your Mk II branch (asked once per run)</b>' + Object.keys(BRANCHES).map(k => `<button data-branch="${k}"><img src="${spriteDataUrl(k, 3)}" alt=""><span><b>${BRANCHES[k].name}</b> ${BRANCHES[k].text}</span></button>`).join('') + '<small>M keeps using your last pick.</small>';
  box.hidden = false;
}
$('branch-ask').onclick = (e) => {
  const b = e.target.closest('[data-branch]'); if (!b) return;
  S.run.branchAsked = true; $('branch-ask').hidden = true;
  act({ type: 'merge', branch: b.dataset.branch });
};
// PER-410 A: a full Overdrive is a choice: Burst (2x fire, faster) or Bulwark (40 % less damage taken, repair).
function askOverdrive() {
  const box = $('od-ask'); if (!box.hidden) return;
  box.innerHTML = '<b>Overdrive</b><button data-od="burst"><b>Burst <kbd>Space</kbd></b><span>2x fire rate, faster ships</span></button><button data-od="bulwark"><b>Bulwark <kbd>E</kbd></b><span>40 % less damage taken, ships repair</span></button>';
  box.hidden = false;
}
$('od-ask').onclick = (e) => { const b = e.target.closest('[data-od]'); if (!b) return; $('od-ask').hidden = true; act({ type: 'overdrive', mode: b.dataset.od }); };
// An order (F11) is one or two sim commands; one toast says what it does. Nothing changes when the fleet is in that order already.
function giveOrder(id) {
  const cur = S.mode === 'versus' ? S.vs.summary() : S.mode === 'play' && S.sim ? summaryLite() : null;
  if (!cur || orderOf(cur.formation, cur.stance) === id) return false;
  let ok = false;
  for (const c of orderCmds(id)) ok = act(c) || ok;
  if (ok) A.toast(`${ORDER[id].name}: ${ORDER[id].text}`);
  return ok;
}
const summaryLite = () => ({ formation: S.sim.player.formation, stance: stanceOf(S.sim.player) });
// The fighter button builds the mothership's main ship; the roster row has its other ships (PER-339). The live duel stays Prospector.
const mainKind = () => (S.mode === 'versus' || !S.sim ? 'fighter' : shipOf(S.sim).main);
const rosterKinds = () => (S.mode === 'versus' || !S.sim ? [] : shipOf(S.sim).ships.filter(k => k !== shipOf(S.sim).main));
function paintRoster(m) {
  const box = $('roster'), kinds = rosterKinds(), key = (S.sim.mother || '') + kinds.join(',');
  if (box.dataset.k !== key) {
    box.dataset.k = key;
    box.innerHTML = kinds.map((k, i) => `<button class="rs" id="b-${k}" data-build="${k}" title="${A.NAMES[k]}: ${UNITS[k].cost} ore${UNITS[k].crystal ? ' + ' + UNITS[k].crystal + ' crystal' : ''} (key ${cap('ship' + (i + 1))})" aria-label="Build ${A.NAMES[k]}"><img src="${spriteDataUrl(k, 2)}" alt=""><b id="n-${k}">0</b><kbd>${cap('ship' + (i + 1))}</kbd></button>`).join('');
    put('b-fighter-name', A.NAMES[mainKind()], 'textContent');
  }
  for (const k of kinds) { const b = $('b-' + k); if (b) b.classList.toggle('off', m.ore < buildCost(S.sim, k) || m.crystal < (UNITS[k].crystal || 0)); put('n-' + k, m.ships ? (m.ships[k] ?? (k === 'flare' ? m.flares : 0)) : 0, 'textContent'); }
  const mc = buildCost(S.sim, mainKind()); put('b-fighter-cost', mc + ' ore', 'textContent'); $('b-fighter').classList.toggle('off', m.ore < mc);
}
function nudge(id, node) { const el = node || (id && $(id)); if (!el) return; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') return;
  if (!S.kbUsed) { S.kbUsed = true; A.syncTouch(); }
  const k = e.key.toLowerCase();
  if (S.ui.ov === 'help') { if (is('close', k) || is('help', k)) A.ovHide(); return; }   // the key list is open: it only closes
  if (is('help', k)) { A.ovToggle('help'); return; }
  if (is('sound', k)) { A.soundToggle(); return; }
  if (is('music', k)) { A.musicToggle(); return; }
  if (is('mstyle', k)) { sfx.unlock(); A.toast('Music style: ' + sfx.nextMusicStyle()); A.syncSound(); return; }
  if (is('sstyle', k)) { sfx.unlock(); A.toast('Sound style: ' + sfx.nextSfxStyle()); A.syncSound(); return; }
  if (k === '`' || (e.shiftKey && k === 'd')) { A.devToggle(); return; }
  if (S.mode === 'title' && is('launch', k)) { e.preventDefault(); A.start(false); return; }
  if (S.mode === 'title') { // PER-366: every title button has a key; a hidden one (no save, no relay) does nothing
    const id = [['quick', 'quick'], ['daily', 'daily'], ['cont', 'continue'], ['vsgo', 'vs-go'], ['pfile', 'pf-open'], ['hall', 'hall-open']].find(([key]) => is(key, k));
    if (id) { const b = $(id[1]); if (b && !b.hidden && b.offsetWidth) { e.preventDefault(); b.click(); } return; }
  }
  if (is('back', k) && ['hall', 'pilotfile'].includes(S.mode)) { const b = $(S.mode === 'hall' ? 'hall-back' : 'pf-back'); if (b) b.click(); return; }
  if ((S.mode === 'runwon' || S.mode === 'runlost') && is('retry', k)) { const b = $(S.mode === 'runwon' ? 'won-harder' : 'lost-retry'); if (b && !b.hidden) { b.click(); return; } }
  if (S.mode === 'ships') { const n = [1, 2, 3, 4, 5, 6, 7, 8].find((i) => is('ms' + i, k)); if (n) document.querySelector(`[data-ms="${MOTHERSHIP_KEYS[n - 1]}"]`).click(); else if (is('launch', k)) { e.preventDefault(); A.start(false, S.shipMode, A.lastMother()); } else if (k === 'escape') setMode('title'); return; }
  if ((S.mode === 'runwon' || S.mode === 'runlost') && is('again', k)) { A.again(); return; }
  if (S.mode === 'hangar' && (is('inv', k) || (S.ui.ov === 'inv' && is('close', k)))) { A.ovToggle('inv'); return; } // PER-406: the shop in the hangar
  if (S.mode === 'hangar' && S.ui.ov) return;   // the shop is open: hangar keys wait until it closes
  if (S.mode === 'hangar') {
    const step = +document.querySelector('.hangar').dataset.step;
    const cardN = [1, 2, 3, 4].find((n) => is('card' + n, k)), stepN = [1, 2, 3].find((n) => is('step' + n, k));
    if (step === 3 && cardN) A.chooseReward(cardN - 1);
    else if (step !== 3 && stepN) A.hangarStep(stepN);
    else if (is('hgmerge', k)) A.hangarAct('merge'); else if (is('hgbuild', k)) A.hangarAct('build'); else if (is('hgauto', k)) A.hangarAct('auto'); else if (is('next', k)) A.leave();
    return;
  }
  if (S.mode === 'leanhangar') { const n = [1, 2, 3].find((i) => is('card' + i, k)); if (n) A.leanPick(n - 1); return; }
  if (S.mode === 'event') { if (['1', '2', '3'].includes(k)) A.eventPick(+k - 1); return; }
  if (S.mode === 'map') { const a = availableNodes(S.run), n = [1, 2, 3, 4].find((i) => is('node' + i, k)); if (n && a[n - 1]) { chooseNode(S.run, a[n - 1].id); sfx.play('jump'); save(); A.enter(); } return; }
  if (S.mode === 'lobby' && k === 'escape') { if (S.vs) A.lobby(); else setMode('title'); return; }
  if (S.mode === 'vsend' && k === 'enter') { A.lobby(); return; }
  if (S.mode !== 'play' && S.mode !== 'paused' && S.mode !== 'versus') return;
  if (is('starmap', k)) { A.ovToggle('map'); return; }
  if (is('inv', k)) { A.ovToggle('inv'); return; }
  if (S.ui.ov) { // an overlay is open: Escape closes it; in the inventory the number keys buy the upgrades; nothing else reaches the game
    if (is('close', k)) { A.ovHide(); return; }
    if (S.mode === 'play' && S.ui.ov === 'inv') { const n = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((i) => is('upg' + i, k)); const u = n && FIELD_UPGRADES[n - 1]; if (u) A.ovBuy(u.id); }
    if (S.mode === 'play') return;
  }
  if (is('close', k) || is('pause', k)) { e.preventDefault(); A.pauseToggle(); return; }
  if (A.pmOpen()) { A.pauseKey(k, e); return; }   // the pause menu is modal: only its own keys work
  if (S.dev && ['k', 'l', 'o', 'u'].includes(k)) { A.devDuel({ k: 'win', l: 'lose', o: 'ore', u: 'od' }[k]); return; }
  const f = [1, 2, 3, 4].find((n) => is('form' + n, k));
  if (f) giveOrder(ORDERS[f - 1].id);
  else if (is('fighter', k)) act({ type: 'build', kind: mainKind() });
  else if ([1, 2, 3, 4].some((n) => is('ship' + n, k))) { const kk = rosterKinds()[[1, 2, 3, 4].find((n) => is('ship' + n, k)) - 1]; if (kk) act({ type: 'build', kind: kk }); }
  else if (is('rebuild', k) && S.mode === 'play' && S.sim && S.sim.player.scrap !== undefined) act({ type: 'craft', id: 'rebuild' });
  else if (is('miner', k)) act({ type: 'build', kind: 'miner' });
  else if (is('merge', k)) act({ type: 'merge' });
  else if (is('recall', k)) { if (S.run && S.run.lean) A.leanRecall(); else act({ type: 'retreat' }); }
  else if (is('auto', k)) act({ type: 'auto', key: 'all' });
  else if (is('od', k)) { e.preventDefault(); $('od-ask').hidden = true; act({ type: 'overdrive' }); }
  else if (is('odb', k)) act({ type: 'overdrive', mode: 'bulwark' });
  else if (is('bounty', k)) act({ type: 'bounty' });
});
screen.addEventListener('pointerdown', (e) => {
  if (S.mode !== 'play' && S.mode !== 'versus') return;
  const r = screen.getBoundingClientRect(); let w = R.toWorld(e.clientX - r.left, e.clientY - r.top);
  if (S.run && S.run.lean && S.mode === 'play') { // PER-418: a phone held upright does not show the hive; a tap at the right edge, where its arrow points, sends the fleet at it
    const core = S.sim.units.find(u => u.kind === 'core');
    if (core && R.toScreen(core.x, core.y).x > r.right && e.clientX > r.left + (r.right - r.left) * 0.75) w = { x: core.x, y: core.y };
    const mo = S.sim.units.find(u => u.kind === 'mother'); // and the ship arrow at the left edge: the fleet flies home
    if (mo && R.toScreen(mo.x + 34, mo.y).x < r.left && e.clientX < r.left + (r.right - r.left) * 0.2) { A.leanRecall(); return; }
  }
  if (w.x < 0 || w.y < 0 || w.x > 640 || w.y > 360) return;
  act({ type: 'order', x: Math.round(w.x), y: Math.round(w.y) });
});
screen.addEventListener('contextmenu', (e) => { e.preventDefault(); if (S.run && S.run.lean) A.leanRecall(); else act({ type: 'retreat' }); });
$('b-fighter').onclick = () => act({ type: 'build', kind: mainKind() });
$('ms-back').onclick = () => setMode('title');
$('roster').addEventListener('click', (e) => { const b = e.target.closest('[data-build]'); if (b) act({ type: 'build', kind: b.dataset.build }); });
$('b-miner').onclick = () => act({ type: 'build', kind: 'miner' });
$('b-merge').onclick = () => act({ type: 'merge' });
$('b-rebuild').onclick = () => act({ type: 'craft', id: 'rebuild' }); // Scrapper (PER-341)
// PER-322: a branch button merges two Mk I into that Mk II now, or (nothing to merge) makes it the branch of the next merges
$('b-branch').onclick = (e) => {
  const b = e.target.closest('[data-branch]'); if (!b || S.mode !== 'play') return;
  S.run.branchAsked = true;
  const k = b.dataset.branch, now = mergeOptions(S.sim, k).some(m => m.branch === k);
  if (now) act({ type: 'merge', branch: k });
  else if (act({ type: 'branch', branch: k }) || S.sim.player.branch === k) A.toast(`Next merges: ${BRANCHES[k].name}. ${BRANCHES[k].text}`);
  if (now && S.run.lean) A.toast(`Merged into ${BRANCHES[k].name}`); // round 3: say which branch the tap picked
};
$('b-recall').onclick = () => { if (S.run && S.run.lean) A.leanRecall(); else act({ type: 'retreat' }); };
$('b-od').onclick = () => act(S.run && S.run.lean ? { type: 'overdrive', mode: 'burst' } : { type: 'overdrive', ask: true });
$('b-auto').onclick = () => { if (act({ type: 'auto', key: 'all' })) sfx.play('card'); };
for (const b of document.querySelectorAll('[data-order]')) b.onclick = () => giveOrder(b.dataset.order);
$('hard').onclick = () => { const a = heatAvailable(S.pilot, HEAT.length); S.heatSel = S.heatSel >= a ? 0 : S.heatSel + 1; pilotHtml(); };
$('easy').onclick = () => { S.easySel = !S.easySel; pilotHtml(); };
$('mut').onclick = () => { const ids = ['', ...Object.keys(MUTATORS)]; S.mutSel = ids[(ids.indexOf(S.mutSel) + 1) % ids.length]; pilotHtml(); };
$('won-harder').onclick = () => { S.heatSel = Math.min(HEAT.length - 1, (S.run.heat || 0) + 1); S.mutSel = ''; A.again(); };
$('hg-auto').onclick = () => A.hangarAct('auto');
for (const b of document.querySelectorAll('[data-auto]')) b.onclick = () => { if (act({ type: 'auto', key: b.dataset.auto })) sfx.play('card'); };
$('start').onclick = () => A.start(false);
$('quick').onclick = () => A.start(false, 'quick');
$('vs-go').onclick = A.lobby; $('vs-open').onclick = A.vsOpen; $('vs-back').onclick = () => setMode('title'); $('vs-cancel').onclick = A.lobby;
$('vs-again').onclick = A.lobby; $('vs-title').onclick = () => { if (S.vs) S.vs.close(); S.vs = null; setMode('title'); };
$('dev-where').innerHTML = devPresets.where.map(w => `<option value="${w.id}">${w.label}</option>`).join('');
$('dev-fleet').innerHTML = devPresets.fleet.map(w => `<option value="${w.id}">${w.label}</option>`).join('');
$('dev-go').onclick = () => A.devStart($('dev-where').value, $('dev-fleet').value);
$('continue').onclick = () => A.start(true);
$('hg-merge').onclick = () => A.hangarAct('merge'); $('hg-build').onclick = () => A.hangarAct('build'); $('hg-go').onclick = A.leave;
for (const b of document.querySelectorAll('[data-again]')) b.onclick = () => A.again();

$('bty').addEventListener('click', (e) => { if (e.target.closest('[data-bounty]')) act({ type: 'bounty' }); });

Object.assign(A, { act, paintRoster, nudge });
