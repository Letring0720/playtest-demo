// Keeps the local MCP server in step with the app (when served by serve.py):
// publishes a snapshot of reports and suggestions, and applies what the developer's AI reports back.
import * as store from './store.js';
import { rounds, activeRound, allExperiments } from './store.js';
import { toast } from './lib/dom.js';
import { PROJECT, CODE_EVENTS } from './data/project.js';
import { targetText, intentText, experimentResult } from './analysis/metrics.js';
import { reportMarkdown } from './analysis/export.js';
import { analysisFor } from './views/common.js';
import { board, suggestionById, statusOf, allChanges } from './workflow.js';
import { serverInfo, isPlayer } from './collect.js';

const status = { available: false, root: null, mcp: null };
export const syncStatus = () => status;

let timer = null;
let onChange = () => {};

function snapshot(s) {
  const dataRounds = rounds().filter((r) => r.params);
  return {
    project: { name: PROJECT.name, engine: PROJECT.engine },
    generatedAt: new Date().toISOString(),
    activeRound: activeRound().id,
    rounds: rounds().map((r) => ({ id: r.id, build: r.build, status: r.status, start: r.start, end: r.end, valid: r.params ? analysisFor(s, r.id, 'all').validAll : 0 })),
    suggestions: board(s).map((x) => ({
      id: x.id, round: x.round, build: x.build, status: statusOf(s, x.id),
      level: x.intent.level, levelName: x.level.name, intent: `${x.intent.level} ${x.level.name}: ${intentText(x.intent)}`,
      target: targetText(x.intent), actual: x.actual,
      finding: x.text, fix: x.fix,
      refs: x.refs.map((r) => ({ file: r.file, line: r.line, code: r.code })),
    })),
    changes: allChanges(s).map((c) => ({ build: c.build, source: c.source, suggestionId: c.suggestionId, summary: c.summary, file: c.file, line: c.line, before: c.before, after: c.after })),
    experiments: allExperiments().map((x) => {
      const intent = s.intents.find((i) => i.id === x.intentId);
      const r = rounds().find((rd) => rd.id === x.round);
      const res = intent && r?.params ? experimentResult(x, analysisFor(s, r.id, 'all').ds, intent, s.eventStatus) : null;
      return {
        id: x.id, round: x.round, tunable: x.tunable, a: x.a, b: x.b, note: x.note || '',
        intent: intent ? `${intent.level}: ${intentText(intent)}` : null,
        result: res ? { na: res.na, nb: res.nb, pa: res.pa, pb: res.pb, diff: res.diff, lo: res.lo, hi: res.hi, verdict: res.verdict } : null,
      };
    }),
    reports: Object.fromEntries(dataRounds.map((r) => [r.id, reportMarkdown(analysisFor(s, r.id, 'all'), 'All')])),
    tracking: CODE_EVENTS.filter((e) => s.eventStatus[e.id] !== 'applied').map((e) => ({
      id: e.id, file: e.file, line: e.line, fn: e.fn, insert: e.diff.lines.filter(([sg]) => sg === '+').map(([, t]) => t.trim()),
    })),
  };
}


async function publish() {
  if (!status.available) return;
  try {
    await fetch('/api/snapshot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot(store.get())) });
  } catch { /* server gone */ }
}

async function poll() {
  let res;
  try { res = await (await fetch('/api/inbox', { cache: 'no-store' })).json(); } catch { return; }
  const s = store.get();
  const fresh = (res.entries || []).filter((e) => !s.inboxSeen.includes(e.id));
  if (fresh.length) {
    const applied = [];
    store.set((st) => {
      for (const e of fresh) {
        st.inboxSeen.push(e.id);
        if (e.type !== 'change' || !suggestionById(st, e.suggestionId)) continue;
        st.changes.push({
          id: e.id, source: 'ai', client: e.client || null, suggestionId: e.suggestionId,
          summary: e.summary, file: e.file || null, line: e.line || null, before: e.before || null, after: e.after || null,
          build: null, at: e.at,
        });
        delete st.suggest[e.suggestionId];
        applied.push(e);
      }
    });
    if (applied.length) toast(`${applied[0].client || 'Developer AI'} reported ${applied.map((e) => e.suggestionId).join(', ')} as changed`);
  }
  if (JSON.stringify(res.mcp) !== JSON.stringify(status.mcp)) {
    status.mcp = res.mcp;
    onChange();
  }
}

export async function startSync(render) {
  onChange = render;
  const info = serverInfo();
  if (!info.available || isPlayer()) return; // plain static server, or a player on another computer
  Object.assign(status, { available: true, root: info.root });
  store.subscribe(() => { clearTimeout(timer); timer = setTimeout(publish, 500); });
  await publish();
  await poll();
  setInterval(poll, 3000);
  onChange();
}
