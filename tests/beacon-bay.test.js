import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/beacon-bay.js';
import { input, seeded } from './harness.js';
import { keeperBot, playStage } from './smooth-bots.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index, seed = 5) =>
  game.createNight(index, { random: seeded(seed + index), sound() {} });
sharedChecks(game, { make, play: (index) => playStage(make(index), keeperBot()) });
test('focusing trades width for reach', () => {
  const wide = game.beamShape(0),
    narrow = game.beamShape(1);
  assert.ok(narrow.reach > wide.reach && narrow.half < wide.half);
  const { x, y } = game.TOWER;
  assert.ok(!game.inBeam(x + 220, y, 0, 0));
  assert.ok(game.inBeam(x + 220, y, 0, 1));
  assert.ok(game.inBeam(x + 80, y + 25, 0, 0));
  assert.ok(!game.inBeam(x + 80, y + 25, 0, 1));
});
test('a rock keeps an afterglow once the beam has moved on, then goes dark', () => {
  const stage = make(0),
    { x, y } = game.TOWER;
  let peak = 0;
  for (let i = 0; i < 130; i++) stage.update(1 / 60, input(['ArrowRight']));
  const lit = stage.snapshot().rocks.findIndex((r) => r.glow > 0.3 && r.glow < 1);
  assert.ok(lit >= 0);
  peak = stage.snapshot().rocks[lit].glow;
  const rock = stage.snapshot().rocks[lit],
    away = { x: 2 * x - rock.x, y: 2 * y - rock.y };
  for (let i = 0; i < 60; i++) stage.update(1 / 60, input([], [], away));
  const later = stage.snapshot().rocks[lit].glow;
  assert.ok(later > 0 && later < peak);
  for (let i = 0; i < 480; i++) stage.update(1 / 60, input([], [], away));
  assert.equal(stage.snapshot().rocks[lit].glow, 0);
});
test('an unattended lighthouse loses ships on every night', () => {
  for (let index = 0; index < game.LEVEL_COUNT; index++) {
    const stage = make(index);
    for (let i = 0; i < 60 * 200 && !stage.outcome; i++) stage.update(1 / 60, input());
    assert.ok(stage.snapshot().wrecks > 0, `night ${index + 1}`);
  }
});
test('steady light banishes phantoms', () => {
  let banished = 0;
  for (let seed = 1; seed < 6; seed++)
    banished += playStage(make(12, seed), keeperBot()).state.banished;
  assert.ok(banished > 0);
});
