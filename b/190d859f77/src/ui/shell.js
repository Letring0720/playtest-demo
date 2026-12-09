import { html, raw } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { ntd } from '../lib/format.js';
import { PROJECT, CODE_EVENTS } from '../data/project.js';
import { GAMES, GENRES, WEEK } from '../data/lobby.js';
import { rounds, roundById } from '../store.js';
import { roundPrice } from '../analysis/pricing.js';
import { analysisFor, ROUND_STATUS } from '../views/common.js';
import { board } from '../workflow.js';
import { buildsList, allGames } from '../builds.js';
import { serverInfo, isPlayer } from '../collect.js';

// Project icon: the Cave Echo player on a ledge under the cave ceiling.
const AVATAR = raw('<span class="avatar"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" fill="#18202a"/><path d="M0 0h20v3l-3 2.5-2-1.5-3 3-3-3-2 2-3-1.5-4 2z" fill="#26303c"/><rect y="14" width="20" height="6" fill="#33404e"/><rect y="14" width="20" height="1" fill="#5b6b7e"/><rect x="8" y="8" width="4.5" height="6" rx="1.2" fill="#e8b04a"/><rect x="10.6" y="9.6" width="1.1" height="1.5" fill="#18202a"/><path d="M15 14l.9-2.6.9 2.6z" fill="#f2c66b"/></svg></span>');

function devSidebar({ s, r }) {
  const a = analysisFor(s);
  const fails = a.evals.filter((e) => e.status === 'fail').length;
  const applied = CODE_EVENTS.filter((e) => s.eventStatus[e.id] === 'applied').length;
  const todo = board(s).filter((x) => x.state === 'open' || x.state === 'queued').length;
  const item =(name, ic, label, badge, badCls = '') => html`
    <a class="side-item ${r.name === name ? 'on' : ''}" href="#/${name}">
      ${icon(ic)}<span class="label">${label}</span><span class="badge ${badCls}">${badge}</span>
    </a>`;
  return html`
    <div class="side-head">${AVATAR}<span class="name">${PROJECT.name}</span><span class="mono">${roundById(s.ui.roundId).build}</span></div>
    ${item('report', 'report', 'Gap report', fails ? `${fails} missed` : '', fails ? 'bad' : '')}
    ${item('intent', 'target', 'Design intents', s.intents.length)}
    ${item('tracking', 'code', 'Tracking plan', `${applied}/${CODE_EVENTS.length}`)}
    ${item('fixes', 'fix', 'Fixes', todo || '')}
    ${item('map', 'tree', 'Project map', '')}
    ${item('rounds', 'layers', 'Rounds', rounds().length)}
    ${item('fest', 'calendar', 'Next Fest', '')}
    ${item('builds', 'download', 'Builds', buildsList().length || '')}
    <div class="side-sec">Rounds</div>
    ${[...rounds()].reverse().map((rd) => {
      const v = rd.params ? analysisFor(s, rd.id, 'all').validAll : 0;
      return html`<div class="side-item ${rd.id === s.ui.roundId && r.name === 'report' ? 'on' : ''}" data-act="open-round" data-id="${rd.id}">
        <span class="mono" style="width:22px">${rd.id}</span><span class="label">${ROUND_STATUS[rd.status]}</span><span class="badge">${v}</span>
      </div>`;
    })}`;
}

function lobbySidebar({ s, r }) {
  const played = Object.keys(s.played).length;
  return html`
    <div class="side-head"><span class="name">Playtest lobby</span></div>
    <a class="side-item ${r.name === 'lobby' || r.name === 'game' ? 'on' : ''}" href="#/lobby">${icon('star')}<span class="label">This week</span><span class="badge">${allGames().length}</span></a>
    <a class="side-item ${r.name === 'played' ? 'on' : ''}" href="#/played">${icon('history')}<span class="label">Played</span><span class="badge">${played || ''}</span></a>
    <div class="side-sec">Genre</div>
    <div class="side-item ${!s.ui.genre ? 'on' : ''}" data-act="genre" data-v=""><span class="label">All</span></div>
    ${[...new Set(allGames().map((x) => x.genre))].map((g) => html`<div class="side-item ${s.ui.genre === g ? 'on' : ''}" data-act="genre" data-v="${g}"><span class="label">${g}</span><span class="badge">${allGames().filter((x) => x.genre === g).length}</span></div>`)}`;
}

function devStatus({ s }) {
  const rd = roundById(s.ui.roundId);
  const a = analysisFor(s, rd.id, 'all');
  const color = rd.status === 'active' ? 'var(--ok)' : 'var(--fg-3)';
  return html`
    <span><span class="dot" style="background:${color}"></span>${rd.id} ${ROUND_STATUS[rd.status]}</span>
    <span>Valid playtests ${a.validAll}</span>
    <span>${rd.build}</span>
    ${serverInfo().active ? html`<span><span class="dot" style="background:var(--accent)"></span>Playing now ${serverInfo().active}</span>` : ''}
    <span class="spacer"></span>
    ${serverInfo().lan?.length ? html`<span>LAN <span class="mono">${serverInfo().lan[0]}</span></span>` : ''}
    <span>This round ${ntd(roundPrice(a.validAll))}</span>
    <span class="chip">Sample data</span>
    <span>${PROJECT.engine}</span>`;
}

function lobbyStatus({ s }) {
  return html`
    <span>Week ${WEEK.no} · ${GAMES.length} picks</span>
    <span>Played ${Object.keys(s.played).length}</span>
    <span class="spacer"></span>
    <span>Plays in the browser</span>`;
}

// The mark: a ring for the intended path, a dot for where players actually went. The gap is the product.
const LOGO = raw('<svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><circle cx="13.5" cy="16" r="7.5" fill="none" stroke="var(--accent)" stroke-width="3"/><circle cx="21.5" cy="16" r="3.75" fill="var(--fg-1)"/></svg>');

// On narrow screens (tablets) the sidebar slides in over the page instead of taking a column.
let navOpen = false;
addEventListener('hashchange', () => { navOpen = false; });
export const actions = {
  'nav-toggle': (_d, _el, _ev, ui) => { navOpen = !navOpen; ui.render(); },
};

export function shell(ctx, v) {
  const dev = ctx.r.mode === 'dev';
  return html`<div class="app ${navOpen ? 'nav-open' : ''}">
    <nav class="activity">
      <div class="brand" title="Playtest">${LOGO}</div>
      ${isPlayer() ? '' : html`<a href="#/report" class="${dev ? 'on' : ''}" title="Developer">${icon('report', 18)}</a>`}
      <a href="#/lobby" class="${dev ? '' : 'on'}" title="Lobby">${icon('gamepad', 18)}</a>
    </nav>
    <aside class="sidebar">${dev ? devSidebar(ctx) : lobbySidebar(ctx)}</aside>
    <main class="main">
      <div class="toolbar"><button class="btn ghost icon menu" data-act="nav-toggle" title="Menu">${icon('menu')}</button><div class="crumbs">${v.crumbs}</div><div class="spacer"></div>${v.tools || ''}</div>
      <div class="content" data-scroll="content">${v.body}</div>
    </main>
    <div class="scrim" data-act="nav-toggle"></div>
    <footer class="statusbar">${dev ? devStatus(ctx) : lobbyStatus(ctx)}</footer>
  </div>`;
}
