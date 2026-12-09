export function mmss(sec) {
  if (sec == null || !Number.isFinite(sec)) return '—';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Human duration for intent sentences: 90 → "90 s", 180 → "3 min", 150 → "2 min 30 s". */
export function dur(sec) {
  if (sec < 60) return `${sec} s`;
  if (sec % 60 === 0) return `${sec / 60} min`;
  return `${Math.floor(sec / 60)} min ${sec % 60} s`;
}

export function durRange(a, b) {
  if (a % 60 === 0 && b % 60 === 0) return `${a / 60}–${b / 60} min`;
  return `${dur(a)}–${dur(b)}`;
}

export const pct = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : `${(x * 100).toFixed(d)}%`);
export const int = (n) => Number(n).toLocaleString('en-US');
export const ntd = (n) => (n === 0 ? 'Free' : `NT$${int(n)}`);

export function median(arr) {
  if (!arr.length) return null;
  const a = [...arr].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** Signed difference in percentage points, e.g. +12 or −4. */
export function pp(delta) {
  const v = Math.round(delta * 100);
  if (v === 0) return '±0';
  return `${v > 0 ? '+' : '−'}${Math.abs(v)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDate(iso) {
  const [, m, d] = iso.split('-');
  return `${MONTHS[Number(m) - 1]} ${Number(d)}`;
}
