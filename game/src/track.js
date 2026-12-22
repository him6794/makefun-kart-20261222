// Circuit geometry for Mudfield 500. The road is a closed Catmull-Rom spline through a
// handful of control points, baked once into a dense lookup table at startup. Everything
// else — spawning, AI lookahead, lap counting — asks this module where the road is.
import { TRACK } from './config.js';

const POINTS = TRACK.controlPoints;
const SUBDIVISIONS = 48; // baked samples per control-point segment

// Cubic Catmull-Rom evaluation at parameter t between p1 and p2, given neighbours p0, p3.
function spline(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function bakeCenterline() {
  const baked = [];
  for (let seg = 0; seg < POINTS.length; seg += 1) {
    const p0 = POINTS[(seg - 1 + POINTS.length) % POINTS.length];
    const p1 = POINTS[seg];
    const p2 = POINTS[(seg + 1) % POINTS.length];
    const p3 = POINTS[(seg + 2) % POINTS.length];
    for (let k = 0; k < SUBDIVISIONS; k += 1) {
      const t = k / SUBDIVISIONS;
      baked.push({ x: spline(p0.x, p1.x, p2.x, p3.x, t), y: spline(p0.y, p1.y, p2.y, p3.y, t) });
    }
  }
  return baked;
}

const TABLE = bakeCenterline();

// TABLE_DIST[i] = arc length from the start of the loop to sample i. The final entry
// closes the loop back to sample 0.
const TABLE_DIST = (() => {
  const dists = [0];
  for (let i = 1; i <= TABLE.length; i += 1) {
    const prev = TABLE[i - 1];
    const next = TABLE[i % TABLE.length];
    dists.push(dists[i - 1] + Math.hypot(next.x - prev.x, next.y - prev.y));
  }
  return dists;
})();

export const TRACK_LENGTH = TABLE_DIST[TABLE_DIST.length - 1];
export const centerline = TABLE; // read-only baked polyline, shared with the renderer

function wrapDistance(s) {
  return ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

function locateSample(s) {
  const target = wrapDistance(s);
  let low = 0;
  let high = TABLE_DIST.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (TABLE_DIST[mid] <= target) low = mid;
    else high = mid;
  }
  return low;
}

/** Interpolated road point at arc length `s`: position, heading and left-hand normal. */
export function pointAt(s) {
  const index = locateSample(s);
  const from = TABLE[index % TABLE.length];
  const to = TABLE[(index + 1) % TABLE.length];
  const span = TABLE_DIST[index + 1] - TABLE_DIST[index] || 1;
  const fraction = (wrapDistance(s) - TABLE_DIST[index]) / span;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const magnitude = Math.hypot(dx, dy) || 1;
  return {
    x: from.x + dx * fraction,
    y: from.y + dy * fraction,
    angle: Math.atan2(dy, dx),
    nx: -dy / magnitude,
    ny: dx / magnitude,
  };
}

/** Closest baked sample to a world position, searching a window around `hintS`. */
export function nearestOnTrack(x, y, hintS = 0) {
  const hint = Math.max(0, Math.min(TABLE.length - 1, Math.floor((wrapDistance(hintS) / TRACK_LENGTH) * TABLE.length)));
  let bestIndex = hint;
  let bestD2 = Infinity;
  for (let step = -48; step <= 48; step += 1) {
    const candidate = (hint + step + TABLE.length) % TABLE.length;
    const sample = TABLE[candidate];
    const d2 = (sample.x - x) ** 2 + (sample.y - y) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIndex = candidate;
    }
  }
  return { s: TABLE_DIST[bestIndex], distance: Math.sqrt(bestD2), angle: pointAt(TABLE_DIST[bestIndex]).angle };
}

/** The start/finish line, at arc length zero. */
export const FINISH = pointAt(0);

/** A grid slot behind the finish line: `row` rows back, `lane` 0 (left) or 1 (right). */
export function gridSpawn(row, lane) {
  const behind = pointAt(-TRACK.halfWidth * 2.2 - row * 46);
  const lateral = lane === 0 ? -TRACK.halfWidth * 0.45 : TRACK.halfWidth * 0.45;
  return {
    x: behind.x + behind.nx * lateral,
    y: behind.y + behind.ny * lateral,
    angle: behind.angle,
    s: behind.s ?? -TRACK.halfWidth * 2.2 - row * 46,
  };
}
