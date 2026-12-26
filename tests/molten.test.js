import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/molten.js';
import { input, seeded } from './harness.js';
import { glassBot, playStage } from './smooth-bots.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index, seed = 2) => game.createPiece(index, { random: seeded(seed), sound() {} });
sharedChecks(game, { make, play: (index) => playStage(make(index), glassBot()) });
const run = (stage, keys, seconds, pressed = []) => {
  for (let t = 0; t < seconds; t += 1 / 60) stage.update(1 / 60, input(keys, pressed));
};
test('breath widens hot glass and leaves cold glass alone', () => {
  const stage = make(0),
    before = stage.snapshot();
  run(stage, [], 1.5);
  run(stage, ['Space'], 1.5);
  const after = stage.snapshot(),
    hot = Math.round(after.flame);
  assert.ok(after.glass[hot] > before.glass[hot] + 5);
  assert.ok(Math.abs(after.glass[40] - before.glass[40]) < 0.5);
});
test('pinching narrows at the flame and chilling makes glass resist', () => {
  const pinched = make(0);
  run(pinched, [], 1.5);
  const start = pinched.snapshot().glass[10];
  run(pinched, ['ArrowDown'], 1);
  assert.ok(pinched.snapshot().glass[10] < start - 4);
  const chilled = make(0),
    warm = make(0);
  run(chilled, [], 1.5);
  run(warm, [], 1.5);
  run(chilled, ['ArrowUp'], 1);
  run(warm, [], 1);
  assert.ok(chilled.snapshot().heat[10] < warm.snapshot().heat[10] * 0.5);
  run(chilled, ['ArrowUp', 'Space'], 0.8);
  run(warm, ['Space'], 0.8);
  assert.ok(chilled.snapshot().glass[10] < warm.snapshot().glass[10] - 3);
});
test('an unfinished piece is refused, and a cold furnace loses the commission', () => {
  const stage = make(3);
  stage.update(1 / 60, input([], ['Enter']));
  assert.equal(stage.outcome, null);
  assert.equal(stage.snapshot().finishing, false);
  run(stage, [], 100);
  assert.equal(stage.outcome, 'fail');
});
test('targets are smooth, reachable outlines', () => {
  for (let index = 0; index < game.LEVEL_COUNT; index++) {
    const shape = game.targetShape(index);
    assert.equal(shape.length, game.RINGS);
    assert.ok(Math.min(...shape) >= 9 && Math.max(...shape) <= 80);
    shape.slice(1).forEach((r, i) => assert.ok(Math.abs(r - shape[i]) < 12));
  }
});
