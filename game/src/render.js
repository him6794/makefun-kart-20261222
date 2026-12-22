// Mudfield 500 — drawing only: the circuit, karts, item boxes, the countdown
// and the HUD (lap, position, held item, minimap).
//
// The camera follows the player's kart; world geometry comes from track.js and
// race state from world.js. All art is canvas primitives: no images, no network,
// no sprites to load. The track is stroked from the dense centerline, so the
// road, its edges and the finish checker band all stay exactly on the spline
// the physics use.

import { FIELD, FONT, ITEMS, KART, LAPS_TO_WIN, PALETTE, TRACK } from './config.js';
import {
  SCREEN_COUNTDOWN,
  SCREEN_FINISHED,
  SCREEN_RACE,
  SCREEN_TITLE,
  playerKart,
  positionOf,
} from './world.js';
import { centerline, pointAt } from './track.js';

const { width: W, height: H } = FIELD;

// Format a race time as MM:SS for the HUD and the results screen. Null or
// undefined (no finish yet) renders as a placeholder, never as NaN.
function fmtTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--';
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Every text draw goes through here so font, alignment and baseline are
// consistent across HUD, title and results. Sizes are in logical pixels.
function text(ctx, str, x, y, { size = 16, color = PALETTE.text, align = 'left', bold = false, font = FONT } = {}) {
  ctx.font = `${bold ? '700 ' : ''}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// A translucent dark panel with a stroked edge, used for the HUD, the
// minimap and the title/finish buttons so all overlays share one look.
function panel(ctx, x, y, w, h, edge = PALETTE.panelEdge) {
  ctx.fillStyle = 'rgba(20,22,28,0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

// Draw the circuit around the camera: mowed-grass stripes in world space,
// then the road stroked from the dense centerline (shoulder, asphalt,
// dashed centre), then the checker finish band at s=0. Everything is
// clipped only by the viewport, never by a fixed arena, so the camera
// can follow the player anywhere on the loop.
function drawTrack(ctx, camera) {
  // Grass: checkerboard mow stripes in world space, so the camera can move freely.
  const tile = 400;
  const x0 = Math.floor((camera.x - W / 2) / tile) * tile;
  const y0 = Math.floor((camera.y - H / 2) / tile) * tile;
  for (let x = x0; x < camera.x + W / 2 + tile; x += tile) {
    for (let y = y0; y < camera.y + H / 2 + tile; y += tile) {
      ctx.fillStyle = ((x / tile + y / tile) & 1) === 0 ? PALETTE.grass : PALETTE.grassDark;
      ctx.fillRect(x - camera.x + W / 2, y - camera.y + H / 2, tile, tile);
    }
  }
  // World-to-screen transform for this frame: everything is drawn
  // relative to the camera, so the track, karts and boxes share one
  // translation and can never drift apart visually.
  const screen = (p) => [p.x - camera.x + W / 2, p.y - camera.y + H / 2];
  // Stroke the centerline at a given width and style. Layering three
  // strokes (shoulder, asphalt, dashed centre) builds the road look from
  // the same polyline the physics use, so the road is never misaligned.
  const trace = (width, style, dash) => {
    ctx.beginPath();
    centerline.forEach((p, i) => {
      const [sx, sy] = screen(p);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.setLineDash(dash ?? []);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  trace(TRACK.halfWidth * 2 + 14, '#b8b0a0');
  trace(TRACK.halfWidth * 2, PALETTE.road);
  trace(TRACK.halfWidth * 2 - 24, '#484c54', [26, 26]);
  // Finish line: a checker band across the road at s=0.
  const finish = pointAt(0);
  for (let i = -2; i < 2; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const along = (i * 8) - 8;
      const across = -TRACK.halfWidth + 8 + j * (TRACK.halfWidth * 2 - 16) / 4;
      const px = finish.x + finish.nx * across + Math.cos(finish.angle) * along;
      const py = finish.y + finish.ny * across + Math.sin(finish.angle) * along;
      const [sx, sy] = screen({ x: px, y: py });
      ctx.fillStyle = (i + j) % 2 === 0 ? PALETTE.finish : PALETTE.finishLight;
      ctx.fillRect(sx - 4, sy - 4, 8, 8);
    }
  }
}

// Draw one kart in world space: a shadow, the coloured body, the seat and
// the four wheels, all rotated to the kart's heading (plus any banana spin),
// with an effect ring while an item is active and the driver name above.
// Karts outside the viewport are skipped before any canvas work happens.
function drawKart(ctx, kart, camera, isPlayer) {
  const sx = kart.x - camera.x + W / 2;
  const sy = kart.y - camera.y + H / 2;
  if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(kart.angle + (kart.spin || 0));
  const color = isPlayer ? PALETTE.player : PALETTE.rival[kart.index - 1];
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-13, -12, 30, 26);
  ctx.fillStyle = color;
  ctx.fillRect(-16, -11, 32, 22);
  ctx.fillStyle = '#22262c';
  ctx.fillRect(2, -9, 10, 18);
  ctx.fillStyle = '#11141a';
  ctx.fillRect(-12, -14, 8, 5);
  ctx.fillRect(-12, 9, 8, 5);
  ctx.fillRect(6, -14, 8, 5);
  ctx.fillRect(6, 9, 8, 5);
  if (kart.effect) {
    ctx.strokeStyle = ITEMS[kart.effect.kind].label === 'STAR' ? '#ffe27a' : '#ff9d4d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  text(ctx, kart.name, sx, sy - 22, { size: 12, color, align: 'center', bold: true });
}

// Draw the item boxes as yellow-diamond crates with a '?' face. Taken
// boxes are invisible until their respawn time passes; the HUD tells the
// player what they hold, so the crate itself needs no iconography.
function drawItemBoxes(ctx, world, camera) {
  for (const box of world.itemBoxes) {
    if (box.taken) continue;
    const sx = box.x - camera.x + W / 2;
    const sy = box.y - camera.y + H / 2;
    if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#3a2c16';
    ctx.fillRect(-13, -13, 26, 26);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    text(ctx, '?', sx, sy + 5, { size: 16, color: PALETTE.panelEdge, align: 'center', bold: true });
  }
}

// The race HUD: lap and position in the top-left panel, the held item in
// the top-right, and the minimap under it. Position is recomputed from the
// live ranking each frame, so overtaking a rival updates the HUD at once.
function drawHud(ctx, world) {
  const player = playerKart(world);
  const position = positionOf(world, player);
  panel(ctx, 16, 14, 330, 84);
  text(ctx, `LAP ${Math.min(player.lap, LAPS_TO_WIN)} / ${LAPS_TO_WIN}`, 30, 44, { size: 22, bold: true });
  text(ctx,
    `POSITION ${position}${['st', 'nd', 'rd', 'th'][Math.min(position, 4) - 1]} OF 4`,
    30, 70, { size: 16, color: PALETTE.muted });
  text(ctx, `TIME ${fmtTime(world.elapsed)}`, 30, 92, { size: 15, color: PALETTE.muted });
  panel(ctx, W - 286, 14, 270, 54);
  text(ctx,
    player.heldItem
      ? `ITEM: ${ITEMS[player.heldItem].label} (E / SPACE)`
      : 'ITEM: none (hit a ? box)',
    W - 274, 48, {
      size: 16,
      bold: true,
      color: player.heldItem ? PALETTE.panelEdge : PALETTE.muted,
    });
  drawMinimap(ctx, world);
  drawSpeedometer(ctx, world);
  drawLapTimer(ctx, world);
}

// The lap timer under the speedometer: the player's current lap time and
// the last completed lap, so a player can judge whether this lap is
// improving or falling behind before the finish.
function drawLapTimer(ctx, world) {
  const player = playerKart(world);
  const x = 16;
  const y = 172;
  const w = 330;
  const h = 34;
  panel(ctx, x, y, w, h);
  const current = world.screen === SCREEN_RACE ? world.elapsed - player.lapStart : 0;
  text(ctx, `LAP TIME ${fmtTime(current)}`, x + 10, y + 22, { size: 14, bold: true });
  text(ctx, player.lastLap === null ? 'LAST LAP --:--' : `LAST LAP ${fmtTime(player.lastLap)}`, x + 180, y + 22, { size: 14, color: PALETTE.muted });
}

// A speedometer under the HUD: the player's speed scaled against the
// top speed (with item multipliers allowed to push past the cap), plus a
// numeric readout so the player can judge braking points on corners.
function drawSpeedometer(ctx, world) {
  const player = playerKart(world);
  const x = 16;
  const y = 112;
  const w = 330;
  const h = 26;
  panel(ctx, x, y, w, h + 34);
  const ratio = Math.min(1.3, Math.abs(player.speed) / (KART.maxSpeed * ITEMS.boost.speedMultiplier));
  ctx.fillStyle = ratio > 1 ? '#ff9d4d' : PALETTE.panelEdge;
  ctx.fillRect(x + 8, y + 34, (w - 16) * Math.min(1, ratio), 8);
  ctx.strokeStyle = '#4a4d55';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 8, y + 34, w - 16, 8);
  text(ctx, `SPEED ${Math.round(Math.abs(player.speed) * 0.18)} km/h`, x + 10, y + 28, { size: 15, bold: true });
  text(ctx, 'P pause · M mute', x + 10, y + 60, { size: 13, color: PALETTE.muted });
}

// The minimap: the whole circuit outline scaled into a fixed corner panel,
// with a dot per kart (larger and yellow for the player). It is drawn from
// the same centerline as the road, so the map can never drift from the race.
function drawMinimap(ctx, world) {
  const mapW = 220;
  const mapH = 130;
  const x = W - mapW - 16;
  const y = 80;
  panel(ctx, x, y, mapW, mapH, '#4a4d55');
  const bounds = { minX: 200, maxX: 3100, minY: 100, maxY: 1800 };
  const map = (px, py) => [
    x + 8 + ((px - bounds.minX) / (bounds.maxX - bounds.minX)) * (mapW - 16),
    y + 8 + ((py - bounds.minY) / (bounds.maxY - bounds.minY)) * (mapH - 16),
  ];
  ctx.beginPath();
  centerline.forEach((p, i) => {
    const [mx, my] = map(p.x, p.y);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c9c2b0';
  ctx.stroke();
  for (const kart of world.karts) {
    const [mx, my] = map(kart.x, kart.y);
    ctx.fillStyle = kart.isPlayer ? PALETTE.player : PALETTE.rival[kart.index - 1];
    ctx.beginPath();
    ctx.arc(mx, my, kart.isPlayer ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The 3-2-1 countdown overlay: a dim veil over the grid with the current
// count in huge type, plus the control reminder. The world does not tick
// during the countdown, so the grid is frozen behind the numbers.
function drawCountdown(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,14,0.45)';
  ctx.fillRect(0, 0, W, H);
  const n = Math.ceil(world.countdown);
  text(ctx, n > 0 ? String(n) : 'GO!', W / 2, H / 2 - 20, {
    size: 96,
    color: n > 0 ? PALETTE.text : '#8fc97a',
    align: 'center',
    bold: true,
  });
  text(ctx, 'Arrows / WASD to drive, E or Space for items', W / 2, H / 2 + 44, {
    size: 18,
    color: PALETTE.muted,
    align: 'center',
  });
}

// The title screen: the circuit seen from the finish line, dimmed under
// the game name, the rules in one line, and the start panel. Nothing moves
// here; the race only starts when the player presses Enter or Space.
function drawTitle(ctx, world) {
  const camera = { x: pointAt(0).x, y: pointAt(0).y };
  drawTrack(ctx, camera);
  ctx.fillStyle = 'rgba(8,10,14,0.62)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'MUDFIELD 500', W / 2, 240, {
    size: 56, color: PALETTE.panelEdge, align: 'center', bold: true,
  });
  text(ctx,
    'A four-kart sprint on the Mudfield circuit: 2 laps, item boxes, no mercy.',
    W / 2, 285, { size: 19, color: PALETTE.text, align: 'center' });
  text(ctx,
    'Drive: WASD / Arrow keys. Item: E or Space. First kart across the line after 2 laps wins.',
    W / 2, 320, { size: 17, color: PALETTE.muted, align: 'center' });
  if (world.bestTime !== null) {
    text(ctx, `Best finish: ${fmtTime(world.bestTime)}`, W / 2, 355, {
      size: 16, color: '#8fc97a', align: 'center',
    });
  }
  panel(ctx, W / 2 - 140, 390, 280, 54, PALETTE.panelEdge);
  text(ctx, 'START RACE', W / 2, 426, {
    size: 20, color: PALETTE.panelEdge, align: 'center', bold: true,
  });
}

// The results screen after a finish: the final standings (finishers by
// time, then the rest by progress), with the player's result headlined.
// The world behind the panel is frozen where the player crossed.
function drawFinished(ctx, world) {
  const camera = { x: playerKart(world).x, y: playerKart(world).y };
  drawTrack(ctx, camera);
  for (const kart of world.karts) drawKart(ctx, kart, camera, kart.isPlayer);
  ctx.fillStyle = 'rgba(8,10,14,0.6)';
  ctx.fillRect(0, 0, W, H);
  const player = playerKart(world);
  text(ctx, player.finished ? 'YOU FINISHED!' : 'RACE OVER', W / 2, 250, {
    size: 52,
    color: player.finished ? '#8fc97a' : PALETTE.text,
    align: 'center',
    bold: true,
  });
  const lines = world.karts
    .slice()
    .sort((a, b) => (
      a.finished === b.finished
        ? (a.finished ? a.finishTime - b.finishTime : b.progress - a.progress)
        : a.finished ? -1 : 1
    ))
    .map((kart, i) => `${i + 1}. ${kart.name} — ${
      kart.finished
        ? fmtTime(kart.finishTime)
        : `lap ${Math.min(kart.lap, LAPS_TO_WIN)} / ${LAPS_TO_WIN}`
    }`);
  lines.forEach((line, i) => text(ctx, line, W / 2, 310 + i * 30, {
    size: 19,
    color: i === 0 ? PALETTE.panelEdge : PALETTE.text,
    align: 'center',
    bold: i === 0,
  }));
  panel(ctx, W / 2 - 140, 460, 280, 54, PALETTE.panelEdge);
  text(ctx, 'RACE AGAIN', W / 2, 496, {
    size: 20, color: PALETTE.panelEdge, align: 'center', bold: true,
  });
}

// The single draw entry point, dispatched by screen state: the title over
// the grid, the live race with HUD, the countdown veil, and the frozen
// results. The camera is always the player's kart except on the title.
// The pause overlay: a dim veil and a PAUSED panel over the frozen race.
// The world does not tick while paused, so the frame behind is still.
function drawPaused(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,14,0.5)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 150, H / 2 - 50, 300, 100, PALETTE.panelEdge);
  text(ctx, 'PAUSED', W / 2, H / 2 - 8, {
    size: 34, color: PALETTE.panelEdge, align: 'center', bold: true,
  });
  text(ctx, 'Press P to resume', W / 2, H / 2 + 30, {
    size: 17, color: PALETTE.text, align: 'center',
  });
}

// The single draw entry point, dispatched by screen state: the title over
// the grid, the live race with HUD, the countdown veil, and the frozen
// results. The camera is always the player's kart except on the title.
export function draw(ctx, world) {
  if (world.screen === SCREEN_TITLE) {
    drawTitle(ctx, world);
    return;
  }
  const camera = { x: playerKart(world).x, y: playerKart(world).y };
  drawTrack(ctx, camera);
  drawItemBoxes(ctx, world, camera);
  for (const kart of world.karts) drawKart(ctx, kart, camera, kart.isPlayer);
  if (world.screen === SCREEN_COUNTDOWN || world.screen === SCREEN_RACE) {
    drawHud(ctx, world);
  }
  if (world.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, world);
  if (world.paused) drawPaused(ctx, world);
  if (world.screen === SCREEN_FINISHED) drawFinished(ctx, world);
}
