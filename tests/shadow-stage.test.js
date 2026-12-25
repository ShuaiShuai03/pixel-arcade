import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/shadow-stage.js';
import * as world from '../src/games/shadow-stage-world.js';
import { LEVELS } from '../src/games/shadow-stage-levels.js';
import { LAMPS } from './smooth-solutions.js';
import { input, seeded } from './harness.js';
import { sharedChecks } from './smooth-suite.js';

const KEYS = { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' };
const make = (index) => game.createScene(index, { random: seeded(3), sound() {} });
function play(index) {
  const stage = make(index);
  for (const code of LAMPS[index])
    for (let i = 0; i < world.MACRO_STEPS; i++)
      stage.update(
        world.MACRO / world.MACRO_STEPS,
        input(KEYS[code] ? [KEYS[code]] : [], code === '!' && i === 0 ? ['Space'] : []),
      );
  for (let i = 0; i < 90 && !stage.outcome; i++) stage.update(1 / 60, input());
  assert.equal(stage.snapshot().falls, 0);
  return { outcome: stage.outcome, score: stage.score, state: stage.snapshot() };
}
sharedChecks(game, { make, play, files: ['shadow-stage-world.js', 'shadow-stage-levels.js'] });
test('shadows move against the lamp, faster and larger when the puppet is near it', () => {
  const near = { x: 240, y: 160, w: 40, h: 10, z: 0.6 },
    far = { ...near, z: 0.25 },
    shift = (p) =>
      world.castShadow(p, { x: 260, y: 90 }, 0).x0 - world.castShadow(p, { x: 240, y: 90 }, 0).x0,
    width = (p) => {
      const s = world.castShadow(p, { x: 240, y: 90 }, 0);
      return s.x1 - s.x0;
    };
  assert.ok(shift(near) < shift(far) && shift(far) < 0);
  assert.ok(width(near) > width(far) && width(far) > near.w);
});
test('the walker waits at an edge and no scene solves itself', () => {
  LEVELS.forEach((level, index) => {
    const state = world.openStage(level);
    for (let i = 0; i < 60 * 40; i++)
      world.stepStage(level, state, { x: 0, y: 0, turn: false }, 1 / 60);
    assert.equal(state.done, false, `scene ${index + 1}`);
  });
  const lone = { ...LEVELS[0], props: [] },
    state = world.openStage(lone);
  for (let i = 0; i < 600; i++) world.stepStage(lone, state, { x: 0, y: 0, turn: false }, 1 / 60);
  assert.equal(state.resting, true);
  assert.equal(state.falls, 0);
});
test('a moving shadow carries its passenger, and a lost shadow drops them back to the start', () => {
  const level = {
      ledges: [[0, 60, 200]],
      props: [{ x: 200, y: 160, w: 60, h: 10, z: 0.4, kind: 0 }],
      moons: [],
      start: [20, 200],
      door: [470, 40],
      lamp: [240, 100],
    },
    state = world.openStage(level),
    shadow = world.castShadow(level.props[0], state.lamp, 0);
  state.x = shadow.x1 - 8;
  state.y = shadow.y;
  const before = state.x;
  for (let i = 0; i < 60; i++) world.stepStage(level, state, { x: -1, y: 0, turn: false }, 1 / 60);
  assert.ok(state.x > before + 40);
  assert.equal(state.airborne, false);
  level.props = [];
  for (let i = 0; i < 120; i++) world.stepStage(level, state, { x: 0, y: 0, turn: false }, 1 / 60);
  assert.equal(state.falls, 1);
  assert.equal(state.dir, 1);
});
test('Space turns the walker and the door stays shut until every moon is held', () => {
  const stage = make(3);
  stage.update(1 / 60, input([], ['Space']));
  assert.equal(stage.snapshot().dir, -1);
  const level = { ...LEVELS[3], start: [LEVELS[3].door[0] - 6, LEVELS[3].door[1]] },
    state = world.openStage(level);
  for (let i = 0; i < 60; i++) world.stepStage(level, state, { x: 0, y: 0, turn: false }, 1 / 60);
  assert.equal(state.done, false);
});
