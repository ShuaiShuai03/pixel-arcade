import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  meta,
  RULES,
  FLOORS,
  OVERPACK,
  OVERPACK_TIPS,
  BOSSES,
} from '../src/games/snowball-siege.js';
import { SHARED_SOUNDS, voiceProblems } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const HZ = 60;
const CJK = /[一-鿿]/;
const SOLO = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', snow: 'KeyX' };
const P1 = { left: 'KeyA', right: 'KeyD', jump: 'KeyW', snow: 'KeyF' };
const PACK_CUES = ['pack1', 'pack2', 'pack3'];
const OWN_CUES = [...PACK_CUES, 'grow', 'rumble', 'shatter', 'bounce', 'thaw'];
const GIANT = OVERPACK.stages;
const FULL_PACK = OVERPACK.stages * OVERPACK.hits;

const mid = (r) => r.x + r.w / 2;
const feet = (r) => r.y + r.h;
const faceKey = (keys, from, to) => (mid(to) < mid(from) ? keys.left : keys.right);

function start({ floor = 1, seed = 1, mode = 1, lang = 'en' } = {}) {
  const h = harness({ seed, mode, lang });
  h.env.progress = { unlocked: () => floor, unlock() {} };
  const g = createGame(h.env);
  if (floor > 1) g.update(1 / 60, input(['Space'], ['Space']));
  return { g, h };
}
const step = (g, seconds, held = [], pressed = [], hz = HZ) => {
  for (let n = 0; n < Math.round(seconds * hz); n++)
    g.update(1 / hz, input(held, n === 0 ? pressed : []));
};
function until(g, done, held = [], limit = 30) {
  for (let n = 0; n < limit * HZ && !done(g.getState()); n++) g.update(1 / HZ, input(held));
  return done(g.getState());
}
const ballOf = (g) => g.getState().balls[0];
const since = (h, mark) => h.sounds.slice(mark);
const count = (list, name) => list.filter((n) => n === name).length;

function snowStep(g, keys = SOLO) {
  const s = g.getState();
  const foe = s.foes
    .filter((e) => Math.abs(feet(e) - feet(s.hero)) < 4)
    .sort((a, b) => Math.abs(mid(a) - mid(s.hero)) - Math.abs(mid(b) - mid(s.hero)))[0];
  if (!foe) return [];
  const gap = mid(foe) - mid(s.hero);
  const toward = gap < 0 ? keys.left : keys.right;
  const away = gap < 0 ? keys.right : keys.left;
  if (Math.abs(gap) > 96) return [toward];
  if (Math.abs(gap) < 56) return [away];
  if (s.hero.face !== Math.sign(gap)) return [toward];
  return [keys.snow];
}
function snowNearest(g, keys = SOLO) {
  for (let n = 0; n < 40 * HZ && !g.getState().balls.length; n++)
    g.update(1 / HZ, input(snowStep(g, keys)));
  step(g, 0.5);
  const ball = ballOf(g);
  assert.ok(ball, 'four snow hits packed the nearest foe into a snowball');
  assert.equal(ball.mode, 'rest');
  return ball;
}
function pit(options = {}) {
  const run = start({ floor: 2, ...options });
  step(run.g, 1.05);
  const keys = options.mode === 2 ? P1 : SOLO;
  const ball = snowNearest(run.g, keys);
  return { ...run, ball, keys };
}
function packTo(g, stage, keys = SOLO) {
  const s = g.getState();
  const way = faceKey(keys, s.hero, s.balls[0]);
  if (s.hero.face !== (way === keys.left ? -1 : 1)) g.update(1 / HZ, input([way]));
  assert.ok(
    until(g, (q) => q.balls[0]?.stage >= stage, [keys.snow]),
    `the ball reached stage ${stage}`,
  );
  step(g, 0.5);
}
function push(g, keys = SOLO) {
  const s = g.getState();
  const way = faceKey(keys, s.hero, s.balls[0]);
  assert.ok(
    until(g, (q) => q.balls[0]?.mode === 'roll', [way]),
    'walking into the ball rolled it',
  );
}
const untilGone = (g) => until(g, (q) => !q.balls.some((b) => b.mode === 'roll'), [], 40);
const pitRoll = (pack) => {
  const run = pit();
  const { g, h } = run;
  if (pack) packTo(g, GIANT);
  const ready = g.getState();
  const mark = h.sounds.length;
  push(g);
  const rolling = ballOf(g);
  untilGone(g);
  return { ...run, ready, rolling, heard: since(h, mark), after: g.getState() };
};

function golemRun(pack) {
  const { g, h } = start({ floor: 10 });
  step(g, 1.05);
  until(g, (q) => q.hero.x >= 150, [SOLO.right]);
  step(g, 0.05);
  step(g, 0.5, [SOLO.jump], [SOLO.jump]);
  until(g, (q) => q.hero.grounded);
  until(g, (q) => q.hero.x >= 312, [SOLO.right]);
  until(g, (q) => q.foes.some((e) => e.y > 150 && e.x > 280 && e.x < 296));
  until(g, (q) => q.hero.grounded && q.hero.y > 150, [SOLO.right]);
  snowNearest(g);
  if (pack) packTo(g, GIANT);
  const ready = g.getState();
  push(g);
  untilGone(g);
  return { g, h, ready, after: g.getState() };
}

function bankRun(stage) {
  const { g, h } = start({ floor: 5 });
  const upper = (q) => q.foes.find((e) => e.y < 190 && e.x < 200);
  step(g, 1.05);
  until(g, (q) => q.hero.x <= 58, [SOLO.left]);
  until(g, (q) => upper(q).x > 140);
  step(g, 0.5, [SOLO.jump], [SOLO.jump]);
  until(g, (q) => q.hero.grounded);
  snowNearest(g);
  if (stage) packTo(g, stage);
  const ready = g.getState();
  const mark = h.sounds.length;
  push(g);
  untilGone(g);
  return { g, h, ready, heard: since(h, mark), after: g.getState() };
}

const COAL_FLOOR = FLOORS.findIndex((f) => f.coals) + 1;
function coalBall(where, options = {}) {
  const run = start({ floor: COAL_FLOOR, ...options });
  const { g } = run;
  const ground = (q) => q.foes.find((e) => e.y > 240);
  step(g, 1.05);
  if (where === 'on') until(g, (q) => q.hero.x >= 300, [SOLO.right]);
  else {
    until(g, (q) => q.hero.x <= 70, [SOLO.left]);
    assert.ok(
      until(g, (q) => ground(q).x < 190, [], 40),
      'the ground foe walked off the coals',
    );
  }
  const ball = snowNearest(g);
  assert.equal(ball.hot, where === 'on', `the ball rests ${where} the coals`);
  return { ...run, ball };
}

function walkFinite(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is finite`);
  else if (Array.isArray(value)) value.forEach((v, i) => walkFinite(v, `${path}[${i}]`));
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) walkFinite(v, `${path}.${k}`);
}

function recorder() {
  const ctx = mockContext();
  const texts = [];
  const shifts = [];
  let bad = 0;
  ctx.fillText = (str) => texts.push(String(str));
  ctx.translate = (x, y) => shifts.push([x, y]);
  ctx.fillRect = (...box) => {
    if (!box.every(Number.isFinite)) bad++;
  };
  return { ctx, texts, shifts, bad: () => bad };
}

test('identity: the signature and the voice are declared and well formed', () => {
  assert.deepEqual(meta.signature.name, { en: 'Overpack', zh: '滚大雪球' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && en !== zh);
  assert.match(en, /throwing snow at a resting snowball/);
  assert.match(en, /clock/);
  assert.match(zh, /投雪/);
  assert.match(zh, /时间/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'triangle');
  assert.equal(meta.audio.pitch, 1.3);
  const own = Object.keys(meta.audio.cues).filter((name) => !Object.hasOwn(SHARED_SOUNDS, name));
  assert.deepEqual([...own].sort(), [...OWN_CUES].sort());
  assert.ok(own.length >= 3 && own.length <= 8);
  const first = (name) => meta.audio.cues[name][0][0];
  assert.ok(first('pack1') < first('pack2') && first('pack2') < first('pack3'), 'thuds rise');
  assert.ok(
    meta.audio.cues.rumble.every(([from, to]) => from < 120 && to < 120),
    'the rumble stays low',
  );
  assert.ok(meta.audio.cues.rumble.length >= 3 && meta.audio.cues.shatter.length >= 3);
  assert.ok(
    meta.keys.some((k) => /Overpack/.test(k.label.en) && /滚大雪球/.test(k.label.zh)),
    'the key guide lists the mechanic',
  );
  for (const list of [meta.touchControls, meta.multiplayerTouchControls])
    for (const c of list)
      assert.match(
        c.code,
        /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/,
      );
  assert.ok(meta.touchControls.some((c) => c.code === 'KeyX' && c.label.zh === '投雪'));
  for (const code of ['KeyF', 'Comma'])
    assert.ok(meta.multiplayerTouchControls.some((c) => c.code === code && c.label.en === 'Snow'));
  assert.equal(Object.isFrozen(OVERPACK), true);
  assert.deepEqual(
    [OVERPACK.stages, OVERPACK.hits, [...OVERPACK.sizes], [...OVERPACK.bounces]],
    [3, 4, [22, 28, 34, 40], [4, 5, 6, 7]],
  );
  assert.equal(OVERPACK.sizes[0], RULES.ballSize);
  assert.equal(OVERPACK.bounces[0], RULES.ballBounces);
});

test('identity: throws at a resting ball pack it, by keyboard and by the touch code, four per stage', () => {
  const { g, h, ball } = pit();
  assert.deepEqual([ball.stage, ball.pack, ball.w, ball.h], [0, 0, RULES.ballSize, RULES.ballSize]);
  assert.equal(ball.bouncesLeft, RULES.ballBounces);
  const view = g.getState().overpack;
  assert.deepEqual(view.focus, { id: ball.id, stage: 0, pack: 0, mode: 'rest', canGrow: true });
  assert.deepEqual([view.stages, view.hits], [OVERPACK.stages, OVERPACK.hits]);
  const base = feet(ball);
  const centre = mid(ball);
  const mark = h.sounds.length;
  step(g, 3);
  g.update(1 / HZ, input(['KeyJ'], ['KeyJ']));
  step(g, 0.6);
  let now = ballOf(g);
  assert.deepEqual([now.stage, now.pack, now.w], [0, 1, RULES.ballSize], 'the keyboard key packs');
  assert.ok(now.life > RULES.ballRest - 0.7, 'and still tops up the thaw clock');
  assert.deepEqual(since(h, mark), ['shoot', 'pack1']);
  g.update(1 / HZ, input(['KeyX'], ['KeyX']));
  step(g, 0.6);
  now = ballOf(g);
  assert.deepEqual([now.stage, now.pack], [0, 2], 'the touch button code packs too');
  const seen = [];
  for (let n = 0; n < 12 * HZ && ballOf(g).stage < GIANT; n++) {
    g.update(1 / HZ, input(['KeyX']));
    const b = ballOf(g);
    const key = `${b.stage}/${b.pack}`;
    if (seen.at(-1) !== key) seen.push(key);
    assert.equal(b.w, OVERPACK.sizes[b.stage]);
    assert.equal(b.h, OVERPACK.sizes[b.stage]);
    assert.equal(b.bouncesLeft, OVERPACK.bounces[b.stage]);
    assert.ok(Math.abs(feet(b) - base) < 1e-6, 'the ball grows upward from where it rests');
    assert.ok(Math.abs(mid(b) - centre) <= OVERPACK.sizes[GIANT], 'and stays in place');
    assert.equal(b.mode, 'rest');
  }
  assert.deepEqual(seen, [
    '0/2',
    '0/3',
    '1/0',
    '1/1',
    '1/2',
    '1/3',
    '2/0',
    '2/1',
    '2/2',
    '2/3',
    '3/0',
  ]);
  step(g, 0.5);
  now = ballOf(g);
  assert.deepEqual([now.stage, now.w, now.bouncesLeft], [3, 40, 7]);
  assert.deepEqual(g.getState().overpack.focus, {
    id: ball.id,
    stage: 3,
    pack: 0,
    mode: 'rest',
    canGrow: false,
  });
  assert.equal(now.canGrow, false, 'a full giant has nothing left to grow');
  const cues = since(h, mark).filter((n) => n !== 'shoot');
  assert.deepEqual(cues.slice(0, FULL_PACK), [
    'pack1',
    'pack1',
    'pack1',
    'grow',
    'pack2',
    'pack2',
    'pack2',
    'grow',
    'pack3',
    'pack3',
    'pack3',
    'grow',
  ]);
  assert.equal(g.getState().stats.overpacked, 3);
  assert.equal(g.getState().score, 0, 'packing itself is worth nothing');
});

test('identity: a giant ball outlasts a plain one, and packing it costs clock', () => {
  const plain = pitRoll(false);
  const giant = pitRoll(true);
  assert.deepEqual(
    [plain.rolling.w, plain.rolling.stage, plain.rolling.bounces + plain.rolling.bouncesLeft],
    [22, 0, 4],
  );
  assert.deepEqual(
    [giant.rolling.w, giant.rolling.stage, giant.rolling.bounces + giant.rolling.bouncesLeft],
    [40, 3, 7],
  );
  assert.equal(count(plain.heard, 'bounce') + count(plain.heard, 'shatter'), RULES.ballBounces);
  assert.equal(count(giant.heard, 'bounce') + count(giant.heard, 'shatter'), OVERPACK.bounces[3]);
  assert.equal(count(plain.heard, 'shatter'), 1);
  assert.equal(count(giant.heard, 'shatter'), 1);
  assert.ok(plain.heard.includes('move') && !plain.heard.includes('rumble'));
  assert.ok(giant.heard.includes('rumble') && !giant.heard.includes('move'));
  assert.equal(plain.after.stats.giants, 0);
  assert.equal(giant.after.stats.giants, 1);
  assert.equal(plain.ready.score, 0);
  assert.equal(giant.ready.score, 0, 'the extra throws earned nothing by themselves');
  const spent = giant.ready.floorTime - plain.ready.floorTime;
  assert.ok(
    spent >= (FULL_PACK - 1) * RULES.shotCooldown,
    `packing took ${spent.toFixed(2)} s of the floor clock`,
  );
  assert.ok(Math.abs(plain.ready.hurry.left - giant.ready.hurry.left - spent) < 1e-6);
  assert.ok(giant.ready.hurry.wraithIn < plain.ready.hurry.wraithIn);
  assert.equal(plain.ready.foes.length, 1);
  assert.equal(giant.ready.foes.length, 1, 'the other foe kept roaming meanwhile');
  assert.notEqual(giant.ready.foes[0].x, plain.ready.foes[0].x);
});

test('identity: one giant ball fells the Kiln Golem where a plain ball only halves it', () => {
  const plain = golemRun(false);
  const giant = golemRun(true);
  assert.equal(BOSSES.golem.hp, 4);
  assert.equal(plain.ready.boss.hp, 4);
  assert.equal(giant.ready.boss.hp, 4);
  assert.equal(plain.after.boss.hp, 2, 'a plain ball strikes twice in its four bounces');
  assert.ok(
    giant.after.boss === null || giant.after.boss.hp === 0,
    'a giant ball strikes four times in its seven',
  );
  assert.ok(giant.after.score > plain.after.score);
  assert.ok(giant.ready.floorTime - plain.ready.floorTime >= (FULL_PACK - 1) * RULES.shotCooldown);
  assert.deepEqual([plain.after.lives, giant.after.lives], [RULES.lives, RULES.lives]);
  step(giant.g, 4);
  assert.equal(giant.g.getState().floor, 11, 'the floor clears on that one ball');
  assert.equal(plain.g.getState().floor, 10);
});

test('identity: only a full giant spans a one-tile gap, so it chains a foe the others never reach', () => {
  const [plain, huge, giant] = [0, 2, 3].map(bankRun);
  for (const run of [plain, huge, giant]) {
    assert.equal(run.ready.foes.length, 2);
    assert.equal(run.ready.hero.y + run.ready.hero.h, RULES.top + 7 * RULES.tile, 'on the plank');
    assert.equal(run.after.lives, RULES.lives);
  }
  assert.deepEqual([plain.after.chain.best, plain.after.foes.length], [1, 2]);
  assert.deepEqual([huge.after.chain.best, huge.after.foes.length], [1, 2]);
  assert.deepEqual([giant.after.chain.best, giant.after.foes.length], [2, 1]);
  assert.equal(giant.after.stats.defeated, 2);
  assert.equal(count(giant.heard, 'hit'), 2, 'the foe inside and the one across the gap');
  assert.ok(giant.after.score >= 100 + 2 * 100, 'the second foe pays double on the chain');
  assert.ok(giant.ready.floorTime > huge.ready.floorTime);
  assert.ok(huge.ready.floorTime > plain.ready.floorTime);
});

test('identity: on hot coals the packing melts as it is thrown on, beside them it does not', () => {
  assert.equal(COAL_FLOOR, 31);
  assert.deepEqual([OVERPACK.coalMelt, OVERPACK.meltTip], [2, 5]);
  const cold = coalBall('off');
  let mark = cold.h.sounds.length;
  let t0 = cold.g.getState().time;
  until(cold.g, (q) => q.balls[0].stage >= 1, [SOLO.snow]);
  const coldTime = cold.g.getState().time - t0;
  assert.deepEqual(
    since(cold.h, mark).filter((n) => n !== 'shoot'),
    ['pack1', 'pack1', 'pack1', 'grow'],
    'beside the coals a stage still costs four hits',
  );
  assert.equal(cold.g.getState().overpack.tip.key, 'kick');
  step(cold.g, 2);
  const kept = ballOf(cold.g);
  assert.deepEqual([kept.stage, kept.heat, kept.hot, kept.w], [1, 0, false, 28]);
  assert.equal(Number.isInteger(kept.pack), true, 'nothing melts off the coals');
  assert.equal(cold.g.getState().stats.melted, 0);

  const hot = coalBall('on');
  assert.equal(hot.g.getState().overpack.tip.key, 'grow', 'packing on coals is still offered');
  mark = hot.h.sounds.length;
  t0 = hot.g.getState().time;
  let dipped = false;
  let before = ballOf(hot.g).pack;
  for (let n = 0; n < 10 * HZ && ballOf(hot.g).stage < 1; n++) {
    hot.g.update(1 / HZ, input([SOLO.snow]));
    const now = ballOf(hot.g);
    if (now.stage < 1 && now.pack < before) dipped = true;
    before = now.pack;
  }
  const hotTime = hot.g.getState().time - t0;
  const packs = count(since(hot.h, mark), 'pack1');
  assert.equal(ballOf(hot.g).stage, 1, 'steady throwing still outpaces the coals');
  assert.ok(dipped, 'the packing visibly melts between hits');
  assert.ok(packs >= 5, `${packs} hits for one stage on coals instead of three`);
  assert.ok(
    hotTime > coldTime + 0.4,
    `${hotTime.toFixed(2)} s on coals, ${coldTime.toFixed(2)} s off`,
  );
  const tip = hot.g.getState().overpack.tip;
  assert.equal(tip.key, 'melt');
  assert.match(tip.en, /Coals melt the packing/);
  assert.match(tip.zh, /炭火/);
  assert.ok(CJK.test(tip.zh) && !CJK.test(tip.en) && tip.en.length <= 44);
  const shot = recorder();
  hot.g.draw(shot.ctx);
  assert.ok(shot.texts.includes(tip.en));
  assert.equal(shot.bad(), 0);
  mark = hot.h.sounds.length;
  let popped = false;
  let rose = true;
  let heat = 0;
  for (let n = 0; n < 4 * HZ && ballOf(hot.g)?.stage === 1; n++) {
    hot.g.update(1 / HZ, input([]));
    const now = ballOf(hot.g);
    if (now?.stage === 1) {
      rose &&= now.heat >= heat && now.heat < OVERPACK.hits;
      heat = now.heat;
    }
  }
  assert.ok(
    rose && heat > OVERPACK.hits - 0.2,
    'the coals heat the ball through before a stage goes',
  );
  const melted = ballOf(hot.g);
  assert.deepEqual([melted.stage, melted.w, melted.heat, melted.mode], [0, 22, 0, 'rest']);
  assert.equal(feet(melted), feet(hot.ball), 'it shrinks onto the same footing');
  assert.equal(hot.g.getState().stats.melted, 1);
  assert.deepEqual(since(hot.h, mark), ['thaw']);
  for (let n = 0; n < 20; n++) {
    const frame = recorder();
    hot.g.draw(frame.ctx);
    popped ||= frame.texts.includes('Melting!');
    hot.g.update(1 / HZ, input([]));
  }
  assert.ok(popped, 'the lost stage is called out');
  assert.ok(
    until(hot.g, (q) => !q.balls.length, [], 2),
    'and the ball breaks open soon after',
  );
  assert.equal(count(since(hot.h, mark), 'thaw'), 2);
  assert.equal(hot.g.getState().foes.length, 3);
  assert.equal(hot.g.getState().score, 0);
});

test('identity: a plain ball on hot coals is the expansion ball: it only breaks open sooner', () => {
  const { g, h, ball } = coalBall('on');
  const mark = h.sounds.length;
  const started = g.getState().time;
  let size = true;
  for (let n = 0; n < 4 * HZ && g.getState().balls.length; n++) {
    g.update(1 / HZ, input([]));
    const now = ballOf(g);
    if (now) size &&= now.w === 22 && now.stage === 0 && now.heat === 0 && now.hot === true;
  }
  assert.ok(size, 'no stage, no heat, no shrinking');
  assert.equal(g.getState().balls.length, 0);
  const waited = g.getState().time - started;
  assert.ok(
    waited < ball.life / RULES.coalBallMul + 0.1 && waited < RULES.ballRest / 2,
    `it broke open after ${waited.toFixed(2)} s`,
  );
  assert.deepEqual(since(h, mark), ['thaw']);
  assert.equal(g.getState().stats.melted, 0);
  assert.equal(g.getState().foes.length, 3);
});

test('identity: a giant rolled across hot coals steams down stage by stage and breaks sooner', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = coalBall('off', { lang });
    packTo(g, GIANT);
    const giant = ballOf(g);
    assert.deepEqual([giant.stage, giant.hot, giant.heat], [3, false, 0]);
    const mark = h.sounds.length;
    push(g);
    const stages = [3];
    let wasHot = false;
    let popped = false;
    for (let n = 0; n < 60 * HZ && g.getState().balls.length; n++) {
      g.update(1 / HZ, input([]));
      const now = ballOf(g);
      if (!now) break;
      assert.equal(now.w, OVERPACK.sizes[now.stage]);
      assert.ok(now.bouncesLeft >= 1, 'a rolling ball always has its last hit left');
      assert.ok(now.heat >= 0 && now.heat < OVERPACK.hits);
      if (now.stage !== stages.at(-1)) {
        assert.equal(now.stage, stages.at(-1) - 1, 'one stage at a time');
        assert.ok(wasHot, 'a stage only goes while the ball is on the coals');
        assert.equal(now.mode, 'roll');
        stages.push(now.stage);
      }
      if (!now.hot) assert.equal(now.stage, stages.at(-1));
      wasHot = now.hot;
      if (n % 6 === 0) {
        const frame = recorder();
        g.draw(frame.ctx);
        assert.equal(frame.bad(), 0);
        popped ||= frame.texts.includes(lang === 'zh' ? '融化了！' : 'Melting!');
      }
    }
    const heard = since(h, mark);
    assert.ok(stages.length >= 3, `the giant melted through stages ${stages.join(' > ')}`);
    assert.equal(count(heard, 'thaw'), stages.length - 1);
    assert.equal(g.getState().stats.melted, stages.length - 1);
    const hits = count(heard, 'bounce') + count(heard, 'shatter');
    assert.equal(count(heard, 'shatter'), 1);
    assert.equal(hits, OVERPACK.bounces[stages.at(-1)], 'it breaks on the smaller ball it became');
    assert.ok(hits < OVERPACK.bounces[GIANT]);
    assert.ok(popped, `${lang}: the melt is called out`);
    assert.equal(g.getState().lives, RULES.lives);
  }
});

test('identity: floors 31-40 keep the frost look, glow with coals and offer Overpack', () => {
  assert.equal(FLOORS.length, 40);
  for (let floor = 31; floor <= FLOORS.length; floor++) {
    for (const lang of ['en', 'zh']) {
      const { g, h } = start({ floor, lang });
      const fills = [];
      const ctx = new Proxy(mockContext(), {
        set: (t, p, v) => {
          if (p === 'fillStyle') fills.push(v);
          t[p] = v;
          return true;
        },
      });
      const s = g.getState();
      assert.equal(s.floor, floor);
      const tiles = s.coals.reduce((n, c) => n + c.c1 - c.c0 + 1, 0);
      assert.ok(tiles >= 3);
      g.draw(ctx);
      step(g, 1.2);
      g.draw(ctx);
      assert.equal(count(fills, '#ff5a1f'), 2 * tiles, 'every coal tile glows once a frame');
      assert.ok(fills.includes('#f4fbff'), 'snow caps and flakes are still there');
      assert.ok(!fills.includes('#15110f'), 'the old ash backdrop is gone');
      assert.deepEqual(
        [s.overpack.stages, s.overpack.hits, s.overpack.tip, s.overpack.focus],
        [OVERPACK.stages, OVERPACK.hits, null, null],
      );
      assert.equal(h.ends.length, 0);
    }
  }
  const menu = harness();
  menu.env.progress = { unlocked: () => 40, unlock() {} };
  const shot = recorder();
  createGame(menu.env).draw(shot.ctx);
  for (const n of [1, 31, 40]) assert.ok(shot.texts.includes(`${n}`));
  assert.equal(shot.bad(), 0);
});

test('identity: 30, 60 and 120 Hz runs agree exactly while coals melt a packed ball', () => {
  const frames = [];
  const lead = start({ floor: COAL_FLOOR });
  const play = (held) => {
    frames.push(held);
    lead.g.update(1 / 30, input(held));
  };
  for (let n = 0; n < 32; n++) play([]);
  for (let n = 0; n < 300 && lead.g.getState().hero.x < 300; n++) play([SOLO.right]);
  for (let n = 0; n < 900 && !lead.g.getState().balls.length; n++) play(snowStep(lead.g));
  for (let n = 0; n < 300 && lead.g.getState().balls[0].stage < 1; n++) play([SOLO.snow]);
  const meltingAt = frames.length + 30;
  for (let n = 0; n < 150; n++) play([]);
  const end = lead.g.getState();
  assert.deepEqual([end.stats.overpacked, end.stats.melted, end.balls.length], [1, 1, 0]);
  const replay = (hz) => {
    const { g, h } = start({ floor: COAL_FLOOR });
    const shots = [];
    frames.forEach((held, i) => {
      for (let k = 0; k < hz / 30; k++) g.update(1 / hz, input(held));
      if (i + 1 === meltingAt) shots.push(JSON.stringify(g.getState()));
    });
    shots.push(JSON.stringify(g.getState()));
    return { shots, sounds: h.sounds.join(' ') };
  };
  const [a, b, c] = [30, 60, 120].map(replay);
  const midway = JSON.parse(a.shots[0]).balls[0];
  assert.ok(midway.stage === 1 && midway.hot && midway.heat > 0, 'the checkpoint is mid-melt');
  assert.deepEqual(b.shots, a.shots);
  assert.deepEqual(c.shots, a.shots);
  assert.equal(b.sounds, a.sounds);
  assert.equal(c.sounds, a.sounds);
  assert.equal(a.shots[1], JSON.stringify(end));
});

test('identity: a half-packed ball left alone thaws on the usual clock and the work is lost', () => {
  const { g, h, ball } = pit();
  packTo(g, 1);
  g.update(1 / HZ, input(['KeyX'], ['KeyX']));
  step(g, 0.6);
  const packed = ballOf(g);
  assert.deepEqual([packed.stage, packed.pack, packed.holds], [1, 1, 'walker']);
  const mark = h.sounds.length;
  assert.ok(until(g, (q) => q.balls[0]?.wobbling, [], 8));
  assert.equal(ballOf(g).stage, 1, 'a wobbling ball keeps its size');
  assert.ok(until(g, (q) => !q.balls.length, [], 3));
  const s = g.getState();
  assert.ok(since(h, mark).includes('thaw'));
  assert.equal(s.overpack.focus, null);
  const freed = s.foes.find((e) => e.snow > 0);
  assert.ok(freed && freed.kind === 'walker', 'the foe is out again');
  assert.ok(freed.snow <= RULES.ballBreakSnow);
  assert.equal(s.score, 0);
  const again = snowNearest(g);
  assert.notEqual(again.id, ball.id);
  assert.deepEqual([again.stage, again.pack, again.w, again.bouncesLeft], [0, 0, 22, 4]);
  assert.equal(g.getState().stats.overpacked, 1);
});

test('identity: limits: three stages, the throw cooldown, no packing a rolling ball, no score', () => {
  const { g, h, ball } = pit();
  const t0 = g.getState().time;
  packTo(g, GIANT);
  const held = g.getState().time - t0 - 0.5;
  assert.ok(
    held >= (FULL_PACK - 1) * RULES.shotCooldown,
    `twelve hits took ${held.toFixed(2)} s: the throw cooldown still rules`,
  );
  const mark = h.sounds.length;
  step(g, 2, ['KeyX']);
  step(g, 0.5);
  const full = ballOf(g);
  assert.deepEqual(
    [full.id, full.stage, full.pack, full.w, full.bouncesLeft],
    [ball.id, 3, 0, 40, 7],
  );
  assert.ok(full.life > RULES.ballRest - 0.7, 'more snow only resets the thaw clock');
  const extra = since(h, mark);
  assert.ok(count(extra, 'shoot') >= 8);
  for (const cue of [...PACK_CUES, 'grow']) assert.equal(count(extra, cue), 0, cue);
  assert.equal(g.getState().stats.overpacked, 3);
  assert.equal(g.getState().score, 0);

  const other = pit();
  packTo(other.g, 1);
  push(other.g);
  const rolling = ballOf(other.g);
  assert.deepEqual([rolling.mode, rolling.stage, rolling.pack], ['roll', 1, 0]);
  const from = other.h.sounds.length;
  const way = faceKey(SOLO, other.g.getState().hero, rolling);
  for (let n = 0; n < 6 * HZ && other.g.getState().balls.length; n++) {
    other.g.update(1 / HZ, input([n % 30 < 2 ? way : 'KeyX']));
    for (const b of other.g.getState().balls) {
      assert.equal(b.mode, 'roll');
      assert.deepEqual([b.stage, b.pack, b.w], [1, 0, 28], 'a rolling ball takes no more snow');
    }
  }
  const during = since(other.h, from);
  for (const cue of [...PACK_CUES, 'grow']) assert.equal(count(during, cue), 0, cue);
  assert.equal(other.g.getState().balls.length, 0);
  assert.equal(other.g.getState().stats.overpacked, 1);
  assert.equal(other.g.getState().overpack.focus, null);
});

function creepTo(g, px) {
  const gap = (q) => q.hero.x - (q.balls[0].x + q.balls[0].w);
  until(g, (q) => gap(q) < px + 12, [SOLO.left], 3);
  step(g, 0.2);
  for (let n = 0; n < 4 * HZ && gap(g.getState()) > px; n++)
    g.update(1 / HZ, input(n % 3 === 0 ? [SOLO.left] : []));
  step(g, 0.3);
  const s = g.getState();
  assert.ok(gap(s) > px - 1 && gap(s) <= px, `the hero stands ${gap(s).toFixed(2)} px away`);
  assert.equal(s.hero.face, -1);
  assert.equal(s.balls[0].mode, 'rest');
  return gap;
}

test('identity: holding the throw key packs a nearby ball to a giant without kicking it away', () => {
  for (const px of [9, 12, 15]) {
    const { g, h, ball } = pit();
    const gap = creepTo(g, px);
    const mark = h.sounds.length;
    for (let n = 0; n < 8 * HZ && ballOf(g)?.stage < GIANT; n++) {
      g.update(1 / HZ, input(['KeyX'], n === 0 ? ['KeyX'] : []));
      assert.equal(ballOf(g)?.mode, 'rest', `${px} px: the ball stays put while it is packed`);
    }
    step(g, 1, ['KeyX']);
    const giant = ballOf(g);
    assert.deepEqual(
      [giant.id, giant.stage, giant.w, giant.mode, giant.vx],
      [ball.id, 3, 40, 'rest', 0],
      `${px} px: a giant, still resting`,
    );
    assert.ok(gap(g.getState()) < 8, 'the grown ball now sits inside the kick reach');
    const heard = since(h, mark);
    assert.equal(count(heard, 'grow'), 3);
    for (const cue of ['rumble', 'move', 'bounce', 'shatter']) assert.equal(count(heard, cue), 0);
    assert.equal(g.getState().stats.giants, 0);
    step(g, 0.3);
    if (px === 12) {
      assert.ok(until(g, (q) => q.balls[0]?.mode === 'roll', [SOLO.left], 1));
      assert.ok(ballOf(g).vx < 0, 'walking into it still rolls it');
    } else {
      g.update(1 / HZ, input(['KeyX'], ['KeyX']));
      const kicked = ballOf(g);
      assert.deepEqual([kicked.mode, kicked.stage], ['roll', 3], 'a fresh press still kicks it');
      assert.ok(kicked.vx < 0);
    }
    assert.equal(since(h, mark).filter((n) => n === 'rumble').length, 1);
    assert.equal(g.getState().stats.giants, 1);
  }

  const plain = pit();
  const gap = creepTo(plain.g, 20);
  assert.equal(ballOf(plain.g).pack + ballOf(plain.g).stage, 0);
  until(plain.g, (q) => gap(q) < 7.5, [SOLO.left], 1);
  step(plain.g, 0.3);
  assert.equal(ballOf(plain.g).mode, 'rest');
  const from = plain.h.sounds.length;
  step(plain.g, 2 / HZ, ['KeyX']);
  assert.equal(
    ballOf(plain.g).mode,
    'roll',
    'a ball nobody packed is kicked by a held key as before',
  );
  assert.deepEqual(since(plain.h, from).slice(0, 2), ['hit', 'move']);

  const tapper = pit();
  creepTo(tapper.g, 9);
  for (let n = 0; n < 12 && ballOf(tapper.g)?.mode === 'rest'; n++) {
    tapper.g.update(1 / HZ, input(['KeyX'], ['KeyX']));
    step(tapper.g, 0.35);
  }
  const tapped = ballOf(tapper.g) ?? { mode: 'gone', stage: 1 };
  assert.ok(tapped.mode !== 'rest', 'separate presses are kicks once the ball is in reach');
  assert.equal(tapper.g.getState().stats.overpacked, 1);
});

test('identity: a ball under the top band has no room to grow and the game says so', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = start({ floor: 21, seed: 2, lang });
    const top = (q) => q.foes.find((e) => e.kind === 'walker' && e.y < 60);
    const mid4 = (q) => q.foes.find((e) => e.kind === 'walker' && e.y > 90 && e.y < 130);
    step(g, 1.05);
    until(g, (q) => q.hero.x <= 146, [SOLO.left]);
    assert.ok(until(g, (q) => top(q).x < 60 && top(q).dir < 0 && mid4(q).x > 240));
    for (let hop = 0; hop < 3; hop++) {
      step(g, 0.5, [SOLO.jump], [SOLO.jump]);
      until(g, (q) => q.hero.grounded);
    }
    assert.equal(feet(g.getState().hero), RULES.top + RULES.tile, 'on the top plank');
    const ball = snowNearest(g);
    assert.equal(feet(ball), RULES.top + RULES.tile);
    assert.ok(ball.y - (OVERPACK.sizes[1] - OVERPACK.sizes[0]) < RULES.top, 'no headroom');
    let s = g.getState();
    assert.equal(ball.canGrow, false);
    assert.deepEqual([ball.stage, ball.pack, ball.w], [0, 0, 22]);
    assert.equal(s.overpack.tip, null, 'no tip asks for throws that cannot work');
    assert.equal(s.overpack.learned, false);
    if (s.overpack.focus) assert.equal(s.overpack.focus.canGrow, false);
    assert.equal(s.message, null);
    const quiet = recorder();
    g.draw(quiet.ctx);
    assert.ok(!quiet.texts.some((t) => /Keep throwing|继续投雪/.test(t)));
    const mark = h.sounds.length;
    step(g, 2.4);
    g.update(1 / HZ, input(['KeyX'], ['KeyX']));
    step(g, 0.5);
    s = g.getState();
    assert.deepEqual(since(h, mark), ['shoot', 'hit'], 'the first wasted throw is answered');
    assert.match(s.message.en, /No room here/);
    assert.match(s.message.zh, /空间不够/);
    assert.ok(CJK.test(s.message.zh) && !CJK.test(s.message.en));
    assert.ok(s.status[lang].includes(s.message[lang]));
    const shot = recorder();
    g.draw(shot.ctx);
    assert.ok(shot.texts.includes(s.message[lang]), `${lang}: the notice is drawn`);
    assert.equal(shot.bad(), 0);
    assert.deepEqual(
      [s.balls[0].stage, s.balls[0].pack, s.balls[0].w, s.balls[0].y],
      [0, 0, 22, ball.y],
    );
    assert.ok(s.balls[0].life > RULES.ballRest - 0.6, 'the throw still tops up the thaw clock');
    const from = h.sounds.length;
    step(g, 3.2, ['KeyX']);
    step(g, 0.5);
    s = g.getState();
    const later = since(h, from);
    assert.ok(count(later, 'shoot') >= 12);
    assert.deepEqual(
      later.filter((n) => n !== 'shoot'),
      [],
      'later throws are silent, not nagging',
    );
    assert.equal(s.message, null);
    assert.deepEqual(
      [s.balls[0].id, s.balls[0].stage, s.balls[0].pack, s.balls[0].w, s.balls[0].canGrow],
      [ball.id, 0, 0, 22, false],
    );
    assert.equal(s.overpack.tip, null);
    assert.deepEqual([s.stats.overpacked, s.score, s.lives], [0, 0, RULES.lives]);
    push(g);
    const rolling = ballOf(g);
    assert.deepEqual([rolling.mode, rolling.bounces + rolling.bouncesLeft], ['roll', 4]);
    assert.equal(h.ends.length, 0);
  }
});

test('identity: a ball that is never overpacked is the old ball', () => {
  const { g, h, ball, ready, rolling, heard, after } = pitRoll(false);
  assert.equal(ready.balls.length, 1);
  assert.deepEqual(
    [ball.w, ball.h, ball.stage, ball.pack, ball.bouncesLeft],
    [RULES.ballSize, RULES.ballSize, 0, 0, RULES.ballBounces],
  );
  assert.equal(rolling.vx !== 0 && Math.abs(rolling.vx) <= RULES.ballRoll, true);
  assert.equal(rolling.w, RULES.ballSize);
  for (const cue of [...PACK_CUES, 'grow', 'rumble', 'thaw'])
    assert.equal(count(h.sounds, cue), 0, cue);
  assert.equal(heard[0], 'hit');
  assert.equal(heard[1], 'move');
  assert.deepEqual([after.stats.overpacked, after.stats.giants, after.stats.shattered], [0, 0, 1]);
  assert.equal(after.overpack.learned, false);
  assert.ok(after.score >= 100, 'the launch still defeats the foe inside');
  assert.equal(g.getState().phase, 'playing');

  const topped = pit();
  step(topped.g, 2);
  topped.g.update(1 / HZ, input(['KeyX'], ['KeyX']));
  step(topped.g, 0.6);
  const once = ballOf(topped.g);
  assert.deepEqual([once.pack, once.stage, once.w, once.bouncesLeft], [1, 0, 22, 4]);
  assert.ok(once.life > RULES.ballRest - 0.7, 'one throw still only resets the thaw clock');
  const from = topped.h.sounds.length;
  push(topped.g);
  untilGone(topped.g);
  const log = since(topped.h, from);
  assert.equal(count(log, 'bounce') + count(log, 'shatter'), RULES.ballBounces);
  assert.ok(log.includes('move') && !log.includes('rumble'));
});

test('identity: the prompt teaches it on the first resting ball, then steps aside', () => {
  const fresh = start({ floor: 2 });
  step(fresh.g, 1.05);
  assert.deepEqual(
    [fresh.g.getState().overpack.tip, fresh.g.getState().overpack.learned],
    [null, false],
  );
  assert.equal(fresh.g.getState().overpack.focus, null);
  const { g, ball } = pit();
  let tip = g.getState().overpack.tip;
  assert.equal(tip.key, 'grow');
  assert.equal(tip.ball, ball.id);
  assert.match(tip.en, /Keep throwing \(X or J\)/);
  assert.match(tip.zh, /继续投雪（X或J）/);
  assert.ok(CJK.test(tip.zh) && !CJK.test(tip.en));
  assert.ok(tip.en.length <= 44 && tip.zh.length <= 24, 'short enough for one line');
  packTo(g, 1);
  tip = g.getState().overpack.tip;
  assert.equal(g.getState().overpack.learned, true);
  assert.equal(tip.key, 'kick');
  assert.match(tip.en, /bounce more/);
  assert.match(tip.zh, /反弹更多/);
  push(g);
  assert.equal(g.getState().overpack.tip, null, 'gone once the big ball is rolling');
  untilGone(g);
  step(g, 0.2);
  assert.equal(g.getState().overpack.focus, null);

  const patient = pit();
  for (let n = 0; n < 3; n++) {
    step(patient.g, 2.6);
    patient.g.update(1 / HZ, input(['KeyX'], ['KeyX']));
  }
  step(patient.g, 0.6);
  const s = patient.g.getState();
  assert.equal(s.balls[0].mode, 'rest');
  assert.deepEqual([s.balls[0].stage, s.balls[0].pack], [0, 3]);
  assert.ok(s.floorTime > OVERPACK.growTip);
  assert.equal(s.overpack.tip, null, `the tip retires after ${OVERPACK.growTip} s on screen`);
  assert.equal(s.overpack.learned, false);
  for (const [key, [en, zh]] of Object.entries(OVERPACK_TIPS))
    assert.ok(CJK.test(zh) && !CJK.test(en), key);
});

test('identity: it resets on a new floor and a new game, and the lesson is not repeated', () => {
  const { g, h } = pit();
  packTo(g, 2);
  assert.equal(ballOf(g).stage, 2);
  push(g);
  untilGone(g);
  assert.ok(
    until(g, (q) => q.hero.x >= 199, [SOLO.right]),
    'the hero reached the block',
  );
  step(g, 0.6, [SOLO.right, SOLO.jump], [SOLO.jump]);
  assert.ok(
    until(g, (q) => q.hero.grounded && q.hero.y < 210),
    'climbed onto it',
  );
  assert.ok(
    until(g, (q) => q.foes[0].x > 350),
    'waited for the far foe to walk off',
  );
  assert.ok(
    until(g, (q) => q.hero.grounded && q.hero.x > 264, [SOLO.right]),
    'and stepped down behind it',
  );
  const second = snowNearest(g);
  const view = g.getState().overpack;
  assert.deepEqual([view.focus.id, view.focus.stage], [second.id, 0]);
  assert.deepEqual([view.learned, view.tip], [true, null], 'a second ball brings no second lesson');
  packTo(g, 1);
  assert.equal(g.getState().overpack.tip, null);
  step(g, 0.6);
  const grown = g.getState().overpack.focus;
  assert.deepEqual([grown.id, grown.stage, grown.mode], [second.id, 1, 'rest']);
  const mark = h.sounds.length;
  const s0 = g.getState();
  const way = faceKey(SOLO, s0.hero, s0.balls[0]);
  assert.ok(
    until(g, (q) => q.cleared || q.floor === 3, [way]),
    'the floor cleared',
  );
  assert.ok(since(h, mark).includes('rumble'));
  assert.ok(until(g, (q) => q.floor === 3, [], 4));
  const next = g.getState();
  assert.deepEqual(next.balls, []);
  assert.deepEqual([next.overpack.focus, next.overpack.tip], [null, null]);
  assert.equal(next.overpack.learned, true);
  assert.equal(next.stats.overpacked, 3);
  assert.equal(h.ends.length, 0);

  const retry = pit();
  const again = retry.g.getState();
  assert.deepEqual([again.stats.overpacked, again.stats.giants], [0, 0]);
  assert.equal(again.overpack.learned, false);
  assert.equal(again.overpack.tip.key, 'grow');
  assert.deepEqual([again.balls[0].stage, again.balls[0].pack], [0, 0]);
});

test('identity: in co-op both heroes pack the same ball with their own keys', () => {
  const { g, h, ball } = pit({ mode: 2 });
  const tip = g.getState().overpack.tip;
  assert.equal(tip.key, 'grow');
  assert.match(tip.en, /\(F \/ ,\)/);
  assert.match(tip.zh, /（F \/ ,）/);
  const mark = h.sounds.length;
  for (const code of ['KeyX', 'KeyJ']) {
    g.update(1 / HZ, input([code], [code]));
    step(g, 0.5);
  }
  assert.equal(count(since(h, mark), 'shoot'), 0, 'solo keys do nothing in co-op');
  assert.equal(ballOf(g).pack, 0);
  for (let n = 0; n < 2; n++) {
    g.update(1 / HZ, input(['KeyF'], ['KeyF']));
    step(g, 0.6);
  }
  assert.deepEqual([ballOf(g).stage, ballOf(g).pack], [0, 2], 'player one packed twice');
  const s = g.getState();
  const way = mid(ball) < mid(s.hero2) ? 'ArrowLeft' : 'ArrowRight';
  if (s.hero2.face !== (way === 'ArrowLeft' ? -1 : 1)) g.update(1 / HZ, input([way]));
  for (let n = 0; n < 2; n++) {
    g.update(1 / HZ, input(['Comma'], ['Comma']));
    step(g, 0.8);
  }
  const grown = ballOf(g);
  assert.deepEqual([grown.stage, grown.pack, grown.w], [1, 0, 28], 'player two finished the stage');
  assert.deepEqual(
    since(h, mark).filter((n) => n !== 'shoot'),
    ['pack1', 'pack1', 'pack1', 'grow'],
  );
  assert.equal(g.getState().stats.overpacked, 1);
  assert.equal(g.getState().overpack.tip.key, 'kick');
  const lives = [g.getState().lives, g.getState().lives2];
  assert.deepEqual(lives, [RULES.lives, RULES.lives]);
  const gap = (q) => q.hero.x - (q.balls[0].x + q.balls[0].w);
  until(g, (q) => gap(q) < 16, ['KeyA'], 3);
  for (let n = 0; n < 3 * HZ && gap(g.getState()) >= 6; n++)
    g.update(1 / HZ, input(n % 3 === 0 ? ['KeyA'] : []));
  step(g, 0.3);
  const near = g.getState();
  assert.ok(gap(near) > 0 && gap(near) < 8, `player one stands ${gap(near).toFixed(1)} px away`);
  assert.equal(near.balls[0].mode, 'rest', 'standing next to it does not roll it');
  const before = h.sounds.length;
  g.update(1 / HZ, input(['KeyF'], ['KeyF']));
  const kicked = ballOf(g);
  assert.deepEqual([kicked.mode, kicked.stage, kicked.bouncesLeft], ['roll', 1, 5]);
  assert.ok(kicked.vx < 0, 'the throw key kicks a ball right in front of the hero');
  assert.deepEqual(since(h, before).slice(0, 2), ['rumble', 'hit']);
  assert.equal(g.getState().overpack.tip, null);
});

test('identity: 30, 60 and 120 Hz runs agree exactly while a ball is packed, rolled and broken', () => {
  const frames = [];
  const lead = start({ floor: 2 });
  const play = (held) => {
    frames.push(held);
    lead.g.update(1 / 30, input(held));
  };
  for (let n = 0; n < 32; n++) play([]);
  for (let n = 0; n < 900 && !lead.g.getState().balls.length; n++) play(snowStep(lead.g));
  for (let n = 0; n < 15; n++) play([]);
  const s = lead.g.getState();
  const way = faceKey(SOLO, s.hero, s.balls[0]);
  if (s.hero.face !== (way === SOLO.left ? -1 : 1)) play([way]);
  for (let n = 0; n < 600 && lead.g.getState().balls[0].stage < GIANT; n++) play(['KeyX']);
  for (let n = 0; n < 15; n++) play([]);
  for (let n = 0; n < 300 && lead.g.getState().balls[0].mode === 'rest'; n++) play([way]);
  const rollingAt = frames.length + 6;
  for (let n = 0; n < 1200 && lead.g.getState().balls.length; n++) play([]);
  for (let n = 0; n < 30; n++) play([]);
  const end = lead.g.getState();
  assert.equal(end.stats.giants, 1);
  assert.equal(end.stats.shattered, 1);
  assert.equal(end.stats.overpacked, 3);
  const replay = (hz) => {
    const { g, h } = start({ floor: 2 });
    const shots = [];
    frames.forEach((held, i) => {
      for (let k = 0; k < hz / 30; k++) g.update(1 / hz, input(held));
      if (i + 1 === rollingAt) shots.push(JSON.stringify(g.getState()));
    });
    shots.push(JSON.stringify(g.getState()));
    return { shots, sounds: h.sounds.join(' ') };
  };
  const [a, b, c] = [30, 60, 120].map(replay);
  assert.equal(
    JSON.parse(a.shots[0]).balls[0].stage,
    3,
    'the giant ball is rolling at the checkpoint',
  );
  assert.equal(JSON.parse(a.shots[0]).balls[0].mode, 'roll');
  assert.deepEqual(b.shots, a.shots);
  assert.deepEqual(c.shots, a.shots);
  assert.equal(b.sounds, a.sounds);
  assert.equal(c.sounds, a.sounds);
  assert.equal(a.shots[1], JSON.stringify(end));
});

test('identity: every cue of its own is played by something a player can do', () => {
  const heard = new Set();
  const giant = pitRoll(true);
  giant.h.sounds.forEach((n) => heard.add(n));
  const { g, h } = pit();
  until(g, (q) => !q.balls.length, [], 8);
  h.sounds.forEach((n) => heard.add(n));
  for (const cue of [...OWN_CUES, 'shoot', 'hit']) assert.ok(heard.has(cue), cue);
  for (const name of heard)
    assert.ok(
      Object.hasOwn(meta.audio.cues, name) || Object.hasOwn(SHARED_SOUNDS, name),
      `${name} is a declared sound`,
    );
  const order = giant.heard.filter((n) => ['rumble', 'bounce', 'shatter'].includes(n));
  assert.equal(order[0], 'rumble');
  assert.equal(order.at(-1), 'shatter');
  const { g: quick, h: log } = pit();
  const mark = log.sounds.length;
  step(quick, 3, ['KeyX']);
  assert.ok(since(log, mark).length <= 3 * 10, 'a few sounds a second at most');
});

test('identity: drawing shows the tip, the stage pips, the wake and the shake in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = pit({ lang });
    const opening = recorder();
    createGame(harness({ lang }).env).draw(opening.ctx);
    assert.equal(opening.bad(), 0);
    let shot = recorder();
    g.draw(shot.ctx);
    const grow = g.getState().overpack.tip[lang];
    assert.ok(shot.texts.includes(grow), `${lang}: the grow tip is drawn`);
    assert.equal(shot.bad(), 0);
    assert.equal(shot.shifts.length, 0);
    const way = faceKey(SOLO, g.getState().hero, ballOf(g));
    if (g.getState().hero.face !== (way === SOLO.left ? -1 : 1)) g.update(1 / HZ, input([way]));
    let popped = false;
    for (let n = 0; n < 12 * HZ && ballOf(g).stage < GIANT; n++) {
      g.update(1 / HZ, input(['KeyX']));
      shot = recorder();
      g.draw(shot.ctx);
      assert.equal(shot.bad(), 0);
      popped ||= shot.texts.includes(lang === 'zh' ? '巨型雪球！' : 'GIANT!');
    }
    assert.ok(popped, `${lang}: the stage pop is drawn`);
    assert.ok(shot.texts.includes(g.getState().overpack.tip[lang]), `${lang}: the kick tip`);
    assert.ok(shot.texts.every((t) => t.length > 0));
    push(g);
    let shaken = 0;
    for (let n = 0; n < 40 * HZ && (g.getState().balls.length || n < 30); n++) {
      g.update(1 / HZ, input([]));
      shot = recorder();
      g.draw(shot.ctx);
      assert.equal(shot.bad(), 0);
      if (!g.getState().balls.length) {
        shaken += shot.shifts.length;
        for (const [x, y] of shot.shifts) assert.ok(Math.abs(x) <= 3 && Math.abs(y) <= 1);
      } else assert.equal(shot.shifts.length, 0, 'no shake before the ball breaks');
    }
    assert.ok(shaken > 0, `${lang}: the screen shakes when the giant ball shatters`);
    step(g, 1);
    shot = recorder();
    g.draw(shot.ctx);
    assert.equal(shot.shifts.length, 0, 'and settles again');
    assert.equal(h.ends.length, 0);
  }
  const coop = pit({ mode: 2, lang: 'zh' });
  const shot = recorder();
  coop.g.draw(shot.ctx);
  assert.ok(shot.texts.includes(coop.g.getState().overpack.tip.zh));
  assert.equal(shot.bad(), 0);
});

test('identity: long seeded play that overpacks stays finite, bounded and ends at most once', () => {
  let grown = 0;
  let giants = 0;
  for (const [floor, seed, mode] of [
    [1, 11, 1],
    [2, 12, 1],
    [3, 13, 1],
    [6, 14, 1],
    [2, 15, 2],
    [10, 16, 1],
    [13, 17, 2],
    [31, 18, 1],
    [33, 19, 1],
    [36, 20, 2],
    [40, 21, 1],
  ]) {
    const { g, h } = start({ floor, seed, mode });
    const rnd = seeded(seed * 31 + 7);
    const keys = mode === 2 ? P1 : SOLO;
    const mate = mode === 2 ? ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Comma', 'ArrowDown'] : [];
    let held = [];
    for (let n = 0; n < 150 * HZ && !h.ends.length; n++) {
      if (n % 12 === 0) {
        const s = g.getState();
        const ball = s.balls.find((b) => b.mode === 'rest' && Math.abs(feet(b) - feet(s.hero)) < 4);
        const roll = rnd();
        if (ball && Math.abs(mid(ball) - mid(s.hero)) > 40 && ball.stage < GIANT && roll < 0.85)
          held =
            s.hero.face === Math.sign(mid(ball) - mid(s.hero))
              ? [keys.snow]
              : [faceKey(keys, s.hero, ball)];
        else if (ball && roll < 0.9) held = [faceKey(keys, s.hero, ball)];
        else if (roll < 0.5) held = snowStep(g, keys);
        else
          held = [
            [keys.left],
            [keys.right],
            [keys.jump, keys.left],
            [keys.jump, keys.right],
            [keys.snow],
          ][Math.floor(rnd() * 5)];
        if (mate.length) held = [...held, mate[Math.floor(rnd() * mate.length)]];
      }
      g.update(1 / HZ, input(held, n % 12 === 0 ? held : []));
      if (n % 30 === 0) {
        const s = g.getState();
        walkFinite(s);
        assert.ok(s.balls.length <= 24 && s.shots.length <= 16 && s.foes.length <= 24);
        for (const b of s.balls) {
          assert.ok(b.stage >= 0 && b.stage <= GIANT && b.pack >= 0 && b.pack <= OVERPACK.hits);
          assert.ok(b.heat >= 0 && b.heat < OVERPACK.hits);
          assert.equal(b.w, OVERPACK.sizes[b.stage]);
          assert.ok(b.bouncesLeft >= 0 && b.bouncesLeft <= OVERPACK.bounces[GIANT]);
          assert.ok(
            b.x >= RULES.tile - 1e-6 && b.x + b.w <= 480 - RULES.tile + 1e-6,
            'inside the walls',
          );
          assert.ok(b.y >= RULES.top - 1e-6, 'below the top band');
        }
        assert.doesNotThrow(() => JSON.stringify(s));
        g.draw(mockContext());
      }
    }
    const end = g.getState();
    grown += end.stats.overpacked;
    giants += end.stats.giants;
    assert.ok(h.ends.length <= 1);
    if (h.ends.length) {
      const frozen = JSON.stringify(g.getState());
      step(g, 1, [keys.snow]);
      assert.equal(JSON.stringify(g.getState()), frozen);
      assert.equal(h.ends.length, 1);
    }
  }
  assert.ok(grown >= 6, `balls grew ${grown} times across the runs`);
  assert.ok(giants >= 2, `${giants} oversized balls were rolled`);
});
