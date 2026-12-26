import { clamp } from '../shared/utils.js';

export const LAMP = { x0: 80, x1: 400, y0: 44, y1: 190, speed: 92 },
  WALK = 34,
  FLOOR = 330,
  LOWEST = 306;
export function propAt(prop, time) {
  if (!prop.swing) return prop;
  const [reach, rate] = prop.swing;
  return { ...prop, x: prop.x + Math.sin(time * rate) * reach };
}
export function castShadow(prop, lamp, time) {
  const p = propAt(prop, time),
    k = 1 / (1 - p.z),
    cx = lamp.x + (p.x - lamp.x) * k,
    cy = lamp.y + (p.y - lamp.y) * k;
  return { x0: cx - (p.w * k) / 2, x1: cx + (p.w * k) / 2, y: cy - (p.h * k) / 2, h: p.h * k };
}
export function openStage(level) {
  return {
    lamp: { x: level.lamp[0], y: level.lamp[1] },
    x: level.start[0],
    y: level.start[1],
    vy: 0,
    dir: 1,
    time: 0,
    moons: 0,
    falls: 0,
    resting: false,
    airborne: false,
    done: false,
  };
}
function surfacesAt(level, lamp, time) {
  const list = [];
  for (const [x0, x1, y] of level.ledges) list.push({ x0, x1, y });
  level.props.forEach((p, i) => {
    const s = castShadow(p, lamp, time);
    s.prop = i;
    list.push(s);
  });
  return list;
}
const footing = (surfaces, x, y, up, down) => {
  let best = null;
  for (const s of surfaces)
    if (
      s.y < LOWEST &&
      x >= s.x0 &&
      x <= s.x1 &&
      s.y >= y - up &&
      s.y <= y + down &&
      (!best || s.y < best.y)
    )
      best = s;
  return best;
};
export function stepStage(level, state, move, dt) {
  const events = [];
  if (state.done) return events;
  const before = { ...state.lamp },
    length = Math.hypot(move.x, move.y),
    k = length > 1 ? 1 / length : 1;
  state.lamp.x = clamp(state.lamp.x + move.x * k * LAMP.speed * dt, LAMP.x0, LAMP.x1);
  state.lamp.y = clamp(state.lamp.y + move.y * k * LAMP.speed * dt, LAMP.y0, LAMP.y1);
  const old = state.time;
  state.time += dt;
  if (move.turn) {
    state.dir *= -1;
    events.push('turn');
  }
  const surfaces = surfacesAt(level, state.lamp, state.time);
  if (!state.airborne) {
    const was = footing(surfacesAt(level, before, old), state.x, state.y, 3, 3);
    if (was && was.prop !== undefined) {
      const now = surfaces[level.ledges.length + was.prop],
        carry = (now.x0 + now.x1 - was.x0 - was.x1) / 2;
      state.x += carry;
      state.y += now.y - was.y;
    }
    const ahead = state.x + state.dir * (WALK * dt + 1.5),
      next = footing(surfaces, ahead, state.y, 9, 13);
    state.resting = !next || ahead < 8 || ahead > 472;
    if (!state.resting) state.x += state.dir * WALK * dt;
    const ground = footing(surfaces, state.x, state.y, 9, 13);
    if (ground) {
      state.y = ground.y;
      state.vy = 0;
    } else {
      state.airborne = true;
      state.vy = 0;
      events.push('slip');
    }
  } else {
    const from = state.y;
    state.vy = Math.min(300, state.vy + 420 * dt);
    state.y += state.vy * dt;
    const land = footing(surfaces, state.x, from, 0.5, state.y - from + 0.5);
    if (land) {
      state.y = land.y;
      state.vy = 0;
      state.airborne = false;
      events.push('land');
    } else if (state.y > FLOOR) {
      state.falls++;
      [state.x, state.y] = level.start;
      state.vy = 0;
      state.dir = 1;
      state.airborne = false;
      state.moons = 0;
      events.push('fall');
    }
  }
  level.moons.forEach(([x, y], i) => {
    if (!(state.moons & (1 << i)) && Math.hypot(state.x - x, state.y - 12 - y) < 15) {
      state.moons |= 1 << i;
      events.push('moon');
    }
  });
  if (
    !state.airborne &&
    state.moons === (1 << level.moons.length) - 1 &&
    Math.abs(state.x - level.door[0]) < 7 &&
    Math.abs(state.y - level.door[1]) < 10
  ) {
    state.done = true;
    events.push('door');
  }
  return events;
}
export const MACRO = 0.25,
  MACRO_STEPS = 15;
export const MACROS = {
  '.': [0, 0],
  '!': [0, 0],
  l: [-1, 0],
  r: [1, 0],
  u: [0, -1],
  d: [0, 1],
};
export function runMacro(level, state, code) {
  const [x, y] = MACROS[code.toLowerCase()],
    turn = code !== code.toLowerCase() || code === '!',
    events = [];
  for (let i = 0; i < MACRO_STEPS; i++)
    events.push(...stepStage(level, state, { x, y, turn: turn && i === 0 }, MACRO / MACRO_STEPS));
  return events;
}
