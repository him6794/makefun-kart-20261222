// Mudfield 500 — boot: canvas setup, the fixed-step loop, and ?shot=
// staging for screenshots.
//
// The game is played at 1280x720 logical resolution and scaled to the window
// by CSS. The loop accumulates real time and steps the simulation in fixed
// STEP increments, so the race runs at the same speed on every display rate
// and a screenshot staged with ?shot= replays deterministically.

import { FIELD, STEP } from './config.js';
import { createSound } from './audio.js';
import { handleKeyDown, handleKeyUp } from './input.js';
import { draw } from './render.js';
import { createWorld, reset, tick } from './world.js';
import { stageShot } from './shots.js';

// The canvas is created at the logical 1280x720 resolution and scaled by
// CSS, so all drawing coordinates are logical pixels, never device pixels.
const canvas = document.getElementById('game');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const ctx = canvas.getContext('2d');

const world = createWorld();
reset(world);
const sound = createSound();

// A ?shot= parameter switches the boot into screenshot staging instead
// of the interactive loop, so captures replay deterministically.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
// Screenshot mode: stage the scene once, draw it, then signal readiness
// on the next animation frame so the capture tool never grabs a blank.
if (shot) {
  stageShot(shot, world);
  draw(ctx, world);
  requestAnimationFrame(() => {
    draw(ctx, world);
    window.__shotReady = true;
  });
} else {
  // Play mode: the fixed-step loop described above.
  let last = performance.now();
  let accumulator = 0;
  // The render loop: accumulate real time, step the simulation in fixed
  // STEP increments (dropping at most a quarter second of lag), then draw
  // once per frame. The accumulator keeps race speed independent of the
  // display's refresh rate.
  function frame(now) {
    const delta = Math.min(0.25, (now - last) / 1000);
    last = now;
    accumulator += delta;
    while (accumulator >= STEP) {
      tick(world, STEP);
      accumulator -= STEP;
    }
    draw(ctx, world);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Input listeners are global; the handlers decide what a key means for
// the current screen, so no listener is ever added or removed.
document.addEventListener('keydown', (event) => handleKeyDown(event, world, sound));
document.addEventListener('keyup', (event) => handleKeyUp(event, world));
