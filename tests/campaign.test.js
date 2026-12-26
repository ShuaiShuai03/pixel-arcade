import test from 'node:test';
import assert from 'node:assert/strict';
import { createCampaign, createPointerFocus, direction, nameList } from '../src/shared/campaign.js';
import { mix, rgba, wrapLines } from '../src/shared/smooth.js';
import { input, mockContext } from './harness.js';
import { progressEnv } from './smooth-suite.js';

const theme = { panel: '#000000', ink: '#ffffff', accent: '#ffcc00', font: 'sans-serif' };
function build(unlocked, count = 3) {
  const h = progressEnv(unlocked),
    stages = [],
    game = createCampaign({
      env: h.env,
      meta: { name: { en: 'Test', zh: '测试' } },
      count,
      names: nameList('One|一;Two|二;Three|三;Four|四;Five|五;Six|六;Seven|七').slice(0, count),
      theme,
      clearText: { en: 'Clear', zh: '过关' },
      winText: { en: 'Won', zh: '胜利' },
      backdrop() {},
      start: (index) => {
        const stage = {
          index,
          outcome: null,
          score: 0,
          failText: { en: 'Failed', zh: '失败' },
          update() {},
          draw() {},
          snapshot: () => ({ index }),
        };
        stages.push(stage);
        return stage;
      },
    });
  return { h, game, stages };
}
const idle = input(),
  press = (...codes) => input([], codes);
test('a first run starts at once and clearing levels unlocks, banks score and ends in one win', () => {
  const { h, game, stages } = build(1);
  assert.equal(game.getState().mode, 'play');
  for (let level = 1; level <= 3; level++) {
    const stage = stages.at(-1);
    assert.equal(stage.index, level - 1);
    stage.score = 100;
    stage.outcome = 'clear';
    game.update(0.1, idle);
    assert.equal(game.getState().score, level * 100, 'score counts each level once');
    if (level < 3) {
      assert.equal(h.level(), level + 1);
      assert.equal(game.getState().mode, 'clear');
      game.update(0.1, press('Enter'));
      assert.equal(game.getState().mode, 'clear', 'an early press does not skip the banner');
      game.update(0.5, idle);
      game.update(0.1, press('Enter'));
    }
  }
  assert.deepEqual(h.ends, [{ won: true, score: 300, message: 'Won' }]);
  game.update(1, press('Enter'));
  assert.equal(h.ends.length, 1);
  assert.equal(game.getState().phase, 'won');
});
test('failure ends once with banked points and the stage message', () => {
  const { h, game, stages } = build(1);
  stages[0].score = 40;
  stages[0].outcome = 'fail';
  game.update(0.1, idle);
  game.update(0.1, idle);
  assert.deepEqual(h.ends, [{ won: false, score: 40, message: 'Failed' }]);
});
test('a returning player chooses any unlocked level by key or tap, never a locked one', () => {
  const { game, stages } = build(6, 7);
  assert.equal(game.getState().mode, 'select');
  assert.equal(game.getState().cursor, 6);
  game.update(0.1, press('ArrowRight'));
  assert.equal(game.getState().cursor, 6, 'level seven is locked');
  game.update(0.1, press('ArrowUp'));
  assert.equal(game.getState().cursor, 1);
  game.update(0.1, input([], [], { x: 130, y: 150, clicked: true, down: true }));
  assert.equal(stages.length, 0, 'tapping locked level seven does nothing');
  game.draw(mockContext());
  game.update(0.1, input([], [], { x: 240, y: 104, clicked: true, down: true }));
  assert.equal(stages.at(-1).index, 2);
  assert.equal(game.getState().level, 3);
});
test('shared helpers normalise diagonals, wrap both languages and blend colours', () => {
  const d = direction(input(['ArrowRight', 'KeyS']));
  assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-9);
  assert.equal(direction(input()).any, false);
  const ctx = { measureText: (t) => ({ width: t.length * 10 }) };
  assert.deepEqual(wrapLines(ctx, 'one two three', 80), ['one two', 'three']);
  const chinese = wrapLines(ctx, '甲乙丙丁，戊己', 40);
  assert.equal(chinese.join(''), '甲乙丙丁，戊己');
  assert.ok(chinese.every((line) => !line.startsWith('，')));
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(rgba('#102030', 0.5), 'rgba(16,32,48,0.5)');
});
test('a resting mouse does not pull control back after the keyboard is used', () => {
  const follow = createPointerFocus();
  assert.equal(follow({ x: -1, y: -1, down: false }, false), false);
  assert.equal(follow({ x: 40, y: 40, down: false }, false), true);
  assert.equal(follow({ x: 40, y: 40, down: false }, true), false);
  assert.equal(follow({ x: 40, y: 40, down: false }, false), false);
  assert.equal(follow({ x: 41, y: 40, down: false }, false), true);
});
