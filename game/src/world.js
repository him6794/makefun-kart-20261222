// Mudfield 500 — the race simulation: karts, items, laps and the countdown.
//
// This module owns all state and all rules. It draws nothing and reads no
// keyboard: render.js reads this state, input.js feeds the player's controls.
// Karts are points with a heading and a speed; the track decides where the
// road ends, and the nearestOnTrack query keeps every kart honest about how
// far around the circuit it has got. The AI rivals run the same physics as the
// player, steered by a lookahead pilot, so the race is fair by construction.

import {
  COUNTDOWN_SECONDS,
  ITEMS,
  KART,
  LAPS_TO_WIN,
  RIVALS,
  TRACK,
} from './config.js';
import { TRACK_LENGTH, gridSpawn, nearestOnTrack, pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISHED = 'finished';

const ITEM_KINDS = Object.keys(ITEMS);
let rngState = 0x9e3779b9;

/** Deterministic xorshift PRNG: the same seed every race, so a shot replays exactly. */
function nextRandom() {
  rngState ^= rngState << 13;
  rngState ^= rngState >>> 17;
  rngState ^= rngState << 5;
  return (rngState >>> 0) / 4294967296;
}

// Build one kart on the starting grid. The player is index 0; rivals take
// the next rows and lanes behind the finish line, each with a name and a
// random skill in a narrow band so the field is competitive but beatable.
// Every kart starts with empty controls; the tick fills them in each step.
function makeKart(index, isPlayer) {
  const spawn = gridSpawn(Math.floor(index / 2), index % 2);
  return {
    index,
    isPlayer,
    name: isPlayer ? 'YOU' : ['RUBY', 'AZURE', 'VERDE'][index - 1],
    x: spawn.x,
    y: spawn.y,
    angle: spawn.angle,
    speed: 0,
    lap: 1,
    progress: spawn.s,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLap: null,
    heldItem: null,
    effect: null, // { kind, timeLeft }
    spin: 0,
    controls: { up: false, down: false, left: false, right: false, use: false },
    ai: { skill: 0.82 + nextRandom() * 0.16, nextUseAt: 1 },
  };
}

export function createWorld() {
  return {
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    elapsed: 0,
    karts: [],
    itemBoxes: [],
    message: 'Arrows / WASD to drive. Press E or Space to use an item. '
      + 'First to 2 laps wins.',
    bestTime: null,
    paused: false,
    muted: false,
  };
}

// Pause toggles only during a live race or countdown; on the title and
// results screens P does nothing, so it can never wedge a finished race.
export function togglePause(world) {
  if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) {
    world.paused = !world.paused;
  }
}

// Mute is a plain flag the sound module reads; it survives resets so a
// quiet player stays quiet into the next race.
export function toggleMute(world) {
  world.muted = !world.muted;
}

// Reset a world to a fresh grid: new karts, fresh item boxes, the PRNG
// back to its seed, and the stored best finish restored if one exists.
// startRace is reset plus the countdown; shots use startRace so a staged
// frame always comes from a real race start.
export function reset(world) {
  const fresh = createWorld();
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
  rngState = 0x9e3779b9;
  world.karts = [];
  for (let i = 0; i <= RIVALS; i += 1) world.karts.push(makeKart(i, i === 0));
  world.itemBoxes = placeItemBoxes();
  try {
    const raw = localStorage.getItem('mudfield-500.best');
    world.bestTime = raw === null ? null : Number(raw);
  } catch {
    world.bestTime = null;
  }
}

// Scatter item boxes along the centerline, alternating sides of the road,
// away from the finish straight so the first pickup is never instant. Each
// box respawns a few seconds after being taken, keeping the track stocked.
function placeItemBoxes() {
  const boxes = [];
  for (let s = 400; s < TRACK_LENGTH - 400; s += 620) {
    const point = pointAt(s);
    const side = (s % 1240 < 620) ? -1 : 1;
    boxes.push({
      x: point.x + point.nx * side * TRACK.halfWidth * 0.4,
      y: point.y + point.ny * side * TRACK.halfWidth * 0.4,
      s,
      taken: false,
      respawn: 0,
    });
  }
  return boxes;
}

export function startRace(world) {
  reset(world);
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = COUNTDOWN_SECONDS;
}

// Turn toward a target heading, taking the short way around the circle and
// never turning faster than the speed-scaled cap. Both the player (via the
// left/right flags) and the AI pilot steer through this one function.
function steerToward(kart, targetAngle, dt) {
  let diff = targetAngle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = KART.turnRate * dt * (0.55 + 0.45 * Math.min(1, Math.abs(kart.speed) / 200));
  kart.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
}

// Move one kart for one step: throttle, brake, drag and steering, then
// integrate position from heading and speed. Item effects scale both the
// acceleration and the speed cap, so a boost feels like a different car,
// not just a speed bump. Steering authority grows with speed, but the
// turn itself is capped so a kart can never spin in place at full lock.
function driveKart(kart, world, dt) {
  const controls = kart.controls;
  const effect = kart.effect;
  const multiplier = effect ? ITEMS[effect.kind].speedMultiplier : 1;
  const maxSpeed = KART.maxSpeed * multiplier;
  if (controls.up) {
    kart.speed += KART.accel * dt * multiplier;
  } else if (controls.down) {
    kart.speed -= (kart.speed > 0 ? KART.brake : KART.accel * 0.7) * dt;
  } else {
    kart.speed -= Math.sign(kart.speed) * KART.drag * Math.abs(kart.speed) * dt * 0.4;
  }
  kart.speed = Math.max(-KART.reverseMax, Math.min(maxSpeed, kart.speed));
  if (controls.left) steerToward(kart, kart.angle - 1, dt);
  if (controls.right) steerToward(kart, kart.angle + 1, dt);
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  if (effect && ITEMS[effect.kind].spin) kart.spin += dt * 9;
  else kart.spin = 0;
}

// Steer a rival: aim at a lookahead point ahead of its own progress on the
// centerline, ease off when its skill cap says so, and spend an item once
// it has had a moment. Rivals use the same driveKart as the player, so the
// only difference between a rival and you is this pilot and its skill.
function aiControls(kart, world) {
  const near = nearestOnTrack(kart.x, kart.y, kart.progress);
  const lookahead = pointAt(near.s + 160 + Math.abs(kart.speed) * 0.35);
  const controls = kart.controls;
  controls.up = true;
  controls.down = false;
  controls.left = false;
  controls.right = false;
  let diff = lookahead.angle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (diff < -0.08) controls.left = true;
  else if (diff > 0.08) controls.right = true;
  const speedLimit = KART.maxSpeed * kart.ai.skill
    * (near.distance > TRACK.halfWidth * 0.8 ? 0.55 : 1);
  if (kart.speed > speedLimit) controls.up = false;
  if (kart.heldItem && world.elapsed > kart.ai.nextUseAt) {
    controls.use = true;
    kart.ai.nextUseAt = world.elapsed + 2.5 + nextRandom() * 2;
  }
}

// Spend the held item, if any, starting its timed effect. A kart with an
// effect already running keeps its old item, so items cannot be stacked.
function useItem(kart) {
  if (!kart.heldItem || kart.effect) return;
  kart.effect = { kind: kart.heldItem, timeLeft: ITEMS[kart.heldItem].duration };
  kart.heldItem = null;
}

// Recompute a kart's arc-length progress from its position, unwrapping the
// delta across the finish line so a kart just past s=0 is not mistaken for
// one a full lap behind. Crossing the line starts the next lap; crossing
// it after the final lap finishes the race.
function updateProgress(kart, world) {
  const near = nearestOnTrack(kart.x, kart.y, kart.progress);
  let delta = near.s - kart.progress;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  kart.progress += delta;
  if (kart.progress < 0) kart.progress += TRACK_LENGTH;
  if (kart.progress >= TRACK_LENGTH) {
    kart.progress -= TRACK_LENGTH;
    kart.lap += 1;
    if (kart.lap > 1 && world.elapsed > kart.lapStart) {
      kart.lastLap = world.elapsed - kart.lapStart;
    }
    kart.lapStart = world.elapsed;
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

// Simple circle collisions: when two karts overlap, push each one out by
// half the overlap along the line between them and swap a share of their
// speeds, so karts bump instead of passing through each other. Run once
// per kart update, which is cheap for a four-kart grid.
function resolveKartCollisions(world) {
  const karts = world.karts;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = KART.radius * 2;
      if (dist > 0 && dist < minDist) {
        const push = (minDist - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = a.speed + (avg - a.speed) * 0.35;
        b.speed = b.speed + (avg - b.speed) * 0.35;
      }
    }
  }
}

// Advance the whole world one fixed step: countdown first, then every kart
// in grid order (AI pilot, item use, driving, effect timers, progress,
// off-track drag, item pickups), then item-box respawns. Deterministic
// given the seed, which is what makes the screenshot staging replayable.
export function tick(world, dt) {
  if (world.paused) return;
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.screen = SCREEN_RACE;
      for (const kart of world.karts) kart.lapStart = 0;
    }
    return;
  }
  if (world.screen !== SCREEN_RACE) return;
  world.elapsed += dt;
  for (const kart of world.karts) {
    if (!kart.isPlayer) aiControls(kart, world);
    if (kart.controls.use) {
      useItem(kart);
      kart.controls.use = false;
    }
    driveKart(kart, world, dt);
    if (kart.effect) {
      kart.effect.timeLeft -= dt;
      if (kart.effect.timeLeft <= 0) kart.effect = null;
    }
    const near = updateProgress(kart, world);
    if (near.distance > TRACK.halfWidth) {
      kart.speed *= Math.max(0, 1 - KART.offTrackDrag * dt);
    }
    resolveKartCollisions(world);
    for (const box of world.itemBoxes) {
      if (box.taken || kart.heldItem) continue;
      if (Math.hypot(box.x - kart.x, box.y - kart.y) < 34) {
        box.taken = true;
        box.respawn = world.elapsed + 6;
        kart.heldItem = ITEM_KINDS[Math.floor(nextRandom() * ITEM_KINDS.length)];
      }
    }
  }
  for (const box of world.itemBoxes) {
    if (box.taken && world.elapsed >= box.respawn) box.taken = false;
  }
}

// Rank the field: finishers first by finish time, then everyone else by
// laps completed and arc-length progress. This is the single definition of
// position, used by the HUD and by nothing else, so they cannot disagree.
/** The player's race position, 1st through 4th, by laps then progress. */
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
