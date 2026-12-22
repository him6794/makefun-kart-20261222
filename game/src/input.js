// Keyboard input only: arrows / WASD drive, E or Space uses an item, Enter starts the race.
// The player's controls live on the player kart; world.tick reads them every step.
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACE, SCREEN_TITLE, playerKart, startRace, toggleMute, togglePause } from './world.js';

export function handleKeyDown(event, world, sound) {
  const player = playerKart(world);
  const key = event.key.toLowerCase();
  if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISHED) {
    if (event.key === 'Enter' || event.key === ' ') {
      startRace(world);
      sound?.unlock();
    }
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) togglePause(world);
    event.preventDefault();
    return;
  }
  if (key === 'm') {
    toggleMute(world);
    return;
  }
  if (world.screen !== SCREEN_RACE) return;
  switch (key) {
    case 'arrowup':
    case 'w':
      player.controls.up = true;
      break;
    case 'arrowdown':
    case 's':
      player.controls.down = true;
      break;
    case 'arrowleft':
    case 'a':
      player.controls.left = true;
      break;
    case 'arrowright':
    case 'd':
      player.controls.right = true;
      break;
    case 'e':
    case ' ':
      player.controls.use = true;
      break;
    default:
      break;
  }
  if (key.startsWith('arrow') || ['w', 'a', 's', 'd', 'e', ' '].includes(key)) event.preventDefault();
  if (world.paused && key === 'enter') togglePause(world);
}

export function handleKeyUp(event, world) {
  const player = playerKart(world);
  switch (event.key.toLowerCase()) {
    case 'arrowup':
    case 'w':
      player.controls.up = false;
      break;
    case 'arrowdown':
    case 's':
      player.controls.down = false;
      break;
    case 'arrowleft':
    case 'a':
      player.controls.left = false;
      break;
    case 'arrowright':
    case 'd':
      player.controls.right = false;
      break;
    default:
      break;
  }
}
