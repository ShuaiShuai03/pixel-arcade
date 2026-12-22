import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  meta,
  snapKick,
  SNAP,
  TARGET,
  HEAT,
  heatSpeed,
} from '../src/games/paddle-duel.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const INERTIA = 12.5;
const MAX_SPEED = 900;
const SEEDS = [1, 2, 3, 4, 5, 6];
const WIDE_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const OWN_CUES = ['zapHot', 'zapMax', 'snapReady', 'snap', 'snapDud', 'ion', 'point', 'pointLost'];
const CJK = /[一-鿿]/;
const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;

function returnControls(s, side = 0) {
  const p = side ? s.right : s.left,
    b = s.ball;
  let target = 132;
  if (side ? b.vx > 0 : b.vx < 0) {
    const time = Math.max(0, ((side ? 431 : 49) - b.x) / b.vx);
    let y = b.y + b.vy * time;
    y = 37 + ((((y - 37) % 492) + 492) % 492);
    if (y > 283) y = 566 - y;
    target = Math.max(32, Math.min(232, y - 28 + Math.sign(y - 160) * 15));
  }
  const stop = p.y + (p.vy * Math.abs(p.vy)) / (2 * 2200);
  return stop < target - 1
    ? [side ? 'ArrowDown' : 'KeyS']
    : stop > target + 1
      ? [side ? 'ArrowUp' : 'KeyW']
      : [];
}
function tracker(s, view) {
  const target = view.ball.y - 28;
  return s.left.y < target - 4 ? ['KeyS'] : s.left.y > target + 4 ? ['KeyW'] : [];
}
const botHeld = (s) => [...returnControls(s, 0), ...(s.mode === 2 ? returnControls(s, 1) : [])];
const botPressed = (s) => (s.serve > 0 ? ['Space'] : []);

function session({ seed = 1, mode = 2, lang = 'en', hz = 60 } = {}) {
  const h = harness({ seed, mode, lang });
  const game = createGame(h.env),
    log = [];
  let latest = game.getState();
  return {
    game,
    log,
    sounds: h.sounds,
    ends: h.ends,
    get state() {
      return latest;
    },
    step(held = [], pressed = [], pointer = {}) {
      log.push([held, pressed, pointer]);
      game.update(1 / hz, input(held, pressed, pointer));
      latest = game.getState();
      return latest;
    },
    play(pressed = []) {
      return this.step(botHeld(latest), [...botPressed(latest), ...pressed]);
    },
    fork() {
      const copy = session({ seed, mode, lang, hz });
      for (const entry of log) copy.step(...entry);
      return copy;
    },
  };
}
function advance(sess, until, limit = 60 * 240) {
  for (let n = 0; n < limit; n++) {
    const s = sess.state;
    if (until(s)) return s;
    sess.play();
  }
  assert.fail('the awaited situation never came up');
}
const awayFrom = (s, k) => (k === 0 ? s.ball.vx > 0 : s.ball.vx < 0);
const midCourt = (s) => s.ball.x > 120 && s.ball.x < 360 && s.ball.y > 75 && s.ball.y < 245;
const readyMidCourt = (k) => (s) => s.snapState[k] === 'ready' && midCourt(s);
const speedOf = (b) => Math.hypot(b.vx, b.vy);
const ballEnergy = (b) => (b.vx * b.vx + b.vy * b.vy) / 2 + (INERTIA * b.spin * b.spin) / 2;
const gameplay = (s) => {
  const copy = structuredClone(s);
  for (const key of ['popups', 'sparks', 'shake', 'status']) delete copy[key];
  copy.snap.note = null;
  copy.snap.noteLife = null;
  return copy;
};
const count = (list, name) => list.filter((n) => n === name).length;

function expectedKick(b) {
  const speed = speedOf(b),
    sign = Math.sign(b.spin),
    nx = (sign * -b.vy) / speed,
    ny = (sign * b.vx) / speed;
  let kick = Math.sqrt(INERTIA) * Math.abs(b.spin);
  if (nx * b.vx < 0) kick = Math.min(kick, ((1 - SNAP.keep) * Math.abs(b.vx)) / Math.abs(nx));
  kick = Math.min(kick, Math.sqrt(Math.max(0, MAX_SPEED ** 2 - speed * speed)));
  return { vx: b.vx + kick * nx, vy: b.vy + kick * ny, kick };
}
function assertSnapPhysics(before, after, side, label) {
  const b = before.ball,
    a = after.ball,
    dvx = a.vx - b.vx,
    dvy = a.vy - b.vy,
    stored = (INERTIA * b.spin * b.spin) / 2,
    gain = (dvx * dvx + dvy * dvy) / 2,
    want = expectedKick(b);
  assert.equal(a.spin, 0, `${label}: the spin is spent`);
  assert.ok(Math.abs(a.vx - want.vx) < 1e-6 && Math.abs(a.vy - want.vy) < 1e-6, `${label}: kick`);
  assert.ok(Math.abs(dvx * b.vx + dvy * b.vy) < 1e-6 * speedOf(b) ** 2, `${label}: sideways`);
  assert.ok(Math.sign(b.spin) * (-b.vy * dvx + b.vx * dvy) > 0, `${label}: bends with the spin`);
  assert.ok(gain <= stored + 1e-6, `${label}: no more than the stored spin energy`);
  assert.ok(speedOf(a) ** 2 <= speedOf(b) ** 2 + INERTIA * b.spin * b.spin + 1e-6, label);
  assert.ok(speedOf(a) > speedOf(b) && speedOf(a) <= MAX_SPEED + 1e-9, `${label}: speed`);
  assert.ok(Math.abs(after.snapWork - before.snapWork - gain) < 1e-6, `${label}: snap ledger`);
  assert.ok(
    Math.abs(after.dissipated - before.dissipated - (stored - gain)) < 1e-6,
    `${label}: unconverted spin energy is logged as dissipated`,
  );
  assert.ok(
    Math.abs(ballEnergy(a) + (after.dissipated - before.dissipated) - ballEnergy(b)) < 1e-6,
    `${label}: total energy balances`,
  );
  assert.equal(Math.sign(a.vx), Math.sign(b.vx), `${label}: still flying away`);
  assert.ok(Math.abs(a.vx) >= SNAP.keep * Math.abs(b.vx) - 1e-9, `${label}: keeps its pace`);
  assert.equal(after.motorWork, before.motorWork);
  assert.equal(after.heatWork, before.heatWork);
  assert.equal(after.score, before.score, `${label}: a snap scores nothing by itself`);
  assert.equal(after.snap.used[side], true);
  assert.equal(after.snap.live, side);
  assert.equal(after.snapState[side], 'spent');
  return gain >= stored - 1e-6;
}

test('Snap curve declares a well-formed signature, voice, keys and touch buttons', () => {
  assert.equal(meta.signature.name.en, 'Snap curve');
  assert.match(meta.signature.name.zh, CJK);
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.match(zh, CJK);
  assert.notEqual(en, zh);
  assert.match(en, /spin/i);
  assert.match(en, /once a rally/i);
  assert.match(en, /\bD\b/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 1.2);
  for (const cue of OWN_CUES) {
    assert.ok(Object.hasOwn(meta.audio.cues, cue), `cue ${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  const own = Object.keys(meta.audio.cues).filter((name) => !Object.hasOwn(SHARED_SOUNDS, name));
  assert.deepEqual(own.sort(), [...OWN_CUES].sort());
  const row = meta.keys.find((k) => /snap/i.test(k.label.en));
  assert.ok(row, 'the snap key is listed');
  assert.match(row.label.zh, CJK);
  for (const lang of ['en', 'zh']) {
    assert.match(row.keys[lang], /D/);
    assert.match(row.keys[lang], /→/);
    assert.match(row.keys[lang], /←/);
  }
  const solo = meta.touchControls.filter((c) => /snap/i.test(c.label.en));
  assert.deepEqual(
    solo.map((c) => [c.code, c.side]),
    [['KeyD', 'right']],
  );
  const duo = meta.multiplayerTouchControls.filter((c) => /snap/i.test(c.label.en));
  assert.deepEqual(
    duo.map((c) => [c.code, c.side]),
    [
      ['KeyD', 'left'],
      ['ArrowLeft', 'right'],
    ],
  );
  for (const control of [...meta.touchControls, ...meta.multiplayerTouchControls]) {
    assert.match(control.code, TOUCH_CODE);
    assert.ok(!['Escape', 'KeyP', 'KeyR'].includes(control.code));
    assert.match(control.label.zh, CJK);
    assert.ok(control.label.en.length <= 9 && control.label.zh.length <= 4);
  }
  assert.match(meta.description.en, /snap/i);
  assert.match(meta.description.zh, /急转/);
});

test('Snap curve turns the stored spin into a sideways kick for player one with D', () => {
  let exact = 0;
  for (const seed of WIDE_SEEDS) {
    const sess = session({ seed });
    const before = advance(sess, readyMidCourt(0));
    assert.equal(before.snap.hitter, 0);
    assert.ok(Math.abs(before.ball.spin) >= SNAP.minSpin && before.ball.vx > 0);
    const after = sess.play(['KeyD']);
    exact += Number(assertSnapPhysics(before, after, 0, `seed ${seed}`));
    assert.deepEqual(after.snap.count, [1, 0]);
    assert.equal(count(sess.sounds, 'snap'), 1);
    assert.ok(after.popups.some((p) => p.en === 'SNAP!' && CJK.test(p.zh)));
    assert.ok(after.snap.arc.life > 0 && after.snap.arc.side === 0);
  }
  assert.ok(exact >= WIDE_SEEDS.length / 2, `${exact} snaps converted every joule of spin`);
});

test('Snap curve gives player two the mirrored move on the left arrow', () => {
  for (const seed of WIDE_SEEDS) {
    const sess = session({ seed });
    const before = advance(sess, readyMidCourt(1));
    assert.equal(before.snap.hitter, 1);
    assert.ok(before.ball.vx < 0);
    const after = sess.play(['ArrowLeft']);
    assertSnapPhysics(before, after, 1, `seed ${seed}`);
    assert.deepEqual(after.snap.count, [0, 1]);
    assert.equal(after.snapState[0], 'armed', 'player one keeps their own snap');
  }
  for (const ball of [
    { vx: 260, vy: 70, spin: 21 },
    { vx: 240, vy: -130, spin: -14 },
    { vx: 40, vy: 300, spin: 30 },
    { vx: 880, vy: 60, spin: 40 },
  ]) {
    const left = snapKick(ball),
      right = snapKick({ vx: -ball.vx, vy: ball.vy, spin: -ball.spin });
    assert.ok(Math.abs(left.kick - right.kick) < 1e-9);
    assert.ok(Math.abs(left.nx + right.nx) < 1e-12 && Math.abs(left.ny - right.ny) < 1e-12);
    assert.ok(Math.abs(left.gain + left.loss - (INERTIA * ball.spin ** 2) / 2) < 1e-6);
    assert.ok(left.gain <= (INERTIA * ball.spin ** 2) / 2 + 1e-9);
    assert.ok(Math.hypot(ball.vx + left.kick * left.nx, ball.vy + left.kick * left.ny) <= 900.001);
  }
  assert.deepEqual(snapKick({ vx: 200, vy: 0, spin: 0 }).kick, 0);
});

test('Snap curve answers every documented key and touch code, and no stray key', () => {
  const soloSnap = meta.touchControls.find((c) => /snap/i.test(c.label.en)).code;
  for (const code of ['KeyD', 'ArrowRight', soloSnap]) {
    const sess = session({ seed: 5, mode: 1 });
    advance(sess, readyMidCourt(0));
    const after = sess.play([code]);
    assert.equal(after.snap.count[0], 1, `${code} snaps in solo play`);
  }
  const idle = session({ seed: 5, mode: 1 });
  advance(idle, readyMidCourt(0));
  const untouched = idle.fork().play();
  const pressed = idle.play(['ArrowLeft', 'KeyA', 'KeyF', 'Comma']);
  assert.deepEqual(pressed, untouched, 'other keys do nothing in solo play');
  for (const pointer of [
    { x: 60, y: 40, down: true, clicked: true },
    { x: 300, y: 300, down: true },
    { x: 470, y: 160, down: true, clicked: true },
  ])
    for (const mode of [1, 2]) {
      const sess = session({ seed: 9, mode });
      const before = advance(sess, readyMidCourt(0));
      const after = sess.step(botHeld(before), ['KeyD'], pointer);
      assertSnapPhysics(before, after, 0, `pointer at ${pointer.x},${pointer.y} mode ${mode}`);
    }
  const [one, two] = meta.multiplayerTouchControls.filter((c) => /snap/i.test(c.label.en));
  const duel = session({ seed: 5 });
  advance(duel, readyMidCourt(0));
  const wrong = duel.fork();
  assert.deepEqual(wrong.play(['ArrowRight']), duel.fork().play(), 'the right arrow is solo only');
  assert.equal(duel.play([one.code]).snap.count[0], 1);
  advance(duel, readyMidCourt(1));
  assert.deepEqual(duel.play([two.code]).snap.count, [1, 1]);
});

test('Snap curve changes where the ball arrives: early bends wide, late wrong-foots', () => {
  let early = 0,
    late = 0;
  for (const seed of WIDE_SEEDS) {
    const base = session({ seed });
    const start = advance(
      base,
      (s) => s.snapState[0] === 'ready' && s.ball.x < 110 && Math.abs(s.ball.spin) >= 12,
    );
    const arrival = (sess) =>
      advance(sess, (s) => s.ball.x >= 415 || s.snap.hitter !== 0 || s.serve > 0);
    const plain = base.fork(),
      soon = base.fork(),
      held = base.fork();
    const straight = arrival(plain);
    soon.play(['KeyD']);
    const wide = arrival(soon);
    const waiting = advance(held, (s) => s.ball.x >= 330);
    assert.equal(waiting.snapState[0], 'ready', 'the snap stays ready all the way across');
    held.play(['KeyD']);
    const sharp = arrival(held);
    assert.ok(
      sharp.rallyTime - waiting.rallyTime < (wide.rallyTime - start.rallyTime) / 2,
      'a late snap leaves the opponent far less time to answer the bend',
    );
    for (const s of [straight, wide, sharp]) assert.ok(s.ball.x >= 415 && s.snap.hitter === 0);
    assert.ok(Math.abs(wide.ball.y - straight.ball.y) > 10, `seed ${seed} early`);
    assert.ok(Math.abs(sharp.ball.y - straight.ball.y) > 15, `seed ${seed} late`);
    early += Math.abs(wide.ball.y - straight.ball.y);
    late += Math.abs(sharp.ball.y - straight.ball.y);
    assert.ok(Math.abs(straight.ball.spin - start.ball.spin) < 1e-9, 'an unsnapped ball keeps it');
    assert.equal(wide.ball.spin, 0);
    assert.equal(sharp.ball.spin, 0);
    assert.ok(speedOf(wide.ball) > speedOf(straight.ball));
  }
  assert.ok(early > 2 * late, `early snaps move the arrival ${early} px, late ones ${late} px`);
});

test('Snap curve is spent for the rally, and the rally after starts fresh', () => {
  for (const seed of SEEDS) {
    const sess = session({ seed });
    advance(sess, readyMidCourt(0));
    sess.play(['KeyD']);
    const kept = sess.fork();
    let refused = 0;
    for (let n = 0; n < 60 * 240; n++) {
      const s = sess.state;
      if (s.serve > 0) break;
      assert.equal(s.snap.used[0], true);
      assert.equal(s.snapState[0], 'spent');
      const mine = s.snap.hitter === 0 && awayFrom(s, 0) && Math.abs(s.ball.spin) >= SNAP.minSpin;
      refused += Number(mine);
      const after = sess.play(mine ? ['KeyD'] : []);
      if (mine) {
        assert.equal(after.snap.count[0], 1);
        assert.equal(after.snap.note[0], 'spent');
        assert.deepEqual(gameplay(after), gameplay(kept.play()), 'a spent tap changes nothing');
      } else kept.play();
    }
    const next = sess.state;
    assert.ok(next.serve > 0, 'the point ended');
    assert.deepEqual(next.snap.used, [false, false]);
    assert.equal(next.snap.hitter, -1);
    assert.equal(next.snap.live, -1);
    assert.deepEqual(next.snap.arc.points, []);
    assert.equal(next.snap.count[0], 1, 'the match tally stays');
    assert.deepEqual(next.snapState, ['armed', 'armed']);
    advance(sess, readyMidCourt(0));
    assert.equal(sess.play(['KeyD']).snap.count[0], 2, 'the next rally has its own snap');
    const fresh = session({ seed }).state;
    assert.deepEqual(fresh.snap.count, [0, 0]);
    assert.deepEqual(fresh.snap.used, [false, false]);
    assert.equal(fresh.snapWork, 0);
    if (seed === SEEDS[0]) assert.ok(refused > 0, 'a second chance came up and was refused');
  }
});

test('Snap curve refuses a tap with one dull click when there is nothing to snap', () => {
  const cases = [
    ['serve', 0, 'KeyD', (s) => s.serve > 0],
    ['serve', 1, 'ArrowLeft', (s) => s.serve > 0],
    ['away', 1, 'ArrowLeft', readyMidCourt(0)],
    ['away', 0, 'KeyD', (s) => s.snap.hitter === 1 && s.ball.vx < 0 && midCourt(s)],
    ['flat', 0, 'KeyD', (s) => s.snapState[0] === 'flat' && midCourt(s)],
    ['flat', 1, 'ArrowLeft', (s) => s.snapState[1] === 'flat' && midCourt(s)],
  ];
  for (const seed of SEEDS)
    for (const [reason, side, code, when] of cases) {
      const sess = session({ seed });
      const before = advance(sess, when);
      const quiet = sess.fork();
      const dull = count(sess.sounds, 'snapDud');
      let after = sess.step(botHeld(before), [code]);
      assert.equal(after.snap.note[side], reason, `seed ${seed} ${reason}`);
      assert.ok(after.snap.noteLife[side] > 0);
      assert.deepEqual(after.snap.count, before.snap.count);
      assert.deepEqual(after.snap.used, before.snap.used);
      assert.equal(count(sess.sounds, 'snapDud'), dull + 1);
      assert.equal(count(sess.sounds, 'snap'), count(quiet.sounds, 'snap'));
      assert.deepEqual(
        gameplay(after),
        gameplay(quiet.step(botHeld(before), [])),
        'a refusal changes no gameplay',
      );
      for (let n = 0; n < 4; n++) {
        after = sess.step(botHeld(sess.state), [code]);
        quiet.step(botHeld(quiet.state), []);
      }
      assert.equal(count(sess.sounds, 'snapDud'), dull + 1, 'mashing clicks once');
      assert.equal(after.snap.count[side], before.snap.count[side]);
      if (reason === 'flat') {
        assert.ok(Math.abs(before.ball.spin) < SNAP.minSpin);
        assert.equal(after.ball.spin, before.ball.spin, 'a weak spin is not wasted');
        assert.equal(after.snap.used[side], false);
      }
    }
});

test('Snap curve works on the very tick the HUD calls it ready, anywhere in the flight', () => {
  for (const seed of SEEDS) {
    const sess = session({ seed });
    let readyTicks = 0,
      wait = 0,
      snaps = 0,
      rallies = 0;
    for (let n = 0; n < 60 * 120 && sess.state.phase === 'playing'; n++) {
      const s = sess.state;
      if (s.serve > 0) {
        readyTicks = 0;
        wait = (rallies++ * 7) % 40;
      }
      const side = s.snapState.indexOf('ready');
      if (side < 0) {
        sess.play();
        continue;
      }
      assert.match(s.status.en, new RegExp(`P${side + 1} snap ready`));
      assert.match(s.status.zh, new RegExp(`玩家${side ? '二' : '一'}急转可用`));
      if (readyTicks++ < wait) {
        sess.play();
        continue;
      }
      const after = sess.play([side ? 'ArrowLeft' : 'KeyD']);
      assert.equal(after.snap.count[side], s.snap.count[side] + 1, `seed ${seed} tick ${n}`);
      assert.equal(after.ball.spin, 0);
      assert.match(after.status.en, new RegExp(`P${side + 1} snap spent`));
      assert.match(after.status.zh, new RegExp(`玩家${side ? '二' : '一'}急转已用`));
      snaps++;
    }
    assert.ok(snaps >= 4, `seed ${seed} snapped ${snaps} times`);
  }
});

test('Snap curve leaves a player who never snaps with the old game and the old scores', () => {
  const duel = session({ seed: 11 });
  let frames = 0;
  for (; frames < 60 * 600 && duel.state.phase === 'playing'; frames++) duel.play();
  const end = duel.state;
  assert.equal(frames, 30800);
  assert.equal(end.phase, 'won');
  assert.deepEqual(end.points, [7, 3]);
  assert.equal(end.score, 1080);
  assert.equal(end.totalHits, 309);
  assert.equal(end.bestRally, 42);
  assert.equal(end.lets, 5);
  assert.ok(Math.abs(end.ball.x - 485.0769467798086) < 1e-9);
  assert.ok(Math.abs(end.motorWork - 342654.21836971963) < 1e-6);
  assert.ok(Math.abs(end.heatWork - 3731660.3523714542) < 1e-6);
  assert.deepEqual(end.snap.count, [0, 0]);
  assert.equal(end.snapWork, 0);
  assert.equal(count(duel.sounds, 'snap') + count(duel.sounds, 'snapDud'), 0);
  const solo = session({ seed: 6, mode: 1 });
  for (let n = 0; n < 600; n++) solo.play();
  const early = solo.state;
  assert.deepEqual(early.points, [3, 0]);
  assert.equal(early.score, 305);
  assert.equal(early.totalHits, 3);
  assert.equal(early.aiTier, 2);
  assert.ok(Math.abs(early.ball.x - 80.1507515217018) < 1e-9);
  assert.ok(Math.abs(early.left.y - 32.17222222222222) < 1e-9);
  const scored = session({ seed: 3 });
  advance(scored, readyMidCourt(0));
  scored.play(['KeyD']);
  let last = scored.state;
  for (let n = 0; n < 60 * 240 && scored.state.phase === 'playing'; n++) {
    const s = scored.play();
    const won = s.points[0] - last.points[0],
      lost = s.points[1] - last.points[1];
    assert.equal(
      s.score - last.score,
      won + lost ? won * 100 + Math.min(last.pointHits[0], 10) * 5 : 0,
      'only completed points pay, by the old formula',
    );
    last = s;
  }
  assert.equal(last.score, last.points[0] * 100 + last.returnBonus);
});

test('Snap curve gives the same flight at 30, 60 and 120 Hz', () => {
  for (const seed of SEEDS) {
    const slow = session({ seed, hz: 30 });
    advance(slow, readyMidCourt(0));
    const snapFrame = slow.log.length;
    slow.play(['KeyD']);
    for (let n = 0; n < 5; n++) slow.step([], []);
    const base = slow.state;
    assert.equal(base.snap.count[0], 1);
    for (const hz of [60, 120]) {
      const fast = session({ seed, hz });
      slow.log.forEach(([held, pressed], frame) => {
        for (let sub = 0; sub < hz / 30; sub++) fast.step(held, sub === 0 ? pressed : []);
        if (frame === snapFrame) assert.equal(fast.state.snap.count[0], 1);
      });
      const s = fast.state;
      for (const key of ['x', 'y', 'vx', 'vy', 'spin'])
        assert.ok(Math.abs(s.ball[key] - base.ball[key]) < 1e-6, `seed ${seed} ${hz} Hz ${key}`);
      assert.ok(Math.abs(s.snapWork - base.snapWork) < 1e-6);
      assert.ok(Math.abs(s.dissipated - base.dissipated) < 1e-6);
      assert.deepEqual(s.snap.used, base.snap.used);
      assert.deepEqual(s.snap.count, base.snap.count);
      assert.equal(s.rally, base.rally);
    }
  }
});

test('Snap curve on a heated rally keeps the heat pace and every energy ledger balanced', () => {
  const ledger = (s) => ballEnergy(s.ball) - s.motorWork - s.heatWork + s.dissipated;
  let heated = 0;
  for (const seed of WIDE_SEEDS) {
    const sess = session({ seed });
    const before = advance(sess, (s) => s.rally > HEAT.start + 1 && readyMidCourt(0)(s));
    const floor = heatSpeed(before.rally);
    assert.ok(floor > 0 && speedOf(before.ball) >= floor - 1e-6);
    const after = sess.play(['KeyD']);
    assertSnapPhysics(before, after, 0, `seed ${seed}`);
    assert.ok(speedOf(after.ball) > floor, 'the snap adds to the heat pace, never under it');
    assert.ok(Math.abs(ledger(after) - ledger(before)) < 1e-6 * ballEnergy(before.ball));
    const rally = after.rally;
    const hit = advance(sess, (s) => s.rally > rally || s.serve > 0);
    if (hit.serve > 0) continue;
    heated++;
    assert.ok(speedOf(hit.ball) >= heatSpeed(hit.rally) - 1e-6, 'heat still rules the next return');
    assert.equal(hit.snap.live, -1);
    assert.equal(hit.snap.hitter, 1);
    assert.equal(hit.snapWork, after.snapWork);
  }
  assert.ok(heated >= WIDE_SEEDS.length / 2);
  const first = session({ seed: 2 });
  advance(first, (s) => s.serve === 0);
  const origin = ledger(first.state);
  const ready = advance(first, readyMidCourt(0));
  assert.equal(first.state.points[0] + first.state.points[1], 0);
  assert.ok(Math.abs(ledger(ready) - origin) < 1e-6 * ballEnergy(ready.ball), 'before the snap');
  const snapped = first.play(['KeyD']);
  assert.ok(Math.abs(ledger(snapped) - origin) < 1e-6 * ballEnergy(snapped.ball), 'after the snap');
});

function nearestPass(ball, velocity, target) {
  let { x, y } = ball,
    vy = velocity.vy,
    best = Infinity;
  const step = 1 / Math.hypot(velocity.vx, velocity.vy);
  for (let n = 0; n < 900 && x < 440; n++) {
    x += velocity.vx * step;
    y += vy * step;
    if (y < 37) {
      y = 74 - y;
      vy = Math.abs(vy);
    }
    if (y > 283) {
      y = 566 - y;
      vy = -Math.abs(vy);
    }
    best = Math.min(best, Math.hypot(x - target.x, y - target.y));
  }
  return best;
}
test('Snap curve bends a return through an ion target that the straight ball would miss', () => {
  for (const seed of SEEDS) {
    const sess = session({ seed, mode: 1 });
    let steered = 0,
      aimed = null;
    for (let n = 0; n < 60 * 400 && sess.state.phase === 'playing'; n++) {
      const s = sess.state,
        target = s.targets[0];
      const worth =
        target &&
        s.snapState[0] === 'ready' &&
        nearestPass(s.ball, expectedKick(s.ball), target) < TARGET.radius - 3 &&
        nearestPass(s.ball, s.ball, target) > TARGET.radius + 3;
      if (worth) aimed = { hits: s.targetsHit, score: s.score, rally: s.rally };
      const after = sess.play(worth ? ['KeyD'] : []);
      if (!aimed) continue;
      if (after.targetsHit > aimed.hits && after.snap.live === 0) {
        steered++;
        assert.equal(
          after.score - aimed.score,
          TARGET.base + TARGET.perHit * Math.min(aimed.rally, 10),
          'a snapped return earns the usual target award, no more',
        );
        assert.ok(after.popups.some((p) => /ION/.test(p.en)));
        aimed = null;
      } else if (after.snap.hitter !== 0 || after.serve > 0) aimed = null;
    }
    assert.ok(steered >= 1, `seed ${seed} steered ${steered} snaps through a target`);
    assert.ok(sess.sounds.includes('ion'));
    assert.equal(sess.ends.length, 1);
  }
});

test('Snap curve is used by the CPU on its top two tiers only, to wrong-foot the player', () => {
  let cpuSnaps = 0;
  for (const seed of SEEDS) {
    const sess = session({ seed, mode: 1 });
    let last = sess.state;
    for (let n = 0; n < 60 * 400 && last.phase === 'playing'; n++) {
      if (last.aiTier < 3) assert.equal(last.snapState[1], 'none');
      else assert.notEqual(last.snapState[1], 'none');
      const s = sess.play();
      if (s.snap.count[1] > last.snap.count[1]) {
        cpuSnaps++;
        assert.ok(last.aiTier >= 3, `seed ${seed}: tier ${last.aiTier}`);
        assert.equal(last.snap.hitter, 1);
        assert.ok(last.ball.vx < 0 && Math.abs(last.ball.spin) >= SNAP.minSpin);
        assert.ok(
          s.ball.x <= SNAP.cpuLine && s.ball.x >= SNAP.cpuNear - 20,
          'the CPU snaps in its window in the player half',
        );
        assert.equal(s.ball.spin, 0);
        assert.ok(s.ball.vx < 0);
        assert.equal(s.snap.used[1], true);
        const bend = Math.sign(expectedKick(last.ball).vy - last.ball.vy);
        assert.ok(
          bend * (last.ball.y - (last.left.y + 28)) > -20,
          'the CPU bends the ball away from the middle of the player paddle',
        );
      }
      assert.equal(s.snap.count[0], 0);
      last = s;
    }
    assert.equal(last.phase, 'won', `seed ${seed}: the return bot still beats the CPU`);
    assert.equal(sess.ends.length, 1);
  }
  assert.ok(
    cpuSnaps >= SEEDS.length,
    `the CPU snapped ${cpuSnaps} times over ${SEEDS.length} matches`,
  );
});

test('Snap curve cues are all declared and each one is heard in play', () => {
  const heard = new Set();
  const greedy = (sess, frames) => {
    for (let n = 0; n < frames && sess.state.phase === 'playing'; n++) {
      const side = sess.state.snapState.indexOf('ready');
      sess.play(side === 0 ? ['KeyD'] : side === 1 && sess.state.mode === 2 ? ['ArrowLeft'] : []);
    }
    sess.sounds.forEach((name) => heard.add(name));
  };
  const duel = session({ seed: 4 });
  duel.step([], ['KeyD']);
  greedy(duel, 60 * 90);
  const plain = session({ seed: 11 });
  for (let n = 0; n < 60 * 60; n++) plain.play();
  plain.sounds.forEach((name) => heard.add(name));
  const solo = session({ seed: 2, mode: 1 });
  for (let n = 0; n < 60 * 60 && solo.state.phase === 'playing'; n++) {
    const s = solo.state;
    solo.step(['KeyW'], botPressed(s));
  }
  solo.sounds.forEach((name) => heard.add(name));
  for (const seed of SEEDS) greedy(session({ seed, mode: 1 }), 60 * 400);
  for (const cue of [...OWN_CUES, 'hit', 'move', 'shoot', 'win', 'lose'])
    assert.ok(heard.has(cue), `${cue} was heard`);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `${name} is shared or declared`);
  assert.ok(!heard.has('coin'), 'points and targets have their own stings now');
});

test('Snap curve draws its halo, marker, afterimage and prompts in both languages', () => {
  for (const lang of ['en', 'zh'])
    for (const mode of [1, 2]) {
      const sess = session({ seed: 7, mode, lang });
      const capture = () => {
        const seen = [],
          ctx = mockContext();
        ctx.fillText = (t) =>
          seen.push({ text: String(t), size: Number(/(\d+)px/.exec(ctx.font)[1]) });
        assert.doesNotThrow(() => sess.game.draw(ctx));
        assert.ok(
          seen.every((t) => t.size >= 9),
          'no text is smaller than before',
        );
        return seen.map((t) => t.text);
      };
      const has = (texts, en, zh) => texts.some((t) => (lang === 'zh' ? zh : en).test(t));
      const opening = capture();
      assert.ok(has(opening, /SPACE \/ ENTER TO SERVE/, /空格 \/ 回车发球/));
      assert.ok(has(opening, /SNAP IT INTO A CURVE/, /急转成弧线/), 'the serve screen teaches it');
      assert.ok(has(opening, /SNAP x1/, /急转 x1/), 'the opening frame shows the snap chip');
      assert.ok(has(opening, /= SNAP/, /急转/));
      advance(sess, readyMidCourt(0));
      const ready = capture();
      assert.ok(has(ready, /SNAP! \[D/, /急转！ \[D/), 'ready chip names the key');
      assert.ok(has(ready, /SPIN CHARGED — TAP D/, /旋转已蓄满 — 现在按 D/));
      sess.play(['KeyD']);
      sess.play();
      const snapped = capture();
      assert.ok(has(snapped, /SNAP SPENT/, /急转已用/));
      assert.ok(has(snapped, /^SNAP!$/, /^急转！$/), 'the snap pops up at the ball');
      assert.ok(!has(snapped, /SPIN CHARGED/, /旋转已蓄满/), 'the lesson ends once it is used');
      assert.ok(sess.state.snap.arc.life > 0 && sess.state.snap.arc.points.length > 0);
      sess.play(['KeyD']);
      assert.ok(has(capture(), /SNAP SPENT/, /急转已用/));
      assert.equal(sess.state.snap.note[0], 'spent');
      advance(sess, (s) => s.serve > 0);
      const again = capture();
      assert.ok(!has(again, /SNAP IT INTO A CURVE/, /急转成弧线/), 'no lesson once learnt');
      for (let n = 0; n < 60 * 400 && sess.state.phase === 'playing'; n++) {
        const now = sess.state;
        sess.step(returnControls(now), [
          ...botPressed(now),
          ...(now.snapState[0] === 'ready' ? ['KeyD'] : []),
        ]);
        if (n % 20 === 0) capture();
      }
      assert.notEqual(sess.state.phase, 'playing');
      const over = capture();
      assert.ok(
        !has(over, /SNAP!|SNAP x1|SNAP SPENT|NO SPIN/, /急转！|急转 x1|急转已用|旋转不足/),
        'no snap prompt after the match',
      );
      assert.equal(sess.state.status[lang].includes(lang === 'zh' ? '急转' : 'snap'), false);
    }
});

test('Snap curve mashed with random keys stays finite, bounded and ends at most once', () => {
  const finite = (value) => {
    if (typeof value === 'number') assert.ok(Number.isFinite(value));
    else if (value && typeof value === 'object') Object.values(value).forEach(finite);
  };
  const codes = [
    'KeyW',
    'KeyS',
    'ArrowUp',
    'ArrowDown',
    'KeyD',
    'ArrowLeft',
    'ArrowRight',
    'Space',
  ];
  let snaps = 0;
  for (const mode of [1, 2])
    for (const seed of [21, 22, 23]) {
      const h = harness({ seed, mode }),
        game = createGame(h.env),
        random = seeded(seed * 13);
      let held = [],
        fastest = 0;
      for (let frame = 0; frame < 60 * 150; frame++) {
        if (frame % 9 === 0) held = codes.filter(() => random() < 0.3);
        game.update(1 / 60, input(held, frame % 3 === 0 ? held : []));
        if (frame % 45 !== 0) continue;
        const s = game.getState();
        finite(s);
        fastest = Math.max(fastest, speedOf(s.ball));
        assert.ok(s.snap.arc.points.length <= SNAP.arcPoints);
        assert.ok(s.popups.length <= 6 && s.sparks.length <= 48 && s.trail.length <= 9);
        assert.ok(s.snap.count[0] + s.snap.count[1] <= s.totalHits);
        assert.ok(s.snap.aces[0] <= s.points[0] && s.snap.aces[1] <= s.points[1]);
        assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
        game.draw(mockContext());
      }
      assert.ok(fastest <= MAX_SPEED + 1e-6);
      assert.ok(h.ends.length <= 1);
      const s = game.getState();
      snaps += s.snap.count[0] + s.snap.count[1];
      assert.equal(s.snapWork > 0, s.snap.count[0] + s.snap.count[1] > 0);
      if (s.phase !== 'playing') {
        for (let n = 0; n < 30; n++) game.update(1 / 60, input(['KeyD'], ['KeyD', 'ArrowLeft']));
        assert.deepEqual(game.getState(), s, 'nothing snaps after the match');
      }
    }
  assert.ok(snaps > 0, `random keys snapped ${snaps} times`);
});

function soloMatch(seed, delay, player, snapper) {
  const h = harness({ seed }),
    game = createGame(h.env),
    seen = [];
  for (let f = 0; f < 60 * 400 && game.getState().phase === 'playing'; f++) {
    const s = game.getState();
    seen.push(s);
    const view = seen[Math.max(0, seen.length - 1 - Math.round(delay * 60))];
    game.update(
      1 / 60,
      input(player(s, view), [...botPressed(s), ...(snapper(s, f) ? ['KeyD'] : [])]),
    );
  }
  return { s: game.getState(), ends: h.ends };
}
test('Snap curve cannot be mashed into a win, and a greedy snapper never stalls a match', () => {
  const mash = (s, f) => f % 5 === 0;
  let followerWins = 0;
  for (const seed of WIDE_SEEDS) {
    for (const player of [() => [], () => ['KeyW'], () => ['KeyS']]) {
      const blind = soloMatch(seed, 0, player, mash);
      assert.equal(blind.s.phase, 'lost', `seed ${seed}: blind play with snap mashing loses`);
      assert.ok(blind.s.points[0] <= 5);
    }
    const follower = soloMatch(seed, 0.2, tracker, mash);
    assert.notEqual(follower.s.phase, 'playing');
    assert.equal(follower.ends.length, 1);
    followerWins += Number(follower.s.phase === 'won');
  }
  assert.ok(followerWins <= WIDE_SEEDS.length / 2, `a mashing follower won ${followerWins} of 12`);
  for (const mode of [1, 2])
    for (const seed of SEEDS) {
      const sess = session({ seed, mode });
      let longest = 0;
      for (let n = 0; n < 60 * (mode === 1 ? 400 : 150) && sess.state.phase === 'playing'; n++) {
        const side = sess.state.snapState.indexOf('ready');
        const s = sess.play(side === 0 ? ['KeyD'] : side === 1 && mode === 2 ? ['ArrowLeft'] : []);
        longest = Math.max(longest, s.rallyTime);
      }
      const s = sess.state;
      assert.ok(longest <= 45, 'no rally outlives the let clock');
      assert.ok(
        s.points[0] + s.points[1] + s.lets >= 2,
        `mode ${mode} seed ${seed}: play moves on`,
      );
      assert.ok(s.snap.count[0] > 0);
      assert.ok(sess.ends.length <= 1);
      if (mode === 1) assert.equal(s.phase, 'won', `seed ${seed}: the greedy solo match ends`);
    }
});
