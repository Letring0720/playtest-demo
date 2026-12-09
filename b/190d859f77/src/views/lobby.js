import { html } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { fmtDate, int } from '../lib/format.js';
import { cover } from '../ui/covers.js';
import { WEEK } from '../data/lobby.js';
import { allGames, engineLabel } from '../builds.js';
import * as store from '../store.js';
import { isPlayer } from '../collect.js';

/** Cover art for a lobby card or game page. */
export const thumb = (g) => cover(g);

export const actions = {
  genre: ({ v }) => {
    store.set((s) => { s.ui.genre = v || null; });
    if (!location.hash.startsWith('#/played')) location.hash = '#/lobby';
  },
};

const playsOf = (s, g) => (g.upload && !isPlayer() ? s.liveSessions.filter((x) => x.game === g.upload.id).length : g.plays);

function card(s, g) {
  return html`<a class="game" href="#/lobby/${g.id}">
    <div class="cover">${thumb(g)}</div>
    <div class="g-t"><span>${g.title}</span>${s.played[g.id] ? html`<span class="tag">Played</span>` : ''}</div>
    <div class="g-m">${g.studio}<span class="sep">·</span>${g.upload ? engineLabel(g.upload.engine) : g.genre}</div>
    <div class="g-f"><span>${g.minutes ? `${g.minutes} min` : g.build}</span><span>${int(playsOf(s, g))} plays${g.keys ? ` · ${g.keys} keys` : ''}</span></div>
  </a>`;
}

/** The playable sample leads the week, the way a storefront features one game. */
function featured(s, g) {
  return html`<section class="feature">
    <a class="cover" href="#/lobby/${g.id}">${thumb(g)}</a>
    <div class="info">
      <div class="label">Featured demo</div>
      <h2>${g.title}</h2>
      <div class="by">${g.studio}</div>
      <p>${g.desc}</p>
      <div class="tags"><span class="tag">${g.genre}</span>${g.minutes ? html`<span class="tag">${g.minutes} min</span>` : ''}<span class="tag">${int(playsOf(s, g))} plays</span>${g.keys ? html`<span class="tag">${g.keys} launch keys</span>` : ''}</div>
      <div class="cta">
        <a class="btn primary lg" href="#/lobby/${g.id}">${icon('play')}${s.played[g.id] ? 'Play again' : 'Play demo'}</a>
        <span class="dim">Ends ${fmtDate(g.ends)}</span>
      </div>
    </div>
  </section>`;
}

export function view({ s, r }) {
  const onlyPlayed = r.name === 'played';
  let list = allGames();
  if (s.ui.genre) list = list.filter((g) => g.genre === s.ui.genre);
  if (onlyPlayed) list = list.filter((g) => s.played[g.id]);
  const lead = !onlyPlayed ? list.find((g) => g.playable && !g.upload) : null;
  const rest = list.filter((g) => g !== lead);
  const crumbs = onlyPlayed
    ? html`<span>Lobby</span><span class="sep">/</span><b>Played</b>`
    : html`<span>Lobby</span><span class="sep">/</span><b>This week</b><span class="dim">Week ${WEEK.no} · ${fmtDate(WEEK.start)}–${fmtDate(WEEK.end)}</span>`;
  const body = list.length
    ? html`<div class="lobby">
        ${lead ? featured(s, lead) : ''}
        ${rest.length ? html`${lead ? html`<div class="lobby-h">More this week<span class="dim">${rest.length}</span></div>` : ''}
          <div class="games">${rest.map((g) => card(s, g))}</div>` : ''}
      </div>`
    : html`<div class="empty" style="padding:24px 16px">${onlyPlayed ? 'Nothing played yet.' : 'No games in this genre this week.'}</div>`;
  return { crumbs, body, title: onlyPlayed ? 'Played' : 'This week' };
}
