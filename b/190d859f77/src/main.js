import * as store from './store.js';
import { shell, actions as shellActions } from './ui/shell.js';
import * as report from './views/report.js';
import * as intent from './views/intent.js';
import * as tracking from './views/tracking.js';
import * as roundsView from './views/rounds.js';
import * as lobby from './views/lobby.js';
import * as game from './views/game.js';
import * as fixes from './views/fixes.js';
import * as map from './views/map.js';
import * as ai from './views/ai.js';
import * as uploads from './views/uploads.js';
import * as fest from './views/fest.js';
import { startSync } from './sync.js';
import { loadInfo, startCollect, isPlayer, serverInfo } from './collect.js';
import { refreshBuilds, onBuilds } from './builds.js';
import { esc } from './lib/dom.js';

const VIEWS = { report, intent, tracking, fixes, map, rounds: roundsView, fest, builds: uploads, lobby, played: lobby, game };
const DEV = ['report', 'intent', 'tracking', 'fixes', 'map', 'rounds', 'fest', 'builds'];
const MODULES = [report, intent, tracking, fixes, map, ai, roundsView, fest, uploads, lobby, game];
const actions = Object.assign({}, shellActions, ...MODULES.map((m) => m.actions || {}));
const changes = Object.assign({}, ...MODULES.map((m) => m.changes || {}));

const app = document.getElementById('app');
let modal = null;
let lastRoute = '';

export const ui = {
  openModal(fn) { modal = fn; render(); },
  closeModal() { modal = null; render(); },
  render: () => render(),
};
actions['close-modal'] = (_d, el, ev) => {
  if (el.dataset.self && ev.target !== el) return;
  ui.closeModal();
};

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const name = parts[0] || (isPlayer() ? 'lobby' : 'report');
  if (isPlayer() && !['lobby', 'played'].includes(name)) {
    history.replaceState(null, '', '#/lobby');
    return { name: 'lobby', mode: 'player', key: '#/lobby' };
  }
  if (name === 'lobby' && parts[1]) return { name: 'game', id: decodeURIComponent(parts[1]), mode: 'player', key: location.hash };
  if (name === 'lobby' || name === 'played') return { name, mode: 'player', key: location.hash };
  if (name === 'builds') return { name, id: parts[1] ? decodeURIComponent(parts[1]) : null, mode: 'dev', key: location.hash };
  return { name: DEV.includes(name) ? name : 'report', mode: 'dev', key: location.hash };
}

function render() {
  const r = route();
  const ctx = { s: store.get(), r, ui };
  const v = VIEWS[r.name].view(ctx);

  const sameRoute = r.key === lastRoute;
  const scroll = sameRoute ? [...app.querySelectorAll('[data-scroll]')].map((el) => [el.dataset.scroll, el.scrollTop]) : [];
  const focusKey = document.activeElement?.dataset?.fk;
  // Fields that are not in the store (feedback text, ...) keep what was typed when the page redraws.
  const prop = (el) => (el.type === 'checkbox' ? 'checked' : 'value');
  const typed = sameRoute ? [...app.querySelectorAll('[data-fk]:not([data-change])')].map((el) => [el.dataset.fk, prop(el), el[prop(el)]]) : [];
  hideTip();

  app.innerHTML = String(shell(ctx, v)) + (modal ? String(modal(ctx)) : '');

  for (const [k, top] of scroll) {
    const el = app.querySelector(`[data-scroll="${k}"]`);
    if (el) el.scrollTop = top;
  }
  for (const [k, p, val] of typed) {
    const el = app.querySelector(`[data-fk="${k}"]`);
    if (el) el[p] = val;
  }
  if (focusKey) app.querySelector(`[data-fk="${focusKey}"]`)?.focus();
  VIEWS[r.name].mount?.(app, ui);
  document.title = v.title || 'Playtest';
  lastRoute = r.key;
}

app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || !app.contains(el)) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A') ev.preventDefault();
  fn(el.dataset, el, ev, ui);
});

app.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-change]');
  if (!el) return;
  const fn = changes[el.dataset.change];
  if (fn) fn(el.dataset, el.value, el);
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && modal) ui.closeModal();
  if (ev.key === 'Enter' && ev.target.matches?.('input.inp.n')) ev.target.blur();
});

// Tooltips for any element with data-tip ("line 1\nline 2").
const tip = document.createElement('div');
tip.className = 'tip';
tip.hidden = true;
document.body.appendChild(tip);
function hideTip() { tip.hidden = true; }
function placeTip(ev) {
  const pad = 12;
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  let x = ev.clientX + pad;
  let y = ev.clientY + pad;
  if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
  if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}
app.addEventListener('mouseover', (ev) => {
  const el = ev.target.closest('[data-tip]');
  if (!el || !el.dataset.tip) return hideTip();
  const [first, ...rest] = el.dataset.tip.split('\n');
  tip.innerHTML = `<div>${esc(first)}</div>${rest.map((l) => `<div class="tk">${esc(l)}</div>`).join('')}`;
  tip.hidden = false;
  placeTip(ev);
});
app.addEventListener('mousemove', (ev) => { if (!tip.hidden) placeTip(ev); });
app.addEventListener('mouseleave', hideTip);
// Touch screens fire mouseover on tap; scrolling should not leave a tooltip hanging.
document.addEventListener('scroll', hideTip, true);

await loadInfo();
store.subscribe(render);
addEventListener('hashchange', () => {
  modal = null;
  render();
  // A build uploaded from the Godot editor while this page was open: fetch the list again.
  if (serverInfo().available && /^#\/(lobby|builds)(\/|$)/.test(location.hash)) refreshBuilds();
});
render();
startSync(render);
startCollect(render);
onBuilds(render);
if (serverInfo().available) refreshBuilds(); // a static host has no uploads
