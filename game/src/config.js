// Mudfield 500 tuning. One module owns every number the game uses: field size, physics,
// item effects, drift boost, boost pads, shortcut zone, circuit definition, rival roster,
// and colour scheme. Changing a rule here is the single source of truth for balance.
export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step (seconds). The loop ticks this often regardless of display rate. */
export const STEP = 1 / 60;

/** How many laps separate the grid from the chequered flag. */
export const LAPS_TO_WIN = 3;

/** Rivals sharing the grid with the player (six karts in total). */
export const RIVALS = 5;

/** Rival names aligned 1:1 with PALETTE.rival colours. */
export const RIVAL_NAMES = ['AZURE', 'RUBY', 'VERDE', 'VIOLET', 'AMBER'];

/** The circuit itself: control points in world coordinates plus the road's half width. */
export const TRACK = {
  halfWidth: 88,
  controlPoints: [
    { x: 600, y: 1600 },
    { x: 1500, y: 1650 },
    { x: 2400, y: 1550 },
    { x: 2900, y: 1100 },
    { x: 2700, y: 550 },
    { x: 2100, y: 250 },
    { x: 1300, y: 180 },
    { x: 700, y: 320 },
    { x: 350, y: 750 },
    { x: 300, y: 1200 },
  ],
};

/** Arc-length positions (world units) of speed boost chevron pads on the asphalt. */
export const BOOST_PADS = [
  { s: 520, side: 0 },
  { s: 1760, side: -0.35 },
  { s: 3200, side: 0.35 },
  { s: 4650, side: 0 },
  { s: 5900, side: -0.2 },
];

/** Sandy dirt shortcut cutting across the top-right bend (reduced off-track drag). */
export const SHORTCUT = {
  from: { x: 2470, y: 470 },
  to: { x: 1940, y: 390 },
  halfWidth: 46,
};

/** Shared kart physics: acceleration, braking, drag, turning, drift and collision radius. */
export const KART = {
  maxSpeed: 470,
  reverseMax: 160,
  accel: 390,
  brake: 540,
  drag: 0.55,
  turnRate: 3.1,
  driftTurnBonus: 1.38,
  driftBoostThreshold: 0.75,
  driftBoostDuration: 0.85,
  driftBoostMultiplier: 1.38,
  padBoostDuration: 0.95,
  padBoostMultiplier: 1.48,
  offTrackDrag: 1.45,
  shortcutDrag: 0.25,
  radius: 17,
};

/** What an item box can hand out, and what each one does while active. */
export const ITEMS = {
  boost: { label: 'TURBO', duration: 1.6, speedMultiplier: 1.62, color: '#ff9d4d' },
  banana: { label: 'BANANA', duration: 0.95, speedMultiplier: 0.52, spin: true, color: '#ffe052' },
  star: { label: 'STAR', duration: 3.8, speedMultiplier: 1.24, color: '#6ee7ff' },
};

/** Seconds of lights-out before the grid moves. */
export const COUNTDOWN_SECONDS = 3;

/** World units per second rendered as km/h on the HUD. */
export const HUD_SPEED_FACTOR = 0.24;

export const PALETTE = {
  grass: '#326b36',
  grassDark: '#295b2d',
  road: '#3c4048',
  roadLight: '#494e58',
  shoulder: '#cfc5b0',
  shortcut: '#b89464',
  shortcutEdge: '#d9bc8e',
  kerb: '#d94444',
  kerbWhite: '#f2ede2',
  finish: '#14161c',
  finishLight: '#f4f0e6',
  water: '#2b6f9e',
  waterLight: '#4ea1d3',
  panel: '#12151c',
  panelEdge: '#f2c94c',
  boost: '#38e8ff',
  text: '#f5f2e8',
  muted: '#b3ad9f',
  player: '#f2c94c',
  rival: ['#4fc3f7', '#e5534b', '#7ad17b', '#c586f0', '#f2a65a'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
