// Mudfield 500 — rendering only: striped racing curbs, dirt shortcut, glowing
// boost pads, scenic pines/pond/grandstands/tire barriers, rounded karts with
// drift sparks & boost flames, animated item boxes, dropped bananas, crisp HUD,
// minimap, title screen over the live grid, and clean non-overlapping results.
import { FIELD, FONT, ITEMS, KART, LAPS_TO_WIN, PALETTE, SHORTCUT, TRACK } from './config.js';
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

// Deterministic scenic props placed well clear of the asphalt.
const TREES = [
  { x: 960, y: 1290, r: 34 }, { x: 1120, y: 1240, r: 28 }, { x: 1030, y: 1180, r: 26 },
  { x: 1860, y: 1260, r: 32 }, { x: 1960, y: 1210, r: 26 }, { x: 2220, y: 1240, r: 30 },
  { x: 1380, y: 560, r: 30 }, { x: 1480, y: 590, r: 24 }, { x: 860, y: 690, r: 34 },
  { x: 930, y: 760, r: 25 }, { x: 2380, y: 820, r: 34 }, { x: 2470, y: 920, r: 28 },
  { x: 180, y: 1460, r: 32 }, { x: 190, y: 1580, r: 28 }, { x: 380, y: 1790, r: 30 },
  { x: 2940, y: 1420, r: 34 }, { x: 3040, y: 1330, r: 28 }, { x: 2860, y: 310, r: 32 },
  { x: 1050, y: 40, r: 28 }, { x: 1680, y: 50, r: 30 }, { x: 520, y: 140, r: 32 },
  { x: 2550, y: 1760, r: 34 }, { x: 1960, y: 1820, r: 30 }, { x: 1120, y: 1840, r: 32 },
];

const TIRE_BARRIERS = [
  { x: 2960, y: 1240 }, { x: 3015, y: 1150 }, { x: 3020, y: 1040 }, { x: 2985, y: 940 },
  { x: 225, y: 680 }, { x: 195, y: 780 }, { x: 185, y: 885 }, { x: 190, y: 990 },
  { x: 2770, y: 430 }, { x: 2670, y: 365 }, { x: 2560, y: 315 },
];

function fmtTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--';
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function text(ctx, str, x, y, { size = 16, color = PALETTE.text, align = 'left', bold = false, font = FONT } = {}) {
  ctx.font = `${bold ? '700 ' : ''}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function roundRect(ctx, x, y, w, h, r = 8) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, edge = PALETTE.panelEdge, alpha = 0.88) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = `rgba(18,21,28,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawScenery(ctx, camera) {
  const screen = (x, y) => [x - camera.x + W / 2, y - camera.y + H / 2];

  // Scenic infield pond with sandy rim and highlight shimmer
  const [wx, wy] = screen(1580, 960);
  if (wx > -420 && wx < W + 420 && wy > -280 && wy < H + 280) {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.fillStyle = '#c8ba96';
    ctx.beginPath(); ctx.ellipse(0, 0, 290, 155, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath(); ctx.ellipse(0, 0, 268, 136, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.waterLight;
    ctx.beginPath(); ctx.ellipse(-55, -24, 120, 44, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.ellipse(-70, -34, 52, 12, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Grandstands beside the start/finish straight
  const [gx, gy] = screen(590, 1800);
  if (gx > -360 && gx < W + 360 && gy > -160 && gy < H + 160) {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(-176, -42, 360, 96);
    ctx.fillStyle = '#2d333d';
    ctx.fillRect(-180, -48, 360, 92);
    // Spectator rows with colourful dots
    const crowdColors = ['#f2c94c', '#e5534b', '#4fc3f7', '#f5f2e8', '#7ad17b', '#c586f0'];
    for (let row = 0; row < 4; row += 1) {
      ctx.fillStyle = row % 2 === 0 ? '#404856' : '#353c48';
      ctx.fillRect(-172, -40 + row * 20, 344, 16);
      for (let col = 0; col < 18; col += 1) {
        if ((row * 7 + col * 3) % 5 === 0) continue;
        ctx.fillStyle = crowdColors[(row * 5 + col * 2) % crowdColors.length];
        ctx.beginPath();
        ctx.arc(-158 + col * 18.5, -32 + row * 20, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#d94444';
    ctx.fillRect(-180, -54, 360, 8);
    ctx.restore();
  }

  // Pine tree clusters
  for (const t of TREES) {
    const [tx, ty] = screen(t.x, t.y);
    if (tx < -60 || tx > W + 60 || ty < -60 || ty > H + 60) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.arc(tx + 7, ty + 8, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d4724';
    ctx.beginPath(); ctx.arc(tx, ty, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e6b34';
    ctx.beginPath(); ctx.arc(tx - 3, ty - 3, t.r * 0.78, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a8f49';
    ctx.beginPath(); ctx.arc(tx - 6, ty - 6, t.r * 0.48, 0, Math.PI * 2); ctx.fill();
  }

  // Red & white corner tire barriers
  for (let i = 0; i < TIRE_BARRIERS.length; i += 1) {
    const [bx, by] = screen(TIRE_BARRIERS[i].x, TIRE_BARRIERS[i].y);
    if (bx < -40 || bx > W + 40 || by < -40 || by > H + 40) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.arc(bx + 3, by + 4, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i % 2 === 0 ? '#e5534b' : '#f2ede2';
    ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#262930';
    ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTrack(ctx, world, camera) {
  // Mowed grass stripes in world space
  const tile = 220;
  const x0 = Math.floor((camera.x - W / 2) / tile) * tile;
  const y0 = Math.floor((camera.y - H / 2) / tile) * tile;
  for (let x = x0; x < camera.x + W / 2 + tile; x += tile) {
    for (let y = y0; y < camera.y + H / 2 + tile; y += tile) {
      ctx.fillStyle = ((Math.floor(x / tile) + Math.floor(y / tile)) & 1) === 0 ? PALETTE.grass : PALETTE.grassDark;
      ctx.fillRect(x - camera.x + W / 2, y - camera.y + H / 2, tile + 1, tile + 1);
    }
  }

  const screen = (p) => [p.x - camera.x + W / 2, p.y - camera.y + H / 2];

  // Dirt shortcut trail cutting across the upper-right bend
  const [sx0, sy0] = screen(SHORTCUT.from);
  const [sx1, sy1] = screen(SHORTCUT.to);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.shortcutEdge;
  ctx.lineWidth = SHORTCUT.halfWidth * 2 + 8;
  ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1); ctx.stroke();
  ctx.strokeStyle = PALETTE.shortcut;
  ctx.lineWidth = SHORTCUT.halfWidth * 2;
  ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1); ctx.stroke();
  ctx.restore();

  const trace = (width, style, dash) => {
    ctx.beginPath();
    centerline.forEach((p, i) => {
      const [sx, sy] = screen(p);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineCap = dash ? 'butt' : 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.setLineDash(dash ?? []);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  // Outer kerb shadow + alternating red/white racing curbs + smooth asphalt + centre line
  trace(TRACK.halfWidth * 2 + 28, 'rgba(0,0,0,0.22)');
  trace(TRACK.halfWidth * 2 + 22, PALETTE.kerbWhite);
  trace(TRACK.halfWidth * 2 + 22, PALETTE.kerb, [28, 28]);
  trace(TRACK.halfWidth * 2, PALETTE.road);
  trace(TRACK.halfWidth * 2 - 14, PALETTE.roadLight);
  trace(4, 'rgba(242,237,226,0.35)', [28, 28]);

  // Boost chevron pads embedded on the asphalt
  for (const pad of world.boostPads) {
    const [px, py] = screen(pad);
    if (px < -80 || px > W + 80 || py < -80 || py > H + 80) continue;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pad.angle);
    roundRect(ctx, -34, -22, 68, 44, 6);
    ctx.fillStyle = 'rgba(20,30,44,0.92)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.boost;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    for (let k = -1; k <= 1; k += 1) {
      const ox = k * 16;
      ctx.strokeStyle = k === 1 ? '#ffffff' : k === 0 ? PALETTE.boost : '#ffe052';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(ox - 6, -12);
      ctx.lineTo(ox + 6, 0);
      ctx.lineTo(ox - 6, 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Chequered start/finish band + overhead gantry pillars
  const finish = pointAt(0);
  const [fx, fy] = screen(finish);
  if (fx > -200 && fx < W + 200 && fy > -200 && fy < H + 200) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(finish.angle);
    const cols = 3;
    const rows = 12;
    const cell = (TRACK.halfWidth * 2) / rows;
    for (let c = 0; c < cols; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        ctx.fillStyle = (c + r) % 2 === 0 ? PALETTE.finish : PALETTE.finishLight;
        ctx.fillRect((c - 1.5) * 10, -TRACK.halfWidth + r * cell, 10, cell + 0.5);
      }
    }
    // Overhead racing gantry posts
    ctx.fillStyle = '#e5534b';
    ctx.fillRect(-10, -TRACK.halfWidth - 24, 20, 14);
    ctx.fillRect(-10, TRACK.halfWidth + 10, 20, 14);
    ctx.fillStyle = 'rgba(242,201,76,0.35)';
    ctx.fillRect(-3, -TRACK.halfWidth - 10, 6, (TRACK.halfWidth + 10) * 2);
    ctx.restore();
  }

  drawScenery(ctx, camera);
}

function drawSkidAndParticles(ctx, world, camera) {
  for (const s of world.skidMarks) {
    const sx = s.x - camera.x + W / 2;
    const sy = s.y - camera.y + H / 2;
    if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
    ctx.fillStyle = `rgba(18,20,24,${Math.min(0.42, s.life * 0.14)})`;
    ctx.fillRect(sx - 3, sy - 3, 6, 6);
  }
  for (const p of world.particles) {
    const sx = p.x - camera.x + W / 2;
    const sy = p.y - camera.y + H / 2;
    if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawItemBoxesAndHazards(ctx, world, camera) {
  const pulse = 1 + Math.sin(world.elapsed * 5) * 0.08;
  for (const box of world.itemBoxes) {
    if (box.taken) continue;
    const sx = box.x - camera.x + W / 2;
    const sy = box.y - camera.y + H / 2;
    if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(242,201,76,0.22)';
    ctx.beginPath(); ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.PI / 4);
    roundRect(ctx, -14 * pulse, -14 * pulse, 28 * pulse, 28 * pulse, 5);
    ctx.fillStyle = '#2d2412';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    text(ctx, '?', sx, sy + 6, { size: 18, color: '#fff3a1', align: 'center', bold: true });
  }
  for (const hz of world.hazards) {
    const sx = hz.x - camera.x + W / 2;
    const sy = hz.y - camera.y + H / 2;
    if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 6, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe052';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 11);
    ctx.lineTo(sx + 10, sy + 8);
    ctx.lineTo(sx - 10, sy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b4e14';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawKart(ctx, kart, camera) {
  const sx = kart.x - camera.x + W / 2;
  const sy = kart.y - camera.y + H / 2;
  if (sx < -55 || sx > W + 55 || sy < -55 || sy > H + 55) return;
  const color = kart.isPlayer ? PALETTE.player : (PALETTE.rival[kart.index - 1] ?? '#ffffff');
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(kart.angle + (kart.spin || 0));

  // Exhaust flame when boosting
  if (kart.effect?.kind === 'boost' || kart.effect?.kind === 'star') {
    const flameColor = kart.effect.kind === 'star' ? PALETTE.boost : '#ff9d4d';
    ctx.fillStyle = flameColor;
    ctx.beginPath();
    ctx.moveTo(-18, -7);
    ctx.lineTo(-34 - Math.random() * 6, 0);
    ctx.lineTo(-18, 7);
    ctx.closePath();
    ctx.fill();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  roundRect(ctx, -16, -13, 38, 30, 8);
  ctx.fill();

  // Four chunky rubber wheels
  ctx.fillStyle = '#13161b';
  for (const [wx, wy] of [[-14, -15], [-14, 10], [6, -14], [6, 9]]) {
    roundRect(ctx, wx, wy, 10, 5.5, 2);
    ctx.fill();
  }

  // Rear spoiler
  ctx.fillStyle = '#1f232b';
  roundRect(ctx, -19, -12, 6, 24, 2);
  ctx.fill();

  // Rounded painted kart chassis
  roundRect(ctx, -16, -12, 36, 24, 8);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // White racing stripe along the nose
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillRect(-10, -2.5, 28, 5);

  // Driver cockpit & glossy helmet
  ctx.fillStyle = '#1e222a';
  ctx.beginPath(); ctx.ellipse(-1, 0, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.isPlayer ? '#fff8dc' : '#f2ede2';
  ctx.beginPath(); ctx.arc(-2, 0, 6.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#252a34';
  ctx.beginPath(); ctx.arc(1.5, 0, 3.6, -Math.PI * 0.45, Math.PI * 0.45); ctx.fill();

  // Active item aura ring
  if (kart.effect) {
    ctx.strokeStyle = kart.effect.kind === 'star' ? PALETTE.boost : kart.effect.kind === 'banana' ? '#ffe052' : '#ff9d4d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Clean name pill above kart
  const pillW = Math.max(46, kart.name.length * 8 + 14);
  roundRect(ctx, sx - pillW / 2, sy - 39, pillW, 17, 5);
  ctx.fillStyle = kart.isPlayer ? 'rgba(242,201,76,0.94)' : 'rgba(18,21,28,0.82)';
  ctx.fill();
  text(ctx, kart.name, sx, sy - 26, {
    size: 11,
    color: kart.isPlayer ? '#14161c' : color,
    align: 'center',
    bold: true,
  });
}

function drawHud(ctx, world) {
  const player = playerKart(world);
  const position = positionOf(world, player);
  const total = world.karts.length;

  // Top-left: Lap, Position (OF 6!), Race Time
  panel(ctx, 18, 16, 290, 92);
  text(ctx, `LAP ${Math.min(player.lap, LAPS_TO_WIN)} / ${LAPS_TO_WIN}`, 34, 48, { size: 24, bold: true });
  text(ctx, `${ordinal(position)} OF ${total}`, 292, 48, {
    size: 20, bold: true, color: position === 1 ? '#7ad17b' : PALETTE.panelEdge, align: 'right',
  });
  text(ctx, `TIME ${fmtTime(world.elapsed)}`, 34, 74, { size: 15, color: PALETTE.muted });
  text(ctx, player.lastLap === null ? 'LAST --:--' : `LAST ${fmtTime(player.lastLap)}`, 292, 74, {
    size: 14, color: PALETTE.muted, align: 'right',
  });
  text(ctx, `LAP TIME ${fmtTime(world.screen === SCREEN_RACE ? world.elapsed - player.lapStart : 0)}`, 34, 96, {
    size: 13, color: PALETTE.text,
  });

  // Top-left lower: Speedometer + Drift/Boost gauge (no text overlap!)
  panel(ctx, 18, 118, 290, 74);
  const kmh = Math.round(Math.abs(player.speed) * 0.2);
  text(ctx, `${kmh} km/h`, 34, 146, { size: 20, bold: true });
  const boostTag = player.effect ? player.effect.label : player.drifting ? 'DRIFTING' : '';
  if (boostTag) {
    text(ctx, boostTag, 292, 146, {
      size: 13, bold: true, align: 'right',
      color: player.effect?.kind === 'banana' ? '#e5534b' : PALETTE.boost,
    });
  }
  const speedRatio = Math.min(1, Math.abs(player.speed) / (KART.maxSpeed * ITEMS.boost.speedMultiplier));
  ctx.fillStyle = '#252a34';
  roundRect(ctx, 34, 156, 258, 10, 4);
  ctx.fill();
  ctx.fillStyle = player.effect?.kind === 'boost' ? '#ff9d4d' : player.effect?.kind === 'star' ? PALETTE.boost : PALETTE.panelEdge;
  roundRect(ctx, 34, 156, Math.max(6, 258 * speedRatio), 10, 4);
  ctx.fill();
  text(ctx, 'WASD / Arrows · E Item · P Pause · M Mute', 34, 182, { size: 11, color: PALETTE.muted });

  // Top-right: Held item badge
  const itemColor = player.heldItem ? ITEMS[player.heldItem].color : '#4a4f59';
  panel(ctx, W - 266, 16, 248, 60, itemColor);
  text(ctx, 'ITEM', W - 248, 38, { size: 11, color: PALETTE.muted, bold: true });
  text(ctx,
    player.heldItem ? `${ITEMS[player.heldItem].label}  [E / SPACE]` : 'Drive through a ? box',
    W - 248, 62, { size: 16, bold: true, color: player.heldItem ? itemColor : PALETTE.muted });

  drawMinimap(ctx, world);
}

function drawMinimap(ctx, world) {
  const mapW = 248;
  const mapH = 148;
  const x = W - mapW - 18;
  const y = 88;
  panel(ctx, x, y, mapW, mapH, '#4f5664');
  const bounds = { minX: 160, maxX: 3060, minY: 60, maxY: 1820 };
  const map = (px, py) => [
    x + 12 + ((px - bounds.minX) / (bounds.maxX - bounds.minX)) * (mapW - 24),
    y + 12 + ((py - bounds.minY) / (bounds.maxY - bounds.minY)) * (mapH - 24),
  ];
  ctx.beginPath();
  centerline.forEach((p, i) => {
    const [mx, my] = map(p.x, p.y);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#d4cebe';
  ctx.stroke();

  const [fx, fy] = map(pointAt(0).x, pointAt(0).y);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx - 3, fy - 6, 6, 12);

  for (const kart of world.karts) {
    const [mx, my] = map(kart.x, kart.y);
    ctx.fillStyle = kart.isPlayer ? PALETTE.player : PALETTE.rival[kart.index - 1];
    ctx.beginPath();
    ctx.arc(mx, my, kart.isPlayer ? 5.2 : 3.6, 0, Math.PI * 2);
    ctx.fill();
    if (kart.isPlayer) {
      ctx.strokeStyle = '#14161c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawCountdown(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,14,0.24)';
  ctx.fillRect(0, 0, W, H);
  const n = Math.ceil(world.countdown);
  panel(ctx, W / 2 - 190, 56, 380, 120, n > 0 ? PALETTE.panelEdge : '#7ad17b', 0.88);
  text(ctx, n > 0 ? String(n) : 'GO!', W / 2, 134, {
    size: 78, color: n > 0 ? PALETTE.panelEdge : '#7ad17b', align: 'center', bold: true,
  });
  text(ctx, 'WASD / Arrows · E Item · Drift to boost', W / 2, 162, {
    size: 13, color: PALETTE.muted, align: 'center',
  });
}

function drawTitle(ctx, world) {
  const f = pointAt(-120);
  const camera = { x: f.x + 120, y: f.y - 125 };
  drawTrack(ctx, world, camera);
  drawItemBoxesAndHazards(ctx, world, camera);
  for (const kart of world.karts) drawKart(ctx, kart, camera);
  ctx.fillStyle = 'rgba(10,12,18,0.24)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 390, 38, 780, 266, PALETTE.panelEdge, 0.92);
  text(ctx, 'MUDFIELD 500', W / 2, 110, {
    size: 58, color: PALETTE.panelEdge, align: 'center', bold: true,
  });
  text(ctx, 'A six-kart sprint on the Mudfield circuit: 3 laps, boost pads, shortcut & items.',
    W / 2, 150, { size: 19, color: PALETTE.text, align: 'center' });
  text(ctx, 'Drive: WASD / Arrows  ·  Item: E or Space  ·  Hold corners to drift-boost',
    W / 2, 182, { size: 16, color: PALETTE.muted, align: 'center' });
  if (world.bestTime !== null) {
    text(ctx, `Best finish: ${fmtTime(world.bestTime)}`, W / 2, 212, {
      size: 15, color: '#7ad17b', align: 'center', bold: true,
    });
  }
  panel(ctx, W / 2 - 145, 232, 290, 54, PALETTE.panelEdge, 0.96);
  text(ctx, 'START RACE', W / 2, 267, {
    size: 22, color: PALETTE.panelEdge, align: 'center', bold: true,
  });
}

function drawFinished(ctx, world) {
  ctx.fillStyle = 'rgba(10,12,18,0.68)';
  ctx.fillRect(0, 0, W, H);
  const player = playerKart(world);
  const ranked = [...world.karts].sort((a, b) => (
    a.finished === b.finished
      ? (a.finished ? a.finishTime - b.finishTime : b.totalProgress - a.totalProgress)
      : a.finished ? -1 : 1
  ));
  const playerRank = ranked.indexOf(player) + 1;
  panel(ctx, W / 2 - 300, 108, 600, 496, playerRank === 1 ? '#7ad17b' : PALETTE.panelEdge, 0.92);
  text(ctx, playerRank === 1 ? 'VICTORY!' : 'YOU FINISHED!', W / 2, 182, {
    size: 52, color: playerRank === 1 ? '#7ad17b' : PALETTE.panelEdge, align: 'center', bold: true,
  });
  text(ctx, `FINISHED ${ordinal(playerRank)} OF ${world.karts.length}  ·  ${fmtTime(player.finishTime)}`,
    W / 2, 218, { size: 17, color: PALETTE.muted, align: 'center', bold: true });

  ranked.forEach((kart, i) => {
    const ry = 266 + i * 40;
    const isMe = kart.isPlayer;
    if (isMe) {
      ctx.fillStyle = 'rgba(242,201,76,0.16)';
      roundRect(ctx, W / 2 - 250, ry - 24, 500, 34, 6);
      ctx.fill();
    }
    const dotColor = kart.isPlayer ? PALETTE.player : PALETTE.rival[kart.index - 1];
    ctx.fillStyle = dotColor;
    ctx.beginPath(); ctx.arc(W / 2 - 220, ry - 7, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${kart.name}`, W / 2 - 198, ry, {
      size: 20, color: isMe ? PALETTE.panelEdge : PALETTE.text, bold: isMe || i === 0,
    });
    text(ctx, kart.finished ? fmtTime(kart.finishTime) : `Lap ${Math.min(kart.lap, LAPS_TO_WIN)}/${LAPS_TO_WIN}`,
      W / 2 + 230, ry, {
        size: 19, color: i === 0 ? '#7ad17b' : PALETTE.muted, align: 'right', bold: isMe || i === 0,
      });
  });

  panel(ctx, W / 2 - 145, 514, 290, 56, PALETTE.panelEdge, 0.96);
  text(ctx, 'RACE AGAIN', W / 2, 550, {
    size: 21, color: PALETTE.panelEdge, align: 'center', bold: true,
  });
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,10,14,0.5)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 150, H / 2 - 50, 300, 100, PALETTE.panelEdge);
  text(ctx, 'PAUSED', W / 2, H / 2 - 8, { size: 34, color: PALETTE.panelEdge, align: 'center', bold: true });
  text(ctx, 'Press P to resume', W / 2, H / 2 + 30, { size: 17, color: PALETTE.text, align: 'center' });
}

export function draw(ctx, world) {
  if (world.screen === SCREEN_TITLE) {
    drawTitle(ctx, world);
    return;
  }
  const camera = { x: playerKart(world).x, y: playerKart(world).y };
  drawTrack(ctx, world, camera);
  drawSkidAndParticles(ctx, world, camera);
  drawItemBoxesAndHazards(ctx, world, camera);
  for (const kart of world.karts) drawKart(ctx, kart, camera);
  if (world.screen === SCREEN_COUNTDOWN || world.screen === SCREEN_RACE) {
    drawHud(ctx, world);
  }
  if (world.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, world);
  if (world.paused) drawPaused(ctx);
  if (world.screen === SCREEN_FINISHED) drawFinished(ctx, world);
}
