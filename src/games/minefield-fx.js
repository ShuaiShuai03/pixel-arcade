export const DRILL_TIME = 0.6;
export const CORE_LIFT_TIME = 0.45;
export const RING_TIME = 0.5;
export const STAMP_TIME = 0.35;
export const DUST_CAP = 72;
export const RING_CAP = 6;
export const STAMP_CAP = 8;
const DUST_PER_TILE = 2;
const DUST_PER_STEP = 24;
const DRILL_DUST_EVERY = 0.07;
const MAX_STEP = 1 / 30;

export function createFx() {
  return {
    time: 0,
    level: 0,
    cells: 0,
    seed: 0x2f6e2b1,
    revealed: [],
    flags: [],
    samples: [],
    dust: [],
    rings: [],
    stamps: [],
    drill: null,
    drillDust: 0,
  };
}

function roll(fx) {
  fx.seed = (Math.imul(fx.seed, 1664525) + 1013904223) >>> 0;
  return fx.seed / 4294967296;
}

function resync(fx, s) {
  fx.level = s.level;
  fx.cells = s.mask.length;
  fx.revealed = s.revealed.slice();
  fx.flags = s.flags.slice();
  fx.samples = s.samples.map(Boolean);
  fx.dust.length = 0;
  fx.rings.length = 0;
  fx.stamps.length = 0;
  fx.drill = null;
  fx.drillDust = 0;
}

const centre = (s, i) => ({
  x: s.layout.x + ((i % s.width) + 0.5) * s.layout.cell,
  y: s.layout.y + (Math.floor(i / s.width) + 0.5) * s.layout.cell,
});

function puff(fx, s, i, spread, lift) {
  if (fx.dust.length >= DUST_CAP) return;
  const c = centre(s, i);
  fx.dust.push({
    x: c.x + (roll(fx) - 0.5) * spread,
    y: c.y + (roll(fx) - 0.5) * spread,
    vx: (roll(fx) - 0.5) * 26,
    vy: -lift - roll(fx) * 18,
    age: 0,
    life: 0.35 + roll(fx) * 0.35,
  });
}

function collect(fx, s) {
  let dusted = 0,
    opened = -1;
  for (let i = 0; i < fx.cells; i++) {
    if (s.revealed[i] && !fx.revealed[i]) {
      fx.revealed[i] = true;
      if (opened < 0 || i === s.cursor) opened = i;
      for (let n = 0; n < DUST_PER_TILE && dusted < DUST_PER_STEP; n++, dusted++)
        puff(fx, s, i, s.layout.cell * 0.7, 10);
    }
    if (s.flags[i] !== fx.flags[i]) {
      fx.flags[i] = s.flags[i];
      if (s.flags[i] && fx.stamps.length < STAMP_CAP) fx.stamps.push({ index: i, age: 0 });
    }
    if (s.samples[i] && !fx.samples[i]) {
      fx.samples[i] = true;
      fx.drill = { index: i, age: 0 };
      fx.drillDust = 0;
    }
  }
  if (opened >= 0) {
    if (fx.rings.length >= RING_CAP) fx.rings.shift();
    fx.rings.push({ index: opened, age: 0 });
  }
}

function age(list, dt, limit) {
  let kept = 0;
  for (const item of list) {
    item.age += dt;
    if (item.age < (limit ?? item.life)) list[kept++] = item;
  }
  list.length = kept;
}

export function watchFx(fx, s) {
  if (fx.level !== s.level || fx.cells !== s.mask.length || (!s.field && fx.revealed.some(Boolean)))
    resync(fx, s);
}

export function advanceFx(fx, s, dt) {
  const step = Math.min(MAX_STEP, dt);
  fx.time += step;
  if (!s) return;
  watchFx(fx, s);
  collect(fx, s);
  for (const p of fx.dust) {
    p.x += p.vx * step;
    p.y += p.vy * step;
    p.vy += 30 * step;
  }
  age(fx.dust, step);
  age(fx.rings, step, RING_TIME);
  age(fx.stamps, step, STAMP_TIME);
  if (!fx.drill) return;
  fx.drill.age += step;
  if (fx.drill.age < DRILL_TIME) {
    fx.drillDust += step;
    while (fx.drillDust >= DRILL_DUST_EVERY) {
      fx.drillDust -= DRILL_DUST_EVERY;
      puff(fx, s, fx.drill.index, 6, 22);
    }
  } else if (fx.drill.age >= DRILL_TIME + CORE_LIFT_TIME) fx.drill = null;
}
