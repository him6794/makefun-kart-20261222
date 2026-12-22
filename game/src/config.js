// Mudfield 500 tuning. One module owns every number the game uses: field size, physics,
// item effects, the circuit definition and the colour scheme. Changing a rule here is the
// only place a balance tweak should ever land.
export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step (seconds). The loop ticks this often regardless of display rate. */
export const STEP = 1 / 60;

/** How many laps separate the grid from the chequered flag. */
export const LAPS_TO_WIN = 3;

/** Rivals sharing the grid with the player (six karts in total). */
export const RIVALS = 5;

/** The circuit itself: control points in world coordinates plus the road's half width. */
export const TRACK = {
  halfWidth: 70,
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

/** Shared kart physics: acceleration, braking, drag, turning and collision radius. */
export const KART = {
  maxSpeed: 460,
  reverseMax: 160,
  accel: 340,
  brake: 520,
  drag: 0.6,
  turnRate: 2.6,
  offTrackDrag: 1.6,
  radius: 16,
};

/** What an item box can hand out, and what each one does while active. */
export const ITEMS = {
  boost: { label: 'BOOST', duration: 1.6, speedMultiplier: 1.65 },
  banana: { label: 'BANANA', duration: 0.9, speedMultiplier: 0.55, spin: true },
  star: { label: 'STAR', duration: 4.0, speedMultiplier: 1.15 },
};

/** Seconds of lights-out before the grid moves. */
export const COUNTDOWN_SECONDS = 3;

/** World units per second rendered as km/h on the HUD. */
export const HUD_SPEED_FACTOR = 0.24;

// The palette is deliberately flat: no gradients, no textures. The whole
// visual identity is the muted green world, the dark road, and one yellow
// accent used for the player kart, panel edges and item prompts, so the
// player stands out at a glance in both the game and the minimap.
// The palette: one muted green/road world with a single yellow accent
// (the player's kart, panel edges, item prompts) so the player stands out
// at a glance in both the game and the minimap.
export const PALETTE = {
  grass: '#2e5a2e',
  grassDark: '#265026',
  road: '#3c3f45',
  roadEdge: '#e8d44d',
  kerb: '#d94f4f',
  kerbWhite: '#e8e2d2',
  finish: '#111111',
  finishLight: '#e8e2d2',
  water: '#2e5a7a',
  panel: '#14161c',
  panelEdge: '#e8d44d',
  text: '#f2efe4',
  muted: '#a8a294',
  player: '#e8d44d',
  rival: ['#4fc3f7', '#e5534b', '#8fc97a', '#c586f0', '#f2a65a'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
