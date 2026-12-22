import { clamp } from '../shared/utils.js';
import { TOP, ROW, clampLevel, riverLanes } from './river-hop-levels.js';

export const FROGLET_REACH = 16;
export const FROGLET_CLIMB = 0.5;
export const FROGLET_EDGE = 24;
export const FROGLET_MEET_TIME = 6;
export const frogletAway = (froglet) => froglet.x < 4 || froglet.x > 476;
export const FROGLET_SPOTS = Object.freeze(
  [
    [2, 0.5, 240],
    [1, 0.5, 200],
    [0, 1, 330],
    [1, 0, 150],
    [1, 0.5, 150],
    [0, 0, 0],
    [2, 1, 330],
    [1, 1, 330],
    [2, 0, 330],
    [0, 1, 330],
    [1, 0, 150],
    [0, 1, 0],
    [1, 0.5, 150],
    [0, 1, 330],
    [1, 0, 150],
    [0, 0.5, 150],
    [1, 0, 150],
    [2, 1, 330],
    [0, 0.5, 330],
    [0, 0, 0],
    [2, 0.5, 3],
    [1, 0.5, 0],
    [1, 1, 150],
    [1, 0.5, 3],
    [2, 0, 0],
    [0, 0, 150],
    [0, 0.5, 0],
    [0, 1, 150],
    [1, 0.5, 4],
    [0, 1, 0],
  ].map(Object.freeze),
);

function spotOffset(o, fraction) {
  return o.w >= 2 * FROGLET_EDGE
    ? clamp(Math.round(o.w * fraction), FROGLET_EDGE, o.w - FROGLET_EDGE)
    : o.w / 2;
}
function driftedX(lane, o, offset) {
  const x = o.x + lane.speed * FROGLET_MEET_TIME,
    lo = -o.w - 24,
    wrapped = lane.span ? lo + ((((x - lo) % lane.span) + lane.span) % lane.span) : x;
  return wrapped + offset;
}
function chooseDeck(lane, fraction, aim) {
  if (lane.kind === 'stones') return lane.objects[clamp(aim, 0, lane.objects.length - 1)];
  if (lane.kind === 'ferry') return lane.objects[0];
  const miss = (o) => Math.abs(driftedX(lane, o, spotOffset(o, fraction)) - aim);
  return lane.objects.reduce((best, o) => (miss(o) < miss(best) ? o : best));
}
export function frogletSpot(level) {
  const n = clampLevel(level),
    [index, fraction, aim] = FROGLET_SPOTS[n - 1],
    lane = riverLanes(n)[index],
    o = chooseDeck(lane, fraction, aim),
    offset = spotOffset(o, fraction);
  return { row: lane.row, deck: o.id, kind: lane.kind, offset, x: o.x + offset };
}
export function createFroglet(level) {
  const spot = frogletSpot(level);
  return {
    state: 'waiting',
    row: spot.row,
    deck: spot.deck,
    kind: spot.kind,
    offset: spot.offset,
    x: spot.x,
    y: TOP + spot.row * ROW + 14,
    afloat: true,
    climb: 0,
    home: null,
    bonus: 0,
  };
}
