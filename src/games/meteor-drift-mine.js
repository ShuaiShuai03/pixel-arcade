import { wrap, torusDistance, WIDTH, HEIGHT } from './meteor-drift-math.js';
import { rockRadius, fracture, resolvePair } from './meteor-drift-physics.js';

export const MINE_KEY = 'KeyE';
export const MINE_RADIUS = 5;
export const MINE_EJECT = 30;
export const MINE_ARM = 1.8;
export const MINE_FUSE = 7;
export const MINE_TRIGGER = 12;
export const MINE_FRINGE = 1.5;
export const MINE_ROUND_ENERGY = 2400;
export const ROUNDS_PER_HIT = 4;
export const BLAST_SECONDS = 0.45;
export const NOTE_SECONDS = 1.4;
const LIT_FUSE = 0.65;
const TICK_SLOW = 0.9;
const TICK_FAST = 0.2;
const TICK_RANGE = 150;
const DEBRIS = 10;
const DEBRIS_SPEED = 70;
const CORE_MASS = 1e9;
const CUE_LIMIT = 12;
const TRACK_SPACING = 6;

export const mineReach = (rounds) => 20 + 1.25 * rounds;
export const minePower = (rounds) =>
  rounds > 0 ? Math.max(1, Math.floor(rounds / ROUNDS_PER_HIT)) : 0;
export const mineBlock = (s) =>
  s.mine ? 'out' : s.reload > 0 ? 'reload' : s.ammo <= 0 ? 'empty' : null;
export function mineState(s) {
  if (s.mine) return s.mine.arm > 0 ? 'arming' : 'live';
  return mineBlock(s) ?? 'ready';
}
export function mineTrack(mine, clearance) {
  if (!mine) return [];
  const fuse = Math.max(0, mine.fuse),
    steps = Math.ceil((Math.hypot(mine.vx, mine.vy) * fuse) / TRACK_SPACING),
    radius = mineReach(mine.rounds) + clearance;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = steps ? (fuse * i) / steps : 0;
    return {
      x: wrap(mine.x + mine.vx * t, WIDTH),
      y: wrap(mine.y + mine.vy * t, HEIGHT),
      radius,
    };
  });
}
export function cue(s, name) {
  s.cues.push(name);
  if (s.cues.length > CUE_LIMIT) s.cues.shift();
}
const solidRocks = (s) => s.rocks.filter((r) => !r.dead && (r.birth ?? 0) <= 0);

function shatter(s, caught, hits, random) {
  const queue = [...caught];
  let left = hits;
  while (left > 0 && queue.length) {
    const rock = queue.shift(),
      spent = Math.min(left, rock.hp ?? 1);
    rock.hp = (rock.hp ?? 1) - spent;
    rock.flash = 0.18;
    left -= spent;
    if (rock.hp > 0) continue;
    const first = s.rocks.length;
    fracture(s, rock, random);
    queue.push(...s.rocks.slice(first));
  }
  return hits - left;
}
function burst(s, random) {
  const mine = s.mine,
    reach = mineReach(mine.rounds),
    rocks = solidRocks(s),
    gap = (r) => torusDistance(mine, r) - rockRadius(r),
    caught = rocks
      .filter((r) => r.kind !== 'volatile' && gap(r) <= reach)
      .sort((a, b) => gap(a) - gap(b)),
    lit = rocks.filter(
      (r) => r.kind === 'volatile' && r.fuse === undefined && gap(r) <= reach * MINE_FRINGE,
    );
  for (const r of caught)
    r.impactEnergy = (r.impactEnergy ?? 0) + (mine.rounds * MINE_ROUND_ENERGY) / caught.length;
  const hits = shatter(s, caught, minePower(mine.rounds), random);
  for (const r of lit) {
    r.fuse = LIT_FUSE;
    r.hp = 1;
    r.flash = 0.18;
  }
  for (let i = 0; i < DEBRIS; i++) {
    const a = (i * Math.PI * 2) / DEBRIS;
    s.particles.push({
      x: mine.x,
      y: mine.y,
      vx: mine.vx + Math.cos(a) * DEBRIS_SPEED,
      vy: mine.vy + Math.sin(a) * DEBRIS_SPEED,
      life: 0.6,
      mass: mine.mass / DEBRIS,
      kind: 'mine',
    });
  }
  s.mine = null;
  s.mineBlasts++;
  s.blast = { x: mine.x, y: mine.y, reach, life: BLAST_SECONDS, hits, lit: lit.length };
  cue(s, 'blast');
  return s.blast;
}
export function stepMine(s, dt, random) {
  const mine = s.mine;
  if (!mine) return null;
  mine.x = wrap(mine.x + mine.vx * dt, WIDTH);
  mine.y = wrap(mine.y + mine.vy * dt, HEIGHT);
  for (const w of s.wells ?? [])
    resolvePair(
      mine,
      { x: w.x, y: w.y, vx: 0, vy: 0 },
      MINE_RADIUS,
      w.core,
      mine.mass,
      CORE_MASS,
      1,
    );
  mine.fuse -= dt;
  if (mine.arm > 0) {
    mine.arm = Math.max(0, mine.arm - dt);
    if (mine.arm > 0) return null;
    cue(s, 'armed');
  }
  const nearest = Math.min(
    Infinity,
    ...solidRocks(s).map((r) => torusDistance(mine, r) - rockRadius(r) - MINE_TRIGGER),
  );
  if (nearest <= 0 || mine.fuse <= 0) return burst(s, random);
  mine.pace = TICK_FAST + (TICK_SLOW - TICK_FAST) * Math.min(1, Math.max(0, nearest / TICK_RANGE));
  mine.tick -= dt;
  if (mine.tick <= 0) {
    cue(s, 'tick');
    mine.tick = mine.pace;
  }
  return null;
}
