export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normal(rnd) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rnd();
  while (v === 0) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Log-normal with the given median and log-space sigma. */
export const lognormal = (rnd, median, sigma) => median * Math.exp(sigma * normal(rnd));

export function poisson(rnd, lambda) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do { k++; p *= rnd(); } while (p > L);
  return k - 1;
}

export const uniform = (rnd, a, b) => a + (b - a) * rnd();
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function weighted(rnd, items) {
  const total = items.reduce((s, it) => s + (it.w ?? 1), 0);
  let r = rnd() * total;
  for (const it of items) {
    r -= it.w ?? 1;
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}
