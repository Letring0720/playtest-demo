// Hand-off to the developer's own AI: over MCP when the local server is running, Markdown otherwise.
import { html, copyText, download } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { PROJECT } from '../data/project.js';
import * as store from '../store.js';
import { reportMarkdown } from '../analysis/export.js';
import { syncStatus } from '../sync.js';
import { board } from '../workflow.js';
import { analysisFor, AUDIENCE, status } from './common.js';

const claudeCmd = (root) => `claude mcp add playtest -- py "${root}\\mcp_server.py"`;
const cursorJson = (root) => JSON.stringify({ mcpServers: { playtest: { command: 'py', args: [`${root}\\mcp_server.py`] } } }, null, 2);
const markdown = () => {
  const s = store.get();
  return reportMarkdown(analysisFor(s), AUDIENCE[s.ui.audience]);
};
const time = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

export function aiStatus() {
  const { mcp } = syncStatus();
  return mcp?.lastSeen
    ? html`<span title="Last used ${time(mcp.lastSeen)}">${status('pass', `${mcp.client || 'AI'} connected`)}</span>`
    : status('none', 'No AI connected');
}

export const actions = {
  'ai-copy': ({ text }) => copyText(text),
  'ai-copy-claude': () => copyText(claudeCmd(syncStatus().root), 'Command copied'),
  'ai-copy-cursor': () => copyText(cursorJson(syncStatus().root), 'Config copied'),
  'export-copy': () => copyText(markdown(), 'Report copied'),
  'export-download': () => {
    const s = store.get();
    download(`${PROJECT.id}-${s.ui.roundId}-report.md`, markdown(), 'text/markdown');
  },
};

export function aiDialog() {
  const s = store.get();
  const st = syncStatus();
  const open = board(s).find((x) => x.state === 'open' || x.state === 'queued');
  return html`<div class="overlay" data-act="close-modal" data-self="1">
    <div class="dialog wide">
      <div class="dialog-h">Hand off to your AI<span class="spacer"></span><button class="btn ghost icon" data-act="close-modal">${icon('x')}</button></div>
      <div class="dialog-b" style="display:flex;flex-direction:column;gap:14px">
        <div>${aiStatus()}${st.mcp?.lastSeen ? html`<span class="dim"> · last used ${time(st.mcp.lastSeen)}</span>` : ''}</div>
        ${st.available ? html`
          <div>
            <div class="block-t">Claude Code</div>
            <div class="cmd"><pre class="code">${claudeCmd(st.root)}</pre><button class="btn ghost icon" data-act="ai-copy-claude" title="Copy">${icon('copy')}</button></div>
          </div>
          <div>
            <div class="block-t">Cursor · .cursor/mcp.json</div>
            <div class="cmd"><pre class="code">${cursorJson(st.root)}</pre><button class="btn ghost icon" data-act="ai-copy-cursor" title="Copy">${icon('copy')}</button></div>
          </div>
          <div>
            <div class="block-t">Then ask</div>
            <ul class="list">
              <li><span class="mono">List the open Playtest suggestions</span></li>
              ${open ? html`<li><span class="mono">Fix ${open.id}, then report it with report_change</span></li>` : ''}
              <li><span class="mono">Add the pending events from the Playtest tracking plan</span></li>
            </ul>
          </div>`
        : html`<div class="muted">The AI reads live data when the platform runs locally (<span class="mono">py serve.py</span>). Here you can copy the report.</div>`}
      </div>
      <div class="dialog-f">
        <button class="btn" data-act="export-download">${icon('download')}Download report .md</button>
        <button class="btn" data-act="export-copy">${icon('copy')}Copy report</button>
      </div>
    </div>
  </div>`;
}
