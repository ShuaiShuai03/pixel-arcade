import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/tautline.js';
import { harness, input, mockContext, seeded } from './harness.js';
import { playStage, stringBot } from './smooth-bots.js';
import { sharedChecks } from './smooth-suite.js';

const make = (index, seed = 1, mode = 1) =>
  game.createMatch(index, { random: seeded(seed), sound() {}, mode });
sharedChecks(game, {
  make,
  play: (index) => {
    let result;
    for (let seed = 1; seed <= 12; seed++) {
      result = playStage(make(index, seed * 31), stringBot(1.05, seed));
      if (result.outcome === 'clear') return result;
    }
    return result;
  },
});
test('a deeper load releases a taller wave', () => {
  const crest = (hold) => {
    const stage = make(0, 3, 2);
    for (let t = 0; t < hold; t += 1 / 120) stage.update(1 / 120, input(['KeyS']));
    let top = 0;
    for (let t = 0; t < 0.6; t += 1 / 120) {
      stage.update(1 / 120, input());
      top = Math.max(top, ...stage.snapshot().string);
    }
    return top;
  };
  assert.ok(crest(0.6) > crest(0.2) * 1.4);
});
test('a released wave travels along the string and pushes the bead away', () => {
  const stage = make(0, 3, 2);
  for (let i = 0; i < 70; i++) stage.update(1 / 60, input(['KeyS']));
  const start = stage.snapshot().beads[0].x;
  let far = start;
  for (let i = 0; i < 110; i++) {
    stage.update(1 / 60, input());
    far = Math.max(far, ...stage.snapshot().beads.map((b) => b.x));
  }
  assert.ok(far > start + 40);
});
test('a rival beats an idle player and the string never explodes', () => {
  for (const index of [0, 9, 15, 19]) {
    const stage = make(index, 5);
    for (let i = 0; i < 60 * 200 && !stage.outcome; i++) {
      stage.update(1 / 30, input());
      if (i % 30 === 0)
        for (const h of stage.snapshot().string) assert.ok(Math.abs(h) < 260, `height ${h}`);
    }
    assert.equal(stage.outcome, 'fail');
  }
});
test('two players share the string with their own keys and either can win', () => {
  for (const [keys, winner] of [
    ['KeyS', 'Player 1 takes the line.'],
    ['ArrowDown', 'Player 2 takes the line.'],
  ]) {
    const h = harness({ mode: 2, seed: 4 }),
      g = game.createGame(h.env);
    for (let i = 0; i < 60 * 240 && !h.ends.length; i++)
      g.update(1 / 60, input(i % 50 < 34 ? [keys] : []));
    g.draw(mockContext());
    assert.equal(h.ends.length, 1);
    assert.equal(h.ends[0].won, true);
    assert.equal(h.ends[0].message, winner);
  }
});
