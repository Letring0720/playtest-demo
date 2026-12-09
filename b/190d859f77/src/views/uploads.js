import { html, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { mmss, int, median } from '../lib/format.js';
import * as store from '../store.js';
import { derive } from '../analysis/metrics.js';
import { buildsList, uploadsAvailable, newBuildId, uploadFiles, uploadZip, finishUpload, deleteBuild, entriesFromDrop, stripTop, engineLabel } from '../builds.js';
import { status } from './common.js';

let pending = null; // { entries?, zip?, folder, name, build, progress, error, busy }
const maps = new Map(); // build id → project map sent by the editor addon (or 'loading')
let confirmDel = null;
let rerender = () => {};

const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const sessionsOf = (s, id) => s.liveSessions.filter((x) => x.game === id);
const pluginOf = (sessions) => sessions.find((x) => x.plugin)?.plugin || null;

function setPending(p) {
  const name = p.folder || (p.zip ? p.zip.name.replace(/\.zip$/i, '') : 'My game');
  pending = { name, build: 'v0.1.0', progress: null, error: null, busy: false, ...p };
  rerender();
}

async function upload() {
  if (!pending || pending.busy) return;
  pending.busy = true;
  pending.error = null;
  rerender();
  const id = newBuildId();
  try {
    if (pending.zip) await uploadZip(id, pending.zip);
    else await uploadFiles(id, pending.entries, (d, n) => { pending.progress = [d, n]; rerender(); });
    await finishUpload(id, { name: pending.name, build: pending.build });
    pending = null;
    toast('Uploaded. It is playable in the lobby now.');
    location.hash = `#/builds/${id}`;
  } catch (e) {
    pending.busy = false;
    pending.error = e.message;
    rerender();
  }
}

export const actions = {
  'open-build': ({ id }, _el, ev) => { if (!ev.target.closest('a')) location.hash = `#/builds/${id}`; },
  'pick-file': ({ for: target }) => document.getElementById(target)?.click(),
  'upload-start': () => upload(),
  'upload-cancel': () => { pending = null; rerender(); },
  'build-del': async ({ id }) => {
    if (confirmDel !== id) { confirmDel = id; rerender(); return; }
    confirmDel = null;
    await deleteBuild(id);
    store.set((s) => { s.liveSessions = s.liveSessions.filter((x) => x.game !== id); });
    if (location.hash.startsWith(`#/builds/${id}`)) location.hash = '#/builds';
  },
};

export const changes = {
  'pick-folder': (_d, _v, el) => { const r = stripTop([...el.files].map((f) => ({ path: f.webkitRelativePath || f.name, file: f }))); if (r.entries.length) setPending(r); el.value = ''; },
  'pick-zip': (_d, _v, el) => { const f = el.files[0]; if (f) setPending({ zip: f, folder: null }); el.value = ''; },
  'pending-field': ({ f }, v) => { if (pending) pending[f] = v.trim() || pending[f]; },
};

export function mount(root, ui) {
  rerender = ui.render;
  const want = root.querySelector('[data-map-for]')?.dataset.mapFor;
  if (want && !maps.has(want)) {
    maps.set(want, 'loading');
    fetch(`/api/builds/${want}/map`).then((r) => r.json()).then((m) => { maps.set(want, m || null); rerender(); }).catch(() => maps.set(want, null));
  }
  const zone = root.querySelector('.drop');
  if (!zone) return;
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', async (e) => {
    e.preventDefault();
    zone.classList.remove('over');
    const files = [...(e.dataTransfer.files || [])];
    if (files.length === 1 && /\.zip$/i.test(files[0].name) && !e.dataTransfer.items?.[0]?.webkitGetAsEntry?.()?.isDirectory) {
      setPending({ zip: files[0], folder: null });
      return;
    }
    const r = await entriesFromDrop(e.dataTransfer);
    if (r.entries.length) setPending(r);
  });
}

function dropZone() {
  if (!uploadsAvailable()) return html`<div class="empty" style="padding:20px 16px">Uploading needs the local platform server: <span class="mono">py serve.py</span></div>`;
  if (pending) {
    const n = pending.zip ? 1 : pending.entries.length;
    return html`<div class="sec"><div class="sec-b" style="padding-top:14px">
      <div class="upload-form">
        <div class="muted">${pending.zip ? html`<span class="mono">${pending.zip.name}</span> · ${size(pending.zip.size)}` : html`${pending.folder ? html`<span class="mono">${pending.folder}/</span> · ` : ''}${n} files · ${size(pending.entries.reduce((a, e) => a + e.file.size, 0))}`}</div>
        <label>Name <input class="inp" style="width:200px" value="${pending.name}" data-change="pending-field" data-f="name" data-fk="up-name" ${pending.busy ? 'disabled' : ''}></label>
        <label>Version <input class="inp" style="width:90px" value="${pending.build}" data-change="pending-field" data-f="build" data-fk="up-build" ${pending.busy ? 'disabled' : ''}></label>
        <span class="spacer"></span>
        ${pending.progress ? html`<span class="num muted">${pending.progress[0]} / ${pending.progress[1]}</span>` : ''}
        <button class="btn ghost" data-act="upload-cancel" ${pending.busy ? 'disabled' : ''}>Cancel</button>
        <button class="btn primary" data-act="upload-start" ${pending.busy ? 'disabled' : ''}>${icon('download')}${pending.busy ? 'Uploading' : 'Upload'}</button>
      </div>
      ${pending.error ? html`<div style="color:var(--bad);margin-top:8px">${pending.error}</div>` : ''}
    </div></div>`;
  }
  return html`<div class="drop">
    <div>Drop a Godot, Unity or any HTML5 web export folder here, or a .zip</div>
    <div class="row">
      <button class="btn" data-act="pick-file" data-for="pick-folder">Choose folder</button>
      <button class="btn" data-act="pick-file" data-for="pick-zip">Choose .zip</button>
    </div>
    <input type="file" id="pick-folder" webkitdirectory hidden data-change="pick-folder">
    <input type="file" id="pick-zip" accept=".zip" hidden data-change="pick-zip">
  </div>`;
}

function listView(s) {
  const list = buildsList();
  return html`${dropZone()}
    <div class="sec">
      <div class="sec-h">Builds<span class="spacer"></span><span class="aside">${list.length}</span></div>
      ${list.length ? html`<table class="tbl">
        <thead><tr><th>Name</th><th>Version</th><th>Engine</th><th class="r">Files</th><th class="r">Size</th><th>Plugin</th><th class="r">Plays</th><th>Uploaded</th><th></th></tr></thead>
        <tbody>${list.map((b) => {
          const ss = sessionsOf(s, b.id);
          const plug = pluginOf(ss);
          return html`<tr class="row" data-act="open-build" data-id="${b.id}">
            <td>${b.name}</td>
            <td class="mono">${b.build}</td>
            <td>${engineLabel(b.engine)}</td>
            <td class="r num">${b.files}</td>
            <td class="r num">${size(b.size)}</td>
            <td>${!ss.length ? html`<span class="dim">No plays yet</span>` : plug ? status('pass', `Installed ${plug.plugin || ''}`) : status('none', 'None')}</td>
            <td class="r num">${ss.length}</td>
            <td class="muted">${when(b.uploadedAt)}</td>
            <td class="r"><a class="btn ghost" href="#/lobby/up-${b.id}" title="Open in lobby">${icon('play')}</a></td>
          </tr>`;
        })}</tbody>
      </table>` : html`<div class="empty">No builds uploaded yet.</div>`}
    </div>`;
}

const COVERAGE = [
  ['Session length', 'No plugin', () => true],
  ['Exit time', 'No plugin', () => true],
  ['Input rhythm', 'No plugin', (ss) => ss.some((x) => x.input?.presses > 0)],
  ['Frame drops', 'No plugin', null, 'frame_drop'],
  ['Crashes and errors', 'No plugin', null, 'crash'],
  ['Level changes', 'Plugin', null, 'level_start'],
  ['Position and idle', 'Plugin', (ss) => ss.some((x) => x.trail?.length)],
  ['Deaths', 'Plugin + 1 line', null, 'death'],
  ['First use of a mechanic', 'Plugin + 1 line', null, 'first_use'],
];

function mapBlock(id) {
  const m = maps.get(id);
  if (!m || m === 'loading') return html`<div class="block" data-map-for="${id}"><div class="block-t">Project map</div><div class="dim">Loading</div></div>`;
  const scripts = Object.entries(m.scripts || {});
  const funcs = scripts.reduce((n, [, sc]) => n + (sc.funcs?.length || 0), 0);
  return html`<div class="block" data-map-for="${id}"><div class="block-t">Project map</div>
    <dl class="kv" style="grid-template-columns:auto 1fr">
      <dt>Engine</dt><dd style="text-align:left">${m.engine || '—'}</dd>
      <dt>Scripts</dt><dd style="text-align:left">${scripts.length}, ${funcs} functions</dd>
      <dt>Scenes</dt><dd style="text-align:left">${(m.scenes || []).length}</dd>
      <dt>Input actions</dt><dd style="text-align:left" class="mono">${(m.inputs || []).join('  ') || '—'}</dd>
      <dt>Tunables</dt><dd style="text-align:left" class="mono">${(m.tunables || []).map((t) => `${t.name} = ${t.value}`).join('  ') || '—'}</dd>
    </dl></div>`;
}

function detailView(s, id) {
  const b = buildsList().find((x) => x.id === id);
  if (!b) return html`<div class="empty" style="padding:24px 16px">Build not found.</div>`;
  const ss = sessionsOf(s, id);
  const ds = ss.map(derive);
  const plug = pluginOf(ss);
  const counts = new Map();
  for (const x of ss) for (const e of x.events) counts.set(e.name, (counts.get(e.name) || 0) + 1);
  const custom = [...counts.keys()].filter((n) => !['level_start', 'level_end', 'death', 'first_use', 'frame_drop', 'crash', 'session_end', 'idle'].includes(n));
  return html`
    <div class="stats">
      <div class="stat"><div class="k">Plays</div><div class="v">${ss.length}</div><div class="d dim">${ds.filter((d) => d.valid).length} over 3 min</div></div>
      <div class="stat"><div class="k">Median length</div><div class="v">${mmss(median(ds.map((d) => d.duration)))}</div></div>
      <div class="stat"><div class="k">Events</div><div class="v">${int(ss.reduce((n, x) => n + x.events.length, 0))}</div></div>
      <div class="stat"><div class="k">Plugin</div><div class="v" style="font-size:15px;padding-top:4px">${!ss.length ? '—' : plug ? `${engineLabel(plug.engine)} ${plug.plugin || ''}` : 'Not detected'}</div></div>
    </div>
    <div class="split">
      <div class="pane-l">
        <div class="sec"><div class="sec-h">Data received</div>
          <table class="tbl"><thead><tr><th>Data</th><th>Needs</th><th>Status</th></tr></thead><tbody>
            ${COVERAGE.map(([label, need, pred, ev]) => {
              const n = ev ? counts.get(ev) || 0 : null;
              const ok = ss.length && (pred ? pred(ss) : n > 0);
              const text = !ss.length ? 'No plays yet' : ev ? (n ? `${n} received` : need === 'No plugin' ? 'Listening, none yet' : 'None received') : ok ? 'Yes' : 'None received';
              return html`<tr><td>${label}</td><td class="muted">${need}</td><td>${status(ok ? 'pass' : 'none', text)}</td></tr>`;
            })}
            ${custom.length ? html`<tr><td>Custom events</td><td class="muted">Plugin + 1 line</td><td class="mono">${custom.map((n) => `${n} ×${counts.get(n)}`).join('  ')}</td></tr>` : ''}
          </tbody></table>
        </div>
        <div class="sec"><div class="sec-h">Playtests<span class="spacer"></span><span class="aside">${ss.length}</span></div>
          ${ss.length ? html`<table class="tbl"><thead><tr><th>Playtest</th><th class="r">Length</th><th class="r">Events</th><th>Plugin</th><th>Ended</th><th>Feedback</th></tr></thead><tbody>
            ${ss.map((x, k) => html`<tr>
              <td class="mono">${x.id}</td>
              <td class="r num">${mmss(ds[k].duration)}</td>
              <td class="r num">${x.events.length}</td>
              <td>${x.plugin ? `${engineLabel(x.plugin.engine)} ${x.plugin.plugin || ''}` : html`<span class="dim">None</span>`}</td>
              <td>${ds[k].completed ? 'Completed' : x.end === 'timeout' ? 'Connection lost' : 'Quit'}</td>
              <td class="wrap muted">${x.feedback || ''}</td>
            </tr>`)}</tbody></table>` : html`<div class="empty">No plays yet. <a class="link" href="#/lobby/up-${b.id}">Open in lobby</a></div>`}
        </div>
      </div>
      <div class="pane-r"><div class="sticky"><div class="detail">
        <div class="detail-h"><div class="t">${b.name}</div><div class="m"><span class="mono">${b.build}</span><span>${engineLabel(b.engine)}</span><span>${size(b.size)}</span></div></div>
        <div class="block"><dl class="kv" style="grid-template-columns:auto 1fr">
          <dt>Entry</dt><dd class="mono" style="text-align:left">${b.entry}</dd>
          <dt>URL</dt><dd class="mono" style="text-align:left"><a class="link" href="/builds/${b.id}/${b.entry}" target="_blank">/builds/${b.id}/${b.entry}</a></dd>
          <dt>Project map</dt><dd style="text-align:left">${b.hasMap ? 'Yes' : html`<span class="dim">None (sent with plugin uploads)</span>`}</dd>
          <dt>Uploaded</dt><dd style="text-align:left">${when(b.uploadedAt)}</dd>
        </dl></div>
        ${b.hasMap ? mapBlock(b.id) : ''}
        <div class="block" style="display:flex;gap:8px">
          <a class="btn primary" href="#/lobby/up-${b.id}">${icon('play')}Open in lobby</a>
          <button class="btn ${confirmDel === b.id ? 'danger' : ''}" data-act="build-del" data-id="${b.id}">${icon('x')}${confirmDel === b.id ? 'Confirm delete' : 'Delete'}</button>
        </div>
      </div></div></div>
    </div>`;
}

export function view({ s, r }) {
  const b = r.id ? buildsList().find((x) => x.id === r.id) : null;
  const crumbs = r.id
    ? html`<a href="#/builds" class="btn ghost icon" title="Back">${icon('back')}</a><span>Builds</span><span class="sep">/</span><b>${b?.name ?? r.id}</b>`
    : html`<b>Builds</b>`;
  return { crumbs, body: r.id ? detailView(s, r.id) : listView(s), title: b ? `${b.name} · Builds` : 'Builds' };
}
