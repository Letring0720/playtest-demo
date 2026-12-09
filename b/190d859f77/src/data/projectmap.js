// What the editor plugin sends for each uploaded build: structure and tunable values only.
// No function bodies, art or audio. Values here are those of v0.4.2; other builds override them.

const BASE = {
  inputs: ['left', 'right', 'up', 'down', 'jump', 'grab', 'dash', 'pause'],
  scenes: [
    { path: 'player/player.tscn', root: 'Player (CharacterBody2D)', nodes: ['Sprite (AnimatedSprite2D)', 'Hitbox (CollisionShape2D)', 'DeathParticles (GPUParticles2D)'] },
    { path: 'levels/level_01/level_01.tscn', root: 'Level01 (Node2D)', nodes: ['Spawn (Marker2D)', 'Hazards/Pit1–3 (Area2D)', 'Exit (Area2D)'] },
    { path: 'levels/level_02/level_02.tscn', root: 'Level02 (Node2D)', nodes: ['Geometry/ShaftWall (StaticBody2D)', 'HintTrigger (Area2D)', 'Hazards/ShaftSpikes (Area2D)', 'Exit (Area2D)'] },
    { path: 'levels/level_03/level_03.tscn', root: 'Level03 (Node2D)', nodes: ['Water/RiverGap1–3 (Area2D)', 'TutorialSign (Area2D)', 'Exit (Area2D)'] },
    { path: 'levels/level_04/level_04.tscn', root: 'Level04 (Node2D)', nodes: ['Walls/CrackedWall (StaticBody2D)', 'SecretArea (Area2D)', 'Hazards/Stalagmites (Area2D)', 'Exit (Area2D)'] },
    { path: 'levels/level_05/level_05.tscn', root: 'Level05 (Node2D)', nodes: ['Hazards/SpikeRow1–3 (Area2D)', 'Exit (Area2D)'] },
    { path: 'ui/end_screen.tscn', root: 'EndScreen (Control)', nodes: ['WishlistButton (Button)'] },
  ],
  scripts: {
    'player/player.gd': {
      signals: [['died', 4]],
      consts: [['RUN_SPEED', '220.0', 6], ['JUMP_VELOCITY', '-430.0', 7], ['CLIMB_SPEED', '160.0', 8]],
      exports: [],
      funcs: [['_ready', 24], ['_physics_process', 118], ['die', 212], ['_start_wall_grab', 240], ['_dash', 262]],
    },
    'scripts/level_base.gd': {
      signals: [['level_completed', 3]],
      consts: [],
      exports: [['level_id', '&"L1"', 6]],
      funcs: [['_ready', 15], ['_connect_checkpoints', 30], ['_on_exit_body_entered', 41]],
    },
    'levels/level_02/hint_trigger.gd': {
      signals: [],
      consts: [['DEATHS_BEFORE_HINT', '3', 12]],
      exports: [['hint_id', '&"hint_wall_grab"', 9]],
      funcs: [['_on_body_entered', 18], ['_on_player_died', 24]],
    },
    'levels/level_03/tutorial_sign.gd': {
      signals: [],
      consts: [],
      exports: [['show_on_enter', 'true', 8]],
      funcs: [['_ready', 12], ['_on_body_entered', 16]],
    },
    'levels/level_04/secret_area.gd': { signals: [], consts: [], exports: [], funcs: [['_on_body_entered', 9]] },
    'levels/level_04/cracked_wall.gd': { signals: [], consts: [], exports: [['glow', 'Playtest.tunable(&"crack_glow", 0.0)', 7]], funcs: [['_ready', 10], ['_process', 16]] },
    'scripts/checkpoint.gd': { signals: [['activated', 3]], consts: [], exports: [['checkpoint_id', '0', 5]], funcs: [['_on_body_entered', 15]] },
    'ui/hint_popup.gd': { signals: [], consts: [], exports: [['show_seconds', 'Playtest.tunable(&"hint_seconds", 4.0)', 8]], funcs: [['show_hint', 26]] },
    'ui/end_screen.gd': { signals: [], consts: [['STEAM_URL', '"https://store.steampowered.com/app/…"', 5]], exports: [], funcs: [['_on_wishlist_pressed', 33]] },
    'ui/pause_menu.gd': { signals: [], consts: [], exports: [], funcs: [['open', 20]] },
  },
};

// Per build: { script: { consts|exports: { NAME: value } } }
const OVERRIDES = {
  'v0.3.0': {
    'player/player.gd': { consts: { JUMP_VELOCITY: '-410.0' } },
    'levels/level_03/tutorial_sign.gd': { exports: { show_on_enter: 'false' } },
  },
  'v0.4.0': {
    'levels/level_03/tutorial_sign.gd': { exports: { show_on_enter: 'false' } },
  },
  'v0.4.2': {},
  'v0.4.3': {
    'levels/level_02/hint_trigger.gd': { consts: { DEATHS_BEFORE_HINT: '0' } },
  },
};

export const MAPPED_BUILDS = Object.keys(OVERRIDES);

export function projectMap(build) {
  const o = OVERRIDES[build];
  if (!o) return null;
  const scripts = {};
  for (const [path, sc] of Object.entries(BASE.scripts)) {
    const ov = o[path] || {};
    scripts[path] = {
      ...sc,
      consts: sc.consts.map(([n, v, l]) => [n, ov.consts?.[n] ?? v, l]),
      exports: sc.exports.map(([n, v, l]) => [n, ov.exports?.[n] ?? v, l]),
    };
  }
  return { build, engine: 'Godot 4.3', inputs: BASE.inputs, scenes: BASE.scenes, scripts, tunables: tunablesOf(scripts) };
}

const TUNABLE = /Playtest\.tunable\(\s*&?"(\w+)"\s*,\s*([^)]+)\)/;

/** Values the game reads through Playtest.tunable(); the platform can set them per player. */
export function tunablesOf(scripts) {
  const out = [];
  for (const [file, sc] of Object.entries(scripts)) {
    for (const [name, value, line] of [...sc.consts, ...sc.exports]) {
      const m = TUNABLE.exec(String(value));
      if (m) out.push({ name: m[1], value: m[2].trim(), file, line, field: name });
    }
  }
  return out;
}

export const codeLine = (kind, name, value) => (kind === 'const' ? `const ${name} := ${value}` : `@export var ${name} := ${value}`);

/** What changed between two uploaded builds: tunable values and functions. */
export function mapDiff(a, b) {
  if (!a || !b) return [];
  const out = [];
  for (const [path, sb] of Object.entries(b.scripts)) {
    const sa = a.scripts[path];
    if (!sa) { out.push({ file: path, line: 1, kind: 'file', summary: `Added ${path}` }); continue; }
    for (const kind of ['consts', 'exports']) {
      const k = kind === 'consts' ? 'const' : 'export';
      for (const [n, v, l] of sb[kind]) {
        const prev = sa[kind].find(([pn]) => pn === n);
        if (prev && prev[1] !== v) {
          out.push({ file: path, line: l, kind: k, name: n, before: codeLine(k, n, prev[1]), after: codeLine(k, n, v), summary: `${n} ${prev[1]} → ${v}` });
        }
      }
    }
    for (const [n, l] of sb.funcs) if (!sa.funcs.some(([pn]) => pn === n)) out.push({ file: path, line: l, kind: 'func', name: n, summary: `Added ${n}()` });
    for (const [n, l] of sa.funcs) if (!sb.funcs.some(([pn]) => pn === n)) out.push({ file: path, line: l, kind: 'func', name: n, summary: `Removed ${n}()` });
  }
  return out;
}
