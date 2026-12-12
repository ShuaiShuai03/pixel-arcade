import { clamp } from '../shared/utils.js';

// Units: pixels and seconds. The simulation always advances in fixed 1/120 s ticks.
export const STEP = 1 / 120;
export const PLAY_TOP = 30; // canvas rows above are the HUD band
export const PLAY_BOTTOM = 292; // canvas rows below are the prompt band
export const ARENA = Object.freeze({ x0: 40, x1: 440, y0: 78, y1: 262 }); // limits for fighter centres
export const BODY = Object.freeze({ hw: 10, hh: 14 }); // matches the 20x28 sprites (10x14 art at 2x)
export const DEG = Math.PI / 180;
export const PILLAR = Object.freeze({ hw: 16, hh: 16 }); // a stone pillar's footprint

export const deepFreeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

export const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const distTo = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

// A shape is a sector, a ring (a sector of half-angle PI) or a lane, fixed in the world.
const shapeContains = (s, x, y) => {
  const dx = x - s.ox,
    dy = y - s.oy;
  if (s.shape === 'lane') {
    const c = Math.cos(s.angle),
      n = Math.sin(s.angle);
    const along = dx * c + dy * n,
      across = -dx * n + dy * c;
    return along >= 0 && along <= s.len && Math.abs(across) <= s.hw;
  }
  if (dx * dx + dy * dy > s.r1 * s.r1) return false;
  if (s.shape === 'ring') return true;
  let d = Math.atan2(dy, dx) - s.angle;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.abs(d) <= s.half;
};
// Does the segment from (x0, y0) to (x1, y1) pass through a pillar's box? (slab test)
export function segmentHitsBox(x0, y0, x1, y1, b) {
  let t0 = 0,
    t1 = 1;
  for (const [o, d, lo, hi] of [
    [x0, x1 - x0, b.x - PILLAR.hw, b.x + PILLAR.hw],
    [y0, y1 - y0, b.y - PILLAR.hh, b.y + PILLAR.hh],
  ]) {
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return false;
      continue;
    }
    let a = (lo - o) / d,
      c = (hi - o) / d;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 > t1) return false;
  }
  return true;
}

// Fighters are the 20x28 rectangles drawn on screen; a hit means any part of one lies in the shape.
const sampleAxis = (half) => Array.from({ length: half + 1 }, (_, i) => i * 2 - half);
const SAMPLE_X = sampleAxis(BODY.hw);
const SAMPLE_Y = sampleAxis(BODY.hh);
// A pillar between the shape's origin and a point shelters that point.
export function shapeHitsBody(s, b, pillars = []) {
  for (const sx of SAMPLE_X)
    for (const sy of SAMPLE_Y) {
      const x = b.x + sx,
        y = b.y + sy;
      if (shapeContains(s, x, y) && !pillars.some((q) => segmentHitsBox(s.ox, s.oy, x, y, q)))
        return true;
    }
  return false;
}

const bodiesOverlap = (a, b) =>
  Math.abs(a.x - b.x) < BODY.hw * 2 && Math.abs(a.y - b.y) < BODY.hh * 2;
const clampBody = (b) => {
  b.x = clamp(b.x, ARENA.x0, ARENA.x1);
  b.y = clamp(b.y, ARENA.y0, ARENA.y1);
};

export const onPillar = (b, pillars) =>
  pillars.some(
    (q) => Math.abs(b.x - q.x) < BODY.hw + PILLAR.hw && Math.abs(b.y - q.y) < BODY.hh + PILLAR.hh,
  );

// Push the player out of the rival; if that would put the player in a pillar, push the rival.
export function separate(p, r, pillars = []) {
  if (!bodiesOverlap(p, r)) return;
  const penX = BODY.hw * 2 - Math.abs(p.x - r.x),
    penY = BODY.hh * 2 - Math.abs(p.y - r.y);
  const keep = { x: p.x, y: p.y },
    sx = p.x >= r.x ? 1 : -1,
    sy = p.y >= r.y ? 1 : -1;
  if (penX <= penY) p.x += sx * penX;
  else p.y += sy * penY;
  clampBody(p);
  if (!onPillar(p, pillars)) return;
  Object.assign(p, keep);
  const rk = { x: r.x, y: r.y };
  if (penX <= penY) r.x -= sx * penX;
  else r.y -= sy * penY;
  clampBody(r);
  if (onPillar(r, pillars)) Object.assign(r, rk);
}

const blocked = (body, other, pillars) =>
  (other && bodiesOverlap(body, other)) || onPillar(body, pillars);

// Move a body along a vector but never into the other body or a pillar.
export function slide(body, other, dx, dy, pillars = []) {
  const keep = { x: body.x, y: body.y };
  body.x += dx;
  clampBody(body);
  if (blocked(body, other, pillars)) body.x = keep.x;
  body.y += dy;
  clampBody(body);
  if (blocked(body, other, pillars)) body.y = keep.y;
}
