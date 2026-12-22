// Ember grates (stages 21-30): floor grates that glow, then flare on a fixed cycle. The fire hurts
// whoever stands over a grate, player or champion, through any guard or armor. It pops the
// fighter up and off the grate, once per flare. A champion sees the glow only after its own
// reaction delay and cannot leave while it swings, is stunned or is guard-broken.
import { FLOOR, LEFT, RIGHT } from './ember-knights-physics.js';

export const GRATE = { half: 16, flame: 34, damage: 16, stun: 0.35, pop: 170, shove: 120 };

/** The phase of every grate at duel time `t`: calm, then warn (the glow), then burn. */
export function grateStates(stage, t) {
  const vent = stage?.vent;
  if (!vent || !stage.grates?.length) return [];
  const period = vent.calm + vent.warn + vent.burn;
  return stage.grates.map(([x, offset = 0]) => {
    const clock = Math.max(0, t + offset),
      u = clock % period,
      flare = Math.floor(clock / period);
    if (u < vent.calm) return { x, phase: 'calm', left: vent.calm - u, span: vent.calm, flare };
    if (u < vent.calm + vent.warn)
      return { x, phase: 'warn', left: vent.calm + vent.warn - u, span: vent.warn, flare };
    return { x, phase: 'burn', left: period - u, span: vent.burn, flare };
  });
}

/** Whether a fighter's body stands in a grate's fire column. */
export const overGrate = (f, g) =>
  Math.abs(f.x - g.x) < GRATE.half + f.w / 4 && f.y > FLOOR - GRATE.flame;

/** Burns every fighter standing in a flaring grate; returns the indices burned this step. */
export function scorch(fighters, grates) {
  const burned = [];
  fighters.forEach((f, i) => {
    for (const g of grates) {
      const key = `${g.x}:${g.flare}`;
      if (g.phase !== 'burn' || f.scorched === key || !overGrate(f, g)) continue;
      f.scorched = key;
      f.burns = (f.burns ?? 0) + 1;
      f.health = Math.max(0, f.health - GRATE.damage);
      f.stun = Math.max(f.stun, GRATE.stun);
      f.attack = null;
      f.blocking = false;
      f.flash = 0.2;
      // The blast of the flare throws a fighter away from the grate's centre.
      const away = escapeFrom(f, g);
      f.vx = away * GRATE.shove;
      f.vy = Math.min(f.vy, -GRATE.pop);
      f.grounded = false;
      f.support = null;
      burned.push(i);
    }
  });
  return burned;
}

/**
 * The way off a grate: away from its centre, unless a wall is that close or the other fighter
 * stands on that side, close enough to block the way. Then the other way.
 */
export function escapeFrom(f, g, other = null) {
  const away = f.x >= g.x ? 1 : -1,
    room = away > 0 ? RIGHT - f.x : f.x - LEFT,
    gap = other ? (other.x - f.x) * away : Infinity,
    blocked = gap > 0 && gap < f.w + GRATE.half * 2;
  return room < GRATE.half * 3 || blocked ? -away : away;
}

/**
 * What a careful fighter does about the grates it can see: leave a glowing or burning one, and
 * not walk into one, nor into a calm one that will glow within `soon` seconds. Returns null when no grate matters, or the move to make instead.
 */
export function grateSteer(f, grates, move, other = null, soon = 0) {
  const hot = (g) => g.phase !== 'calm' || g.left < soon;
  for (const g of grates)
    if (g.phase !== 'calm' && overGrate(f, g))
      return { leave: true, move: escapeFrom(f, g, other) };
  if (!move) return null;
  for (const g of grates) {
    const ahead = (g.x - f.x) * move;
    if (hot(g) && ahead > 0 && ahead < GRATE.half + f.w / 4 + 10) return { leave: false, move: 0 };
  }
  return null;
}

const IRON = { calm: '#8a7f78', warn: '#ff5a2a', burn: '#fff1c7' };
const BARS = { calm: '#4a4340', warn: '#ff8a3a', burn: '#fff1c7' };
const progress = (g) =>
  Number.isFinite(g.left) && g.span > 0 ? Math.min(1, Math.max(0, 1 - g.left / g.span)) : 1;

function drawGlow(ctx, g, x, time) {
  const near = progress(g),
    width = GRATE.half * 2,
    blink = Math.floor(time * (5 + near * 9)) % 2 === 0,
    height = Math.round(8 + near * (GRATE.flame - 10));
  ctx.fillStyle = '#07050480';
  ctx.fillRect(x - 2, FLOOR - height - 2, width + 4, height + 2);
  ctx.fillStyle = '#ff3b2f4c';
  ctx.fillRect(x, FLOOR - height, width, height);
  ctx.fillStyle = '#ffb45a38';
  ctx.fillRect(x + 6, FLOOR - Math.round(height * 0.6), width - 12, Math.round(height * 0.6));
  ctx.fillStyle = blink ? '#fff1c7' : '#ff5a2a';
  ctx.fillRect(x - 2, FLOOR - height, 2, height);
  ctx.fillRect(x + width, FLOOR - height, 2, height);
  ctx.fillRect(x - 2, FLOOR - height - 2, 6, 2);
  ctx.fillRect(x + width - 4, FLOOR - height - 2, 6, 2);
  ctx.fillStyle = '#ffd27a';
  for (let n = 0; n < 3; n++) {
    const rise = (time * (34 + n * 9) + g.x + n * 5) % Math.max(6, height);
    ctx.fillRect(x + 5 + n * 10, Math.round(FLOOR - 3 - rise), 2, 2);
  }
  if (blink) {
    ctx.fillStyle = '#fff1c7';
    for (let n = 0; n < 4; n++) ctx.fillRect(x + 3 + n * 8, FLOOR, 4, 4);
  }
}

function drawFlames(ctx, g, x, time) {
  const width = GRATE.half * 2;
  ctx.fillStyle = '#ff7a2e2e';
  ctx.fillRect(x - 6, FLOOR - GRATE.flame - 8, width + 12, GRATE.flame + 8);
  ctx.fillStyle = '#070504b0';
  ctx.fillRect(x - 2, FLOOR - GRATE.flame - 2, width + 4, GRATE.flame + 2);
  for (let n = 0; n < 4; n++) {
    const h = GRATE.flame - 6 + Math.floor(Math.sin(time * 30 + n * 1.7 + g.x) * 6);
    ctx.fillStyle = '#d8412f';
    ctx.fillRect(x + n * 8, FLOOR - h, 8, h);
    ctx.fillStyle = '#ff8a3a';
    ctx.fillRect(x + 1 + n * 8, FLOOR - h + 5, 6, h - 5);
    ctx.fillStyle = '#fff1c7';
    ctx.fillRect(x + 3 + n * 8, FLOOR - h + 12, 2, h - 12);
  }
  ctx.fillStyle = '#ffd27a';
  for (let n = 0; n < 5; n++) {
    const rise = (time * (70 + n * 13) + n * 9 + g.x) % (GRATE.flame + 14);
    ctx.fillRect(x - 3 + ((n * 11 + 4) % (width + 6)), Math.round(FLOOR - 6 - rise), 2, 2);
  }
}

export function drawGrates(ctx, grates, time) {
  for (const g of grates) {
    const x = Math.round(g.x - GRATE.half),
      width = GRATE.half * 2;
    ctx.fillStyle = '#070504';
    ctx.fillRect(x - 2, FLOOR - 1, width + 4, 7);
    ctx.fillStyle = g.phase === 'calm' ? '#3a1810' : '#a8402a';
    ctx.fillRect(x, FLOOR + 3, width, 2);
    ctx.fillStyle = BARS[g.phase];
    for (let n = 0; n < 4; n++) ctx.fillRect(x + 3 + n * 8, FLOOR, 4, 4);
    ctx.fillStyle = IRON[g.phase];
    ctx.fillRect(x - 2, FLOOR - 1, width + 4, 1);
    ctx.fillRect(x - 2, FLOOR - 1, 2, 7);
    ctx.fillRect(x + width, FLOOR - 1, 2, 7);
    if (g.phase === 'warn') drawGlow(ctx, g, x, time);
    else if (g.phase === 'burn') drawFlames(ctx, g, x, time);
  }
}
