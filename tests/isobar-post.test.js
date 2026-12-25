import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/isobar-post.js';
import { MAP_BOTTOM, fly, windAt } from '../src/games/isobar-post-wind.js';
import { LEVELS } from '../src/games/isobar-post-levels.js';
import { SYSTEMS } from './smooth-solutions.js';
import { input, seeded } from './harness.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index) => game.createChart(index, { random: seeded(3), sound() {} });
const drag = (stage, from, to) => {
  stage.update(1 / 60, input([], [], { ...from, clicked: true, down: true }));
  stage.update(1 / 60, input([], [], { ...to, down: true }));
  stage.update(1 / 60, input([], [], to));
};
function play(index) {
  const stage = make(index);
  SYSTEMS[index].forEach(([x, y], i) => {
    const s = stage.snapshot().systems[i];
    drag(stage, { x: s.x, y: s.y }, { x, y });
  });
  stage.update(1 / 60, input([], ['Space']));
  for (let i = 0; i < 60 * 30 && !stage.outcome; i++) stage.update(1 / 60, input());
  return { outcome: stage.outcome, score: stage.score, state: stage.snapshot() };
}
sharedChecks(game, { make, play, files: ['isobar-post-wind.js', 'isobar-post-levels.js'] });
test('highs turn clockwise and push out, lows turn back and pull in', () => {
  const calm = { wind: [0, 0] },
    [hu, hv] = windAt(calm, [{ kind: 'H', x: 200, y: 140 }], 240, 140),
    [lu, lv] = windAt(calm, [{ kind: 'L', x: 200, y: 140 }], 240, 140);
  assert.ok(hv > 20 && hu > 0);
  assert.ok(lv < -20 && lu < 0);
  assert.deepEqual(windAt(calm, [{ kind: 'H', x: 200, y: MAP_BOTTOM + 20 }], 240, 140), [0, 0]);
});
test('no chart delivers itself, and every solution survives small placement errors', () => {
  LEVELS.forEach((level, index) => {
    assert.notEqual(fly(level, level.fixed).result, 'home', `chart ${index + 1}`);
    let good = 0;
    const random = seeded(index + 1);
    for (let k = 0; k < 30; k++) {
      const systems = SYSTEMS[index].map(([x, y], i) => ({
        kind: level.systems[i],
        x: x + (random() - 0.5) * 6,
        y: y + (random() - 0.5) * 6,
      }));
      if (fly(level, [...level.fixed, ...systems]).result === 'home') good++;
    }
    assert.ok(good >= 15, `chart ${index + 1}: ${good}/30`);
  });
});
test('the forecast matches the flight it predicts', () => {
  const stage = make(0),
    [[x, y]] = SYSTEMS[0];
  drag(stage, stage.snapshot().systems[0], { x, y });
  const end = stage.snapshot().forecastEnd;
  assert.ok(Math.hypot(end[0] - LEVELS[0].goal[0], end[1] - LEVELS[0].goal[1]) < 24);
});
test('a lost balloon returns to planning without ending the chart, and Space recalls a flight', () => {
  const stage = make(3);
  for (let i = 0; i < 90; i++) stage.update(1 / 60, input(['ArrowUp', 'ArrowRight']));
  assert.ok(stage.snapshot().systems[0].y < MAP_BOTTOM);
  stage.update(1 / 60, input([], ['Space']));
  assert.equal(stage.snapshot().flying, true);
  stage.update(1 / 60, input([], ['Space']));
  assert.equal(stage.snapshot().flying, false);
  stage.update(1 / 60, input([], ['Space']));
  for (let i = 0; i < 60 * 30 && stage.snapshot().flying; i++) stage.update(1 / 60, input());
  assert.equal(stage.outcome, null);
  assert.equal(stage.snapshot().flights, 2);
  assert.ok(stage.snapshot().notice);
});
test('Q and E choose a system and the arrows can put it back in the tray', () => {
  const stage = make(3);
  stage.update(1 / 60, input([], ['KeyE']));
  assert.equal(stage.snapshot().chosen, 1);
  stage.update(1 / 60, input([], ['KeyQ']));
  assert.equal(stage.snapshot().chosen, 0);
  drag(stage, stage.snapshot().systems[0], { x: 200, y: 100 });
  drag(stage, { x: 200, y: 100 }, { x: 40, y: 298 });
  assert.equal(stage.snapshot().systems[0].y, 298);
});
