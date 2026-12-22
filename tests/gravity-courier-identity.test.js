import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/gravity-courier.js';
import { COURIER_ROOMS, LEVEL_COUNT } from '../src/games/gravity-courier-rooms.js';
import { FX_LIMIT, SEAL_FEE, SEAL_SHARE, sealSpeedOf } from '../src/games/gravity-courier-seal.js';
import { TONE } from '../src/games/gravity-courier-look.js';
import { BUMP_LOOK } from '../src/games/gravity-courier-physics.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const OWN_CUES = ['whoosh', 'thump', 'crack', 'stamp', 'dull', 'rustle'];
const LEVELS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const STILL_LEVELS = LEVELS.filter((n) => COURIER_ROOMS[n - 1].zones.some((z) => z.g === 0));
const HZS = [30, 60, 120];
const CJK = /\p{Script=Han}/u;
const FULL_SCORE = (level) => 300 + COURIER_ROOMS[level - 1].integrity * 60;
const PINNED = {
  14: { x: 290, y: 106.7949458334966, vy: 71.26254989368041, impacts: 5 },
  30: { x: 446, y: 156.194239666166, vy: -154.00411446920683, impacts: 8 },
};
const PINNED_FLIPS = [0.3, 1.1, 1.9, 2.8, 3.6, 4.4, 5.3, 6.5, 7.2, 8.4];

function open(level = 1, { seed = 1, lang = 'en', launch = true } = {}) {
  const h = harness({ seed, lang });
  h.env.progress = { unlocked: () => level, unlock() {} };
  const g = createGame(h.env);
  if (level > 1 && launch) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}
const count = (list, name) => list.filter((x) => x === name).length;
const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const drawnWidth = (value, size) =>
  [...value].reduce((sum, ch) => sum + (ch.charCodeAt(0) < 0x2e80 ? 0.62 : 1) * size, 0);
function linesOf(g) {
  const lines = [],
    ctx = mockContext();
  ctx.fillText = (value, x) => {
    const size = Number(ctx.font.match(/(\d+)px/)[1]),
      width = drawnWidth(String(value), size),
      left = ctx.textAlign === 'center' ? x - width / 2 : ctx.textAlign === 'right' ? x - width : x;
    lines.push({ value: String(value), size, left, right: left + width });
  };
  g.draw(ctx);
  for (const l of lines) {
    assert.ok(l.size >= 14, `"${l.value}" is ${l.size}px`);
    assert.ok(l.left >= 0 && l.right <= 480, `"${l.value}" spans ${l.left}-${l.right}`);
  }
  return lines.map((l) => l.value);
}

const CELL = 8;
const GRID = { x0: 34, y0: 64, nx: 52, ny: 26 };
const STYLES = {
  fast: { share: 0.9, rush: (parcel) => parcel.safeSpeed * 0.85, gentle: false },
  gentle: { share: 0.35, rush: () => 45, gentle: true },
};
function planRoute(seen, goal, margin) {
  const blocked = (cx, cy) => {
    const x = GRID.x0 + cx * CELL,
      y = GRID.y0 + cy * CELL;
    return seen.walls.some(
      (w) =>
        x + 10 + margin > w.x &&
        x - 10 - margin < w.x + w.w &&
        y + 12 + margin > w.y &&
        y - 12 - margin < w.y + w.h,
    );
  };
  const cell = (x, y) => [
      clampTo(Math.round((x - GRID.x0) / CELL), 0, GRID.nx - 1),
      clampTo(Math.round((y - GRID.y0) / CELL), 0, GRID.ny - 1),
    ],
    [sx, sy] = cell(seen.player.x, seen.player.y),
    [gx, gy] = cell(goal.x, goal.y),
    key = (x, y) => y * GRID.nx + x,
    previous = new Map([[key(sx, sy), null]]),
    queue = [[sx, sy]];
  while (queue.length && !previous.has(key(gx, gy))) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID.nx || ny >= GRID.ny || previous.has(key(nx, ny))) continue;
      if (blocked(nx, ny) && !(nx === gx && ny === gy)) continue;
      previous.set(key(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  const route = [];
  for (let at = previous.has(key(gx, gy)) ? [gx, gy] : null; at; at = previous.get(key(...at)))
    route.push({ x: GRID.x0 + at[0] * CELL, y: GRID.y0 + at[1] * CELL });
  return route.reverse();
}
const DRIFT_LOOK = 120;
const driftLines = new Map();
function bestDrift(seen, z, dir) {
  const key = JSON.stringify([seen.level, z.from, z.to, dir]);
  if (driftLines.has(key)) return driftLines.get(key);
  const entry = dir > 0 ? z.from - 12 : z.to + 12,
    span = z.to - z.from + 24,
    room = (y0, slope) => {
      let least = Infinity;
      for (let u = 0; u <= span; u += 4) {
        const x = entry + dir * u,
          y = y0 + slope * u;
        least = Math.min(least, y - 64, 264 - y);
        for (const w of seen.walls) {
          const gx = Math.max(w.x - (x + 10), x - 10 - (w.x + w.w)),
            gy = Math.max(w.y - (y + 12), y - 12 - (w.y + w.h));
          least = Math.min(least, Math.max(gx, gy));
        }
      }
      return least - Math.abs(slope) * 6;
    };
  let best = null;
  for (let y0 = 72; y0 <= 256; y0 += 4)
    for (let slope = -1; slope <= 1.0001; slope += 0.05) {
      const clear = room(y0, slope);
      if (!best || clear > best.clear) best = { y0, slope, clear, entry, dir };
    }
  driftLines.set(key, best);
  return best;
}
function driftLine(seen, p, pad) {
  const z = seen.zones.find((q) => {
    if (q.g !== 0) return false;
    const dir = Math.sign(pad.x - (q.from + q.to) / 2);
    return dir > 0
      ? p.x <= q.to + 4 && q.from - p.x < DRIFT_LOOK && pad.x > q.to
      : p.x >= q.from - 4 && p.x - q.to < DRIFT_LOOK && pad.x < q.from;
  });
  if (!z) return null;
  const line = bestDrift(seen, z, Math.sign(pad.x - (z.from + z.to) / 2)),
    u = line.dir * (p.x - line.entry),
    blocked = (a, b) =>
      seen.walls.some((w) => w.x < Math.max(a, b) + 10 && w.x + w.w > Math.min(a, b) - 10);
  if (u < 0 && blocked(p.x, line.entry)) return null;
  let hold = line.entry;
  for (let back = 30; back > 0; back -= 2)
    if (!blocked(line.entry - line.dir * back, line.entry)) {
      hold = line.entry - line.dir * back;
      break;
    }
  return {
    ...line,
    u,
    hold,
    behind: seen.walls.some(
      (w) =>
        w.x < Math.max(p.x, hold) + 10 &&
        w.x + w.w > Math.min(p.x, hold) - 10 &&
        w.y < p.y + 12 &&
        w.y + w.h > p.y - 12,
    ),
    y: line.y0 + line.slope * u,
    inside: p.x >= z.from && p.x <= z.to,
  };
}
function makePilot(hz, style) {
  const { share, rush, gentle } = STYLES[style];
  let commanded = null,
    crossing = false,
    lastFlip = -9,
    lastHandoff = -9,
    touchdown = 'rise',
    plan = { key: '', route: [] };
  return (seen) => {
    const held = [],
      pressed = [];
    if (seen.mode === 'clear') return { held, pressed };
    if (commanded === null || plan.level !== seen.level) commanded = seen.gravity;
    if (seen.time >= lastFlip + 0.1 && seen.gravity !== commanded) commanded = seen.gravity;
    const p = seen.player,
      parcel = seen.parcel,
      toSource = parcel.status === 'stored' || (parcel.status === 'carried' && !parcel.integrity),
      pad = toSource ? seen.source : seen.destination,
      key = `${seen.level}:${toSource}`;
    if (plan.key !== key) plan = { key, level: seen.level, route: planRoute(seen, pad, 8) };
    const docked =
      Math.abs(p.x - pad.x) <= 18 &&
      Math.abs(p.vx) <= 5 &&
      Math.abs(p.y - pad.y) < 1 &&
      Math.abs(p.vy) < 1 &&
      commanded === pad.side;
    if (docked && seen.time - lastHandoff > 0.4) {
      pressed.push('KeyX');
      lastHandoff = seen.time;
    }
    const route = plan.route;
    let nearest = 0,
      best = Infinity;
    route.forEach((n, i) => {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < best) [best, nearest] = [d, i];
    });
    let ahead = nearest;
    while (ahead < route.length - 1 && Math.hypot(route[ahead].x - p.x, route[ahead].y - p.y) < 30)
      ahead++;
    const target = route[ahead] || pad,
      final = ahead >= route.length - 1,
      onRail = Math.abs(p.y - pad.y) < 1 && Math.abs(p.vy) < 1 && commanded === pad.side,
      soft = gentle && parcel.status === 'carried' && parcel.integrity > 0 && !onRail,
      gap = pad.side * (pad.y - p.y),
      reach = 0.12 * seen.fieldStrength + 4,
      column =
        soft &&
        Math.abs(p.x - pad.x) < 16 &&
        !seen.walls.some(
          (w) =>
            w.x < p.x + 12 &&
            w.x + w.w > p.x - 12 &&
            w.y < Math.max(p.y, pad.y) + 12 &&
            w.y + w.h > Math.min(p.y, pad.y) - 12,
        ),
      tx = column ? pad.x : target.x,
      settle = column && gap <= reach + 30 && Math.abs(p.vx) < 25,
      ty = column ? pad.y - pad.side * reach : final ? pad.y + pad.side * 30 : target.y,
      drift = driftLine(seen, p, pad),
      verticalCap = parcel.safeSpeed * (drift ? 0.7 : share),
      horizontalCap = Math.min(
        110,
        parcel.safeSpeed * 0.8,
        drift ? verticalCap / Math.max(0.2, Math.abs(drift.slope)) : Infinity,
      ),
      driftSpeed = drift ? horizontalCap / 1.5 : 0,
      lost = drift?.inside && Math.abs(drift.y - p.y) > 24 && !drift.behind;
    if (!drift || lost) crossing = false;
    else if (drift.inside && drift.behind) crossing = true;
    else if (
      Math.abs(drift.y - p.y) < 10 &&
      Math.abs(p.vy - drift.slope * drift.dir * p.vx) < 20 &&
      drift.dir * p.vx > -5
    )
      crossing = true;
    const dx = drift
        ? crossing
          ? drift.dir * driftSpeed
          : clampTo(drift.hold - p.x, -60, 60)
        : Math.abs(tx - p.x) < 4
          ? 0
          : clampTo(tx - p.x, -horizontalCap, horizontalCap),
      ey = ty - p.y,
      dy = drift
        ? clampTo(drift.slope * drift.dir * p.vx + 2 * (drift.y - p.y), -verticalCap, verticalCap)
        : Math.abs(ey) < 6
          ? 0
          : clampTo(
              Math.sign(ey) * Math.max(rush(parcel), Math.abs(1.2 * ey)),
              -verticalCap,
              verticalCap,
            ),
      axis = dx * 1.5 - p.vx > 10 ? 1 : dx * 1.5 - p.vx < -10 ? -1 : 0;
    if (axis > 0) held.push('ArrowRight');
    else if (axis < 0) held.push('ArrowLeft');
    let want = dy - p.vy > 15 ? 1 : dy - p.vy < -15 ? -1 : commanded;
    const before = touchdown;
    if (settle) {
      const g = seen.fieldStrength,
        side = pad.side,
        dt = 1 / hz,
        toward = side * p.vy,
        excess = toward * toward - 2 * g * gap,
        next = (toward + g * dt) ** 2 - 2 * g * (gap - toward * dt - (g * dt * dt) / 2);
      if (touchdown === 'rise') {
        want = -side;
        if (commanded === -side && toward <= 0 && gap + (toward * toward) / (2 * g) >= reach) {
          want = side;
          touchdown = 'fall';
        }
      } else if (touchdown === 'fall') {
        want = side;
        if (toward > 0 && (excess >= 0 || (next > 0 && -excess < next))) {
          want = -side;
          touchdown = 'brake';
        }
      } else want = gap < 0.5 || toward <= 0 ? side : -side;
      if (want !== commanded && seen.time < lastFlip + 0.3) touchdown = before;
    } else touchdown = 'rise';
    if (want !== commanded && seen.time >= lastFlip + 0.3) {
      pressed.push('Space');
      commanded = want;
      lastFlip = seen.time;
    }
    return { held, pressed };
  };
}
function fly(level, style, { hz = 60, lang = 'en', game = null, limit = 90 } = {}) {
  const { g, h } = game || open(level, { lang }),
    pilot = makePilot(hz, style),
    script = [];
  let frames = 0,
    damage = 0,
    integrity = g.getState().parcel.integrity;
  for (; frames < limit * hz; frames++) {
    const now = g.getState();
    if (now.mode === 'clear' || now.phase !== 'playing') break;
    if (now.parcel.integrity < integrity) damage++;
    integrity = now.parcel.integrity;
    const command = pilot(now);
    script.push(command);
    g.update(1 / hz, input(command.held, command.pressed));
  }
  const end = g.getState();
  return {
    g,
    h,
    end,
    script,
    damage,
    seconds: frames / hz,
    cleared: end.mode === 'clear' || end.phase === 'won',
  };
}
function cross(brakeY, flipCode) {
  const { g, h } = open(1);
  g.update(1 / 120, input([], ['KeyX']));
  g.update(1 / 120, input([], [flipCode]));
  let braked = false;
  for (let f = 0; f < 120 * 6 && !g.getState().impacts.length; f++) {
    const brake = !braked && g.getState().player.y <= brakeY;
    if (brake) braked = true;
    g.update(1 / 120, input([], brake ? [flipCode] : []));
  }
  return { g, h, s: g.getState() };
}
function slide(g, codes, hz = 60) {
  g.update(1 / hz, input([], [codes.handle]));
  for (let f = 0; f < hz * 40; f++) {
    const s = g.getState();
    if (s.mode === 'clear' || s.phase !== 'playing') break;
    const want = clampTo((s.destination.x - s.player.x) * 1.2, -55, 55),
      held = want - s.player.vx > 6 ? [codes.right] : want - s.player.vx < -6 ? [codes.left] : [];
    g.update(1 / hz, input(held, s.docking.reason === 'deliver' ? [codes.handle] : []));
  }
  return g.getState();
}
function advance(g, seconds, held = [], hz = 60) {
  for (let i = 0; i < Math.round(seconds * hz); i++) g.update(1 / hz, input(held));
}

test('the wax seal is declared with the triangle voice, bilingual copy and no new control', () => {
  assert.deepEqual(meta.signature.name, { en: 'Wax seal', zh: '火漆封印' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && en !== zh);
  assert.match(en, /bump/);
  assert.match(en, /repack/);
  assert.match(en, new RegExp(String(SEAL_FEE)));
  assert.match(zh, /碰撞/);
  assert.match(zh, /重新包装/);
  assert.match(zh, new RegExp(String(SEAL_FEE)));
  assert.match(meta.description.en, /wax seal/);
  assert.match(meta.description.zh, /火漆封印/);
  assert.equal(meta.audio.wave, 'triangle');
  assert.equal(meta.audio.pitch, 1.1);
  assert.deepEqual(voiceProblems(meta.audio), []);
  for (const cue of OWN_CUES) {
    assert.ok(Object.hasOwn(meta.audio.cues, cue), `cue ${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
    assert.ok(voiceSounds(meta.audio).includes(cue));
  }
  assert.deepEqual(meta.touchControls.map((c) => c.code).sort(), [
    'ArrowLeft',
    'ArrowRight',
    'KeyX',
    'Space',
  ]);
  assert.equal(meta.keys.length, 4);
  assert.equal(SEAL_SHARE, 0.5);
});

test('every chamber opens with an intact seal whose gentle limit is half its safe speed', () => {
  for (const n of LEVELS) {
    const { g } = open(n),
      s = g.getState(),
      r = COURIER_ROOMS[n - 1];
    assert.equal(s.parcel.seal, 'intact');
    assert.equal(s.parcel.sealSpeed, Math.floor(r.safeSpeed * SEAL_SHARE));
    assert.equal(s.parcel.sealSpeed, sealSpeedOf(r.safeSpeed));
    assert.ok(s.parcel.sealSpeed > 0 && s.parcel.sealSpeed < s.parcel.safeSpeed);
    assert.deepEqual(s.seal, {
      state: 'intact',
      speed: s.parcel.sealSpeed,
      fee: SEAL_FEE,
      sealed: 0,
      fees: 0,
      deliveries: 0,
    });
    assert.equal(s.score, 0);
    assert.equal(s.sealBreak, null);
    assert.match(s.status.en, /Seal intact · 0 of 0 sealed$/);
    assert.match(s.status.zh, /火漆完好 · 完好封印 0\/0$/);
    assert.equal(s.landing.grade, 'safe');
    finiteDeep(s);
    assert.doesNotThrow(() => JSON.stringify(s));
  }
});

test('keyboard keys and touch codes both carry a sealed parcel and bank the fee apart from the delivery score', () => {
  const routes = {
    keyboard: { left: 'KeyA', right: 'KeyD', handle: 'Enter' },
    touch: { left: 'ArrowLeft', right: 'ArrowRight', handle: 'KeyX' },
  };
  for (const [name, codes] of Object.entries(routes)) {
    if (name === 'touch')
      for (const code of Object.values(codes))
        assert.ok(meta.touchControls.some((c) => c.code === code));
    const { g, h } = open(2),
      s = slide(g, codes);
    assert.equal(s.mode, 'clear', name);
    assert.equal(s.parcel.status, 'delivered');
    assert.equal(s.parcel.seal, 'intact');
    assert.deepEqual(s.seal, {
      state: 'intact',
      speed: s.parcel.sealSpeed,
      fee: SEAL_FEE,
      sealed: 1,
      fees: SEAL_FEE,
      deliveries: 1,
    });
    assert.equal(s.deliveryScore, FULL_SCORE(2));
    assert.equal(s.score, FULL_SCORE(2) + SEAL_FEE);
    assert.equal(count(h.sounds, 'rustle'), 1);
    assert.equal(count(h.sounds, 'stamp'), 1);
    assert.equal(count(h.sounds, 'dull'), 0);
    assert.match(s.status.en, /Seal intact · 1 of 1 sealed$/);
    assert.match(s.status.zh, /火漆完好 · 完好封印 1\/1$/);
  }
});

test('a bump between the gentle limit and the safe speed cracks the seal and costs nothing else', () => {
  const soft = cross(162, 'Space'),
    brisk = cross(155, 'KeyW'),
    hard = cross(130, 'ArrowUp'),
    limit = soft.s.parcel.sealSpeed,
    safe = soft.s.parcel.safeSpeed;
  assert.ok(soft.s.impacts[0].speed > 12 && soft.s.impacts[0].speed < limit);
  assert.equal(soft.s.parcel.seal, 'intact');
  assert.equal(soft.s.impacts[0].cracked, false);
  assert.equal(soft.s.sealBreak, null);
  assert.equal(count(soft.h.sounds, 'thump'), 1);
  assert.equal(count(soft.h.sounds, 'crack'), 0);

  const speed = brisk.s.impacts[0].speed;
  assert.ok(speed > limit && speed < safe, `brisk contact at ${speed}`);
  assert.equal(brisk.s.parcel.seal, 'cracked');
  assert.equal(brisk.s.parcel.integrity, brisk.s.parcel.maxIntegrity);
  assert.equal(brisk.s.spares, 3);
  assert.equal(brisk.s.impacts[0].cracked, true);
  assert.equal(brisk.s.impacts[0].damage, 0);
  assert.equal(brisk.s.impacts[0].seal, 'cracked');
  assert.equal(brisk.s.sealBreak.cause, 'impact');
  assert.ok(Math.abs(brisk.s.sealBreak.speed - speed) < 1e-9);
  assert.equal(brisk.s.seal.state, 'cracked');
  assert.equal(count(brisk.h.sounds, 'crack'), 1);
  assert.equal(count(brisk.h.sounds, 'hit'), 0);
  assert.equal(count(brisk.h.sounds, 'thump'), 0);
  assert.match(brisk.s.status.en, /Seal cracked/);
  assert.match(brisk.s.status.zh, /火漆已裂/);
  assert.ok(
    linesOf(brisk.g).some((line) =>
      line.startsWith(`SEAL CRACKED AT ${Math.round(speed)} · GENTLE LIMIT ${limit}`),
    ),
  );
  assert.ok(linesOf(brisk.g).includes('NO SEAL'));
  assert.equal(brisk.h.ends.length, 0);

  assert.ok(hard.s.impacts[0].speed > safe);
  assert.equal(hard.s.parcel.seal, 'cracked');
  assert.equal(hard.s.parcel.integrity, hard.s.parcel.maxIntegrity - 1);
  assert.equal(count(hard.h.sounds, 'hit'), 1);
  assert.equal(count(hard.h.sounds, 'crack'), 0);

  const again = brisk.s.sealBreak;
  brisk.g.update(1 / 120, input([], ['Space']));
  advance(brisk.g, 2.5, [], 120);
  const later = brisk.g.getState();
  assert.ok(later.impacts.length > 1, 'the parcel was bumped again');
  assert.deepEqual(later.sealBreak, again, 'a seal cracks once');
  assert.equal(count(brisk.h.sounds, 'crack'), 1);
});

test('the fast line cracks the seal and the sealed line keeps it on every chamber, at a cost in time', () => {
  const tally = { fast: { seconds: 0, sealed: 0 }, gentle: { seconds: 0, sealed: 0 } };
  let choice = 0;
  for (const n of LEVELS) {
    const fast = fly(n, 'fast'),
      gentle = fly(n, 'gentle');
    for (const [style, run] of Object.entries({ fast, gentle })) {
      assert.ok(run.cleared, `${style} pilot did not clear chamber ${n}`);
      assert.equal(run.damage, 0, `${style} pilot damaged the parcel in chamber ${n}`);
      assert.equal(run.end.deliveryScore, FULL_SCORE(n));
      assert.equal(run.end.score, FULL_SCORE(n) + run.end.seal.fees);
      assert.equal(run.end.seal.fees, run.end.seal.sealed * SEAL_FEE);
      tally[style].seconds += run.seconds;
      tally[style].sealed += run.end.seal.sealed;
    }
    assert.equal(gentle.end.parcel.seal, 'intact', `gentle pilot cracked the seal in chamber ${n}`);
    assert.equal(gentle.end.seal.sealed, 1);
    if (fast.end.parcel.seal === 'cracked') {
      choice++;
      assert.equal(gentle.end.score - fast.end.score, SEAL_FEE);
      assert.equal(fast.end.sealBreak.cause, 'impact');
    }
  }
  assert.equal(tally.gentle.sealed, LEVEL_COUNT);
  assert.ok(choice >= 26, `the fast line cracked the seal on only ${choice} chambers`);
  assert.ok(
    tally.gentle.seconds > tally.fast.seconds * 1.1,
    `sealed ${tally.gentle.seconds}s, fast ${tally.fast.seconds}s`,
  );
});

test('a cracked seal cannot be repaired by a repack, and bumps without the parcel never touch it', () => {
  const idle = open(1);
  for (let i = 0; i < 2; i++) {
    idle.g.update(1 / 60, input([], ['Space']));
    advance(idle.g, 2);
  }
  assert.equal(idle.g.getState().impacts.length, 2);
  assert.ok(idle.g.getState().impacts[0].speed > idle.g.getState().parcel.safeSpeed);
  assert.equal(idle.g.getState().parcel.seal, 'intact');
  assert.equal(count(idle.h.sounds, 'crack'), 0);

  const { g, h } = open(1);
  g.update(1 / 60, input([], ['KeyX']));
  for (let i = 0; i < 2; i++) {
    g.update(1 / 60, input([], ['Space']));
    advance(g, 2);
  }
  assert.equal(g.getState().parcel.integrity, 0);
  assert.equal(g.getState().parcel.seal, 'cracked');
  g.update(1 / 60, input([], ['KeyX']));
  assert.equal(g.getState().mode, 'repack');
  advance(g, 0.8);
  let s = g.getState();
  assert.equal(s.repacks, 1);
  assert.equal(s.spares, 2);
  assert.equal(s.parcel.integrity, s.parcel.maxIntegrity);
  assert.equal(s.parcel.seal, 'cracked', 'a spare pack carries no seal');
  assert.match(s.status.en, /Seal cracked/);
  const run = fly(1, 'gentle', { game: { g, h } });
  assert.ok(run.cleared);
  s = run.end;
  assert.equal(s.parcel.integrity, s.parcel.maxIntegrity);
  assert.equal(s.parcel.seal, 'cracked');
  assert.deepEqual(
    [s.seal.sealed, s.seal.fees, s.seal.deliveries, s.deliveryScore, s.score],
    [0, 0, 1, FULL_SCORE(1), FULL_SCORE(1)],
  );
  assert.equal(count(h.sounds, 'dull'), 1);
  assert.equal(count(h.sounds, 'stamp'), 0);
  assert.ok(linesOf(g).includes('POSTED'));
  assert.ok(linesOf(g).some((line) => line.startsWith('SEAL CRACKED · NO SEAL FEE')));
});

test('the fee is paid once a chamber, the seal resets with each parcel and the tally follows the run', () => {
  const first = fly(1, 'gentle'),
    { g, h } = first;
  assert.equal(first.end.seal.sealed, 1);
  assert.ok(linesOf(g).includes('SEALED'));
  assert.ok(linesOf(g).includes(`SEALED DELIVERY +${SEAL_FEE} · SEALED 1 OF 1`));
  for (const pressed of [['Space'], ['ArrowUp'], ['ArrowLeft'], ['ArrowRight']])
    for (let i = 0; i < 20; i++) g.update(1 / 60, input(['ArrowRight'], pressed));
  assert.equal(g.getState().seal.fees, SEAL_FEE);
  assert.equal(g.getState().level, 1);
  g.update(1 / 60, input([], ['KeyX']));
  let s = g.getState();
  assert.equal(s.level, 2);
  assert.equal(s.parcel.seal, 'intact');
  assert.equal(s.sealBreak, null);
  assert.deepEqual([s.seal.sealed, s.seal.fees, s.seal.deliveries], [1, SEAL_FEE, 1]);
  assert.equal(s.score, FULL_SCORE(1) + SEAL_FEE);

  g.update(1 / 60, input([], ['KeyX']));
  for (let f = 0; f < 60 * 12 && g.getState().parcel.seal === 'intact'; f++)
    g.update(1 / 60, input(['ArrowRight']));
  s = g.getState();
  assert.equal(s.parcel.seal, 'cracked', 'overshooting the pad into the hull cracks the seal');
  assert.ok(s.sealBreak.speed > s.parcel.sealSpeed && s.sealBreak.speed < s.parcel.safeSpeed);
  assert.equal(s.parcel.integrity, s.parcel.maxIntegrity);
  s = slide(g, { left: 'ArrowLeft', right: 'ArrowRight', handle: 'KeyX' });
  assert.equal(s.mode, 'clear');
  assert.deepEqual([s.seal.sealed, s.seal.fees, s.seal.deliveries], [1, SEAL_FEE, 2]);
  assert.equal(s.score, FULL_SCORE(1) + FULL_SCORE(2) + SEAL_FEE);
  assert.match(s.status.en, /Seal cracked · 1 of 2 sealed$/);
  assert.match(s.status.zh, /火漆已裂 · 完好封印 1\/2$/);
  assert.equal(count(h.sounds, 'stamp'), 1);
  assert.equal(count(h.sounds, 'dull'), 1);

  g.update(1 / 60, input([], ['Enter']));
  s = g.getState();
  assert.equal(s.level, 3);
  assert.equal(s.parcel.seal, 'intact');
  assert.deepEqual([s.seal.sealed, s.seal.fees, s.seal.deliveries], [1, SEAL_FEE, 2]);

  const fresh = open(1).g.getState();
  assert.deepEqual(
    [fresh.parcel.seal, fresh.seal.sealed, fresh.seal.fees, fresh.score],
    ['intact', 0, 0, 0],
  );
  const retry = open(2, { launch: false });
  assert.ok(retry.g.getState().menu);
  retry.g.update(1 / 60, input([], ['Space']));
  assert.equal(retry.g.getState().level, 2);
  assert.equal(retry.g.getState().parcel.seal, 'intact');
  assert.equal(retry.g.getState().seal.fees, 0);
});

test('a courier who ignores the seal flies the old game: pinned flights and the old delivery score', () => {
  for (const [level, pinned] of Object.entries(PINNED)) {
    const { g } = open(Number(level));
    for (let i = 0; i < 600; i++) {
      const t = Math.round((i / 60) * 1e6) / 1e6;
      g.update(
        1 / 60,
        input(t < 1.5 ? ['ArrowRight'] : t < 3 ? ['ArrowLeft'] : ['ArrowRight'], [
          ...(i % 90 === 0 ? ['KeyX'] : []),
          ...(PINNED_FLIPS.some((q) => Math.abs(q - t) < 1e-9) ? ['Space'] : []),
        ]),
      );
    }
    const s = g.getState();
    assert.ok(Math.abs(s.player.x - pinned.x) < 1e-9, `chamber ${level} x ${s.player.x}`);
    assert.ok(Math.abs(s.player.y - pinned.y) < 1e-9, `chamber ${level} y ${s.player.y}`);
    assert.ok(Math.abs(s.player.vy - pinned.vy) < 1e-9, `chamber ${level} vy ${s.player.vy}`);
    assert.equal(s.impacts.length, pinned.impacts);
    assert.deepEqual([s.parcel.integrity, s.spares, s.flips, s.score], [0, 3, 10, 0]);
  }
  const fast = fly(1, 'fast');
  assert.equal(fast.end.parcel.seal, 'cracked');
  assert.equal(fast.end.score, 480);
  assert.equal(fast.end.deliveryScore, 480);
});

test('still air keeps the speed the courier carried in, so a fast entry cracks the seal and a flip cannot save it', () => {
  const enter = (flipX) => {
    const { g, h } = open(STILL_LEVELS[0]);
    g.update(1 / 120, input([], ['KeyX']));
    let flipped = false,
      flippedInside = false,
      entry = null;
    for (let f = 0; f < 120 * 12 && !g.getState().impacts.length; f++) {
      const s = g.getState(),
        inside = s.fieldStrength === 0,
        held = [],
        pressed = [];
      if (inside && !entry) entry = { vy: s.player.vy, landing: s.landing, prompt: s.status };
      if (!entry) held.push('ArrowRight');
      else if (s.player.vx > 5) held.push('ArrowLeft');
      else if (s.player.vx < -5) held.push('ArrowRight');
      if (!flipped && s.player.x >= flipX) {
        pressed.push('Space');
        flipped = true;
      }
      if (inside && !flippedInside && s.player.y < 180) {
        pressed.push('Space');
        flippedInside = true;
        entry.flipAt = s.player.vy;
      }
      g.update(1 / 120, input(held, pressed));
      if (flippedInside && entry.afterFlip === undefined) entry.afterFlip = g.getState().player.vy;
    }
    return { g, h, s: g.getState(), entry };
  };
  const fastEntry = enter(146),
    slowEntry = enter(166);
  for (const run of [fastEntry, slowEntry]) {
    assert.equal(run.s.fieldStrength, 0, 'the contact happens inside the still band');
    assert.equal(run.s.flips, 2);
    assert.ok(Math.abs(run.entry.afterFlip - run.entry.flipAt) < 1e-9, 'a flip changes nothing');
    assert.ok(Math.abs(run.s.impacts[0].speed - Math.abs(run.entry.vy)) < 1e-9);
    assert.equal(run.entry.landing.kind, 'contact');
    assert.ok(Math.abs(run.entry.landing.speed - Math.abs(run.entry.vy)) < 1e-6);
    assert.match(run.entry.prompt.en, /STILL AIR/);
    assert.equal(run.s.parcel.integrity, run.s.parcel.maxIntegrity);
  }
  const limit = fastEntry.s.parcel.sealSpeed;
  assert.ok(Math.abs(fastEntry.entry.vy) > limit);
  assert.ok(Math.abs(fastEntry.entry.vy) < fastEntry.s.parcel.safeSpeed);
  assert.equal(fastEntry.entry.landing.grade, 'safe');
  assert.equal(fastEntry.entry.landing.sealSafe, false);
  assert.equal(fastEntry.s.parcel.seal, 'cracked');
  assert.equal(count(fastEntry.h.sounds, 'crack'), 1);
  assert.ok(Math.abs(slowEntry.entry.vy) > 12 && Math.abs(slowEntry.entry.vy) < limit);
  assert.equal(slowEntry.entry.landing.grade, 'seal-safe');
  assert.equal(slowEntry.entry.landing.sealSafe, true);
  assert.equal(slowEntry.s.parcel.seal, 'intact');
  assert.equal(count(slowEntry.h.sounds, 'thump'), 1);
  for (const n of STILL_LEVELS) assert.ok(n > 20);
  assert.equal(STILL_LEVELS.length, 10);
});

test('the forecast grade of the next contact is what the game then does to the seal and the pack', () => {
  const seen = { 'seal-safe': 0, safe: 0, hard: 0, plain: 0 };
  for (const level of [1, 6, 14, 21, 27])
    for (let seed = 1; seed <= 24; seed++) {
      const { g } = open(level),
        rng = seeded(seed * 97 + level);
      g.update(1 / 60, input([], ['KeyX']));
      let held = [];
      const frames = 20 + Math.floor(rng() * 200);
      for (let f = 0; f < frames; f++) {
        if (f % 10 === 0) held = [['ArrowLeft'], ['ArrowRight'], []][Math.floor(rng() * 3)];
        g.update(1 / 60, input(held, rng() < 0.05 ? ['Space'] : []));
      }
      advance(g, 0.3);
      const before = g.getState(),
        forecast = before.landing,
        lastHit = before.impacts.at(-1)?.time ?? -1;
      if (before.parcel.status !== 'carried' || forecast.kind !== 'contact') continue;
      if (before.parcel.integrity === 0) continue;
      const intact = before.parcel.seal === 'intact';
      for (
        let f = 0;
        f < (forecast.time + 0.5) * 60 && (g.getState().impacts.at(-1)?.time ?? -1) === lastHit;
        f++
      )
        g.update(1 / 60, input());
      const after = g.getState(),
        hit = after.impacts.at(-1);
      assert.ok(hit && hit.time !== lastHit, `level ${level} seed ${seed} never touched down`);
      assert.ok(Math.abs(hit.speed - forecast.speed) < 1e-6, `level ${level} seed ${seed}`);
      if (forecast.grade === 'hard') {
        assert.ok(hit.damage > 0);
        assert.equal(forecast.safe, false);
        assert.equal(after.parcel.seal, 'cracked');
      } else {
        assert.equal(hit.damage, 0);
        assert.equal(forecast.safe, true);
        if (!intact) {
          assert.equal(forecast.grade, 'safe');
          assert.equal(forecast.sealSafe, true);
          seen.plain++;
          continue;
        }
        assert.equal(forecast.sealSafe, forecast.grade === 'seal-safe');
        assert.equal(after.parcel.seal, forecast.grade === 'seal-safe' ? 'intact' : 'cracked');
        assert.equal(hit.cracked, forecast.grade === 'safe');
      }
      seen[forecast.grade]++;
    }
  for (const grade of ['seal-safe', 'safe', 'hard'])
    assert.ok(seen[grade] >= 5, `only ${seen[grade]} ${grade} forecasts were checked`);
});

test('seal results are the same at 30, 60 and 120 Hz', () => {
  for (const brakeAt of [0.9, 1, 1.1]) {
    const states = HZS.map((hz) => {
      const { g } = open(1);
      for (let i = 0; i < 3 * hz; i++) {
        const t = Math.round((i / hz) * 1e6) / 1e6;
        g.update(
          1 / hz,
          input(
            [],
            [
              ...(i === 0 ? ['KeyX'] : []),
              ...(Math.abs(t - 0.1) < 1e-9 || Math.abs(t - brakeAt) < 1e-9 ? ['Space'] : []),
            ],
          ),
        );
      }
      return g.getState();
    });
    for (const s of states.slice(1)) {
      assert.equal(s.parcel.seal, states[0].parcel.seal);
      assert.equal(s.parcel.integrity, states[0].parcel.integrity);
      assert.equal(s.impacts.length, states[0].impacts.length);
      assert.equal(s.sealBreak === null, states[0].sealBreak === null);
      if (s.sealBreak) assert.ok(Math.abs(s.sealBreak.speed - states[0].sealBreak.speed) < 1e-6);
      assert.ok(Math.abs(s.player.y - states[0].player.y) < 1e-6);
    }
  }
  for (const level of [1, 14, STILL_LEVELS[0]]) {
    const base = fly(level, 'gentle', { hz: 30 });
    assert.ok(base.cleared, `chamber ${level} at 30 Hz`);
    assert.equal(base.end.seal.sealed, 1);
    for (const factor of [2, 4]) {
      const { g, h } = open(level);
      for (const command of base.script)
        for (let k = 0; k < factor; k++)
          g.update(1 / (30 * factor), input(command.held, k ? [] : command.pressed));
      const s = g.getState();
      assert.equal(s.mode === 'clear' || s.phase === 'won', true, `chamber ${level} x${factor}`);
      assert.equal(s.parcel.seal, 'intact');
      assert.deepEqual(
        [s.seal.sealed, s.seal.fees, s.score, s.flips, s.impacts.length],
        [1, SEAL_FEE, base.end.score, base.end.flips, base.end.impacts.length],
      );
      assert.ok(Math.abs(s.player.x - base.end.player.x) < 1e-6);
      assert.equal(count(h.sounds, 'stamp'), 1);
    }
  }
  for (const hz of [60, 120])
    for (const level of [3, 8, 25]) {
      const run = fly(level, 'gentle', { hz });
      assert.ok(run.cleared && run.end.seal.sealed === 1, `chamber ${level} at ${hz} Hz`);
    }
});

test('each cue of the voice is fired by a reachable event', () => {
  const heard = new Set(),
    note = (h) => h.sounds.forEach((name) => heard.add(name));
  note(cross(162, 'Space').h);
  note(cross(155, 'Space').h);
  note(cross(130, 'Space').h);
  note(fly(2, 'gentle').h);
  note(fly(1, 'fast').h);
  const won = fly(LEVEL_COUNT, 'gentle');
  note(won.h);
  assert.deepEqual(won.h.sounds.slice(-2), ['stamp', 'win']);
  const lost = open(1);
  lost.g.update(1 / 60, input([], ['KeyX']));
  for (let attempt = 0; attempt < 4 && lost.g.getState().phase === 'playing'; attempt++) {
    for (let i = 0; i < 2; i++) {
      lost.g.update(1 / 60, input([], ['Space']));
      advance(lost.g, 2);
    }
    lost.g.update(1 / 60, input([], ['KeyX']));
    advance(lost.g, 0.8);
  }
  assert.equal(lost.g.getState().phase, 'lost');
  note(lost.h);
  for (const cue of [...OWN_CUES, 'hit', 'win', 'lose', 'coin', 'move'])
    assert.ok(heard.has(cue), cue);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `sound ${name} is declared`);
});

test('the status line, the canvas and the end message tell the seal story in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const en = lang === 'en',
      { g, h } = open(1, { lang });
    g.update(1 / 60, input([], ['KeyX']));
    let s = g.getState(),
      lines = linesOf(g);
    assert.match(
      s.status[lang],
      en ? /CARRYING · BUMPS UNDER 57 KEEP THE SEAL/ : /运送中 · 碰撞低于57可保住火漆/,
    );
    assert.ok(lines.includes(s.status[lang].split(' · ').slice(1, 3).join(' · ')));
    assert.ok(lines.includes(en ? 'SEAL≤57' : '封印≤57'));
    assert.ok(lines.includes(en ? 'SAFE≤115' : '安全≤115'));
    assert.ok(lines.includes('×0'));
    g.update(1 / 60, input([], ['Space']));
    advance(g, 0.5, ['ArrowRight']);
    s = g.getState();
    assert.match(
      s.status[lang],
      en ? /CARRYING · BUMPS UNDER 57 KEEP THE SEAL/ : /运送中 · 碰撞低于57可保住火漆/,
    );
    assert.ok(['seal-safe', 'safe', 'hard'].includes(s.landing.grade));
    linesOf(g);
    advance(g, 2);
    s = g.getState();
    assert.equal(s.parcel.seal, 'cracked');
    lines = linesOf(g);
    assert.ok(lines.includes(en ? 'NO SEAL' : '封印已裂'));
    assert.match(s.status[lang], en ? /Seal cracked/ : /火漆已裂/);

    const sealed = fly(1, 'gentle', { lang });
    lines = linesOf(sealed.g);
    assert.ok(lines.includes(en ? 'SEALED' : '封印完好'));
    assert.ok(lines.includes('×1'));
    assert.ok(
      lines.includes(
        en
          ? `SEALED DELIVERY +${SEAL_FEE} · SEALED 1 OF 1`
          : `封印完好送达 +${SEAL_FEE} · 完好封印 1/1`,
      ),
    );
    const posted = fly(1, 'fast', { lang });
    lines = linesOf(posted.g);
    assert.ok(lines.includes(en ? 'POSTED' : '已送达'));
    assert.ok(
      lines.includes(
        en ? 'SEAL CRACKED · NO SEAL FEE · SEALED 0 OF 1' : '火漆已裂 · 没有封印费 · 完好封印 0/1',
      ),
    );

    const won = fly(LEVEL_COUNT, 'gentle', { lang });
    assert.equal(won.end.phase, 'won');
    assert.equal(won.h.ends.length, 1);
    assert.equal(won.h.ends[0].score, FULL_SCORE(LEVEL_COUNT) + SEAL_FEE);
    assert.equal(won.h.ends[0].score, won.end.score);
    assert.match(
      won.h.ends[0].message,
      en
        ? /delivered! Sealed deliveries: 1 of 1, seal fees \+150\.$/
        : /送达！ 完好封印送达 1\/1，封印费 \+150。$/,
    );
    assert.ok(
      linesOf(won.g).includes(
        en ? 'SEALED DELIVERIES 1 OF 1 · SEAL FEES +150' : '完好封印送达 1/1 · 封印费 +150',
      ),
    );
    assert.equal(h.ends.length, 0);
  }
});

test('the brass post office draws every seal state, and no effect outlives the run', () => {
  const record = (g) => {
    const calls = [],
      ctx = mockContext();
    ctx.fillRect = (...a) => calls.push(['fillRect', ...a, ctx.fillStyle]);
    ctx.strokeRect = (...a) => calls.push(['strokeRect', ...a]);
    ctx.translate = (...a) => calls.push(['translate', ...a]);
    ctx.fillText = (value) => calls.push(['fillText', String(value)]);
    g.draw(ctx);
    return calls;
  };
  const shardAt = (p) => (c) =>
    c[0] === 'fillRect' &&
    c[1] === Math.round(p.x) &&
    c[2] === Math.round(p.y) &&
    c[3] === 2 &&
    c[4] === 2 &&
    [TONE.kraft, TONE.paper].includes(c[5]);
  for (const lang of ['en', 'zh']) {
    const opening = open(1, { lang }),
      first = record(opening.g);
    assert.ok(first.length > 300, 'the opening frame already shows the chamber');
    assert.ok(new Set(first.filter((c) => c[0] === 'fillRect').map((c) => c[5])).size >= 14);
    assert.ok(!first.some((c) => ['#112b39', '#102633'].includes(c[5])), 'the house teal is gone');

    const flight = cross(130, 'Space');
    assert.ok(flight.s.fx.events.some((e) => e.kind === 'crack'));
    assert.ok(flight.s.fx.events.some((e) => e.kind === 'dent'));
    const struck = record(flight.g);
    assert.ok(struck.some((c) => c[0] === 'strokeRect'));
    assert.ok(struck.some(shardAt(flight.s.player)), 'shards fly while the run is live');
    const calm = cross(162, 'Space');
    assert.ok(calm.s.fx.events.some((e) => e.kind === 'puff'));
    assert.ok(calm.s.fx.events.some((e) => e.kind === 'whoosh'));
    record(calm.g);

    const sealed = fly(3, 'gentle', { lang });
    assert.ok(sealed.end.fx.events.some((e) => e.kind === 'confetti'));
    const burst = record(sealed.g).length;
    advance(sealed.g, 3);
    assert.ok(record(sealed.g).length < burst, 'confetti settles');
    assert.ok(fly(3, 'fast', { lang }).end.fx.events.some((e) => e.kind === 'ink'));

    const lost = open(1, { lang });
    lost.g.update(1 / 60, input([], ['KeyX']));
    for (let attempt = 0; attempt < 4 && lost.g.getState().phase === 'playing'; attempt++) {
      for (let i = 0; i < 2; i++) {
        lost.g.update(1 / 60, input([], ['Space']));
        advance(lost.g, 2);
      }
      lost.g.update(1 / 60, input([], ['KeyX']));
      advance(lost.g, 0.8);
    }
    const ended = lost.g.getState();
    assert.equal(ended.phase, 'lost');
    assert.ok(ended.flash > 0 && ended.fx.events.length > 0);
    const frozen = record(lost.g);
    assert.ok(!frozen.some((c) => c[0] === 'strokeRect'), 'no impact flash after the end');
    assert.deepEqual(
      frozen.filter((c) => c[0] === 'translate'),
      [['translate', 0, 0]],
    );
    assert.ok(!frozen.some(shardAt(ended.player)), 'no shards after the end');
    advance(lost.g, 1);
    assert.deepEqual(record(lost.g), frozen);
    assert.ok(
      frozen.some(
        (c) =>
          c[0] === 'fillText' &&
          c[1].includes(lang === 'en' ? 'SEALED DELIVERIES 0 OF 0' : '完好封印送达 0/0'),
      ),
    );
    assert.match(
      lost.h.ends[0].message,
      lang === 'en'
        ? /Sealed deliveries: 0 of 0, seal fees \+0\.$/
        : /完好封印送达 0\/0，封印费 \+0。$/,
    );

    const menu = open(12, { lang, launch: false });
    assert.ok(record(menu.g).some((c) => c[0] === 'fillText'));
    linesOf(menu.g);
    for (const n of [1, 10, 14, 21, 27, 30]) linesOf(fly(n, 'gentle', { lang, limit: 6 }).g);
  }
});

test('long seeded runs with the seal in play stay finite, bounded and quiet, and blind play earns no easy fees', () => {
  let fees = 0,
    runs = 0;
  for (const level of [1, 2, 3, 9, 14, 21, 26, 30])
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { g, h } = open(level, { seed }),
        rng = seeded(seed * 131 + level);
      let held = [],
        heard = 0,
        loudest = 0;
      for (let f = 0; f < 60 * 120; f++) {
        if (f % 12 === 0)
          held = [['ArrowLeft'], ['ArrowRight'], [], ['ArrowLeft'], ['ArrowRight']][
            Math.floor(rng() * 5)
          ];
        if (f % 60 === 0) {
          loudest = Math.max(loudest, h.sounds.length - heard);
          heard = h.sounds.length;
        }
        g.update(1 / 60, input(held, rng() < 0.12 ? ['Space'] : rng() < 0.1 ? ['KeyX'] : []));
        if (f % 600 === 0) {
          const s = g.getState();
          finiteDeep(s);
          assert.ok(s.fx.events.length <= FX_LIMIT);
          assert.ok(s.impacts.length <= 16);
          assert.ok(s.seal.sealed <= s.seal.deliveries);
          assert.equal(s.seal.fees, s.seal.sealed * SEAL_FEE);
          assert.equal(s.score, s.deliveryScore + s.seal.fees);
          assert.ok(['intact', 'cracked'].includes(s.parcel.seal));
          if (s.parcel.integrity < s.parcel.maxIntegrity) assert.equal(s.parcel.seal, 'cracked');
          g.draw(mockContext());
        }
      }
      const end = g.getState();
      assert.ok(h.ends.length <= 1);
      assert.ok(loudest <= 8, `${loudest} sounds in one second on chamber ${level}`);
      assert.ok(end.seal.sealed <= end.level - level + 1);
      if (level >= 3) {
        runs++;
        fees += end.seal.sealed;
      }
    }
  assert.ok(fees / runs <= 0.25, `random play banked ${fees} sealed deliveries in ${runs} runs`);
});

function gaugeOf(g) {
  const rects = [],
    ctx = mockContext();
  ctx.fillRect = (...a) => rects.push([...a, ctx.fillStyle]);
  g.draw(ctx);
  const track = rects.findIndex((r) => r[0] === 216 && r[1] === 31 && r[2] === 84 && r[3] === 9);
  assert.ok(track >= 0, 'the gauge track is drawn');
  return { fill: rects[track + 1][4], length: rects[track + 1][2] };
}
function slideIntoWall(level, code, easeOff) {
  const { g, h } = open(level);
  g.update(1 / 60, input([], ['KeyX']));
  const trail = [];
  let hit = null,
    held = true,
    shown = null;
  for (let f = 0; f < 60 * 60 && !hit; f++) {
    const before = g.getState(),
      limit = before.parcel.sealSpeed;
    if (easeOff) {
      if (before.bump.risk !== 'none') held = false;
      else if (Math.abs(before.player.vx) < limit / 2) held = true;
    }
    if (before.bump.cracks && before.bump.wait <= 0.05)
      shown = { lines: linesOf(g), gauge: gaugeOf(g), status: before.status };
    trail.push({ ...before, pushed: held });
    g.update(1 / 60, input(held ? [code] : []));
    const after = g.getState();
    if (after.impacts.length > before.impacts.length) hit = after.impacts.at(-1);
  }
  return { g, h, trail, hit, shown, end: g.getState() };
}

test('on every chamber and in both directions the gauge warns before a slide into a wall cracks the seal, and easing off on the warning arrives gently', () => {
  let cracked = 0,
    spared = 0;
  for (const n of LEVELS)
    for (const code of ['ArrowLeft', 'ArrowRight']) {
      const label = `chamber ${n} ${code}`,
        { trail, hit, shown, end } = slideIntoWall(n, code, false),
        limit = end.parcel.sealSpeed;
      assert.ok(hit, `${label} never reached a wall`);
      assert.ok(hit.normals.some((v) => v.x !== 0));
      assert.equal(hit.damage > 0, hit.speed > end.parcel.safeSpeed, label);
      assert.equal(hit.cracked, hit.speed > limit, label);
      const risk = hit.damage ? 'pack' : hit.cracked ? 'seal' : 'none';
      assert.equal(end.parcel.seal, hit.cracked ? 'cracked' : 'intact');
      for (const frame of trail.slice(1)) {
        assert.equal(frame.thrust, code === 'ArrowRight' ? 1 : -1);
        assert.ok(Math.abs(frame.bump.next - hit.speed) < 1e-6, `${label} forecast drifted`);
        assert.ok(frame.bump.speed >= Math.abs(frame.player.vx) - 1e-9);
        assert.equal(frame.bump.risk, risk, label);
        assert.equal(frame.bump.cracks, hit.cracked);
        assert.match(frame.status.en, hit.cracked ? /Seal at risk/ : /Seal intact/);
        assert.match(frame.status.zh, hit.cracked ? /火漆有危险/ : /火漆完好/);
      }
      if (!hit.cracked) {
        spared++;
        assert.equal(shown, null);
        continue;
      }
      cracked++;
      assert.ok(shown, `${label} cracked without a drawn warning`);
      assert.equal(shown.gauge.fill, hit.damage ? TONE.red : TONE.amber);
      assert.ok(shown.gauge.length >= Math.round((84 * limit) / 300));
      assert.ok(
        shown.lines.includes(
          `BUMP AHEAD AT ${Math.round(hit.speed)} CRACKS THE SEAL · SLOW UNDER ${limit}`,
        ),
        label,
      );
      const eased = slideIntoWall(n, code, true);
      assert.ok(eased.hit, `${label} never arrived when easing off`);
      assert.equal(eased.hit.cracked, false, `${label} cracked at ${eased.hit.speed}`);
      assert.ok(eased.hit.speed <= limit);
      assert.equal(eased.end.parcel.seal, 'intact');
      assert.equal(count(eased.h.sounds, 'crack'), 0);
      assert.ok(eased.trail.some((frame) => frame.pushed) && eased.trail.some((f) => !f.pushed));
    }
  assert.ok(cracked >= 40, `only ${cracked} of 60 full-thrust slides cracked the seal`);
  assert.equal(cracked + spared, 60);
  const calm = open(1);
  calm.g.update(1 / 60, input([], ['KeyX']));
  assert.equal(calm.g.getState().bump.risk, 'none');
  assert.equal(gaugeOf(calm.g).fill, TONE.sage);
  assert.equal(gaugeOf(calm.g).length, 0);
  const zh = open(1, { lang: 'zh' });
  zh.g.update(1 / 60, input([], ['KeyX']));
  advance(zh.g, 5.8, ['ArrowRight']);
  const warned = zh.g.getState();
  assert.equal(warned.bump.cracks, true);
  assert.ok(warned.bump.wait <= 1.5);
  assert.ok(
    linesOf(zh.g).includes(
      `前方碰撞速度${Math.round(warned.bump.next)}会震裂火漆 · 先减到${warned.parcel.sealSpeed}以下`,
    ),
  );
  assert.match(COURIER_ROOMS[0].tip[0], /ease off before walls/);
  assert.match(COURIER_ROOMS[0].tip[1], /松开推进/);
});

test('in free flight on every chamber the gauge warned before each cracking contact and a seal-safe gauge never preceded one', () => {
  const checked = { cracks: 0, gentle: 0, frames: 0 };
  for (const level of LEVELS)
    for (const seed of [1, 2, 3]) {
      const { g } = open(level),
        rng = seeded(seed * 211 + level),
        trail = [];
      g.update(1 / 60, input([], ['KeyX']));
      let held = [];
      for (let f = 0; f < 60 * 20; f++) {
        if (f % 12 === 0) held = [['ArrowLeft'], ['ArrowRight'], []][Math.floor(rng() * 3)];
        const before = g.getState(),
          axis = Number(held.includes('ArrowRight')) - Number(held.includes('ArrowLeft'));
        if (before.phase !== 'playing' || before.mode === 'clear') break;
        trail.push({ before, axis });
        g.update(1 / 60, input(held, rng() < 0.03 ? ['Space'] : []));
        const after = g.getState(),
          last = before.impacts.at(-1)?.time ?? -1,
          hit = after.impacts.find((i) => i.time > last);
        if (!hit || before.parcel.status !== 'carried' || before.parcel.seal !== 'intact') continue;
        for (let j = trail.length - 1; j >= 0; j--) {
          const frame = trail[j];
          if (
            hit.time - frame.before.time > BUMP_LOOK ||
            frame.axis !== frame.before.thrust ||
            frame.before.flips !== after.flips ||
            frame.before.mode !== 'flying' ||
            frame.before.parcel.status !== 'carried' ||
            (frame.before.impacts.at(-1)?.time ?? -1) !== last
          )
            break;
          const note = `chamber ${level} seed ${seed} at ${hit.time}`;
          assert.equal(frame.before.bump.cracks, hit.cracked, note);
          if (hit.cracked) assert.notEqual(frame.before.bump.risk, 'none', note);
          if (frame.before.bump.risk === 'none') assert.equal(hit.cracked, false, note);
          assert.ok(frame.before.bump.speed >= hit.speed - 1e-6, note);
          checked.frames++;
          if (j === trail.length - 1) checked[hit.cracked ? 'cracks' : 'gentle']++;
        }
      }
    }
  assert.ok(checked.cracks >= 30, `only ${checked.cracks} cracking contacts were checked`);
  assert.ok(checked.gentle >= 30, `only ${checked.gentle} gentle contacts were checked`);
  assert.ok(checked.frames >= 400);
});
