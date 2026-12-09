// The fix loop: report finding → suggestion (with an ID) → change → next round → measured effect.
// Changes come from three places: the plugin comparing project maps between uploaded builds,
// the developer's AI reporting back over MCP, or the developer marking one by hand.
import { rounds } from './store.js';
import { projectMap, mapDiff } from './data/projectmap.js';
import { findings } from './analysis/suggest.js';
import { metricOf, actualText } from './analysis/metrics.js';
import { analysisFor } from './views/common.js';

export const STATE = { open: 'Open', queued: 'Queued for next build', changed: 'Changed, awaiting playtest', verified: 'Verified' };
export const SOURCE = { map: 'Found by project map diff', ai: 'Reported by developer AI', manual: 'Marked by hand', experiment: 'A/B test result' };

export const suggestionId = (roundId, intentId, rule) => `PT-${roundId}-${intentId}-${rule}`;
const dataRounds = () => rounds().filter((r) => r.params);
export const latestDataRound = () => dataRounds().at(-1);

let memoKey = null;
let memo = null;
function cache(s) {
  const key = JSON.stringify([s.intents, s.eventStatus, s.liveSessions.length, rounds().map((r) => `${r.id}${r.build}${r.status}`)]);
  if (key !== memoKey) { memoKey = key; memo = { byRound: new Map(), detected: null }; }
  return memo;
}

/** Actionable findings of a round (audience: everyone), each with a stable ID. */
export function suggestionsForRound(s, roundId) {
  const c = cache(s);
  if (c.byRound.has(roundId)) return c.byRound.get(roundId);
  const r = rounds().find((x) => x.id === roundId);
  const out = [];
  if (r?.params) {
    const a = analysisFor(s, roundId, 'all');
    for (const e of a.evals) {
      if (e.status === 'pass' || e.status === 'none') continue;
      for (const f of findings(e, a)) {
        if (!f.fix) continue;
        out.push({
          id: suggestionId(roundId, e.intent.id, f.rule), round: roundId, build: r.build,
          intent: e.intent, level: e.level, intentStatus: e.status, actual: actualText(e),
          text: f.text, fix: f.fix, refs: f.refs,
        });
      }
    }
  }
  c.byRound.set(roundId, out);
  return out;
}

export function suggestionById(s, id) {
  const m = /^PT-(R\d+)-/.exec(id || '');
  return m ? suggestionsForRound(s, m[1]).find((x) => x.id === id) || null : null;
}

/** Changes the plugin finds by comparing the project maps of consecutive uploaded builds. */
export function detectedChanges(s) {
  const c = cache(s);
  if (c.detected) return c.detected;
  const list = dataRounds();
  const out = [];
  for (let k = 1; k < list.length; k++) {
    const prev = list[k - 1];
    const cur = list[k];
    if (prev.build === cur.build) continue;
    const sugs = suggestionsForRound(s, prev.id);
    mapDiff(projectMap(prev.build), projectMap(cur.build)).forEach((d, j) => {
      const sug = sugs.find((x) => x.refs.some((r) => r.file === d.file && Math.abs(r.line - d.line) <= 3));
      out.push({ id: `map-${cur.build}-${j + 1}`, source: 'map', build: cur.build, from: prev.id, suggestionId: sug?.id ?? null, file: d.file, line: d.line, before: d.before, after: d.after, summary: d.summary });
    });
  }
  c.detected = out;
  return out;
}

export const allChanges = (s) => [...detectedChanges(s), ...s.changes];
export const changesForBuild = (s, build) => allChanges(s).filter((c) => c.build === build);
export const unreleased = (s) => s.changes.filter((c) => !c.build);
const hasData = (build) => dataRounds().some((r) => r.build === build);

export function statusOf(s, id) {
  const ch = allChanges(s).find((c) => c.suggestionId === id);
  if (ch) return ch.build && hasData(ch.build) ? 'verified' : 'changed';
  return s.suggest[id] === 'queued' ? 'queued' : 'open';
}

export const changeOf = (s, id) => allChanges(s).find((c) => c.suggestionId === id) || null;

/** The intent a change answers, measured in the round that found it and the first round of its build. */
export function effectOf(s, change) {
  const sug = suggestionById(s, change.suggestionId);
  const beforeR = sug ? rounds().find((r) => r.id === sug.round) : rounds().find((r) => r.id === change.from) || null;
  const afterR = change.build ? dataRounds().find((r) => r.build === change.build) || null : null;
  const intent = sug?.intent || null;
  const pick = (r) => (r && intent ? analysisFor(s, r.id, 'all').evals.find((e) => e.intent.id === intent.id) : null);
  const eb = pick(beforeR);
  const ea = pick(afterR);
  return { sug, intent, beforeR, afterR, eb, ea, before: metricOf(eb), after: metricOf(ea) };
}

/** What the fixes page and the AI see: open work in the latest round, plus everything that has a change. */
export function board(s) {
  const seen = new Map();
  const latest = latestDataRound();
  for (const x of latest ? suggestionsForRound(s, latest.id) : []) seen.set(x.id, x);
  for (const id of Object.keys(s.suggest)) { const x = suggestionById(s, id); if (x) seen.set(id, x); }
  for (const c of allChanges(s)) { const x = c.suggestionId && suggestionById(s, c.suggestionId); if (x) seen.set(x.id, x); }
  return [...seen.values()].map((x) => ({ ...x, state: statusOf(s, x.id) }));
}
