import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta, BALL_SAVE_SECONDS } from '../src/games/pinball-pocket.js';
import {
  NUDGE_KEYS,
  NUDGE_UP,
  NUDGE_SIDE,
  NUDGE_COST,
  TILT_LIMIT,
  TILT_DANGER,
  TILT_DECAY,
  JOLT_SECONDS,
  NUDGE_NOTES,
} from '../src/games/pinball-pocket-nudge.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const CJK = /[一-鿿]/;
const OWN_CUES = ['bumper', 'target', 'ramp', 'jackpot', 'nudge', 'warning', 'tilt', 'refuse'];
const RATES = [30, 60, 120];
const GRAVITY = 230;
const FLIGHT_SECONDS = 2.5;
const REST_ANGLES = [0.31, Math.PI - 0.31];
const BOT_SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const PINNED = {
  30: { frames: 1749, score: 64525, bumperHits: 39, ramps: 1, x: 271.5463358516976 },
  60: { frames: 3614, score: 41975, bumperHits: 35, ramps: 0, x: 244.7058390842533 },
  120: { frames: 5772, score: 4000, bumperHits: 6, ramps: 1, x: 187.01046808267853 },
};

const count = (list, name) => list.filter((x) => x === name).length;
const onTable = (s) => s.phase === 'playing' && !s.ready && !s.launchLane;
const energy = (s) => (s.ball.vx ** 2 + s.ball.vy ** 2) / 2 - GRAVITY * s.ball.y;
const work = (s) => s.plungerWork + s.motorWork + s.bumperWork + s.searchWork + s.nudgeWork;
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;

function open({ lang = 'en', seed = 1 } = {}) {
  const h = harness({ lang, seed });
  return { g: createGame(h.env), h };
}
function tick(g, hz = 60, held = [], pressed = [], pointer = {}) {
  g.update(1 / hz, input(held, pressed, pointer));
  return g.getState();
}
function idle(g, ticks, hz = 60, held = []) {
  for (let n = 0; n < ticks; n++) g.update(1 / hz, input(held));
  return g.getState();
}
function inFlight(hz = 60, options = {}) {
  const game = open(options);
  tick(game.g, hz, [], ['Space']);
  idle(game.g, Math.round(FLIGHT_SECONDS * hz) - 1, hz);
  return game;
}
function flightPair(hz, held = [], pressed = ['ArrowUp'], pointer = {}) {
  const plain = inFlight(hz),
    shoved = inFlight(hz),
    before = plain.g.getState();
  return {
    before,
    plain: tick(plain.g, hz, held, [], pointer),
    shoved: tick(shoved.g, hz, held, pressed, pointer),
    game: shoved,
  };
}
function tilted(hz = 60, options = {}) {
  const game = inFlight(hz, options);
  for (let n = 0; n < 3; n++) tick(game.g, hz, [], ['ArrowUp']);
  return game;
}
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}
function recorder() {
  const ctx = mockContext(),
    log = { texts: [], shifts: [], rects: [] };
  ctx.fillText = (words) => log.texts.push(String(words));
  ctx.translate = (x, y) => log.shifts.push([x, y]);
  ctx.fillRect = (x, y, w, h) => log.rects.push([ctx.fillStyle, x, y, w, h]);
  return { ctx, log };
}
function drawn(g) {
  const { ctx, log } = recorder();
  g.draw(ctx);
  return log;
}
function flailKeys(random) {
  return [...(random() < 0.5 ? ['ArrowLeft'] : []), ...(random() < 0.5 ? ['ArrowRight'] : [])];
}
function playBot(seed, mode, { hz = 60, seconds = 600 } = {}) {
  const game = open(),
    random = seeded(seed);
  let held = [],
    slap = 0,
    slapKey = '',
    frame = 0;
  for (; frame < hz * seconds && game.g.getState().phase === 'playing'; frame++) {
    const s = game.g.getState();
    if (frame % (hz / 10) === 0) held = flailKeys(random);
    const pressed = s.ready ? ['Space'] : [],
      falling =
        onTable(s) && s.ball.y > 236 && s.ball.vy > 60 && Math.abs(s.ball.x - 240) < 22 && !slap;
    if (mode === 'lifeline' && falling && /Nudge ready/.test(s.status.en)) {
      pressed.push('ArrowUp');
      slap = hz / 6;
      slapKey = s.ball.x < 240 ? 'ArrowLeft' : 'ArrowRight';
    }
    if (mode === 'mash' && frame % (hz / 6) === 0) pressed.push('ArrowUp');
    game.g.update(1 / hz, input(slap > 0 ? [slapKey] : held, pressed));
    if (slap > 0) slap--;
  }
  return { ...game, state: game.g.getState(), frames: frame };
}
function runFlailUntil(seed, reached, limit = 60 * 300) {
  const game = open(),
    random = seeded(seed);
  let held = [];
  for (let frame = 0; frame < limit; frame++) {
    const s = game.g.getState();
    if (s.phase !== 'playing') break;
    if (reached(s)) return { ...game, held };
    if (frame % 6 === 0) held = flailKeys(random);
    game.g.update(1 / 60, input(held, s.ready ? ['Space'] : []));
  }
  return null;
}

test('Nudge and tilt: meta declares the signature, the voice, the key and the touch button', () => {
  assert.deepEqual(meta.signature.name, { en: 'Nudge and tilt', zh: '晃台与倾斜' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `english description is ${en.length} long`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && en !== zh);
  for (const fact of ['W', 'Up', `${NUDGE_COST}%`, `${TILT_DECAY}%`, `${TILT_LIMIT}%`, 'flippers'])
    assert.ok(en.includes(fact), `english description names ${fact}`);
  for (const fact of ['W', '↑', `${NUDGE_COST}%`, `${TILT_DECAY}%`, `${TILT_LIMIT}%`, '挡板'])
    assert.ok(zh.includes(fact), `chinese description names ${fact}`);
  assert.equal(meta.audio.wave, 'triangle');
  assert.equal(meta.audio.pitch, 1.4);
  assert.deepEqual(voiceProblems(meta.audio), []);
  const own = Object.keys(meta.audio.cues).filter((name) => !Object.hasOwn(SHARED_SOUNDS, name));
  assert.deepEqual([...own].sort(), [...OWN_CUES].sort());
  assert.ok(own.length >= 3 && own.length <= 8);
  for (const name of OWN_CUES) assert.ok(voiceSounds(meta.audio).includes(name));
  assert.deepEqual([...NUDGE_KEYS], ['ArrowUp', 'KeyW']);
  const key = meta.keys.find((k) => k.keys === 'W / ↑');
  assert.ok(key && /nudge/i.test(key.label.en) && /晃台/.test(key.label.zh));
  const button = meta.touchControls.find((c) => c.code === 'ArrowUp');
  assert.deepEqual(button.label, { en: 'Nudge', zh: '晃台' });
  for (const control of meta.touchControls) {
    assert.match(control.code, /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter)$/);
    assert.ok(!['Escape', 'KeyP', 'KeyR'].includes(control.code));
  }
  assert.ok(/tilt/i.test(meta.description.en) && /倾斜/.test(meta.description.zh));
});

test('Nudge and tilt: a new table starts level, silent and JSON-safe', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = open({ lang });
    const s = g.getState();
    assert.equal(s.tiltGauge, 0);
    assert.equal(s.tilted, false);
    assert.deepEqual([s.nudges, s.tilts, s.nudgeRefusals, s.nudgeWork], [0, 0, 0, 0]);
    assert.deepEqual(s.jolt, { x: 0, y: 0, life: 0 });
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    finiteDeep(s);
    assert.match(s.status.en, /Nudge needs a ball on the table/);
    assert.match(s.status.zh, /晃台需要台面上有球/);
    assert.deepEqual(h.sounds, []);
  }
});

test('Nudge and tilt: both keys shove the ball up by the same impulse at 30, 60 and 120 Hz', () => {
  for (const hz of RATES)
    for (const code of NUDGE_KEYS) {
      const { before, plain, shoved, game } = flightPair(hz, [], [code]);
      assert.ok(onTable(before), `ball is on the table at ${hz} Hz`);
      assert.ok(near(plain.ball.vx, before.ball.vx, 1e-9), 'the plain twin is in free flight');
      assert.ok(near(plain.ball.vy - before.ball.vy, GRAVITY / hz), 'only gravity acts on it');
      assert.ok(near(shoved.ball.vx, plain.ball.vx, 1e-9), `${code} adds no sideways speed`);
      assert.ok(near(shoved.ball.vy, plain.ball.vy - NUDGE_UP), `${code} shoves up`);
      assert.ok(near(shoved.ball.y, plain.ball.y - NUDGE_UP / hz, 0.01));
      assert.equal(shoved.nudges, 1);
      assert.equal(plain.nudges, 0);
      assert.equal(shoved.tiltGauge, NUDGE_COST);
      assert.equal(shoved.jolt.life, JOLT_SECONDS);
      assert.equal(count(game.h.sounds, 'nudge'), 1);
      assert.match(shoved.status.en, /Nudge ready · tilt 40%/);
      assert.match(shoved.status.zh, /可晃台 · 倾斜 40%/);
    }
});

test('Nudge and tilt: a held flipper key or a finger on the canvas picks the shove side', () => {
  const routes = [
    { held: ['ArrowLeft'], side: -1 },
    { held: ['KeyA'], side: -1 },
    { held: ['ArrowRight'], side: 1 },
    { held: ['KeyD'], side: 1 },
    { held: ['ArrowLeft', 'ArrowRight'], side: 0 },
    { held: [], pointer: { x: 100, y: 200, down: true }, side: -1 },
    { held: [], pointer: { x: 400, y: 200, down: true }, side: 1 },
    { held: ['ArrowRight'], pointer: { x: 100, y: 200, down: true }, side: 0 },
  ];
  for (const hz of RATES)
    for (const { held, pointer = {}, side } of routes) {
      const { plain, shoved } = flightPair(hz, held, ['ArrowUp'], pointer);
      assert.ok(near(shoved.ball.vx, plain.ball.vx + side * NUDGE_SIDE), `${held} ${side}`);
      assert.ok(near(shoved.ball.vy, plain.ball.vy - NUDGE_UP));
      assert.ok(near(shoved.ball.x, plain.ball.x + (side * NUDGE_SIDE) / hz, 0.01));
      assert.equal(shoved.jolt.x, side * 3);
      for (let k = 0; k < 2; k++)
        assert.ok(
          near(shoved.flippers[k].angle, plain.flippers[k].angle, 0.01),
          'the nudge does not work a flipper',
        );
    }
});

test('Nudge and tilt: only a fresh press nudges; held keys, other keys and canvas taps do not', () => {
  const { g } = inFlight();
  let s = idle(g, 20, 60, ['ArrowUp', 'KeyW']);
  assert.equal(s.nudges, 0, 'a held nudge key does not repeat');
  s = tick(g, 60, ['ArrowDown', 'KeyS'], ['ArrowDown', 'KeyS', 'KeyZ', 'KeyF', 'KeyJ', 'KeyK']);
  assert.equal(s.nudges, 0);
  s = tick(g, 60, [], [], { x: 240, y: 60, down: true, clicked: true });
  assert.equal(s.nudges, 0, 'a tap on the canvas only works the flippers');
  assert.equal(s.tiltGauge, 0);
  s = tick(g, 60, ['ArrowUp'], ['ArrowUp']);
  assert.equal(s.nudges, 1);
  s = idle(g, 10, 60, ['ArrowUp']);
  assert.equal(s.nudges, 1);
});

test('Nudge and tilt: the shove is logged as external work and the energy ledger balances', () => {
  for (const hz of RATES)
    for (const held of [[], ['ArrowLeft'], ['ArrowRight']]) {
      const { before, plain, shoved } = flightPair(hz, held),
        side = held.length ? (held[0] === 'ArrowLeft' ? -1 : 1) : 0,
        vx = before.ball.vx + side * NUDGE_SIDE,
        vy = before.ball.vy - NUDGE_UP,
        expected = (vx * vx + vy * vy - before.ball.vx ** 2 - before.ball.vy ** 2) / 2;
      assert.ok(near(shoved.nudgeWork, expected, 1e-6), `work at ${hz} Hz`);
      assert.equal(plain.nudgeWork, 0);
      const drift = (GRAVITY * GRAVITY) / hz;
      assert.ok(Math.abs(energy(shoved) - energy(before) - shoved.nudgeWork) < drift);
      assert.ok(Math.abs(energy(plain) - energy(before)) < drift);
    }
  for (const hz of [60, 120])
    for (const seed of [1, 2, 3, 4]) {
      const { g } = open(),
        random = seeded(seed);
      let held = [],
        nudged = 0,
        worst = -Infinity;
      for (let frame = 0; frame < hz * 120 && g.getState().phase === 'playing'; frame++) {
        const s = g.getState();
        if (frame % (hz / 10) === 0) held = flailKeys(random);
        const pressed = s.ready ? ['Space'] : [];
        if (onTable(s) && /Nudge ready/.test(s.status.en) && random() < 0.05)
          pressed.push('ArrowUp');
        g.update(1 / hz, input(held, pressed));
        const t = g.getState();
        if (!s.ready && !t.ready && t.phase === 'playing')
          worst = Math.max(worst, energy(t) - energy(s) - (work(t) - work(s)));
        nudged = t.nudges;
      }
      assert.ok(nudged >= 5, `seed ${seed} nudged ${nudged} times`);
      assert.ok(worst < 1000, `no tick gains unlogged energy (worst ${worst.toFixed(1)})`);
    }
});

test('Nudge and tilt: the gauge drains 10% a second at every tick rate', () => {
  for (const hz of RATES) {
    const { g } = inFlight(hz);
    tick(g, hz, [], ['ArrowUp']);
    const s = idle(g, hz, hz);
    assert.ok(onTable(s), 'the ball is still in play a second later');
    assert.ok(near(s.tiltGauge, NUDGE_COST - TILT_DECAY, 1e-6), `gauge at ${hz} Hz`);
    assert.match(s.status.en, /tilt 30%|tilt 29%/);
  }
  const { g } = inFlight();
  tick(g, 60, [], ['ArrowUp']);
  for (let n = 0; n < 60 * 5 && g.getState().phase === 'playing'; n++) tick(g);
  assert.equal(g.getState().tiltGauge, 0, 'it settles at zero and never goes negative');
});

test('Nudge and tilt: a second quick nudge warns, and the warning promises what the third does', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = inFlight(60, { lang });
    tick(g, 60, [], ['ArrowUp']);
    const s = tick(g, 60, [], ['ArrowUp']);
    assert.equal(s.tilted, false);
    assert.ok(s.tiltGauge >= TILT_DANGER);
    assert.equal(s.nudgeNote, 'danger');
    assert.deepEqual(h.sounds.slice(-2), ['nudge', 'warning']);
    assert.match(s.status[lang], lang === 'en' ? /the next nudge tilts/ : /再晃就倾斜/);
    assert.ok(drawn(g).texts.includes(NUDGE_NOTES.danger[lang]));
  }
  let checked = 0,
    safe = 0,
    tilts = 0;
  for (let wait = 1; wait <= 300; wait++) {
    const { g } = inFlight();
    tick(g, 60, [], ['ArrowUp']);
    tick(g, 60, [], ['ArrowUp']);
    const pre = idle(g, wait);
    if (!onTable(pre)) continue;
    const post = tick(g, 60, [], ['ArrowUp']);
    checked++;
    if (/Nudge ready/.test(pre.status.en)) {
      assert.equal(post.tilted, false, `ready after ${wait} ticks must not tilt`);
      assert.match(pre.status.zh, /可晃台/);
      assert.equal(post.nudges, 3);
      safe++;
    } else {
      assert.match(pre.status.en, /the next nudge tilts/);
      if (pre.tiltGauge > TILT_DANGER + TILT_DECAY / 60 + 1e-9) {
        assert.equal(post.tilted, true, `a warned nudge after ${wait} ticks tilts`);
        tilts++;
      }
    }
  }
  assert.ok(checked >= 270, `${checked} waits kept the ball in play`);
  assert.ok(safe >= 100 && tilts >= 100, `${safe} safe, ${tilts} tilting`);
});

test('Nudge and tilt: a third quick nudge tilts at every tick rate and kills the flippers', () => {
  for (const hz of RATES) {
    const { g, h } = tilted(hz);
    let s = g.getState();
    assert.equal(s.tilted, true);
    assert.equal(s.tilts, 1);
    assert.equal(s.nudges, 3);
    assert.equal(s.tiltGauge, TILT_LIMIT);
    assert.equal(s.saveTimer, 0);
    assert.equal(count(h.sounds, 'tilt'), 1);
    assert.equal(s.nudgeNote, 'tilt');
    assert.match(s.status.en, /TILT: flippers dead until the ball drains/);
    assert.match(s.status.zh, /已倾斜：此球落袋前挡板失效/);
    s = idle(g, Math.round(hz / 3), hz, ['ArrowLeft', 'ArrowRight']);
    if (s.tilted)
      for (let k = 0; k < 2; k++) assert.ok(near(s.flippers[k].angle, REST_ANGLES[k], 1e-9));
    const live = inFlight(hz);
    const raised = idle(live.g, Math.round(hz / 3), hz, ['ArrowLeft', 'ArrowRight']);
    assert.ok(raised.flippers[0].angle < 0 && raised.flippers[1].angle > Math.PI);
  }
  const { g } = inFlight();
  idle(g, 20, 60, ['ArrowLeft', 'ArrowRight']);
  for (let n = 0; n < 3; n++) tick(g, 60, ['ArrowLeft', 'ArrowRight'], ['ArrowUp']);
  const dropped = idle(g, 20, 60, ['ArrowLeft', 'ArrowRight']);
  assert.equal(dropped.tilted, true);
  for (let k = 0; k < 2; k++) assert.ok(near(dropped.flippers[k].angle, REST_ANGLES[k], 1e-9));
});

test('Nudge and tilt: a tilted table refuses nudges, scores nothing and always drains the ball', () => {
  let cases = 0,
    insideSave = 0,
    slowest = 0,
    refused = 0;
  for (const seed of [0, 1, 2, 3])
    for (let at = 50; at < 1250; at += 40) {
      const { g, h } = open(),
        random = seeded(seed);
      let held = [],
        mark = null,
        left = -1,
        deadPresses = 0;
      for (let frame = 0; frame < at + 60 * 40; frame++) {
        const s = g.getState();
        if (s.phase !== 'playing') break;
        if (seed && frame % 6 === 0) held = flailKeys(random);
        const pressed = s.ready ? ['Space'] : [];
        if (!mark && frame >= at && onTable(s)) pressed.push('ArrowUp');
        if (left < 0 && !s.ready && !s.launchLane) left = frame;
        if (s.ready) left = -1;
        if (mark && (frame - mark.frame) % 20 === 5) {
          pressed.push(deadPresses % 2 ? 'KeyW' : 'ArrowUp');
          deadPresses++;
        }
        g.update(1 / 60, input(held, pressed));
        const t = g.getState();
        if (!mark && t.tilted)
          mark = { frame, score: t.score, balls: t.balls, saves: t.saves, left, e: energy(t) };
        else if (mark && t.tilted) {
          assert.equal(t.score, mark.score, 'no score while tilted');
          assert.equal(t.nudges, s.nudges, 'no nudge while tilted');
          assert.equal(t.combo, 0);
          assert.equal(t.missionCount, 0);
          assert.ok(
            energy(t) - mark.e - (work(t) - work(s)) < 1000,
            'a dead table adds no unlogged energy',
          );
          mark.e = energy(t);
        } else if (mark) {
          cases++;
          slowest = Math.max(slowest, frame - mark.frame);
          assert.equal(t.balls, mark.balls - 1, 'the tilted ball is lost');
          assert.equal(t.saves, mark.saves, 'tilt voids the ball save');
          assert.equal(t.score, mark.score);
          assert.equal(t.tiltGauge, 0);
          assert.equal(t.nudgeNote, '');
          assert.equal(t.nudgeRefusals, deadPresses, 'every press on the dead table is refused');
          assert.equal(count(h.sounds, 'refuse'), deadPresses);
          refused += deadPresses;
          if (frame - mark.left < BALL_SAVE_SECONDS * 60) insideSave++;
          break;
        }
      }
      assert.ok(mark, `seed ${seed} tick ${at} reached a tilt`);
    }
  assert.equal(cases, 4 * 30);
  assert.ok(refused >= cases, `${refused} presses were refused on dead tables`);
  assert.ok(slowest < 60 * 30, `slowest tilted drain took ${slowest} ticks`);
  assert.ok(insideSave >= 20, `${insideSave} tilts would have been saved without the tilt`);
});

test('Nudge and tilt: tilt wipes the combo and mission count but one nudge keeps them', () => {
  const building = (s) => onTable(s) && s.combo > 0 && s.missionCount > 0 && s.saveTimer > 1;
  for (let seed = 1; seed <= 12; seed++) {
    const one = runFlailUntil(seed, building);
    assert.ok(one, `seed ${seed} builds a combo during the ball save`);
    const before = one.g.getState(),
      after = tick(one.g, 60, one.held, ['ArrowUp']);
    assert.ok(after.combo >= before.combo && after.missionCount >= before.missionCount);
    assert.ok(after.saveTimer > 0, 'a single nudge keeps the ball save');
    assert.equal(after.tilted, false);
    const three = runFlailUntil(seed, building);
    let s = three.g.getState();
    for (let n = 0; n < 3; n++) s = tick(three.g, 60, three.held, ['ArrowUp']);
    assert.equal(s.tilted, true);
    assert.deepEqual([s.combo, s.comboTimer, s.missionCount, s.saveTimer], [0, 0, 0, 0]);
    assert.equal(s.mission, before.mission, 'the mission itself stays');
    assert.equal(s.missionsDone, before.missionsDone);
  }
});

test('Nudge and tilt: a lit jackpot survives a tilt while its timer keeps running', () => {
  let seen = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const game = runFlailUntil(seed, (s) => onTable(s) && s.jackpotLit && s.jackpotTimer > 20);
    if (!game) continue;
    seen++;
    let s = game.g.getState();
    const { jackpots, ramps, jackpotTimer } = s;
    for (let n = 0; n < 3; n++) s = tick(game.g, 60, [], ['ArrowUp']);
    assert.equal(s.tilted, true);
    assert.equal(s.jackpotLit, true);
    let ticks = 0;
    while (s.tilted && ticks < 60 * 30) {
      s = tick(game.g, 60, [], ['ArrowUp']);
      ticks++;
      assert.equal(s.jackpots, jackpots);
      assert.equal(s.ramps, ramps);
    }
    assert.equal(s.tilted, false);
    assert.equal(s.jackpotLit, s.jackpotTimer > 0);
    assert.ok(s.jackpotTimer < jackpotTimer);
  }
  assert.ok(seen >= 10, `${seen} seeds lit a jackpot`);
});

test('Nudge and tilt: no ball on the table means a refusal with a cue and no other change', () => {
  for (const lang of ['en', 'zh']) {
    const waiting = open({ lang }),
      twin = open({ lang });
    const refused = tick(waiting.g, 60, ['ArrowLeft'], ['ArrowUp']),
      plain = tick(twin.g, 60, ['ArrowLeft']);
    assert.equal(refused.nudgeNote, 'noBall');
    assert.equal(refused.nudgeRefusals, 1);
    assert.deepEqual(waiting.h.sounds, ['refuse']);
    assert.ok(drawn(waiting.g).texts.includes(NUDGE_NOTES.noBall[lang]));
    const strip = ({ nudgeNote, nudgeNoteTime, nudgeRefusals, ...rest }) => rest;
    assert.deepEqual(strip(refused), strip(plain));
    assert.equal(refused.ready, true);
    tick(waiting.g, 60, [], ['Space']);
    tick(twin.g, 60, [], ['Space']);
    idle(waiting.g, 12);
    idle(twin.g, 12);
    const lane = tick(waiting.g, 60, [], ['KeyW']),
      free = tick(twin.g);
    assert.equal(lane.launchLane, true);
    assert.deepEqual(lane.ball, free.ball, 'a ball in the launch lane is not shoved');
    assert.equal(lane.nudges, 0);
    assert.equal(lane.tiltGauge, 0);
    assert.equal(lane.nudgeRefusals, 2);
    assert.match(lane.status[lang], lang === 'en' ? /Nudge needs a ball/ : /晃台需要台面上有球/);
  }
  const { g, h } = open();
  for (let n = 0; n < 60; n++) tick(g, 60, [], ['ArrowUp']);
  const s = g.getState();
  assert.equal(s.nudgeRefusals, 60);
  assert.ok(count(h.sounds, 'refuse') <= 5, 'the refuse cue is not spammed');
  assert.equal(s.nudges, 0);
  idle(g, 120);
  assert.equal(g.getState().nudgeNote, '', 'the refusal note clears');
});

test('Nudge and tilt: a new ball and a new game start with an empty gauge and live flippers', () => {
  const { g } = tilted();
  let s = g.getState();
  for (let n = 0; n < 60 * 30 && !s.ready; n++) s = tick(g);
  assert.equal(s.ready, true);
  assert.deepEqual([s.tilted, s.tiltGauge, s.balls, s.tilts], [false, 0, 2, 1]);
  assert.match(s.status.en, /Nudge needs a ball/);
  s = tick(g, 60, [], ['Space']);
  assert.equal(s.saveTimer, BALL_SAVE_SECONDS, 'the next ball has its own ball save');
  s = idle(g, 20, 60, ['ArrowLeft', 'ArrowRight']);
  assert.ok(s.flippers[0].angle < 0 && s.flippers[1].angle > Math.PI, 'flippers are live again');
  const careful = inFlight();
  tick(careful.g, 60, [], ['ArrowUp']);
  tick(careful.g, 60, [], ['ArrowUp']);
  s = careful.g.getState();
  for (let n = 0; n < 60 * 60 && !s.ready; n++) s = tick(careful.g);
  assert.equal(s.tiltGauge, 0, 'a drained ball clears the gauge');
  assert.equal(s.nudgeNote, '');
  const fresh = open().g.getState();
  assert.deepEqual([fresh.tilted, fresh.tiltGauge, fresh.nudges, fresh.tilts], [false, 0, 0, 0]);
});

test('Nudge and tilt: a player who never nudges gets exactly the old game', () => {
  for (const hz of RATES) {
    const { g, h } = open(),
      random = seeded(28);
    let held = [],
      frames = 0;
    for (; frames < hz * 300 && g.getState().phase === 'playing'; frames++) {
      const s = g.getState();
      if (frames % (hz / 10) === 0) held = flailKeys(random);
      g.update(1 / hz, input(held, s.ready ? ['Space'] : []));
    }
    const s = g.getState(),
      pinned = PINNED[hz];
    assert.deepEqual(
      [frames, s.score, s.bumperHits, s.ramps],
      [pinned.frames, pinned.score, pinned.bumperHits, pinned.ramps],
      `old run at ${hz} Hz`,
    );
    assert.ok(near(s.ball.x, pinned.x));
    assert.deepEqual([s.nudges, s.tilts, s.nudgeWork, s.nudgeRefusals], [0, 0, 0, 0]);
    for (const cue of ['nudge', 'warning', 'tilt', 'refuse']) assert.equal(count(h.sounds, cue), 0);
  }
});

test('Nudge and tilt: one nudge in the last seconds always outlives the idle ball', () => {
  const idleGame = open();
  tick(idleGame.g, 60, [], ['Space']);
  let drainedAt = 1;
  while (!idleGame.g.getState().ready) {
    tick(idleGame.g);
    drainedAt++;
  }
  assert.equal(idleGame.g.getState().balls, 2);
  for (let at = drainedAt - 100; at <= drainedAt - 28; at += 4) {
    const { g } = open();
    tick(g, 60, [], ['Space']);
    idle(g, at - 1);
    let s = tick(g, 60, [], ['ArrowUp']),
      frames = at + 1;
    assert.equal(s.nudges, 1);
    while (!s.ready && frames < drainedAt + 600) {
      s = tick(g);
      frames++;
    }
    assert.ok(frames >= drainedAt + 40, `nudge at ${at} lasted until ${frames}`);
  }
});

test('Nudge and tilt: timed nudges are a lifeline and mashing kills every ball', () => {
  const totals = { none: 0, lifeline: 0, mash: 0 },
    time = { none: 0, lifeline: 0, mash: 0 };
  let lifelineNudges = 0;
  for (const seed of BOT_SEEDS)
    for (const mode of ['none', 'lifeline', 'mash']) {
      const { state, h } = playBot(seed, mode);
      assert.equal(state.phase, 'lost', `${mode} seed ${seed} ends`);
      assert.equal(h.ends.length, 1);
      totals[mode] += state.score;
      time[mode] += state.time;
      if (mode === 'lifeline') {
        assert.equal(state.tilts, 0, 'a nudge the status calls ready never tilts');
        lifelineNudges += state.nudges;
      }
      if (mode === 'mash') {
        assert.equal(state.tilts, 3 + state.extraBalls, 'every ball tilts');
        assert.ok(state.score <= 1000, `masher scored ${state.score}`);
        assert.ok(state.time < 90, `masher lasted ${state.time.toFixed(1)} s`);
      }
    }
  assert.ok(lifelineNudges >= BOT_SEEDS.length * 3);
  assert.ok(totals.lifeline > totals.none * 1.25, `${totals.lifeline} against ${totals.none}`);
  assert.ok(time.lifeline > time.none * 1.1, `${time.lifeline} s against ${time.none} s`);
  assert.ok(totals.mash * 20 < totals.none, `mashing ${totals.mash} against ${totals.none}`);
});

test('Nudge and tilt: nudging at the fastest safe rate still ends every game', () => {
  for (let seed = 1; seed <= 10; seed++)
    for (const flail of [false, true]) {
      const { g, h } = open(),
        random = seeded(seed);
      let held = [],
        frame = 0;
      for (; frame < 60 * 600 && g.getState().phase === 'playing'; frame++) {
        const s = g.getState();
        if (flail && frame % 6 === 0) held = flailKeys(random);
        const pressed = s.ready ? ['Space'] : [];
        if (onTable(s) && /Nudge ready/.test(s.status.en) && (flail || frame % 2 === seed % 2))
          pressed.push('ArrowUp');
        g.update(1 / 60, input(held, pressed));
      }
      const s = g.getState();
      assert.equal(s.phase, 'lost', `seed ${seed} flail ${flail} ended`);
      assert.equal(h.ends.length, 1);
      assert.equal(s.tilts, 0);
      assert.ok(s.nudges <= 2 + (s.time * TILT_DECAY) / NUDGE_COST + 2 * (3 + s.extraBalls + 3));
    }
});

test('Nudge and tilt: every cue of the voice is reached in play', () => {
  const heard = new Set();
  for (const seed of BOT_SEEDS.slice(0, 12))
    for (const mode of ['lifeline', 'mash'])
      for (const name of playBot(seed, mode).h.sounds) heard.add(name);
  for (const name of Object.keys(meta.audio.cues)) assert.ok(heard.has(name), `${name} is heard`);
  for (const name of heard) assert.ok(voiceSounds(meta.audio).includes(name), `${name} declared`);
});

test('Nudge and tilt: the cabinet draws its gauge, lamp, hints and a bounded jolt in en and zh', () => {
  for (const lang of ['en', 'zh']) {
    const zh = lang === 'zh',
      fresh = open({ lang });
    let log = drawn(fresh.g);
    assert.ok(
      log.rects.some(([color]) => color === '#1d5b3b'),
      'green felt on the first frame',
    );
    assert.ok(!log.rects.some(([color]) => color === '#101e32'), 'the navy template is gone');
    assert.ok(log.texts.includes(zh ? '空格 / 点击发射' : 'SPACE / TAP TO LAUNCH'));
    assert.ok(
      log.texts.includes(zh ? '球上台后按 ↑ / W 晃台' : '↑ / W NUDGES A BALL ON THE TABLE'),
    );
    assert.ok(log.texts.includes(zh ? '↑晃台' : '↑NUDGE'));
    assert.ok(log.texts.includes(zh ? '倾斜' : 'TILT'));
    assert.ok(log.texts.includes('0%'));
    assert.deepEqual(log.shifts, [[0, 0]]);
    const { g } = inFlight(60, { lang });
    log = drawn(g);
    assert.ok(
      log.texts.includes(zh ? '↑ / W 晃台 · 连晃三次会倾斜' : '↑ / W NUDGE · 3 FAST = TILT'),
    );
    tick(g, 60, ['ArrowLeft'], ['ArrowUp']);
    let moved = 0;
    for (let n = 0; n < 30; n++) {
      const [[dx, dy]] = drawn(g).shifts;
      assert.ok(Math.abs(dx) <= 3 && Math.abs(dy) <= 7, `jolt ${dx},${dy} is bounded`);
      if (dx || dy) moved++;
      tick(g);
    }
    assert.ok(moved >= 3, 'the playfield visibly jolts');
    assert.equal(g.getState().jolt.life, 0);
    log = drawn(g);
    assert.ok(log.texts.some((words) => /^\d+%$/.test(words) && words !== '0%'));
    assert.ok(!log.texts.some((words) => /3 FAST|连晃三次/.test(words)), 'the hint goes once used');
    tick(g, 60, [], ['ArrowUp']);
    tick(g, 60, [], ['ArrowUp']);
    assert.equal(g.getState().tilted, true);
    log = drawn(g);
    assert.ok(log.texts.includes(NUDGE_NOTES.tilt[lang]));
    assert.ok(log.rects.some(([color]) => color === '#ff5a45' || color === '#a82a1e'));
    idle(g, 90);
    if (g.getState().tilted)
      assert.ok(drawn(g).texts.includes(zh ? '倾斜 · 等待弹球落袋' : 'TILT · WAIT FOR THE DRAIN'));
  }
});

test('Nudge and tilt: nothing shakes, flashes or warns on the frozen end screen', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = open({ lang });
    for (let frame = 0; frame < 60 * 120 && g.getState().phase === 'playing'; frame++) {
      const s = g.getState();
      tick(g, 60, [], [...(s.ready ? ['Space'] : []), ...(frame % 5 === 0 ? ['ArrowUp'] : [])]);
    }
    const s = g.getState();
    assert.equal(s.phase, 'lost');
    assert.equal(h.ends.length, 1);
    assert.equal(s.tilted, false);
    assert.ok(s.shake > 0 && s.flash > 0, 'the last drain left shake and flash in the state');
    const log = drawn(g);
    assert.deepEqual(log.shifts, [[0, 0]]);
    assert.ok(!log.rects.some(([color]) => String(color).startsWith('rgba(255, 240, 200')));
    for (const note of Object.values(NUDGE_NOTES)) assert.ok(!log.texts.includes(note[lang]));
    const frozen = JSON.stringify(s);
    tick(g, 60, ['ArrowLeft'], ['ArrowUp', 'KeyW', 'Space']);
    assert.equal(JSON.stringify(g.getState()), frozen);
  }
});

test('Nudge and tilt: a long seeded run with nudges stays finite, bounded and ends once', () => {
  for (const lang of ['en', 'zh'])
    for (const seed of [3, 11, 19]) {
      const { g, h } = open({ lang, seed }),
        random = seeded(seed + 100),
        ctx = mockContext();
      let held = [];
      for (let frame = 0; frame < 60 * 400 && g.getState().phase === 'playing'; frame++) {
        const ready = g.getState().ready;
        if (frame % 6 === 0) held = flailKeys(random);
        const pressed = [
          ...(ready ? ['Space'] : []),
          ...(random() < 0.006 ? [random() < 0.5 ? 'ArrowUp' : 'KeyW'] : []),
        ];
        const pointer = random() < 0.05 ? { x: random() * 480, y: random() * 320, down: true } : {};
        g.update(1 / 60, input(held, pressed, pointer));
        if (frame % 20 === 0) {
          const s = g.getState();
          finiteDeep(s);
          assert.ok(s.tiltGauge >= 0 && s.tiltGauge <= TILT_LIMIT);
          assert.ok(s.jolt.life >= 0 && s.jolt.life <= JOLT_SECONDS);
          assert.ok(s.popups.length <= 6 && s.sparks.length <= 40 && s.trail.length <= 10);
          assert.ok(Math.hypot(s.ball.vx, s.ball.vy) < 2200);
          assert.ok(s.score >= 0);
          assert.doesNotThrow(() => JSON.stringify(s));
          if (frame % 100 === 0) g.draw(ctx);
        }
      }
      const s = g.getState();
      assert.equal(s.phase, 'lost', `seed ${seed} ended`);
      assert.equal(h.ends.length, 1);
      assert.ok(s.nudges >= 5 && s.time > 20, `${s.nudges} nudges in ${s.time.toFixed(0)} s`);
      for (const name of new Set(h.sounds)) assert.ok(voiceSounds(meta.audio).includes(name));
    }
});
