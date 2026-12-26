import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/foldway.js';
import * as rules from '../src/games/foldway-rules.js';
import { LEVELS } from '../src/games/foldway-levels.js';
import { FOLDS } from './smooth-solutions.js';
import { input, mockContext, seeded } from './harness.js';
import { sharedChecks } from './smooth-suite.js';

const KEYS = { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' };
const make = (index) => game.createSheet(index, { random: seeded(3), sound() {} });
const settle = (stage) => {
  for (let i = 0; i < 80 && (stage.snapshot().moving || i < 2); i++) stage.update(1 / 60, input());
};
function play(index) {
  const stage = make(index);
  for (const token of FOLDS[index].split(' ')) {
    if (KEYS[token]) stage.update(1 / 60, input([], [KEYS[token]]));
    else if (token === 'z') stage.update(1 / 60, input([], ['KeyZ']));
    else {
      for (let i = 0; i < 40; i++) {
        const c = stage.snapshot().cursor;
        if (i && c.side + c.size === token) break;
        stage.update(1 / 60, input([], ['KeyE']));
      }
      stage.update(1 / 60, input([], ['Space']));
      assert.equal(stage.snapshot().refused, null, `${token} on sheet ${index + 1}`);
    }
    settle(stage);
  }
  for (let i = 0; i < 90 && !stage.outcome; i++) stage.update(1 / 60, input());
  return { outcome: stage.outcome, score: stage.score, state: stage.snapshot() };
}
sharedChecks(game, { make, play, files: ['foldway-rules.js', 'foldway-levels.js'] });
test('no sheet can be solved by walking alone, and par is the length of the known solution', () => {
  LEVELS.forEach((level, index) => {
    const sheet = rules.openSheet(level),
      bug = rules.findBug(level);
    let home = null;
    level.front.forEach((row, y) => {
      if (row.includes('H')) home = { x: row.indexOf('H'), y };
    });
    const stars = level.front.join('').includes('*') || level.back.join('').includes('*');
    if (!stars && home) assert.equal(rules.route(sheet, bug, home), null, `sheet ${index + 1}`);
    assert.equal(FOLDS[index].split(' ').filter((t) => !KEYS[t]).length, level.par);
    assert.ok(level.par >= 1);
  });
});
test('folding mirrors the flap onto its neighbour, shows the back, and unfolding restores it', () => {
  const level = { front: ['ab..', '....'], back: ['cd..', '....'], folds: 2 },
    flat = rules.openSheet(level),
    once = rules.fold(flat, 'L', 2);
  assert.equal(rules.markAt(once, 2, 0), 'd');
  assert.equal(rules.markAt(once, 3, 0), 'c');
  assert.equal(rules.markAt(once, 0, 0), null);
  const twice = rules.fold(once, 'R', 1);
  assert.equal(
    rules.markAt(twice, 2, 0),
    '.',
    'the folded stack turns over with its lowest layer up',
  );
  assert.equal(twice.box.x1 - twice.box.x0, 1);
  assert.equal(rules.unfold(rules.unfold(twice)), flat);
});
test('folds are refused under the ladybird, over a pin, past the limit and when too wide', () => {
  const level = { front: ['@...^.', '......'], back: ['......', '......'], folds: 1 },
    sheet = rules.openSheet(level),
    bug = { x: 0, y: 0 };
  assert.equal(rules.foldProblem(sheet, 'L', 1, bug), 'bug');
  assert.equal(rules.foldProblem(sheet, 'R', 2, bug), 'pin');
  assert.equal(rules.foldProblem(sheet, 'R', 4, bug), 'size');
  assert.equal(rules.foldProblem(sheet, 'R', 1, bug), null);
  assert.equal(rules.foldProblem(rules.fold(sheet, 'R', 1), 'B', 1, bug), 'limit');
});
test('a flap cannot be opened while the ladybird stands on it', () => {
  const level = { front: ['..@.'], back: ['....'], folds: 1 },
    sheet = rules.fold(rules.openSheet(level), 'L', 1);
  assert.equal(rules.canUnfold(sheet, { x: 1, y: 0 }), false);
  assert.equal(rules.canUnfold(sheet, { x: 2, y: 0 }), true);
});
test('tapping a crease tab folds, tapping a square walks and the round button unfolds', () => {
  const stage = make(0),
    level = LEVELS[0],
    place = game.layout(level),
    sheet = rules.openSheet(level),
    bug = rules.findBug(level);
  const crease = game.creases(sheet).find((c) => !rules.foldProblem(sheet, c.side, c.size, bug)),
    tab = game.tabAt(sheet, place, crease);
  stage.update(1 / 60, input([], [], { x: tab.x, y: tab.y, clicked: true }));
  assert.deepEqual(stage.snapshot().folds, [crease.side + crease.size]);
  stage.draw(mockContext());
  settle(stage);
  stage.update(1 / 60, input([], [], { x: 446, y: 288, clicked: true }));
  assert.deepEqual(stage.snapshot().folds, []);
  settle(stage);
  const key = Object.keys(KEYS).find((k) => rules.canStep(sheet, bug, k)),
    to = { x: bug.x + rules.STEPS[key][0], y: bug.y + rules.STEPS[key][1] };
  stage.update(
    1 / 60,
    input([], [], {
      x: place.x + (to.x + 0.5) * place.cell,
      y: place.y + (to.y + 0.5) * place.cell,
      clicked: true,
    }),
  );
  for (let i = 0; i < 20; i++) stage.update(1 / 60, input());
  assert.deepEqual(stage.snapshot().bug, to);
});
