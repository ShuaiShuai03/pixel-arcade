import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/kaleido-heart.js';
import { input, seeded } from './harness.js';
import { kaleidoBot, playStage } from './smooth-bots.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index, seed = 194) =>
  game.createPattern(index, { random: seeded(seed + index), sound() {} });
const play = (index) => {
  let result;
  for (let seed = 194; seed < 199; seed++) {
    result = playStage(make(index, seed), kaleidoBot());
    if (result.outcome === 'clear') break;
  }
  return result;
};
sharedChecks(game, { make, play });
test('reflections form the full mirror group at one radius', () => {
  for (const mirrors of [2, 3, 4, 5]) {
    const all = game.reflections(40, 13, mirrors);
    assert.equal(all.length, mirrors * 2);
    for (const p of all) assert.ok(Math.abs(Math.hypot(p.x, p.y) - Math.hypot(40, 13)) < 1e-9);
    assert.equal(new Set(all.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`)).size, mirrors * 2);
    assert.ok(all.some((p) => Math.abs(p.x - 40) < 1e-9 && Math.abs(p.y + 13) < 1e-9));
  }
});
test('unfolded light counts double and folded light counts once', () => {
  const gains = { open: new Set(), folded: new Set() };
  for (const [name, keys] of [
    ['open', []],
    ['folded', ['Space']],
  ])
    for (let seed = 1; seed < 6; seed++) {
      const stage = make(0, seed);
      let light = 0;
      for (let i = 0; i < 1500 && !stage.outcome; i++) {
        const s = stage.snapshot(),
          p = s.petals[0],
          move = [];
        if (p && p.x > s.x + 2) move.push('ArrowRight');
        if (p && p.x < s.x - 2) move.push('ArrowLeft');
        if (p && p.y > s.y + 2) move.push('ArrowDown');
        if (p && p.y < s.y - 2) move.push('ArrowUp');
        stage.update(1 / 60, input([...keys, ...move]));
        const now = stage.snapshot().light;
        if (now > light) gains[name].add(now - light);
        light = now;
      }
    }
  assert.ok([...gains.open].every((n) => n % 2 === 0) && gains.open.has(2));
  assert.ok(gains.folded.has(1));
});
test('folding away saves a reflection from glass that would have cut it', () => {
  let open = 0,
    folded = 0;
  for (let seed = 1; seed <= 12; seed++)
    for (const keys of [[], ['Space']]) {
      const stage = make(17, seed);
      for (let i = 0; i < 900 && !stage.outcome; i++) stage.update(1 / 60, input(keys));
      if (keys.length) folded += stage.snapshot().cuts;
      else open += stage.snapshot().cuts;
    }
  assert.ok(open > folded * 2, `open ${open}, folded ${folded}`);
});
test('standing still unfolded eventually breaks every mirror', () => {
  const stage = make(19);
  for (let i = 0; i < 60 * 240 && !stage.outcome; i++) stage.update(1 / 60, input());
  assert.equal(stage.outcome, 'fail');
  assert.equal(stage.snapshot().lives, 0);
});
