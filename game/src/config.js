// Mudfield 500 — every tuning number, colour and track definition in one place.
//
// The playfield is a fixed 1280x720 logical view onto a larger karting world; the
// camera follows the player kart, so nothing here depends on the window size.
// Editing a number here retunes the whole game: physics, items, the circuit and
// the palette all read from this module, and no other module hard-codes a magic
// value that matters for balance. The track is defined by control points only;
// track.js turns them into the dense centerline the simulation actually uses.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps needed to finish the race. */
export const LAPS_TO_WIN = 2;

/** Karts on the grid: the player plus three rivals. */
export const RIVALS = 3;

/** The circuit: control points (world coordinates) and the road's half width. */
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

// Kart physics. `turnRate` is a cap on heading change per second, scaled by
// speed in driveKart; `offTrackDrag` bleeds speed off the road so cutting a
// corner is never free; `radius` is kept here for future collision work.
/** Kart physics, shared by the player and the AI, so rivals drive the same car. */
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

// Item effects, keyed by the kind an item box hands out. `spin` makes the
// banana also rotate the kart visually while the slowdown lasts. The
// speedMultiplier applies to both acceleration and the cap, so boost and
// banana change how the kart drives, not just how fast it goes.
/** Item effects, keyed by the kind an item box hands out. */
export const ITEMS = {
  boost: { label: 'BOOST', duration: 1.6, speedMultiplier: 1.65 },
  banana: { label: 'BANANA', duration: 0.9, speedMultiplier: 0.55, spin: true },
  star: { label: 'STAR', duration: 4.0, speedMultiplier: 1.15 },
};

// The countdown gives the player a moment to read the grid before the
// race runs. It is part of the world state, not a render effect, so the
// staged screenshots replay the same three seconds.
/** Countdown before the race starts, in seconds. */
export const COUNTDOWN_SECONDS = 3;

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
  rival: ['#4fc3f7', '#e5534b', '#8fc97a'],
};

// One font stack for every text draw, so the HUD, title and results share
// the same look on any system. No webfonts: the game must stay offline.
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
