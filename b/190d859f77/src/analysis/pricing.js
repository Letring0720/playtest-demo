// Per-round price by valid sessions (a session longer than 3 minutes).
export const TIERS = [
  { from: 0, price: 0 },
  { from: 30, price: 190 },
  { from: 200, price: 490 },
];

export function roundPrice(valid) {
  let p = 0;
  for (const t of TIERS) if (valid >= t.from) p = t.price;
  return p;
}

export function nextTier(valid) {
  return TIERS.find((t) => t.from > valid) || null;
}
