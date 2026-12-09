import { html, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { PROJECT } from '../data/project.js';
import * as store from '../store.js';
import { intentText } from '../analysis/metrics.js';
import { board, allChanges, statusOf, changeOf, effectOf, suggestionById, STATE, SOURCE } from '../workflow.js';
import { status, delta, metricText, changeDiff } from './common.js';
import { aiDialog, aiStatus } from './ai.js';

/** Buttons and status for one suggestion; used on the report and here. */
export function fixActions(s, id) {
  const st = statusOf(s, id);
  if (st === 'open') return html`<button class="btn" data-act="queue-fix" data-id="${id}">${icon('plus')}Queue for next build</button>`;
  if (st === 'queued') {
    return html`${status('warn', STATE.queued)}
      <button class="btn ghost" data-act="mark-changed" data-id="${id}">Changed by hand</button>
      <button class="btn ghost" data-act="unqueue-fix" data-id="${id}">Unqueue</button>`;
  }
  const ch = changeOf(s, id);
  if (st === 'changed') return html`${status('warn', ch.build ? `Changed in ${ch.build}, awaiting playtest` : 'Changed, ships in next build')}<span class="dim">${SOURCE[ch.source]}</span>`;
  const fx = effectOf(s, ch);
  return html`${status('pass', `Changed in ${ch.build}`)}${fx.afterR ? html`<button class="btn ghost" data-act="open-result" data-round="${fx.afterR.id}" data-intent="${fx.intent?.id ?? ''}">See ${fx.afterR.id} result</button>` : ''}`;
}

export const actions = {
  'queue-fix': ({ id }) => { store.set((s) => { s.suggest[id] = 'queued'; }); toast(`${id} queued for next build`); },
  'unqueue-fix': ({ id }) => store.set((s) => { delete s.suggest[id]; }),
  'mark-changed': ({ id }) => {
    const s0 = store.get();
    const sug = suggestionById(s0, id);
    if (!sug) return;
    store.set((s) => {
      const ref = sug.refs[0];
      s.changes.push({ id: `m${Date.now().toString(36)}`, source: 'manual', suggestionId: id, summary: sug.fix, file: ref?.file ?? null, line: ref?.line ?? null, before: null, after: null, build: null, at: new Date().toISOString() });
      delete s.suggest[id];
    });
  },
  'change-del': ({ id }) => store.set((s) => { s.changes = s.changes.filter((c) => c.id !== id); }),
  'ai-open': (_d, _el, _ev, ui) => ui.openModal(aiDialog),
};

function suggestionRows(s, list) {
  return html`<table class="tbl">
    <thead><tr><th>ID</th><th>Intent</th><th>Suggestion</th><th>Location</th><th></th></tr></thead>
    <tbody>${list.map((x) => html`<tr>
      <td><span class="coderef" style="margin:0" data-act="copy-ref" data-text="${x.id}" title="Copy ID">${x.id}</span></td>
      <td class="wrap"><span class="lv">${x.intent.level}</span> ${intentText(x.intent)}<div class="dim">${x.round} ${x.actual}</div></td>
      <td class="wrap">${x.fix}<div class="muted">${x.text}</div></td>
      <td class="mono muted path">${x.refs.map((r) => html`<div>${r.file}:${r.line}</div>`)}</td>
      <td class="r"><div class="fix-state" style="margin:0;justify-content:flex-end">${fixActions(s, x.id)}</div></td>
    </tr>`)}</tbody>
  </table>`;
}

function history(s) {
  const list = [...allChanges(s)].sort((a, b) => (a.build ? 1 : 0) - (b.build ? 1 : 0) || String(b.build).localeCompare(String(a.build), undefined, { numeric: true }));
  return html`<div class="sec">
    <div class="sec-h">Change log<span class="spacer"></span><span class="aside">${list.length}</span></div>
    <table class="tbl">
      <thead><tr><th>Build</th><th>Change</th><th>Source</th><th>Suggestion</th><th class="r">Before</th><th class="r">After</th><th class="r">Effect</th><th></th></tr></thead>
      <tbody>${list.map((c) => {
        const fx = effectOf(s, c);
        const opts = fx.intent?.kind === 'max_deaths' ? { kind: 'num', goodUp: false } : {};
        return html`<tr>
          <td class="mono">${c.build ?? html`<span class="dim">next build</span>`}</td>
          <td class="wrap">${c.summary}${c.before || c.after ? html`<div style="margin-top:6px">${changeDiff(c)}</div>` : ''}</td>
          <td class="muted">${SOURCE[c.source]}${c.client ? html`<div class="dim">${c.client}</div>` : ''}</td>
          <td>${c.suggestionId ? html`<span class="mono">${c.suggestionId}</span>${fx.intent ? html`<div class="dim"><span class="lv">${fx.intent.level}</span> ${intentText(fx.intent)}</div>` : ''}` : html`<span class="dim">No matching suggestion</span>`}</td>
          <td class="r num">${fx.eb ? html`<span class="dim">${fx.beforeR.id}</span> ${metricText(fx.eb)}` : '—'}</td>
          <td class="r num">${fx.ea ? html`<span class="dim">${fx.afterR.id}</span> ${metricText(fx.ea)}` : html`<span class="dim">${fx.intent ? 'awaiting playtest' : '—'}</span>`}</td>
          <td class="r">${fx.ea && fx.eb ? delta(fx.after, fx.before, opts) : ''}</td>
          <td class="r" style="width:40px">${c.source !== 'map' && !c.build ? html`<button class="btn ghost icon" data-act="change-del" data-id="${c.id}" title="Delete">${icon('x')}</button>` : ''}</td>
        </tr>`;
      })}</tbody>
    </table>
  </div>`;
}

export function view({ s }) {
  const items = board(s);
  const open = items.filter((x) => x.state === 'open');
  const queued = items.filter((x) => x.state === 'queued');
  const crumbs = html`<span>${PROJECT.name}</span><span class="sep">/</span><b>Fixes</b>`;
  const tools = html`${aiStatus()}<button class="btn" data-act="ai-open">${icon('plug')}Hand off to AI</button>`;
  const body = html`
    <div class="sec">
      <div class="sec-h">Open<span class="spacer"></span><span class="aside">${open.length}</span></div>
      ${open.length ? suggestionRows(s, open) : html`<div class="empty">No open suggestions.</div>`}
    </div>
    <div class="sec">
      <div class="sec-h">Queued for next build<span class="spacer"></span><span class="aside">${queued.length}</span></div>
      ${queued.length ? suggestionRows(s, queued) : html`<div class="empty">Nothing queued yet.</div>`}
    </div>
    ${history(s)}`;
  return { crumbs, tools, body, title: `${PROJECT.name} · Fixes` };
}
