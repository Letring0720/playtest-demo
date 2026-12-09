// Deterministic sample sessions. Each round's `params` describe how that build behaved;
// the analysis layer only ever sees the resulting event streams.
import { mulberry32, normal, lognormal, poisson, uniform, clamp, weighted } from '../lib/rng.js';
import { levelById } from './project.js';
import { get } from '../store.js';

const cache = new Map();

/** Sample sessions for the round, followed by sessions recorded in this browser. */
export function sessionsFor(round) {
  if (!round) return [];
  const live = (get().liveSessions || []).filter((s) => s.round === round.id);
  if (!round.params) return live;
  const key = `${round.id}:${round.seed}:${round.n}`;
  if (!cache.has(key)) cache.set(key, generate(round));
  return live.length ? [...cache.get(key), ...live] : cache.get(key);
}

function generate(round) {
  const rnd = mulberry32(round.seed);
  const out = [];
  for (let i = 0; i < round.n; i++) out.push(simulate(rnd, round, i));
  return out;
}

const r1 = (v) => Math.round(v * 10) / 10;
const expo = (rnd, mean) => -mean * Math.log(1 - rnd());

function place(rnd, spot, L) {
  return {
    x: r1(clamp(spot.x + normal(rnd) * spot.r * 0.5, 0.5, L.w - 0.5)),
    // Spots sit just above the floor, so only scatter upward.
    y: r1(clamp(spot.y - Math.abs(normal(rnd)) * spot.r * 0.45, 0.5, L.h - 0.5)),
  };
}

function simulate(rnd, round, i) {
  const p = round.params;
  const type = rnd() < p.devShare ? 'dev' : 'player';
  const skill = normal(rnd) * 0.9 + (type === 'dev' ? 0.6 : 0);
  const patience = normal(rnd);
  const events = [];
  let clock = uniform(rnd, 3, 8);
  let learnedWallInTime = false;
  let foundSecret = false;
  let reachedL3 = false;
  // A/B split by session number, so it doesn't disturb the random draws below.
  const exp = p.experiment;
  const variant = exp ? (Math.imul(i + 1, 2654435761) >>> 31 ? 'b' : 'a') : null;

  const finish = (level, at, pos, completed) => {
    const pW = 0.015 + (reachedL3 ? 0.04 : 0) + (completed ? 0.12 : 0) + (learnedWallInTime ? 0.05 : 0) + (foundSecret ? 0.04 : 0);
    if (rnd() < pW) events.push({ t: r1(completed ? at + uniform(rnd, 2, 12) : at - 1), name: 'wishlist_click', level });
    const end = completed ? at + uniform(rnd, 14, 30) : at;
    events.push({ t: r1(end), name: 'session_end', level, ...pos, completed });
    events.sort((a, b) => a.t - b.t);
    return { id: `${round.id}-${String(i + 1).padStart(3, '0')}`, type, events, variants: exp ? { [exp.id]: variant } : undefined };
  };

  // Runs one level. `body` fills `ev` (times relative to level start) and returns { dur, quitAt, quitSpot }.
  const level = (id, body) => {
    const L = levelById(id);
    const ev = [];
    const add = (t, name, data = {}) => ev.push({ t, name, level: id, ...data });
    const res = body(L, add);
    const cut = res.quitAt ?? res.dur;
    for (const e of ev) if (e.t <= cut) events.push({ ...e, t: r1(clock + e.t) });
    events.push({ t: r1(clock), name: 'level_start', level: id });
    if (res.quitAt != null) {
      const pos = place(rnd, res.quitSpot ?? weighted(rnd, L.exitSpots), L);
      return { quit: true, at: clock + res.quitAt, pos };
    }
    events.push({ t: r1(clock + res.dur), name: 'level_end', level: id });
    clock += res.dur + uniform(rnd, 2, 5);
    return { quit: false };
  };

  const deathsAt = (L, add, times, spots = L.deathSpots) => {
    for (const t of times) {
      const s = weighted(rnd, spots);
      add(t, 'death', { ...place(rnd, s, L), cause: s.cause });
    }
  };

  // L1 — basic jumping.
  let r = level('L1', (L, add) => {
    const dur = lognormal(rnd, 88 * Math.exp(-0.15 * skill), 0.28);
    add(uniform(rnd, 2, 6), 'first_use', { mech: 'jump' });
    const n = poisson(rnd, Math.max(0.2, 0.9 - 0.4 * skill));
    deathsAt(L, add, Array.from({ length: n }, () => uniform(rnd, 0.15, 0.95) * dur));
    if (rnd() < 0.09) return { dur, quitAt: uniform(rnd, 15, Math.min(dur, 140)) };
    if (rnd() < 0.05 + (patience < -1 ? 0.06 : 0)) return { dur, quitAt: uniform(rnd, 0.3, 0.95) * dur };
    return { dur };
  });
  if (r.quit) return finish('L1', r.at, r.pos, false);

  // L2 — wall grab. The hint only appears after `hintDeaths` deaths at the bottom of the shaft.
  r = level('L2', (L, add) => {
    const natural = lognormal(rnd, 280 * Math.exp(-0.38 * skill), 0.45);
    const deathTimes = [];
    let d = 40 + expo(rnd, 55);
    while (d < natural && deathTimes.length < 12) { deathTimes.push(d); d += 20 + expo(rnd, 55); }
    const hintAt = p.hintDeaths === 0
      ? uniform(rnd, 8, 16) // shown on reaching the shaft
      : deathTimes.length >= p.hintDeaths ? deathTimes[p.hintDeaths - 1] + 1.5 : null;
    // Some players skim past a hint that shows before they need it.
    const ignores = p.hintDeaths === 0 && rnd() < (type === 'dev' ? 0.1 : 0.25);
    let learn = natural;
    if (hintAt != null && !ignores) learn = Math.min(natural, hintAt + lognormal(rnd, 22, 0.4));
    const shaft = L.deathSpots[0];
    deathsAt(L, add, deathTimes.filter((x) => x < learn), [shaft]);
    if (hintAt != null && hintAt < learn) add(hintAt, 'hint_shown', { hint: 'wall_grab' });
    for (let k = 0, it = 50 + expo(rnd, 20); it < learn && k < 8; k++, it += 30 + expo(rnd, 12)) {
      add(it, 'idle', { ...place(rnd, weighted(rnd, L.idleSpots), L), dur: r1(uniform(rnd, 8, 26)) });
    }
    if (learn > 230 && rnd() < clamp(0.45 - 0.12 * patience, 0.1, 0.75)) {
      return { dur: learn + 60, quitAt: uniform(rnd, 170, learn), quitSpot: L.exitSpots[0] };
    }
    add(learn, 'first_use', { mech: 'wall_grab' });
    if (learn <= 180) learnedWallInTime = true;
    const climb = lognormal(rnd, 70, 0.3);
    const post = poisson(rnd, Math.max(0.3, 1.1 - 0.3 * skill));
    deathsAt(L, add, Array.from({ length: post }, () => learn + uniform(rnd, 0, climb)), L.deathSpots.map((s) => ({ ...s, w: 1 })));
    if (rnd() < 0.04) return { dur: learn + climb, quitAt: learn + uniform(rnd, 10, climb), quitSpot: L.exitSpots[2] };
    return { dur: learn + climb };
  });
  if (r.quit) return finish('L2', r.at, r.pos, false);
  reachedL3 = true;

  // L3 — dash over the river gaps.
  r = level('L3', (L, add) => {
    const early = p.dashSignEarly;
    const dur = lognormal(rnd, 170 * Math.exp(-0.15 * skill) * (early ? 1 : 1.2), 0.3);
    const n = poisson(rnd, Math.max(0.3, 1.5 - 0.4 * skill + (early ? 0 : 1.2)));
    const times = Array.from({ length: n }, () => uniform(rnd, 0.1, 0.9) * dur).sort((a, b) => a - b);
    let learn;
    if (early) {
      add(2, 'hint_shown', { hint: 'dash' });
      learn = lognormal(rnd, 22 * Math.exp(-0.2 * skill), 0.45);
    } else {
      const firstDeath = times[0] ?? uniform(rnd, 20, 50);
      add(firstDeath + 1, 'hint_shown', { hint: 'dash' });
      learn = Math.min(lognormal(rnd, 80 * Math.exp(-0.25 * skill), 0.5), firstDeath + lognormal(rnd, 15, 0.4));
    }
    add(Math.min(learn, dur * 0.7), 'first_use', { mech: 'dash' });
    deathsAt(L, add, times);
    if (rnd() < 0.22) add(uniform(rnd, 0.4, 0.7) * dur, 'frame_drop', { x: r1(uniform(rnd, 37, 43)), y: 12, fps: Math.round(uniform(rnd, 21, 29)) });
    if (rnd() < 0.012) {
      const at = uniform(rnd, 0.3, 0.8) * dur;
      add(at, 'crash');
      return { dur, quitAt: at, quitSpot: { x: 41, y: 12, r: 1 } };
    }
    if (rnd() < 0.08 + (n > 4 ? 0.12 : 0)) return { dur, quitAt: uniform(rnd, 0.3, 0.95) * dur };
    return { dur };
  });
  if (r.quit) return finish('L3', r.at, r.pos, false);

  // L4 — a hidden room behind a cracked wall.
  r = level('L4', (L, add) => {
    const dur = lognormal(rnd, 200 * Math.exp(-0.12 * skill), 0.3);
    const vis = p.secretVis + (variant === 'b' ? exp.secretVisB || 0 : 0);
    const secretP = clamp(vis + 0.06 * skill + (type === 'dev' ? 0.06 : 0), 0.02, 0.9);
    // With an experiment, the group changes who finds the room; keep the draws for the rest of the
    // session independent of that, so the two groups differ only in this.
    const side = exp ? mulberry32((round.seed * 7919 + i) >>> 0) : rnd;
    if (rnd() < secretP) {
      foundSecret = true;
      add(uniform(side, 30, dur * 0.8), 'secret_enter', { area: 'CrackedWall', ...place(side, L.secret, L) });
    }
    deathsAt(L, add, Array.from({ length: poisson(rnd, 1.1) }, () => uniform(rnd, 0.1, 0.9) * dur));
    for (let k = poisson(rnd, 0.8); k > 0; k--) {
      add(uniform(rnd, 0.2, 0.9) * dur, 'idle', { ...place(rnd, weighted(rnd, L.idleSpots), L), dur: r1(uniform(rnd, 8, 20)) });
    }
    if (rnd() < 0.14 + (patience < -0.8 ? 0.06 : 0)) return { dur, quitAt: uniform(rnd, 0.3, 0.95) * dur };
    return { dur };
  });
  if (r.quit) return finish('L4', r.at, r.pos, false);

  // L5 — final run.
  r = level('L5', (L, add) => {
    const dur = lognormal(rnd, 110, 0.3);
    deathsAt(L, add, Array.from({ length: poisson(rnd, Math.max(0.3, 1.4 - 0.3 * skill)) }, () => uniform(rnd, 0.1, 0.9) * dur));
    if (rnd() < 0.05) return { dur, quitAt: uniform(rnd, 0.3, 0.95) * dur };
    return { dur };
  });
  if (r.quit) return finish('L5', r.at, r.pos, false);

  const L5 = levelById('L5');
  return finish('L5', clock, { x: L5.exit[0], y: L5.exit[1] }, true);
}
