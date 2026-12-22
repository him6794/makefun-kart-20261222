// Screenshot scenes for ?shot=start|play|end. Every scene replays the real simulation from
// a fresh world — nothing is posed by hand — so the frame is what a short race really looks
// like, and the same seed always yields the same frame. The player is driven by the same
// lookahead pilot the rivals use, for a fixed number of steps.
import { STEP } from './config.js';
import { SCREEN_TITLE, playerKart, startRace, tick } from './world.js';
import { nearestOnTrack, pointAt } from './track.js';

function drivePlayer(world, seconds) {
  const player = playerKart(world);
  for (let step = 0; step < seconds / STEP; step += 1) {
    if (world.screen !== 'race') {
      tick(world, STEP);
      continue;
    }
    const near = nearestOnTrack(player.x, player.y, player.progress);
    const look = pointAt(near.s + 180);
    let delta = look.angle - player.angle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    player.controls = { up: true, down: false, left: delta < -0.08, right: delta > 0.08, use: !!player.heldItem };
    tick(world, STEP);
  }
}

export function stageShot(name, world) {
  if (name === 'play') {
    startRace(world);
    drivePlayer(world, 12); // mid-race: items picked up, rivals on track
    return { screen: null };
  }
  if (name === 'end') {
    startRace(world);
    drivePlayer(world, 150);
    return { screen: null };
  }
  // `start` (and anything unknown): the title screen over an empty grid,
  // exactly as a first load of the page looks before anyone presses
  // Enter. Unknown names fall through here too, so a typo never throws.
  // start (and anything unknown): the title screen over an empty grid.
  world.screen = SCREEN_TITLE;
  world.karts = [];
  return { screen: SCREEN_TITLE };
}
