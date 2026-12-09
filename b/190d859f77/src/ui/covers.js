// Cover art for the lobby: one flat, layered scene per sample game, drawn as SVG (320 × 180).
// Uploaded builds get a seeded generic scene in their palette.
import { raw } from '../lib/dom.js';
import { mulberry32 } from '../lib/rng.js';

const W = 320;
const H = 180;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" ${extra}/>`;
const circ = (cx, cy, r, fill, extra = '') => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" ${extra}/>`;
const poly = (pts, fill, extra = '') => `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="${fill}" ${extra}/>`;
const line = (d, stroke, w = 1, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;

function caveEcho(r) {
  const o = [rect(0, 0, W, H, '#141920')];
  // Far wall: broken rock faces.
  for (let i = 0; i < 9; i++) {
    const x = i * 38 - 12 + r() * 10;
    const w = 46 + r() * 22;
    const h = 70 + r() * 50;
    o.push(`<path d="M${x},${H} L${x + w * 0.12},${H - h} L${x + w * 0.58},${H - h - 8 - r() * 16} L${x + w},${H - h * 0.7} L${x + w},${H}Z" fill="#1b222b"/>`);
  }
  // Daylight falling down the shaft.
  o.push(poly([[226, 0], [262, 0], [304, H], [190, H]], '#e8b04a', 'opacity=".05"'));
  o.push(poly([[236, 0], [252, 0], [278, H], [212, H]], '#e8b04a', 'opacity=".06"'));
  // Ceiling and stalactites.
  o.push(rect(0, 0, W, 12, '#242c37'));
  for (let x = 2; x < W; x += 9 + r() * 14) {
    const w = 6 + r() * 11;
    const h = 8 + r() * (x > 200 && x < 280 ? 10 : 34);
    o.push(poly([[x, 11], [x + w, 11], [x + w * 0.55, 11 + h]], '#242c37'));
  }
  // Ledges with a lit top edge.
  for (const [x, y, w, h] of [[0, 148, 112, 32], [138, 118, 72, 12], [228, 138, 92, 42], [58, 94, 48, 10]]) {
    o.push(rect(x, y, w, h, '#2d3743'), rect(x, y, w, 2.5, '#4a5a6c'), rect(x, y + h - 3, w, 3, '#232b35'));
  }
  o.push(rect(0, 170, W, 10, '#0e1217'));
  // Amber crystals with a soft halo.
  const crystal = (x, y, s) => o.push(
    circ(x, y - s * 1.3, s * 3.4, '#e8b04a', 'opacity=".09"'),
    poly([[x - s, y], [x - s * 0.35, y - s * 2.7], [x + s * 0.15, y]], '#f0c062'),
    poly([[x, y], [x + s * 0.6, y - s * 1.8], [x + s * 1.15, y]], '#c98f2e'),
  );
  crystal(24, 148, 3.4); crystal(270, 138, 2.8); crystal(198, 118, 2.2); crystal(302, 138, 1.9); crystal(92, 94, 1.8);
  // The player on the middle ledge.
  o.push(rect(160, 104, 9, 14, '#e8b04a', 'rx="2"'), rect(165, 108, 2, 2.5, '#141920'), rect(160, 116, 9, 2, '#c98f2e'));
  for (let i = 0; i < 22; i++) o.push(circ(r() * W, 20 + r() * 140, 0.6 + r() * 0.9, '#e8b04a', `opacity="${(0.2 + r() * 0.4).toFixed(2)}"`));
  return o.join('');
}

function tideCourier(r) {
  const o = [rect(0, 0, W, H, '#11323c')];
  for (let y = 14; y < H; y += 13) {
    for (let x = ((y / 13) % 2) * 12 - 6; x < W; x += 24 + r() * 6) o.push(line(`M${x.toFixed(1)},${y} q6,-4 12,0`, '#1c4f5c', 2));
  }
  const isles = [[58, 52, 24], [148, 36, 18], [252, 60, 28], [104, 132, 26], [222, 140, 20]];
  for (const [x, y, s] of isles) {
    o.push(circ(x, y, s + 9, 'none', 'stroke="#2a6a77" stroke-width="1.5" opacity=".7"'), circ(x, y, s + 18, 'none', 'stroke="#2a6a77" stroke-width="1" opacity=".35"'));
  }
  o.push(line('M58,52 Q100,14 148,36 T252,60 Q244,108 222,140 Q160,168 104,132', '#ecebe4', 1.5, 'stroke-dasharray="3 5" opacity=".7"'));
  for (const [x, y, s] of isles) {
    o.push(`<ellipse cx="${x}" cy="${y + 2}" rx="${s}" ry="${(s * 0.7).toFixed(1)}" fill="#d9cda2"/>`);
    o.push(`<ellipse cx="${x - s * 0.08}" cy="${y - s * 0.12}" rx="${(s * 0.72).toFixed(1)}" ry="${(s * 0.46).toFixed(1)}" fill="#3f8a6f"/>`);
    o.push(`<ellipse cx="${x - s * 0.2}" cy="${y - s * 0.26}" rx="${(s * 0.34).toFixed(1)}" ry="${(s * 0.2).toFixed(1)}" fill="#55a184"/>`);
  }
  // The courier's boat on the route, and a letter waiting on the far island.
  o.push(`<path d="M190,48 h20 l-4,6 h-12z" fill="#8a5a3c"/>`, poly([[200, 47], [200, 30], [211, 46]], '#ecebe4'), poly([[198, 47], [198, 35], [191, 46]], '#c9c7bb'));
  o.push(rect(258, 50, 12, 8, '#ecebe4', 'rx="1"'), line('M258.5,50.5 L264,55 L269.5,50.5', '#8a5a3c', 1));
  return o.join('');
}

function nightMarket(r) {
  const o = [rect(0, 0, W, H, '#1a1214')];
  for (let x = -6; x < W; x += 34 + r() * 18) {
    const w = 30 + r() * 22;
    const h = 46 + r() * 56;
    o.push(rect(x, 120 - h, w, h + 40, '#251a1b'));
    for (let wy = 128 - h; wy < 110; wy += 10) for (let wx = x + 5; wx < x + w - 6; wx += 9) if (r() < 0.32) o.push(rect(wx, wy, 4, 5, '#f2a65a', 'opacity=".38"'));
  }
  // Lantern string across the street.
  o.push(line('M0,26 Q80,54 160,30 T320,30', '#4d342c', 1.2));
  for (let k = 1; k < 16; k++) {
    const t = k / 16;
    const seg = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    const [x0, y0, cx, cy, x1, y1] = t < 0.5 ? [0, 26, 80, 54, 160, 30] : [160, 30, 240, 6, 320, 30];
    const x = (1 - seg) ** 2 * x0 + 2 * (1 - seg) * seg * cx + seg ** 2 * x1;
    const y = (1 - seg) ** 2 * y0 + 2 * (1 - seg) * seg * cy + seg ** 2 * y1;
    const c = k % 2 ? '#e2553f' : '#f2a65a';
    o.push(circ(x, y + 6, 7, c, 'opacity=".16"'), rect(x - 3, y + 2, 6, 8, c, 'rx="2.5"'));
  }
  o.push(rect(0, 150, W, 30, '#2a1d1b'));
  for (const sx of [14, 116, 218]) {
    o.push(rect(sx + 2, 84, 3, 40, '#3a2622'), rect(sx + 79, 84, 3, 40, '#3a2622'));
    o.push(rect(sx + 5, 94, 74, 28, '#f2a65a', 'opacity=".15"'));
    for (let k = 0; k < 8; k++) o.push(poly([[sx + k * 10.5, 80], [sx + k * 10.5 + 10.5, 80], [sx + k * 10.5 + 12, 94], [sx + k * 10.5 + 1.5, 94]], k % 2 ? '#f3e4cf' : '#e2553f'));
    for (let k = 0; k < 8; k++) o.push(circ(sx + k * 10.5 + 6.5, 94, 5.2, k % 2 ? '#f3e4cf' : '#e2553f'));
    o.push(rect(sx, 120, 84, 30, '#4a2f29'), rect(sx, 120, 84, 3, '#6b463b'));
    for (let k = 0; k < 5; k++) o.push(circ(sx + 14 + k * 14, 117, 4, k % 2 ? '#e8d6b5' : '#f2a65a'));
    o.push(line(`M${sx + 42},112 q-5,-8 0,-15 q5,-7 0,-14`, '#f3e4cf', 1.4, 'opacity=".35"'));
  }
  // Customers queueing.
  for (const [x, s] of [[62, 1], [74, 0.92], [170, 1.05], [184, 0.9], [268, 1]]) {
    o.push(circ(x, 150 - 26 * s, 5 * s, '#0f0a0b'), rect(x - 7 * s, 150 - 20 * s, 14 * s, 30 * s, '#0f0a0b', 'rx="5"'));
  }
  return o.join('');
}

function rootbound(r) {
  const o = [rect(0, 0, W, 58, '#2b3427'), rect(0, 56, W, 42, '#2a2119'), rect(0, 98, W, 42, '#231b14'), rect(0, 140, W, 40, '#1b1510')];
  for (let i = 0; i < 40; i++) o.push(`<ellipse cx="${(r() * W).toFixed(1)}" cy="${(62 + r() * 116).toFixed(1)}" rx="${(1.5 + r() * 3).toFixed(1)}" ry="${(1 + r() * 1.6).toFixed(1)}" fill="#3a2e22"/>`);
  // Roots: a seeded branching tree; one branch is the run being played.
  const roots = [];
  const tips = [];
  const grow = (x, y, a, len, depth, chosen) => {
    const nx = x + Math.cos(a) * len;
    const ny = Math.min(H - 6, y + Math.sin(a) * len);
    roots.push([x, y, nx, ny, depth, chosen]);
    if (depth === 0) { tips.push([nx, ny, chosen]); return; }
    const spread = 0.35 + r() * 0.35;
    const pick = r() < 0.5;
    grow(nx, ny, a - spread, len * 0.74, depth - 1, chosen && pick);
    grow(nx, ny, a + spread, len * 0.74, depth - 1, chosen && !pick);
  };
  grow(160, 58, Math.PI / 2, 30, 5, true);
  for (const [x, y, nx, ny, d, c] of roots) o.push(line(`M${x.toFixed(1)},${y.toFixed(1)} L${nx.toFixed(1)},${ny.toFixed(1)}`, c ? '#c9d77a' : '#6e5a3c', 0.8 + d * 0.7, c ? '' : 'opacity=".9"'));
  for (const [x, y, nx, ny, d, c] of roots) if (c) o.push(line(`M${x.toFixed(1)},${y.toFixed(1)} L${nx.toFixed(1)},${ny.toFixed(1)}`, '#c9d77a', 4 + d * 1.4, 'opacity=".14"'));
  // Bugs at a few root tips.
  tips.filter((_, k) => k % 7 === 3).forEach(([x, y], k) => {
    const c = k % 2 ? '#d98c5f' : '#a3c45a';
    o.push(line(`M${x - 5},${y - 3} l-3,-2 M${x - 5},${y + 3} l-3,2 M${x + 5},${y - 3} l3,-2 M${x + 5},${y + 3} l3,2`, c, 1));
    o.push(`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="6" ry="4" fill="${c}"/>`, circ(x + 6, y, 2.6, c));
  });
  // The tree above ground.
  o.push(rect(153, 22, 14, 36, '#5b4630'), rect(153, 22, 4, 36, '#6e563b'));
  for (const [x, y, s, c] of [[132, 26, 18, '#4a6536'], [188, 24, 20, '#4a6536'], [160, 14, 22, '#56743f'], [146, 8, 12, '#62844a'], [176, 6, 10, '#62844a']]) o.push(circ(x, y, s, c));
  o.push(rect(0, 56, W, 2, '#3d3222'));
  return o.join('');
}

function lastTrain(r) {
  const o = [rect(0, 0, W, H, '#12141f')];
  for (let i = 0; i < 46; i++) o.push(circ(r() * W, r() * 80, 0.5 + r() * 0.8, '#c9d1ff', `opacity="${(0.25 + r() * 0.5).toFixed(2)}"`));
  o.push(circ(262, 34, 15, '#e8e6d8'), circ(256, 30, 3, '#d4d1c0'), circ(268, 40, 2.2, '#d4d1c0'));
  for (let x = -4; x < W; x += 22 + r() * 16) {
    const w = 18 + r() * 18;
    const h = 30 + r() * 50;
    o.push(rect(x, 128 - h, w, h, '#1b1e2d'));
    if (r() < 0.6) o.push(rect(x + 5, 132 - h, 3, 4, '#9fb4ff', 'opacity=".3"'));
  }
  // Light spilling from the carriage onto the viaduct.
  o.push(rect(24, 126, 272, 8, '#9fb4ff', 'opacity=".08"'));
  o.push(rect(0, 128, W, 8, '#2e3144'), rect(0, 128, W, 2, '#424866'));
  for (let x = 12; x < W; x += 64) o.push(rect(x, 136, 9, 44, '#23263a'));
  o.push(rect(28, 88, 262, 38, '#3a3f5c', 'rx="7"'), rect(28, 88, 262, 6, '#4b5174', 'rx="3"'), rect(28, 118, 262, 4, '#2b2f45'));
  for (let k = 0; k < 7; k++) {
    const x = 42 + k * 34;
    o.push(rect(x, 98, 24, 15, '#9fb4ff', 'rx="2"'));
    if ([0, 2, 3, 5].includes(k)) o.push(circ(x + 9 + (k % 2) * 6, 106, 3.4, '#1d2033'), rect(x + 3 + (k % 2) * 6, 109, 12, 4, '#1d2033', 'rx="2"'));
  }
  o.push(circ(287, 118, 2.6, '#fff2c4'), poly([[289, 116], [W, 104], [W, 132]], '#fff2c4', 'opacity=".1"'));
  return o.join('');
}

function paperKite(r) {
  const o = [rect(0, 0, W, H, '#2a2520'), circ(236, 78, 36, '#e0a15a', 'opacity=".9"'), circ(236, 78, 50, '#e0a15a', 'opacity=".08"')];
  const roofs = (base, fill, n, hmin, hmax) => {
    for (let x = -10; x < W; ) {
      const w = 24 + r() * 30;
      const h = hmin + r() * (hmax - hmin);
      o.push(rect(x, base - h, w, h + 60, fill));
      if (r() < 0.4) o.push(rect(x + w * 0.3, base - h - 9, 10, 9, fill), poly([[x + w * 0.3 - 1, base - h - 9], [x + w * 0.3 + 11, base - h - 9], [x + w * 0.3 + 5, base - h - 15]], fill));
      if (r() < 0.35) o.push(line(`M${(x + w * 0.7).toFixed(1)},${(base - h).toFixed(1)} v-14 M${(x + w * 0.7 - 4).toFixed(1)},${(base - h - 10).toFixed(1)} h8`, fill, 1.4));
      x += w + 2;
    }
  };
  roofs(132, '#3a342b', 0, 10, 46);
  roofs(160, '#4a4233', 0, 6, 34);
  o.push(rect(0, 160, W, 20, '#4a4233'));
  // Power lines with a few pigeons.
  o.push(line('M0,58 Q160,96 320,60', '#17140f', 1.2), line('M0,70 Q160,106 320,74', '#17140f', 1.2));
  for (const t of [0.18, 0.24, 0.62, 0.7]) {
    const x = 320 * t;
    const y = (1 - t) ** 2 * 58 + 2 * (1 - t) * t * 96 + t ** 2 * 60;
    o.push(`<ellipse cx="${x.toFixed(1)}" cy="${(y - 3).toFixed(1)}" rx="4" ry="3" fill="#17140f"/>`, circ(x + 3.5, y - 5.5, 1.8, '#17140f'));
  }
  // The kite and its tail.
  o.push(line('M108,60 Q70,120 34,180', '#e0dfcf', 1, 'opacity=".5"'));
  o.push(poly([[108, 18], [124, 38], [108, 64], [92, 38]], '#e0dfcf'), poly([[108, 18], [92, 38], [108, 38]], '#d5553f'), poly([[108, 38], [124, 38], [108, 64]], '#c9c6b5'));
  o.push(line('M108,18 L108,64 M92,38 L124,38', '#9e9a87', 1));
  o.push(line('M108,64 q8,10 0,18 q-8,10 2,20 q8,10 -2,20', '#e0dfcf', 1, 'opacity=".8"'));
  for (const [x, y] of [[110, 74], [106, 92], [110, 112]]) o.push(poly([[x - 4, y - 3], [x + 4, y + 3], [x + 4, y - 3], [x - 4, y + 3]], '#d5553f'));
  return o.join('');
}

// Uploaded builds: a scene generated in the build's palette. Builds named 3D get a floor in perspective.
function generic(g, r) {
  const { bg, fg, ac } = g.art;
  const o = [rect(0, 0, W, H, bg)];
  for (let i = 0; i < 26; i++) o.push(circ(r() * W, 6 + r() * 70, 0.5 + r() * 0.9, ac, `opacity="${(0.25 + r() * 0.45).toFixed(2)}"`));
  o.push(circ(70 + r() * 180, 34 + r() * 12, 13, ac, 'opacity=".85"'));
  // Far range and nearer hills, flat colour planes in the build's palette.
  const ridge = (base, amp, step, op) => {
    let d = `M0,${H}L0,${base}`;
    for (let x = 0; x <= W + step; x += step) d += `L${x},${(base - r() * amp).toFixed(1)}`;
    o.push(`<path d="${d}L${W},${H}Z" fill="${fg}" opacity="${op}"/>`);
  };
  ridge(96, 34, 26, 0.35);
  ridge(118, 22, 40, 0.6);
  if (/\b3d\b/i.test(g.title)) {
    // A floor in perspective with a few blocks on it.
    const hz = 120;
    o.push(rect(0, hz, W, H - hz, fg));
    for (let k = -8; k <= 8; k++) o.push(line(`M${(160 + k * 10).toFixed(1)},${hz} L${(160 + k * 70).toFixed(1)},${H}`, ac, 0.8, 'opacity=".25"'));
    for (const t of [0.08, 0.2, 0.36, 0.58, 0.86]) o.push(line(`M0,${(hz + t * (H - hz)).toFixed(1)} H${W}`, ac, 0.8, 'opacity=".22"'));
    const cube = (x, y, s, c) => o.push(
      poly([[x, y], [x + s, y - s * 0.5], [x + 2 * s, y], [x + s, y + s * 0.5]], c),
      poly([[x, y], [x + s, y + s * 0.5], [x + s, y + s * 1.5], [x, y + s]], c, 'opacity=".75"'),
      poly([[x + s, y + s * 0.5], [x + 2 * s, y], [x + 2 * s, y + s], [x + s, y + s * 1.5]], c, 'opacity=".55"'),
    );
    cube(70, 118, 16, fg); cube(214, 122, 12, fg); cube(120, 134, 10, ac);
    o.push(rect(164, 112, 10, 16, ac, 'rx="3"'), rect(170, 116, 2, 3, bg));
    return o.join('');
  }
  // Platforms with lit edges, a character and a few pickups.
  o.push(rect(0, 150, W, 30, fg), rect(0, 150, W, 2, ac, 'opacity=".45"'));
  const tops = [];
  for (let x = 18; x < W - 40; ) {
    const w = 34 + r() * 40;
    const y = 82 + r() * 46;
    o.push(rect(x, y, w, 9, fg), rect(x, y, w, 2, ac, 'opacity=".5"'), rect(x + 4, y + 9, w - 8, 3, fg, 'opacity=".55"'));
    tops.push([x, y, w]);
    x += w + 22 + r() * 30;
  }
  for (const [x, y, w] of tops) if (r() < 0.6) o.push(poly([[x + w / 2, y - 14], [x + w / 2 + 4, y - 9], [x + w / 2, y - 4], [x + w / 2 - 4, y - 9]], ac, 'opacity=".9"'));
  const [px, py, pw] = tops[Math.floor(r() * tops.length)];
  o.push(rect(px + pw / 2 - 12, py - 15, 10, 15, ac, 'rx="2.5"'), rect(px + pw / 2 - 6, py - 11, 2, 3, bg));
  return o.join('');
}

const SCENES = { 'cave-echo': caveEcho, 'tide-courier': tideCourier, 'night-market': nightMarket, rootbound, 'last-train': lastTrain, 'paper-kite': paperKite };

export function cover(g) {
  const r = mulberry32(g.art?.seed ?? 1);
  const body = SCENES[g.id] ? SCENES[g.id](r) : generic(g, r);
  return raw(`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${g.title.replace(/[&<>"']/g, '')} cover">${body}</svg>`);
}
