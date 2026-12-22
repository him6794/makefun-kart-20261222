// Race state for Mudfield 500: six karts, item boxes, laps and the countdown. This module
// knows nothing about pixels or key events — render.js draws what it reports, input.js
// steers the player kart through the `controls` object. Every kart is a point with a
// heading and a speed; the track module keeps progress honest.
import { COUNTDOWN_SECONDS, ITEMS, KART, LAPS_TO_WIN, RIVALS, TRACK } from './config.js';
import { TRACK_LENGTH, gridSpawn, nearestOnTrack, pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISHED = 'finished';

export const RIVAL_NAMES = ['RUBY', 'AZURE', 'VERDE', 'VIOLET', 'EMBER'];
const ITEM_KINDS = Object.keys(ITEMS);

// Deterministic pseudo-random stream: screenshots and replays from the same seed agree.
// Rivals draw their skill from this stream at spawn, so a given seed always fields the
// same five opponents in the same order.
let rngState = 0x9e3779b9;
function rng() {
  rngState ^= rngState << 13;
  rngState ^= rngState >>> 17;
  rngState ^= rngState << 5;
  return (rngState >>> 0) / 4294967296;
}

function spawnKart(index, isPlayer) {
  const slot = gridSpawn(Math.floor(index / 2), index % 2);
  return {
    index,
    isPlayer,
    name: isPlayer ? 'YOU' : RIVAL_NAMES[index - 1],
    x: slot.x,
    y: slot.y,
    angle: slot.angle,
    speed: 0,
    lap: 1,
    progress: slot.s,
    finished: false,
    finishTime: null,
    heldItem: null,
    effect: null,
    spin: 0,
    offTrack: false,
    controls: { up: false, down: false, left: false, right: false, use: false },
    ai: { skill: 0.80 + rng() * 0.19, nextUseAt: 1 },
  };
}

export function createWorld() {
  return {
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    elapsed: 0,
    paused: false,
    muted: false,
    karts: [],
    itemBoxes: [],
    message: 'Arrows / WASD to drive. Press E or Space to use an item. First to 3 laps wins.',
    bestTime: null,
  };
}

export function reset(world) {
  const fresh = createWorld();
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
  rngState = 0x9e3779b9;
  world.karts = [];
  for (let i = 0; i <= RIVALS; i += 1) world.karts.push(spawnKart(i, i === 0));
  world.itemBoxes = scatterItemBoxes();
  try {
    const raw = localStorage.getItem('mudfield-500.best');
    world.bestTime = raw === null ? null : Number(raw);
  } catch {
    world.bestTime = null;
  }
}

export function startRace(world) {
  reset(world);
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = COUNTDOWN_SECONDS;
}

export function togglePause(world) {
  if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) world.paused = !world.paused;
}

export function toggleMute(world) {
  world.muted = !world.muted;
}

function scatterItemBoxes() {
  const boxes = [];
  for (let s = 400; s < TRACK_LENGTH - 400; s += 620) {
    const road = pointAt(s);
    const lateral = s % 1240 < 620 ? -TRACK.halfWidth * 0.4 : TRACK.halfWidth * 0.4;
    boxes.push({ x: road.x + road.nx * lateral, y: road.y + road.ny * lateral, s, taken: false, respawn: 0 });
  }
  return boxes;
}

function turnToward(kart, wanted, dt) {
  let delta = wanted - kart.angle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const authority = KART.turnRate * dt * (0.55 + 0.45 * Math.min(1, Math.abs(kart.speed) / 200));
  kart.angle += Math.max(-authority, Math.min(authority, delta));
}

function applyThrottle(kart, dt) {
  const effect = kart.effect;
  const boost = effect ? ITEMS[effect.kind].speedMultiplier : 1;
  if (kart.controls.up) {
    kart.speed += KART.accel * dt * boost;
  } else if (kart.controls.down) {
    kart.speed -= (kart.speed > 0 ? KART.brake : KART.accel * 0.7) * dt;
  } else {
    kart.speed -= Math.sign(kart.speed) * KART.drag * Math.abs(kart.speed) * dt * 0.4;
  }
  kart.speed = Math.max(-KART.reverseMax, Math.min(KART.maxSpeed * boost, kart.speed));
}

function moveKart(kart, dt) {
  if (kart.controls.left) turnToward(kart, kart.angle - 1, dt);
  if (kart.controls.right) turnToward(kart, kart.angle + 1, dt);
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  if (kart.effect && ITEMS[kart.effect.kind].spin) kart.spin += dt * 9;
  else kart.spin = 0;
}

function resolveKartBumps(world) {
  const karts = world.karts;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const contact = KART.radius * 2;
      if (dist > 0 && dist < contact) {
        const shove = ((contact - dist) / 2) * 0.6;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * shove;
        a.y -= uy * shove;
        b.x += ux * shove;
        b.y += uy * shove;
        const shared = (a.speed + b.speed) / 2;
        a.speed = a.speed * 0.9 + shared * 0.1;
        b.speed = b.speed * 0.9 + shared * 0.1;
      }
    }
  }
}

function pilotRival(kart, world) {
  const near = nearestOnTrack(kart.x, kart.y, kart.progress);
  const look = pointAt(near.s + 160 + Math.abs(kart.speed) * 0.35);
  const controls = kart.controls;
  controls.up = true;
  controls.down = false;
  controls.left = false;
  controls.right = false;
  let delta = look.angle - kart.angle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  if (delta < -0.08) controls.left = true;
  else if (delta > 0.08) controls.right = true;
  const ceiling = KART.maxSpeed * kart.ai.skill * (near.distance > TRACK.halfWidth * 0.8 ? 0.55 : 1);
  if (kart.speed > ceiling) controls.up = false;
  if (kart.heldItem && world.elapsed > kart.ai.nextUseAt) {
    controls.use = true;
    kart.ai.nextUseAt = world.elapsed + 2.5 + rng() * 2;
  }
}

function activateItem(kart) {
  if (!kart.heldItem || kart.effect) return;
  kart.effect = { kind: kart.heldItem, timeLeft: ITEMS[kart.heldItem].duration };
  kart.heldItem = null;
}

function advanceLapTracking(kart, world) {
  const near = nearestOnTrack(kart.x, kart.y, kart.progress);
  let delta = near.s - kart.progress;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  kart.progress += delta;
  kart.offTrack = near.distance > TRACK.halfWidth;
  if (kart.progress < 0) kart.progress += TRACK_LENGTH;
  if (kart.progress >= TRACK_LENGTH) {
    kart.progress -= TRACK_LENGTH;
    kart.lap += 1;
    if (kart.lap > LAPS_TO_WIN && !kart.finished) {
      kart.finished = true;
      kart.finishTime = world.elapsed;
      if (kart.isPlayer && world.screen === SCREEN_RACE) finishRace(world, kart);
    }
  }
  return near;
}

// End the race when the player finishes: freeze the screen on the results
// and remember the best finish time in local storage, guarded so a
// headless capture without storage still finishes cleanly.
function finishRace(world, player) {
  world.screen = SCREEN_FINISHED;
  if (world.bestTime === null || player.finishTime < world.bestTime) {
    world.bestTime = player.finishTime;
    try {
      localStorage.setItem('mudfield-500.best', String(Math.round(player.finishTime)));
    } catch {
      // Storage may be unavailable; the finish still counts.
    }
  }
}

export function tick(world, dt) {
  if (world.paused) return;
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) world.screen = SCREEN_RACE;
    return;
  }
  if (world.screen !== SCREEN_RACE) return;
  world.elapsed += dt;
  for (const kart of world.karts) {
    if (!kart.isPlayer) pilotRival(kart, world);
    if (kart.controls.use) {
      activateItem(kart);
      kart.controls.use = false;
    }
    applyThrottle(kart, dt);
    moveKart(kart, dt);
    if (kart.effect) {
      kart.effect.timeLeft -= dt;
      if (kart.effect.timeLeft <= 0) kart.effect = null;
    }
    const near = advanceLapTracking(kart, world);
    if (near.distance > TRACK.halfWidth) {
      kart.speed *= Math.max(0, 1 - KART.offTrackDrag * dt);
    }
    for (const item of world.itemBoxes) {
      if (item.taken || kart.heldItem) continue;
      if (Math.hypot(item.x - kart.x, item.y - kart.y) < 34) {
        item.taken = true;
        item.respawn = world.elapsed + 6;
        kart.heldItem = ITEM_KINDS[Math.floor(rng() * ITEM_KINDS.length)];
      }
    }
  }
  resolveKartBumps(world);
  for (const item of world.itemBoxes) {
    if (item.taken && world.elapsed >= item.respawn) item.taken = false;
  }
}

/** Race position, 1st through 6th, by laps then progress. */
export function positionOf(world, kart) {
  const ranked = [...world.karts].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return (b.lap - a.lap) || (b.progress - a.progress);
  });
  return ranked.indexOf(kart) + 1;
}

// The player is always kart index 0, so every module that needs the
// player (render camera, HUD, input) goes through this one accessor
// instead of indexing the karts array directly.
export function playerKart(world) {
  return world.karts[0];
}
