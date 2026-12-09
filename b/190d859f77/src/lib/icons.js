import { raw } from './dom.js';

const P = {
  report: '<path d="M3 13.5V9M8 13.5V3M13 13.5V6.5"/>',
  target: '<circle cx="8" cy="8" r="5.75"/><circle cx="8" cy="8" r="2.5"/>',
  code: '<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>',
  layers: '<path d="M8 2.25 14 5.25 8 8.25 2 5.25Z"/><path d="M2 8.25l6 3 6-3"/><path d="M2 11.25l6 3 6-3"/>',
  gamepad: '<rect x="1.75" y="4.25" width="12.5" height="8" rx="3"/><path d="M5.25 6.75v3M3.75 8.25h3"/><path d="M10.25 7.25h.01M11.75 9.25h.01" stroke-width="2"/>',
  copy: '<rect x="5.75" y="5.75" width="7.5" height="7.5" rx="1.25"/><path d="M10.25 5.75V3.75a1 1 0 0 0-1-1h-5.5a1 1 0 0 0-1 1v5.5a1 1 0 0 0 1 1h2"/>',
  download: '<path d="M8 2.75v7.5M4.75 7 8 10.25 11.25 7M3 13.25h10"/>',
  plus: '<path d="M8 3.25v9.5M3.25 8h9.5"/>',
  x: '<path d="M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5"/>',
  play: '<path d="M5.25 3.5v9l7-4.5z"/>',
  check: '<path d="M3.25 8.5 6.5 11.75 12.75 4.75"/>',
  back: '<path d="M9.75 3.5 5.25 8l4.5 4.5"/>',
  menu: '<path d="M2.75 4.5h10.5M2.75 8h10.5M2.75 11.5h10.5"/>',
  star: '<path d="M8 2.25l1.75 3.6 3.95.5-2.9 2.75.75 3.9L8 11.1 4.45 13l.75-3.9L2.3 6.35l3.95-.5z"/>',
  history: '<path d="M2.75 8a5.25 5.25 0 1 0 1.55-3.7"/><path d="M2.75 2.75v2.5h2.5"/><path d="M8 5.25V8l2 1.5"/>',
  reset: '<path d="M2.75 8a5.25 5.25 0 1 0 1.55-3.7"/><path d="M2.75 2.75v2.5h2.5"/>',
  external: '<path d="M9.25 2.75h4v4M13.25 2.75 7.5 8.5M11.25 9.5v3a.75.75 0 0 1-.75.75h-7a.75.75 0 0 1-.75-.75v-7a.75.75 0 0 1 .75-.75h3"/>',
  calendar: '<rect x="2.25" y="3.25" width="11.5" height="10.5" rx="1.25"/><path d="M2.25 6.5h11.5M5.5 1.75v3M10.5 1.75v3"/>',
  plug: '<path d="M6 2.25v3M10 2.25v3"/><path d="M4.25 5.25h7.5v2.5a3.75 3.75 0 0 1-7.5 0z"/><path d="M8 11.5v2.25"/>',
  fix: '<path d="M10.25 2.5a3.1 3.1 0 0 0-2.9 4.2L2.9 11.15a1.25 1.25 0 0 0 1.77 1.77l4.45-4.45a3.1 3.1 0 0 0 4.2-2.9l-1.85 1.85-1.6-.4-.4-1.6z"/>',
  tree: '<rect x="2.25" y="2.25" width="4.5" height="3.5" rx=".75"/><rect x="9.25" y="6.75" width="4.5" height="3" rx=".75"/><rect x="9.25" y="11" width="4.5" height="3" rx=".75"/><path d="M4.5 5.75v6.75h4.75M4.5 8.25h4.75"/>',
  globe:'<circle cx="8" cy="8" r="5.75"/><path d="M2.25 8h11.5M8 2.25c1.6 1.7 2.4 3.6 2.4 5.75S9.6 12.05 8 13.75C6.4 12.05 5.6 10.15 5.6 8S6.4 3.95 8 2.25z"/>',
};

export function icon(name, size = 16) {
  return raw(
    `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`,
  );
}
