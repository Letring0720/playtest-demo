// Steam Next Fest plan (deck slide 10): how ready the demo is, and how many rounds fit before sign-up closes.
import { html } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { fmtDate, ntd } from '../lib/format.js';
import { PROJECT, CODE_EVENTS } from '../data/project.js';
import * as store from '../store.js';
import { rounds, activeRound, experimentsFor } from '../store.js';
import { intentText, experimentResult } from '../analysis/metrics.js';
import { board, latestDataRound } from '../workflow.js';
import { analysisFor, status } from './common.js';

// From the deck. Dates Steam has not announced stay empty.
const FESTS = [
  { name: 'Steam Next Fest, Feb 2027', deadline: '2027-01-10' },
  { name: 'Steam Next Fest, Jun 2027', deadline: null },
];
const FEST_TIERS = [
  { from: 0, label: 'Under 100 players', price: 0 },
  { from: 100, label: '100–999 players', price: 490 },
  { from: 1000, label: '1,000 players or more', price: 990 },
];
// Events the daily fest report can't do without.
const FEST_EVENTS = ['level_start', 'level_end', 'death', 'wishlist_click'];

const day = (iso) => new Date(`${iso}T00:00:00`);
const addDays = (iso, n) => { const d = day(iso); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
const today = () => new Date().toLocaleDateString('sv');
const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 86400000);

function checklist(s) {
  const r = latestDataRound();
  const a = analysisFor(s, r.id, 'all');
  const notMet = a.evals.filter((e) => e.status !== 'pass');
  const todo = board(s).filter((x) => x.state === 'open' || x.state === 'queued');
  const missing = FEST_EVENTS.filter((id) => s.eventStatus[id] !== 'applied');
  const pending = CODE_EVENTS.filter((e) => s.eventStatus[e.id] !== 'applied');
  const undecided = experimentsFor(r.id).filter((x) => {
    const intent = s.intents.find((i) => i.id === x.intentId);
    if (!intent) return false;
    const res = experimentResult(x, a.ds, intent, s.eventStatus);
    return res.verdict === 'b' && !s.changes.some((c) => c.experimentId === x.id);
  });
  return [
    {
      ok: a.validAll >= 100 ? 'pass' : 'warn', label: 'Valid playtests',
      value: `${r.id}: ${a.validAll}`, note: a.validAll >= 100 ? '' : 'Under 100: the report’s rates are not stable yet',
    },
    {
      ok: !notMet.length ? 'pass' : notMet.some((e) => e.status === 'fail') ? 'fail' : 'warn', label: 'Design intents',
      value: `${a.passed} / ${a.evals.length} met`,
      note: notMet.map((e) => `${e.intent.level} ${intentText(e.intent)}`).join('; '), href: '#/report',
    },
    { ok: todo.length ? 'warn' : 'pass', label: 'Open suggestions', value: String(todo.length), note: todo.map((x) => x.id).join(', '), href: '#/fixes' },
    {
      ok: missing.length ? 'fail' : pending.length ? 'warn' : 'pass', label: 'Tracked events',
      value: missing.length ? `Missing ${missing.join(', ')}` : `${CODE_EVENTS.length - pending.length} / ${CODE_EVENTS.length} applied`,
      note: missing.length ? 'The daily Next Fest report needs these events' : pending.length ? `Not applied: ${pending.map((e) => e.id).join(', ')}` : '', href: '#/tracking',
    },
    { ok: undecided.length ? 'warn' : 'pass', label: 'A/B tests', value: undecided.length ? `${undecided.length} with a result, not adopted` : 'Nothing to decide', note: undecided.map((x) => `${x.id} ${x.tunable}`).join(', '), href: '#/report' },
  ];
}

function schedule() {
  const fest = FESTS[0];
  const t = today();
  const left = daysBetween(t, fest.deadline);
  const last = rounds()[rounds().length - 1];
  const slots = [];
  let start = addDays(last.end, 1);
  while (daysBetween(addDays(start, 7), fest.deadline) >= 0 && slots.length < 8) {
    slots.push({ start, end: addDays(start, 7) });
    start = addDays(start, 8);
  }
  return { fest, left, slots, last };
}

export function view({ s }) {
  const crumbs = html`<span>${PROJECT.name}</span><span class="sep">/</span><b>Next Fest</b>`;
  const items = checklist(s);
  const ready = items.every((x) => x.ok === 'pass');
  const plan = schedule();
  const planned = rounds().some((r) => r.status === 'planned');
  const tools = html`<span class="dim">Based on ${latestDataRound().id} (${activeRound().build})</span>`;
  const body = html`
    <div class="stats">
      <div class="stat"><div class="k">${plan.fest.name}</div><div class="v">${plan.left > 0 ? `${plan.left} days` : 'Closed'}</div><div class="d dim">Sign-up closes ${fmtDate(plan.fest.deadline)}</div></div>
      <div class="stat"><div class="k">Rounds before sign-up</div><div class="v">${plan.slots.length}</div><div class="d dim">7 days each</div></div>
      <div class="stat"><div class="k">Readiness</div><div class="v" style="font-size:15px;padding-top:4px">${ready ? status('pass', 'Ready to sign up') : status('warn', `${items.filter((x) => x.ok !== 'pass').length} to fix`)}</div></div>
      ${FESTS.slice(1).map((f) => html`<div class="stat"><div class="k">${f.name}</div><div class="v" style="font-size:15px;padding-top:4px">${f.deadline ? fmtDate(f.deadline) : 'Dates not announced'}</div></div>`)}
    </div>
    <div class="split">
      <div class="pane-l">
        <div class="sec"><div class="sec-h">Pre-sign-up checklist</div>
          <table class="tbl"><tbody>${items.map((x) => html`<tr>
            <td style="width:150px">${status(x.ok, x.label)}</td>
            <td>${x.value}</td>
            <td class="wrap muted">${x.note}</td>
            <td class="r">${x.href ? html`<a class="btn ghost" href="${x.href}">Open</a>` : ''}</td>
          </tr>`)}</tbody></table>
        </div>
        <div class="sec"><div class="sec-h">Rounds before sign-up<span class="spacer"></span>
          <button class="btn" data-act="round-new" ${planned ? 'disabled' : ''}>${icon('plus')}Start next round</button></div>
          <table class="tbl"><thead><tr><th>Round</th><th>Dates</th><th>Days left</th></tr></thead><tbody>
            ${plan.slots.map((x, k) => html`<tr>
              <td class="mono">R${rounds().length + k + (planned ? 0 : 1)}</td>
              <td class="num">${fmtDate(x.start)}–${fmtDate(x.end)}</td>
              <td class="num muted">${daysBetween(x.end, plan.fest.deadline)}</td>
            </tr>`)}
          </tbody></table>
          ${!plan.slots.length ? html`<div class="empty">No full round fits before sign-up closes.</div>` : ''}
        </div>
      </div>
      <div class="pane-r"><div class="sticky"><div class="detail">
        <div class="detail-h"><div class="t">Next Fest plan</div><div class="m">One price for the whole event</div></div>
        <div class="block"><table class="tbl" style="margin:0 -16px;width:calc(100% + 32px)"><tbody>
          ${FEST_TIERS.map((t) => html`<tr><td>${t.label}</td><td class="r">${ntd(t.price)}</td></tr>`)}
        </tbody></table></div>
        <div class="block"><div class="block-t">During the event</div>
          <dl class="kv" style="grid-template-columns:auto 1fr">
            <dt>First 48 h</dt><dd style="text-align:left">Flash report: drop-off points, likely causes, fixes</dd>
            <dt>Daily</dt><dd style="text-align:left">Daily report; keep updating the demo once it passes review</dd>
            <dt>Live</dt><dd style="text-align:left">Player community traffic, featured lists</dd>
            <dt>After</dt><dd style="text-align:left">Launch fix list, genre benchmarks</dd>
          </dl>
        </div>
      </div></div></div>
    </div>`;
  return { crumbs, tools, body, title: `${PROJECT.name} · Next Fest` };
}
