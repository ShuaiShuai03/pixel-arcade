import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/murmuration.js';
import { input, seeded } from './harness.js';
import { flockBot, playStage } from './smooth-bots.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index, seed = 7) => game.createEvening(index, { random: seeded(seed), sound() {} });
sharedChecks(game, { make, play: (index) => playStage(make(index), flockBot()) });
const hold = (stage, keys, seconds) => {
  for (let t = 0; t < seconds && !stage.outcome; t += 1 / 60) stage.update(1 / 60, input(keys));
};
test('holding tight dazzles the hawk while a loose flock loses birds', () => {
  const tight = make(1),
    loose = make(1);
  hold(tight, ['Space'], 14);
  hold(loose, [], 14);
  assert.ok(tight.snapshot().dazzled >= 1);
  assert.equal(tight.snapshot().lost, 0);
  assert.equal(loose.snapshot().dazzled, 0);
  assert.ok(loose.snapshot().lost > 0);
});
test('a tight flock covers less sky and flies slower', () => {
  const tight = make(0),
    loose = make(0);
  hold(tight, ['Space', 'ArrowRight'], 1);
  hold(loose, ['ArrowRight'], 1);
  assert.ok(tight.snapshot().flock.x < loose.snapshot().flock.x);
});
test('an unfed flock loses when the sun sets', () => {
  const stage = make(0);
  hold(stage, ['Space', 'ArrowUp', 'ArrowLeft'], 80);
  assert.equal(stage.outcome, 'fail');
  assert.ok(stage.snapshot().eaten < stage.snapshot().quota);
  assert.ok(stage.snapshot().time >= stage.snapshot().limit);
});
test('the pointer steers the flock', () => {
  const stage = make(0);
  for (let i = 0; i < 200; i++) stage.update(1 / 60, input([], [], { x: 400, y: 60, down: true }));
  const { flock } = stage.snapshot();
  assert.ok(Math.hypot(flock.x - 400, flock.y - 60) < 12);
});
