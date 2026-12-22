// Mudfield 500 — track geometry: a closed circuit defined by control points,
// resampled into a dense polyline (Catmull-Rom).
//
// Every kart, item and camera query goes through the functions here, so the
// track is one source of truth. World coordinates are unbounded; the renderer
// draws only the part of the world inside the camera view. Progress is always
// measured as arc length along the centerline, never as Euclidean distance,
// which is what keeps laps honest on corners and chicanes.

import { TRACK } from './config.js';

/** Control points of the circuit, in world coordinates. The loop is closed. */
const CONTROL_POINTS = TRACK.controlPoints;

/** Resample the closed Catmull-Rom spline through CONTROL_POINTS into a dense polyline. */
function buildCenterline() {
  const points = [];
  const n = CONTROL_POINTS.length;
  const samplesPerSegment = 40;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s += 1) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      points.push({
        x: 0.5 * (
          (2 * p1.x) + (-p0.x + p2.x) * t
          + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2
          + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
        ),
        y: 0.5 * (
          (2 * p1.y) + (-p0.y + p2.y) * t
          + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2
          + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
        ),
      });
    }
  }
  return points;
}

// The dense centerline, built once at import time. 40 samples per segment
// through 10 control points gives 400 points, dense enough that stroking
// the polyline looks like a smooth road and nearestOnTrack stays exact.
const CENTERLINE = buildCenterline();

/** Cumulative arc length along the centerline, in the same units as the coordinates. */
const CUMULATIVE = (() => {
  const lengths = [0];
  for (let i = 1; i <= CENTERLINE.length; i += 1) {
    const a = CENTERLINE[i - 1];
    const b = CENTERLINE[i % CENTERLINE.length];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return lengths;
})();

// The full lap distance in world units. Every progress, lap and item
// calculation is expressed against this number, so changing the control
// points retunes the race without touching a single other module.
export const TRACK_LENGTH = CUMULATIVE[CUMULATIVE.length - 1];

// The renderer strokes this directly; the simulation only ever asks
// pointAt and nearestOnTrack, so the polyline itself stays read-only.
/** The centerline as a dense polyline (read-only). */
export const centerline = CENTERLINE;

// Binary-search the cumulative-length table for the segment containing `s`,
// then interpolate inside it. The returned normal points to the left of
// travel, which is what gridSpawn and item placement use to offset across
// the road. Wrapping makes negative s (the grid behind the finish) work.
/** The point and travel direction at arc length `s` (wrapped into [0, TRACK_LENGTH)). */
export function pointAt(s) {
  const target = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let lo = 0;
  let hi = CUMULATIVE.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (CUMULATIVE[mid] <= target) lo = mid;
    else hi = mid;
  }
  const a = CENTERLINE[lo % CENTERLINE.length];
  const b = CENTERLINE[(lo + 1) % CENTERLINE.length];
  const segLen = CUMULATIVE[lo + 1] - CUMULATIVE[lo] || 1;
  const t = (target - CUMULATIVE[lo]) / segLen;
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, angle: Math.atan2(dy, dx), nx: -dy / len, ny: dx / len };
}

/** The nearest centerline sample to (x, y): { s, distance, angle }. The search is
 *  windowed around `hintS` (the kart's last known progress) for speed. */
export function nearestOnTrack(x, y, hintS = 0) {
  // The windowed search: only samples near the hint are considered, which
  // is exact in practice because a kart moves at most one sample per step
  // and the hint is its own last progress. A full scan would cost 400
  // distance checks per kart per step for no extra accuracy.
  const n = CENTERLINE.length;
  const hintIndex = Math.max(0, Math.min(n - 1, Math.floor((hintS / TRACK_LENGTH) * n)));
  let best = { index: hintIndex, d2: Infinity };
  for (let offset = -40; offset <= 40; offset += 1) {
    const index = (hintIndex + offset + n) % n;
    const p = CENTERLINE[index];
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 < best.d2) best = { index, d2 };
  }
  const point = pointAt(CUMULATIVE[best.index]);
  return { s: CUMULATIVE[best.index], distance: Math.sqrt(best.d2), angle: point.angle };
}

/** The finish line: a point on the centerline at s=0, perpendicular to travel. */
export const FINISH = pointAt(0);

// Place a kart on the starting grid: rows step back from the finish line
// and lanes offset across the road through the centerline normal, so the
// grid is always perpendicular to travel at the spawn point.
/** A spawn point on the grid behind the finish line: `row` rows back, `lane` across. */
export function gridSpawn(row, lane) {
  const s = -TRACK.halfWidth * 2.2 - row * 46;
  const point = pointAt(s);
  const across = lane === 0
    ? -TRACK.halfWidth * 0.45
    : TRACK.halfWidth * 0.45;
  return {
    x: point.x + point.nx * across,
    y: point.y + point.ny * across,
    angle: point.angle,
    s,
  };
}
