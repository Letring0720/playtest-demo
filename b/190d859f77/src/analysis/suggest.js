// Rule-based findings. Each finding names what happened, where in the code it likely comes from,
// and a concrete change. `rule` is stable per kind of finding, so suggestion IDs (PT-R3-i2-1) stay put.
// The rules are the placeholder for the model-written version.
import { CODE, ZONES, zoneOf, MECHANICS, LEVELS } from '../data/project.js';
import { pct, mmss, dur, median } from '../lib/format.js';

const HINT_CODE = { wall_grab: 'wall_grab_hint', dash: 'dash_sign' };

function topZone(levelId, points) {
  const counts = new Map();
  let unzoned = 0;
  for (const p of points) {
    const z = zoneOf(levelId, p.x, p.y);
    if (z) counts.set(z, (counts.get(z) || 0) + 1);
    else unzoned++;
  }
  let best = null;
  for (const [z, v] of counts) if (!best || v > best.v) best = { zone: z, v };
  return best ? { ...best, share: best.v / (points.length || 1), unzoned } : null;
}

const ref = (key) => (key && CODE[key] ? { key, ...CODE[key] } : null);

export function findings(e, analysis) {
  if (e.missing.length || !e.n) return [];
  const out = [];
  const { intent: i, pop } = e;
  const id = i.level;
  const at = (d) => d.levels[id];

  if (i.kind === 'learn_mechanic' && e.status !== 'pass') {
    const learned = pop.filter((d) => at(d).first[i.mechanic] != null);
    const withHint = pop.filter((d) => at(d).hints[i.mechanic] != null);
    const afterHint = learned.filter((d) => at(d).hints[i.mechanic] != null && at(d).first[i.mechanic] > at(d).hints[i.mechanic]);
    if (learned.length && afterHint.length / learned.length >= 0.35) {
      const hintT = median(withHint.map((d) => at(d).hints[i.mechanic] - at(d).start));
      const deathsBefore = median(withHint.map((d) => at(d).deaths.filter((x) => x.t < at(d).hints[i.mechanic]).length));
      out.push({
        rule: 1,
        text: `${pct(afterHint.length / learned.length)} learned to ${MECHANICS[i.mechanic]} only after the hint appeared. The hint shows after ${deathsBefore} deaths, a median ${mmss(hintT)} into the level.`,
        refs: [ref(HINT_CODE[i.mechanic])].filter(Boolean),
        fix: i.mechanic === 'wall_grab' ? 'Show the hint as soon as players reach the bottom of the shaft, or set DEATHS_BEFORE_HINT to 1.' : 'Show the hint when the level starts.',
      });
    }
    const quitters = pop.filter((d) => d.exit?.level === id && !d.completed && at(d).first[i.mechanic] == null);
    if (quitters.length / pop.length >= 0.08) {
      const z = topZone(id, quitters.map((d) => d.exit));
      out.push({
        rule: 2,
        text: `${pct(quitters.length / pop.length)} quit without learning it${z ? `, ${pct(z.share)} of them at the ${z.zone.name}` : ''}.`,
        refs: [ref(z?.zone.code)].filter(Boolean),
        fix: z?.zone.fix || null,
      });
    }
  }

  if (i.kind === 'complete_time' && e.status !== 'pass') {
    if ((e.slow ?? 0) >= (e.fast ?? 0)) {
      const z = topZone(id, pop.flatMap((d) => at(d).idle));
      out.push({
        rule: 3,
        text: `${pct(e.slow)} took longer than ${dur(i.max)}${z ? `; players idled most at the ${z.zone.name} (${pct(z.share)})` : ''}.`,
        refs: [ref(z?.zone.code)].filter(Boolean),
        fix: z?.zone.fix || null,
      });
    } else {
      out.push({ rule: 4, text: `${pct(e.fast)} cleared it in under ${dur(i.min)}; the level may be easier than intended.`, refs: [], fix: null });
    }
  }

  if (i.kind === 'discover_secret' && e.status !== 'pass') {
    const low = e.rate * 100 < i.min;
    out.push({
      rule: 5,
      text: low ? `Only ${pct(e.rate)} found the hidden room.` : `${pct(e.rate)} found the hidden room, more than intended; the entrance may be too obvious.`,
      refs: [ref('cracked_wall')],
      fix: low ? 'Let light or falling debris show through the crack so it can be seen from the main path.' : 'Bring the colour of the crack closer to the plain wall.',
    });
  }

  if (i.kind === 'max_deaths' && e.status !== 'pass') {
    const deaths = pop.flatMap((d) => at(d).deaths);
    const z = topZone(id, deaths);
    if (z) {
      out.push({
        rule: 6,
        text: `${pct(z.share)} of deaths on this level happen at the ${z.zone.name}.`,
        refs: [ref(z.zone.code)].filter(Boolean),
        fix: z.zone.fix || null,
      });
    }
  }

  if (i.kind === 'reach_end' && e.status !== 'pass') {
    const rows = analysis.funnel.rows;
    let worst = null;
    for (let k = 1; k < rows.length; k++) {
      const drop = (rows[k - 1].v - rows[k].v) / (analysis.funnel.n || 1);
      if (!worst || drop > worst.drop) worst = { drop, at: rows[k - 1] };
    }
    if (worst) {
      const L = LEVELS.find((l) => l.id === worst.at.id);
      out.push({
        rule: 7,
        text: `The biggest drop-off is at ${worst.at.id}${L ? ` ${L.name}` : ''}: ${pct(worst.drop)} of players leave there.`,
        refs: [],
        fix: `Fix the gap at ${worst.at.id} first; the completion rate will follow.`,
      });
    }
  }

  // Bias check: developer-only numbers flatter the build.
  const { player, dev } = e.byType;
  if (player.n >= 10 && dev.n >= 10 && player.rate != null && dev.rate != null && dev.rate - player.rate >= 0.15) {
    out.push({
      rule: 8,
      text: `Developers reach ${pct(dev.rate)}, regular players only ${pct(player.rate)}. Testing only with the team overstates it.`,
      refs: [],
      fix: null,
    });
  }
  return out;
}

export { ZONES };
