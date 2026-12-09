export const WEEK = { no: 49, start: '2026-12-01', end: '2026-12-07' };

export const GAMES = [
  {
    id: 'cave-echo', title: 'Cave Echo', studio: 'Echo Squad', genre: 'Platformer', minutes: 15, build: 'v0.4.3',
    plays: 176, keys: 20, ends: '2026-12-05', path: 'cave-echo/v0.4.3/index.html', playable: true,
    desc: 'Climb out of a collapsed mine. Grab walls, dash across the river, find the sealed room.',
    ask: 'Is the wall grab in level 2 easy to learn?',
    art: { bg: '#1c2026', fg: '#38424e', ac: '#e8b04a', seed: 11 },
  },
  {
    id: 'tide-courier', title: 'Tide Courier', studio: 'Saltwater Studio', genre: 'Puzzle', minutes: 20, build: 'v0.2.1',
    plays: 96, keys: 15, ends: '2026-12-06', path: 'tide-courier/v0.2.1/index.html',
    desc: 'Deliver the mail to every island before high tide. The water changes the route every turn.',
    ask: 'Is the first tide puzzle too hard?',
    art: { bg: '#13222a', fg: '#2a4752', ac: '#ecebe4', seed: 23 },
  },
  {
    id: 'night-market', title: 'Night Market Diary', studio: 'Party of Two', genre: 'Management', minutes: 30, build: 'v0.6.0',
    plays: 143, keys: 30, ends: '2026-12-07', path: 'night-market/v0.6.0/index.html',
    desc: 'Grow a night-market stall from a single cart. Prep, queues, and typhoon days.',
    ask: 'Does the prep system on day 3 make sense?',
    art: { bg: '#251b1a', fg: '#4a2f29', ac: '#f2a65a', seed: 37 },
  },
  {
    id: 'rootbound', title: 'Rootbound', studio: 'Moss & Iron', genre: 'Roguelite', minutes: 25, build: 'v0.3.4',
    plays: 71, keys: 10, ends: '2026-12-05', path: 'rootbound/v0.3.4/index.html',
    desc: 'Grow a tree’s roots down into the earth. Pick a branch each run and meet different bugs.',
    ask: 'Did the upgrade choices make you want another run?',
    art: { bg: '#192016', fg: '#33422a', ac: '#c9d77a', seed: 41 },
  },
  {
    id: 'last-train', title: 'Last Train', studio: 'Platform Works', genre: 'Narrative', minutes: 20, build: 'v0.1.8',
    plays: 54, keys: 12, ends: '2026-12-07', path: 'last-train/v0.1.8/index.html',
    desc: 'The last metro of the night. Seven passengers; one gets off at every stop.',
    ask: 'Did the choice at the second stop make you hesitate?',
    art: { bg: '#181923', fg: '#2e3144', ac: '#9fb4ff', seed: 53 },
  },
  {
    id: 'paper-kite', title: 'Paper Kite', studio: 'Afternoon', genre: 'Casual', minutes: 10, build: 'v0.5.0',
    plays: 120, keys: 8, ends: '2026-12-06', path: 'paper-kite/v0.5.0/index.html',
    desc: 'Fly a kite between city rooftops, dodging power lines and pigeons.',
    ask: 'Do the controls feel too floaty?',
    art: { bg: '#211f19', fg: '#45402e', ac: '#e0dfcf', seed: 67 },
  },
];

export const GENRES = [...new Set(GAMES.map((g) => g.genre))];
export const gameById = (id) => GAMES.find((g) => g.id === id);
