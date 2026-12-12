// Drifting sky mines: a shot or an interception charge sets one off, and its blast destroys
// nearby enemy rounds, damages nearby raiders and sets off neighbouring mines a moment later.
// Flying into a mine costs a shield, so the pilot shoots mines from a distance.
import { movingCircle } from './sky-raiders-physics.js';
import { hullRects } from './sky-raiders-sprites.js';
import { hitEnemy, hitPlayer, burst } from './sky-raiders-step.js';
import { SECTORS } from './sky-raiders-sectors.js';

export const MINE = { r: 7, blast: 56, fall: 30, drift: 16, damage: 3, chain: 0.12, score: 20 };
const BLAST_LIFE = 0.32;
// Offsets of each drop formation; neighbours in a row or a vee sit inside each other's blast.
export const LAYOUTS = {
  one: [[0, 0]],
  pair: [
    [-40, 0],
    [40, 0],
  ],
  row: [
    [-72, 0],
    [-24, 0],
    [24, 0],
    [72, 0],
  ],
  vee: [
    [-44, -30],
    [0, 0],
    [44, -30],
  ],
};

/** Distance from a point to the nearest edge of a rectangle (0 inside). */
const rectDistance = (x, y, r) =>
  Math.hypot(x - Math.max(r.x, Math.min(x, r.x + r.w)), y - Math.max(r.y, Math.min(y, r.y + r.h)));

export function dropMines(s, env, layout) {
  const offsets = LAYOUTS[layout],
    reach = Math.max(...offsets.map(([dx]) => Math.abs(dx))),
    cx = reach + 24 + env.random() * (432 - 2 * reach),
    vx = (env.random() - 0.5) * MINE.drift;
  for (const [dx, dy] of offsets)
    s.mines.push({
      id: s.nextId++,
      x: cx + dx,
      y: -12 + dy,
      vx,
      vy: MINE.fall,
      r: MINE.r,
      fuse: -1,
    });
}
/** Drop the next formation whenever the sector's schedule says so. */
export function scheduleMines(s, env, h) {
  const plan = SECTORS[s.level - 1].mines;
  if (!plan) return;
  s.mineClock -= h;
  if (s.mineClock > 0) return;
  dropMines(s, env, plan.layouts[s.mineCount % plan.layouts.length]);
  s.mineCount++;
  s.mineClock = plan.every;
}
/** Player rounds that reach a mine during the coming step are spent on it and light it at once. */
export function shootMines(s, h) {
  if (!s.mines.length) return;
  const spent = new Set();
  for (const bullet of s.bullets) {
    if (bullet.owner !== 'player' || bullet.life <= 0) continue;
    let first = null;
    for (const mine of s.mines) {
      if (mine.fuse === 0) continue;
      const time = movingCircle(bullet, mine, h);
      if (time !== null && (!first || time < first.time)) first = { time, mine };
    }
    if (first) {
      first.mine.fuse = 0;
      spent.add(bullet.id);
    }
  }
  if (spent.size) s.bullets = s.bullets.filter((b) => !spent.has(b.id));
}
function blastEnemy(s, env, enemy, x, y) {
  const near = hullRects(enemy).filter((r) => rectDistance(x, y, r) <= MINE.blast);
  if (!near.length) return;
  // Live turret mounts shield the core, as they do from cannon fire.
  const part =
    near.find((r) => (r.part === 'l' || r.part === 'r') && enemy.parts?.[r.part] > 0)?.part ??
    near.find((r) => r.part === 'c')?.part ??
    near[0].part;
  hitEnemy(s, env, enemy, MINE.damage, part, true);
}
function detonate(s, env, mine) {
  s.blasts.push({ x: mine.x, y: mine.y, life: BLAST_LIFE, max: BLAST_LIFE });
  if (!mine.rammed) s.score += MINE.score;
  s.bullets = s.bullets.filter(
    (b) => b.owner !== 'enemy' || Math.hypot(b.x - mine.x, b.y - mine.y) > MINE.blast,
  );
  for (const enemy of s.enemies) if (!enemy.dead) blastEnemy(s, env, enemy, mine.x, mine.y);
  for (const other of s.mines)
    if (other.fuse < 0 && Math.hypot(other.x - mine.x, other.y - mine.y) <= MINE.blast)
      other.fuse = MINE.chain;
  burst(s, env, mine.x, mine.y, '#ffb36b', 12);
  env.sound('hit');
}
/** Move mines, light those a charge reaches or the pilot rams, and set off every due fuse. */
export function stepMines(s, env, h) {
  for (const b of s.blasts) b.life -= h;
  s.blasts = s.blasts.filter((b) => b.life > 0);
  if (!s.mines.length) return;
  const pilot = hullRects(s.player);
  for (const mine of s.mines) {
    if (mine.fuse > 0) mine.fuse = Math.max(0, mine.fuse - h);
    mine.x += mine.vx * h;
    mine.y += mine.vy * h;
    if ((mine.x < 12 && mine.vx < 0) || (mine.x > 468 && mine.vx > 0)) mine.vx = -mine.vx;
    if (mine.fuse < 0 && s.waves.some((w) => Math.hypot(mine.x - w.x, mine.y - w.y) <= w.radius))
      mine.fuse = 0;
    if (mine.fuse !== 0 && pilot.some((r) => rectDistance(mine.x, mine.y, r) < mine.r)) {
      mine.fuse = 0;
      mine.rammed = true;
      hitPlayer(s, env, 1, 'mine');
    }
  }
  const due = s.mines.filter((mine) => mine.fuse === 0);
  s.mines = s.mines.filter((mine) => mine.fuse !== 0 && mine.y < 330);
  for (const mine of due) detonate(s, env, mine);
}
