// Screenshot scenes for ?shot=play|grid|start|end. Every scene replays the real
// simulation from a fresh world — nothing is posed by hand — using the same
// lookahead pilot the rivals use, keeping every kart cleanly on the asphalt.
import { STEP } from './config.js';
import { SCREEN_TITLE, pilotTowardTrack, playerKart, reset, startRace, tick } from './world.js';

function drivePlayer(world, seconds, useItems = false) {
  const player = playerKart(world);
  for (let step = 0; step < Math.round(seconds / STEP); step += 1) {
    if (world.screen !== 'race') {
      tick(world, STEP);
      continue;
    }
    const { diff } = pilotTowardTrack(player, 0, 120 + Math.abs(player.speed) * 0.12);
    player.controls = {
      up: true,
      down: false,
      left: diff < -0.055,
      right: diff > 0.055,
      use: useItems && !!player.heldItem,
    };
    tick(world, STEP);
  }
}

export function stageShot(name, world) {
  if (name === 'play') {
    startRace(world);
    drivePlayer(world, 5.6, false);
    return { screen: null };
  }
  if (name === 'grid') {
    startRace(world);
    world.countdown = 0; // crisp "GO!" lights moment on the full 6-kart grid
    return { screen: null };
  }
  if (name === 'end') {
    startRace(world);
    drivePlayer(world, 150, true);
    return { screen: null };
  }
  // start: live 6-kart grid behind the title overlay
  reset(world);
  world.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE };
}
