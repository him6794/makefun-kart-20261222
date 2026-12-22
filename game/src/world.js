// The race simulation: six karts, items, three laps and the countdown. No drawing, no input:
// render.js reads this state, input.js feeds the player's controls. Karts are points with a
// heading and a speed; the track decides where the road ends, and the nearestOnTrack query
// keeps every kart honest about how far around the circuit it has got.
import { COUNTDOWN_SECONDS, ITEMS, KART, LAPS_TO_WIN, RIVALS, STEP, TRACK } from './config.js';
import { TRACK_LENGTH, gridSpawn, nearestOnTrack, pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISHED = 'finished';

export const RIVAL_NAMES = ['RUBY', 'AZURE', 'VERDE', 'VIOLET', 'EMBER'];

const ITEM_KINDS = Object.keys(ITEMS);
let rngState = 0x9e3779b9;

function nextRandom() {
  rngState ^= rngState << 13;
  rngState ^= rngState >>> 17;
  rngState ^= rngState << 5;
  return (rngState >>> 0) / 4294967296;
}

function makeKart(index, isPlayer) {
  const spawn = gridSpawn(Math.floor(index / 2), index % 2);
  return {
    index,
    isPlayer,
    name: isPlayer ? 'YOU' : RIVAL_NAMES[index - 1],
    x: spawn.x,
    y: spawn.y,
    angle: spawn.angle,
    speed: 0,
    lap: 1,
    progress: spawn.s,
    lastProgress: spawn.s,
    finished: false,
    finishTime: null,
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
  for (let i = 0; i <= RIVALS; i += 1) world.karts.push(makeKart(i, i === 0));
  world.itemBoxes = placeItemBoxes();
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
  if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) {
    world.paused = !world.paused;
  }
}

export function toggleMute(world) {
  world.muted = !world.muted;
}

function placeItemBoxes() {
  const boxes = [];
  for (let s = 400; s < TRACK_LENGTH - 400; s += 620) {
    const point = pointAt(s);
    const side = s % 1240 < 620 ? -TRACK.halfWidth * 0.4 : TRACK.halfWidth * 0.4;
    boxes.push({ x: point.x + point.nx * side, y: point.y + point.ny * side, s, taken: false, respawn: 0 });
  }
  return boxes;
}

function steerToward(kart, targetAngle, dt) {
  let diff = targetAngle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = KART.turnRate * dt * (0.55 + 0.45 * Math.min(1, Math.abs(kart.speed) / 200));
  kart.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
}

function driveKart(kart, world, dt) {
  const controls = kart.controls;
  const effect = kart.effect;
  const multiplier = effect ? ITEMS[effect.kind].speedMultiplier : 1;
  const maxSpeed = KART.maxSpeed * multiplier;
  if (controls.up) kart.speed += KART.accel * dt * multiplier;
  else if (controls.down) kart.speed -= (kart.speed > 0 ? KART.brake : KART.accel * 0.7) * dt;
  else kart.speed -= Math.sign(kart.speed) * KART.drag * Math.abs(kart.speed) * dt * 0.4;
  kart.speed = Math.max(-KART.reverseMax, Math.min(maxSpeed, kart.speed));
  if (controls.left) steerToward(kart, kart.angle - 1, dt);
  if (controls.right) steerToward(kart, kart.angle + 1, dt);
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  if (effect && ITEMS[effect.kind].spin) kart.spin += dt * 9;
  else kart.spin = 0;
}

function separateKarts(world) {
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
        const push = ((minDist - dist) / 2) * 0.6;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = a.speed * 0.9 + avg * 0.1;
        b.speed = b.speed * 0.9 + avg * 0.1;
      }
    }
  }
}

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
  const speedLimit = KART.maxSpeed * kart.ai.skill * (near.distance > TRACK.halfWidth * 0.8 ? 0.55 : 1);
  if (kart.speed > speedLimit) controls.up = false;
  if (kart.heldItem && world.elapsed > kart.ai.nextUseAt) {
    controls.use = true;
    kart.ai.nextUseAt = world.elapsed + 2.5 + nextRandom() * 2;
  }
}

function useItem(kart) {
  if (!kart.heldItem || kart.effect) return;
  kart.effect = { kind: kart.heldItem, timeLeft: ITEMS[kart.heldItem].duration };
  kart.heldItem = null;
}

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
    if (kart.lap > LAPS_TO_WIN && !kart.finished) {
      kart.finished = true;
      kart.finishTime = world.elapsed;
      if (kart.isPlayer && world.screen === SCREEN_RACE) finishRace(world, kart);
    }
  }
  return near;
}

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
    for (const box of world.itemBoxes) {
      if (box.taken || kart.heldItem) continue;
      if (Math.hypot(box.x - kart.x, box.y - kart.y) < 34) {
        box.taken = true;
        box.respawn = world.elapsed + 6;
        kart.heldItem = ITEM_KINDS[Math.floor(nextRandom() * ITEM_KINDS.length)];
      }
    }
  }
  separateKarts(world);
  for (const box of world.itemBoxes) {
    if (box.taken && world.elapsed >= box.respawn) box.taken = false;
  }
}

/** The player's race position, 1st through 6th, by laps then progress. */
export function positionOf(world, kart) {
  const ranked = [...world.karts].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return (b.lap - a.lap) || (b.progress - a.progress);
  });
  return ranked.indexOf(kart) + 1;
}

export function playerKart(world) {
  return world.karts[0];
}
