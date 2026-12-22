// Keyboard handling for Mudfield 500. Driving keys are held state on the player kart;
// one-shot actions (start, pause, mute) act immediately. Arrows and WASD are synonyms.
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACE, SCREEN_TITLE, playerKart, startRace, toggleMute, togglePause } from './world.js';

const DRIVE_KEYS = new Map([
  ['arrowup', 'up'], ['w', 'up'],
  ['arrowdown', 'down'], ['s', 'down'],
  ['arrowleft', 'left'], ['a', 'left'],
  ['arrowright', 'right'], ['d', 'right'],
]);

export function handleKeyDown(event, world, sound) {
  const player = playerKart(world);
  const key = event.key.toLowerCase();

  if (key === 'm') {
    toggleMute(world);
    sound?.setMuted(world.muted);
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) {
      togglePause(world);
      event.preventDefault();
    }
    return;
  }
  if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISHED) {
    if (event.key === 'Enter' || event.key === ' ') {
      startRace(world);
      sound?.unlock();
    }
    return;
  }
  if (world.paused && event.key === 'Enter') {
    togglePause(world);
    return;
  }
  if (world.screen !== SCREEN_RACE) return;

  const drive = DRIVE_KEYS.get(key);
  if (drive) {
    player.controls[drive] = true;
    event.preventDefault();
    return;
  }
  if (key === 'e' || key === ' ') {
    player.controls.use = true;
    event.preventDefault();
  }
}

export function handleKeyUp(event, world) {
  const player = playerKart(world);
  const drive = DRIVE_KEYS.get(event.key.toLowerCase());
  if (drive) player.controls[drive] = false;
}
