// Browser version of the Playtest plugin. Same calls as the Godot autoload:
//   level_start(id), level_end(id, data), death(x, y, cause), first_use(mech), event(name, data)
// plus what it collects on its own: position samples, idle spots, input rhythm, frame drops, exit point.
// drain() hands over what is new since the last call; end() returns the whole play.

const SAMPLE_SEC = 0.5;
const IDLE_SEC = 8;
const IDLE_RADIUS = 0.5;
const LOW_FPS = 30;

const r1 = (v) => Math.round(v * 10) / 10;

export function createRecorder({ id, round = null, game = null, type = 'player', build, variants, trackFps = true, idleRadius = IDLE_RADIUS }) {
  let idleR = idleRadius;
  let t = 0;
  let level = null;
  let lastSample = -Infinity;
  let anchor = null; // { x, y, t } where the player last moved
  let lastPress = null;
  let presses = 0;
  const gaps = [];
  const fps = { frames: 0, time: 0, lastDrop: -Infinity };
  const firsts = new Set();
  const events = [];
  const trail = [];
  let sentEvents = 0;
  let sentTrail = 0;

  const push = (name, data = {}, at = t) => events.push({ t: r1(at), name, level, ...data });

  function flushIdle(x, y) {
    if (anchor && t - anchor.t >= IDLE_SEC) push('idle', { x: r1(anchor.x), y: r1(anchor.y), dur: r1(t - anchor.t) }, anchor.t);
    anchor = { x, y, t };
  }

  return {
    get time() { return t; },
    setIdleRadius(v) { idleR = v; },

    level_start(levelId) {
      level = levelId;
      anchor = null;
      push('level_start');
    },
    level_end(levelId, data = {}) { push('level_end', data); },
    death(x, y, cause) { push('death', { x: r1(x), y: r1(y), cause }); },
    first_use(mech) {
      if (firsts.has(mech)) return;
      firsts.add(mech);
      push('first_use', { mech });
    },
    event(name, data = {}) { push(name, data); },

    /** What was recorded since the last call, for sending in batches while the play runs. */
    drain() {
      const out = { events: events.slice(sentEvents), trail: trail.slice(sentTrail) };
      sentEvents = events.length;
      sentTrail = trail.length;
      return out;
    },

    input() {
      presses++;
      if (lastPress != null) gaps.push(t - lastPress);
      lastPress = t;
    },

    /**
     * Call once per rendered frame with real elapsed seconds and the player's position.
     * Position may be null when the game doesn't report one (no plugin): then only time moves.
     */
    frame(dt, x, y) {
      t += dt;
      if (x != null && y != null) {
        if (t - lastSample >= SAMPLE_SEC) {
          trail.push([r1(t), level, r1(x), r1(y)]);
          lastSample = t;
        }
        if (!anchor) anchor = { x, y, t };
        else if (Math.hypot(x - anchor.x, y - anchor.y) > idleR) flushIdle(x, y);
      }
      if (!trackFps) return;
      fps.frames++;
      fps.time += dt;
      if (fps.time >= 1) {
        const v = fps.frames / fps.time;
        if (v < LOW_FPS && t - fps.lastDrop > 5) {
          push('frame_drop', { x: r1(x), y: r1(y), fps: Math.round(v) });
          fps.lastDrop = t;
        }
        fps.frames = 0;
        fps.time = 0;
      }
    },

    end({ completed, x, y }) {
      const pos = x != null && y != null ? { x: r1(x), y: r1(y) } : {};
      if (x != null && y != null) flushIdle(x, y);
      push('session_end', { ...pos, completed: !!completed });
      const sorted = [...gaps].sort((a, b) => a - b);
      return {
        id,
        round,
        game,
        build,
        variants,
        type,
        live: true,
        at: new Date().toISOString(),
        events: [...events].sort((a, b) => a.t - b.t),
        trail,
        input: { presses, medianGap: sorted.length ? Math.round(sorted[sorted.length >> 1] * 100) / 100 : null },
      };
    },
  };
}
