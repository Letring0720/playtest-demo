import { html, copyText, download } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { PROJECT, AUTO_TRACKS, CODE_EVENTS } from '../data/project.js';
import * as store from '../store.js';
import { requiredEvents, intentText } from '../analysis/metrics.js';
import { trackingPrompt, trackingPatch } from '../analysis/export.js';
import { status } from './common.js';
import { hl } from '../ui/code.js';

const pending = (s) => CODE_EVENTS.filter((e) => s.eventStatus[e.id] !== 'applied');

export const actions = {
  'track-sel': ({ id }) => store.set((s) => { s.ui.trackSel = id; }),
  'track-toggle': ({ id }) => store.set((s) => { s.eventStatus[id] = s.eventStatus[id] === 'applied' ? 'pending' : 'applied'; }),
  'track-copy': ({ id }) => {
    const s = store.get();
    const list = id ? CODE_EVENTS.filter((e) => e.id === id) : pending(s);
    copyText(trackingPrompt(list), id ? `Copied the change for ${id}` : `Copied ${list.length} pending events`);
  },
  'track-patch': ({ id }) => {
    const s = store.get();
    const list = id ? CODE_EVENTS.filter((e) => e.id === id) : pending(s);
    download(id ? `playtest-${id.replace(':', '-')}.patch` : 'playtest-pending.patch', trackingPatch(list), 'text/x-diff');
  },
};

export const changes = {
  'auto-toggle': ({ id }, _v, el) => store.set((s) => { s.auto[id] = el.checked; }),
};

function usedBy(s, id) {
  return s.intents.filter((i) => requiredEvents(i).includes(id));
}

function diffView(e) {
  let no = e.diff.start;
  return html`<div class="diff">
    <div class="file"><span>res://${e.file}</span><span class="dim">${e.fn}()</span></div>
    <div class="hunk">@@ ${e.diff.start} @@</div>
    ${e.diff.lines.map(([sg, text]) => {
      const n = no++;
      return html`<div class="ln ${sg === '+' ? 'add' : ''}"><span class="no">${n}</span><span class="sg">${sg === '+' ? '+' : ''}</span><span>${hl(text.replace(/\t/g, '    '))}</span></div>`;
    })}
  </div>`;
}

export function view({ s }) {
  const sel = CODE_EVENTS.find((e) => e.id === s.ui.trackSel) || CODE_EVENTS[0];
  const pend = pending(s);
  const applied = CODE_EVENTS.length - pend.length;
  const crumbs = html`<span>${PROJECT.name}</span><span class="sep">/</span><b>Tracking plan</b>`;
  const tools = html`
    <button class="btn" data-act="track-patch" ${pend.length ? '' : 'disabled'}>${icon('download')}Download .patch</button>
    <button class="btn primary" data-act="track-copy" ${pend.length ? '' : 'disabled'}>${icon('copy')}Copy ${pend.length} for my AI</button>`;

  const isApplied = s.eventStatus[sel.id] === 'applied';
  const users = usedBy(s, sel.id);

  const body = html`<div class="split">
    <div class="pane-l">
      <div class="sec">
        <div class="sec-h">No code changes</div>
        <table class="tbl"><tbody>
          ${AUTO_TRACKS.map((t) => html`<tr>
            <td style="width:44px"><label class="switch"><input type="checkbox" ${s.auto[t.id] ? 'checked' : ''} data-change="auto-toggle" data-id="${t.id}"><span></span></label></td>
            <td>${t.name}</td>
            <td class="r mono dim">${t.spec}</td>
          </tr>`)}
        </tbody></table>
      </div>
      <div class="sec">
        <div class="sec-h">One line of code each<span class="spacer"></span><span class="aside">${applied} / ${CODE_EVENTS.length} applied</span></div>
        <table class="tbl">
          <thead><tr><th>Event</th><th>Location</th><th class="r">Intents</th><th>Status</th></tr></thead>
          <tbody>${CODE_EVENTS.map((e) => {
            const n = usedBy(s, e.id).length;
            const ok = s.eventStatus[e.id] === 'applied';
            return html`<tr class="row ${e.id === sel.id ? 'on' : ''}" data-act="track-sel" data-id="${e.id}">
              <td class="mono">${e.id}</td>
              <td class="mono muted">${e.file}:${e.line}</td>
              <td class="r num ${n ? '' : 'dim'}">${n || '—'}</td>
              <td>${ok ? status('pass', 'Applied') : status('warn', 'Pending')}</td>
            </tr>`;
          })}</tbody>
        </table>
      </div>
    </div>
    <div class="pane-r"><div class="sticky" data-scroll="detail">
      <div class="detail">
        <div class="detail-h">
          <div class="t mono" style="font-size:14px">${sel.id}</div>
          <div class="m">${isApplied ? status('pass', 'Applied') : status('warn', 'Pending')}<span class="mono">${sel.file}:${sel.line}</span></div>
        </div>
        <div class="block"><div class="block-t">Intents that use it</div>
          ${users.length ? users.map((i) => html`<div style="padding:2px 0"><span class="mono dim">${i.level}</span>&nbsp; ${intentText(i)}</div>`) : html`<div class="dim">None</div>`}
        </div>
        <div class="block" style="padding-left:0;padding-right:0"><div class="block-t" style="padding:0 16px">Change</div>${diffView(sel)}</div>
        <div class="block" style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn ${isApplied ? '' : 'primary'}" data-act="track-toggle" data-id="${sel.id}">${icon(isApplied ? 'reset' : 'check')}${isApplied ? 'Mark pending' : 'Mark applied'}</button>
          <button class="btn" data-act="track-copy" data-id="${sel.id}">${icon('copy')}Copy for my AI</button>
          <button class="btn" data-act="track-patch" data-id="${sel.id}">${icon('download')}.patch</button>
        </div>
      </div>
    </div></div>
  </div>`;
  return { crumbs, tools, body, title: `${PROJECT.name} · Tracking plan` };
}
