import { html, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { PROJECT, LEVELS, MECHANICS } from '../data/project.js';
import * as store from '../store.js';
import { KINDS, actualText } from '../analysis/metrics.js';
import { analysisFor, status } from './common.js';
import { mapQuestions } from '../analysis/questions.js';
import { bullet } from '../ui/charts.js';

// Answers being typed into the project-map questions, keyed by question id.
const drafts = {};
let showAnswered = false;

const DEFAULTS = {
  learn_mechanic: { mechanic: 'jump', within: 120, target: 70 },
  complete_time: { min: 60, max: 180, target: 60 },
  discover_secret: { min: 30, max: 60 },
  max_deaths: { max: 3 },
  reach_end: { target: 60 },
};
const FIELDS = ['mechanic', 'within', 'target', 'min', 'max'];

export const actions = {
  'intent-add': ({ level }) => store.set((s) => {
    const id = `i${Date.now().toString(36)}`;
    s.intents.push({ id, level, kind: 'complete_time', ...DEFAULTS.complete_time });
    s.ui.intentId = id;
  }),
  'intent-del': ({ id }) => store.set((s) => {
    s.intents = s.intents.filter((i) => i.id !== id);
    if (s.ui.intentId === id) s.ui.intentId = s.intents[0]?.id ?? null;
  }),
  'intent-reset': () => { store.resetIntents(); toast('Default intents restored'); },
  'q-create': ({ q }) => {
    const s0 = store.get();
    const question = mapQuestions(store.activeRound().build, s0.intents).find((x) => x.id === q);
    if (!question) return;
    const d = { ...question.draft, ...drafts[q] };
    store.set((s) => {
      const { level, ...fields } = d;
      s.intents.push({ id: `i${Date.now().toString(36)}`, level, kind: question.kind, ...fields });
    });
    delete drafts[q];
    toast('Intent created');
  },
  'q-toggle': (_d, _el, _ev, ui) => { showAnswered = !showAnswered; ui.render(); },
  'intent-open': ({ id }) => {
    store.set((s) => {
      s.ui.intentId = id;
      const i = s.intents.find((x) => x.id === id);
      if (i) s.ui.heatLevel = i.level;
    });
    location.hash = '#/report';
  },
};

export const changes = {
  'q-field': ({ q, f }, value) => {
    drafts[q] ||= {};
    drafts[q][f] = f === 'level' || f === 'mechanic' ? value : Math.max(0, Math.round(Number(value)) || 0);
  },
  'intent-field': ({ id, f }, value) => store.set((s) => {
    const i = s.intents.find((x) => x.id === id);
    if (!i) return;
    if (f === 'kind') {
      for (const k of FIELDS) delete i[k];
      Object.assign(i, { kind: value }, DEFAULTS[value]);
      return;
    }
    if (f === 'mechanic') { i.mechanic = value; return; }
    let n = Math.round(Number(value));
    if (!Number.isFinite(n)) return;
    const pctField = f === 'target' || i.kind === 'discover_secret';
    n = Math.max(f === 'max' && i.kind === 'max_deaths' ? 0 : 1, pctField ? Math.min(100, n) : Math.min(3600, n));
    i[f] = n;
    if (f === 'min' && i.max != null && i.max < n) i.max = n;
    if (f === 'max' && i.min != null && i.min > n) i.min = n;
  }),
};

const num = (i, f, unit = '') => html`<input class="inp n" type="number" value="${i[f]}" data-change="intent-field" data-id="${i.id}" data-f="${f}" data-fk="${i.id}:${f}">${unit ? html`<span class="txt">${unit}</span>` : ''}`;
const txt = (t) => html`<span class="txt">${t}</span>`;

function editor(i) {
  const kind = html`<select class="inp" data-change="intent-field" data-id="${i.id}" data-f="kind" data-fk="${i.id}:kind">
    ${Object.entries(KINDS).map(([k, label]) => html`<option value="${k}" ${k === i.kind ? 'selected' : ''}>${label}</option>`)}</select>`;
  switch (i.kind) {
    case 'learn_mechanic':
      return html`${kind}<select class="inp" data-change="intent-field" data-id="${i.id}" data-f="mechanic" data-fk="${i.id}:mechanic">
        ${Object.entries(MECHANICS).map(([k, label]) => html`<option value="${k}" ${k === i.mechanic ? 'selected' : ''}>${label[0].toUpperCase()}${label.slice(1)}</option>`)}</select>
        ${txt('within')}${num(i, 'within', 's')}${txt('target')}${num(i, 'target', '%')}`;
    case 'complete_time':
      return html`${kind}${num(i, 'min')}${txt('–')}${num(i, 'max', 's')}${txt('target')}${num(i, 'target', '%')}`;
    case 'discover_secret':
      return html`${kind}${num(i, 'min')}${txt('–')}${num(i, 'max', '%')}${txt('of players find it')}`;
    case 'max_deaths':
      return html`${kind}${txt('median at most')}${num(i, 'max')}`;
    case 'reach_end':
      return html`${kind}${num(i, 'target', '%')}${txt('of players clear it')}`;
    default:
      return kind;
  }
}

const qnum = (q, d, f, unit = '') => html`<input class="inp n" type="number" value="${d[f]}" data-change="q-field" data-q="${q.id}" data-f="${f}" data-fk="q:${q.id}:${f}">${unit ? html`<span class="txt">${unit}</span>` : ''}`;

function answerControls(q) {
  const d = { ...q.draft, ...drafts[q.id] };
  const levelSel = html`<select class="inp" data-change="q-field" data-q="${q.id}" data-f="level" data-fk="q:${q.id}:level">
    ${LEVELS.map((L) => html`<option value="${L.id}" ${L.id === d.level ? 'selected' : ''}>${L.id} ${L.name}</option>`)}</select>`;
  if (q.kind === 'learn_mechanic') return html`${levelSel}${txt('within')}${qnum(q, d, 'within', 's')}${txt('target')}${qnum(q, d, 'target', '%')}`;
  if (q.kind === 'discover_secret') return html`${qnum(q, d, 'min')}${txt('–')}${qnum(q, d, 'max', '%')}${txt('of players find it')}`;
  return html`${qnum(q, d, 'min')}${txt('–')}${qnum(q, d, 'max', 's')}${txt('target')}${qnum(q, d, 'target', '%')}`;
}

function questions(s) {
  const build = store.activeRound().build;
  const qs = mapQuestions(build, s.intents);
  if (!qs.length) return '';
  const open = qs.filter((q) => !q.done);
  const answered = qs.filter((q) => q.done);
  return html`<div class="sec">
    <div class="sec-h">Questions from the project map<span class="aside">${build}</span><span class="spacer"></span>
      ${answered.length ? html`<button class="btn ghost" data-act="q-toggle">${showAnswered ? 'Hide answered' : `${answered.length} answered`}</button>` : ''}</div>
    ${open.map((q) => html`<div class="qrow">
      <div class="q">${q.text}${q.ref ? html` <a class="coderef" href="#/map" style="margin:0 0 0 4px">${q.ref}</a>` : ''}</div>
      <div class="irow" style="padding-left:0;padding-right:0">${answerControls(q)}
        <div class="end"><button class="btn primary" data-act="q-create" data-q="${q.id}">${icon('plus')}Create intent</button></div></div>
    </div>`)}
    ${!open.length ? html`<div class="empty">Every question from the project map is answered.</div>` : ''}
    ${showAnswered ? answered.map((q) => html`<div class="qrow done"><div class="q muted">${q.text}</div><div>${status('pass', q.doneText)}</div></div>`) : ''}
  </div>`;
}

export function view({ s }) {
  const a = analysisFor(s);
  const byId = new Map(a.evals.map((e) => [e.intent.id, e]));
  const crumbs = html`<span>${PROJECT.name}</span><span class="sep">/</span><b>Design intents</b>`;
  const tools = html`<span class="dim">Results from ${a.round.id}</span><button class="btn ghost" data-act="intent-reset">${icon('reset')}Reset</button>`;
  const body = html`${questions(s)}${LEVELS.map((L) => {
    const list = s.intents.filter((i) => i.level === L.id);
    return html`<div class="lvl">
      <div class="lvl-h"><span class="mono">${L.id}</span><b>${L.name}</b><span class="dim">${list.length || ''}</span><span class="spacer"></span>
        <button class="btn ghost" data-act="intent-add" data-level="${L.id}">${icon('plus')}Add</button></div>
      ${list.map((i) => {
        const e = byId.get(i.id);
        return html`<div class="irow">
          ${editor(i)}
          <div class="end">
            ${e?.missing.length ? html`<a class="missing mono" href="#/tracking">Missing ${e.missing.join(', ')}</a>` : html`${bullet(e)}<span class="muted num">${e ? actualText(e) : ''}</span>`}
            ${e ? status(e.status) : ''}
            <button class="btn ghost icon" data-act="intent-open" data-id="${i.id}" title="Open in report">${icon('report')}</button>
            <button class="btn ghost icon" data-act="intent-del" data-id="${i.id}" title="Delete">${icon('x')}</button>
          </div>
        </div>`;
      })}
    </div>`;
  })}`;
  return { crumbs, tools, body, title: `${PROJECT.name} · Design intents` };
}
