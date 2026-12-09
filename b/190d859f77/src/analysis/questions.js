// Questions for the developer, generated from the project map. Each one, once answered, becomes a
// design intent. These rules stand in for the model that will ask them in conversation.
import { projectMap } from '../data/projectmap.js';
import { LEVELS, MECHANICS } from '../data/project.js';
import { intentText } from './metrics.js';

const BASIC_INPUTS = new Set(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact']);
const levelOfScene = (path) => {
  const m = /level_0*(\d+)/i.exec(path);
  return m ? `L${Number(m[1])}` : null;
};
const mechanicOf = (action) => Object.keys(MECHANICS).find((k) => k === action || k.includes(action)) || null;

/** Where an input action is most likely handled: a function whose name mentions it. */
function whereHandled(map, action, mech) {
  for (const [file, sc] of Object.entries(map.scripts)) {
    const f = sc.funcs.find(([n]) => n.includes(action) || n.includes(mech));
    if (f) return { file, line: f[1], fn: f[0] };
  }
  return null;
}

export function mapQuestions(build, intents) {
  const map = projectMap(build);
  if (!map) return [];
  const out = [];

  for (const action of map.inputs.filter((a) => !BASIC_INPUTS.has(a))) {
    const mech = mechanicOf(action);
    if (!mech) continue;
    const at = whereHandled(map, action, mech);
    const done = intents.find((i) => i.kind === 'learn_mechanic' && i.mechanic === mech);
    out.push({
      id: `mech-${action}`, kind: 'learn_mechanic',
      text: `The project has an input action ${action}${at ? `, handled in ${at.fn}() in ${at.file}` : ''}. By which level, and how fast, should players learn to ${MECHANICS[mech]}?`,
      ref: at ? `${at.file}:${at.line}` : null,
      draft: { level: LEVELS[0].id, mechanic: mech, within: 120, target: 70 },
      done,
    });
  }

  for (const sc of map.scenes) {
    const level = levelOfScene(sc.path);
    if (!level) continue;
    const secret = sc.nodes.find((n) => /secret/i.test(n));
    if (!secret) continue;
    out.push({
      id: `secret-${level}`, kind: 'discover_secret', level,
      text: `${sc.path} contains ${secret.split(' ')[0]}. What share of players should find it?`,
      ref: sc.path,
      draft: { level, min: 30, max: 60 },
      done: intents.find((i) => i.kind === 'discover_secret' && i.level === level),
    });
  }

  for (const sc of map.scenes) {
    const level = levelOfScene(sc.path);
    const L = LEVELS.find((x) => x.id === level);
    if (!L) continue;
    out.push({
      id: `time-${level}`, kind: 'complete_time', level,
      text: `How long should players take to clear ${level} ${L.name}?`,
      ref: sc.path,
      draft: { level, min: 60, max: 180, target: 60 },
      done: intents.find((i) => i.kind === 'complete_time' && i.level === level),
    });
  }

  return out.map((q) => ({ ...q, doneText: q.done ? `${q.done.level} ${intentText(q.done)}` : null }));
}
