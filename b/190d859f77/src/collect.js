// Plays leave the browser: each play is sent to serve.py in batches while it runs, and the developer
// side keeps every device's plays in step (stored in .playtest/playtest.db). Without serve.py, plays
// stay in this browser's localStorage as before.
//
// Session `src`: 'server' came from the database; 'pending' was played here and is on its way;
// none = only in this browser.
import * as store from './store.js';
import { toast } from './lib/dom.js';

const FLUSH_MS = 5000;
const POLL_MS = 3000;

const info = { available: false, role: 'dev', root: null, lan: [], active: 0, lobby: null };
export const serverInfo = () => info;
export const isPlayer = () => info.role === 'player';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(method, url, body) {
  const res = await fetch(url, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new HttpError(res.status, j?.error || String(res.status));
  return j;
}

/** Asks serve.py who we are. Players on another computer (serve.py --lan) only get the lobby. */
export async function loadInfo() {
  try {
    const j = await call('GET', '/api/info');
    // A static host can answer any path with a page; only serve.py answers with a role.
    if (!j || typeof j.role !== 'string') throw new Error('no platform server');
    Object.assign(info, j, { available: true });
  } catch {
    return info; // plain static server
  }
  if (isPlayer()) {
    try { info.lobby = await call('GET', '/api/lobby'); } catch { /* no snapshot yet */ }
  }
  return info;
}

/** The round the lobby offers. On another computer this comes from the developer's platform. */
export function lobbyRound() {
  const cfg = isPlayer() ? info.lobby : null;
  if (cfg?.round) return { id: cfg.round.id, build: cfg.round.build, experiments: cfg.experiments || [] };
  const r = store.activeRound();
  return { id: r.id, build: r.build, experiments: store.experimentsFor(r.id) };
}

// ---------- one play on its way ----------

/**
 * Opens a play on the server and sends what `rec` records every few seconds.
 * meta: { round | game, build, type, variants, consent }
 */
export function openPlay(meta, rec) {
  const p = { id: null, token: null, seq: 0, queue: [], dead: !info.available, busy: null, timer: 0 };
  const ready = p.dead ? Promise.resolve() : call('POST', '/api/play', meta)
    .then((r) => { p.id = r.id; p.token = r.token; })
    .catch(() => { p.dead = true; });

  function take() {
    const d = rec.drain();
    if (d.events.length || d.trail.length) p.queue.push({ seq: p.seq++, ...d });
  }
  const body = (end) => ({ token: p.token, t: Math.round(rec.time * 10) / 10, chunks: p.queue, ...(end ? { end } : {}) });

  async function flush(end) {
    await ready;
    if (p.dead) return false;
    take();
    const sent = p.queue.length;
    try {
      await call('POST', `/api/play/${p.id}`, body(end));
      p.queue.splice(0, sent);
      return true;
    } catch (e) {
      if ([403, 404, 409].includes(e.status)) p.dead = true; // the server will not take more
      return false; // network trouble: the queue goes again next time
    }
  }
  p.timer = setInterval(() => { if (!p.busy) p.busy = flush().finally(() => { p.busy = null; }); }, FLUSH_MS);

  return {
    get id() { return p.id; },
    get token() { return p.token; },
    get dead() { return p.dead; },
    /** end: { reason, completed, input, plugin } */
    async finish(end) {
      clearInterval(p.timer);
      await p.busy;
      return flush(end);
    },
    /** For pagehide: the page may be gone before a fetch returns. */
    beacon(end) {
      clearInterval(p.timer);
      if (p.dead || !p.id) return;
      take();
      navigator.sendBeacon(`/api/play/${p.id}`, new Blob([JSON.stringify(body(end))], { type: 'text/plain' }));
    },
  };
}

export async function sendFeedback(id, token, data) {
  if (!info.available || !token) return;
  try { await call('POST', `/api/play/${id}/feedback`, { token, ...data }); } catch { /* kept locally */ }
}

export async function deleteSession(id) {
  if (!info.available || isPlayer()) return;
  try { await call('DELETE', `/api/sessions/${encodeURIComponent(id)}`); } catch { /* already gone */ }
}

// ---------- developer side: every device's plays ----------

let rev = 0;
let first = true;

async function pull(onChange) {
  let res;
  try { res = await call('GET', `/api/sessions?after=${rev}`); } catch { return; }
  const ids = new Set(res.ids);
  const fresh = new Map(res.sessions.map((x) => [x.id, x]));
  const s = store.get();
  const known = new Set(s.liveSessions.map((x) => x.id));
  const gone = s.liveSessions.some((x) => x.src === 'server' && !ids.has(x.id));
  const activeChanged = res.active !== info.active;
  info.active = res.active;
  if (fresh.size || gone) {
    store.set((st) => {
      st.liveSessions = st.liveSessions.filter((x) => !fresh.has(x.id) && (x.src !== 'server' || ids.has(x.id)));
      st.liveSessions.push(...fresh.values());
      if (st.ui.sessionId && !st.liveSessions.some((x) => x.id === st.ui.sessionId) && !/-\d+$/.test(st.ui.sessionId)) st.ui.sessionId = null;
    });
  } else if (activeChanged) {
    onChange();
  }
  const arrived = [...fresh.values()].filter((x) => !known.has(x.id));
  if (!first && arrived.length) toast(`New playtest ${arrived.map((x) => x.id).join(', ')}`);
  rev = res.rev;
  first = false;
}

export async function startCollect(onChange) {
  if (!info.available || isPlayer()) return;
  await pull(onChange);
  setInterval(() => pull(onChange), POLL_MS);
}
