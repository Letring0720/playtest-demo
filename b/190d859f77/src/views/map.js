import { html, download, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { PROJECT } from '../data/project.js';
import * as store from '../store.js';
import { rounds, allExperiments } from '../store.js';
import { intentText } from '../analysis/metrics.js';
import { projectMap, mapDiff, MAPPED_BUILDS } from '../data/projectmap.js';
import { detectedChanges } from '../workflow.js';
import { changeDiff } from './common.js';
import { hl } from '../ui/code.js';

const builds = () => MAPPED_BUILDS.filter((b) => rounds().some((r) => r.build === b));
const current = (s) => (builds().includes(s.ui.mapBuild) ? s.ui.mapBuild : builds().at(-1));
const previous = (b) => builds()[builds().indexOf(b) - 1] || null;

// The experiment being set up in the dialog.
let draft = null;

const nextRoundLabel = () => rounds().find((r) => r.status === 'planned')?.id || 'the next round';

function experimentDialog() {
  const s = store.get();
  const d = draft;
  return html`<div class="overlay" data-act="close-modal" data-self="1">
    <div class="dialog">
      <div class="dialog-h">A/B test · <span class="mono">${d.tunable}</span><span class="spacer"></span><button class="btn ghost icon" data-act="close-modal">${icon('x')}</button></div>
      <div class="dialog-b" style="display:flex;flex-direction:column;gap:12px">
        <div class="upload-form">
          <label>A (current)<input class="inp n" value="${d.a}" disabled></label>
          <label>B <input class="inp n" style="width:80px" value="${d.b}" data-change="exp-field" data-f="b" data-fk="exp-b"></label>
        </div>
        <label style="display:flex;flex-direction:column;gap:6px"><span class="muted">Judged by</span>
          <select class="inp" data-change="exp-field" data-f="intentId" data-fk="exp-intent">${s.intents.map((i) => html`<option value="${i.id}" ${i.id === d.intentId ? 'selected' : ''}>${i.level} ${intentText(i)}</option>`)}</select></label>
        <div class="muted">Players are split evenly in ${nextRoundLabel()}. The platform sends the value to the game; no new upload.</div>
      </div>
      <div class="dialog-f">
        <button class="btn" data-act="close-modal">Cancel</button>
        <button class="btn primary" data-act="exp-create">Create test</button>
      </div>
    </div>
  </div>`;
}

export const actions = {
  'exp-new': ({ name }, _el, _ev, ui) => {
    const s = store.get();
    const t = projectMap(current(s))?.tunables.find((x) => x.name === name);
    if (!t) return;
    draft = { tunable: t.name, a: t.value, b: t.value, intentId: s.intents[0]?.id };
    ui.openModal(experimentDialog);
  },
  'exp-create': (_d, _el, _ev, ui) => {
    if (!draft || String(draft.b) === String(draft.a)) { toast('B must differ from A'); return; }
    const planned = rounds().find((r) => r.status === 'planned');
    store.set((s) => {
      s.experiments.push({ id: `x${s.experiments.length + 2}`, round: planned?.id ?? null, tunable: draft.tunable, a: draft.a, b: String(draft.b), intentId: draft.intentId, note: '' });
    });
    draft = null;
    ui.closeModal();
    toast('Test created. Players are split from the next round.');
  },
  'map-download': () => {
    const b = current(store.get());
    download(`${PROJECT.id}-${b}-project-map.json`, JSON.stringify(projectMap(b), null, 2), 'application/json');
  },
};
export const changes = {
  'exp-field': ({ f }, v) => { if (draft) draft[f] = v.trim(); },
  'map-build': (_d, v) => store.set((s) => { s.ui.mapBuild = v; }),
};

export function view({ s }) {
  const b = current(s);
  const map = projectMap(b);
  const prev = previous(b);
  const diff = prev ? mapDiff(projectMap(prev), map) : [];
  const changedKey = new Set(diff.map((d) => `${d.file}:${d.name}`));
  const detected = detectedChanges(s).filter((c) => c.build === b);
  const nFuncs = Object.values(map.scripts).reduce((n, sc) => n + sc.funcs.length, 0);
  const nVals = Object.values(map.scripts).reduce((n, sc) => n + sc.consts.length + sc.exports.length, 0);

  const crumbs = html`<span>${PROJECT.name}</span><span class="sep">/</span><b>Project map</b><span class="sep">/</span>
    <select class="inp" data-change="map-build">${builds().map((x) => html`<option value="${x}" ${x === b ? 'selected' : ''}>${x}</option>`)}</select>`;
  const tools = html`<button class="btn" data-act="map-download">${icon('download')}Download JSON</button>`;

  const row = (kind, name, value, line, path) => html`<div class="map-row ${changedKey.has(`${path}:${name}`) ? 'changed' : ''}">
    <span class="k">${kind}</span><span>${name}${value != null ? html` <span class="tk-punc">=</span> ${hl(value)}` : ''}</span><span class="dim">:${line}</span></div>`;

  const body = html`<div class="split">
    <div class="pane-l">
      ${map.tunables?.length ? html`<div class="sec"><div class="sec-h">Tunables<span class="aside">Playtest.tunable()</span><span class="spacer"></span><span class="aside">${map.tunables.length}</span></div>
        <table class="tbl"><thead><tr><th>Name</th><th>Default</th><th>Location</th><th>Tests</th><th></th></tr></thead><tbody>
          ${map.tunables.map((t) => {
            const xs = allExperiments().filter((x) => x.tunable === t.name);
            return html`<tr>
              <td class="mono">${t.name}</td>
              <td class="mono">${t.value}</td>
              <td class="mono muted path">${t.file}:${t.line}</td>
              <td>${xs.length ? xs.map((x) => html`<span class="mono">${x.id}</span> <span class="muted">${x.round ?? 'next round'} · B = ${x.b}</span> `) : html`<span class="dim">—</span>`}</td>
              <td class="r"><button class="btn" data-act="exp-new" data-name="${t.name}">A/B test</button></td>
            </tr>`;
          })}
        </tbody></table></div>` : ''}
      <div class="sec"><div class="sec-h">Input actions<span class="spacer"></span><span class="aside">${map.inputs.length}</span></div>
        <div class="chips">${map.inputs.map((x) => html`<span class="tag mono">${x}</span>`)}</div></div>
      <div class="sec"><div class="sec-h">Scripts<span class="spacer"></span><span class="aside">${Object.keys(map.scripts).length}</span></div>
        <div style="padding-bottom:12px">${Object.entries(map.scripts).map(([path, sc]) => html`
          <div class="map-file">${icon('code', 14)}${path}</div>
          ${sc.signals.map(([n, l]) => row('sig', n, null, l, path))}
          ${sc.consts.map(([n, v, l]) => row('const', n, v, l, path))}
          ${sc.exports.map(([n, v, l]) => row('@exp', n, v, l, path))}
          ${sc.funcs.map(([n, l]) => row('func', `${n}()`, null, l, path))}`)}
        </div></div>
      <div class="sec"><div class="sec-h">Scenes<span class="spacer"></span><span class="aside">${map.scenes.length}</span></div>
        <div style="padding-bottom:12px">${map.scenes.map((sc) => html`
          <div class="map-file">${icon('layers', 14)}${sc.path}</div>
          <div class="map-row"><span class="k">root</span><span>${sc.root}</span><span></span></div>
          ${sc.nodes.map((n) => html`<div class="map-row"><span class="k"></span><span>${n}</span><span></span></div>`)}`)}
        </div></div>
    </div>
    <div class="pane-r"><div class="sticky" data-scroll="detail"><div class="detail">
      <div class="detail-h">
        <div class="t mono">${b}</div>
        <div class="m"><span>${Object.keys(map.scripts).length} scripts</span><span>${nFuncs} functions</span><span>${nVals} values</span><span>${map.scenes.length} scenes</span></div>
      </div>
      <div class="block"><div class="block-t">${prev ? `Compared with ${prev}` : 'First version'}</div>
        ${prev && !diff.length ? html`<div class="dim">No changes</div>` : ''}
        ${diff.map((d) => {
          const det = detected.find((c) => c.file === d.file && c.line === d.line);
          return html`<div class="finding">
            <div>${d.summary}</div>
            ${det?.suggestionId ? html`<div class="dim" style="margin:2px 0 4px">Linked to <span class="mono">${det.suggestionId}</span></div>` : html`<div class="dim" style="margin:2px 0 4px">No matching suggestion</div>`}
            ${changeDiff({ ...d })}
          </div>`;
        })}
      </div>
      <div class="block"><div class="block-t">Sent to the platform</div>
        <dl class="kv" style="grid-template-columns:auto 1fr">
          <dt>Includes</dt><dd style="text-align:left">File and node names, function names and lines, constant and exported values, input actions</dd>
          <dt>Excludes</dt><dd style="text-align:left">Function bodies, art, audio, any other file</dd>
          <dt>Source</dt><dd style="text-align:left">Scanned by the editor plugin, sent with each build</dd>
        </dl>
      </div>
    </div></div></div>
  </div>`;
  return { crumbs, tools, body, title: `${PROJECT.name} · Project map` };
}
