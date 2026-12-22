// All drawing for Mudfield 500. The camera follows the player kart; the circuit comes from
// track.js, race state from world.js. Everything is canvas primitives — no images, no fonts
// beyond the system stack, no network.
import { FIELD, FONT, HUD_SPEED_FACTOR, ITEMS, LAPS_TO_WIN, PALETTE, TRACK } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACE, SCREEN_TITLE, playerKart, positionOf } from './world.js';
import { centerline, pointAt } from './track.js';

const VIEW_W = FIELD.width;
const VIEW_H = FIELD.height;

function clock(seconds) {
  if (seconds === null || seconds === undefined) return '--:--';
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function glyph(ctx, str, x, y, opts = {}) {
  const { size = 16, color = PALETTE.text, align = 'left', bold = false } = opts;
  ctx.font = `${bold ? '700 ' : ''}${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function plaque(ctx, x, y, w, h, edge = PALETTE.panelEdge) {
  ctx.fillStyle = 'rgba(20,22,28,0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

function drawRoad(ctx, camera) {
  // Grass mowing stripes, aligned to world space so the pattern does not swim with the camera.
  const tile = 400;
  const startX = Math.floor((camera.x - VIEW_W / 2) / tile) * tile;
  const startY = Math.floor((camera.y - VIEW_H / 2) / tile) * tile;
  for (let x = startX; x < camera.x + VIEW_W / 2 + tile; x += tile) {
    for (let y = startY; y < camera.y + VIEW_H / 2 + tile; y += tile) {
      ctx.fillStyle = ((x / tile + y / tile) & 1) === 0 ? PALETTE.grass : PALETTE.grassDark;
      ctx.fillRect(x - camera.x + VIEW_W / 2, y - camera.y + VIEW_H / 2, tile, tile);
    }
  }
  const project = (p) => [p.x - camera.x + VIEW_W / 2, p.y - camera.y + VIEW_H / 2];
  const strokeRoad = (width, style, dash) => {
    ctx.beginPath();
    centerline.forEach((p, i) => {
      const [sx, sy] = project(p);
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
  strokeRoad(TRACK.halfWidth * 2 + 14, '#b8b0a0');
  strokeRoad(TRACK.halfWidth * 2, PALETTE.road);
  strokeRoad(TRACK.halfWidth * 2 - 8, '#454a52');
  strokeRoad(TRACK.halfWidth * 2, 'rgba(232,212,77,0.9)', [26, 22]);
  // Chequered start/finish band across the road at arc length zero.
  const flag = pointAt(0);
  const [flagX, flagY] = project(flag);
  const cell = 9;
  for (let row = -2; row < 2; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const along = (col - 4) * cell;
      const across = row * cell * 2;
      ctx.fillStyle = ((row + col) & 1) === 0 ? PALETTE.finishLight : PALETTE.finish;
      ctx.save();
      ctx.translate(
        flagX + Math.cos(flag.angle) * along + Math.cos(flag.angle + Math.PI / 2) * across,
        flagY + Math.sin(flag.angle) * along + Math.sin(flag.angle + Math.PI / 2) * across,
      );
      ctx.rotate(flag.angle);
      ctx.fillRect(-cell / 2, -cell, cell, cell * 2);
      ctx.restore();
    }
  }
}

function drawKartShape(ctx, kart, camera, isPlayer) {
  const sx = kart.x - camera.x + VIEW_W / 2;
  const sy = kart.y - camera.y + VIEW_H / 2;
  if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) return;
  const paint = isPlayer ? PALETTE.player : PALETTE.rival[kart.index - 1];
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(kart.angle + (kart.spin ? kart.spin % (Math.PI * 2) : 0));
  // Tyres first, then the body as a tapered hull, then the driver helmet.
  ctx.fillStyle = '#15171c';
  ctx.fillRect(-14, -11, 28, 7);
  ctx.fillRect(-14, 4, 28, 7);
  ctx.beginPath();
  ctx.moveTo(-15, -7);
  ctx.lineTo(8, -8);
  ctx.quadraticCurveTo(16, 0, 8, 8);
  ctx.lineTo(-15, 7);
  ctx.closePath();
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.fillStyle = '#22252e';
  ctx.beginPath();
  ctx.roundRect(-2, -6, 10, 12, 3);
  ctx.fill();
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath();
  ctx.arc(3, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isPlayer ? '#ffffff' : 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  if (isPlayer) {
    ctx.font = '700 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('YOU', sx, sy - 24);
  }
  if (kart.effect) {
    ctx.fillStyle = kart.effect.kind === 'boost' ? '#ffb13d' : kart.effect.kind === 'star' ? '#ffe95e' : '#8fc97a';
    ctx.beginPath();
    ctx.arc(sx, sy - 18, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPickups(ctx, world, camera) {
  for (const item of world.itemBoxes) {
    if (item.taken) continue;
    const sx = item.x - camera.x + VIEW_W / 2;
    const sy = item.y - camera.y + VIEW_H / 2;
    if (sx < -30 || sx > VIEW_W + 30 || sy < -30 || sy > VIEW_H + 30) continue;
    const bob = Math.sin(Date.now() / 240 + item.s) * 2;
    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.fillStyle = '#2b2f3a';
    ctx.beginPath();
    ctx.roundRect(-13, -13, 26, 26, 4);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    glyph(ctx, '?', sx, sy + 5 + bob, { size: 16, color: PALETTE.panelEdge, align: 'center', bold: true });
  }
}

function suffix(n) {
  return `${n}${['st', 'nd', 'rd', 'th'][Math.min(n, 4) - 1]}`;
}

function drawSpeedometer(ctx, player) {
  const cx = VIEW_W - 170;
  const cy = VIEW_H - 120;
  const radius = 58;
  const fraction = Math.min(1, Math.abs(player.speed) / 460);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * 2.25);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#2b2f3a';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * fraction);
  ctx.strokeStyle = fraction > 0.85 ? '#e5534b' : PALETTE.panelEdge;
  ctx.stroke();
  // The needle sweeps with the same fraction as the arc, so the gauge reads at a glance.
  const needleAngle = Math.PI * 0.75 + Math.PI * 1.5 * fraction;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 12), cy + Math.sin(needleAngle) * (radius - 12));
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  glyph(ctx, `${Math.round(Math.abs(player.speed) * HUD_SPEED_FACTOR)}`, cx, cy + 8, { size: 26, align: 'center', bold: true });
  glyph(ctx, 'km/h', cx, cy + 28, { size: 12, color: PALETTE.muted, align: 'center' });
}

function drawHud(ctx, world) {
  const player = playerKart(world);
  plaque(ctx, 16, 14, 380, 106);
  glyph(ctx, `LAP ${Math.min(player.lap, LAPS_TO_WIN)} / ${LAPS_TO_WIN}`, 30, 44, { size: 22, bold: true });
  glyph(ctx, `POSITION ${suffix(positionOf(world, player))} OF 6`, 30, 70, { size: 16, color: PALETTE.muted });
  glyph(ctx, `TIME ${clock(world.elapsed)}`, 30, 92, { size: 15, color: PALETTE.muted });
  glyph(ctx, world.muted ? 'SOUND: off (M)' : 'SOUND: on (M)  PAUSE: P', 30, 114, { size: 13, color: PALETTE.muted });
  plaque(ctx, VIEW_W - 286, 14, 270, 54);
  glyph(ctx, player.heldItem ? `ITEM: ${ITEMS[player.heldItem].label} (E / SPACE)` : 'ITEM: none (hit a ? box)', VIEW_W - 274, 48, { size: 16, bold: true, color: player.heldItem ? PALETTE.panelEdge : PALETTE.muted });
  drawMinimap(ctx, world);
  drawSpeedometer(ctx, player);
}

function drawMinimap(ctx, world) {
  const mapW = 220;
  const mapH = 130;
  const x = VIEW_W - mapW - 16;
  const y = 80;
  plaque(ctx, x, y, mapW, mapH, '#4a4d55');
  const bounds = { minX: 200, maxX: 3100, minY: 100, maxY: 1800 };
  const map = (px, py) => [x + 8 + ((px - bounds.minX) / (bounds.maxX - bounds.minX)) * (mapW - 16), y + 8 + ((py - bounds.minY) / (bounds.maxY - bounds.minY)) * (mapH - 16)];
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

function drawCountdownOverlay(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,14,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const n = Math.ceil(world.countdown);
  glyph(ctx, n > 0 ? String(n) : 'GO!', VIEW_W / 2, VIEW_H / 2 - 20, { size: 96, color: n > 0 ? PALETTE.text : '#8fc97a', align: 'center', bold: true });
  glyph(ctx, 'Arrows / WASD to drive, E or Space for items', VIEW_W / 2, VIEW_H / 2 + 44, { size: 18, color: PALETTE.muted, align: 'center' });
}

function drawTitleScreen(ctx, world) {
  drawRoad(ctx, { x: pointAt(0).x, y: pointAt(0).y });
  ctx.fillStyle = 'rgba(8,10,14,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  glyph(ctx, 'MUDFIELD 500', VIEW_W / 2, 240, { size: 56, color: PALETTE.panelEdge, align: 'center', bold: true });
  glyph(ctx, 'A six-kart sprint on the Mudfield circuit: 3 laps, item boxes, no mercy.', VIEW_W / 2, 285, { size: 19, align: 'center' });
  glyph(ctx, 'Drive: WASD / Arrow keys. Item: E or Space. Pause: P. Mute: M.', VIEW_W / 2, 320, { size: 17, color: PALETTE.muted, align: 'center' });
  if (world.bestTime !== null) glyph(ctx, `Best finish: ${clock(world.bestTime)}`, VIEW_W / 2, 355, { size: 16, color: '#8fc97a', align: 'center' });
  plaque(ctx, VIEW_W / 2 - 140, 390, 280, 54, PALETTE.panelEdge);
  glyph(ctx, 'START RACE', VIEW_W / 2, 426, { size: 20, color: PALETTE.panelEdge, align: 'center', bold: true });
}

function drawResults(ctx, world) {
  const camera = { x: playerKart(world).x, y: playerKart(world).y };
  drawRoad(ctx, camera);
  for (const kart of world.karts) drawKartShape(ctx, kart, camera, kart.isPlayer);
  ctx.fillStyle = 'rgba(8,10,14,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = playerKart(world);
  glyph(ctx, player.finished ? 'YOU FINISHED!' : 'RACE OVER', VIEW_W / 2, 250, { size: 52, color: player.finished ? '#8fc97a' : PALETTE.text, align: 'center', bold: true });
  const standings = world.karts
    .slice()
    .sort((a, b) => (a.finished === b.finished ? (a.finished ? a.finishTime - b.finishTime : b.progress - a.progress) : a.finished ? -1 : 1))
    .map((kart, i) => `${i + 1}. ${kart.name} — ${kart.finished ? clock(kart.finishTime) : `lap ${Math.min(kart.lap, LAPS_TO_WIN)} / ${LAPS_TO_WIN}`}`);
  standings.forEach((line, i) => glyph(ctx, line, VIEW_W / 2, 310 + i * 30, { size: 19, color: i === 0 ? PALETTE.panelEdge : PALETTE.text, align: 'center', bold: i === 0 }));
  plaque(ctx, VIEW_W / 2 - 140, 460, 280, 54, PALETTE.panelEdge);
  glyph(ctx, 'RACE AGAIN', VIEW_W / 2, 496, { size: 20, color: PALETTE.panelEdge, align: 'center', bold: true });
}

export function draw(ctx, world) {
  if (world.screen === SCREEN_TITLE) {
    drawTitleScreen(ctx, world);
    return;
  }
  const camera = { x: playerKart(world).x, y: playerKart(world).y };
  drawRoad(ctx, camera);
  drawPickups(ctx, world, camera);
  for (const kart of world.karts) drawKartShape(ctx, kart, camera, kart.isPlayer);
  if (world.screen === SCREEN_COUNTDOWN || world.screen === SCREEN_RACE) {
    drawHud(ctx, world);
  }
  if (world.screen === SCREEN_COUNTDOWN) drawCountdownOverlay(ctx, world);
  if (world.screen === SCREEN_FINISHED) drawResults(ctx, world);
  if (world.paused && (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN)) {
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    glyph(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 20, { size: 64, color: PALETTE.panelEdge, align: 'center', bold: true });
    glyph(ctx, 'Press P or Enter to resume', VIEW_W / 2, VIEW_H / 2 + 30, { size: 20, align: 'center' });
  }
}
