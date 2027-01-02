// Game shell entry: the fixed-step loop, boot and the test hooks (window.__dl). The other parts are in src/shell/ (ARCHITECTURE.md).
import { evolveText } from './ui/branches.js';
import { S, A } from './shell/state.js';
import { step, command, summary, hash, spawnHive, DT } from './sim/duel.js';
import { CARDS, sectorLevel } from './sim/data.js';
import { rankOf } from './sim/pilot.js';
import { chooseNode, totalJumps, hangarUpgrade } from './sim/run.js';
import { kv, loadKv } from './kv.js';
import { spriteDataUrl } from './render/sprites.js';
import { duelApi } from './ui/versus.js';
import { drawRoutes } from './ui/look.js';
import { cap, keyOf, setOverrides, getOverrides, setBinding, KEYS, helpRows } from './ui/keys.js';
import { Q, $, BOTS, R, sfx, perf, loadPilot, savePilot, pilotHtml, save, loadSave, newGame, setMode } from './shell/core.js';
import './shell/core.js';
import './shell/flow.js';
import './shell/events.js';
import './shell/devmode.js';
import './shell/lobby.js';
import './shell/panels.js';
import './shell/input.js';
import './shell/pilotfile.js';
import './shell/hall.js';
import './shell/pause.js';
import './shell/hud.js';
import './shell/lean.js';
// ---------- loop ----------
function frame(now) {
  const gap = now - S.last;
  const dt = Math.min(0.05, (now - S.last) / 1000 || 0); S.last = now; S.wall += dt;
  const t0 = performance.now(); let t1 = t0, t2 = t0;
  if (S.mode === 'lobby') {
    if (S.vs && S.vs.st.started) A.vsStart();
    else if (!S.vs && S.wall - S.vsListT > 2) A.vsList();
  }
  if (S.mode === 'versus' || S.mode === 'vsend') {
    S.vs.update(dt * (Q.get('speed') ? S.speed : 1), dt);   // a saved game speed never reaches a live duel
    const view = S.vs.view();
    for (const e of S.vs.drain()) { S.fx.onEvent(e, view); if (S.mode === 'versus') sfx.onEvent(e); }
    S.fx.takeStop(); S.fx.update(dt); t1 = performance.now();
    if (S.mode === 'versus') { A.vsHud(); if (S.ui.ov && S.wall - S.ui.ovAt > 0.25) A.ovRender(); if ((S.vs.s.phase !== 'play' || S.vs.st.gone) && !S.vsEndAt) S.vsEndAt = S.wall; if (S.vsEndAt && S.wall > S.vsEndAt + 2.2) A.vsEnd(); }
    else A.vsCheck();
    t2 = performance.now();
    if (S.wall > S.toastT) $('toast').className = '';
    R.draw(view, S.fx, S.wall, { dim: S.mode === 'vsend' ? 0.5 : 0 });
    requestAnimationFrame(frame); return;
  }
  if (S.mode === 'play' || S.mode === 'title') {
    const held = S.freeze > 0 && S.speed <= 2; if (held) S.freeze -= dt; // hit stop (renderer only: the game steps just wait)
    if (!held && !(S.hold && S.mode === 'play') && !(S.ui.ov && S.mode === 'play')) S.acc += dt * S.speed;
    while (S.acc >= DT) {
      S.acc -= DT;
      if (S.bot) for (const c of S.bot(S.sim)) { const ok = command(S.sim, c); if (ok && c.type === 'order') S.ui.orders++; if (ok && c.type === 'overdrive') S.ui.overdrives++; }
      step(S.sim);
    }
    let evo = ''; // PER-322: an evolution's toast comes last, so a hint in the same frame does not hide it
    for (const e of S.sim.events) { S.fx.onEvent(e, S.sim); if (S.mode === 'play') { sfx.onEvent(e); if (e.type === 'ai') A.toast('AI: ' + e.text); if (e.type === 'evolve') evo = evolveText(e.kind); if (e.type === 'rescue') A.toast('No miners left: the hangar builds one for free'); if (A.HINTS[e.type]) A.toast(A.HINTS[e.type](e), 'warn'); } }
    if (evo && S.mode === 'play') A.toast(evo);
    S.sim.events.length = 0;
    { const st = S.fx.takeStop(); if (st && S.mode === 'play') S.freeze = Math.max(S.freeze, st); }
    S.fx.update(held ? dt * 0.12 : dt); t1 = performance.now();
    if (S.mode === 'title' && S.sim.phase !== 'play' && S.sim.t > S.sim.tEnd + 4) newGame((Math.random() * 1e6) | 0, 'smart');
    if (S.sim.phase !== 'play' && !S.sim.tEnd) S.sim.tEnd = S.sim.t;
    if (S.mode === 'play') { A.hud(); if (S.wall - (S.liveT || 0) > 1) { S.liveT = S.wall; A.noteLive(); } if (S.ui.ov === 'map' && S.wall - S.ui.ovAt > 0.5) A.ovRender(); if (S.sim.phase !== 'play' && S.sim.t > S.sim.tEnd + 2.2) A.duelEnd(); }
    t2 = performance.now();
  } else { S.fx.update(dt * 0.3); t1 = t2 = performance.now(); }
  if (S.wall > S.toastT) $('toast').className = '';
  R.draw(S.sim, S.fx, S.wall, { dim: S.mode === 'title' ? 0.35 : S.mode === 'paused' ? 0.5 : S.mode === 'play' ? 0 : 0.55, hideOrder: S.mode !== 'play' });
  const t3 = performance.now(), ms = t3 - t0; perf.frames++; perf.ms += ms; perf.worst = Math.max(perf.worst, ms);
  perf.sim += t1 - t0; perf.hud += t2 - t1; perf.draw += t3 - t2;
  if (window.__dlPerfLog) perf.log.push([+gap.toFixed(1), +ms.toFixed(2), +(t1 - t0).toFixed(2), +(t2 - t1).toFixed(2), +(t3 - t2).toFixed(2), S.mode]);
  requestAnimationFrame(frame);
}

async function boot() {
  await loadKv(); sfx.readMuted(); { const sp = Number(Q.get('speed') || kv.get('deepline.speed') || 1); S.speed = Q.get('speed') ? sp : [0.5, 1, 2, 3].includes(sp) ? sp : 1; } loadPilot(); A.applyPaint(); pilotHtml();
  try { setOverrides(JSON.parse(kv.get('deepline.keys') || '{}')); } catch (e) { setOverrides({}); }
  A.fillCaps(); A.syncTouch(); A.touchQ.addEventListener && A.touchQ.addEventListener('change', A.syncTouch);
  for (const [id, k] of [['i-miner', 'miner'], ['i-hg-merge', 'heavy'], ['i-hg-build', 'fighter'], ['i-hg-auto', 'elite'], ['logo-ship', 'mother'], ['fl-fighter', 'fighter'], ['fl-heavy', 'heavy'], ['fl-elite', 'elite']]) {
    const el = $(id); if (el) el.src = spriteDataUrl(k, id === 'logo-ship' ? 4 : 2);
  }
  R.warm(['mother', 'mother_bulwark', 'mother_carrier', 'mother_mind', 'mother_corsair', 'mother_foundry', 'raider', 'hook', 'convoy', 'hraider', 'fighter', 'heavy', 'elite', 'swarmling', 'dart', 'anvil', 'longbow', 'mender', 'drone', 'harvester', 'miner', 'brute', 'spine']);
  R.resize(); addEventListener('resize', () => { R.resize(); if (S.mode === 'map') drawRoutes($('map')); if (A.messageLane) A.messageLane(); });
  newGame(Number(Q.get('seed') || 3), 'smart'); // title screen: the AI plays behind the menu
  setMode('title');
  const sv = loadSave(); $('continue').hidden = !sv;
  if (sv) $('continue').innerHTML = `Continue run · jump ${sv.jump + 1} of ${totalJumps(sv)} <kbd data-kbd="cont">${cap('cont')}</kbd>`;
  A.syncDev(); A.syncSound(); A.dailyLabel();
  if (A.hasApi()) duelApi.available().then(ok => { S.vsOk = ok; $('vs-go').hidden = !ok; }); // the dev server has no relay
  if (window.DEEPLINE_VERSION) $('ver').innerHTML = `${window.DEEPLINE_VERSION} · <a href="versions" target="_top">all versions</a>`;
  if (S.lean) A.leanBoot();
  else if (Q.get('dev') && Q.get('at')) A.devStart(Q.get('at'), Q.get('fleet') || 'auto');
  else if (Q.get('play') === '1') A.start(false);
  else if (Q.get('daily') === '1') A.startDaily(); // PER-326: a link straight into today's daily run
  requestAnimationFrame(frame);
  // ---------- test hooks (used by tools/dl.py and the e2e tests) ----------
  window.__dl = {
    overlay: () => (S.ui && S.ui.ov) || '', keyOf, cap, keyRows: () => KEYS.map((k) => ({ id: k.id, key: keyOf(k.id), scope: k.scope })), helpRows: () => helpRows(), rebind: (id, key) => { setBinding(id, key); kv.set('deepline.keys', JSON.stringify(getOverrides())); A.fillCaps(); if (S.ui.ov) A.ovRender(); }, setOre: (n) => { S.sim.player.ore = n; }, setCrystal: (n) => { S.sim.player.crystal = n; }, setScrap: (n) => { S.sim.player.scrap = n; }, setOutFlow: (n) => { S.sim.mods.outFlow = n; }, addWreck: (dx, dy, scrap = 1) => { const m = S.sim.units.find(u => u.kind === 'mother'); S.sim.wrecks.push({ id: S.sim.nextId++, x: m.x + dx, y: m.y + dy, scrap, until: 1e9, kind: 'drone' }); }, /* PER-341 */ log: () => S.sim.log.map(c => ({ ...c })),
    hangarStep: (n) => A.hangarStep(n), ready: true, version: 'run-2026-12-30', storage: () => kv.where, dev: (where, fleet) => { S.dev = true; A.syncDev(); A.devStart(where, fleet); }, upgrade: (part) => { const ok = hangarUpgrade(S.run, part); if (ok) A.hangarRefresh(); return ok; }, sound: () => ({ sfxVol: sfx.sfxVol, musicVol: sfx.musicVol, on: sfx.on, started: sfx.started, music: sfx.music, mood: sfx.mood, musicStyle: sfx.musicStyle, sfxStyle: sfx.sfxStyle }), run: () => S.run, save: () => (loadSave()), resume: () => A.start(true), hangar: (w) => A.hangarAct(w), pick: (i) => A.chooseReward(i), leave: A.leave, node: (id) => { if (chooseNode(S.run, id)) { save(); A.enter(); return true; } return false; },
    lean: () => A.leanInfo(), leanPick: (i) => A.leanPick(i), order: () => S.sim && { ...S.sim.player.order },
    pilot: () => ({ ...S.pilot, rank: rankOf(S.pilot.xp).rank }), setPilot: (xp) => { S.pilot.xp = xp; savePilot(); pilotHtml(); }, hard: (on) => { S.heatSel = on ? 1 : 0; pilotHtml(); }, heat: (n, m = '') => { S.heatSel = n; S.mutSel = m; pilotHtml(); },
    sendGhostForTest: () => A.sendGhost(),
    hall: () => A.hallList(), best: () => A.bestRun(), today: () => A.today(), daily: () => A.startDaily(), openHall: () => A.openHall(), endRun: () => A.runEnd(S.run.phase === 'won'), // PER-326
    vs: () => S.vs && { st: { ...S.vs.st }, m: S.vs.summary(), hash: S.vs.hash(), turns: S.vs.turns(), log: S.vs.s.log.length, seed: S.vs.s.seed }, vsOk: () => S.vsOk, lobby: () => A.lobby(), vsOpen: () => A.vsOpen(), vsJoin: (r) => A.vsJoin(r), setSpeed: (x) => { S.speed = x; }, pauseMenu: () => ({ open: A.pmOpen(), mode: S.mode }), speed: () => S.speed, mode: () => S.mode, level: (id) => sectorLevel(S.run.map.flat().find(n => n.id === id), S.run.jump + 1, S.run.heat || 0), rarity: (id) => CARDS.find(c => c.id === id).rarity, start: (m) => A.start(false, m), eventPick: (i) => A.eventPick(i), state: () => summary(S.sim), hash: () => hash(S.sim),
    step: (seconds) => { const n = Math.round(seconds / DT); for (let i = 0; i < n && (S.sim.phase === 'play' || i < 200); i++) { if (i % 90 === 0) A.noteLive(); if (S.bot) for (const c of S.bot(S.sim)) command(S.sim, c); step(S.sim); } for (const e of S.sim.events) S.fx.onEvent(e, S.sim); S.sim.events.length = 0; if (S.mode === 'play') A.hud(true); return summary(S.sim); },
    cmd: (c) => A.act(c), hold: (on = true) => { S.hold = on; }, setBot: (name) => { S.bot = name ? BOTS[name]() : null; },
    redraw: () => { if (S.mode === 'map') A.renderMap(); },
    hangarRedraw: () => { if (S.mode === 'hangar') { A.renderHangar(); A.syncReward(); } }, // PER-323: draw the hangar again after a test changed the run // test hook (PER-349): draw the map again after a test changed a node
    finish: () => { if (S.mode === 'play' && S.sim.phase !== 'play') A.duelEnd(); return S.mode; },
    worldToScreen: (x, y) => R.toScreen(x, y), colourCount: () => R.colourCount(),
    perfLog: (clear) => { const l = perf.log; if (clear) perf.log = []; return l; },
    perf: () => ({ frames: perf.frames, simMs: +(perf.sim / Math.max(1, perf.frames)).toFixed(2), hudMs: +(perf.hud / Math.max(1, perf.frames)).toFixed(2), drawMs: +(perf.draw / Math.max(1, perf.frames)).toFixed(2), avgMs: +(perf.ms / Math.max(1, perf.frames)).toFixed(2), worstMs: +perf.worst.toFixed(1) }),
    runs: () => JSON.parse(kv.get('deepline.runs') || '[]'),
    rewards: () => A.renderRewards(), // PER-410: redraw the card step after a test changed the run
    od: () => S.sim && { mode: S.sim.player.odMode || 'burst', left: S.sim.player.odLeft, full: S.sim.player.overdrive }, // PER-410: the Overdrive choice
    branch: () => S.sim && { branch: S.sim.player.branch, evo: { ...S.sim.evo } }, // PER-322: the chosen Mk II branch and the run's recipes in this duel
    objective: () => $('obj-text').textContent, damage: (kind, frac) => { for (const u of S.sim.units) if (u.kind === kind) u.hp = Math.max(1, kind === 'spine' && frac >= 1 ? 0 : u.hp - u.maxhp * frac); S.sim.units = S.sim.units.filter(u => u.hp > 0); },
    spawnHive: (vk, n = 1) => { for (let i = 0; i < n; i++) spawnHive(S.sim, vk); },
    units: () => S.sim.units.map(u => ({ id: u.id, kind: u.kind, v: u.v, side: u.side, x: Math.round(u.x), y: Math.round(u.y), hp: Math.round(u.hp), maxhp: u.maxhp, elite: u.elite, lock: u.lock })),
    rdrones: () => S.sim.rdrones.map(d => ({ x: Math.round(d.x), y: Math.round(d.y), target: d.target, healing: d.healing })),
  };
}
boot();
