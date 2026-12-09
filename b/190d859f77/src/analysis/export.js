import { PROJECT } from '../data/project.js';
import { intentText, targetText, actualText } from './metrics.js';
import { findings } from './suggest.js';
import { pct, mmss } from '../lib/format.js';

const STATUS = { pass: 'met', warn: 'close', fail: 'missed', none: 'no data' };
export const statusLabel = (s) => STATUS[s];

export function reportMarkdown(a, audienceLabel) {
  const r = a.round;
  const lines = [];
  lines.push(`# ${PROJECT.name} ${r.id} playtest gap report`);
  lines.push('');
  lines.push(`Build ${r.build}, ${r.start} to ${r.end}, ${audienceLabel}, ${a.valid} valid playtests (over 3 minutes).`);
  lines.push('');
  lines.push('Change the code locations each "Suggestion" points to. Before each change, say what you will change. When done, report the suggestion ID (for example PT-R3-i2-1).');
  lines.push('');
  lines.push('## Intent check');
  lines.push('');
  lines.push('| Level | Design intent | Target | Actual | Status |');
  lines.push('|---|---|---|---|---|');
  for (const e of a.evals) {
    lines.push(`| ${e.intent.level} ${e.level.name} | ${intentText(e.intent)} | ${targetText(e.intent)} | ${actualText(e)} | ${STATUS[e.status]} |`);
  }
  for (const e of a.evals) {
    if (e.status === 'pass' || e.status === 'none') continue;
    lines.push('');
    lines.push(`## ${e.intent.level} ${e.level.name}: ${intentText(e.intent)} (${STATUS[e.status]})`);
    lines.push('');
    if (e.median != null && e.intent.kind !== 'max_deaths') lines.push(`- Median time ${mmss(e.median)}`);
    if (e.never != null) lines.push(`- ${e.intent.kind === 'learn_mechanic' ? 'Never learned' : 'Never cleared'} ${pct(e.never)}`);
    if (e.wish.yes != null && e.wish.no != null) lines.push(`- Wishlist click rate: met ${pct(e.wish.yes, 1)}, not met ${pct(e.wish.no, 1)}`);
    for (const f of findings(e, a)) {
      lines.push(`- ${f.text}`);
      for (const c of f.refs) lines.push(`  - \`${c.file}:${c.line}\` \`${c.code}\``);
      if (f.fix) lines.push(`  - Suggestion PT-${r.id}-${e.intent.id}-${f.rule}: ${f.fix}`);
    }
  }
  lines.push('');
  lines.push('## Level funnel');
  lines.push('');
  for (const row of a.funnel.rows) lines.push(`- ${row.id === 'END' ? 'Completed' : `${row.id} ${row.name}`}: ${row.v} (${pct(row.v / (a.funnel.n || 1))})`);
  return lines.join('\n');
}

export function trackingPrompt(events) {
  const lines = [
    'Add playtest tracking to this Godot project. The Playtest addon is already installed as an autoload in addons/playtest.',
    'Add only the calls listed below; do not change any other logic.',
    '',
  ];
  events.forEach((e, k) => {
    const add = e.diff.lines.filter(([s]) => s === '+').map(([, t]) => t.trim());
    lines.push(`${k + 1}. ${e.id}: ${e.file}:${e.line}, in ${e.fn}()`);
    for (const a of add) lines.push(`   ${a}`);
  });
  lines.push('');
  lines.push('When done, list every file and line you changed.');
  return lines.join('\n');
}

export function trackingPatch(events) {
  const byFile = new Map();
  for (const e of events) {
    if (!byFile.has(e.file)) byFile.set(e.file, []);
    byFile.get(e.file).push(e);
  }
  const out = [];
  for (const [file, list] of byFile) {
    out.push(`--- a/${file}`, `+++ b/${file}`);
    let offset = 0;
    for (const e of list.sort((x, y) => x.diff.start - y.diff.start)) {
      const oldN = e.diff.lines.filter(([s]) => s === ' ').length;
      const newN = e.diff.lines.length;
      out.push(`@@ -${e.diff.start},${oldN} +${e.diff.start + offset},${newN} @@ func ${e.fn}`);
      for (const [s, t] of e.diff.lines) out.push(`${s}${t}`);
      offset += newN - oldN;
    }
  }
  return out.join('\n') + '\n';
}
