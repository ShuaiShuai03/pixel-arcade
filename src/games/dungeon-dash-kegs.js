// Powder kegs and cracked walls (chambers 21-30). A sword strike or an arrow lights a keg's fuse;
// the blast hurts everyone in reach (the player too), breaks cracked walls and lights nearby
// kegs. Kegs never move and are not solid, so a needed wall always keeps a keg beside it.
import { bladeHits, cellAt } from './dungeon-dash-world.js';
import { hurt, provoke } from './dungeon-dash-foes.js';

export const BLAST_RADIUS = 46;
export const FUSE = { sword: 1.5, arrow: 1, chain: 0.35 };
const DAMAGE = { guard: 2, archer: 2, warden: 3 };
export const CRACKED = 3;

/** Light a keg unless it is already burning. */
export function ignite(keg, fuse) {
  if (keg.fuse === null) keg.fuse = fuse;
  else keg.fuse = Math.min(keg.fuse, fuse);
}
/** The player's blade lights any keg it touches. */
export function bladeLights(s, blade) {
  if (!blade) return;
  for (const keg of s.kegs) if (keg.fuse === null && bladeHits(blade, keg)) ignite(keg, FUSE.sword);
}
function blast(s, keg, env) {
  s.blasts++;
  s.shake = Math.max(s.shake ?? 0, 0.3);
  s.particles.push({ x: keg.x, y: keg.y, life: 0.45, kind: 'blast' });
  const within = (o) => Math.hypot(o.x - keg.x, o.y - keg.y) <= BLAST_RADIUS;
  if (within(s.player)) hurt(s, env, keg.x, keg.y);
  for (const e of s.enemies)
    if (within(e)) {
      e.hp -= DAMAGE[e.type];
      e.wounded = true;
      provoke(e);
      e.hit = 0.25;
      const d = Math.hypot(e.x - keg.x, e.y - keg.y) || 1;
      e.vx += ((e.x - keg.x) / d) * 120;
      e.vy += ((e.y - keg.y) / d) * 120;
      if (e.state === 'sleep') e.state = 'approach';
    }
  // Cracked wall cells whose centre lies inside the blast crumble.
  const [cx, cy] = cellAt(keg.x, keg.y);
  for (let y = cy - 3; y <= cy + 3; y++)
    for (let x = cx - 3; x <= cx + 3; x++)
      if (
        s.tiles[y]?.[x] === CRACKED &&
        Math.hypot(30 + x * 20 - keg.x, 40 + y * 20 - keg.y) <= BLAST_RADIUS
      ) {
        s.tiles[y][x] = 0;
        s.wallsBroken++;
        s.score += 25;
        s.particles.push({ x: 30 + x * 20, y: 40 + y * 20, life: 0.35, kind: 'rubble' });
        s.pathTimer = 0;
      }
  for (const other of s.kegs) if (other !== keg && within(other)) ignite(other, FUSE.chain);
  env.sound('hit');
}
/** Arrows light kegs they fly into; burning fuses count down and blow. */
export function stepKegs(s, h, env) {
  if (!s.kegs.length) return;
  for (const p of s.projectiles)
    if (p.life > 0)
      for (const keg of s.kegs)
        if (keg.fuse === null && Math.abs(p.x - keg.x) < 8 && Math.abs(p.y - keg.y) < 8) {
          ignite(keg, FUSE.arrow);
          p.life = 0;
        }
  s.projectiles = s.projectiles.filter((p) => p.life > 1e-8);
  const blown = [];
  for (const keg of s.kegs) {
    if (keg.fuse === null) continue;
    keg.fuse = Math.max(0, keg.fuse - h);
    if (keg.fuse === 0) blown.push(keg);
  }
  if (!blown.length) return;
  s.kegs = s.kegs.filter((k) => !blown.includes(k));
  for (const keg of blown) blast(s, keg, env);
}

const BARREL = '#8a5a35',
  BAND = '#c9a46a';
export function drawKegs(ctx, s) {
  for (const keg of s.kegs) {
    const lit = keg.fuse !== null,
      blink = lit && Math.floor(keg.fuse * (keg.fuse < 0.6 ? 16 : 8)) % 2 === 0;
    ctx.fillStyle = blink ? '#e8a05c' : BARREL;
    ctx.fillRect(keg.x - 6, keg.y - 7, 12, 14);
    ctx.fillStyle = BAND;
    ctx.fillRect(keg.x - 6, keg.y - 4, 12, 2);
    ctx.fillRect(keg.x - 6, keg.y + 3, 12, 2);
    ctx.fillStyle = '#2b1d16';
    ctx.fillRect(keg.x - 1, keg.y - 1, 2, 2);
    ctx.fillStyle = lit ? '#fff0a8' : '#6b5a4a';
    ctx.fillRect(keg.x + 2, keg.y - 10, 2, 3);
    if (lit) {
      ctx.strokeStyle = '#f0a060';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(keg.x, keg.y, BLAST_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
/** Cracked wall tiles: a wall with a jagged fissure. */
export function drawCrack(ctx, px, py) {
  ctx.fillStyle = '#140d0a';
  ctx.fillRect(px + 9, py + 3, 2, 5);
  ctx.fillRect(px + 7, py + 7, 2, 4);
  ctx.fillRect(px + 10, py + 10, 2, 5);
  ctx.fillRect(px + 12, py + 6, 3, 1);
  ctx.fillRect(px + 4, py + 12, 3, 1);
}
export function drawBlasts(ctx, particles) {
  for (const p of particles) {
    if (p.kind === 'blast') {
      const r = BLAST_RADIUS * (1 - p.life / 0.45);
      ctx.strokeStyle = p.life > 0.2 ? '#ffd08a' : '#c46a3c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, r), 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'rubble') {
      ctx.fillStyle = '#8b958e';
      const spread = (0.35 - p.life) * 30;
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        ctx.fillRect(p.x + dx * spread - 1, p.y + dy * spread - 1, 3, 3);
    }
  }
}
