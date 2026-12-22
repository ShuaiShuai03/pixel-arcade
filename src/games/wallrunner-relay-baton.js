import { PADS } from './wallrunner-relay-levels.js';

export const BATON = Object.freeze({
  hotReserve: 25,
  cleanPoints: 40,
  relayBonus: 150,
  splitFactor: 1.15,
  splitGrace: 0.6,
  warnAt: Object.freeze([1, 0.5]),
  reach: 6,
  height: 12,
  inset: 6,
  clatterDelay: 0.25,
  noteSeconds: 2.6,
});

export const SPLITS = Object.freeze(
  [
    [5.5, 4.5],
    [6.4, 4.9, 2.7],
    [9.2, 6],
    [3.7, 4.1, 7],
    [2.1, 3.8],
    [2.1, 4],
    [4.6, 3.3, 1.8],
    [6.1, 5.8],
    [1.9, 2.6, 1.8, 3.7],
    [6.2, 5],
    [5.8, 4.8],
    [2.3, 5.6],
    [3.2, 4.1, 4.5],
    [3, 5.8, 5.1, 2.5],
    [5.1, 4.8, 2.1],
    [2.8, 4.6, 5.1],
    [3, 3.4, 5.1],
    [7.2, 5.7, 3.9],
    [2.9, 6.5, 5.6, 2.8],
    [4.8, 4.6, 7.1],
    [5.2, 5.2],
    [4.5, 6],
    [4.9, 4.8],
    [2, 3.8],
    [4.5, 6],
    [3.9, 5.3],
    [5.2, 5.4],
    [4.6, 5.2],
    [4, 3.9, 6.1],
    [2.9, 5.4, 5.5],
  ].map((row) => Object.freeze(row)),
);

const SPARK_LIMIT = 48;
const CUE_LIMIT = 4;
const SLACK = 1e-9;
const round4 = (n) => Math.round(n * 1e4) / 1e4;
export const onTime = (clock, limit) => clock <= limit + SLACK;
const clampTo = (n, min, max) => Math.max(min, Math.min(max, n));

export function newBaton() {
  return {
    carried: true,
    heat: 'ready',
    reserve: 0,
    pad: 0,
    armed: true,
    clock: 0,
    x: 0,
    y: 0,
    safeX: 0,
    safeY: 0,
    clean: 0,
    cold: 0,
    drops: 0,
    points: 0,
    refused: 0,
    warned: 0,
    times: [],
    marks: [],
    note: '',
    noteTime: 0,
    clatter: 0,
  };
}
export const newRelay = () => ({ points: 0, clean: 0, perfects: 0, last: null });

export function seatBaton(s) {
  const pad = PADS[s.course - 1][s.checkpoint];
  s.baton.safeX = (pad.x0 + pad.x1) / 2;
  s.baton.safeY = pad.y;
}

export const legCount = (course) => SPLITS[course - 1].length;
export const splitFor = (course, fromPad) => SPLITS[course - 1][fromPad];
const inTime = (s) => s.baton.armed || onTime(s.baton.clock, splitFor(s.course, s.baton.pad));

export const available = (s) => s.energy + s.baton.reserve;
export function spend(s, amount) {
  const main = Math.min(s.energy, amount);
  s.energy -= main;
  s.baton.reserve = Math.max(0, s.baton.reserve - (amount - main));
}

export function cue(s, name) {
  if (s.cues.length < CUE_LIMIT) s.cues.push(name);
}
function note(s, key) {
  s.baton.note = key;
  s.baton.noteTime = BATON.noteSeconds;
}
function burst(s, x, y, count, kind) {
  for (let i = 0; i < count; i++) {
    const angle = Math.PI * (1.08 + (0.84 * (i + 0.5)) / count),
      speed = 60 + ((i * 37) % 50);
    s.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      kind,
    });
  }
  while (s.sparks.length > SPARK_LIMIT) s.sparks.shift();
}

export function batonHand(p) {
  const side = p.running && p.wall ? -p.wall : p.facing;
  return { x: p.x + p.w / 2 + side * 6, y: p.y + 9 };
}
export function batonPlace(s) {
  const b = s.baton;
  return b.carried ? batonHand(s.player) : { x: b.x, y: b.y - 3 };
}

export function dropBaton(s) {
  const b = s.baton;
  if (!b.carried) return;
  b.carried = false;
  b.heat = 'cold';
  b.reserve = 0;
  b.x = b.safeX;
  b.y = b.safeY;
  b.drops += 1;
  b.clatter = BATON.clatterDelay;
  note(s, 'drop');
  burst(s, b.x, b.y - 4, 6, 'cold');
}

export function carryBaton(s, support) {
  const b = s.baton,
    p = s.player;
  if (b.carried) {
    if (p.ground && support && !support.boundary) {
      b.safeX = clampTo(
        p.x + p.w / 2,
        support.x + BATON.inset,
        support.x + support.w - BATON.inset,
      );
      b.safeY = support.y;
    }
    return;
  }
  const touching =
    p.x + p.w > b.x - BATON.reach &&
    p.x < b.x + BATON.reach &&
    p.y + p.h > b.y - BATON.height &&
    p.y < b.y;
  if (!touching) return;
  b.carried = true;
  b.heat = 'cold';
  b.clatter = 0;
  note(s, 'pickup');
  cue(s, 'pickup');
}

export function reachPad(s, pad) {
  const b = s.baton;
  if (!b.carried) {
    if (pad.id > b.pad && pad.id > b.refused) {
      b.refused = pad.id;
      note(s, 'nobaton');
      cue(s, 'nopass');
    }
    return;
  }
  if (pad.id <= b.pad) return;
  const clean = inTime(s);
  b.times.push(round4(b.clock));
  b.marks.push(clean ? 'hot' : 'cold');
  b.pad = pad.id;
  b.clock = 0;
  b.armed = false;
  b.warned = 0;
  if (clean) {
    b.heat = 'hot';
    b.reserve = BATON.hotReserve;
    b.clean += 1;
    b.points += BATON.cleanPoints;
    s.relay.points += BATON.cleanPoints;
    s.relay.clean += 1;
    note(s, 'clean');
    cue(s, 'handoff');
    burst(s, (pad.x0 + pad.x1) / 2, pad.y - 4, 14, 'hot');
  } else {
    b.heat = 'cold';
    b.reserve = 0;
    b.cold += 1;
    note(s, 'cold');
    cue(s, 'coldpass');
    burst(s, (pad.x0 + pad.x1) / 2, pad.y - 4, 5, 'cold');
  }
}

export function finishRelay(s) {
  const b = s.baton,
    legs = legCount(s.course);
  let perfect = false;
  if (b.carried) {
    const clean = inTime(s);
    b.times.push(round4(b.clock));
    b.marks.push(clean ? 'hot' : 'cold');
    if (clean) {
      b.clean += 1;
      b.points += BATON.cleanPoints;
      s.relay.points += BATON.cleanPoints;
      s.relay.clean += 1;
    } else b.cold += 1;
    perfect = b.cold === 0;
  }
  if (perfect) {
    b.points += BATON.relayBonus;
    s.relay.points += BATON.relayBonus;
    s.relay.perfects += 1;
  }
  s.relay.last = {
    course: s.course,
    legs,
    clean: b.clean,
    cold: b.cold,
    drops: b.drops,
    carried: b.carried,
    perfect,
    points: b.points,
    times: [...b.times],
    marks: [...b.marks],
  };
}

export function tickBaton(s, h) {
  const b = s.baton,
    p = s.player;
  if (b.clatter > 0) {
    b.clatter -= h;
    if (b.clatter <= 0) {
      b.clatter = 0;
      cue(s, 'clatter');
    }
  }
  if (b.armed) {
    if (p.vx === 0 && p.ground) return;
    b.armed = false;
  }
  b.clock += h;
  if (!b.carried) return;
  const left = splitFor(s.course, b.pad) - b.clock,
    stage = BATON.warnAt.filter((at) => left <= at).length;
  if (stage <= b.warned) return;
  b.warned = stage;
  if (inTime(s)) cue(s, 'warn');
}

export function decorateBaton(s, h) {
  const b = s.baton;
  b.noteTime = Math.max(0, b.noteTime - h);
  for (const spark of s.sparks) {
    spark.x += spark.vx * h;
    spark.y += spark.vy * h;
    spark.vy += 320 * h;
    spark.life -= h * 1.6;
  }
  s.sparks = s.sparks.filter((spark) => spark.life > 0);
  s.streakClock += h;
  if (b.carried && s.streakClock >= 0.03) {
    s.streakClock = 0;
    const hand = batonHand(s.player);
    s.streak.push({ x: hand.x, y: hand.y, life: 1, heat: b.heat });
    if (s.streak.length > 30) s.streak.shift();
  }
  for (const dot of s.streak) dot.life -= h * (dot.heat === 'hot' ? 1.6 : 3.2);
  s.streak = s.streak.filter((dot) => dot.life > 0);
}

export function batonView(s) {
  const b = s.baton,
    p = s.player,
    place = batonPlace(s),
    limit = splitFor(s.course, b.pad),
    left = limit - b.clock,
    dx = b.carried ? 0 : b.x - (p.x + p.w / 2),
    dy = b.carried ? 0 : b.y - (p.y + p.h);
  return {
    state: b.carried ? 'carried' : 'dropped',
    heat: b.heat,
    reserve: b.reserve,
    x: place.x,
    y: place.y,
    dx,
    dy,
    leg: b.pad + 1,
    legs: legCount(s.course),
    limit,
    left: Math.max(0, left),
    late: !onTime(b.clock, limit),
    running: !b.armed,
    anchor: b.pad + 1 >= legCount(s.course),
  };
}

const HEAT_NAMES = Object.freeze({
  ready: ['READY', '就绪'],
  hot: ['HOT', '热'],
  cold: ['COLD', '冷'],
});
export function batonStatus(s) {
  const v = batonView(s);
  if (v.state === 'dropped') {
    const flat = Math.abs(v.dx) >= 12,
      arrow = flat ? (v.dx < 0 ? '←' : '→') : v.dy < 0 ? '↑' : '↓',
      metres = Math.max(1, Math.round(Math.hypot(v.dx, v.dy) / 10));
    return {
      en: `Baton DROPPED ${arrow} ${metres}m`,
      zh: `接力棒掉落 ${arrow} ${metres}米`,
    };
  }
  const [en, zh] = HEAT_NAMES[v.heat],
    spare = v.reserve > 0 ? ` +${Math.ceil(v.reserve)}` : '',
    clock = v.late ? ['late', '超时'] : [`${v.left.toFixed(1)}s`, `${v.left.toFixed(1)}秒`];
  return { en: `Baton ${en}${spare} · ${clock[0]}`, zh: `接力棒${zh}${spare} · ${clock[1]}` };
}
