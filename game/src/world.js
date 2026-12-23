// Mudfield 500 — the race simulation: karts, drift boost, boost pads, shortcut,
// items, dropped bananas, particles, laps, and the countdown.
//
// Owns all state and rules. Draws nothing and reads no keyboard: render.js reads
// this state and input.js feeds the player's controls. Karts steer toward a
// centerline lookahead point so AI and shot replays hold clean racing lines on
// the asphalt instead of drifting off into the grass.
import {
  BOOST_PADS,
  COUNTDOWN_SECONDS,
  ITEMS,
  KART,
  LAPS_TO_WIN,
  PALETTE,
  RIVALS,
  RIVAL_NAMES,
  SHORTCUT,
  TRACK,
} from './config.js';
import { TRACK_LENGTH, gridSpawn, nearestOnTrack, pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISHED = 'finished';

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
    name: isPlayer ? 'YOU' : (RIVAL_NAMES[index - 1] ?? `RIVAL ${index}`),
    x: spawn.x,
    y: spawn.y,
    angle: spawn.angle,
    speed: 0,
    lap: 1,
    progress: spawn.s,
    totalProgress: spawn.s < 0 ? spawn.s : spawn.s - TRACK_LENGTH,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLap: null,
    heldItem: null,
    effect: null,
    driftTime: 0,
    drifting: false,
    padCooldown: 0,
    spin: 0,
    controls: { up: false, down: false, left: false, right: false, use: false },
    ai: { skill: 0.85 + nextRandom() * 0.13, lane: (index % 2 === 0 ? -1 : 1) * (16 + (index % 3) * 14), nextUseAt: 1.5 + index * 0.6 },
  };
}

export function createWorld() {
  return {
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    elapsed: 0,
    karts: [],
    itemBoxes: [],
    boostPads: [],
    hazards: [],
    particles: [],
    skidMarks: [],
    message: 'Arrows / WASD to drive. E or Space for items. First across after 3 laps wins.',
    bestTime: null,
    paused: false,
    muted: false,
  };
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
  for (let s = 420; s < TRACK_LENGTH - 360; s += 560) {
    const point = pointAt(s);
    const row = Math.floor(s / 560) % 2;
    const offsets = row === 0 ? [-34, 34] : [0];
    for (const off of offsets) {
      boxes.push({
        x: point.x + point.nx * off,
        y: point.y + point.ny * off,
        s,
        taken: false,
        respawn: 0,
      });
    }
  }
  return boxes;
}

function placeBoostPads() {
  return BOOST_PADS.map((p) => {
    const pt = pointAt(p.s % TRACK_LENGTH);
    return {
      x: pt.x + pt.nx * p.side * TRACK.halfWidth,
      y: pt.y + pt.ny * p.side * TRACK.halfWidth,
      angle: pt.angle,
      s: p.s % TRACK_LENGTH,
    };
  });
}

export function reset(world) {
  const fresh = createWorld();
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
  rngState = 0x9e3779b9;
  world.karts = [];
  for (let i = 0; i <= RIVALS; i += 1) world.karts.push(makeKart(i, i === 0));
  world.itemBoxes = placeItemBoxes();
  world.boostPads = placeBoostPads();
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

function inShortcut(x, y) {
  const ax = SHORTCUT.from.x, ay = SHORTCUT.from.y;
  const bx = SHORTCUT.to.x, by = SHORTCUT.to.y;
  const vx = bx - ax, vy = by - ay;
  const len2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len2));
  return Math.hypot(x - (ax + vx * t), y - (ay + vy * t)) <= SHORTCUT.halfWidth;
}

function emitParticle(world, x, y, vx, vy, color, size, life) {
  if (world.particles.length > 180) world.particles.shift();
  world.particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
}

function steerToward(kart, targetAngle, dt, bonus = 1) {
  let diff = targetAngle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = KART.turnRate * bonus * dt * (0.6 + 0.4 * Math.min(1, Math.abs(kart.speed) / 180));
  kart.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
}

function driveKart(kart, world, dt) {
  const controls = kart.controls;
  const effect = kart.effect;
  let multiplier = 1;
  if (effect) {
    multiplier = effect.speedMultiplier ?? ITEMS[effect.kind]?.speedMultiplier ?? 1;
  }
  const turning = (controls.left ? 1 : 0) !== (controls.right ? 1 : 0);
  const wasDrifting = kart.drifting;
  kart.drifting = turning && kart.speed > KART.maxSpeed * 0.58 && controls.up && !effect?.spin;
  if (kart.drifting) {
    kart.driftTime += dt;
    const sparkColor = kart.driftTime >= KART.driftBoostThreshold ? '#38e8ff' : '#ffd166';
    const rx = kart.x - Math.cos(kart.angle) * 16;
    const ry = kart.y - Math.sin(kart.angle) * 16;
    if (nextRandom() < 0.75) {
      emitParticle(world, rx + (nextRandom() - 0.5) * 14, ry + (nextRandom() - 0.5) * 14,
        -Math.cos(kart.angle) * 55 + (nextRandom() - 0.5) * 60,
        -Math.sin(kart.angle) * 55 + (nextRandom() - 0.5) * 60,
        sparkColor, 3.5 + nextRandom() * 2.5, 0.28);
    }
    if (world.skidMarks.length < 220 && nextRandom() < 0.65) {
      const sideX = -Math.sin(kart.angle) * 10;
      const sideY = Math.cos(kart.angle) * 10;
      world.skidMarks.push({ x: rx + sideX, y: ry + sideY, life: 3.5 });
      world.skidMarks.push({ x: rx - sideX, y: ry - sideY, life: 3.5 });
    }
  } else {
    if (wasDrifting && kart.driftTime >= KART.driftBoostThreshold && !kart.effect) {
      kart.effect = {
        kind: 'boost',
        label: 'MINI-TURBO',
        timeLeft: KART.driftBoostDuration,
        speedMultiplier: KART.driftBoostMultiplier,
      };
    }
    kart.driftTime = 0;
  }

  const maxSpeed = KART.maxSpeed * multiplier;
  if (controls.up) {
    kart.speed += KART.accel * dt * multiplier;
  } else if (controls.down) {
    kart.speed -= (kart.speed > 0 ? KART.brake : KART.accel * 0.7) * dt;
  } else {
    kart.speed -= Math.sign(kart.speed) * KART.drag * Math.abs(kart.speed) * dt * 0.4;
  }
  kart.speed = Math.max(-KART.reverseMax, Math.min(maxSpeed, kart.speed));
  const turnBonus = kart.drifting ? KART.driftTurnBonus : 1;
  if (controls.left) steerToward(kart, kart.angle - 1, dt, turnBonus);
  if (controls.right) steerToward(kart, kart.angle + 1, dt, turnBonus);
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;

  if (effect && effect.kind === 'boost' && nextRandom() < 0.9) {
    const rx = kart.x - Math.cos(kart.angle) * 20;
    const ry = kart.y - Math.sin(kart.angle) * 20;
    emitParticle(world, rx + (nextRandom() - 0.5) * 8, ry + (nextRandom() - 0.5) * 8,
      -Math.cos(kart.angle) * 90, -Math.sin(kart.angle) * 90,
      effect.label === 'PAD' ? PALETTE.boost : '#ff9d4d', 5 + nextRandom() * 3, 0.24);
  }
  if (effect && ITEMS[effect.kind]?.spin) kart.spin += dt * 11;
  else kart.spin = 0;
}

// Steer strictly toward the lookahead point coordinates on the centerline (plus
// lane offset), keeping every rival and shot-pilot kart cleanly on the asphalt.
export function pilotTowardTrack(kart, laneOffset = 0, lookDist = 115) {
  const near = nearestOnTrack(kart.x, kart.y, kart.progress);
  const ahead = pointAt(near.s + lookDist);
  const tx = ahead.x + ahead.nx * laneOffset;
  const ty = ahead.y + ahead.ny * laneOffset;
  const targetAngle = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = targetAngle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return { near, diff };
}

function aiControls(kart, world) {
  const { near, diff } = pilotTowardTrack(kart, nearClampLane(kart), 118 + Math.abs(kart.speed) * 0.12);
  const controls = kart.controls;
  controls.up = true;
  controls.down = false;
  controls.left = diff < -0.055;
  controls.right = diff > 0.055;
  const sharp = Math.abs(diff) > 0.65;
  const speedLimit = KART.maxSpeed * kart.ai.skill
    * (near.distance > TRACK.halfWidth * 0.72 ? 0.65 : sharp ? 0.78 : 1);
  if (kart.speed > speedLimit) controls.up = false;
  if (kart.heldItem && world.elapsed > kart.ai.nextUseAt) {
    controls.use = true;
    kart.ai.nextUseAt = world.elapsed + 3 + nextRandom() * 2.5;
  }
}

function nearClampLane(kart) {
  const near = nearestOnTrack(kart.x, kart.y, kart.progress);
  return near.distance > TRACK.halfWidth * 0.55 ? 0 : kart.ai.lane;
}

function useItem(kart, world) {
  if (!kart.heldItem) return;
  const kind = kart.heldItem;
  kart.heldItem = null;
  if (kind === 'banana') {
    const bx = kart.x - Math.cos(kart.angle) * 34;
    const by = kart.y - Math.sin(kart.angle) * 34;
    world.hazards.push({ x: bx, y: by, owner: kart.index, armAt: world.elapsed + 0.6 });
    return;
  }
  if (!kart.effect || kart.effect.kind !== 'star') {
    kart.effect = {
      kind,
      label: ITEMS[kind].label,
      timeLeft: ITEMS[kind].duration,
      speedMultiplier: ITEMS[kind].speedMultiplier,
    };
  }
}

function updateProgress(kart, world) {
  const near = nearestOnTrack(kart.x, kart.y, kart.progress);
  let delta = near.s - kart.progress;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  const prevProgress = kart.progress;
  kart.progress = ((kart.progress + delta) % TRACK_LENGTH + TRACK_LENGTH) % TRACK_LENGTH;
  kart.totalProgress += delta;
  if (delta > 0 && prevProgress > TRACK_LENGTH * 0.75 && kart.progress < TRACK_LENGTH * 0.25) {
    if (world.elapsed > kart.lapStart + 4) {
      kart.lap += 1;
      if (kart.lap > 2) kart.lastLap = world.elapsed - kart.lapStart;
      kart.lapStart = world.elapsed;
      if (kart.lap > LAPS_TO_WIN && !kart.finished) {
        kart.finished = true;
        kart.finishTime = world.elapsed;
        if (kart.isPlayer && world.screen === SCREEN_RACE) finishRace(world, kart);
      }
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
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) * 0.5;
        a.speed += (avg - a.speed) * 0.3;
        b.speed += (avg - b.speed) * 0.3;
      }
    }
  }
}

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
    if (kart.padCooldown > 0) kart.padCooldown -= dt;
    if (!kart.isPlayer) aiControls(kart, world);
    if (kart.controls.use) {
      useItem(kart, world);
      kart.controls.use = false;
    }
    driveKart(kart, world, dt);
    if (kart.effect) {
      kart.effect.timeLeft -= dt;
      if (kart.effect.timeLeft <= 0) kart.effect = null;
    }
    const near = updateProgress(kart, world);
    const onShortcut = inShortcut(kart.x, kart.y);
    if (onShortcut) {
      kart.speed *= Math.max(0, 1 - KART.shortcutDrag * dt);
      if (nextRandom() < 0.5) {
        emitParticle(world, kart.x - Math.cos(kart.angle) * 14, kart.y - Math.sin(kart.angle) * 14,
          (nextRandom() - 0.5) * 40, (nextRandom() - 0.5) * 40, '#d8be8f', 4, 0.32);
      }
    } else if (near.distance > TRACK.halfWidth) {
      kart.speed *= Math.max(0, 1 - KART.offTrackDrag * dt);
      if (nextRandom() < 0.35) {
        emitParticle(world, kart.x, kart.y, (nextRandom() - 0.5) * 35, (nextRandom() - 0.5) * 35, '#689957', 3.5, 0.25);
      }
    }
    for (const pad of world.boostPads) {
      if (kart.padCooldown <= 0 && Math.hypot(pad.x - kart.x, pad.y - kart.y) < 38) {
        kart.padCooldown = 1.0;
        kart.effect = {
          kind: 'boost',
          label: 'PAD',
          timeLeft: KART.padBoostDuration,
          speedMultiplier: KART.padBoostMultiplier,
        };
      }
    }
    for (const box of world.itemBoxes) {
      if (box.taken || kart.heldItem) continue;
      if (Math.hypot(box.x - kart.x, box.y - kart.y) < 36) {
        box.taken = true;
        box.respawn = world.elapsed + 5.5;
        kart.heldItem = ITEM_KINDS[Math.floor(nextRandom() * ITEM_KINDS.length)];
      }
    }
    for (let h = world.hazards.length - 1; h >= 0; h -= 1) {
      const hz = world.hazards[h];
      if (world.elapsed < hz.armAt && hz.owner === kart.index) continue;
      if (Math.hypot(hz.x - kart.x, hz.y - kart.y) < 26) {
        world.hazards.splice(h, 1);
        if (kart.effect?.kind !== 'star') {
          kart.effect = { kind: 'banana', label: 'SPIN!', timeLeft: ITEMS.banana.duration, speedMultiplier: ITEMS.banana.speedMultiplier };
        }
      }
    }
  }
  resolveKartCollisions(world);
  for (const box of world.itemBoxes) {
    if (box.taken && world.elapsed >= box.respawn) box.taken = false;
  }
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.skidMarks.length - 1; i >= 0; i -= 1) {
    world.skidMarks[i].life -= dt;
    if (world.skidMarks[i].life <= 0) world.skidMarks.splice(i, 1);
  }
}

export function positionOf(world, kart) {
  const ranked = [...world.karts].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.totalProgress - a.totalProgress;
  });
  return ranked.indexOf(kart) + 1;
}

export function playerKart(world) {
  return world.karts[0];
}
