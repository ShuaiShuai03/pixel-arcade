import { HOIST_TIME } from './blockfall-rules.js';

export const MAX_PARTICLES = 96;
export const WELL = Object.freeze({ x: 167, y: 24, cell: 14 });
const DUST = Object.freeze(['#e2cfae', '#bfa88d', '#8f7a6c']),
  SPARK = Object.freeze(['#fff6c8', '#ffc74a', '#f0763a']),
  PIP_TIME = 0.6,
  JOLT_TIME = 0.25;

export function createFx() {
  return { time: 0, seed: 0x5eed1e55, particles: [], pip: 0, jolt: 0 };
}
export const fxView = (s) => ({
  level: s.level,
  retries: s.retries,
  locks: s.locks,
  lines: s.lines,
  hold: s.hold,
  clearing: s.clearing.length,
  risen: s.risen,
  hoisted: s.hoisted,
  hoists: s.hoists,
  refused: s.hoistRefused,
});
export function clearFx(fx) {
  fx.particles.length = 0;
  fx.pip = 0;
  fx.jolt = 0;
}
function roll(fx) {
  fx.seed = (Math.imul(1664525, fx.seed) + 1013904223) >>> 0;
  return fx.seed / 4294967296;
}
const between = (fx, min, max) => min + roll(fx) * (max - min);
function emit(fx, particle) {
  if (fx.particles.length >= MAX_PARTICLES) fx.particles.shift();
  fx.particles.push({ ...particle, age: 0 });
}
function puff(fx, s, lift) {
  const { x, y, w } = s.landed,
    floor = WELL.y + (y + 1 - lift) * WELL.cell;
  for (let n = 0; n < w * 2 + 2; n++)
    emit(fx, {
      x: WELL.x + between(fx, x - 0.2, x + w + 0.2) * WELL.cell,
      y: floor - between(fx, 0, 3),
      vx: between(fx, -16, 16),
      vy: between(fx, -26, -6),
      pull: 30,
      life: between(fx, 0.28, 0.55),
      size: n % 3 ? 2 : 3,
      colors: DUST,
    });
}
function sparks(fx, rows) {
  for (const row of rows)
    for (let n = 0; n < 9; n++)
      emit(fx, {
        x: WELL.x + between(fx, 0, 10) * WELL.cell,
        y: WELL.y + (row + between(fx, 0.2, 0.8)) * WELL.cell,
        vx: between(fx, -70, 70),
        vy: between(fx, -90, -15),
        pull: 260,
        life: between(fx, 0.25, 0.5),
        size: n % 4 ? 2 : 1,
        colors: SPARK,
      });
}
function rubbleDust(fx) {
  for (let n = 0; n < 20; n++)
    emit(fx, {
      x: WELL.x + between(fx, 0, 10) * WELL.cell,
      y: WELL.y + 20 * WELL.cell - between(fx, 0, 10),
      vx: between(fx, -22, 22),
      vy: between(fx, -60, -18),
      pull: 45,
      life: between(fx, 0.45, 0.85),
      size: n % 3 ? 2 : 3,
      colors: DUST,
    });
}
function reelTrail(fx, s) {
  const cells = s.piece.matrix.flatMap((r, y) => r.flatMap((v, x) => (v ? [[x, y]] : [])));
  for (const [cx, cy] of cells)
    for (let n = 0; n < 2; n++)
      emit(fx, {
        x: WELL.x + (s.piece.x + cx + between(fx, 0.15, 0.85)) * WELL.cell,
        y: WELL.y + (s.hoistFrom + cy + between(fx, 0.2, 1)) * WELL.cell,
        vx: between(fx, -6, 6),
        vy: between(fx, -150, -70),
        pull: 0,
        life: between(fx, 0.16, HOIST_TIME + 0.1),
        size: n ? 1 : 2,
        colors: SPARK,
      });
}
export function stepFx(fx, dt, before, s) {
  fx.time += dt;
  fx.pip = Math.max(0, fx.pip - dt);
  fx.jolt = Math.max(0, fx.jolt - dt);
  for (const p of fx.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.pull * dt;
  }
  fx.particles = fx.particles.filter((p) => p.age < p.life);
  if (!before || !s) return;
  if (s.level !== before.level || s.retries !== before.retries) {
    clearFx(fx);
    return;
  }
  const rose = s.risen > before.risen;
  if (s.locks > before.locks && s.landed) puff(fx, s, rose ? 1 : 0);
  if (s.clearing.length && !before.clearing) sparks(fx, s.clearing);
  if (rose) rubbleDust(fx);
  if (s.hoisted > before.hoisted && s.piece) reelTrail(fx, s);
  if (s.hoists > before.hoists) fx.pip = PIP_TIME;
  if (s.hoistRefused > before.refused) fx.jolt = JOLT_TIME;
}
export function drawFx(ctx, fx) {
  for (const p of fx.particles) {
    const stage = Math.min(p.colors.length - 1, Math.floor((p.age / p.life) * p.colors.length));
    ctx.fillStyle = p.colors[stage];
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
}
