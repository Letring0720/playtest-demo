// Playtest web bridge, version 1.
//
// A web build running in the lobby's iframe talks to the platform with window.parent.postMessage.
// Every message is a plain object with `playtest: 1` and a `type`:
//
//   { playtest: 1, type: 'hello', engine: 'godot', plugin: '0.1.0', build: 'v0.4.3', units: 'px' }
//   { playtest: 1, type: 'event', name: 'level_start', level: 'L1' }
//   { playtest: 1, type: 'event', name: 'death', level: 'L2', data: { x: 512, y: 300, cause: 'spike' } }
//   { playtest: 1, type: 'event', name: 'first_use', level: 'L2', data: { mech: 'wall_grab' } }
//   { playtest: 1, type: 'event', name: '<anything>', level, data }   custom events
//   { playtest: 1, type: 'pos', level: 'L2', x: 512, y: 300 }        position, about every 0.5 s
//   { playtest: 1, type: 'perf', fps: 24 }                            only when frames drop
//   { playtest: 1, type: 'end', completed: true }                     game finished
//
// The platform keeps the clock, so messages carry no timestamps. The Godot addon in /godot sends
// exactly these messages; createBridgeSender() below is the same thing for games written in JS.

export const PROTOCOL = 1;

/** Game side: the recorder interface the game already calls, forwarded to the platform. */
export function createBridgeSender({ engine = 'web', build = null, units = 'tile' } = {}) {
  const post = (msg) => window.parent?.postMessage({ playtest: PROTOCOL, ...msg }, '*');
  let level = null;
  let lastPos = -Infinity;
  let t = 0;
  post({ type: 'hello', engine, plugin: 'js-0.1.0', build, units });
  return {
    level_start(id) { level = id; post({ type: 'event', name: 'level_start', level }); },
    level_end(id, data = {}) { post({ type: 'event', name: 'level_end', level: id, data }); },
    death(x, y, cause) { post({ type: 'event', name: 'death', level, data: { x, y, cause } }); },
    first_use(mech) { post({ type: 'event', name: 'first_use', level, data: { mech } }); },
    event(name, data = {}) { post({ type: 'event', name, level, data }); },
    input() { /* the platform counts key presses itself */ },
    /** A value the platform may set for this player (A/B tests): ?pt_tunables={"name": value} */
    tunable(name, fallback) {
      try {
        const t = JSON.parse(new URLSearchParams(location.search).get('pt_tunables') || '{}');
        if (!(name in t)) return fallback;
        return typeof fallback === 'number' ? Number(t[name]) : t[name];
      } catch {
        return fallback;
      }
    },
    frame(dt, x, y) {
      t += dt;
      if (t - lastPos >= 0.5) { post({ type: 'pos', level, x, y }); lastPos = t; }
    },
    end({ completed }) { post({ type: 'end', completed: !!completed }); },
  };
}

const IDLE_BY_UNITS = { tile: 0.5, px: 8, m: 0.3 };

/**
 * Platform side: feed what the iframe sends into a recorder.
 * Also collects what needs no plugin at all, by watching the (same-origin) iframe directly:
 * key presses, frame rate and uncaught errors. Returns a controller with stop() and state.
 */
export function attachBridge(iframe, makeRecorder) {
  const state = { hello: null, plugin: false, pos: null, completed: false, rec: null, messages: 0, pageFps: 60 };
  // When the platform page itself runs slow, the browser is throttling (hidden tab or panel), not the game.
  const throttled = () => document.hidden || state.pageFps < 30;
  // A drop is measured against what the browser gives this page: on a 30 Hz screen or in a capped
  // browser a game at 29 fps is running as fast as it can.
  const low = (fps) => fps < Math.min(30, state.pageFps * 0.8);
  const rec = makeRecorder({ idleRadius: 0.5 });
  state.rec = rec;
  let raf = 0;
  let last = performance.now();
  const firsts = new Set();

  function onMessage(ev) {
    if (ev.source !== iframe.contentWindow) return;
    const m = ev.data;
    if (!m || m.playtest !== PROTOCOL) return;
    state.messages++;
    state.plugin = true;
    if (m.type === 'hello') { state.hello = m; return; }
    if (m.type === 'pos') { state.pos = { x: Number(m.x), y: Number(m.y) }; return; }
    if (m.type === 'perf') { if (!throttled() && low(Number(m.fps))) rec.event('frame_drop', { fps: Math.round(m.fps), ...(state.pos || {}) }); return; }
    if (m.type === 'end') { state.completed = !!m.completed; return; }
    if (m.type !== 'event' || typeof m.name !== 'string') return;
    const d = m.data || {};
    switch (m.name) {
      case 'level_start': rec.level_start(String(m.level ?? '')); break;
      case 'level_end': rec.level_end(String(m.level ?? ''), d); break;
      case 'death': rec.death(Number(d.x ?? state.pos?.x ?? 0), Number(d.y ?? state.pos?.y ?? 0), d.cause ?? null); break;
      case 'first_use':
        if (!firsts.has(d.mech)) { firsts.add(d.mech); rec.first_use(String(d.mech)); }
        break;
      default: rec.event(m.name.slice(0, 64), d);
    }
  }

  // Plugin-free signals. Only possible because the build is served from the platform's own origin.
  const hooks = [];
  function hookFrame() {
    let win;
    try { win = iframe.contentWindow; void win.document; } catch { return; }
    const onKey = (e) => { if (!e.repeat) rec.input(); };
    const onError = (e) => rec.event('crash', { message: String(e.message || e.reason || 'error').slice(0, 200) });
    win.addEventListener('keydown', onKey, true);
    win.addEventListener('error', onError);
    win.addEventListener('unhandledrejection', onError);
    hooks.push(() => { try { win.removeEventListener('keydown', onKey, true); win.removeEventListener('error', onError); win.removeEventListener('unhandledrejection', onError); } catch { /* frame gone */ } });
    // Frame rate as the game sees it.
    let frames = 0;
    let since = performance.now();
    const loadedAt = since;
    let lastDrop = -Infinity;
    const tick = () => {
      frames++;
      const now = performance.now();
      if (now - since >= 1000) {
        const fps = (frames * 1000) / (now - since);
        // Skip the first seconds: engines load their data then and frames stall by design.
        if (low(fps) && now - loadedAt > 3000 && rec.time - lastDrop > 5 && !throttled()) { rec.event('frame_drop', { fps: Math.round(fps) }); lastDrop = rec.time; }
        frames = 0;
        since = now;
      }
      if (!stopped) win.requestAnimationFrame(tick);
    };
    win.requestAnimationFrame(tick);
  }
  let stopped = false;
  iframe.addEventListener('load', hookFrame);
  addEventListener('message', onMessage);

  let pageFrames = 0;
  let pageSince = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    pageFrames++;
    if (now - pageSince >= 1000) {
      state.pageFps = (pageFrames * 1000) / (now - pageSince);
      pageFrames = 0;
      pageSince = now;
    }
    if (state.hello && !state.idleSet) {
      state.idleSet = true;
      rec.setIdleRadius?.(IDLE_BY_UNITS[state.hello.units] ?? IDLE_BY_UNITS.px);
    }
    rec.frame(dt, state.pos?.x ?? null, state.pos?.y ?? null);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    state,
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      removeEventListener('message', onMessage);
      iframe.removeEventListener('load', hookFrame);
      hooks.forEach((f) => f());
      return rec.end({ completed: state.completed, x: state.pos?.x ?? null, y: state.pos?.y ?? null });
    },
  };
}
