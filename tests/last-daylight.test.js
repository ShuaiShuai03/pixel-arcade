import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/last-daylight.js';
import { input, seeded } from './harness.js';
import { playStage, sunBot } from './smooth-bots.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index, seed = 97) =>
  game.createWorld(index, { random: seeded(seed + index), sound() {} });
sharedChecks(game, { make, play: (index) => playStage(make(index), sunBot(), 300) });
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
test('walking stays on the globe and circles all the way around it', () => {
  const stage = make(0),
    start = stage.snapshot().here;
  let far = 0,
    back = Math.PI;
  for (let i = 0; i < 60 * 17; i++) {
    stage.update(1 / 60, input(['ArrowRight']));
    const s = stage.snapshot(),
      d = game.arc(start, s.here);
    assert.ok(Math.abs(Math.hypot(...s.here) - 1) < 1e-9);
    assert.ok(Math.abs(dot(s.here, s.up)) < 1e-9 && Math.abs(dot(s.right, s.up)) < 1e-9);
    far = Math.max(far, d);
    if (far > 3) back = Math.min(back, d);
    if (stage.outcome) break;
  }
  assert.ok(far > 3.1, `reached the far side: ${far}`);
  assert.ok(back < 0.2, `came home: ${back}`);
});
test('daylight warms, night chills, and standing still in the dark is fatal', () => {
  const stage = make(5);
  let dark = 0,
    light = 0,
    last = 100;
  for (let i = 0; i < 60 * 200 && !stage.outcome; i++) {
    stage.update(1 / 60, input());
    const s = stage.snapshot();
    if (s.dark && s.warmth < last) dark++;
    if (!s.dark && s.warmth < last) light++;
    last = s.warmth;
  }
  assert.ok(dark > 100);
  assert.ok(light < 5, 'only a shade can chill in daylight');
  assert.equal(stage.outcome, 'fail');
});
test('a sunburst spends one drop, restores warmth and scatters nearby shades', () => {
  const stage = make(6),
    bot = sunBot();
  for (let i = 0; i < 60 * 120 && !stage.outcome; i++) {
    const s = stage.snapshot();
    if (s.carried && s.warmth < 85) {
      stage.update(1 / 60, input([], ['Space']));
      const after = stage.snapshot();
      assert.equal(after.carried, s.carried - 1);
      assert.equal(after.bursts, s.bursts + 1);
      assert.ok(after.warmth > s.warmth + 10);
      assert.ok(after.shades.every((q) => game.arc(q.p, after.here) > 0.3 || q.fade < 0.1));
      return;
    }
    stage.update(1 / 60, s.carried ? input() : bot(s));
  }
  assert.fail('no chance to burst');
});
test('stepping along a great circle lands on the goal', () => {
  const a = [0, 0, 1],
    b = [1, 0, 0];
  let p = a;
  for (let i = 0; i < 20; i++) p = game.stepToward(p, b, 0.1);
  assert.ok(game.arc(p, b) < 1e-6);
});
