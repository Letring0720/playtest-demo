import { html, raw } from '../lib/dom.js';
import { hl } from '../ui/code.js';
import { pct } from '../lib/format.js';
import { analyze, metricOf } from '../analysis/metrics.js';
import { sessionsFor } from '../data/sessions.js';
import { roundById } from '../store.js';

export function analysisFor(s, roundId = s.ui.roundId, audience = s.ui.audience) {
  const round = roundById(roundId);
  return analyze(round, sessionsFor(round), { audience, intents: s.intents, eventStatus: s.eventStatus });
}

export const ROUND_STATUS = { active: 'Active', settled: 'Settled', planned: 'Planned' };
export const AUDIENCE = { all: 'All', player: 'Players', dev: 'Developers' };

const ST = { pass: 'Met', warn: 'Close', fail: 'Missed', none: 'No data' };
// Status glyphs: filled check, half-filled ring, filled cross, dashed ring.
const svg = (body) => `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">${body}</svg>`;
const GLYPH = {
  pass: svg('<circle cx="7" cy="7" r="6.25" fill="var(--ok)"/><path d="M4.3 7.2 6.1 9l3.6-3.8" fill="none" stroke="#0c1f11" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
  warn: svg('<circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--warn)" stroke-width="1.5"/><path d="M7 3.25a3.75 3.75 0 0 1 0 7.5z" fill="var(--warn)"/>'),
  fail: svg('<circle cx="7" cy="7" r="6.25" fill="var(--bad)"/><path d="M4.9 4.9 9.1 9.1M9.1 4.9 4.9 9.1" stroke="#2b0d0b" stroke-width="1.7" stroke-linecap="round"/>'),
  none: svg('<circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--fg-4)" stroke-width="1.5" stroke-dasharray="2.4 2.2"/>'),
};
export const status = (s, label) => html`<span class="st ${s}">${raw(GLYPH[s] || GLYPH.none)}${label ?? ST[s]}</span>`;

/**
 * Signed change vs. a previous value. `kind`: 'pp' for rates, 'num' for plain numbers.
 * `goodUp` decides the color; null keeps it neutral.
 */
export function delta(cur, prev, { kind = 'pp', goodUp = true, fmt } = {}) {
  if (cur == null || prev == null) return html`<span class="delta flat">—</span>`;
  const d = cur - prev;
  const shown = kind === 'pp' ? Math.round(d * 100) : Math.round(d * 10) / 10;
  const text = fmt ? fmt(d) : shown === 0 ? '±0' : `${shown > 0 ? '+' : '−'}${Math.abs(shown)}`;
  const cls = shown === 0 || goodUp == null ? 'flat' : (shown > 0) === goodUp ? 'up' : 'down';
  return html`<span class="delta ${cls}">${text}</span>`;
}

export function changeDiff(c) {
  if (!c.before && !c.after) return '';
  return html`<div class="diff boxed">
    ${c.file ? html`<div class="file"><span>res://${c.file}${c.line ? `:${c.line}` : ''}</span></div>` : ''}
    ${c.before ? html`<div class="ln del"><span class="no">${c.line ?? ''}</span><span class="sg">-</span><span>${hl(c.before)}</span></div>` : ''}
    ${c.after ? html`<div class="ln add"><span class="no">${c.line ?? ''}</span><span class="sg">+</span><span>${hl(c.after)}</span></div>` : ''}
  </div>`;
}

export const metricText = (e) => {
  const v = metricOf(e);
  if (v == null) return '—';
  return e.intent.kind === 'max_deaths' ? String(v) : pct(v);
};
