import { html, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { fmtDate, mmss } from '../lib/format.js';
import * as store from '../store.js';
import { thumb } from './lobby.js';
import { createGame } from '../game/cave-echo.js';
import { createRecorder } from '../game/recorder.js';
import { attachBridge } from '../game/bridge.js';
import { findGame, engineLabel } from '../builds.js';
import { openPlay, sendFeedback, lobbyRound, serverInfo, isPlayer } from '../collect.js';

// Cave Echo runs on a canvas in the page; uploaded builds run in an iframe that floats over the
// page's slot (moving an iframe in the DOM would reload it, and the page re-renders often).
// { id, t0, started, completed, wished, up?, game?, rec?, canvas?, frame?, bridge? }
let playing = null;
let timer = null;
let rerender = () => {};

function tick() {
  const el = document.querySelector('[data-elapsed]');
  if (playing && el) el.textContent = mmss((Date.now() - playing.t0) / 1000);
}

// Tablets and phones have no keyboard: on-screen buttons feed the same inputs as the keys.
// `?touch` in the address forces them on, for checking on a desktop.
const TOUCH = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0 || new URLSearchParams(location.search).has('touch');
const PAD = [
  ['dpad', [['left', '←'], ['right', '→'], ['up', '↑']]],
  ['acts', [['grab', 'Grab'], ['dash', 'Dash'], ['jump', 'Jump', 'big']]],
];

/** Built once per play and moved between renders like the canvas, so a held button stays held. */
function touchPad(game) {
  const pad = document.createElement('div');
  pad.className = 'touchpad';
  for (const [cls, buttons] of PAD) {
    const grp = document.createElement('div');
    grp.className = `grp ${cls}`;
    for (const [k, label, size] of buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.k = k;
      b.textContent = label;
      if (size) b.classList.add(size);
      const set = (down) => (ev) => {
        ev.preventDefault();
        if (b.classList.contains('on') === down) return;
        b.classList.toggle('on', down);
        game.input(k, down);
      };
      b.addEventListener('pointerdown', (ev) => {
        set(true)(ev);
        try { b.setPointerCapture(ev.pointerId); } catch { /* no live pointer (synthetic event) */ }
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, set(false));
      b.addEventListener('contextmenu', (ev) => ev.preventDefault());
      grp.appendChild(b);
    }
    pad.appendChild(grp);
  }
  return pad;
}

const buildOf = (g) => (g.upload ? g.build : g.playable ? lobbyRound().build : g.build);

// The server numbers plays itself (R4-P1, R4-P2, ...). This id is only kept when the play never
// reached the server; with serve.py running it is marked L so it cannot clash with the server's.
function nextId(prefix, match) {
  const mark = serverInfo().available ? 'L' : 'P';
  const nums = store.get().liveSessions.filter((s) => !s.src && match(s)).map((s) => Number(s.id.split(`-${mark}`).pop()) || 0);
  return `${prefix}-${mark}${Math.max(0, ...nums) + 1}`;
}

const CONSENT = [
  ['Recorded', 'Where you go in the game, your key rhythm, where you die or leave, frame drops'],
  ['Not recorded', 'Anything you type, your microphone or camera, anything outside the game'],
  ['Who sees it', 'Only this game’s developer. Never sold, no ads.'],
];
const consent = () => ({ agreed: true, version: 1, items: CONSENT.map(([k, v]) => `${k}: ${v}`) });

function placeFrame() {
  if (!playing?.frame) return;
  const slot = document.querySelector('[data-game-mount]');
  if (!slot) { playing.frame.style.display = 'none'; return; }
  const r = slot.getBoundingClientRect();
  Object.assign(playing.frame.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
}

/** Stops the current play and saves what was recorded. `unloading`: the page is closing. */
function finishPlay(unloading = false) {
  const p = playing;
  if (!p) return null;
  playing = null;
  clearInterval(timer);
  let session = null;
  if (p.game) {
    const st = p.game.stop();
    session = p.rec.end({ completed: st.completed, x: st.x, y: st.y });
    p.canvas.remove();
    p.pad?.remove();
  }
  if (p.bridge) {
    session = p.bridge.stop();
    const h = p.bridge.state.hello;
    session.plugin = h ? { engine: h.engine || null, plugin: h.plugin || null, build: h.build || null } : null;
    p.frame.remove();
    removeEventListener('resize', placeFrame);
    document.removeEventListener('scroll', placeFrame, true);
  }
  const up = p.up;
  if (session && up) {
    const completed = !!session.events.find((e) => e.name === 'session_end')?.completed;
    const end = { reason: unloading ? 'pagehide' : 'end', completed, input: session.input, plugin: session.plugin || null };
    if (unloading) up.beacon(end);
    else up.finish(end);
    if (up.id && !up.dead) Object.assign(session, { id: up.id, src: 'pending' });
  }
  const minutes = Math.max(1, Math.round((Date.now() - p.t0) / 60000));
  store.set((s) => {
    if (session) s.liveSessions.push(session);
    s.played[p.id] = { at: new Date().toLocaleDateString('sv'), minutes, sessionId: session?.id ?? null, token: session?.src ? up.token : null };
  });
  return session;
}

addEventListener('hashchange', () => {
  if (playing && !location.hash.startsWith(`#/lobby/${playing.id}`)) finishPlay();
});
addEventListener('pagehide', () => { if (playing) finishPlay(true); });

function consentDialog() {
  return html`<div class="overlay" data-act="close-modal" data-self="1">
    <div class="dialog">
      <div class="dialog-h">Before you play<span class="spacer"></span><button class="btn ghost icon" data-act="close-modal">${icon('x')}</button></div>
      <div class="dialog-b">
        <ul class="list">${CONSENT.map(([k, v]) => html`<li><span class="k">${k}</span><span>${v}</span></li>`)}</ul>
      </div>
      <div class="dialog-f">
        <button class="btn" data-act="close-modal">Cancel</button>
        <button class="btn primary" data-act="play-start">Agree and play</button>
      </div>
    </div>
  </div>`;
}

function feedbackDialog(g) {
  return () => html`<div class="overlay">
    <div class="dialog">
      <div class="dialog-h">Feedback for ${g.studio}</div>
      <div class="dialog-b" style="display:flex;flex-direction:column;gap:12px">
        <label><div style="margin-bottom:6px">${g.ask}</div><textarea class="inp" rows="4" id="fb-text" data-fk="fb-text"></textarea></label>
        <label><div class="muted" style="margin-bottom:6px">Name for the credits</div><input class="inp" id="fb-name" style="width:100%" data-fk="fb-name"></label>
        ${g.keys ? html`<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="fb-draw" data-fk="fb-draw" checked>Enter the draw for a launch key (${g.keys} keys)</label>` : ''}
      </div>
      <div class="dialog-f">
        <button class="btn" data-act="feedback-send" data-id="${g.id}" data-skip="1">Skip</button>
        <button class="btn primary" data-act="feedback-send" data-id="${g.id}">Send</button>
      </div>
    </div>
  </div>`;
}

function startCaveEcho(g) {
  const round = lobbyRound();
  // Each running A/B test puts this player in group A or B; the game reads the value as a tunable.
  const variants = {};
  const tunables = {};
  for (const x of round.experiments) {
    variants[x.id] = Math.random() < 0.5 ? 'a' : 'b';
    tunables[x.tunable] = Number(variants[x.id] === 'b' ? x.b : x.a);
  }
  const groups = Object.keys(variants).length ? variants : undefined;
  const rec = createRecorder({ id: nextId(round.id, (s) => s.round === round.id), round: round.id, build: round.build, type: 'player', variants: groups });
  const up = openPlay({ round: round.id, build: round.build, type: 'player', variants: groups, consent: consent() }, rec);
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.tabIndex = 0;
  const game = createGame(canvas, rec, {
    build: round.build,
    tunables,
    touch: TOUCH,
    onComplete: () => { if (playing) { playing.completed = true; rerender(); } },
  });
  Object.assign(playing, { rec, game, canvas, up, pad: TOUCH ? touchPad(game) : null });
}

function startUpload(g) {
  const b = g.upload;
  const frame = document.createElement('iframe');
  frame.className = 'player-float';
  frame.allow = 'autoplay; fullscreen; gamepad';
  frame.style.display = 'none';
  document.body.appendChild(frame);
  const id = nextId(b.id, (s) => s.game === b.id);
  const bridge = attachBridge(frame, (opts) => createRecorder({ id, game: b.id, build: b.build, type: 'player', trackFps: false, ...opts }));
  const up = openPlay({ game: b.id, build: b.build, type: 'player', consent: consent() }, bridge.state.rec);
  frame.src = `/builds/${b.id}/${b.entry}`;
  addEventListener('resize', placeFrame);
  document.addEventListener('scroll', placeFrame, true);
  Object.assign(playing, { frame, bridge, up });
}

export const actions = {
  'play-consent': (_d, _el, _ev, ui) => ui.openModal(consentDialog),
  'play-start': (_d, _el, _ev, ui) => {
    const g = findGame(decodeURIComponent(location.hash.split('/')[2] || ''));
    if (!g) return;
    playing = { id: g.id, t0: Date.now(), started: false, completed: false, wished: false };
    if (g.upload) startUpload(g);
    else if (g.playable) startCaveEcho(g);
    else { clearInterval(timer); timer = setInterval(tick, 1000); }
    ui.closeModal();
  },
  'play-wishlist': () => {
    if (!playing?.rec || playing.wished) return;
    playing.rec.event('wishlist_click');
    playing.wished = true;
    rerender();
  },
  'play-end': ({ id }, _el, _ev, ui) => {
    finishPlay();
    ui.openModal(feedbackDialog(findGame(id)));
  },
  'feedback-send': ({ id, skip }, _el, _ev, ui) => {
    if (!skip) {
      const feedback = document.getElementById('fb-text')?.value.trim() || '';
      const credit = document.getElementById('fb-name')?.value.trim() || '';
      const draw = !!document.getElementById('fb-draw')?.checked;
      store.set((s) => {
        const p = s.played[id];
        Object.assign(p, { feedback, credit, draw });
        const live = s.liveSessions.find((x) => x.id === p.sessionId);
        if (live) Object.assign(live, { feedback, credit });
      });
      const p = store.get().played[id];
      sendFeedback(p.sessionId, p.token, { feedback, credit, draw });
    }
    ui.closeModal();
    if (!skip) toast('Sent to the developer');
  },
  'view-session': ({ id }) => {
    const sess = store.get().liveSessions.find((x) => x.id === id);
    if (!sess) return;
    if (sess.game) { location.hash = `#/builds/${sess.game}`; return; }
    const reached = [...new Set(sess.events.map((e) => e.level).filter(Boolean))];
    store.set((s) => {
      s.ui.roundId = sess.round;
      s.ui.sessionId = id;
      s.ui.audience = 'all';
      s.ui.heatLevel = reached.includes('L2') ? 'L2' : reached[reached.length - 1] || 'L1';
    });
    location.hash = '#/report';
  },
};

/** For automated checks in the browser console. */
export const _playing = () => playing;

/** Called after every render: keeps the running game in the page. */
export function mount(root, ui) {
  rerender = ui.render;
  if (playing?.frame) {
    placeFrame();
    if (!playing.started) { playing.started = true; playing.frame.focus(); }
    return;
  }
  if (!playing?.canvas) return;
  const slot = root.querySelector('[data-game-mount]');
  if (!slot) return;
  if (playing.canvas.parentNode !== slot) slot.prepend(playing.canvas);
  if (playing.pad && playing.pad.parentNode !== slot) slot.append(playing.pad);
  if (!playing.started) {
    playing.started = true;
    playing.game.start();
  }
  if (!playing.completed) playing.canvas.focus({ preventScroll: true });
}

function controls() {
  if (TOUCH) return '';
  return html`<div class="keys">
    <span><kbd>←</kbd><kbd>→</kbd>Move</span>
    <span><kbd>Z</kbd><kbd>Space</kbd>Jump</span>
  </div>`;
}

function liveFrame(g) {
  return html`<div class="player live" data-game-mount>
    ${playing.completed && playing.canvas ? html`<div class="game-over">
      <div class="t">${g.title} ${buildOf(g)} demo complete</div>
      <div class="row">
        <button class="btn ${playing.wished ? '' : 'primary'}" data-act="play-wishlist" ${playing.wished ? 'disabled' : ''}>${icon(playing.wished ? 'check' : 'star')}${playing.wished ? 'Wishlisted' : 'Add to wishlist'}</button>
        <button class="btn" data-act="play-end" data-id="${g.id}">End playtest</button>
      </div>
    </div>` : ''}
  </div>`;
}

export function view({ s, r }) {
  const g = findGame(r.id);
  if (!g) return { crumbs: html`<span>Lobby</span>`, body: html`<div class="empty" style="padding:24px 16px">Game not found.</div>` };
  const isPlaying = playing?.id === g.id;
  const live = isPlaying && (playing.canvas || playing.frame);
  const past = s.played[g.id];
  const crumbs = html`<a href="#/lobby" class="btn ghost icon" title="Back">${icon('back')}</a><span>Lobby</span><span class="sep">/</span><span>This week</span><span class="sep">/</span><b>${g.title}</b>`;
  const plays = g.upload ? (isPlayer() ? g.upload.plays ?? 0 : s.liveSessions.filter((x) => x.game === g.upload.id).length) : g.plays;

  let frame;
  if (live) frame = html`${liveFrame(g)}${playing.canvas ? controls() : ''}`;
  else if (isPlaying) frame = html`<div class="player"><div style="text-align:center">${g.path}<div style="margin-top:6px;color:var(--fg-2)" data-elapsed>${mmss((Date.now() - playing.t0) / 1000)}</div></div></div>`;
  else frame = html`<div class="thumb">${thumb(g)}</div>`;

  const body = html`<div class="gpage ${live ? 'wide' : ''}">
    <div class="hero ${live ? 'playing' : ''}">
      <div>${frame}</div>
      <div>
        <h1>${g.title}</h1>
        <div class="by">${g.studio}</div>
        <div class="tags"><span class="tag">${g.genre}</span>${g.minutes ? html`<span class="tag">${g.minutes} min</span>` : ''}<span class="tag">Browser</span></div>
        <p class="desc">${g.desc}</p>
        <div class="ask"><div class="ask-k">The developer asks</div>${g.ask}</div>
        <div class="actions">
          ${isPlaying
            ? html`<button class="btn primary" data-act="play-end" data-id="${g.id}">${icon('check')}End playtest</button>`
            : html`<button class="btn primary lg" data-act="play-consent">${icon('play')}${past ? 'Play again' : 'Start playtest'}</button>`}
          ${past && !isPlaying && !isPlayer() && past.sessionId && s.liveSessions.some((x) => x.id === past.sessionId)
            ? html`<button class="btn" data-act="view-session" data-id="${past.sessionId}">${icon('report')}View in developer report</button>` : ''}
          ${past && !isPlaying ? html`<span class="muted">Played ${fmtDate(past.at)}${past.feedback ? ', feedback sent' : ''}</span>` : ''}
        </div>
        <dl class="kv meta">
          <dt>Version</dt><dd class="mono">${buildOf(g)}</dd>
          ${g.upload ? html`<dt>Engine</dt><dd>${engineLabel(g.upload.engine)}</dd>` : html`<dt>Playtest ends</dt><dd>${fmtDate(g.ends)}</dd>`}
          <dt>Played by</dt><dd>${plays}</dd>
          ${g.keys ? html`<dt>Rewards</dt><dd>Draw for ${g.keys} launch keys, credits</dd>` : ''}
        </dl>
      </div>
    </div>
  </div>`;
  return { crumbs, body, title: g.title };
}
