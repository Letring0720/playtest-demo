// Uploaded web builds (Godot / Unity / plain HTML exports), stored by serve.py under .playtest/builds.
import { mulberry32 } from './lib/rng.js';
import { GAMES, gameById } from './data/lobby.js';

let list = [];
let available = false;
const subs = new Set();

export const buildsList = () => list;
export const uploadsAvailable = () => available;
export const onBuilds = (fn) => subs.add(fn);
export const newBuildId = () => `b${Date.now().toString(36)}`;

export async function refreshBuilds() {
  try {
    const res = await fetch('/api/builds', { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    list = (await res.json()).builds || [];
    available = true;
  } catch {
    list = [];
    available = false;
  }
  subs.forEach((f) => f());
}

const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');

/** entries: [{ path, file }]. Uploads a few files at a time. */
export async function uploadFiles(id, entries, onProgress = () => {}) {
  let done = 0;
  const queue = [...entries];
  async function worker() {
    while (queue.length) {
      const { path, file } = queue.shift();
      const res = await fetch(`/api/builds/${id}/files/${encodePath(path)}`, { method: 'PUT', body: file });
      if (!res.ok) throw new Error(`Upload failed: ${path}`);
      onProgress(++done, entries.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, entries.length) }, worker));
}

export async function uploadZip(id, file) {
  const res = await fetch(`/api/builds/${id}/zip`, { method: 'POST', body: file });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.ok) throw new Error(j.error || 'Upload failed');
}

export async function finishUpload(id, meta) {
  const res = await fetch(`/api/builds/${id}/meta`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.ok) throw new Error(j.error || 'Upload failed');
  await refreshBuilds();
  return j.build;
}

export async function deleteBuild(id) {
  await fetch(`/api/builds/${id}`, { method: 'DELETE' });
  await refreshBuilds();
}

/** Files from a drop: walks folders when the browser exposes them. Paths drop a single top folder. */
export async function entriesFromDrop(dt) {
  const roots = [...(dt.items || [])].map((it) => it.webkitGetAsEntry?.()).filter(Boolean);
  const out = [];
  if (roots.length) {
    const readAll = (reader) => new Promise((resolve, reject) => {
      const acc = [];
      const next = () => reader.readEntries((batch) => (batch.length ? (acc.push(...batch), next()) : resolve(acc)), reject);
      next();
    });
    const walk = async (entry, prefix) => {
      if (entry.isFile) {
        const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
        out.push({ path: prefix + entry.name, file });
      } else if (entry.isDirectory) {
        for (const child of await readAll(entry.createReader())) await walk(child, `${prefix}${entry.name}/`);
      }
    };
    for (const r of roots) await walk(r, '');
  } else {
    for (const f of dt.files || []) out.push({ path: f.webkitRelativePath || f.name, file: f });
  }
  return stripTop(out);
}

export function stripTop(entries) {
  const tops = new Set(entries.map((e) => e.path.split('/')[0]));
  if (tops.size === 1 && entries.every((e) => e.path.includes('/'))) {
    const top = [...tops][0];
    return { folder: top, entries: entries.map((e) => ({ ...e, path: e.path.slice(top.length + 1) })) };
  }
  return { folder: null, entries };
}

// ---------- uploaded builds as lobby games ----------
const PALETTES = [
  { bg: '#1b1f27', fg: '#343b48', ac: '#7fb3ff' },
  { bg: '#211c1a', fg: '#43342c', ac: '#f0a35e' },
  { bg: '#1a211c', fg: '#2f4234', ac: '#9fdc8a' },
  { bg: '#221a22', fg: '#432f43', ac: '#e39be0' },
];
const ENGINE = { godot: 'Godot', unity: 'Unity', web: 'HTML5' };
export const engineLabel = (e) => ENGINE[e] || e;

function seedOf(id) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export function uploadedGames() {
  return list.map((b) => {
    const seed = seedOf(b.id);
    const pal = PALETTES[seed % PALETTES.length];
    return {
      id: `up-${b.id}`, upload: b, title: b.name, studio: b.studio || 'Your upload', genre: 'New upload', minutes: null,
      build: b.build, plays: b.plays ?? 0, keys: 0, ends: null, path: `${b.id}/${b.entry}`, playable: true,
      desc: `${engineLabel(b.engine)} web build, ${b.files} files.`, ask: 'Where did this build get you stuck?',
      art: { ...pal, seed: mulberry32(seed)() * 1000 | 0 },
    };
  });
}

export const allGames = () => [...uploadedGames(), ...GAMES];
export const findGame = (id) => (id?.startsWith('up-') ? uploadedGames().find((g) => g.id === id) : gameById(id)) || null;
