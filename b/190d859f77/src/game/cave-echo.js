// Cave Echo — a small playable build for the lobby. Uses the same level geometry the
// report draws, and reports through the recorder exactly as the Godot plugin would.
// Builds differ per BUILD_CONFIG (v0.4.2 shows the wall-grab hint after 3 deaths, v0.4.3 at the shaft).
import { LEVELS, BUILD_CONFIG } from '../data/project.js';

const SHAFT = { x: 14, y: 14, w: 6, h: 6 }; // L2 HintTrigger area
const TILE = 32;
const VIEW_W = 960;
const VIEW_H = 540;
const STEP = 1 / 120;

const P = {
  w: 0.7, h: 1.2,
  run: 7, accelGround: 90, accelAir: 55,
  gravity: 62, maxFall: 20, jump: 21.5,
  climb: 5, wallJumpX: 9, wallJumpY: 19,
  dashSpeed: 24, dashTime: 0.2,
  coyote: 0.08, buffer: 0.1,
};

// Abilities unlock as the levels teach them.
const ABILITIES = {
  L1: {},
  L2: { grab: true },
  L3: { grab: true, dash: true },
  L4: { grab: true, dash: true },
  L5: { grab: true, dash: true },
};

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyZ: 'jump', KeyX: 'dash', KeyC: 'grab', ShiftLeft: 'grab', ShiftRight: 'grab',
};

// Tutorial text on the wall; on touch screens it names the on-screen buttons instead of keys.
const TOUCH_SIGNS = {
  L1: [{ x: 1.5, y: 10, text: '←  →  move     Jump' }],
  L3: [{ x: 8.5, y: 9, text: 'Dash  across the river' }],
};
const SIGNS = {
  L1: [{ x: 1.5, y: 10, text: '← →  move     Z / Space  jump' }],
  L3: [{ x: 8.5, y: 9, text: 'X  dash across the river' }],
};

const C = {
  void: '#0e1114', room: '#14181c', solid: '#262c33', edge: '#38414b', crack: '#1a1e23',
  spike: '#8b929a', water: '#13303e', waterTop: '#2b5d78', exit: '#e8b04a', player: '#e8b04a',
  eye: '#1a1408', text: '#7d8791', sign: '#4c5560', orb: '#9fd3ff',
};

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createGame(canvas, rec, { build, tunables = {}, onComplete, touch = false } = {}) {
  const signs = touch ? TOUCH_SIGNS : SIGNS;
  // Light leaking through the cracked wall in L4 (tunable crack_glow, 0 = none).
  const crackGlow = Math.max(0, Math.min(1, Number(tunables.crack_glow ?? 0)));
  let glowT = 0;
  const cfg = BUILD_CONFIG[build] || { deathsBeforeHint: 3 };
  const ctx = canvas.getContext('2d');
  const keys = {};
  let pressed = {};
  const p = { x: 0, y: 0, vx: 0, vy: 0, onGround: false, face: 1, grab: false, dashT: 0, dashDir: 1, canDash: true, coyote: 0, buffer: 0, lock: 0, grabLock: 0, mantle: 0, mantleDir: 1 };
  const cam = { x: 0, y: 0 };
  const learned = { grab: false };
  let li = 0;
  let L;
  let solids = [];
  let hazards = [];
  let fakes = [];
  let secretR = null;
  let exitR = null;
  let deaths = 0;
  let dead = 0;
  let hint = null;
  let hintShown = false;
  let secretFound = false;
  let notice = null;
  let trans = null;
  let ended = false;
  let particles = [];
  let dust = []; // landing, jump and dash puffs (art only)
  let deco = null;
  let landT = 0;
  let blinkT = 2;
  const motes = Array.from({ length: 34 }, (_, k) => ({ x: ((k * 7919) % 960), y: ((k * 104729) % 540), s: 1 + (k % 3), ph: k * 0.7 }));
  let ghosts = [];
  let raf = 0;
  let last = 0;
  let acc = 0;
  let scale = 1;
  let ro = null;

  const box = () => ({ x: p.x, y: p.y, w: P.w, h: P.h });
  const feet = () => ({ x: p.x + P.w / 2, y: p.y + P.h });
  const hitSolid = (r) => solids.find((s) => overlap(r, s)) || null;
  const wallAt = (dir, top, bottom) => !!hitSolid({ x: dir < 0 ? p.x - 0.05 : p.x + P.w, y: p.y + top, w: 0.05, h: bottom - top });

  function spawn() {
    Object.assign(p, { x: L.spawn[0] + 0.5 - P.w / 2, y: L.spawn[1] + 1 - P.h, vx: 0, vy: 0, grab: false, dashT: 0, canDash: true, face: 1, lock: 0, grabLock: 0, mantle: 0 });
  }

  function loadLevel(i) {
    li = i;
    L = LEVELS[i];
    solids = L.rects.filter((r) => r.t === 'solid');
    hazards = L.rects.filter((r) => r.t === 'spike' || r.t === 'water');
    fakes = L.rects.filter((r) => r.t === 'fake');
    secretR = L.rects.find((r) => r.t === 'secret') || null;
    exitR = { x: L.exit[0], y: L.exit[1], w: 1, h: 1 };
    deaths = 0;
    hint = null;
    hintShown = false;
    secretFound = false;
    spawn();
    rec.level_start(L.id);
    if (L.id === 'L3') rec.event('hint_shown', { hint: 'dash' });
    snapCamera();
    deco = null;
  }

  function moveX(dx) {
    p.x = clamp(p.x + dx, 0, L.w - P.w);
    for (const s of solids) {
      if (!overlap(box(), s)) continue;
      p.x = dx > 0 ? s.x - P.w : s.x + s.w;
      p.vx = 0;
    }
  }

  function moveY(dy) {
    p.y += dy;
    p.onGround = false;
    for (const s of solids) {
      if (!overlap(box(), s)) continue;
      if (dy > 0) { p.y = s.y - P.h; p.onGround = true; } else { p.y = s.y + s.h; }
      p.vy = 0;
    }
  }

  function puff(n, life, vx0 = 0) {
    const f = feet();
    for (let k = 0; k < n; k++) {
      const a = (k / Math.max(1, n - 1) - 0.5) * 2.4;
      dust.push({ x: f.x + (k - n / 2) * 0.12, y: f.y - 0.1, vx: Math.sin(a) * 2.2 + vx0 * 0.2, vy: -0.6 - (k % 2) * 0.5, life, max: life });
    }
  }

  function die(cause) {
    const f = feet();
    rec.death(f.x, f.y, cause);
    deaths++;
    dead = 0.55;
    p.grab = false;
    particles = Array.from({ length: 12 }, (_, k) => {
      const a = (k / 12) * Math.PI * 2;
      return { x: f.x, y: f.y - 0.6, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6 - 3, life: 0.5 };
    });
    if (L.id === 'L2' && cfg.deathsBeforeHint > 0 && deaths >= cfg.deathsBeforeHint) showGrabHint();
  }

  function showGrabHint() {
    if (learned.grab || hintShown) return;
    hintShown = true;
    hint = { text: touch ? 'Hold Grab against the wall, ↑ to climb' : 'Hold C against the wall to grab, ↑ to climb', a: 0, out: false };
    rec.event('hint_shown', { hint: 'wall_grab' });
  }

  function finishLevel() {
    if (trans || ended) return;
    rec.level_end(L.id, { deaths });
    if (li === LEVELS.length - 1) {
      ended = true;
      onComplete?.();
      return;
    }
    trans = { t: 0.5, dur: 0.5 };
  }

  function step(dt) {
    if (ended) return;
    if (trans) {
      trans.t -= dt;
      if (trans.t <= 0) { trans = null; loadLevel(li + 1); }
      return;
    }
    if (dead > 0) {
      dead -= dt;
      if (dead <= 0) spawn();
      return;
    }
    const ab = ABILITIES[L.id];
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir) p.face = dir;
    p.buffer = pressed.jump ? P.buffer : Math.max(0, p.buffer - dt);
    p.coyote = p.onGround ? P.coyote : Math.max(0, p.coyote - dt);
    p.lock = Math.max(0, p.lock - dt);
    p.grabLock = Math.max(0, p.grabLock - dt);

    const wd = wallAt(p.face, 0.2, P.h - 0.2) ? p.face : wallAt(-p.face, 0.2, P.h - 0.2) ? -p.face : 0;
    p.grab = !!(ab.grab && keys.grab && wd && p.grabLock <= 0 && p.dashT <= 0);
    if (p.grab) {
      if (!learned.grab) {
        learned.grab = true;
        rec.first_use('wall_grab');
        if (hint) hint.out = true;
      }
      p.canDash = true;
      p.vx = 0;
      p.vy = keys.up ? -P.climb : keys.down ? P.climb : 0;
      if (keys.up && !wallAt(wd, 0, 0.35)) {
        // Climb over the top edge.
        p.vy = -14;
        p.mantle = 0.22;
        p.mantleDir = wd;
        p.grab = false;
        p.grabLock = 0.3;
      } else if (p.buffer > 0) {
        p.buffer = 0;
        p.grab = false;
        p.grabLock = 0.15;
        p.lock = 0.15;
        p.vx = -wd * P.wallJumpX;
        p.vy = -P.wallJumpY;
        p.face = -wd;
      }
    }

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vy = 0;
      p.vx = p.dashDir * P.dashSpeed;
      if (p.dashT <= 0) p.vx = p.dashDir * P.run;
    } else if (!p.grab) {
      const a = (p.onGround ? P.accelGround : P.accelAir) * (p.lock > 0 ? 0.2 : 1) * dt;
      p.vx += clamp(dir * P.run - p.vx, -a, a);
      if (p.mantle > 0) {
        p.mantle -= dt;
        p.vx = p.mantleDir * 5;
      }
      const g = p.vy < 0 && !keys.jump && !(p.mantle > 0) ? P.gravity * 2.2 : P.gravity;
      p.vy = Math.min(P.maxFall, p.vy + g * dt);
      if (p.buffer > 0 && p.coyote > 0) {
        p.vy = -P.jump;
        p.buffer = 0;
        p.coyote = 0;
        rec.first_use('jump');
        puff(3, 0.25);
      }
      if (pressed.dash && ab.dash && p.canDash) {
        p.dashT = P.dashTime;
        p.dashDir = dir || p.face;
        p.canDash = false;
        rec.first_use('dash');
        puff(5, 0.3, -p.dashDir * 5);
      }
    }

    const fallV = p.vy;
    const wasGround = p.onGround;
    moveX(p.vx * dt);
    moveY(p.vy * dt);
    if (p.onGround && !wasGround && fallV > 9) { landT = 0.12; puff(6, 0.35); }
    if (p.onGround) p.canDash = true;
    if (p.dashT > 0) ghosts.push({ x: p.x, y: p.y, life: 0.18 });

    const hb = { x: p.x + 0.1, y: p.y + 0.1, w: P.w - 0.2, h: P.h - 0.1 };
    for (const h of hazards) {
      const r = h.t === 'spike' ? { x: h.x + 0.1, y: h.y + 0.35, w: h.w - 0.2, h: h.h - 0.35 } : h;
      if (overlap(hb, r)) return die(h.t === 'water' ? 'water' : L.id === 'L4' ? 'stalactite' : 'spike');
    }
    if (p.y > L.h + 1) return die('fall');
    if (L.id === 'L2' && cfg.deathsBeforeHint === 0 && overlap(box(), SHAFT)) showGrabHint();
    if (secretR && !secretFound && overlap(box(), secretR)) {
      secretFound = true;
      rec.event('secret_enter', { area: 'CrackedWall', ...feet() });
      notice = { text: 'Hidden room found', t: 2.4 };
    }
    if (overlap(box(), exitR)) finishLevel();
  }

  // ---------- camera & effects ----------
  function camTarget() {
    const vw = VIEW_W / TILE;
    const vh = VIEW_H / TILE;
    const f = feet();
    const tx = L.w <= vw ? (L.w - vw) / 2 : clamp(f.x - vw / 2, 0, L.w - vw);
    const ty = L.h <= vh ? (L.h - vh) / 2 : clamp(f.y - 1 - vh / 2, 0, L.h - vh);
    return { tx, ty };
  }
  function snapCamera() { const { tx, ty } = camTarget(); cam.x = tx; cam.y = ty; }
  function updateFx(dt) {
    const { tx, ty } = camTarget();
    const k = Math.min(1, dt * 8);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 30 * dt; q.life -= dt; }
    particles = particles.filter((q) => q.life > 0);
    for (const g of ghosts) g.life -= dt;
    ghosts = ghosts.filter((g) => g.life > 0);
    if (hint) {
      hint.a = hint.out ? Math.max(0, hint.a - dt * 1.2) : Math.min(1, hint.a + dt * 3);
      if (hint.out && hint.a <= 0) hint = null;
    }
    if (notice) { notice.t -= dt; if (notice.t <= 0) notice = null; }
    glowT += dt;
    landT = Math.max(0, landT - dt);
    blinkT -= dt;
    if (blinkT < 0) blinkT = 2.5 + ((glowT * 997) % 2);
    for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy -= 1.5 * dt; d.life -= dt; }
    dust = dust.filter((d) => d.life > 0);
  }

  // ---------- drawing ----------
  // Art only: nothing below changes gameplay or what the recorder sees. Decoration is placed with a
  // fixed hash per level, so it never flickers and the sample data's random draws are untouched.
  const X = (v) => (v - cam.x) * TILE;
  const Y = (v) => (v - cam.y) * TILE;
  const FONT = 'Inter, "Segoe UI", system-ui, sans-serif';
  const hash = (x, y, s = 0) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 982451653);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  function buildDeco() {
    const lvl = li + 1;
    const layer = (f, n, s) => {
      const span = (L.w - VIEW_W / TILE) * f + VIEW_W / TILE + 4;
      return Array.from({ length: n }, (_, k) => {
        const x = (k / n) * span - 2 + hash(k, lvl, s) * 2;
        return { x, w: 2.5 + hash(k, lvl, s + 1) * 4, h: 2 + hash(k, lvl, s + 2) * (s > 10 ? 5 : 3.5), top: hash(k, lvl, s + 3) < 0.55 };
      });
    };
    const crystals = [];
    const tufts = [];
    solids.forEach((r, k) => {
      if (r.w < 2) return;
      const n = Math.floor(r.w / 6) + (hash(k, lvl, 7) < 0.5 ? 1 : 0);
      for (let j = 0; j < n; j++) {
        const x = r.x + 0.6 + hash(k, j, lvl * 11) * (r.w - 1.2);
        const nearExit = Math.abs(x - L.exit[0]) < 1.5 && Math.abs(r.y - L.exit[1] - 1) < 1.5;
        if (!nearExit && hash(j, k, lvl * 13) < 0.55) crystals.push({ x, y: r.y, s: 0.16 + hash(j, k, 5) * 0.14, ph: hash(k, j, 3) * 6 });
      }
      for (let x = r.x + 0.3; x < r.x + r.w - 0.3; x += 0.9) if (hash(Math.round(x * 10), k, lvl) < 0.28) tufts.push({ x, y: r.y });
    });
    return { far: layer(0.3, 22, 3), mid: layer(0.6, 18, 17), crystals, tufts };
  }

  function rock(r, key, edges = true) {
    const x = X(r.x);
    const y = Y(r.y);
    const w = r.w * TILE;
    const h = r.h * TILE;
    if (x > VIEW_W || y > VIEW_H || x + w < 0 || y + h < 0) return;
    ctx.fillStyle = '#29303a';
    ctx.fillRect(x, y, w, h);
    // Per-tile texture: seams, pebbles and darker patches.
    const x0 = Math.max(Math.floor(r.x), Math.floor(cam.x) - 1);
    const x1 = Math.min(r.x + r.w, cam.x + VIEW_W / TILE + 1);
    const y0 = Math.max(Math.floor(r.y), Math.floor(cam.y) - 1);
    const y1 = Math.min(r.y + r.h, cam.y + VIEW_H / TILE + 1);
    for (let ty = y0; ty < y1; ty++) {
      for (let tx = x0; tx < x1; tx++) {
        const v = hash(tx, ty, key);
        const sx = X(tx);
        const sy = Y(ty);
        if (v < 0.22) { ctx.fillStyle = '#242a33'; ctx.fillRect(sx + 3, sy + 5, TILE * 0.55, TILE * 0.4); }
        if (v > 0.8) { ctx.fillStyle = '#323a45'; ctx.fillRect(sx + v * 18, sy + 8 + v * 10, 4, 3); }
        if (v > 0.45 && v < 0.52) {
          ctx.strokeStyle = '#1e242b';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sx + 6, sy + 10);
          ctx.lineTo(sx + 14, sy + 18);
          ctx.lineTo(sx + 11, sy + 26);
          ctx.stroke();
        }
      }
    }
    if (!edges) return; // the hidden room must not show a seam
    ctx.fillStyle = '#1c2128';
    ctx.fillRect(x, y + h - 4, w, 4);
    ctx.fillStyle = '#556373';
    ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = '#3a4450';
    ctx.fillRect(x, y + 2, w, 3);
  }

  function drawBackdrop() {
    ctx.fillStyle = '#0b0e11';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const room = { x: X(0), y: Y(0), w: L.w * TILE, h: L.h * TILE };
    ctx.fillStyle = '#12161b';
    ctx.fillRect(room.x, room.y, room.w, room.h);
    const band = (shapes, f, color) => {
      ctx.fillStyle = color;
      for (const s of shapes) {
        const sx = (s.x - cam.x * f) * TILE;
        if (sx > VIEW_W + 200 || sx + s.w * TILE < -200) continue;
        ctx.beginPath();
        if (s.top) {
          const y0 = room.y - 4;
          ctx.moveTo(sx, y0);
          ctx.lineTo(sx + s.w * TILE, y0);
          ctx.lineTo(sx + s.w * TILE * 0.62, y0 + s.h * TILE);
          ctx.lineTo(sx + s.w * TILE * 0.38, y0 + s.h * TILE * 0.7);
        } else {
          const y0 = room.y + room.h + 4;
          ctx.moveTo(sx - 10, y0);
          ctx.lineTo(sx + s.w * TILE * 0.3, y0 - s.h * TILE);
          ctx.lineTo(sx + s.w * TILE * 0.7, y0 - s.h * TILE * 0.82);
          ctx.lineTo(sx + s.w * TILE + 10, y0);
        }
        ctx.fill();
      }
    };
    band(deco.far, 0.3, '#161b21');
    band(deco.mid, 0.6, '#1a2027');
    // Floating dust.
    ctx.fillStyle = 'rgba(232,176,74,0.22)';
    for (const m of motes) {
      const mx = (((m.x - cam.x * 0.8 * TILE) % VIEW_W) + VIEW_W) % VIEW_W;
      const my = (((m.y - cam.y * 0.8 * TILE) % VIEW_H) + VIEW_H) % VIEW_H;
      ctx.globalAlpha = 0.4 + 0.6 * Math.sin(glowT * 0.8 + m.ph) ** 2;
      ctx.fillRect(mx, my, m.s, m.s);
    }
    ctx.globalAlpha = 1;
  }

  function drawSigns() {
    ctx.font = `600 15px ${FONT}`;
    ctx.textBaseline = 'middle';
    for (const s of signs[L.id] || []) {
      // Chalked on the wall: keys get a drawn cap, words stay plain.
      let x = X(s.x);
      const y = Y(s.y);
      for (const part of s.text.split(/(\s{2,})/)) {
        if (/^\s+$/.test(part)) { x += 18; continue; }
        for (const tok of part.split(' ')) {
          const isKey = /^(←|→|Z|X|C|Space|\/|↑|Jump|Dash|Grab)$/.test(tok);
          const tw = ctx.measureText(tok).width;
          const cap = isKey && tok !== '/';
          if (cap) {
            ctx.strokeStyle = '#4d5866';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(x, y - 12, tw + 12, 24, 4);
            ctx.stroke();
            ctx.fillStyle = '#9aa6b3';
          } else {
            ctx.fillStyle = '#6f7b88';
          }
          ctx.fillText(tok, cap ? x + 6 : x, y + 1);
          x += tw + (cap ? 12 + 6 : 8);
        }
      }
    }
  }

  function drawWater(r) {
    const x = X(r.x);
    const y = Y(r.y);
    const w = r.w * TILE;
    const h = r.h * TILE;
    ctx.fillStyle = '#0f2c3a';
    ctx.fillRect(x, y + 4, w, h - 4);
    ctx.fillStyle = '#123544';
    ctx.fillRect(x, y + 14, w, h * 0.35);
    ctx.fillStyle = '#2b6886';
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    for (let k = 0; k <= w; k += 8) ctx.lineTo(x + k, y + 4 + Math.sin(glowT * 2.4 + (r.x * TILE + k) * 0.06) * 2.2);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#6fb4d6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let k = 0; k <= w; k += 8) {
      const yy = y + 4 + Math.sin(glowT * 2.4 + (r.x * TILE + k) * 0.06) * 2.2;
      if (k) ctx.lineTo(x + k, yy); else ctx.moveTo(x, yy);
    }
    ctx.stroke();
  }

  function drawSpikes(r) {
    for (let k = 0; k < r.w * 2; k++) {
      const sx = X(r.x + k * 0.5);
      const by = Y(r.y + r.h);
      const ty = Y(r.y + 0.25);
      ctx.fillStyle = '#b4bcc5';
      ctx.beginPath();
      ctx.moveTo(sx + 1, by);
      ctx.lineTo(sx + TILE / 4, ty);
      ctx.lineTo(sx + TILE / 4, by);
      ctx.fill();
      ctx.fillStyle = '#6b737d';
      ctx.beginPath();
      ctx.moveTo(sx + TILE / 4, ty);
      ctx.lineTo(sx + TILE / 2 - 1, by);
      ctx.lineTo(sx + TILE / 4, by);
      ctx.fill();
    }
    ctx.fillStyle = '#3c444e';
    ctx.fillRect(X(r.x), Y(r.y + r.h) - 3, r.w * TILE, 3);
  }

  function glow(x, y, r, rgb, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function drawCrystals() {
    for (const c of deco.crystals) {
      const x = X(c.x);
      const y = Y(c.y);
      if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) continue;
      const s = c.s * TILE;
      glow(x, y - s, s * 4.5, '232,176,74', 0.13 + 0.05 * Math.sin(glowT * 1.6 + c.ph));
      ctx.fillStyle = '#f2c66b';
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x - s * 0.35, y - s * 2.8);
      ctx.lineTo(x + s * 0.15, y);
      ctx.fill();
      ctx.fillStyle = '#c98f2e';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + s * 0.65, y - s * 1.9);
      ctx.lineTo(x + s * 1.2, y);
      ctx.fill();
    }
    ctx.fillStyle = '#3f5a46';
    for (const t of deco.tufts) {
      const x = X(t.x);
      const y = Y(t.y);
      if (x < -10 || x > VIEW_W + 10) continue;
      ctx.fillRect(x, y - 3, 2, 3);
      ctx.fillRect(x + 3, y - 5, 2, 5);
      ctx.fillRect(x + 6, y - 2, 2, 2);
    }
  }

  function drawExit() {
    const x = X(exitR.x);
    const y = Y(exitR.y - 1);
    glow(x + TILE / 2, y + TILE, TILE * 2.6, '232,176,74', 0.2);
    ctx.fillStyle = '#0a0c0f';
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, TILE - 4, TILE * 2 - 2, [12, 12, 0, 0]);
    ctx.fill();
    ctx.fillStyle = 'rgba(242,198,107,0.16)';
    ctx.fillRect(x + 6, y + 10, TILE - 12, TILE * 2 - 10);
    ctx.strokeStyle = '#e8b04a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, TILE - 4, TILE * 2 - 2, [12, 12, 0, 0]);
    ctx.stroke();
  }

  function drawPlayer() {
    for (const g of ghosts) {
      ctx.fillStyle = `rgba(232,176,74,${((g.life / 0.18) * 0.3).toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(X(g.x), Y(g.y), P.w * TILE, P.h * TILE, 4);
      ctx.fill();
    }
    if (dead > 0) return;
    const w = P.w * TILE;
    const h = P.h * TILE;
    // Squash on landing, stretch in fast vertical motion.
    const stretch = p.grab ? 0 : clamp(Math.abs(p.vy) / 40, 0, 0.12);
    const squash = landT > 0 ? (landT / 0.12) * 0.16 : 0;
    const sy = 1 + stretch - squash;
    const sx = 1 - stretch * 0.6 + squash;
    const cx = X(p.x) + w / 2;
    const by = Y(p.y) + h;
    const pw = w * sx;
    const ph = h * sy;
    const px = cx - pw / 2;
    const py = by - ph;
    glow(cx, py + ph * 0.3, TILE * 3.2, '232,176,74', 0.1);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    if (p.onGround) { ctx.beginPath(); ctx.ellipse(cx, by + 1, pw * 0.6, 3, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#e8b04a';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 5);
    ctx.fill();
    ctx.fillStyle = '#b97d22';
    ctx.beginPath();
    ctx.roundRect(px, py + ph * 0.72, pw, ph * 0.28, [0, 0, 5, 5]);
    ctx.fill();
    ctx.fillStyle = '#f4cd7c';
    ctx.fillRect(px + 3, py + 3, 3, ph * 0.5);
    // Headlamp and eye on the side the player faces.
    const front = p.face > 0 ? px + pw - 7 : px + 3;
    const blink = blinkT < 0.12;
    ctx.fillStyle = '#1a1408';
    ctx.fillRect(front, py + 11, 4, blink ? 1.5 : 5);
    ctx.fillStyle = '#fff4d6';
    ctx.fillRect(p.face > 0 ? px + pw - 4 : px, py + 4, 4, 3);
    glow(p.face > 0 ? px + pw + 10 : px - 10, py + 6, 18, '255,244,214', 0.12);
    if (p.grab) {
      ctx.fillStyle = '#e8b04a';
      const hx = p.face > 0 ? px + pw - 1 : px - 4;
      ctx.beginPath();
      ctx.roundRect(hx, py + 12, 5, 9, 2);
      ctx.fill();
    }
  }

  function drawHud() {
    ctx.font = `600 13px ${FONT}`;
    ctx.textBaseline = 'middle';
    const tag = `${L.id}`;
    const name = L.name;
    const tw = ctx.measureText(tag).width;
    ctx.font = `500 13px ${FONT}`;
    const nw = ctx.measureText(name).width;
    ctx.fillStyle = 'rgba(8,10,12,0.72)';
    ctx.beginPath();
    ctx.roundRect(14, 14, tw + nw + 34, 28, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = '#e8b04a';
    ctx.fillText(tag, 26, 28.5);
    ctx.font = `500 13px ${FONT}`;
    ctx.fillStyle = '#c7cdd3';
    ctx.fillText(name, 26 + tw + 10, 28.5);
    if (hint && hint.a > 0) {
      ctx.globalAlpha = hint.a;
      ctx.font = `500 16px ${FONT}`;
      const w = ctx.measureText(hint.text).width + 44;
      const x = (VIEW_W - w) / 2;
      const y = VIEW_H - 72;
      ctx.fillStyle = 'rgba(8,10,12,0.92)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, 44, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,176,74,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#e6e6e6';
      ctx.fillText(hint.text, x + 22, y + 22.5);
      ctx.globalAlpha = 1;
    }
    if (notice) {
      ctx.globalAlpha = Math.min(1, notice.t);
      ctx.font = `600 16px ${FONT}`;
      const w = ctx.measureText(notice.text).width;
      glow(VIEW_W / 2, 30, 140, '159,211,255', 0.12);
      ctx.fillStyle = C.orb;
      ctx.fillText(notice.text, (VIEW_W - w) / 2, 30);
      ctx.globalAlpha = 1;
    }
  }

  function draw() {
    if (!deco) deco = buildDeco();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackdrop();
    drawSigns();
    for (const r of L.rects) if (r.t === 'water') drawWater(r);
    solids.forEach((r, k) => rock(r, k + li * 100));
    fakes.forEach((r, k) => rock(r, 900 + k));
    // The hidden room reads as rock until someone walks in.
    if (secretR && !secretFound) rock(secretR, 950, false);
    if (crackGlow > 0 && !secretFound) {
      for (const r of fakes) {
        const cx = X(r.x + r.w / 2);
        const pulse = 0.75 + 0.25 * Math.sin(glowT * 2.2);
        ctx.fillStyle = `rgba(159,211,255,${(0.10 * crackGlow * pulse).toFixed(3)})`;
        ctx.fillRect(cx - TILE * 1.2, Y(r.y), TILE * 2.4, r.h * TILE);
        ctx.fillStyle = `rgba(159,211,255,${(0.55 * crackGlow * pulse).toFixed(3)})`;
        for (let k = 0; k < r.h; k += 2) ctx.fillRect(cx - 1, Y(r.y + k + 0.4), 2, TILE * 1.1);
      }
    }
    for (const r of fakes) {
      ctx.strokeStyle = C.crack;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let k = 0; k < r.h; k += 2) {
        ctx.moveTo(X(r.x + 0.25), Y(r.y + k + 0.3));
        ctx.lineTo(X(r.x + 0.6), Y(r.y + k + 0.9));
        ctx.lineTo(X(r.x + 0.35), Y(r.y + k + 1.5));
      }
      ctx.stroke();
    }
    for (const r of L.rects) if (r.t === 'spike') drawSpikes(r);
    drawCrystals();
    drawExit();
    // Hidden room reward.
    if (secretR && secretFound) {
      const ox = X(secretR.x + secretR.w / 2);
      const oy = Y(secretR.y + secretR.h - 1) + Math.sin(glowT * 2) * 3;
      glow(ox, oy, 60, '159,211,255', 0.3);
      ctx.fillStyle = C.orb;
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    drawPlayer();
    for (const d of dust) {
      ctx.fillStyle = `rgba(170,182,194,${(d.life / d.max * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(X(d.x), Y(d.y), 2 + (1 - d.life / d.max) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8b04a';
    for (const q of particles) ctx.fillRect(X(q.x) - 2, Y(q.y) - 2, 4, 4);
    // Vignette.
    const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.62);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawHud();
    if (trans) {
      ctx.fillStyle = `rgba(0,0,0,${1 - trans.t / trans.dur})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (ended) {
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  // ---------- loop & input ----------
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      step(STEP);
      pressed = {};
      acc -= STEP;
    }
    updateFx(dt);
    const f = feet();
    rec.frame(dt, f.x, f.y);
    draw();
  }

  function onKey(e) {
    const k = KEYMAP[e.code];
    if (!k || e.target?.closest?.('input, textarea, select')) return;
    e.preventDefault();
    input(k, e.type === 'keydown');
  }
  /** One key or on-screen button going down or up. */
  function input(k, down) {
    if (down && !keys[k]) { pressed[k] = true; rec.input(); }
    keys[k] = down;
  }
  const onBlur = () => { for (const k of Object.keys(keys)) keys[k] = false; };

  function resize() {
    const w = canvas.getBoundingClientRect().width || VIEW_W;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.round((w * dpr * VIEW_H) / VIEW_W);
    scale = canvas.width / VIEW_W;
  }

  return {
    start() {
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
      addEventListener('keydown', onKey);
      addEventListener('keyup', onKey);
      addEventListener('blur', onBlur);
      loadLevel(0);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('blur', onBlur);
      return { completed: ended, level: L?.id, ...feet() };
    },
    get completed() { return ended; },
    input,
    // For automated checks only.
    _debug: {
      p,
      keys,
      get level() { return L?.id; },
      get deaths() { return deaths; },
      press: (k) => { pressed[k] = true; },
      /** Run the simulation without waiting for frames. */
      advance(sec) {
        for (let t = 0; t < sec; t += STEP) {
          step(STEP);
          pressed = {};
          const f = feet();
          rec.frame(STEP, f.x, f.y);
        }
        updateFx(sec);
      },
    },
  };
}
