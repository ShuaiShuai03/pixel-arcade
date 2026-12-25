import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/carrier-wave.js';
import { input, seeded } from './harness.js';
import { playStage, waveBot } from './smooth-bots.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index, seed = 11) =>
  game.createStation(index, { random: seeded(seed + index), sound() {} });
sharedChecks(game, { make, play: (index) => playStage(make(index), waveBot()) });
test('the forecast equation predicts the signal exactly when nothing is touched', () => {
  const stage = make(2),
    before = stage.snapshot(),
    seconds = 2;
  for (let i = 0; i < seconds * 120; i++) stage.update(1 / 120, input());
  const after = stage.snapshot(),
    expected =
      160 + before.sign * before.amp * Math.sin(before.phase + before.freq * Math.PI * 2 * seconds);
  assert.ok(Math.abs(after.y - expected) < 0.01);
});
test('height, length and flip controls stay within their limits', () => {
  const stage = make(3);
  for (let i = 0; i < 240; i++) stage.update(1 / 60, input(['ArrowUp', 'ArrowRight']));
  let s = stage.snapshot();
  assert.equal(s.amp, game.LIMITS.amp[1]);
  assert.equal(s.freq, game.LIMITS.freq[1]);
  const sign = s.sign;
  stage.update(1 / 60, input([], ['Space']));
  stage.update(1 / 60, input([], ['Space']));
  s = stage.snapshot();
  assert.equal(s.sign, -sign, 'the second press waits for the cooldown');
});
test('a drifting gate is centred on its marked ring at the moment of arrival', () => {
  const { gates, rules } = game.buildStation(14, seeded(4)),
    moving = gates.filter((g) => g.drift);
  assert.ok(moving.length > 3);
  for (const g of moving) {
    assert.equal(game.gateCentre(g, g.x, rules.speed), g.y);
    assert.notEqual(game.gateCentre(g, g.x - 100, rules.speed), g.y);
  }
});
test('an untouched signal is lost before the end of the campaign', () => {
  const stage = make(12);
  for (let i = 0; i < 60 * 90 && !stage.outcome; i++) stage.update(1 / 60, input());
  assert.equal(stage.outcome, 'fail');
});
