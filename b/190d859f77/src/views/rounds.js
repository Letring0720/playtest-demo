import { html, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { ntd, fmtDate, int } from '../lib/format.js';
import { PROJECT } from '../data/project.js';
import * as store from '../store.js';
import { rounds } from '../store.js';
import { TIERS, roundPrice, nextTier } from '../analysis/pricing.js';
import { unreleased } from '../workflow.js';
import { analysisFor, ROUND_STATUS } from './common.js';

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const bump = (v) => v.replace(/(\d+)$/, (m) => String(Number(m) + 1));

export const actions = {
  'open-round': ({ id }) => {
    store.set((s) => { s.ui.roundId = id; });
    location.hash = '#/report';
  },
  'round-new': () => {
    const list = rounds();
    const last = list[list.length - 1];
    const id = `R${list.length + 1}`;
    const build = bump(last.build);
    store.set((s) => {
      // Changes made since the last build ship in this one.
      for (const c of s.changes) if (!c.build) c.build = build;
      for (const x of s.experiments) if (!x.round) x.round = id;
      s.extraRounds.push({ id, build, start: addDays(last.end, 1), end: addDays(last.end, 8), status: 'planned', n: 0 });
    });
    toast(`Started ${id} · ${build}`);
  },
  'round-del': ({ id }) => store.set((s) => {
    const r = s.extraRounds.find((x) => x.id === id);
    for (const c of s.changes) if (r && c.build === r.build) c.build = null;
    for (const x of s.experiments) if (x.round === id) x.round = null;
    s.extraRounds = s.extraRounds.filter((x) => x.id !== id);
    if (s.ui.roundId === id) s.ui.roundId = store.activeRound().id;
  }),
};

function tierStrip(valid) {
  const cur = roundPrice(valid);
  const next = nextTier(valid);
  const label = (t, k) => {
    const upper = TIERS[k + 1] ? TIERS[k + 1].from - 1 : null;
    if (t.from === 0) return `Under ${TIERS[1].from}`;
    return upper ? `${t.from}–${upper}` : `${t.from}+`;
  };
  const cap = TIERS[TIERS.length - 1].from;
  return html`
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
      <div style="flex:1;height:8px;background:var(--bg-4);border-radius:4px;position:relative;overflow:hidden">
        <div style="position:absolute;inset:0 auto 0 0;width:${Math.min(100, (valid / cap) * 100)}%;background:var(--accent);border-radius:4px"></div>
      </div>
      <span class="num">${int(valid)} / ${cap}</span>
    </div>
    <div style="display:flex;border:1px solid var(--line-2);border-radius:4px;overflow:hidden">
      ${TIERS.map((t, k) => html`<div style="flex:1;padding:8px 12px;${k ? 'border-left:1px solid var(--line-2);' : ''}${t.price === cur ? 'background:var(--sel);' : ''}">
        <div class="dim" style="font-size:12px">${label(t, k)} plays</div>
        <div style="font-weight:600">${ntd(t.price)}</div>
      </div>`)}
    </div>
    ${next ? html`<div class="muted" style="margin-top:8px">${next.from - valid} more plays to reach ${ntd(next.price)}${next.from === cap ? ', the cap' : ''}</div>` : html`<div class="muted" style="margin-top:8px">At the cap</div>`}`;
}

export function view({ s }) {
  const list = rounds();
  const hasPlanned = list.some((r) => r.status === 'planned');
  const active = list.find((r) => r.status === 'active');
  const crumbs = html`<span>${PROJECT.name}</span><span class="sep">/</span><b>Rounds</b>`;
  const tools = html`<button class="btn" data-act="round-new" ${hasPlanned ? 'disabled' : ''}>${icon('plus')}Start new round${unreleased(s).length ? ` with ${unreleased(s).length} ${unreleased(s).length === 1 ? 'change' : 'changes'}` : ''}</button>`;
  const aActive = active ? analysisFor(s, active.id, 'all') : null;

  const body = html`
    ${active ? html`<div class="sec">
      <div class="sec-h">${active.id} ${ROUND_STATUS.active}<span class="aside">${fmtDate(active.start)}–${fmtDate(active.end)}</span><span class="spacer"></span><span>This round ${ntd(roundPrice(aActive.validAll))}</span></div>
      <div class="sec-b" style="max-width:640px">${tierStrip(aActive.validAll)}</div>
    </div>` : ''}
    <div class="sec">
      <table class="tbl">
        <thead><tr><th>Round</th><th>Build</th><th>Dates</th><th>Status</th><th class="r">Valid / all</th><th class="r">Players</th><th class="r">Developers</th><th class="r">Intents met</th><th class="r">Price</th><th></th></tr></thead>
        <tbody>${[...list].reverse().map((r) => {
          const a = r.params ? analysisFor(s, r.id, 'all') : null;
          return html`<tr class="row ${r.id === s.ui.roundId ? 'on' : ''}" data-act="open-round" data-id="${r.id}">
            <td class="mono">${r.id}</td>
            <td class="mono">${r.build}</td>
            <td class="num">${fmtDate(r.start)}–${fmtDate(r.end)}</td>
            <td>${ROUND_STATUS[r.status]}</td>
            <td class="r num">${a ? `${a.validAll} / ${a.all.length}` : '0 / 0'}</td>
            <td class="r num">${a ? a.players : 0}</td>
            <td class="r num">${a ? a.devs : 0}</td>
            <td class="r num">${a ? `${a.passed} / ${a.evals.length}` : '—'}</td>
            <td class="r num">${ntd(roundPrice(a ? a.validAll : 0))}</td>
            <td class="r" style="width:40px">${r.status === 'planned' ? html`<button class="btn ghost icon" data-act="round-del" data-id="${r.id}" title="Delete">${icon('x')}</button>` : ''}</td>
          </tr>`;
        })}</tbody>
      </table>
    </div>`;
  return { crumbs, tools, body, title: `${PROJECT.name} · Rounds` };
}
