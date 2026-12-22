import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/meteor-drift.js';
import { LEVELS, LEVEL_COUNT } from '../src/games/meteor-drift-levels.js';
import { HULL_RADIUS, MAGAZINE, SHOT_LIFE } from '../src/games/meteor-drift-step.js';
import {
  MINE_KEY,
  MINE_RADIUS,
  MINE_EJECT,
  MINE_ARM,
  MINE_FUSE,
  MINE_TRIGGER,
  ROUNDS_PER_HIT,
  NOTE_SECONDS,
  mineReach,
  minePower,
} from '../src/games/meteor-drift-mine.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const CJK = /[一-鿿]/;
const OWN_CUES = ['thrum', 'jettison', 'armed', 'tick', 'blast', 'refuse', 'reload', 'hull'];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SECTORS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const GRAVITY = LEVELS.findIndex((l) => l.wells.length) + 1;
const BASE_MASS = 12;
const ROUND_MASS = 0.02;
const FULL_HITS = minePower(MAGAZINE);
const FULL_REACH = mineReach(MAGAZINE);
const BULLET_SPEED = 350;
const PINNED = {
  counts: { score: 1840, shotsFired: 59, rocks: 13, ammo: 9, reserve: 48, hull: 3, lives: 2 },
  x: 40.05320293533907,
  y: 280.3397556901816,
};

function open(level = 1, { seed = 1, lang = 'en', launch = true } = {}) {
  const h = harness({ seed, lang });
  h.env.progress = { unlocked: () => level, unlock() {} };
  const g = createGame(h.env);
  if (level > 1 && launch) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
const wrapDelta = (v, span) => ((((v + span / 2) % span) + span) % span) - span / 2;
const gapOf = (a, b) => Math.hypot(wrapDelta(a.x - b.x, 480), wrapDelta(a.y - b.y, 320));
const turnTo = (angle, from) => wrapDelta(angle - from, Math.PI * 2);
const onboard = (s) => BASE_MASS + (s.ammo + s.reserve) * ROUND_MASS;
const count = (list, name) => list.filter((x) => x === name).length;
function run(g, frames, make = () => input()) {
  for (let i = 0; i < frames; i++) g.update(1 / 60, make(i));
  return g.getState();
}
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}
function forecast(now) {
  const { ship, rocks } = now,
    dx = -Math.cos(ship.angle),
    dy = -Math.sin(ship.angle),
    mine = {
      x: ship.x + dx * 18,
      y: ship.y + dy * 18,
      vx: ship.vx + dx * MINE_EJECT,
      vy: ship.vy + dy * MINE_EJECT,
    };
  for (let t = 0; t <= MINE_FUSE - 0.5; t += 1 / 60) {
    const at = (b) => ({ x: b.x + b.vx * t, y: b.y + b.vy * t }),
      charge = at(mine),
      hull = at(ship),
      moved = rocks.map((r) => ({ ...at(r), radius: r.radius, birth: r.birth - t }));
    for (let i = 0; i < moved.length; i++) {
      if (gapOf(moved[i], hull) < moved[i].radius + HULL_RADIUS + 6) return null;
      for (let j = i + 1; j < moved.length; j++)
        if (gapOf(moved[i], moved[j]) < moved[i].radius + moved[j].radius + 6) return null;
    }
    if (t < MINE_ARM) continue;
    if (moved.some((r) => r.birth <= 0 && gapOf(r, charge) <= r.radius + MINE_TRIGGER))
      return { t, clear: gapOf(charge, hull) - mineReach(now.ammo) - HULL_RADIUS };
  }
  return null;
}
function layMine(g, limit = 60 * 90) {
  for (let n = 0; n < limit; n++) {
    const now = g.getState(),
      plan = n > 10 ? forecast(now) : null;
    if (plan && plan.t >= 2 && plan.clear > 8) {
      g.update(1 / 60, input([], [MINE_KEY]));
      return { plan, frame: n };
    }
    g.update(1 / 60, input(n < 6 ? ['ArrowRight'] : []));
  }
  return null;
}
function untilBlast(g, limit = 60 * 12, make = () => input()) {
  let before = g.getState();
  for (let frames = 1; frames <= limit; frames++) {
    g.update(1 / 60, make(frames));
    const state = g.getState();
    if (state.mineBlasts > before.mineBlasts) return { state, before, frames };
    before = state;
  }
  return null;
}
function parkMine(g) {
  run(g, 80);
  run(g, 16, () => input(['ArrowUp']));
  g.update(1 / 60, input(['ArrowDown'], [MINE_KEY]));
}
function interceptTime({ dx, dy, vx, vy }) {
  const a = vx * vx + vy * vy - BULLET_SPEED ** 2,
    b = 2 * (dx * vx + dy * vy),
    c = dx * dx + dy * dy,
    disc = b * b - 4 * a * c;
  if (disc < 0) return NaN;
  const roots = [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)];
  return roots.filter((t) => t > 0).sort((p, q) => p - q)[0];
}
function gunner(now) {
  const ship = now.ship,
    speed = Math.hypot(ship.vx, ship.vy);
  let target = null;
  for (const r of now.rocks) {
    const rel = {
        dx: wrapDelta(r.x - ship.x, 480),
        dy: wrapDelta(r.y - ship.y, 320),
        vx: r.vx - ship.vx,
        vy: r.vy - ship.vy,
      },
      dist = Math.hypot(rel.dx, rel.dy),
      t = interceptTime(rel);
    if (r.fuse !== undefined || !(t > 0) || t > SHOT_LIFE || (target && dist >= target.dist))
      continue;
    target = {
      dist,
      radius: r.radius,
      angle: Math.atan2(rel.dy + rel.vy * t, rel.dx + rel.vx * t),
    };
  }
  const keys = [];
  if (speed > 10) keys.push('ArrowDown');
  if (!target) return keys;
  const error = turnTo(target.angle, ship.angle),
    desired = Math.max(-3.4, Math.min(3.4, 5 * error));
  if (!keys.length && ship.omega < desired - 0.25) keys.push('ArrowRight');
  else if (!keys.length && ship.omega > desired + 0.25) keys.push('ArrowLeft');
  if (Math.abs(error) < Math.atan2(target.radius + 2, target.dist) * 0.7 && now.ammo > 0)
    keys.push('Space');
  return keys;
}
function textCanvas() {
  const ctx = mockContext(),
    drawn = [],
    arcs = [],
    moves = [];
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    drawn.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  ctx.arc = (x, y, r) => arcs.push({ x, y, r, width: ctx.lineWidth });
  ctx.translate = (x, y) => moves.push({ x, y });
  return { ctx, drawn, arcs, moves };
}
const widthOf = (text, size) =>
  [...text].reduce((sum, ch) => sum + (/[^\x00-\x7f]/.test(ch) ? size : size * 0.62), 0);
function assertReadable(drawn, lang, label) {
  for (const { text, x, y, size, align } of drawn) {
    const w = widthOf(text, size),
      left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    assert.ok(left >= 0 && left + w <= 480, `${label}: "${text}" spans ${left}..${left + w}`);
    assert.ok(y >= 0 && y + size <= 320, `${label}: "${text}" at y ${y}`);
    assert.ok(size >= 9, `${label}: "${text}" is ${size}px`);
    assert.ok(!/undefined|NaN|\[object/.test(text), `${label}: "${text}"`);
    if (lang === 'en') assert.doesNotMatch(text, CJK, `${label}: "${text}"`);
    else assert.doesNotMatch(text.replace(/Shift/g, ''), /[A-Za-z]{3,}/, `${label}: "${text}"`);
  }
}
function texts(g, lang, label) {
  const { ctx, drawn, arcs, moves } = textCanvas();
  g.draw(ctx);
  assertReadable(drawn, lang, label);
  return { lines: drawn.map((d) => d.text), arcs, moves };
}

test('the signature, the voice and the control are declared in both languages', () => {
  const { signature, audio } = meta;
  assert.equal(signature.name.en, 'Magazine mine');
  assert.equal(signature.name.zh, '弹匣水雷');
  assert.ok(signature.description.en.length >= 60 && signature.description.en.length <= 140);
  assert.match(signature.description.en, /\bE\b.*magazine.*mine/i);
  assert.match(signature.description.en, /rounds/);
  assert.match(signature.description.en, /reload/);
  assert.ok(CJK.test(signature.description.zh) && /E/.test(signature.description.zh));
  assert.match(signature.description.zh, /装填/);
  assert.notEqual(signature.description.en, signature.description.zh);
  assert.equal(audio.wave, 'sawtooth');
  assert.equal(audio.pitch, 0.6);
  assert.deepEqual(voiceProblems(audio), []);
  for (const name of OWN_CUES) {
    assert.ok(Object.hasOwn(audio.cues, name), `cue ${name}`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, name), `${name} is the game's own`);
  }
  assert.equal(MINE_KEY, 'KeyE');
  const button = meta.touchControls.find((c) => c.code === MINE_KEY);
  assert.ok(button && button.label.en && CJK.test(button.label.zh));
  assert.ok(button.label.en.length <= 6 && button.label.zh.length <= 4);
  for (const { code } of meta.touchControls) {
    assert.match(
      code,
      /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/,
    );
    assert.ok(!['Escape', 'KeyP', 'KeyR'].includes(code));
  }
  assert.equal(new Set(meta.touchControls.map((c) => c.code)).size, meta.touchControls.length);
  const key = meta.keys.find((k) => /mine/i.test(k.label.en));
  assert.ok(key && key.keys === 'E' && CJK.test(key.label.zh));
  assert.match(meta.description.en, /E jettisons the loaded magazine/);
  assert.match(meta.description.zh, /E 把当前弹匣抛作感应水雷/);
});

test('E jettisons the loaded magazine with recoil, a lighter ship and the forced reload', () => {
  const { g, h } = open(1);
  run(g, 30, () => input(['ArrowUp', 'ArrowRight']));
  run(g, 5);
  const before = g.getState();
  assert.equal(before.mine, null);
  assert.equal(before.ammo, MAGAZINE);
  assert.match(before.status.en, new RegExp(`Mine ×${FULL_HITS}$`));
  assert.match(before.status.zh, new RegExp(`水雷 ×${FULL_HITS}$`));
  g.update(1 / 60, input([], [MINE_KEY]));
  const after = g.getState(),
    mine = after.mine,
    heading = { x: Math.cos(before.ship.angle), y: Math.sin(before.ship.angle) };
  assert.ok(mine, 'the magazine is out');
  assert.equal(mine.rounds, MAGAZINE);
  assert.equal(mine.hits, FULL_HITS);
  assert.equal(mine.reach, FULL_REACH);
  assert.ok(Math.abs(mine.mass - MAGAZINE * ROUND_MASS) < 1e-12);
  assert.ok(mine.arm > MINE_ARM - 0.02 && mine.arm < MINE_ARM);
  assert.equal(after.ammo, 0);
  assert.equal(after.reserve, before.reserve);
  assert.ok(after.reload > 1.5, 'the forced reload has begun');
  assert.equal(after.shotsFired, 0);
  assert.equal(after.minesDropped, 1);
  assert.ok(Math.abs(after.ship.mass - (before.ship.mass - mine.mass)) < 1e-12);
  assert.ok(Math.abs(after.ship.mass - onboard(after)) < 1e-9);
  for (const axis of ['vx', 'vy']) {
    const was = before.ship.mass * before.ship[axis],
      now = after.ship.mass * after.ship[axis] + mine.mass * mine[axis];
    assert.ok(Math.abs(was - now) < 1e-9, `momentum ${axis}: ${was} -> ${now}`);
  }
  assert.ok(Math.abs(mine.vx - (before.ship.vx - heading.x * MINE_EJECT)) < 1e-9);
  assert.ok(Math.abs(mine.vy - (before.ship.vy - heading.y * MINE_EJECT)) < 1e-9);
  const kick =
    (after.ship.vx - before.ship.vx) * heading.x + (after.ship.vy - before.ship.vy) * heading.y;
  assert.ok(Math.abs(kick - (MINE_EJECT * mine.mass) / after.ship.mass) < 1e-9, 'recoil forward');
  assert.ok(count(h.sounds, 'jettison') === 1 && !h.sounds.includes('shoot'));
  assert.match(after.status.en, /Mine arming$/);
  assert.match(after.status.zh, /水雷待发$/);
  const loaded = run(g, Math.ceil(MINE_ARM * 60) + 6);
  assert.equal(loaded.ammo, Math.min(MAGAZINE, before.reserve));
  assert.equal(loaded.reserve, before.reserve - loaded.ammo);
  assert.equal(loaded.reload, 0);
  assert.ok(Math.abs(loaded.ship.mass - after.ship.mass) < 1e-12, 'a reload moves no mass');
  assert.equal(count(h.sounds, 'reload'), 1);
  assert.equal(count(h.sounds, 'armed'), 1);
  if (loaded.mine) {
    assert.equal(loaded.mine.arm, 0);
    assert.match(loaded.status.en, /Mine live$/);
    assert.match(loaded.status.zh, /水雷已激活$/);
  }
});

test('a laid mine bursts when a rock reaches its trigger ring and pays for a whole magazine', () => {
  for (const seed of SEEDS) {
    const { g, h } = open(1, { seed }),
      laid = layMine(g);
    assert.ok(laid, `seed ${seed}: a drifting rock offers a lane within ninety seconds`);
    const result = untilBlast(g),
      idle = run(open(1, { seed }).g, laid.frame + 1 + result.frames);
    assert.ok(result, `seed ${seed}: the mine burst`);
    const { state, before, frames } = result,
      mine = before.mine;
    assert.ok(Math.abs(frames / 60 - laid.plan.t) < 0.1, `seed ${seed}: burst at ${frames / 60}s`);
    assert.ok(mine.fuse > 0.4, 'the rock set it off, not the timer');
    assert.equal(mine.arm, 0);
    assert.ok(mine.pace <= 0.26, `seed ${seed}: ticking is fastest at the trigger (${mine.pace})`);
    assert.ok(
      before.rocks.some((r) => gapOf(r, mine) - r.radius - MINE_TRIGGER < 3),
      'a rock was at the trigger ring',
    );
    assert.equal(state.mine, null);
    assert.ok(state.blast.hits >= 1 && state.blast.hits <= FULL_HITS);
    assert.equal(state.blast.reach, FULL_REACH);
    assert.ok(state.score >= 40 && state.score > idle.score, `seed ${seed}: the blast scored`);
    assert.equal(idle.score, 0);
    assert.equal(state.shotsFired, 0);
    assert.equal(state.hull, 3, `seed ${seed}: the ship was outside the ring`);
    assert.ok(gapOf(state.ship, state.blast) >= FULL_REACH + HULL_RADIUS);
    assert.equal(idle.ammo + idle.reserve, LEVELS[0].ammo);
    assert.equal(state.ammo + state.reserve, LEVELS[0].ammo - MAGAZINE);
    assert.ok(
      MAGAZINE / state.blast.hits > LEVELS[0].ammo / LEVELS[0].hits,
      'a mine spends more rounds per hit than the sector supplies for aimed fire',
    );
    const bodies = (s) => [s.ship, ...s.rocks, ...s.particles.filter((p) => p.mass > 0)],
      total = (list, value) => list.reduce((sum, b) => sum + value(b), 0),
      spin = (r) => (r.inertia ?? 0.5 * r.mass * r.radius ** 2) * (r.spin ?? 0) ** 2,
      energy = (list) => total(list, (b) => 0.5 * b.mass * (b.vx ** 2 + b.vy ** 2)),
      was = [...bodies(before), mine],
      now = bodies(state),
      debris = state.particles.filter((p) => p.kind === 'mine');
    assert.ok(Math.abs(total(debris, (p) => p.mass) - mine.mass) < 1e-12, 'debris keeps the mass');
    for (const axis of ['vx', 'vy']) {
      const momentum = (list) => total(list, (b) => b.mass * b[axis]);
      assert.ok(Math.abs(momentum(debris) - mine.mass * mine[axis]) < 1e-9, `debris ${axis}`);
      assert.ok(Math.abs(momentum(now) - momentum(was)) < 1e-6, `seed ${seed}: momentum ${axis}`);
    }
    assert.ok(Math.abs(total(now, (b) => b.mass) - total(was, (b) => b.mass)) < 1e-9, 'mass');
    assert.ok(
      energy(now) + 0.5 * total(state.rocks, spin) <=
        energy(was) +
          0.5 * total(before.rocks, spin) +
          mine.rounds * 2400 +
          0.5 * mine.mass * 70 ** 2 +
          1e-6,
      `seed ${seed}: the blast adds no more energy than its charge holds`,
    );
    assert.equal(count(h.sounds, 'blast'), 1);
    assert.ok(h.sounds.includes('armed'));
    if (frames / 60 > MINE_ARM + 1) assert.ok(count(h.sounds, 'tick') >= 2);
    assert.ok(!h.sounds.includes('hull') && !h.sounds.includes('shoot'));
  }
});

test('the blast scales with the rounds left: a nearly empty magazine is a cheap, weak mine', () => {
  assert.equal(FULL_HITS, MAGAZINE / ROUNDS_PER_HIT);
  assert.deepEqual(
    [1, 4, 6, 8, 12, 23, 24].map(minePower),
    [1, 1, 1, 2, 3, 5, 6],
    'one hit for every four rounds, never less than one',
  );
  assert.ok(mineReach(6) < mineReach(12) && mineReach(12) < mineReach(24));
  for (const seed of [1, 2, 3, 4]) {
    const { g } = open(1, { seed });
    let now = g.getState();
    for (let n = 0; n < 600 && now.ammo > 6; n++) now = run(g, 1, () => input(['Space']));
    assert.equal(now.ammo, 6);
    assert.equal(now.reload, 0);
    assert.match(now.status.en, /Mine ×1$/);
    const supply = now.ammo + now.reserve;
    g.update(1 / 60, input([], [MINE_KEY]));
    const dropped = g.getState();
    assert.equal(dropped.mine.rounds, 6);
    assert.equal(dropped.mine.hits, 1);
    assert.equal(dropped.mine.reach, mineReach(6));
    assert.ok(dropped.mine.reach < FULL_REACH * 0.6);
    assert.equal(dropped.ammo + dropped.reserve, supply - 6, 'only six rounds were spent');
    const { state } = untilBlast(g);
    assert.equal(state.blast.reach, mineReach(6));
    assert.ok(state.blast.hits <= 1, 'a weak mine cracks one rock at most');
  }
});

test('a parked mine hurts a ship whose hull ring is inside the blast ring', () => {
  for (const seed of SEEDS) {
    const { g, h } = open(1, { seed });
    parkMine(g);
    const dropped = g.getState();
    assert.ok(Math.hypot(dropped.mine.vx, dropped.mine.vy) < 3, 'dropped at eject speed, it stays');
    const { state, before } = untilBlast(g, 60 * 12, () => input(['ArrowDown']));
    assert.equal(before.invulnerable, 0, 'the opening shield is over');
    assert.ok(gapOf(state.ship, state.blast) < state.blast.reach + HULL_RADIUS);
    assert.equal(before.hull, 3);
    assert.equal(state.hull, 2, `seed ${seed}: the blast cost a hull point`);
    assert.equal(state.lives, 3);
    assert.ok(state.invulnerable > 1);
    assert.equal(count(h.sounds, 'hull'), 1);
    assert.ok(h.sounds.includes('thrum'));
    const later = run(g, 30);
    assert.equal(later.hull, 2, 'one blast, one hull point');
  }
});

test('a pilot who drops a mine and sits still is clear of its ring when it arms and times out', () => {
  let checked = 0,
    timeouts = 0;
  for (const seed of SEEDS)
    for (const turn of [0, 8, 16, 24, 32, 40, 48, 56]) {
      const { g } = open(1, { seed });
      run(g, turn, () => input(['ArrowRight']));
      run(g, 60, () => input(['ArrowDown']));
      g.update(1 / 60, input([], [MINE_KEY]));
      const { state, before } = untilBlast(g);
      if (Math.hypot(before.ship.vx, before.ship.vy) > 3) continue;
      checked++;
      if (before.mine.fuse < 0.02) timeouts++;
      assert.ok(
        gapOf(state.ship, state.blast) >= state.blast.reach + HULL_RADIUS,
        `seed ${seed} turn ${turn}: the resting ship was inside its own blast`,
      );
      assert.equal(state.hull, 3);
    }
  assert.ok(checked >= 40, `${checked} undisturbed drops checked`);
  assert.ok(timeouts >= 20, `${timeouts} of them ran to the timeout`);
  assert.ok(18 + MINE_EJECT * MINE_ARM > FULL_REACH + HULL_RADIUS, 'clear when it arms');
  assert.ok(320 - 18 - MINE_EJECT * MINE_FUSE > FULL_REACH + HULL_RADIUS + 10, 'clear on the wrap');
});

test('refusals cost nothing: a mine already out, a reload in progress, an empty magazine', () => {
  const { g, h } = open(1);
  run(g, 20);
  g.update(1 / 60, input([], [MINE_KEY]));
  const first = g.getState();
  g.update(1 / 60, input([], [MINE_KEY]));
  let now = g.getState();
  assert.equal(now.minesDropped, 1);
  assert.equal(now.mine.rounds, first.mine.rounds);
  assert.equal(now.mineNote.reason, 'out');
  assert.equal(now.ammo + now.reserve, first.ammo + first.reserve);
  assert.equal(now.ship.mass, first.ship.mass);
  assert.equal(count(h.sounds, 'refuse'), 1);
  assert.ok(texts(g, 'en', 'refused: out').lines.includes('ONE MINE AT A TIME'));
  run(g, 40, () => input([], [MINE_KEY]));
  now = g.getState();
  assert.equal(now.minesDropped, 1, 'mashing never lays a second mine');
  assert.equal(count(h.sounds, 'refuse'), 1, 'the refusal is said once while its note shows');
  run(g, Math.ceil(NOTE_SECONDS * 60), () => input([MINE_KEY]));
  assert.equal(g.getState().mineNote, null, 'a held key is not a press');
  assert.equal(count(h.sounds, 'refuse'), 1);

  const reloading = open(1, { seed: 2 });
  now = reloading.g.getState();
  for (let n = 0; n < 600 && now.reload === 0; n++)
    now = run(reloading.g, 1, () => input(['Space']));
  assert.ok(now.reload > 0 && now.ammo === 4);
  assert.match(now.status.en, /Mine: reloading$/);
  assert.match(now.status.zh, /水雷：装填中$/);
  reloading.g.update(1 / 60, input([], [MINE_KEY]));
  const held = reloading.g.getState();
  assert.equal(held.mine, null);
  assert.equal(held.minesDropped, 0);
  assert.equal(held.mineNote.reason, 'reload');
  assert.equal(held.ammo, 4);
  assert.equal(held.reserve, now.reserve);
  assert.equal(held.ship.mass, now.ship.mass);
  assert.equal(count(reloading.h.sounds, 'refuse'), 1);
  assert.ok(!reloading.h.sounds.includes('jettison'));
  assert.ok(
    texts(reloading.g, 'en', 'refused: reload').lines.includes(
      'RELOADING: NO MAGAZINE TO JETTISON',
    ),
  );
  now = reloading.g.getState();
  for (let n = 0; n < 900 && now.ammo + now.reserve > 0; n++)
    now = run(reloading.g, 1, () => input(['Space']));
  assert.equal(now.phase, 'playing');
  assert.equal(now.ammo + now.reserve, 0);
  assert.match(now.status.en, /Mine: no magazine$/);
  assert.match(now.status.zh, /水雷：无弹匣$/);
  reloading.g.update(1 / 60, input([], [MINE_KEY]));
  const empty = reloading.g.getState();
  assert.equal(empty.mine, null);
  assert.equal(empty.mineNote.reason, 'empty');
  assert.equal(empty.minesDropped, 0);
  assert.equal(count(reloading.h.sounds, 'refuse'), 2);
  assert.ok(
    texts(reloading.g, 'en', 'refused: empty').lines.includes(
      'MAGAZINE EMPTY: NOTHING TO JETTISON',
    ),
  );
});

test('the status line keeps its promise: when it shows a mine strength, E lays that mine', () => {
  let promises = 0,
    denials = 0;
  for (const seed of [...SEEDS, 11, 12]) {
    const { g } = open(16, { seed }),
      rng = seeded(seed * 17);
    let held = [];
    for (let n = 0; n < 2400; n++) {
      const now = g.getState();
      if (now.phase !== 'playing' || now.level !== 16) break;
      if (n % 12 === 0)
        held = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].filter(
          () => rng() < 0.3,
        );
      const pointer =
          rng() < 0.2 ? { x: rng() * 480, y: rng() * 320, down: true, clicked: rng() < 0.5 } : {},
        pressed = [...(rng() < 0.3 ? ['Space'] : []), ...(rng() < 0.1 ? ['ShiftLeft'] : [])],
        ready = /Mine ×(\d+)$/.exec(now.status.en),
        attempt = rng() < 0.04;
      if (!attempt) {
        g.update(1 / 60, input(held, pressed, pointer));
        continue;
      }
      g.update(1 / 60, input(held, [...pressed, MINE_KEY], pointer));
      const after = g.getState();
      if (after.level !== now.level) continue;
      if (ready) {
        promises++;
        assert.equal(now.status.zh.endsWith(`水雷 ×${ready[1]}`), true);
        assert.equal(after.minesDropped, now.minesDropped + 1, `seed ${seed} frame ${n}`);
        assert.equal(after.mine.hits, Number(ready[1]));
        assert.equal(after.mine.rounds, now.ammo);
        assert.equal(after.shotsFired, now.shotsFired, 'the press fires nothing');
        assert.equal(after.ammo, 0);
      } else if (!/reloading$/.test(now.status.en)) {
        denials++;
        assert.equal(after.minesDropped, now.minesDropped, `seed ${seed} frame ${n}`);
        assert.ok(now.ammo + now.reserve - (after.ammo + after.reserve) <= 5, 'only shots cost');
      }
    }
  }
  assert.ok(promises >= 30, `${promises} promises checked`);
  assert.ok(denials >= 30, `${denials} denials checked`);
});

test('the touch button and a press that arrives with a canvas tap both lay the mine', () => {
  const codes = meta.touchControls.map((c) => c.code);
  assert.ok(codes.includes(MINE_KEY));
  assert.equal(meta.touchControls.find((c) => c.code === MINE_KEY).side, 'right');
  for (const [x, y] of [
    [20, 300],
    [460, 20],
    [240, 60],
    [240, 300],
    [60, 160],
  ]) {
    const { g } = open(1, { seed: 3 });
    run(g, 20, () => input(['ArrowRight']));
    const before = g.getState();
    g.update(1 / 60, input([], [MINE_KEY], { x, y, down: true, clicked: true }));
    const after = g.getState(),
      heading = { x: Math.cos(before.ship.angle), y: Math.sin(before.ship.angle) };
    assert.equal(after.mine.rounds, MAGAZINE, `tap at ${x},${y}`);
    assert.equal(after.shotsFired, 0, 'the tap cannot fire the magazine that just left');
    assert.ok(Math.abs(after.mine.vx + heading.x * MINE_EJECT) < 1e-9);
    assert.ok(Math.abs(after.mine.vy + heading.y * MINE_EJECT) < 1e-9);
    const loaded = run(g, 110, () => input([], [], { x, y, down: true }));
    assert.ok(loaded.shotsFired >= 1, 'the tap fires again once the reload is done');
  }
});

test('rounds fired by the pilot pass through the mine without setting it off', () => {
  let crossings = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { g } = open(2, { seed });
    run(g, 12);
    g.update(1 / 60, input([], [MINE_KEY]));
    let last = g.getState();
    for (let n = 0; n < 60 * 7 && last.mine; n++) {
      const { ship, mine } = last,
        aim = Math.atan2(wrapDelta(mine.y - ship.y, 320), wrapDelta(mine.x - ship.x, 480)),
        error = turnTo(aim, ship.angle),
        desired = Math.max(-3.4, Math.min(3.4, 5 * error)),
        keys = [
          ...(ship.omega < desired - 0.25 ? ['ArrowRight'] : []),
          ...(ship.omega > desired + 0.25 ? ['ArrowLeft'] : []),
          ...(Math.abs(error) < 0.05 ? ['Space'] : []),
        ];
      g.update(1 / 60, input(keys));
      const now = g.getState(),
        crossed = last.shots.some((shot) => gapOf(shot, mine) < 8),
        rockNear = last.rocks.some((r) => gapOf(r, mine) - r.radius - MINE_TRIGGER < 6);
      if (crossed && !rockNear && mine.fuse > 0.1) {
        crossings++;
        assert.ok(now.mine, `seed ${seed}: a round crossed the mine and it is still out`);
        assert.equal(now.mine.rounds, mine.rounds);
        assert.equal(now.mineBlasts, last.mineBlasts);
      }
      last = now;
    }
  }
  assert.ok(crossings >= 6, `${crossings} rounds were seen crossing a mine`);
});

test('a pilot who never presses E plays the game as it was before the mine', () => {
  const { g, h } = open(16, { seed: 3 });
  for (let n = 0; n < 60 * 14; n++) {
    const t = n / 60,
      keys = [
        ['Space', 'ArrowRight', 'ArrowUp'],
        ['Space'],
        ['Space', 'ArrowLeft'],
        ['ArrowLeft', 'ArrowDown'],
      ][Math.floor(t * 2) % 4];
    g.update(1 / 60, input(keys, Math.abs(t - 7) < 1e-9 ? ['ShiftLeft'] : []));
    const s = g.getState();
    assert.equal(s.mine, null);
    assert.equal(s.blast, null);
  }
  const end = g.getState();
  assert.equal(end.phase, 'playing');
  assert.equal(end.minesDropped, 0);
  assert.equal(end.mineBlasts, 0);
  assert.deepEqual(
    {
      score: end.score,
      shotsFired: end.shotsFired,
      rocks: end.rocks.length,
      ammo: end.ammo,
      reserve: end.reserve,
      hull: end.hull,
      lives: end.lives,
    },
    PINNED.counts,
  );
  assert.ok(Math.abs(end.ship.x - PINNED.x) < 1e-6, `ship x ${end.ship.x}`);
  assert.ok(Math.abs(end.ship.y - PINNED.y) < 1e-6, `ship y ${end.ship.y}`);
  assert.ok(Math.abs(end.ship.mass - onboard(end)) < 1e-9);
  for (const name of ['jettison', 'armed', 'tick', 'blast', 'refuse'])
    assert.ok(!h.sounds.includes(name));
});

test('a new sector, a new run and a lost run all start with no mine out', () => {
  let stillOut = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { g } = open(1, { seed });
    let dropped = false,
      last = g.getState();
    for (let n = 0; n < 60 * 240 && last.level === 1 && last.phase === 'playing'; n++) {
      const keys = gunner(last),
        lone = last.rocks.length === 1 && last.rocks[0].size === 1,
        drop = !dropped && lone && /Mine ×\d+$/.test(last.status.en);
      g.update(1 / 60, input(keys, drop ? [MINE_KEY] : []));
      dropped ||= drop;
      const now = g.getState();
      if (now.level === 2 && last.mine) stillOut++;
      last = now;
    }
    assert.equal(last.level, 2, `seed ${seed}: the gunner cleared the first sector`);
    assert.ok(dropped);
    assert.equal(last.mine, null, 'no mine follows the pilot into the next sector');
    assert.equal(last.mineNote, null);
    assert.equal(last.ammo, MAGAZINE);
    assert.equal(last.reserve, LEVELS[1].ammo - MAGAZINE);
    assert.equal(last.reload, 0);
    assert.ok(Math.abs(last.ship.mass - onboard(last)) < 1e-12);
    assert.match(last.status.en, new RegExp(`Mine ×${FULL_HITS}$`));
    assert.equal(last.minesDropped, 1);
    assert.ok(!texts(g, 'en', 'next sector').lines.some((line) => /^E: JETTISON/.test(line)));
  }
  assert.ok(stillOut >= 1, 'at least one sector ended while the mine was still out');
  const { g, h } = open(1, { seed: 4 });
  for (let n = 0; n < 60 * 200 && g.getState().phase === 'playing'; n++)
    g.update(1 / 60, input([], [MINE_KEY]));
  assert.equal(g.getState().phase, 'lost');
  const fresh = createGame(h.env).getState();
  assert.equal(fresh.mine, null);
  assert.equal(fresh.mineNote, null);
  assert.equal(fresh.blast, null);
  assert.equal(fresh.minesDropped, 0);
  assert.equal(fresh.mineBlasts, 0);
  assert.deepEqual(fresh.cues, []);
  assert.equal(fresh.ammo, MAGAZINE);
  assert.match(fresh.status.en, new RegExp(`Mine ×${FULL_HITS}$`));
});

test('gravity wells pull the mine like a rock and their cores bounce it', () => {
  const flat = open(1, { seed: 2 }).g;
  run(flat, 10);
  flat.update(1 / 60, input([], [MINE_KEY]));
  const straight = flat.getState().mine,
    later = run(flat, 60).mine;
  assert.ok(Math.abs(later.vx - straight.vx) < 1e-12 && Math.abs(later.vy - straight.vy) < 1e-12);
  let bounced = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const { g, h } = open(GRAVITY, { seed }),
      well = g.getState().wells[0],
      rim = well.core + MINE_RADIUS;
    for (let n = 0; n < 400; n++) {
      const { ship } = g.getState(),
        away = Math.atan2(wrapDelta(ship.y - well.y, 320), wrapDelta(ship.x - well.x, 480)),
        error = turnTo(away, ship.angle),
        desired = Math.max(-3.4, Math.min(3.4, 5 * error));
      if (Math.abs(error) < 0.03 && Math.abs(ship.omega) < 0.3) break;
      g.update(
        1 / 60,
        input(
          ship.omega < desired - 0.25
            ? ['ArrowRight']
            : ship.omega > desired + 0.25
              ? ['ArrowLeft']
              : [],
        ),
      );
    }
    g.update(1 / 60, input([], [MINE_KEY]));
    const start = g.getState().mine;
    let fastest = 0,
      touched = false,
      rebounded = false,
      previous = start,
      frames = 0;
    for (; frames < 60 * 12 && g.getState().mine; frames++) {
      const mine = g.getState().mine,
        dx = wrapDelta(well.x - mine.x, 480),
        dy = wrapDelta(well.y - mine.y, 320),
        dist = Math.hypot(dx, dy);
      assert.ok(dist >= rim - 0.5, `seed ${seed}: the mine is ${dist} from a core of ${rim}`);
      if (!touched && frames > 0)
        assert.ok(
          (mine.vx - previous.vx) * dx + (mine.vy - previous.vy) * dy > 0,
          `seed ${seed} frame ${frames}: the well pulls the mine toward its core`,
        );
      if (dist < rim + 2.5) touched = true;
      else if (touched && mine.vx * dx + mine.vy * dy < 0 && dist > rim + 8) rebounded = true;
      fastest = Math.max(fastest, Math.hypot(mine.vx, mine.vy));
      previous = mine;
      g.update(1 / 60, input());
    }
    assert.ok(fastest > MINE_EJECT * 1.5, `seed ${seed}: the fall added speed (${fastest})`);
    assert.equal(g.getState().mine, null, 'it still bursts within its fuse');
    assert.ok(frames / 60 <= MINE_FUSE + 0.1);
    assert.equal(count(h.sounds, 'blast'), 1);
    if (frames / 60 > 3) {
      assert.ok(touched && rebounded, `seed ${seed}: the core bounced the mine`);
      bounced++;
    }
  }
  assert.ok(bounced >= 1, 'at least one mine lived long enough to rebound');
});

function scripted(hz, level) {
  const { g } = open(level, { seed: 3 }),
    trace = [];
  for (let n = 0; n < hz * 24; n++) {
    const t = n / hz,
      keys = [['Space', 'ArrowRight', 'ArrowUp'], [], ['ArrowLeft'], ['ArrowLeft', 'ArrowDown']][
        Math.floor(t * 2) % 4
      ],
      drop = [2, 10, 14, 20.5].some((at) => Math.abs(t - at) < 1e-9);
    g.update(1 / hz, input(keys, drop ? [MINE_KEY] : []));
    if ((n + 1) % (hz / 2) === 0) trace.push(g.getState());
  }
  return trace;
}
test('30, 60 and 120 Hz lay, arm and burst the same mines', () => {
  for (const level of [5, 16, GRAVITY + 4]) {
    const [slow, mid, fast] = [30, 60, 120].map((hz) => scripted(hz, level));
    assert.equal(slow.length, 48);
    assert.ok(slow.at(-1).minesDropped >= 2, `sector ${level}: mines were laid`);
    assert.ok(slow.at(-1).mineBlasts >= 1, `sector ${level}: a mine burst`);
    slow.forEach((a, i) => {
      for (const b of [mid[i], fast[i]]) {
        const label = `sector ${level} step ${i}`;
        for (const key of [
          'score',
          'lives',
          'hull',
          'level',
          'shotsFired',
          'ammo',
          'reserve',
          'minesDropped',
          'mineBlasts',
        ])
          assert.equal(a[key], b[key], `${label}: ${key}`);
        assert.equal(a.rocks.length, b.rocks.length, label);
        assert.equal(Boolean(a.mine), Boolean(b.mine), label);
        assert.ok(Math.abs(a.ship.x - b.ship.x) < 1e-6, label);
        assert.ok(Math.abs(a.ship.y - b.ship.y) < 1e-6, label);
        if (a.mine) {
          assert.equal(a.mine.rounds, b.mine.rounds, label);
          assert.ok(Math.abs(a.mine.x - b.mine.x) < 1e-6, label);
          assert.ok(Math.abs(a.mine.y - b.mine.y) < 1e-6, label);
          assert.ok(Math.abs(a.mine.fuse - b.mine.fuse) < 1e-6, label);
        }
      }
    });
  }
});

test('the HUD, the hints and the rings draw and fit in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const zh = lang === 'zh',
      { g } = open(1, { lang, seed: 5 });
    let seen = texts(g, lang, `${lang} opening`);
    assert.ok(seen.lines.includes(zh ? `E 水雷 ×${FULL_HITS}` : `E MINE ×${FULL_HITS}`));
    assert.ok(
      seen.lines.includes(
        zh ? 'E：把弹匣抛出去当感应水雷' : 'E: JETTISON THE MAGAZINE AS A PROXIMITY MINE',
      ),
    );
    parkMine(g);
    seen = texts(g, lang, `${lang} arming`);
    const mine = g.getState().mine;
    assert.ok(seen.lines.includes(zh ? '水雷待发' : 'MINE ARMING'));
    assert.ok(seen.lines.some((line) => (zh ? /待发：/ : /^MINE ARMING: MOVE/).test(line)));
    assert.ok(!seen.lines.some((line) => /^E[:：]/.test(line)), 'the first hint is gone');
    for (const r of [MINE_TRIGGER, mine.reach])
      assert.ok(
        seen.arcs.some(
          (a) => a.r === r && Math.abs(a.x - mine.x) <= 0.5 && Math.abs(a.y - mine.y) <= 0.5,
        ),
        `${lang}: a ring of ${r} is drawn round the mine`,
      );
    run(g, Math.ceil(MINE_ARM * 60) + 2, () => input(['ArrowDown']));
    assert.equal(g.getState().mine.arm, 0);
    seen = texts(g, lang, `${lang} live`);
    assert.ok(
      seen.lines.some((line) => (zh ? /^水雷激活 \d\.\ds$/ : /^MINE LIVE \d\.\ds$/).test(line)),
    );
    assert.ok(seen.lines.some((line) => (zh ? /^已激活：/ : /^LIVE: BURSTS/).test(line)));
    assert.equal(seen.moves.length, 0, 'no shake before the blast');
    untilBlast(g, 60 * 12, () => input(['ArrowDown']));
    const burst = g.getState();
    seen = texts(g, lang, `${lang} blast`);
    assert.ok(burst.blast.life > 0);
    assert.equal(seen.moves.length, 1, 'the blast shakes the field');
    assert.ok(seen.arcs.some((a) => a.r === burst.blast.reach && a.x === burst.blast.x));
    assert.ok(
      seen.arcs.some((a) => a.width === 3),
      'the shock ring is drawn',
    );
    run(g, 40);
    assert.equal(g.getState().blast, null, 'the blast effect ends by itself');
    assert.equal(texts(g, lang, `${lang} after`).moves.length, 0);
    for (let n = 0; n < 400 && g.getState().reload > 0; n++) g.update(1 / 60, input());
    const reloaded = g.getState();
    assert.equal(reloaded.reserve, 0);
    assert.ok(reloaded.ammo > 0);
    texts(g, lang, `${lang} last magazine`);
    g.update(1 / 60, input([], [MINE_KEY]));
    seen = texts(g, lang, `${lang} second mine`);
    assert.ok(!seen.lines.some((line) => (zh ? /待发：/ : /^MINE ARMING: MOVE/).test(line)));
    const select = open(9, { lang, launch: false }).g;
    texts(select, lang, `${lang} select`);
  }
});

test('effects stop with the run: no shake or shock ring on the final frame', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = open(1, { lang, seed: 2 });
    let n = 0;
    for (; n < 60 * 200 && g.getState().phase === 'playing'; n++)
      g.update(1 / 60, input([], [MINE_KEY]));
    const end = g.getState();
    assert.equal(end.phase, 'lost');
    assert.equal(end.reason, 'ammo');
    assert.ok(end.blast, 'the run ended on the last blast');
    assert.equal(h.ends.length, 1);
    const seen = texts(g, lang, `${lang} final`);
    assert.equal(seen.moves.length, 0);
    assert.ok(!seen.arcs.some((a) => a.width === 3));
    const frozen = g.getState();
    run(g, 60, () => input(['ArrowUp'], [MINE_KEY]));
    assert.deepEqual(g.getState(), frozen);
    assert.equal(h.ends.length, 1);
  }
});

test('a greedy mine layer can never stall a sector or clear one without aiming', () => {
  for (const level of SECTORS) {
    const { g, h } = open(level, { seed: level });
    let now = g.getState(),
      frames = 0;
    for (; frames < 60 * 240 && now.phase === 'playing' && now.level === level; frames++) {
      g.update(1 / 60, input([], [MINE_KEY]));
      now = g.getState();
    }
    assert.ok(frames < 60 * 240, `sector ${level}: the run was still going after four minutes`);
    assert.equal(now.phase, 'lost', `sector ${level}: mines alone do not clear it`);
    assert.equal(h.ends.length, 1);
    assert.ok(
      now.minesDropped >= 2 && now.mineBlasts === now.minesDropped - Number(Boolean(now.mine)),
    );
  }
});

const BLIND = {
  mash: () => input(['ArrowUp'], ['Space', 'ShiftLeft', 'Enter', 'ArrowUp', MINE_KEY]),
  spin: (rng, frame) => input(['ArrowRight'], frame % 20 === 0 ? [MINE_KEY] : []),
  sweep: (rng, frame) =>
    input(
      ['Space', Math.floor(frame / 48) % 2 ? 'ArrowLeft' : 'ArrowRight', 'ArrowUp'],
      [...(frame % 40 === 0 ? ['ShiftLeft'] : []), ...(frame % 240 === 0 ? [MINE_KEY] : [])],
    ),
  random: (rng, frame, memory) => {
    if (frame % 12 === 0)
      memory.held = [
        ['ArrowLeft'],
        ['ArrowRight'],
        [],
        ['ArrowLeft', 'Space'],
        ['ArrowRight', 'Space'],
        ['Space'],
        ['ArrowUp'],
      ][Math.floor(rng() * 7)];
    const roll = rng();
    return input(
      memory.held,
      roll < 0.2 ? ['Space'] : roll < 0.25 ? ['ShiftLeft'] : roll < 0.3 ? [MINE_KEY] : [],
    );
  },
};
test('blind play with the mine key wins at most a quarter of any sector', () => {
  const seeds = [1, 2, 3, 4];
  for (const [name, policy] of Object.entries(BLIND)) {
    let total = 0;
    for (const level of SECTORS.filter((n) => n >= 3)) {
      let wins = 0;
      for (const seed of seeds) {
        const { g } = open(level, { seed }),
          rng = seeded(seed * 31 + level),
          memory = { held: [] };
        let now = g.getState();
        for (let frame = 0; frame < 60 * 60; frame++) {
          if (now.level > level || now.phase !== 'playing') break;
          g.update(1 / 60, policy(rng, frame, memory));
          now = g.getState();
        }
        if (now.level > level || now.phase === 'won') wins++;
      }
      assert.ok(wins / seeds.length <= 0.25, `${name} won ${wins} of sector ${level}`);
      total += wins;
    }
    assert.ok(total <= 4, `${name} won ${total} of ${30 * seeds.length} sectors`);
  }
});

test('every cue of the voice is emitted by play', () => {
  const heard = new Set();
  for (const seed of [1, 2, 3, 4]) {
    const { g, h } = open(1, { seed });
    parkMine(g);
    g.update(1 / 60, input([], [MINE_KEY]));
    untilBlast(g, 60 * 12, () => input(['ArrowDown']));
    run(g, 120);
    for (const name of h.sounds) heard.add(name);
  }
  for (const name of OWN_CUES) assert.ok(heard.has(name), `cue ${name} was emitted`);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `sound ${name} is declared`);
  const shooter = open(1, { seed: 6 });
  let now = shooter.g.getState();
  for (let n = 0; n < 60 * 120 && now.score === 0; n++)
    now = run(shooter.g, 1, () => input(gunner(now)));
  assert.ok(now.score > 0 && shooter.h.sounds.includes('hit'), 'the re-voiced hit still plays');
  assert.ok(Object.hasOwn(meta.audio.cues, 'hit'));
});

test('long seeded runs with the mine in use stay finite, bounded and end at most once', () => {
  let mines = 0;
  for (const [level, seed, lang] of [
    [1, 11, 'en'],
    [12, 12, 'zh'],
    [GRAVITY, 13, 'en'],
    [LEVEL_COUNT, 14, 'zh'],
  ]) {
    const { g, h } = open(level, { seed, lang }),
      rng = seeded(seed * 5),
      ctx = mockContext();
    let held = [],
      dropped = 0;
    for (let n = 0; n < 9000 && g.getState().phase === 'playing'; n++) {
      if (n % 10 === 0)
        held = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].filter(
          () => rng() < 0.3,
        );
      const pointer = rng() < 0.05 ? { x: rng() * 480, y: rng() * 320, down: true } : {},
        pressed = rng() < 0.03 ? [MINE_KEY] : rng() < 0.01 ? ['ShiftLeft'] : [];
      g.update(n % 3 ? 1 / 60 : 1 / 30, input(held, pressed, pointer));
      if (n % 60) continue;
      const s = g.getState();
      finiteDeep(s);
      assert.ok(s.rocks.length < 100 && s.shots.length < 40 && s.particles.length <= 120);
      assert.ok(s.exhaust.length <= 30);
      assert.deepEqual(s.cues, []);
      assert.ok(s.ammo >= 0 && s.reserve >= 0 && s.ammo <= MAGAZINE);
      assert.ok(Math.abs(s.ship.mass - onboard(s)) < 1e-9, `mass ${s.ship.mass} at frame ${n}`);
      assert.ok(s.mineBlasts <= s.minesDropped);
      if (s.mine) {
        assert.ok(s.mine.fuse > 0 && s.mine.fuse <= MINE_FUSE && s.mine.rounds >= 1);
        assert.ok(s.mine.x >= 0 && s.mine.x < 480 && s.mine.y >= 0 && s.mine.y < 320);
      }
      g.draw(ctx);
    }
    dropped = g.getState().minesDropped;
    assert.ok(dropped >= 1, `sector ${level}: the run used the mine`);
    mines += dropped;
    assert.ok(h.ends.length <= 1);
    const known = voiceSounds(meta.audio);
    for (const name of new Set(h.sounds)) assert.ok(known.includes(name), `sound ${name}`);
    JSON.stringify(g.getState());
    g.draw(ctx);
  }
  assert.ok(mines >= 8, `${mines} mines were laid across the runs`);
});
