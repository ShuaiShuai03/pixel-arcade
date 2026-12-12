// Lane levers: a lever ('L') swaps which of two trellis gates is open. Lane A tiles ('a' in the
// map) start open and lane B tiles ('b') start shut; a shut gate is a trellis ('=') that pests
// cannot pass but the gardener can step over.
import { RULES, isLive, reaches } from './vine-warden-core.js';
import { pestRoute } from './vine-warden-route.js';

export const LANE_OPEN = '.';
export const LANE_SHUT = '=';

/** Read the lane tiles and the lever from the level map (called once per level load). */
export function readLanes(s) {
  s.lanes = { a: [], b: [] };
  s.lever = null;
  s.openLane = 'a';
  s.grid.forEach((row, r) =>
    row.forEach((ch, c) => {
      if (ch === 'a' || ch === 'b') s.lanes[ch].push({ c, r });
      if (ch === 'L') s.lever = { c, r };
    }),
  );
  applyLanes(s);
}

export function applyLanes(s) {
  for (const id of ['a', 'b'])
    for (const t of s.lanes[id]) s.grid[t.r][t.c] = id === s.openLane ? LANE_OPEN : LANE_SHUT;
}

/** Swap the open lane. Routes depend on it, so every cached route is refreshed. */
export function flipLever(s) {
  s.openLane = s.openLane === 'a' ? 'b' : 'a';
  applyLanes(s);
  s.rootVer++;
}

// How many pests (and a scout at every gate) would walk a road no bloom covers yet: a seedling
// cannot catch the pest in front of it, so only open blooms count.
const guarded = (s, v) =>
  pestRoute(s, v).some((t) => s.plants.some((p) => isLive(p) && reaches(p, t.c, t.r)));
function bareCount(s) {
  const walkers = [
    ...s.invaders.filter((v) => !v.dead && v.held === null),
    ...s.gates.map((g, i) => ({ id: -1 - i, kind: 'beetle', c: g.c, r: g.r, prev: null })),
  ];
  return walkers.filter((v) => !guarded(s, { ...v, rc: null })).length;
}

/**
 * Would pulling the lever now leave fewer pests on bare road? The test flips a copy of the lane
 * state under a private route version, then puts everything back exactly as it was.
 */
export function flipHelps(s) {
  if (!s.lever || !s.plants.some(isLive)) return false;
  const saved = { ver: s.rootVer, routes: s.routes };
  s.rootVer = -1 - s.ticks;
  s.routes = null;
  const now = bareCount(s);
  s.openLane = s.openLane === 'a' ? 'b' : 'a';
  applyLanes(s);
  s.rootVer = -2 - s.ticks - RULES.clearTicks;
  s.routes = null;
  const after = bareCount(s);
  s.openLane = s.openLane === 'a' ? 'b' : 'a';
  applyLanes(s);
  s.rootVer = saved.ver;
  s.routes = saved.routes;
  return after < now;
}
