// Sound effects, made on the fly with Web Audio (no sound files). Reads the simulation's events like fx.js
// and never changes the game. Starts on the first key or click (browsers block sound before that).
// N mutes and unmutes; the choice is kept in this browser.

import { kv } from './kv.js';

const KEY = 'deepline.sound', MKEY = 'deepline.music';

export function makeAudio() {
  let ctx = null, master = null, noiseBuf = null;
  let muted = false, musicOn = true, musicGain = null, mood = 'calm', nextStep = 0, step16 = 0, timer = 0;
  const readMuted = () => { muted = kv.get(KEY) === 'off'; musicOn = kv.get(MKEY) !== 'off'; if (master) master.gain.value = muted ? 0 : 0.32; syncMusic(); };
  const lastAt = {};   // name -> time it last played (keeps many shots from turning into noise)
  const GAP = { shot: 0.045, hit: 0.05, beam: 0.09, deposit: 0.12, explode: 0.03, spawn: 0.15, order: 0.05, mined: 0.2, launch: 0.06 };

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.32;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let x = 1;
    for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = (x / 2147483647) * 2 - 1; }
    syncMusic();
  }
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });

  // one tone: type, start and end frequency, length, loudness, delay
  function tone(type, f0, f1, len, vol, at = 0) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.02);
  }
  // ---------- background music: a small sequencer, A minor, 4 chords; the mood sets how many layers play ----------
  // calm = menus (pad + soft bass), play = a duel (adds a slow arpeggio), fight = swarm attacking (drums, faster arp),
  // boss = the hive heart (lower, heavier, 16th arpeggio).
  const BPM = 96, STEP = 60 / BPM / 4;
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G (midi)
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function mtone(type, f, at, len, vol, cut = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain(); let out = o;
    o.type = type; o.frequency.setValueAtTime(f, at);
    if (cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut; o.connect(fl); out = fl; }
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.4, len * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    out.connect(g); g.connect(musicGain); o.start(at); o.stop(at + len + 0.05);
  }
  function mnoise(at, len, vol, cut) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(f); f.connect(g); g.connect(musicGain); src.start(at, (step16 % 7) * 0.05); src.stop(at + len + 0.02);
  }
  function playStep(i, at) {
    const bar = Math.floor(i / 16) % 4, k = i % 16, ch = CHORDS[bar], low = mood === 'boss' ? -5 : 0;
    const busy = mood === 'fight' || mood === 'boss';
    if (k === 0) for (const n of ch) { mtone('sawtooth', hz(n + low), at, STEP * 16, 0.035, 900); mtone('sawtooth', hz(n + low) * 1.006, at, STEP * 16, 0.03, 900); }
    if (k === 0 || k === 10 || (busy && (k === 6 || k === 8 || k === 14))) mtone('triangle', hz(ch[0] - 24 + low), at, STEP * (busy ? 2 : 4), busy ? 0.22 : 0.16);
    if (mood !== 'calm') {
      const every = mood === 'boss' ? 1 : busy ? 2 : 4;
      if (k % every === 0) { const n = ch[(k / every) % 3] + 12 + ((k / every) % 6 >= 3 ? 12 : 0) + low; mtone('square', hz(n), at, STEP * 1.6, busy ? 0.035 : 0.025, 2400); }
    }
    if (busy) {
      if (k % 8 === 0 || (mood === 'boss' && k % 4 === 0)) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, at); o.frequency.exponentialRampToValueAtTime(40, at + 0.15); g.gain.setValueAtTime(0.35, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18); o.connect(g); g.connect(musicGain); o.start(at); o.stop(at + 0.2); }
      if (k % 4 === 2) mnoise(at, 0.05, 0.05, 7000);
      if (k === 12) mnoise(at, 0.15, 0.08, 2500);
    }
  }
  function tick() {
    if (!ctx || !musicOn || muted) return;
    while (nextStep < ctx.currentTime + 0.25) { playStep(step16, nextStep); nextStep += STEP; step16++; }
  }
  function syncMusic() {
    if (!ctx) return;
    const on = musicOn && !muted;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.4);
    if (on && !timer) { nextStep = ctx.currentTime + 0.1; timer = setInterval(tick, 90); }
    if (!on && timer) { clearInterval(timer); timer = 0; }
  }
  function setMood(m) { mood = m; }
  function toggleMusic() { musicOn = !musicOn; kv.set(MKEY, musicOn ? 'on' : 'off'); syncMusic(); return musicOn; }

  function noise(len, vol, cutoff, at = 0, endCut = cutoff) {
    const t = ctx.currentTime + at, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.playbackRate.value = 0.7 + Math.random() * 0.6;
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, endCut), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 0.5); src.stop(t + len + 0.02);
  }

  const SOUNDS = {
    shot:     (e) => e.side === 0 ? tone('square', e.kind === 'elite' ? 900 : e.kind === 'heavy' ? 640 : 1200, 300, 0.06, e.kind === 'elite' ? 0.07 : 0.045) : tone('sawtooth', 520, 180, 0.07, 0.035),
    beam:     () => tone('sawtooth', 1500, 500, 0.09, 0.05),
    hit:      () => noise(0.05, 0.08, 4000, 0, 900),
    explode:  (e) => { const big = (e.size || 0) >= 18, mid = (e.size || 0) >= 6;
      noise(big ? 1.2 : mid ? 0.4 : 0.18, big ? 0.9 : mid ? 0.4 : 0.2, big ? 1800 : 2600, 0, 120);
      if (big || mid) tone('sine', big ? 90 : 140, 35, big ? 0.9 : 0.3, big ? 0.6 : 0.25); },
    launch:   () => tone('triangle', 300, 900, 0.14, 0.12),
    merge:    () => { [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.09, 0.08, i * 0.06)); },
    deposit:  (e) => tone('sine', e.kind === 'crystal' ? 1568 : 1046, e.kind === 'crystal' ? 2093 : 1318, 0.09, 0.06),
    mined:    () => tone('triangle', 220, 180, 0.05, 0.03),
    spawn:    () => tone('sine', 160, 260, 0.12, 0.03),
    wave:     () => { tone('square', 220, 220, 0.18, 0.12); tone('square', 165, 165, 0.22, 0.12, 0.2); tone('square', 220, 220, 0.18, 0.12, 0.45); },
    overdrive:() => { tone('sawtooth', 120, 1200, 0.5, 0.16); noise(0.5, 0.15, 600, 0, 5000); },
    enrage:   () => { tone('sawtooth', 70, 45, 1.2, 0.35); noise(1.0, 0.3, 400, 0, 100); },
    order:    (e) => tone('square', e.attack ? 700 : 950, e.attack ? 500 : 1100, 0.04, 0.05),
    recall:   () => { tone('triangle', 880, 440, 0.16, 0.1); tone('sine', 330, 660, 0.3, 0.06, 0.05); },
    won:      () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, 0.16, 0.1, i * 0.11)); },
    lost:     () => { [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f * 0.98, 0.3, 0.14, i * 0.22)); },
    card:     () => { tone('sine', 784, 784, 0.12, 0.1); tone('sine', 1175, 1175, 0.25, 0.08, 0.08); },
    upgrade:  () => { [392, 523, 784].forEach((f, i) => tone('square', f, f * 1.01, 0.1, 0.08, i * 0.05)); },
    formation:() => { tone('square', 520, 780, 0.07, 0.07); tone('square', 780, 1040, 0.08, 0.06, 0.06); },
    bounty:   () => { tone('sine', 1319, 1760, 0.12, 0.08); tone('sine', 1760, 2093, 0.14, 0.06, 0.07); },
    nope:     () => tone('square', 140, 110, 0.12, 0.08),
    jump:     () => { tone('sawtooth', 80, 1600, 0.6, 0.12); noise(0.6, 0.12, 300, 0.1, 6000); },
  };

  const voices = [], BUSY = { shot: 1, hit: 1, beam: 1, mined: 1, spawn: 1, deposit: 1, launch: 1 };
  function play(name, e = {}) {
    if (!ctx || muted || !SOUNDS[name]) return;
    const now = ctx.currentTime;
    if (GAP[name] && now - (lastAt[name] || -9) < GAP[name]) return;
    // voice budget: in a big fight at most 14 sounds per 100 ms; the busy small ones (shots, hits, beams) give way first
    while (voices.length && voices[0] < now - 0.1) voices.shift();
    if (voices.length >= 14 && BUSY[name]) return;
    voices.push(now); lastAt[name] = now;
    try { SOUNDS[name](e); } catch (err) { /* a closed context: ignore */ }
  }
  function onEvent(e) {
    if (e.type === 'order') { play(e.recall ? 'recall' : 'order', e); return; }
    if (e.type === 'explode' && e.late) return;
    play(e.type, e);
  }
  function toggle() {
    muted = !muted;
    kv.set(KEY, muted ? 'off' : 'on');
    if (master) master.gain.value = muted ? 0 : 0.32;
    syncMusic();
    return !muted;
  }
  return { play, onEvent, toggle, unlock, readMuted, setMood, toggleMusic, get music() { return musicOn; }, get mood() { return mood; }, get on() { return !muted; }, get started() { return !!ctx; } };
}
