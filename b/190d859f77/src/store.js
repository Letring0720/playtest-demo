import { DEFAULT_INTENTS, DEFAULT_EVENT_STATUS, DEFAULT_ROUNDS, AUTO_TRACKS, DEFAULT_EXPERIMENTS } from './data/project.js';

const KEY = 'playtest.v1';

const defaults = () => ({
  intents: structuredClone(DEFAULT_INTENTS),
  eventStatus: { ...DEFAULT_EVENT_STATUS },
  auto: Object.fromEntries(AUTO_TRACKS.map((t) => [t.id, true])),
  extraRounds: [],
  played: {},
  liveSessions: [], // plays recorded for real; see collect.js for where they live
  suggest: {}, // suggestion id → 'queued'
  changes: [], // changes reported by the developer's AI or marked by hand; build is null until a round ships them
  inboxSeen: [], // ids of AI reports already applied
  experiments: [], // A/B tests set up here; built-in ones are in DEFAULT_EXPERIMENTS
  ui: {
    sessionId: null,
    showAllSessions: false,
    audience: 'all',
    roundId: 'R4',
    intentId: 'i2',
    heatLevel: 'L2',
    heatKind: 'death',
    trackSel: 'first_use:wall_grab',
    mapBuild: null,
    genre: null,
  },
});

function load() {
  const d = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved) return d;
    const builtIn = new Set(DEFAULT_ROUNDS.map((r) => r.id));
    const extraRounds = (saved.extraRounds || []).filter((r) => !builtIn.has(r.id)).map(({ changes, ...r }) => r);
    const { queued, ...rest } = saved;
    return { ...d, ...rest, extraRounds, ui: { ...d.ui, ...saved.ui }, eventStatus: { ...d.eventStatus, ...saved.eventStatus } };
  } catch {
    return d;
  }
}

let state = load();
const subs = new Set();

export const get = () => state;
export const subscribe = (fn) => subs.add(fn);

export function set(fn) {
  fn(state);
  // Plays from the server are fetched again on load; only this browser's own are kept here.
  const saved = { ...state, liveSessions: state.liveSessions.filter((x) => x.src !== 'server') };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* storage full or blocked */ }
  subs.forEach((f) => f());
}

export function resetIntents() {
  set((s) => {
    s.intents = structuredClone(DEFAULT_INTENTS);
    s.ui.intentId = s.intents[0].id;
  });
}

export const rounds = () => [...DEFAULT_ROUNDS, ...state.extraRounds];
export const activeRound = () => rounds().find((r) => r.status === 'active') || rounds()[rounds().length - 1];
export const experimentsFor = (roundId) => [...DEFAULT_EXPERIMENTS, ...state.experiments].filter((x) => x.round === roundId);
export const allExperiments = () => [...DEFAULT_EXPERIMENTS, ...state.experiments];
export const roundById = (id) => rounds().find((r) => r.id === id) || rounds()[rounds().length - 1];

export function previousRound(id) {
  const list = rounds();
  const k = list.findIndex((r) => r.id === id);
  for (let j = k - 1; j >= 0; j--) if (list[j].params) return list[j];
  return null;
}
