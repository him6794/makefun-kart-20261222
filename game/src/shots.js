// Mudfield 500 — the screenshot scenes behind ?shot=start|play|end.
//
// Each one plays the real rules forward from a fresh world (never fakes the
// state), so the frame is what a short race really looks like and the same
// seed always gives the same frame. `play` drives the player with the same
// lookahead pilot the rivals use, for a fixed number of steps; `end` pilots
// all the way to the finish screen.

import { STEP } from './config.js';
import { SCREEN_TITLE, playerKart, startRace, tick } from './world.js';
import { nearestOnTrack, pointAt } from './track.js';

function pilot(world, seconds) {
  const player = playerKart(world);
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (world.screen !== 'race') {
      tick(world, STEP);
      continue;
    }
    const near = nearestOnTrack(player.x, player.y, player.progress);
    const look = pointAt(near.s + 180);
    let diff = look.angle - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.controls = {
      up: true,
      down: false,
      left: diff < -0.08,
      right: diff > 0.08,
      use: !!player.heldItem,
    };
    tick(world, STEP);
  }
}

export function stageShot(name, world) {
  if (name === 'play') {
    startRace(world);
    // Drive for 12 seconds of racing: mid-race, items picked up, rivals on track.
    pilot(world, 12);
    return { screen: null };
  }
  if (name === 'end') {
    startRace(world);
    pilot(world, 120);
    return { screen: null };
  }
  // start (and any unknown name): the title screen over the grid.
  world.screen = SCREEN_TITLE;
  world.karts = [];
  return { screen: SCREEN_TITLE };
}
