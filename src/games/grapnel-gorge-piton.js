import { PHYSICS, segmentHit } from './grapnel-gorge-math.js';
import { notify, tooLow, hook } from './grapnel-gorge-core.js';
import { stepPhysics } from './grapnel-gorge-step.js';

export const PITON_KEY = 'KeyC';
const DEGREES = Math.PI / 180;
export const PITON = Object.freeze({
  range: PHYSICS.hookRange,
  reach: PHYSICS.minLength,
  standoff: 5,
  clearance: 26,
  railGap: 12,
  cueGap: 0.4,
  topAngle: 90,
  lowAngle: 50,
  airAngle: 66,
  sweepRate: 28,
  dwell: 0.25,
  plainSeconds: 5,
  plainStep: 1 / 30,
  plainMargin: 0.5,
});
export const PITON_RISKS = Object.freeze(['rail', 'overhang', 'stone', 'water']);
export const PITON_REASONS = Object.freeze([
  'spent',
  'low',
  'range',
  'rail',
  'close',
  'crowded',
  'line',
]);
const REFUSALS = Object.freeze({
  spent: [
    'Your one piton for this route is already in the rock. The next route brings a new one.',
    '本路线唯一的岩钉已经打进岩壁，到下一条路线才有新的。',
  ],
  range: [
    'No rock within 238 px along the aim. Move until the steel mark sits on stone; the piton is kept.',
    '瞄准线238像素内没有岩壁。移动到钢色标记落在岩石上再打，岩钉仍在手中。',
  ],
  rail: [
    'A steel rail is in the way and a piton only bites rock. Move the mark clear of the rail; the piton is kept.',
    '钢轨挡住了，岩钉只能打进岩石。把标记移到钢轨之外，岩钉仍在手中。',
  ],
  close: [
    'Too close: a rope needs 58 px to that rock. Aim at stone farther away; the piton is kept.',
    '太近了：绳索到岩壁至少要58像素。瞄准更远的岩石，岩钉仍在手中。',
  ],
  low: [
    'Too low to drive a piton: you fell below the cairns. Press Z to be rescued; the piton is kept.',
    '位置太低，打不了岩钉：已落到石台下方。请按Z救援，岩钉仍在手中。',
  ],
  line: [
    'Rock or rail would cut the rope from that spot. Aim elsewhere; the piton is kept.',
    '从那个位置拉绳会被岩石或钢轨切断。换个位置，岩钉仍在手中。',
  ],
  crowded: [
    'Too close to another anchor: the rock around it is already split. Aim elsewhere; the piton is kept.',
    '离别的锚点太近，那里的岩石已经开裂。换个位置，岩钉仍在手中。',
  ],
});
const RISKY = Object.freeze({
  rail: [
    'Piton driven, but a plain swing from here drags the rope across a rail. Release early or it is cut.',
    '岩钉已打入，但从这里直接摆荡，绳索会擦过钢轨。提早松开，否则会被切断。',
  ],
  overhang: [
    'Piton driven, but a plain swing from here drags the rope into hanging rock. Release early or lose a life.',
    '岩钉已打入，但从这里直接摆荡，绳索会撞上悬岩。提早松开，否则会损失一条生命。',
  ],
  stone: [
    'Piton driven, but a plain swing from here drags the rope across stone. Release early or it is cut.',
    '岩钉已打入，但从这里直接摆荡，绳索会擦过岩壁。提早松开，否则会被切断。',
  ],
  water: [
    'Piton driven, but a plain swing from here dips into the water. Reel in hard or release early.',
    '岩钉已打入，但从这里直接摆荡会荡进水里。用力收绳，或提早松开。',
  ],
});
export const PITON_RISK_NOTICES = RISKY;
export const PITON_NOTICES = Object.freeze({
  driven: [
    'Piton driven. It holds like a sound anchor for the rest of this route: Space hooks it.',
    '岩钉已打入，本路线内像牢固锚点一样可靠：按空格钩住它。',
  ],
  ...REFUSALS,
});

function rayHit(origin, direction, rect) {
  let enter = -Infinity,
    exit = Infinity,
    nx = 0,
    ny = 0;
  for (const [p, v, lo, hi, horizontal] of [
    [origin.x, direction.x, rect.x, rect.x + rect.w, true],
    [origin.y, direction.y, rect.y, rect.y + rect.h, false],
  ]) {
    if (Math.abs(v) < 1e-12) {
      if (p < lo || p > hi) return null;
      continue;
    }
    const a = (lo - p) / v,
      b = (hi - p) / v,
      near = Math.min(a, b);
    if (near > enter) {
      enter = near;
      nx = horizontal ? -Math.sign(v) : 0;
      ny = horizontal ? 0 : -Math.sign(v);
    }
    exit = Math.min(exit, Math.max(a, b));
  }
  if (enter > exit || exit < 0) return null;
  return { at: Math.max(0, enter), nx, ny, rect };
}
function crowded(s, spot) {
  return s.route.anchors.some((a) => {
    const dx = Math.max(0, Math.abs(spot.x - a.x) - (a.amplitudeX || 0)),
      dy = Math.max(0, Math.abs(spot.y - a.y) - (a.amplitudeY || 0));
    return Math.hypot(dx, dy) < PITON.clearance;
  });
}
function besideRail(s, spot) {
  return s.route.solids.some(
    (r) =>
      r.kind === 'rail' &&
      spot.x > r.x - PITON.railGap &&
      spot.x < r.x + r.w + PITON.railGap &&
      spot.y > r.y - PITON.railGap &&
      spot.y < r.y + r.h + PITON.railGap,
  );
}
const QUIET = Object.freeze({ sound() {}, end() {}, t: (en) => en });
const REEL_IN = Object.freeze({ walk: 0, reel: -1 });
const SAFE = Object.freeze({ risk: '', at: 0 });
const pitonAnchor = (id, spot) => ({
  id,
  x: spot.x,
  y: spot.y,
  amplitudeX: 0,
  amplitudeY: 0,
  frequency: 0,
  phase: 0,
  piton: true,
});
const riskOf = (rect) =>
  rect.kind === 'rail' ? 'rail' : rect.kind === 'overhang' ? 'overhang' : 'stone';
function rockAt(solids, own, point, margin) {
  return solids.find(
    (r, i) =>
      i !== own &&
      point.x >= r.x - margin &&
      point.x <= r.x + r.w + margin &&
      point.y >= r.y - margin &&
      point.y <= r.y + r.h + margin,
  );
}
let lastPlain = { key: '', verdict: SAFE };
export function plainSwing(s, aim) {
  if (!aim.valid) return SAFE;
  const p = s.player,
    key = [
      s.route.id,
      s.level,
      p.x,
      p.y,
      p.vx,
      p.vy,
      p.ground,
      s.charge,
      s.lives,
      aim.x,
      aim.y,
    ].join('|');
  if (lastPlain.key === key) return lastPlain.verdict;
  const id = s.route.anchors.length,
    spot = { x: aim.x, y: aim.y },
    solids = s.route.solids,
    reach = 0.75 + PITON.plainMargin,
    sim = {
      ...s,
      player: { ...p, vx: p.ground ? 0 : p.vx },
      rope: null,
      contactArc: null,
      flash: null,
      pending: [],
      accumulator: 0,
      recovering: 0,
      walkInput: 0,
      target: id,
      route: { ...s.route, anchors: [...s.route.anchors, pitonAnchor(id, spot)] },
      visited: [...s.visited],
      collected: [...s.collected],
      completed: [...s.completed],
      broken: { ...s.broken },
      ledger: { ...s.ledger },
      piton: { ...s.piton, stock: 0, id, rock: aim.rock },
    };
  let verdict = SAFE;
  hook(sim, QUIET);
  for (let t = PITON.plainStep; sim.rope && t <= PITON.plainSeconds + 1e-9; t += PITON.plainStep) {
    stepPhysics(sim, PITON.plainStep, REEL_IN, QUIET);
    if (sim.lives < s.lives || sim.phase === 'lost') {
      verdict = { risk: sim.flash?.type === 'cut' ? 'overhang' : 'water', at: t };
      break;
    }
    if (sim.phase !== 'playing' || sim.betweenRoutes) break;
    if (!sim.rope) {
      const rock = sim.flash && rockAt(solids, aim.rock, sim.flash, 1);
      verdict = { risk: rock ? riskOf(rock) : 'stone', at: t };
      break;
    }
    const near = solids.find(
      (r, i) => i !== aim.rock && r.kind !== 'ceiling' && segmentHit(spot, sim.player, r, reach),
    );
    if (near) {
      verdict = { risk: riskOf(near), at: t };
      break;
    }
  }
  lastPlain = { key, verdict };
  return verdict;
}
export const restAngle = (s) => (s.player.ground ? PITON.topAngle : PITON.airAngle);
export function sweepAngle(hold, rest = PITON.topAngle) {
  const span = PITON.topAngle - PITON.lowAngle,
    slid = Math.max(0, hold - PITON.dwell) * PITON.sweepRate,
    along = (PITON.topAngle - rest + slid) % (2 * span);
  return along <= span ? PITON.topAngle - along : PITON.lowAngle + along - span;
}
export function pitonAim(
  s,
  hold = s.piton?.hold ?? 0,
  rest = s.piton?.holding ? s.piton.rest : restAngle(s),
) {
  const facing = s.facing < 0 ? -1 : 1,
    origin = s.player,
    angle = sweepAngle(hold, rest),
    direction = {
      x: facing * Math.cos(angle * DEGREES),
      y: -Math.sin(angle * DEGREES),
    },
    ready = (s.piton?.stock ?? 0) > 0,
    shared = { ready, facing, angle, sweeping: !!s.piton?.holding, rock: -1 };
  let hit = null;
  for (const rect of s.route.solids) {
    const found = rayHit(origin, direction, rect);
    if (found && (!hit || found.at < hit.at)) hit = found;
  }
  if (!hit || hit.at > PITON.range) {
    const x = origin.x + direction.x * PITON.range,
      y = origin.y + direction.y * PITON.range;
    return {
      ...shared,
      valid: false,
      reason: !ready ? 'spent' : tooLow(s) ? 'low' : 'range',
      x,
      y,
      faceX: x,
      faceY: y,
      nx: 0,
      ny: 0,
      distance: PITON.range,
    };
  }
  const faceX = origin.x + direction.x * hit.at,
    faceY = origin.y + direction.y * hit.at,
    spot = { x: faceX + hit.nx * PITON.standoff, y: faceY + hit.ny * PITON.standoff };
  const reason = !ready
    ? 'spent'
    : tooLow(s)
      ? 'low'
      : hit.rect.kind === 'rail' || besideRail(s, spot)
        ? 'rail'
        : Math.hypot(spot.x - origin.x, spot.y - origin.y) < PITON.reach + 0.5
          ? 'close'
          : crowded(s, spot)
            ? 'crowded'
            : s.route.solids.some((rect) => segmentHit(spot, origin, rect, 0.75))
              ? 'line'
              : '';
  return {
    ...shared,
    valid: !reason,
    reason,
    x: spot.x,
    y: spot.y,
    faceX,
    faceY,
    nx: hit.nx,
    ny: hit.ny,
    distance: hit.at,
    rock: s.route.solids.indexOf(hit.rect),
  };
}
export function pitonInput(s, input) {
  const down = input.held(PITON_KEY),
    pressed = input.pressed(PITON_KEY),
    queued = s.pending[0]?.type === 'piton';
  if (!s.piton.holding && !pressed) return;
  if (down && s.piton.stock > 0) {
    if (!s.piton.holding) s.piton.rest = restAngle(s);
    s.piton.holding = true;
    return;
  }
  if (!queued)
    s.pending.unshift({
      type: 'piton',
      hold: s.piton.hold,
      rest: s.piton.holding ? s.piton.rest : restAngle(s),
    });
  s.piton.holding = false;
  s.piton.hold = 0;
}
export function firePiton(s, env, shot) {
  const aim = pitonAim(s, shot.hold, shot.rest);
  if (!aim.valid) {
    const [en, zh] = REFUSALS[aim.reason];
    s.piton.note = aim.reason;
    notify(s, en, zh);
    if (s.time - s.piton.cueAt >= PITON.cueGap) {
      s.piton.cueAt = s.time;
      env.sound('dull');
    }
    return false;
  }
  const id = s.route.anchors.length,
    risk = plainSwing(s, aim).risk;
  s.route.anchors.push(pitonAnchor(id, aim));
  s.piton = {
    ...s.piton,
    stock: s.piton.stock - 1,
    id,
    x: aim.x,
    y: aim.y,
    nx: aim.nx,
    ny: aim.ny,
    note: 'driven',
    holding: false,
    hold: 0,
    rock: aim.rock,
    risk,
  };
  s.pitonsDriven = (s.pitonsDriven || 0) + 1;
  s.target = id;
  s.flash = { x: aim.faceX, y: aim.faceY, time: 0.65, type: 'piton', nx: aim.nx, ny: aim.ny };
  s.lastEvent = 'piton';
  notify(s, ...(risk ? RISKY[risk] : PITON_NOTICES.driven));
  env.sound('piton');
  return true;
}
