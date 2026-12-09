// Sample project used by the developer console. Geometry is in tile units.

export const MECHANICS = {
  jump: 'jump',
  wall_grab: 'wall grab',
  dash: 'dash',
};

export const LEVELS = [
  {
    id: 'L1', name: 'Entrance', w: 60, h: 16,
    spawn: [2, 12], exit: [57, 12],
    rects: [
      { t: 'solid', x: 0, y: 13, w: 14, h: 3 },
      { t: 'solid', x: 17, y: 13, w: 10, h: 3 },
      { t: 'solid', x: 30, y: 11, w: 6, h: 5 },
      { t: 'solid', x: 39, y: 13, w: 21, h: 3 },
      { t: 'spike', x: 14, y: 15, w: 3, h: 1 },
      { t: 'spike', x: 27, y: 15, w: 3, h: 1 },
      { t: 'spike', x: 36, y: 15, w: 3, h: 1 },
    ],
    deathSpots: [
      { x: 15.5, y: 14.6, r: 0.8, w: 2, cause: 'spike' },
      { x: 28.5, y: 14.6, r: 0.8, w: 1, cause: 'spike' },
      { x: 37.5, y: 14.6, r: 0.8, w: 3, cause: 'spike' },
    ],
    idleSpots: [{ x: 35, y: 10, r: 1.5 }],
    exitSpots: [{ x: 6, y: 12, r: 3, w: 2 }, { x: 34, y: 10, r: 2, w: 1 }],
  },
  {
    id: 'L2', name: 'The Shaft', w: 48, h: 24,
    spawn: [2, 19], exit: [46, 19],
    rects: [
      { t: 'solid', x: 0, y: 20, w: 22, h: 4 },
      { t: 'solid', x: 12, y: 0, w: 2, h: 15 },
      { t: 'solid', x: 20, y: 4, w: 2, h: 16 },
      { t: 'solid', x: 22, y: 4, w: 14, h: 2 },
      { t: 'solid', x: 34, y: 20, w: 14, h: 4 },
      { t: 'spike', x: 16, y: 19, w: 4, h: 1 },
      { t: 'spike', x: 38, y: 19, w: 3, h: 1 },
      { t: 'hint', x: 15, y: 16, w: 1, h: 1 },
    ],
    deathSpots: [
      { x: 18, y: 19.4, r: 1.2, w: 6, cause: 'spike' },
      { x: 39.5, y: 19.4, r: 0.8, w: 1, cause: 'spike' },
    ],
    idleSpots: [{ x: 15, y: 20, r: 1.2, w: 4 }, { x: 9, y: 20, r: 2, w: 1 }],
    exitSpots: [{ x: 15, y: 20, r: 1.2, w: 6 }, { x: 8, y: 20, r: 3, w: 1 }, { x: 30, y: 4, r: 3, w: 1 }],
  },
  {
    id: 'L3', name: 'Underground River', w: 64, h: 18,
    spawn: [2, 11], exit: [62, 11],
    rects: [
      { t: 'solid', x: 0, y: 12, w: 18, h: 6 },
      { t: 'solid', x: 25, y: 12, w: 11, h: 6 },
      { t: 'solid', x: 43, y: 12, w: 9, h: 6 },
      { t: 'solid', x: 58, y: 12, w: 6, h: 6 },
      { t: 'water', x: 18, y: 14, w: 7, h: 4 },
      { t: 'water', x: 36, y: 14, w: 7, h: 4 },
      { t: 'water', x: 52, y: 14, w: 6, h: 4 },
      { t: 'hint', x: 14, y: 10, w: 1, h: 1 },
    ],
    deathSpots: [
      { x: 22, y: 14.6, r: 1.5, w: 2, cause: 'water' },
      { x: 40, y: 14.6, r: 1.8, w: 4, cause: 'water' },
      { x: 55, y: 14.6, r: 1.2, w: 1, cause: 'water' },
    ],
    idleSpots: [{ x: 34, y: 12, r: 1.5, w: 2 }, { x: 16, y: 12, r: 1.5, w: 1 }],
    exitSpots: [{ x: 33, y: 12, r: 2, w: 3 }, { x: 10, y: 12, r: 4, w: 1 }],
  },
  {
    // The hidden room sits behind a fake wall to the left of the spawn, off the main path.
    id: 'L4', name: 'Stalactite Hall', w: 56, h: 22,
    spawn: [13, 17], exit: [53, 17],
    rects: [
      { t: 'solid', x: 0, y: 18, w: 56, h: 4 },
      { t: 'solid', x: 0, y: 0, w: 56, h: 1 },
      { t: 'solid', x: 0, y: 1, w: 12, h: 9 },
      { t: 'solid', x: 0, y: 10, w: 1, h: 8 },
      { t: 'fake', x: 11, y: 10, w: 1, h: 8 },
      { t: 'solid', x: 14, y: 15, w: 5, h: 1 },
      { t: 'solid', x: 22, y: 12, w: 5, h: 1 },
      { t: 'solid', x: 40, y: 15, w: 4, h: 3 },
      { t: 'spike', x: 18, y: 17, w: 14, h: 1 },
      { t: 'secret', x: 1, y: 10, w: 10, h: 8 },
    ],
    deathSpots: [
      { x: 25, y: 17.4, r: 2.5, w: 4, cause: 'stalactite' },
      { x: 30, y: 17.4, r: 1.2, w: 1, cause: 'stalactite' },
    ],
    idleSpots: [{ x: 24, y: 12, r: 1.5, w: 2 }, { x: 16, y: 15, r: 1.5, w: 1 }],
    exitSpots: [{ x: 24, y: 12, r: 2, w: 2 }, { x: 25, y: 17, r: 3, w: 2 }, { x: 14, y: 18, r: 2, w: 1 }],
    secret: { x: 6, y: 18, r: 2 },
  },
  {
    id: 'L5', name: 'Exit', w: 50, h: 16,
    spawn: [2, 12], exit: [47, 11],
    rects: [
      { t: 'solid', x: 0, y: 13, w: 12, h: 3 },
      { t: 'solid', x: 15, y: 11, w: 7, h: 5 },
      { t: 'solid', x: 25, y: 9, w: 6, h: 7 },
      { t: 'solid', x: 35, y: 12, w: 15, h: 4 },
      { t: 'spike', x: 12, y: 15, w: 3, h: 1 },
      { t: 'spike', x: 22, y: 15, w: 3, h: 1 },
      { t: 'spike', x: 31, y: 15, w: 4, h: 1 },
    ],
    deathSpots: [
      { x: 13.5, y: 14.6, r: 1, w: 1 , cause: 'spike' },
      { x: 23.5, y: 14.6, r: 1, w: 2, cause: 'spike' },
      { x: 33, y: 14.6, r: 1, w: 3, cause: 'spike' },
    ],
    idleSpots: [{ x: 28, y: 8, r: 1.5 }],
    exitSpots: [{ x: 28, y: 8, r: 2, w: 1 }, { x: 8, y: 12, r: 3, w: 1 }],
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id);

// Code locations the console can point to. In the product these come from the code-reading step.
export const CODE = {
  wall_grab_hint: { file: 'levels/level_02/hint_trigger.gd', line: 12, code: 'const DEATHS_BEFORE_HINT := 3' },
  wall_grab_input: { file: 'player/player.gd', line: 158, code: 'if is_on_wall_only() and Input.is_action_pressed("grab"):' },
  shaft_wall: { file: 'levels/level_02/level_02.tscn', line: 88, code: '[node name="ShaftWall" type="StaticBody2D" parent="Geometry"]' },
  dash_sign: { file: 'levels/level_03/tutorial_sign.gd', line: 8, code: '@export var show_on_enter := true' },
  river_gap: { file: 'levels/level_03/level_03.tscn', line: 141, code: '[node name="RiverGap2" parent="Water" instance=ExtResource("4")]' },
  cracked_wall: { file: 'levels/level_04/level_04.tscn', line: 214, code: '[node name="CrackedWall" parent="Walls" instance=ExtResource("7")]' },
  stalactite: { file: 'levels/level_04/level_04.tscn', line: 176, code: '[node name="Stalagmites" parent="Hazards" instance=ExtResource("3")]' },
  l1_pit: { file: 'levels/level_01/level_01.tscn', line: 63, code: '[node name="Pit3" parent="Hazards" instance=ExtResource("3")]' },
  l5_spikes: { file: 'levels/level_05/level_05.tscn', line: 97, code: '[node name="SpikeRow3" parent="Hazards" instance=ExtResource("3")]' },
  level_end: { file: 'scripts/level_base.gd', line: 41, code: 'func _on_exit_body_entered(body: Node2D) -> void:' },
};

// Data collected without touching game code.
export const AUTO_TRACKS = [
  { id: 'position', name: 'Position', spec: 'every 0.5 s' },
  { id: 'idle', name: 'Idle and lost', spec: '8 s without real movement' },
  { id: 'input', name: 'Input rhythm', spec: 'time between key presses' },
  { id: 'exit', name: 'Exit point', spec: 'when the tab closes' },
  { id: 'perf', name: 'Frame drops and crashes', spec: '< 30 fps' },
];

// Events that need one line added to game code. `diff` is the planned patch.
export const CODE_EVENTS = [
  {
    id: 'level_start', file: 'scripts/level_base.gd', line: 18, fn: '_ready',
    diff: {
      start: 15,
      lines: [
        [' ', 'func _ready() -> void:'],
        [' ', '\tspawn_point = $Spawn.global_position'],
        [' ', '\t_player.global_position = spawn_point'],
        ['+', '\tPlaytest.level_start(level_id)'],
        [' ', '\t_connect_checkpoints()'],
      ],
    },
  },
  {
    id: 'level_end', file: 'scripts/level_base.gd', line: 42, fn: '_on_exit_body_entered',
    diff: {
      start: 41,
      lines: [
        [' ', 'func _on_exit_body_entered(body: Node2D) -> void:'],
        [' ', '\tif body != _player: return'],
        ['+', '\tPlaytest.level_end(level_id, {"deaths": _deaths})'],
        [' ', '\tlevel_completed.emit(level_id)'],
      ],
    },
  },
  {
    id: 'death', file: 'player/player.gd', line: 213, fn: 'die',
    diff: {
      start: 212,
      lines: [
        [' ', 'func die(cause: StringName) -> void:'],
        ['+', '\tPlaytest.death(global_position, cause)'],
        [' ', '\tstate = State.DEAD'],
        [' ', '\t$DeathParticles.emitting = true'],
      ],
    },
  },
  {
    id: 'first_use:jump', file: 'player/player.gd', line: 132, fn: '_physics_process',
    diff: {
      start: 130,
      lines: [
        [' ', '\tif Input.is_action_just_pressed("jump") and is_on_floor():'],
        [' ', '\t\tvelocity.y = JUMP_VELOCITY'],
        ['+', '\t\tPlaytest.first_use(&"jump")'],
      ],
    },
  },
  {
    id: 'first_use:wall_grab', file: 'player/player.gd', line: 160, fn: '_physics_process',
    diff: {
      start: 158,
      lines: [
        [' ', '\tif is_on_wall_only() and Input.is_action_pressed("grab"):'],
        [' ', '\t\t_start_wall_grab()'],
        ['+', '\t\tPlaytest.first_use(&"wall_grab")'],
      ],
    },
  },
  {
    id: 'first_use:dash', file: 'player/player.gd', line: 186, fn: '_physics_process',
    diff: {
      start: 184,
      lines: [
        [' ', '\tif Input.is_action_just_pressed("dash") and _can_dash:'],
        [' ', '\t\t_dash(Input.get_axis("left", "right"))'],
        ['+', '\t\tPlaytest.first_use(&"dash")'],
      ],
    },
  },
  {
    id: 'secret_enter', file: 'levels/level_04/secret_area.gd', line: 10, fn: '_on_body_entered',
    diff: {
      start: 9,
      lines: [
        [' ', 'func _on_body_entered(body: Node2D) -> void:'],
        ['+', '\tPlaytest.event(&"secret_enter", {"area": name})'],
        [' ', '\t$Reveal.play("open")'],
      ],
    },
  },
  {
    id: 'hint_shown', file: 'ui/hint_popup.gd', line: 28, fn: 'show_hint',
    diff: {
      start: 26,
      lines: [
        [' ', 'func show_hint(hint_id: StringName) -> void:'],
        [' ', '\t$Label.text = tr(hint_id)'],
        ['+', '\tPlaytest.event(&"hint_shown", {"hint": hint_id})'],
        [' ', '\t$Anim.play("in")'],
      ],
    },
  },
  {
    id: 'wishlist_click', file: 'ui/end_screen.gd', line: 34, fn: '_on_wishlist_pressed',
    diff: {
      start: 33,
      lines: [
        [' ', 'func _on_wishlist_pressed() -> void:'],
        ['+', '\tPlaytest.event(&"wishlist_click")'],
        [' ', '\tOS.shell_open(STEAM_URL)'],
      ],
    },
  },
  {
    id: 'checkpoint', file: 'scripts/checkpoint.gd', line: 16, fn: '_on_body_entered',
    diff: {
      start: 15,
      lines: [
        [' ', 'func _on_body_entered(body: Node2D) -> void:'],
        ['+', '\tPlaytest.event(&"checkpoint", {"id": checkpoint_id})'],
        [' ', '\tactivated.emit(self)'],
      ],
    },
  },
  {
    id: 'pause_open', file: 'ui/pause_menu.gd', line: 21, fn: 'open',
    diff: {
      start: 20,
      lines: [
        [' ', 'func open() -> void:'],
        ['+', '\tPlaytest.event(&"pause_open")'],
        [' ', '\tget_tree().paused = true'],
      ],
    },
  },
];

export const DEFAULT_EVENT_STATUS = Object.fromEntries(
  CODE_EVENTS.map((e) => [e.id, e.id === 'checkpoint' || e.id === 'pause_open' ? 'pending' : 'applied']),
);

export const DEFAULT_INTENTS = [
  { id: 'i1', level: 'L1', kind: 'complete_time', min: 60, max: 120, target: 70 },
  { id: 'i2', level: 'L2', kind: 'learn_mechanic', mechanic: 'wall_grab', within: 180, target: 70 },
  { id: 'i3', level: 'L2', kind: 'max_deaths', max: 3 },
  { id: 'i4', level: 'L3', kind: 'learn_mechanic', mechanic: 'dash', within: 60, target: 80 },
  { id: 'i5', level: 'L3', kind: 'complete_time', min: 120, max: 240, target: 60 },
  { id: 'i6', level: 'L4', kind: 'discover_secret', min: 30, max: 60 },
  { id: 'i7', level: 'L5', kind: 'reach_end', target: 50 },
];

// Simulation parameters describe what each build actually did; they drive the sample sessions.
export const DEFAULT_ROUNDS = [
  {
    id: 'R1', build: 'v0.3.0', start: '2026-10-05', end: '2026-10-12', status: 'settled', n: 58, seed: 101,
    params: { devShare: 0.6, hintDeaths: 3, dashSignEarly: false, secretVis: 0.10 },
  },
  {
    id: 'R2', build: 'v0.4.0', start: '2026-10-26', end: '2026-11-02', status: 'settled', n: 131, seed: 202,
    params: { devShare: 0.4, hintDeaths: 3, dashSignEarly: false, secretVis: 0.12 },
  },
  {
    id: 'R3', build: 'v0.4.2', start: '2026-11-14', end: '2026-11-21', status: 'settled', n: 188, seed: 303,
    params: { devShare: 0.27, hintDeaths: 3, dashSignEarly: true, secretVis: 0.13 },
  },
  {
    // hintDeaths 0: the wall-grab hint shows as soon as the player reaches the shaft.
    id: 'R4', build: 'v0.4.3', start: '2026-11-28', end: '2026-12-05', status: 'active', n: 176, seed: 460,
    params: { devShare: 0.25, hintDeaths: 0, dashSignEarly: true, secretVis: 0.13, experiment: { id: 'x1', secretVisB: 0.2 } },
  },
];

// A/B tests on values the game reads through Playtest.tunable(). Players in the round are split
// evenly; the intent named here decides which value is better.
export const DEFAULT_EXPERIMENTS = [
  { id: 'x1', round: 'R4', tunable: 'crack_glow', a: '0.0', b: '0.6', intentId: 'i6', note: 'light through the crack' },
];

// What the playable build does differently per version.
export const BUILD_CONFIG = {
  'v0.4.2': { deathsBeforeHint: 3 },
  'v0.4.3': { deathsBeforeHint: 0 },
};

export const PROJECT = {
  id: 'cave-echo',
  name: 'Cave Echo',
  engine: 'Godot 4.3',
};

// Named areas used to describe where things happen. `code` points into CODE.
export const ZONES = {
  L1: [
    { name: 'third pit', x: 35, y: 11, w: 5, h: 5, code: 'l1_pit', fix: 'Narrow the third pit by 1 tile, or add a foothold before it.' },
    { name: 'first pit', x: 13, y: 11, w: 5, h: 5, code: 'l1_pit' },
    { name: 'start', x: 0, y: 8, w: 12, h: 5 },
  ],
  L2: [
    { name: 'bottom of the shaft', x: 14, y: 14, w: 6, h: 6, code: 'shaft_wall', fix: 'Add a low wall that can only be climbed with wall grab before the tall one, so players practise where there are no spikes.' },
    { name: 'right-hand spikes', x: 36, y: 16, w: 6, h: 4 },
    { name: 'starting ledge', x: 0, y: 14, w: 12, h: 6 },
    { name: 'upper passage', x: 22, y: 0, w: 14, h: 6 },
  ],
  L3: [
    { name: 'second river gap', x: 35, y: 9, w: 9, h: 9, code: 'river_gap', fix: 'Shorten the second river gap by 2 tiles, or float a log in the middle.' },
    { name: 'first river gap', x: 17, y: 9, w: 10, h: 9, code: 'river_gap' },
    { name: 'third river gap', x: 51, y: 9, w: 8, h: 9, code: 'river_gap' },
  ],
  L4: [
    { name: 'stalactite field', x: 18, y: 12, w: 14, h: 7, code: 'stalactite', fix: 'Add a foothold in the middle of the stalactite field, or widen the second platform by 2 tiles.' },
    { name: 'second platform', x: 21, y: 8, w: 7, h: 5 },
    { name: 'hidden room', x: 1, y: 10, w: 10, h: 8, code: 'cracked_wall' },
  ],
  L5: [
    { name: 'last row of spikes', x: 30, y: 12, w: 6, h: 4, code: 'l5_spikes', fix: 'Cut the last row of spikes to 3 tiles, or widen the platform before it by 1 tile.' },
    { name: 'middle spikes', x: 21, y: 12, w: 6, h: 4, code: 'l5_spikes' },
    { name: 'first row of spikes', x: 11, y: 12, w: 6, h: 4, code: 'l5_spikes' },
  ],
};

export function zoneOf(levelId, x, y) {
  return (ZONES[levelId] || []).find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) || null;
}
