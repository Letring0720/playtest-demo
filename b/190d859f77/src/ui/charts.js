import { html, raw, esc } from '../lib/dom.js';
import { mmss, pct } from '../lib/format.js';

const ACCENT = '#3b82f6';
const NEUTRAL = '#38383d';
const HEAT = '235,104,52';

function topRounded(x, y, w, h, r = 2) {
  if (h <= 0) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function rightRounded(x, y, w, h, r = 4) {
  if (w <= 0) return '';
  r = Math.min(r, w, h / 2);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

function niceMax(v) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= v) return m * pow;
  return 10 * pow;
}

/** Column histogram for time-to-X or counts, with the intent's limit drawn on it. */
export function histogram(h) {
  const W = 368, H = 136, ml = 26, mr = 6, mt = 16, mb = 22;
  const bins = h.bins;
  const hasRest = h.rest != null;
  const slots = bins.length + (hasRest ? 1.6 : 0);
  const pw = W - ml - mr;
  const slot = pw / slots;
  const bw = Math.min(24, slot - 2);
  const ymax = niceMax(Math.max(1, ...bins.map((b) => b.v), hasRest ? h.rest : 0));
  const y = (v) => mt + (H - mt - mb) * (1 - v / ymax);
  const base = H - mb;
  const parts = [];

  // grid
  for (const t of [0, ymax / 2, ymax]) {
    parts.push(`<line x1="${ml}" x2="${W - mr}" y1="${y(t)}" y2="${y(t)}" stroke="${t === 0 ? 'var(--axis)' : 'var(--grid)'}" stroke-width="1"/>`);
    parts.push(`<text x="${ml - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`);
  }

  const xOf = (val) => ml + (val / (bins[bins.length - 1].x1)) * (bins.length * slot);

  if (h.band) {
    const x0 = xOf(h.band[0]);
    const x1 = xOf(Math.min(h.band[1], bins[bins.length - 1].x1));
    parts.push(`<rect x="${x0}" y="${mt}" width="${Math.max(0, x1 - x0)}" height="${base - mt}" fill="rgba(255,255,255,.035)"/>`);
    for (const ex of [x0, x1]) parts.push(`<line x1="${ex}" x2="${ex}" y1="${mt}" y2="${base}" stroke="rgba(255,255,255,.14)" stroke-dasharray="2 3"/>`);
  }

  bins.forEach((b, k) => {
    const cx = ml + k * slot + (slot - bw) / 2;
    const tip = h.type === 'count'
      ? `${b.label ?? b.x0} deaths\n${b.v} players`
      : `${mmss(b.x0)}–${mmss(b.x1)}${k === bins.length - 1 ? ' or more' : ''}\n${b.v} players`;
    parts.push(`<path d="${topRounded(cx, y(b.v), bw, base - y(b.v))}" fill="${ACCENT}"/>`);
    parts.push(`<rect class="hit" x="${ml + k * slot}" y="${mt}" width="${slot}" height="${base - mt}" data-tip="${esc(tip)}"/>`);
  });

  if (hasRest) {
    const cx = ml + (bins.length + 0.6) * slot + (slot - bw) / 2;
    parts.push(`<path d="${topRounded(cx, y(h.rest), bw, base - y(h.rest))}" fill="${NEUTRAL}"/>`);
    parts.push(`<rect class="hit" x="${cx - 4}" y="${mt}" width="${bw + 8}" height="${base - mt}" data-tip="${esc(`${h.restLabel}\n${h.rest} players`)}"/>`);
    parts.push(`<text x="${cx + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(h.restLabel)}</text>`);
  }

  // x labels
  if (h.type === 'count') {
    bins.forEach((b, k) => parts.push(`<text x="${ml + k * slot + slot / 2}" y="${H - 6}" text-anchor="middle">${esc(b.label)}</text>`));
  } else {
    const every = h.cap > 360 ? 120 : 60;
    // The last tick would sit on the "Never" bar's label, so stop one short when that bar is drawn.
    for (let s = 0; s <= h.cap - (hasRest ? every : 0); s += every) parts.push(`<text x="${xOf(s)}" y="${H - 6}" text-anchor="middle">${mmss(s)}</text>`);
  }

  // limit marker
  if (h.limit != null) {
    const lx = h.type === 'count' ? ml + (h.limit + 1) * slot : xOf(h.limit);
    parts.push(`<line x1="${lx}" x2="${lx}" y1="${mt - 4}" y2="${base}" stroke="var(--fg-1)" stroke-width="1" stroke-dasharray="3 2"/>`);
    const label = h.type === 'count' ? `≤ ${h.limit}` : mmss(h.limit);
    parts.push(`<text class="lbl2" x="${lx + 4}" y="${mt - 4}">${label}</text>`);
  }

  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${parts.join('')}</svg>`);
}

/** One whole split in two: found / not found, passed / not passed. */
export function shareBar(h) {
  const total = h.parts.reduce((s, p) => s + p.v, 0) || 1;
  const W = 368, H = 58, top = 18, bh = 28;
  const parts = [];
  let x = 0;
  h.parts.forEach((p, k) => {
    const w = (p.v / total) * W;
    if (w <= 0) return;
    const gap = k > 0 ? 2 : 0;
    parts.push(`<rect x="${x + gap}" y="${top}" width="${Math.max(0, w - gap)}" height="${bh}" rx="3" fill="${k === 0 ? ACCENT : NEUTRAL}" data-tip="${esc(`${p.label}\n${p.v} players, ${pct(p.v / total)}`)}"/>`);
    const label = `${p.label} ${pct(p.v / total)}`;
    if (w > label.length * 8 + 16) parts.push(`<text x="${x + gap + 8}" y="${top + 18}" style="fill:#fff;font-size:12px">${esc(label)}</text>`);
    x += w;
  });
  if (h.band) {
    const a = (h.band[0] / 100) * W;
    const b = (Math.min(100, h.band[1]) / 100) * W;
    parts.push(`<path d="M${a},${top - 4}V${top - 9}H${b}V${top - 4}" fill="none" stroke="var(--fg-2)" stroke-width="1"/>`);
    parts.push(`<text class="lbl2" x="${a}" y="${top - 12}">Target ${h.band[0]}${h.band[1] >= 100 ? '% or more' : `–${h.band[1]}%`}</text>`);
  }
  return raw(`<svg class="chart" viewBox="0 -4 ${W} ${H}" role="img">${parts.join('')}</svg>`);
}

/** Horizontal bars for a single measure across a few labelled rows. */
export function hbars(rows, fmt = (v) => pct(v, 1)) {
  const max = Math.max(0.0001, ...rows.map((r) => r.v ?? 0)) * 1.25;
  return html`<div>${rows.map((r) => html`
    <div class="funnel-row" style="grid-template-columns:96px minmax(0,1fr) 56px" data-tip="${r.tip || ''}">
      <div class="name">${r.label}</div>
      <div class="track"><div class="fill" style="width:${((r.v ?? 0) / max) * 100}%;background:${ACCENT}"></div></div>
      <div class="vals">${r.v == null ? '—' : fmt(r.v)}</div>
    </div>`)}</div>`;
}

export function funnelChart(f) {
  const n = f.n || 1;
  return html`<div>${f.rows.map((r, k) => {
    const prev = k ? f.rows[k - 1].v : r.v;
    const drop = prev - r.v;
    const tip = `${r.id === 'END' ? 'Completed' : `${r.id} ${r.name}`}\n${r.v} reached, ${pct(r.v / n)}${k ? `\n${drop} fewer than the level before` : ''}`;
    return html`<div class="funnel-row" data-tip="${tip}">
      <div class="name">${r.id === 'END' ? '' : html`<span class="mono">${r.id}</span>`}${r.name}</div>
      <div class="track"><div class="fill" style="width:${(r.v / n) * 100}%;background:${ACCENT}"></div></div>
      <div class="vals">${r.v} <span>· ${pct(r.v / n)}</span></div>
    </div>`;
  })}</div>`;
}

const KIND_NOUN = { death: 'deaths', exit: 'exits', idle: 'idle spots' };

export function heatmap(hm, kind, ov = null) {
  const { L, bin } = hm;
  const S = 10;
  const W = L.w * S, H = L.h * S;
  const g = [];
  for (const r of L.rects) {
    const x = r.x * S, y = r.y * S, w = r.w * S, h = r.h * S;
    if (r.t === 'solid') g.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--tile)"/><rect x="${x}" y="${y}" width="${w}" height="1.5" fill="var(--tile-hi)"/>`);
    if (r.t === 'fake') g.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--tile-hi)" data-tip="Cracked wall you can walk through"/>`);
    if (r.t === 'water') g.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#16303c"/><rect x="${x}" y="${y}" width="${w}" height="1.5" fill="#2f6f8c"/>`);
    if (r.t === 'spike') {
      let d = '';
      for (let k = 0; k < r.w * 2; k++) { const sx = x + k * (S / 2); d += `M${sx},${y + h}L${sx + S / 4},${y + 2}L${sx + S / 2},${y + h}Z`; }
      g.push(`<path d="${d}" fill="#5a5a61"/>`);
    }
    if (r.t === 'secret') g.push(`<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" fill="none" stroke="#5a5a5a" stroke-dasharray="4 3"/><text x="${x + 6}" y="${y + 14}" style="font-size:10px">Hidden room</text>`);
    if (r.t === 'hint') g.push(`<g data-tip="Hint trigger"><rect x="${x + 1}" y="${y + 1}" width="${S - 2}" height="${S - 2}" transform="rotate(45 ${x + S / 2} ${y + S / 2})" fill="none" stroke="var(--fg-2)"/></g>`);
  }
  g.push(`<circle cx="${L.spawn[0] * S + S / 2}" cy="${L.spawn[1] * S + S / 2}" r="3.5" fill="var(--fg-3)" data-tip="Start"/>`);
  g.push(`<rect x="${L.exit[0] * S}" y="${L.exit[1] * S}" width="${S}" height="${S}" fill="none" stroke="var(--fg-2)" data-tip="Exit"/>`);

  const cells = hm.cells.map((c) => {
    const a = 0.2 + 0.75 * Math.pow(c.v / (hm.max || 1), 0.7);
    const x = c.c * bin * S, y = c.r * bin * S;
    const tip = `${c.v} ${KIND_NOUN[kind]}\nx ${c.c * bin}–${(c.c + 1) * bin}, y ${c.r * bin}–${(c.r + 1) * bin}`;
    return `<rect x="${x + 1}" y="${y + 1}" width="${bin * S - 2}" height="${bin * S - 2}" rx="1.5" fill="rgba(${HEAT},${a.toFixed(3)})" data-tip="${esc(tip)}"/>`;
  });
  const marks = [];
  if (ov) {
    for (const seg of ov.segs) {
      if (seg.length < 2) continue;
      marks.push(`<polyline points="${seg.map(([x, y]) => `${x * S},${(y - 0.6) * S}`).join(' ')}" fill="none" stroke="var(--fg-1)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" opacity=".75"/>`);
    }
    for (const d of ov.deaths) {
      const x = d.x * S, y = (d.y - 0.6) * S;
      marks.push(`<g data-tip="${esc(`Death ${mmss(d.t)}\n${d.cause}`)}"><circle cx="${x}" cy="${y}" r="6" fill="transparent"/><path d="M${x - 3.5},${y - 3.5}L${x + 3.5},${y + 3.5}M${x + 3.5},${y - 3.5}L${x - 3.5},${y + 3.5}" stroke="#fff" stroke-width="1.6"/></g>`);
    }
    if (ov.segs.length) marks.push('<circle id="replay-dot" r="5.5" fill="#fff" stroke="#000" stroke-width="1.5" style="display:none"/>');
    if (ov.exit) {
      const x = ov.exit.x * S, y = (ov.exit.y - 0.6) * S;
      marks.push(`<circle cx="${x}" cy="${y}" r="4.5" fill="none" stroke="#fff" stroke-width="1.6" data-tip="${esc(`Left ${mmss(ov.exit.t)}`)}"/>`);
    }
  }
  return raw(`<svg class="chart heat" viewBox="0 0 ${W} ${H}" role="img">${g.join('')}${cells.join('')}${marks.join('')}</svg>`);
}

export function heatRamp(max) {
  return html`<span class="ramp">1<span class="bar" style="background:linear-gradient(90deg, rgba(${HEAT},.2), rgba(${HEAT},.95))"></span>${max}</span>`;
}

/**
 * Actual against target for one intent, as a bullet bar: the fill is the actual value, the tick the
 * target, the shaded band a target range. Deaths are drawn on a 0–2× scale where less is better.
 */
export function bullet(e) {
  if (!e || e.missing.length || !e.n) return '';
  const i = e.intent;
  let fill;
  let tick = null;
  let band = null;
  if (i.kind === 'max_deaths') {
    const cap = Math.max(i.max * 2, e.median, 1);
    fill = e.median / cap;
    tick = i.max / cap;
  } else if (i.kind === 'discover_secret') {
    fill = e.rate;
    band = [i.min / 100, i.max / 100];
  } else {
    fill = e.rate;
    tick = i.target / 100;
  }
  const at = (v) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`;
  return html`<span class="bullet ${e.status}">${band ? html`<i class="band" style="left:${at(band[0])};width:${at(band[1] - band[0])}"></i>` : ''}<i class="fill" style="width:${at(fill)}"></i>${tick != null ? html`<i class="tick" style="left:${at(tick)}"></i>` : ''}</span>`;
}

/** A small trend line across rounds; the last point is the round being read. */
export function spark(values, { w = 64, h = 24 } = {}) {
  const pts = values.map((v, k) => [k, v]).filter(([, v]) => v != null && Number.isFinite(v));
  if (pts.length < 2) return '';
  const vs = pts.map(([, v]) => v);
  const lo = Math.min(...vs);
  const span = Math.max(...vs) - lo || 1;
  const xy = pts.map(([k, v]) => [2 + (k / (values.length - 1)) * (w - 4), h - 3 - ((v - lo) / span) * (h - 6)]);
  const d = xy.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const [lx, ly] = xy[xy.length - 1];
  return raw(`<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="var(--fg-4)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.25" fill="var(--accent)"/></svg>`);
}
