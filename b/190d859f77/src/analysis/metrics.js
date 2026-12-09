import { LEVELS, levelById, MECHANICS } from '../data/project.js';
import { median, dur, durRange } from '../lib/format.js';

/** A play session only counts once it lasts this long (seconds). */
export const VALID_SEC = 180;

export const KINDS = {
  learn_mechanic: 'Learn a mechanic',
  complete_time: 'Clear time',
  discover_secret: 'Find a secret',
  max_deaths: 'Deaths',
  reach_end: 'Completion',
};

export function intentText(i) {
  switch (i.kind) {
    case 'learn_mechanic': return `Learn ${MECHANICS[i.mechanic]} within ${dur(i.within)}`;
    case 'complete_time': return `Clear in ${durRange(i.min, i.max)}`;
    case 'discover_secret': return `${i.min}–${i.max}% of players find the secret`;
    case 'max_deaths': return `Median deaths at most ${i.max}`;
    case 'reach_end': return `${i.target}% of players clear the level`;
    default: return '';
  }
}

export function targetText(i) {
  if (i.kind === 'learn_mechanic' || i.kind === 'complete_time') return `${i.target}%`;
  if (i.kind === 'discover_secret') return `${i.min}–${i.max}%`;
  if (i.kind === 'max_deaths') return `≤ ${i.max}`;
  return `${i.target}%`;
}

export function requiredEvents(i) {
  switch (i.kind) {
    case 'learn_mechanic': return ['level_start', `first_use:${i.mechanic}`];
    case 'complete_time': return ['level_start', 'level_end'];
    case 'discover_secret': return ['level_start', 'secret_enter'];
    case 'max_deaths': return ['level_start', 'death'];
    case 'reach_end': return ['level_start', 'level_end'];
    default: return [];
  }
}

/** Collapse a raw event stream into per-level facts. */
export function derive(s) {
  const d = { id: s.id, type: s.type, live: !!s.live, remote: !!s.remote, variants: s.variants || {}, levels: {}, wishlist: false, exit: null, crashed: false, completed: false, duration: 0, frameDrops: [] };
  const lv = (id) => (d.levels[id] ||= { start: null, end: null, deaths: [], first: {}, hints: {}, secret: false, idle: [] });
  for (const e of s.events) {
    d.duration = Math.max(d.duration, e.t);
    switch (e.name) {
      case 'level_start': lv(e.level).start = e.t; break;
      case 'level_end': lv(e.level).end = e.t; break;
      case 'death': lv(e.level).deaths.push(e); break;
      case 'first_use': lv(e.level).first[e.mech] ??= e.t; break;
      case 'hint_shown': lv(e.level).hints[e.hint] ??= e.t; break;
      case 'secret_enter': lv(e.level).secret = true; break;
      case 'idle': lv(e.level).idle.push(e); break;
      case 'frame_drop': d.frameDrops.push(e); break;
      case 'crash': d.crashed = true; break;
      case 'wishlist_click': d.wishlist = true; break;
      case 'session_end': d.exit = e; d.completed = !!e.completed; break;
      default: break;
    }
  }
  d.valid = d.duration >= VALID_SEC;
  return d;
}

const share = (n, total) => (total ? n / total : null);

function rateStatus(rate, target) {
  if (rate == null) return 'none';
  if (rate * 100 >= target) return 'pass';
  if (rate * 100 >= target - 15) return 'warn';
  return 'fail';
}

function timeBins(values, limit, step = 30) {
  // Twice the limit is enough to see the shape; longer times fall into the last bin.
  const cap = Math.max(step * 4, limit * 2);
  const n = Math.max(1, Math.ceil(cap / step));
  const bins = Array.from({ length: n }, (_, k) => ({ x0: k * step, x1: (k + 1) * step, v: 0 }));
  for (const v of values) bins[Math.min(n - 1, Math.floor(v / step))].v++;
  return { bins, cap: n * step, step };
}

/**
 * Compare one design intent with what players did.
 * `ds` are derived, valid sessions already filtered by audience.
 */
export function evaluate(intent, ds, eventStatus) {
  const L = levelById(intent.level);
  const missing = requiredEvents(intent).filter((id) => eventStatus[id] !== 'applied');
  const base = { intent, level: L, missing, n: 0, status: 'none', rate: null, satisfied: new Set(), pop: [] };
  if (missing.length) return base;

  const pop = intent.kind === 'reach_end' ? ds : ds.filter((d) => d.levels[intent.level]?.start != null);
  const res = { ...base, pop, n: pop.length };
  if (!pop.length) return res;

  const at = (d) => d.levels[intent.level];

  if (intent.kind === 'learn_mechanic') {
    const t = pop.map((d) => { const l = at(d); const f = l.first[intent.mechanic]; return f != null ? f - l.start : null; });
    const learned = t.filter((x) => x != null);
    pop.forEach((d, k) => { if (t[k] != null && t[k] <= intent.within) res.satisfied.add(d.id); });
    res.rate = share(res.satisfied.size, pop.length);
    res.median = median(learned);
    res.never = share(pop.length - learned.length, pop.length);
    res.status = rateStatus(res.rate, intent.target);
    res.hist = { type: 'time', limit: intent.within, ...timeBins(learned, intent.within), rest: pop.length - learned.length, restLabel: 'Never' };
  }

  if (intent.kind === 'complete_time') {
    const t = pop.map((d) => { const l = at(d); return l.end != null ? l.end - l.start : null; });
    const done = t.filter((x) => x != null);
    pop.forEach((d, k) => { if (t[k] != null && t[k] >= intent.min && t[k] <= intent.max) res.satisfied.add(d.id); });
    res.rate = share(res.satisfied.size, pop.length);
    res.median = median(done);
    res.slow = share(done.filter((x) => x > intent.max).length, pop.length);
    res.fast = share(done.filter((x) => x < intent.min).length, pop.length);
    res.never = share(pop.length - done.length, pop.length);
    res.status = rateStatus(res.rate, intent.target);
    res.hist = { type: 'time', limit: intent.max, band: [intent.min, intent.max], ...timeBins(done, intent.max), rest: pop.length - done.length, restLabel: 'Not cleared' };
  }

  if (intent.kind === 'discover_secret') {
    pop.forEach((d) => { if (at(d).secret) res.satisfied.add(d.id); });
    res.rate = share(res.satisfied.size, pop.length);
    const p = res.rate * 100;
    res.status = p >= intent.min && p <= intent.max ? 'pass' : p >= intent.min - 10 && p <= intent.max + 10 ? 'warn' : 'fail';
    res.hist = { type: 'share', parts: [{ label: 'Found', v: res.satisfied.size }, { label: 'Not found', v: pop.length - res.satisfied.size }], band: [intent.min, intent.max] };
  }

  if (intent.kind === 'max_deaths') {
    const c = pop.map((d) => at(d).deaths.length);
    pop.forEach((d, k) => { if (c[k] <= intent.max) res.satisfied.add(d.id); });
    res.rate = share(res.satisfied.size, pop.length);
    res.median = median(c);
    res.status = res.median <= intent.max ? 'pass' : res.median <= intent.max * 1.5 ? 'warn' : 'fail';
    const top = 8;
    const bins = Array.from({ length: top + 1 }, (_, k) => ({ x0: k, x1: k + 1, v: 0, label: k === top ? `${top}+` : String(k) }));
    for (const v of c) bins[Math.min(top, v)].v++;
    res.hist = { type: 'count', bins, limit: intent.max };
  }

  if (intent.kind === 'reach_end') {
    pop.forEach((d) => { if (d.levels[intent.level]?.end != null) res.satisfied.add(d.id); });
    res.rate = share(res.satisfied.size, pop.length);
    const p = res.rate * 100;
    res.status = p >= intent.target ? 'pass' : p >= intent.target - 10 ? 'warn' : 'fail';
    res.hist = { type: 'share', parts: [{ label: 'Cleared', v: res.satisfied.size }, { label: 'Not cleared', v: pop.length - res.satisfied.size }], band: [intent.target, 100] };
  }

  // Does meeting this intent go together with wishlisting?
  const yes = pop.filter((d) => res.satisfied.has(d.id));
  const no = pop.filter((d) => !res.satisfied.has(d.id));
  res.wish = {
    yes: share(yes.filter((d) => d.wishlist).length, yes.length), nYes: yes.length,
    no: share(no.filter((d) => d.wishlist).length, no.length), nNo: no.length,
  };

  // Split by tester type, since developers playing each other's games skew results.
  const byType = (type) => {
    const sub = pop.filter((d) => d.type === type);
    return { n: sub.length, rate: share(sub.filter((d) => res.satisfied.has(d.id)).length, sub.length) };
  };
  res.byType = { player: byType('player'), dev: byType('dev') };
  return res;
}

export function actualText(e) {
  if (e.missing.length) return `Missing ${e.missing.join(', ')}`;
  if (!e.n) return 'No data';
  const i = e.intent;
  const p = Math.round(e.rate * 100);
  switch (i.kind) {
    case 'learn_mechanic': return `${p}% in time`;
    case 'complete_time': return `${p}% in range`;
    case 'discover_secret': return `${p}% found`;
    case 'max_deaths': return `Median ${e.median}`;
    case 'reach_end': return `${p}% cleared`;
    default: return '';
  }
}

/** Comparable number for deltas between rounds. */
export function metricOf(e) {
  if (!e || e.missing.length || !e.n) return null;
  return e.intent.kind === 'max_deaths' ? e.median : e.rate;
}

export function funnel(ds) {
  const n = ds.length;
  const rows = LEVELS.map((L) => ({ id: L.id, name: L.name, v: ds.filter((d) => d.levels[L.id]?.start != null).length }));
  rows.push({ id: 'END', name: 'Completed', v: ds.filter((d) => d.completed).length });
  return { n, rows };
}

export function heat(ds, levelId, kind, bin = 2) {
  const L = levelById(levelId);
  const cols = Math.ceil(L.w / bin);
  const rows = Math.ceil(L.h / bin);
  const grid = new Array(cols * rows).fill(0);
  const pts = [];
  for (const d of ds) {
    const l = d.levels[levelId];
    if (!l) continue;
    if (kind === 'death') pts.push(...l.deaths);
    if (kind === 'idle') pts.push(...l.idle);
    if (kind === 'exit' && d.exit && d.exit.level === levelId && !d.completed) pts.push(d.exit);
  }
  for (const p of pts) {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(p.x / bin)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor(p.y / bin)));
    grid[r * cols + c]++;
  }
  const cells = [];
  grid.forEach((v, k) => { if (v) cells.push({ c: k % cols, r: Math.floor(k / cols), v }); });
  return { L, cols, rows, bin, cells, max: Math.max(0, ...grid), total: pts.length, pts };
}

/**
 * One A/B test: the intent's rate in each group and a 95% interval for the gap.
 * For a "find the secret" range, better means moving toward the range.
 */
export function experimentResult(exp, ds, intent, eventStatus) {
  const groups = { a: [], b: [] };
  for (const d of ds) {
    const v = d.variants?.[exp.id];
    if (v === 'a' || v === 'b') groups[v].push(d);
  }
  const ea = evaluate(intent, groups.a, eventStatus);
  const eb = evaluate(intent, groups.b, eventStatus);
  const out = { exp, intent, ea, eb, na: ea.n, nb: eb.n, pa: ea.rate, pb: eb.rate, diff: null, lo: null, hi: null, verdict: 'none' };
  if (out.pa == null || out.pb == null || out.na < 5 || out.nb < 5) return out;
  const dir = intent.kind === 'discover_secret' && out.pa * 100 > intent.max ? -1 : 1;
  out.diff = out.pb - out.pa;
  const se = Math.sqrt((out.pa * (1 - out.pa)) / out.na + (out.pb * (1 - out.pb)) / out.nb);
  out.lo = out.diff - 1.96 * se;
  out.hi = out.diff + 1.96 * se;
  const lo = dir > 0 ? out.lo : -out.hi;
  const hi = dir > 0 ? out.hi : -out.lo;
  out.verdict = lo > 0 ? 'b' : hi < 0 ? 'a' : 'tie';
  return out;
}

const memo = new Map();

/** Everything the report needs for one round and audience. */
export function analyze(round, sessions, { audience, intents, eventStatus }) {
  const key = `${round.id}|${sessions.length}:${sessions[sessions.length - 1]?.id}|${audience}|${JSON.stringify(intents)}|${JSON.stringify(eventStatus)}`;
  if (memo.has(key)) return memo.get(key);
  const all = sessions.map(derive);
  const scoped = audience === 'all' ? all : all.filter((d) => d.type === audience);
  const ds = scoped.filter((d) => d.valid);
  const evals = intents.map((i) => evaluate(i, ds, eventStatus));
  const out = {
    round,
    all,
    scoped,
    ds,
    total: scoped.length,
    valid: ds.length,
    validAll: all.filter((d) => d.valid).length,
    players: all.filter((d) => d.valid && d.type === 'player').length,
    devs: all.filter((d) => d.valid && d.type === 'dev').length,
    medDuration: median(ds.map((d) => d.duration)),
    wishlist: share(ds.filter((d) => d.wishlist).length, ds.length),
    evals,
    passed: evals.filter((e) => e.status === 'pass').length,
    funnel: funnel(ds),
  };
  if (memo.size > 40) memo.clear();
  memo.set(key, out);
  return out;
}
