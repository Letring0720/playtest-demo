import { html, copyText, download, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { mmss, pct, int, pp } from '../lib/format.js';
import { PROJECT, LEVELS, MECHANICS, levelById } from '../data/project.js';
import { sessionsFor } from '../data/sessions.js';
import * as store from '../store.js';
import { rounds, roundById, previousRound, experimentsFor, activeRound } from '../store.js';
import { intentText, targetText, metricOf, heat, KINDS, experimentResult } from '../analysis/metrics.js';
import { projectMap } from '../data/projectmap.js';
import { findings } from '../analysis/suggest.js';
import { histogram, shareBar, hbars, funnelChart, heatmap, heatRamp, bullet, spark } from '../ui/charts.js';
import { hl } from '../ui/code.js';
import { analysisFor, status, delta, AUDIENCE, ROUND_STATUS, metricText, changeDiff } from './common.js';
import { suggestionId, statusOf, changeOf, changesForBuild, effectOf, SOURCE, board } from '../workflow.js';
import { fixActions } from './fixes.js';
import { aiDialog } from './ai.js';
import { deleteSession } from '../collect.js';

const HEAT_KINDS = { death: 'Deaths', exit: 'Exits', idle: 'Idle' };

// Replays one session's path on the heatmap. Looks the dot up every frame, so re-renders don't stop it.
let replay = null;
function startReplay(id, level) {
  if (replay) cancelAnimationFrame(replay.raf);
  const s = store.get();
  const raw = sessionsFor(roundById(s.ui.roundId)).find((x) => x.id === id);
  const pts = (raw?.trail || []).filter((p) => p[1] === level);
  if (pts.length < 2) return;
  const t0 = pts[0][0];
  const t1 = pts[pts.length - 1][0];
  const speed = Math.max(4, (t1 - t0) / 20); // at least 4x, never longer than 20 s
  const begin = performance.now();
  const step = (now) => {
    const t = t0 + ((now - begin) / 1000) * speed;
    const dot = document.getElementById('replay-dot');
    const label = document.getElementById('replay-t');
    if (!dot || t >= t1) {
      if (dot) dot.style.display = 'none';
      if (label) label.textContent = '';
      replay = null;
      return;
    }
    let k = pts.findIndex((p) => p[0] > t);
    if (k <= 0) k = 1;
    const [ta, , xa, ya] = pts[k - 1];
    const [tb, , xb, yb] = pts[k];
    const jump = Math.hypot(xb - xa, yb - ya) > 4; // respawn: don't slide across the level
    const f = jump ? 0 : Math.min(1, (t - ta) / Math.max(0.001, tb - ta));
    dot.setAttribute('cx', String((xa + (xb - xa) * f) * 10));
    dot.setAttribute('cy', String((ya + (yb - ya) * f - 0.6) * 10));
    dot.style.display = '';
    if (label) label.textContent = mmss(t);
    replay.raf = requestAnimationFrame(step);
  };
  replay = { raf: requestAnimationFrame(step) };
}

// On tablets the detail pane sits under the list; bring it into view after a pick.
function showDetail() {
  if (!matchMedia('(max-width: 1180px)').matches) return;
  requestAnimationFrame(() => document.querySelector('[data-scroll="detail"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

export const actions = {
  audience: ({ v }) => store.set((s) => { s.ui.audience = v; }),
  'pick-intent': ({ id }) => {
    store.set((s) => {
      s.ui.intentId = id;
      s.ui.sessionId = null;
      const i = s.intents.find((x) => x.id === id);
      if (i) s.ui.heatLevel = i.level;
    });
    showDetail();
  },
  'pick-session': ({ id, level }) => {
    store.set((s) => {
      s.ui.sessionId = id;
      if (level) s.ui.heatLevel = level;
    });
    showDetail();
  },
  'close-session': () => store.set((s) => { s.ui.sessionId = null; }),
  'open-result': ({ round, intent }) => {
    store.set((s) => {
      s.ui.roundId = round;
      if (intent) s.ui.intentId = intent;
      s.ui.sessionId = null;
      const i = s.intents.find((x) => x.id === intent);
      if (i) s.ui.heatLevel = i.level;
    });
    location.hash = '#/report';
  },
  'sessions-all': () => store.set((s) => { s.ui.showAllSessions = !s.ui.showAllSessions; }),
  'session-del': ({ id }) => {
    deleteSession(id);
    store.set((s) => {
      s.liveSessions = s.liveSessions.filter((x) => x.id !== id);
      if (s.ui.sessionId === id) s.ui.sessionId = null;
    });
  },
  'heat-level': ({ v }) => store.set((s) => { s.ui.heatLevel = v; }),
  'heat-kind': ({ v }) => store.set((s) => { s.ui.heatKind = v; }),
  'copy-ref': ({ text }) => copyText(text, `Copied ${text}`),
  replay: ({ id, level }) => startReplay(id, level),
  'exp-adopt': ({ id }) => {
    const s0 = store.get();
    const x = experimentsFor(s0.ui.roundId).find((e) => e.id === id);
    if (!x) return;
    const t = projectMap(roundById(x.round).build)?.tunables.find((v) => v.name === x.tunable);
    const sug = board(s0).find((b) => b.intent.id === x.intentId && (b.state === 'open' || b.state === 'queued'));
    const line = (v) => (t ? `@export var ${t.field} := Playtest.tunable(&"${x.tunable}", ${v})` : null);
    store.set((s) => {
      s.changes.push({
        id: `e${Date.now().toString(36)}`, source: 'experiment', experimentId: x.id, suggestionId: sug?.id ?? null,
        summary: `${x.tunable} ${x.a} → ${x.b} (group B of test ${x.id})`, file: t?.file ?? null, line: t?.line ?? null,
        before: line(x.a), after: line(x.b), build: null, at: new Date().toISOString(),
      });
      if (sug) delete s.suggest[sug.id];
    });
    toast(`Next round, every player gets ${x.tunable} = ${x.b}`);
  },
  export: (_d, _el, _ev, ui) => ui.openModal(aiDialog),
};

export const changes = {
  round: (_d, v) => store.set((s) => { s.ui.roundId = v; }),
};

/** One figure across the rounds with data, up to the round being read: the sparkline under each stat. */
function trend(s, round, key) {
  const list = rounds().filter((r) => r.params);
  return list.slice(0, list.findIndex((r) => r.id === round.id) + 1).map((r) => analysisFor(s, r.id)[key]);
}

function stats(a, pa) {
  const prev = pa ? pa.round.id : null;
  const vs = (d) => (prev ? html`${d}<span class="dim">vs ${prev}</span>` : '');
  const s = store.get();
  const sp = (key) => html`<div class="sp">${spark(trend(s, a.round, key))}</div>`;
  return html`<div class="stats">
    <div class="stat"><div class="k">Valid playtests</div><div class="v">${a.valid}<small>/ ${a.total}</small></div>
      <div class="d dim">${s.ui.audience === 'all' ? `Players ${a.players} · Developers ${a.devs}` : AUDIENCE[s.ui.audience]}</div>${sp('valid')}</div>
    <div class="stat"><div class="k">Intents met</div><div class="v">${a.passed}<small>/ ${a.evals.length}</small></div>
      <div class="d">${vs(delta(a.passed, pa?.passed, { kind: 'num' }))}</div>${sp('passed')}</div>
    <div class="stat"><div class="k">Median playtime</div><div class="v">${mmss(a.medDuration)}</div>
      <div class="d">${vs(delta(a.medDuration, pa?.medDuration, { kind: 'num', goodUp: null, fmt: (d) => `${d >= 0 ? '+' : '−'}${mmss(Math.abs(d))}` }))}</div>${sp('medDuration')}</div>
    <div class="stat"><div class="k">Wishlist clicks</div><div class="v">${pct(a.wishlist, 1)}</div>
      <div class="d">${vs(delta(a.wishlist, pa?.wishlist))}</div>${sp('wishlist')}</div>
  </div>`;
}

/** The number beside the bullet bar. */
function actualValue(e) {
  if (e.missing.length) return html`<span class="warn-t">Missing events</span>`;
  if (!e.n) return '—';
  return e.intent.kind === 'max_deaths' ? String(e.median) : `${Math.round(e.rate * 100)}%`;
}

function intentTable(a, pa, selId) {
  const prevId = pa?.round.id;
  return html`<div class="sec">
    <div class="sec-h">Intent check</div>
    <table class="tbl intents">
      <thead><tr><th>Design intent</th><th class="r">Target</th><th class="r">Actual</th>${prevId ? html`<th class="r">vs ${prevId}</th>` : ''}<th>Status</th></tr></thead>
      <tbody>${a.evals.map((e) => {
        const pe = pa?.evals.find((x) => x.intent.id === e.intent.id);
        const isDeaths = e.intent.kind === 'max_deaths';
        return html`<tr class="row ${e.intent.id === selId ? 'on' : ''}" data-act="pick-intent" data-id="${e.intent.id}">
          <td class="wrap"><div class="it">${intentText(e.intent)}</div><div class="is"><span class="lv">${e.intent.level}</span>${e.level.name}</div></td>
          <td class="r num muted">${targetText(e.intent)}</td>
          <td class="r"><div class="actual">${bullet(e)}<span class="num">${actualValue(e)}</span></div></td>
          ${prevId ? html`<td class="r">${delta(metricOf(e), metricOf(pe), isDeaths ? { kind: 'num', goodUp: false } : {})}</td>` : ''}
          <td>${status(e.status)}</td>
        </tr>`;
      })}</tbody>
    </table>
  </div>`;
}

/** One session's own marks on a level: its path (recorded sessions only), deaths and exit. */
function sessionOverlay(raw, d, levelId) {
  if (!raw || !d) return null;
  const segs = [];
  let cur = [];
  for (const [, lv, x, y] of raw.trail || []) {
    if (lv !== levelId) continue;
    const prev = cur[cur.length - 1];
    if (prev && Math.hypot(prev[0] - x, prev[1] - y) > 4) { segs.push(cur); cur = []; }
    cur.push([x, y]);
  }
  if (cur.length) segs.push(cur);
  const l = d.levels[levelId];
  return {
    segs,
    deaths: l ? l.deaths : [],
    exit: d.exit && d.exit.level === levelId && !d.completed ? d.exit : null,
  };
}

function heatSection(a, s, sel) {
  const lv = s.ui.heatLevel;
  const kind = s.ui.heatKind;
  const hm = heat(a.ds, lv, kind);
  const ov = sel ? sessionOverlay(sel.raw, sel.d, lv) : null;
  return html`<div class="sec">
    <div class="sec-h">Heatmap
      <div class="seg">${LEVELS.map((L) => html`<button class="${L.id === lv ? 'on' : ''}" data-act="heat-level" data-v="${L.id}">${L.id}</button>`)}</div>
      <div class="seg">${Object.entries(HEAT_KINDS).map(([k, label]) => html`<button class="${k === kind ? 'on' : ''}" data-act="heat-kind" data-v="${k}">${label}</button>`)}</div>
      <span class="spacer"></span>
      ${sel ? html`<span class="legend"><span><i style="background:var(--fg-1);height:2px;vertical-align:3px"></i>${sel.d.id}</span></span>` : ''}
      ${ov?.segs.length ? html`<button class="btn" data-act="replay" data-id="${sel.d.id}" data-level="${lv}">${icon('play')}Replay<span class="mono dim" id="replay-t"></span></button>` : ''}
      <span class="aside">${hm.L.name} · ${HEAT_KINDS[kind]} ${int(hm.total)}</span>
      ${hm.max ? heatRamp(hm.max) : ''}
    </div>
    <div class="sec-b">${heatmap(hm, kind, ov)}</div>
  </div>`;
}

/** Real plays, as opposed to sample data: played in this browser or on another computer. */
const liveTag = (d, pad = '') => (d.live ? html`${pad}<span class="tag">${d.remote ? 'Other device' : 'Your playtest'}</span>` : '');
const END = { pagehide: 'Tab closed', timeout: 'Connection lost' };

const lastLevel = (d) => (d.exit?.level ?? Object.keys(d.levels).pop() ?? 'L1');

function sessionsSection(a, s, selId) {
  const byId = (x, y) => x.id.localeCompare(y.id, undefined, { numeric: true });
  const list = [...a.scoped].sort((x, y) => (y.live - x.live) || (x.live ? byId(y, x) : byId(x, y)));
  const shown = s.ui.showAllSessions ? list : list.slice(0, Math.max(8, list.filter((d) => d.live).length));
  return html`<div class="sec">
    <div class="sec-h">Playtests<span class="spacer"></span><span class="aside">${list.length} total, ${a.valid} counted</span></div>
    <table class="tbl">
      <thead><tr><th>Playtest</th><th>Type</th><th class="r">Length</th><th>Stopped at</th><th class="r">Deaths</th><th>Wishlist</th><th></th></tr></thead>
      <tbody>${shown.map((d) => {
        const deaths = Object.values(d.levels).reduce((n, l) => n + l.deaths.length, 0);
        const lv = lastLevel(d);
        const L = levelById(lv);
        return html`<tr class="row ${d.id === selId ? 'on' : ''}" data-act="pick-session" data-id="${d.id}" data-level="${d.levels.L2 ? 'L2' : lv}">
          <td><span class="mono">${d.id}</span>${liveTag(d, ' ')}</td>
          <td class="muted">${d.type === 'dev' ? 'Developer' : 'Player'}</td>
          <td class="r num">${mmss(d.duration)}</td>
          <td>${d.completed ? 'Completed' : html`<span class="lv">${lv}</span> ${L?.name ?? ''}`}</td>
          <td class="r num">${deaths}</td>
          <td>${d.wishlist ? 'Clicked' : ''}</td>
          <td class="dim">${d.valid ? '' : 'Under 3 min, not counted'}</td>
        </tr>`;
      })}</tbody>
    </table>
    ${list.length > shown.length || s.ui.showAllSessions
      ? html`<div style="padding:8px 16px"><button class="btn ghost" data-act="sessions-all">${s.ui.showAllSessions ? 'Show fewer' : `Show all ${list.length}`}</button></div>` : ''}
  </div>`;
}

const EVENT_DETAIL = (e) => {
  const parts = [];
  if (e.mech) parts.push(e.mech);
  if (e.hint) parts.push(e.hint);
  if (e.cause) parts.push(e.cause);
  if (e.x != null) parts.push(`x ${e.x} y ${e.y}`);
  if (e.dur != null) parts.push(`${e.dur}s`);
  if (e.fps != null) parts.push(`${e.fps} fps`);
  if (e.deaths != null) parts.push(`deaths ${e.deaths}`);
  if (e.completed) parts.push('completed');
  return parts.join('  ');
};

function sessionDetail({ d, raw }) {
  const rows = LEVELS.filter((L) => d.levels[L.id]).map((L) => {
    const l = d.levels[L.id];
    const until = l.end ?? (d.exit?.level === L.id ? d.exit.t : d.duration);
    const notes = [];
    for (const [m, t] of Object.entries(l.first)) if (m !== 'jump') notes.push(`Learned ${MECHANICS[m] ?? m} ${mmss(t - l.start)}`);
    for (const [h, t] of Object.entries(l.hints)) notes.push(`${h === 'wall_grab' ? 'Wall grab' : h === 'dash' ? 'Dash' : h} hint ${mmss(t - l.start)}`);
    if (l.secret) notes.push('Found the hidden room');
    if (l.end == null) notes.push('Left here');
    return { L, time: until - l.start, deaths: l.deaths.length, notes };
  });
  return html`<div class="detail">
    <div class="detail-h">
      <div class="m" style="margin:0 0 4px"><span class="mono">${d.id}</span><span>${d.type === 'dev' ? 'Developer' : 'Player'}</span>${liveTag(d)}
        <span class="spacer" style="flex:1"></span><button class="btn ghost icon" data-act="close-session" title="Close">${icon('x')}</button></div>
      <div class="t">${mmss(d.duration)} · ${d.completed ? 'Completed' : `Stopped at ${lastLevel(d)}`}</div>
      <div class="m">${d.valid ? status('pass', 'Counted') : status('none', 'Under 3 min, not counted')}${raw?.build ? html`<span class="mono">${raw.build}</span>` : ''}${END[raw?.end] ? html`<span>${END[raw.end]}</span>` : ''}${d.wishlist ? html`<span>Clicked wishlist</span>` : ''}</div>
    </div>
    <div class="block"><div class="block-t">Levels</div>
      <table class="tbl" style="margin:0 -16px;width:calc(100% + 32px)"><tbody>${rows.map((r) => html`<tr>
        <td><span class="lv">${r.L.id}</span> ${r.L.name}</td>
        <td class="r num">${mmss(r.time)}</td>
        <td class="r num">${r.deaths ? `${r.deaths} ${r.deaths === 1 ? 'death' : 'deaths'}` : ''}</td>
        <td class="wrap muted">${r.notes.join(', ')}</td>
      </tr>`)}</tbody></table>
    </div>
    ${raw?.feedback ? html`<div class="block"><div class="block-t">Player feedback</div><div>${raw.feedback}</div>${raw.credit ? html`<div class="dim" style="margin-top:4px">${raw.credit}</div>` : ''}</div>` : ''}
    <div class="block"><div class="block-t">Events ${raw ? raw.events.length : ''}</div>
      <div class="events">${(raw?.events || []).map((e) => html`<div class="ev"><span class="dim">${mmss(e.t)}</span><span>${e.name}</span><span class="dim">${e.level ?? ''}</span><span class="muted">${EVENT_DETAIL(e)}</span></div>`)}</div>
    </div>
    ${d.live ? html`<div class="block"><button class="btn" data-act="session-del" data-id="${d.id}">${icon('x')}Delete this playtest</button></div>` : ''}
  </div>`;
}

/** A finding's suggestion ID and where it stands in the fix loop. */
function findingAction(f, e, a) {
  if (!f.fix) return '';
  const s = store.get();
  const id = suggestionId(a.round.id, e.intent.id, f.rule);
  return html`<div class="fix-state">
    <span class="coderef" data-act="copy-ref" data-text="${id}" title="Copy ID">${id}</span>
    ${fixActions(s, id)}
  </div>`;
}

function changesSection(round, s) {
  const list = changesForBuild(s, round.build);
  if (!list.length) return '';
  return html`<div class="sec">
    <div class="sec-h">Changes in ${round.build}<span class="spacer"></span><span class="aside">${list.length}</span></div>
    ${list.map((c) => {
      const fx = effectOf(s, c);
      const opts = fx.intent?.kind === 'max_deaths' ? { kind: 'num', goodUp: false } : {};
      return html`<div class="change">
        <div class="change-h">
          <span>${fx.sug?.fix || c.summary}</span>
          <span class="spacer"></span>
          ${fx.intent ? html`<a class="link" data-act="pick-intent" data-id="${fx.intent.id}"><span class="lv">${fx.intent.level}</span> ${intentText(fx.intent)}</a>` : html`<span class="dim">No matching suggestion</span>`}
          ${fx.intent ? html`<span class="num">${fx.beforeR?.id} ${metricText(fx.eb)} → ${fx.afterR ? `${fx.afterR.id} ${metricText(fx.ea)}` : 'awaiting playtest'}</span>` : ''}
          ${fx.ea ? delta(fx.after, fx.before, opts) : ''}
        </div>
        <div class="change-m"><span>${SOURCE[c.source]}${c.client ? `: ${c.client}` : ''}</span>${c.suggestionId ? html`<span class="mono">${c.suggestionId}</span>` : ''}<span class="muted">${c.summary}</span></div>
        ${changeDiff(c)}
      </div>`;
    })}
  </div>`;
}

function experimentsSection(round, a, s) {
  const list = experimentsFor(round.id);
  if (!list.length) return '';
  const VERDICT = { b: ['pass', 'B is better'], a: ['warn', 'A is better'], tie: ['none', 'No clear difference yet'], none: ['none', a ? 'Not enough data' : 'Awaiting playtest'] };
  return html`<div class="sec">
    <div class="sec-h">A/B tests<span class="spacer"></span><span class="aside">${list.length}</span></div>
    ${list.map((x) => {
      const intent = s.intents.find((i) => i.id === x.intentId);
      if (!intent) return html`<div class="empty"><span class="mono">${x.tunable}</span>: the intent that judges this test was deleted.</div>`;
      const r = a ? experimentResult(x, a.ds, intent, s.eventStatus) : { verdict: 'none', na: 0, nb: 0, pa: null, pb: null, diff: null };
      const [st, label] = VERDICT[r.verdict];
      const adopted = s.changes.some((c) => c.experimentId === x.id);
      return html`<div class="change">
        <div class="change-h"><span class="mono">${x.id}</span><span class="mono">${x.tunable}</span><span class="muted">${x.note || ''}</span><span class="spacer"></span>
          <a class="link" data-act="pick-intent" data-id="${intent.id}"><span class="lv">${intent.level}</span> ${intentText(intent)}</a>${status(st, label)}</div>
        ${hbars([
          { label: `A ${x.a} (${r.na})`, v: r.pa, tip: `Group A ${x.tunable} = ${x.a}
${r.na} players` },
          { label: `B ${x.b} (${r.nb})`, v: r.pb, tip: `Group B ${x.tunable} = ${x.b}
${r.nb} players` },
        ], (v) => pct(v))}
        <div class="change-m" style="margin-top:6px">
          ${r.diff != null ? html`<span>B − A: ${pp(r.diff)} points, 95% interval ${pp(r.lo)} to ${pp(r.hi)}</span>` : ''}
          ${r.verdict === 'b' ? (adopted ? status('pass', 'B adopted for next round') : html`<button class="btn" data-act="exp-adopt" data-id="${x.id}">Adopt B</button>`) : ''}
        </div>
      </div>`;
    })}
  </div>`;
}

function resultRows(e) {
  const i = e.intent;
  const rows = [];
  if (i.kind === 'learn_mechanic') {
    rows.push(['Learned in time', pct(e.rate)], ['Median time', mmss(e.median)], ['Never learned', pct(e.never)]);
  } else if (i.kind === 'complete_time') {
    rows.push(['Cleared in range', pct(e.rate)], ['Median time', mmss(e.median)], ['Over the limit', pct(e.slow)], ['Never cleared', pct(e.never)]);
  } else if (i.kind === 'discover_secret') {
    rows.push(['Found', pct(e.rate)]);
  } else if (i.kind === 'max_deaths') {
    rows.push(['Median deaths', String(e.median)], [`${i.max} or fewer`, pct(e.rate)]);
  } else if (i.kind === 'reach_end') {
    rows.push(['Cleared', pct(e.rate)]);
  }
  const { player, dev } = e.byType;
  if (player.n) rows.push([`Players (${player.n})`, pct(player.rate)]);
  if (dev.n) rows.push([`Developers (${dev.n})`, pct(dev.rate)]);
  return rows;
}

function detail(e, a) {
  if (!e) return html`<div class="empty">No design intents.</div>`;
  const i = e.intent;
  const head = html`<div class="detail-h">
    <div class="m" style="margin:0 0 4px"><span class="mono">${i.level}</span>${e.level.name}<span class="dim">${KINDS[i.kind]}</span></div>
    <div class="t">${intentText(i)}</div>
    <div class="m">${status(e.status)}<span>Target ${targetText(i)}</span>${e.n ? html`<span>n = ${e.n}</span>` : ''}</div>
  </div>`;

  if (e.missing.length) {
    return html`<div class="detail">${head}
      <div class="block"><div class="block-t">Missing events</div>
        ${e.missing.map((m) => html`<div class="mono" style="margin-bottom:4px">${m}</div>`)}
        <a class="btn" href="#/tracking" style="margin-top:8px">${icon('code')}Open tracking plan</a>
      </div></div>`;
  }
  if (!e.n) return html`<div class="detail">${head}<div class="empty">No one reached this level in this round.</div></div>`;

  const fs = findings(e, a);
  return html`<div class="detail">${head}
    <div class="block"><div class="block-t">Result</div>
      <dl class="kv">${resultRows(e).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>
    </div>
    <div class="block"><div class="block-t">Distribution</div>
      ${e.hist.type === 'share' ? shareBar(e.hist) : histogram(e.hist)}
    </div>
    <div class="block"><div class="block-t">${e.status === 'pass' ? 'Gaps' : 'Likely causes and fixes'}</div>
      ${fs.length ? fs.map((f) => html`<div class="finding">
          <div>${f.text}</div>
          ${f.refs.map((c) => html`<div><span class="coderef" data-act="copy-ref" data-text="${c.file}:${c.line}" title="Copy path">${c.file}:${c.line}</span></div><pre class="code">${hl(c.code)}</pre>`)}
          ${f.fix ? html`<div style="margin-top:6px"><span class="dim">Suggestion </span>${f.fix}</div>` : ''}
          ${findingAction(f, e, a)}
        </div>`)
        : html`<div class="muted">No gaps to fix.</div>`}
    </div>
    <div class="block"><div class="block-t">Wishlist clicks</div>
      ${hbars([
        { label: `Met (${e.wish.nYes})`, v: e.wish.yes, tip: `Players who met this intent\n${e.wish.nYes} players` },
        { label: `Not met (${e.wish.nNo})`, v: e.wish.no, tip: `Players who did not\n${e.wish.nNo} players` },
      ])}
    </div>
  </div>`;
}

export function view({ s }) {
  const round = roundById(s.ui.roundId);
  const a = analysisFor(s);
  const prev = previousRound(round.id);
  const pa = prev ? analysisFor(s, prev.id) : null;

  const crumbs = html`<span>${PROJECT.name}</span><span class="sep">/</span><b>Gap report</b><span class="sep">/</span>
    <select class="inp" data-change="round">${rounds().map((r) => html`<option value="${r.id}" ${r.id === round.id ? 'selected' : ''}>${r.id} · ${r.build} · ${ROUND_STATUS[r.status]}</option>`)}</select>`;
  const tools = html`
    <div class="seg">${Object.entries(AUDIENCE).map(([k, label]) => html`<button class="${s.ui.audience === k ? 'on' : ''}" data-act="audience" data-v="${k}">${label}</button>`)}</div>
    <button class="btn" data-act="export" ${a.valid ? '' : 'disabled'}>${icon('plug')}Hand off to AI</button>`;

  if (!a.total) {
    return { crumbs, tools, body: html`<div class="empty" style="padding:24px 16px">${round.id} has no playtests yet.</div>${changesSection(round, s)}${experimentsSection(round, null, s)}` };
  }

  const sel = a.evals.find((e) => e.intent.id === s.ui.intentId) || a.evals.find((e) => e.status === 'fail') || a.evals[0];
  const selD = s.ui.sessionId ? a.scoped.find((d) => d.id === s.ui.sessionId) : null;
  const session = selD ? { d: selD, raw: sessionsFor(round).find((x) => x.id === selD.id) } : null;
  const body = html`
    ${stats(a, pa)}
    <div class="split">
      <div class="pane-l">
        ${intentTable(a, pa, session ? null : sel?.intent.id)}
        ${changesSection(round, s)}
        ${experimentsSection(round, a, s)}
        <div class="sec"><div class="sec-h">Level funnel<span class="spacer"></span><span class="aside">n = ${a.funnel.n}</span></div>
          <div class="sec-b">${funnelChart(a.funnel)}</div></div>
        ${heatSection(a, s, session)}
        ${sessionsSection(a, s, session?.d.id)}
      </div>
      <div class="pane-r"><div class="sticky" data-scroll="detail">${session ? sessionDetail(session) : detail(sel, a)}</div></div>
    </div>`;
  return { crumbs, tools, body, title: `${PROJECT.name} · Gap report` };
}
