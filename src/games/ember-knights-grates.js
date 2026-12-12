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
    if (u < vent.calm) return { x, phase: 'calm', left: vent.calm - u, flare };
    if (u < vent.calm + vent.warn)
      return { x, phase: 'warn', left: vent.calm + vent.warn - u, flare };
    return { x, phase: 'burn', left: period - u, flare };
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

export function drawGrates(ctx, grates, time) {
  for (const g of grates) {
    const x = Math.round(g.x - GRATE.half);
    ctx.fillStyle = '#1a1416';
    ctx.fillRect(x, FLOOR - 1, GRATE.half * 2, 6);
    ctx.fillStyle = g.phase === 'calm' ? '#4a3a36' : g.phase === 'warn' ? '#d9783c' : '#ffcf6a';
    for (let n = 0; n < 4; n++) ctx.fillRect(x + 3 + n * 8, FLOOR, 4, 4);
    if (g.phase === 'warn') {
      // The glow grows as the flare nears, with embers rising from the bars.
      const rise = Math.floor((time * 40 + g.x) % 14);
      ctx.fillStyle = '#ffb04a';
      ctx.fillRect(x + 6, FLOOR - 4 - rise, 2, 2);
      ctx.fillRect(x + 22, FLOOR - 10 - ((rise + 7) % 14), 2, 2);
      ctx.fillStyle = '#ff8a3a55';
      ctx.fillRect(x, FLOOR - 6, GRATE.half * 2, 6);
    } else if (g.phase === 'burn') {
      for (let n = 0; n < 4; n++) {
        const h = GRATE.flame - 6 + Math.floor(Math.sin(time * 30 + n * 1.7 + g.x) * 6);
        ctx.fillStyle = '#e8572c';
        ctx.fillRect(x + 1 + n * 8, FLOOR - h, 7, h);
        ctx.fillStyle = '#ffd36a';
        ctx.fillRect(x + 3 + n * 8, FLOOR - h + 8, 3, h - 8);
      }
    }
  }
}
