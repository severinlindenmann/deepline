// Small key-value store for the save, the run log and settings. In a normal browser tab it is localStorage.
// In the orch app (its safe frame has no localStorage) it is the app server: GET api/kv once at start,
// POST api/kv on every change. Without either it keeps values in memory for this visit only.
let mem = null, server = false;

export async function loadKv() {
  try { localStorage.setItem('deepline.kv', '1'); localStorage.removeItem('deepline.kv'); return 'browser'; } catch (e) { /* safe frame */ }
  mem = {};
  try {
    const r = await fetch('api/kv', { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) { mem = await r.json(); server = true; }
  } catch (e) { /* no server: memory only */ }
  return server ? 'server' : 'memory';
}
function push(key, value) {
  fetch('api/kv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value }) }).catch(() => {});
}
export const kv = {
  get(k) { if (mem) return k in mem ? mem[k] : null; try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { v = String(v); if (mem) { mem[k] = v; if (server) push(k, v); return; } try { localStorage.setItem(k, v); } catch (e) { /* full */ } },
  remove(k) { if (mem) { delete mem[k]; if (server) push(k, null); return; } try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  get where() { return server ? 'server' : mem ? 'memory' : 'browser'; },
};
