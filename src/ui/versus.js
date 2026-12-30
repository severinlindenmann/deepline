// Live 1v1 duel client (PER-309): lockstep over the app server's relay (api/duel/*, publish/deepline/duel.py).
// Time is cut into turns of VERSUS.turnTicks ticks. A click goes into the next turn this browser sends; a turn is played
// only when both players' commands for it have come back from the server, so both browsers play exactly the same game.
// Every VERSUS.hashEvery turns the state fingerprint goes to the server, which compares the two.
import { createVersus, step, command, viewOf, viewEvent, summary, hash, DT } from '../sim/versus.js';
import { VERSUS } from '../sim/data.js';

const V = VERSUS;

async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  const j = await r.json().catch(() => ({ error: 'bad answer' }));
  if (!r.ok && !j.error) j.error = 'server ' + r.status;
  return j;
}
export const duelApi = {
  available: async () => { try { const r = await fetch('api/duel/list', { cache: 'no-store' }); return r.ok && Array.isArray((await r.json()).open); } catch (e) { return false; } },
  list: async () => { try { return (await (await fetch('api/duel/list', { cache: 'no-store' })).json()).open || []; } catch (e) { return []; } },
  open: (name) => post('api/duel/open', { name }),
  join: (room, name) => post('api/duel/join', { room, name }),
};

// One live duel. `seat` is the answer of open or join: {room, side, key, seed, rival?}.
export function makeLockstep(seat) {
  const me = seat.side, s = createVersus(seat.seed);
  const st = {
    room: seat.room, me, rival: seat.rival || '', started: me === 1, ping: 0, stalled: 0, desync: null, gone: false,
    results: [null, null], agree: null, closed: false, endHash: '', endTick: 0, errors: 0, stallTotal: 0, pingMax: 0, rtt: 0,
  };
  let exec = 0, sent = 0, clock = 0, have = -1, pending = [], events = [], delay = V.delay;
  const outbox = [], got = new Map(), hashOut = [];
  let result = null, resultSent = false, kick = null;
  const nudge = () => { if (kick) { kick(); kick = null; } };

  function cmd(c) { if (s.phase === 'play' && pending.length < 16) pending.push(c); }

  // dt: game seconds to play now; wallDt: real seconds (they differ only when a test runs the game faster)
  function update(dt, wallDt = dt) {
    if (!st.started || st.closed) return;
    // input delay in turns: enough to cover one round trip to the server and a bit more, never below VERSUS.delay
    const turnMs = V.turnTicks * DT * 1000 * (dt > 0 ? wallDt / dt : 1);
    delay = Math.max(V.delay, Math.min(20, Math.ceil(st.rtt * 1.5 / turnMs) + 2));
    clock = Math.min(clock + dt / (V.turnTicks * DT), exec + delay); // never run ahead of the turns we have
    const now = Math.floor(clock);
    while (s.phase === 'play' && sent <= exec + delay && sent <= now + delay) { // close the next turns (maybe empty) for sending
      outbox.push({ t: sent, c: pending.splice(0, 8) }); sent++; nudge();
    }
    let n = 0;
    while (got.has(exec) && exec <= now && n++ < 40) { // play every complete turn that is due
      const [c0, c1] = got.get(exec); got.delete(exec);
      if (s.phase === 'play') {
        for (const c of c0) command(s, 0, c);
        for (const c of c1) command(s, 1, c);
        for (let i = 0; i < V.turnTicks && s.phase === 'play'; i++) step(s);
        for (const e of s.events) events.push(viewEvent(e, me));
        s.events.length = 0;
        if (exec % V.hashEvery === 0 || s.phase !== 'play') { hashOut.push({ t: exec, h: hash(s) }); nudge(); }
        if (s.phase !== 'play' && !result) { st.endHash = hash(s); st.endTick = s.tick; result = { winner: s.winner, tick: s.tick, hash: st.endHash }; nudge(); }
      }
      exec++;
    }
    st.stalled = !got.has(exec) && exec <= now && s.phase === 'play' ? st.stalled + wallDt : 0;
    if (st.stalled) st.stallTotal += wallDt;
  }

  function take(r) {
    if (r.started && !st.started) st.started = true;
    st.rival = r.rival || st.rival;
    for (const t of r.turns) if (t.t > have) { got.set(t.t, t.c); have = t.t; }
    while (outbox.length && outbox[0].t <= r.acked) outbox.shift();
    st.desync = r.desync; st.gone = !!r.gone; st.results = r.results; st.agree = r.agree;
    if (s.phase !== 'play' && (st.agree !== null || st.gone)) st.closed = true; // both results are in: done
  }
  async function call(body) {
    let r;
    try { r = await post('api/duel/sync', body); } catch (e) { r = { error: 'offline' }; }
    if (r.error) {
      st.errors++;
      if (r.error === 'no such duel') { st.gone = true; st.closed = true; }
      else await new Promise(ok => setTimeout(ok, 500));
      return null;
    }
    st.errors = 0; take(r); return r;
  }
  const base = () => ({ room: seat.room, side: me, key: seat.key, have });
  // Two loops: one sends this browser's turns at once (the server answers without waiting), the other waits on the server
  // for the rival's turns (long poll). A send never queues behind a wait.
  async function sendLoop() {
    while (!st.closed) {
      if (!outbox.length && !hashOut.length && !(result && !resultSent)) { await new Promise(ok => { kick = ok; setTimeout(ok, 250); }); continue; }
      const body = { ...base(), batches: outbox.slice(0, 300), hashes: hashOut.splice(0, 50), noWait: true };
      if (result && !resultSent) body.result = result;
      const t0 = performance.now(), r = await call(body);
      if (!r) { hashOut.unshift(...body.hashes); continue; }
      if (body.result) resultSent = true;
      st.ping = Math.round(performance.now() - t0); st.pingMax = Math.max(st.pingMax, st.ping);
      st.rtt = st.rtt ? st.rtt * 0.8 + st.ping * 0.2 : st.ping;
    }
  }
  async function recvLoop() { while (!st.closed) await call(base()); }
  sendLoop(); recvLoop();

  return {
    st, s, me,
    cmd, update,
    view: () => viewOf(s, me),
    drain: () => { const e = events; events = []; return e; },
    summary: () => summary(s, me),
    hash: () => hash(s),
    close: () => { st.closed = true; },
    turns: () => ({ exec, sent, have, clock, delay }),
  };
}
