import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  rotatePiece,
  canPlace,
  clearRows,
  SHAPES,
  LEVELS,
  LEVEL_COUNT,
  meta,
  createBlockState,
  stepBlock,
} from '../src/games/blockfall.js';
import { riseLeft } from '../src/games/blockfall-rules.js';
import { drawGame } from '../src/games/blockfall-draw.js';
import { harness, input, mockContext } from './harness.js';

const EMPTY = () => Array.from({ length: 20 }, () => Array(10).fill(0));

test('Blockfall rotates four times back to original and rejects overlap/walls', () => {
  let p = SHAPES.T.map((r) => r.slice());
  const first = JSON.stringify(p);
  for (let i = 0; i < 4; i++) p = rotatePiece(p);
  assert.equal(JSON.stringify(p), first);
  const board = EMPTY();
  assert.equal(canPlace(board, SHAPES.O, 3, 0), true);
  assert.equal(canPlace(board, SHAPES.O, -1, 0), false);
  assert.equal(canPlace(board, SHAPES.O, 9, 0), false);
  assert.equal(canPlace(board, SHAPES.O, 3.5, 0), false);
  board[1][3] = 1;
  assert.equal(canPlace(board, SHAPES.O, 3, 0), false);
});
test('Blockfall clears complete rows, preserves incomplete rows, and prepends empties', () => {
  const board = EMPTY();
  board[18] = Array(10).fill(2);
  board[19] = Array(10).fill(3);
  board[17][2] = 1;
  const result = clearRows(board);
  assert.equal(result.count, 2);
  assert.equal(result.board.length, 20);
  assert.equal(result.board[19][2], 1);
  assert.equal(
    result.board[0].every((v) => !v),
    true,
  );
  assert.equal(board[18][0], 2);
});
test('Blockfall exported level data is frozen and the shapes cannot be edited', () => {
  assert.equal(LEVELS.length, LEVEL_COUNT);
  assert.ok(
    Object.isFrozen(LEVELS) && Object.isFrozen(LEVELS[0].goal) && Object.isFrozen(SHAPES.I[0]),
  );
  assert.throws(() => {
    'use strict';
    SHAPES.I[1][0] = 9;
  });
});
test('Blockfall moves, rotates, drops and ends once when the stack reaches the roof', () => {
  const h = harness();
  const game = createGame(h.env);
  for (let i = 0; i < 160; i++) game.update(1 / 60, input());
  const start = game.getState().piece.x;
  game.update(1 / 60, input([], ['ArrowLeft']));
  assert.equal(game.getState().piece.x, start - 1);
  game.update(1 / 60, input([], ['ArrowUp']));
  game.draw(mockContext());
  for (let i = 0; i < 100 && game.getState().phase === 'playing'; i++)
    game.update(1 / 60, input([], ['Space']));
  assert.equal(game.getState().phase, 'lost');
  assert.equal(h.ends.length, 1);
  game.update(1, input([], ['Space']));
  assert.equal(h.ends.length, 1);
  assert.equal(createGame(h.env).getState().score, 0);
});
test('Blockfall declares an id, bilingual metadata and a description of the level count', () => {
  assert.equal(meta.id, 'blockfall');
  assert.match(meta.description.en, new RegExp(String(LEVEL_COUNT)));
  assert.match(meta.description.zh, /\p{Script=Han}/u);
});

// ---- Rising floor (districts 21-30)

const ready = (s) => {
  s.ready = 0;
  return s;
};
/** Hard-drops the falling piece where it spawned, then lets any clear finish. */
function dropHere(s) {
  stepBlock(s, 1 / 120, input([], ['Space']));
  for (let n = 0; n < 60 && s.clearTimer > 0; n++) stepBlock(s, 1 / 120, input());
  stepBlock(s, 1 / 120, input());
}
const cellCount = (s) => s.board.flat().filter(Boolean).length;

test('Blockfall a rising floor pushes up one gapped rubble row after every set number of pieces', () => {
  const s = ready(createBlockState(3, 21)),
    rise = LEVELS[20].rise;
  assert.equal(riseLeft(s), rise.every);
  for (let n = 1; n < rise.every; n++) {
    dropHere(s);
    assert.equal(riseLeft(s), rise.every - n);
  }
  const before = s.board.map((r) => r.slice());
  dropHere(s);
  assert.equal(s.risen, 1);
  assert.equal(riseLeft(s), rise.every);
  const bottom = s.board[19];
  assert.equal(bottom.filter((v) => v === 9).length, 9);
  assert.equal(bottom[Number(rise.gaps[0])], 0, 'the gap sits in the listed column');
  assert.deepEqual(s.board[18], before[19], 'the old floor moved up one row');
  assert.equal(cellCount(s), s.injected + s.placed - s.removed - s.discarded);
});
test('Blockfall rising rows cycle their gap columns and a full top row loses to the roof', () => {
  const s = ready(createBlockState(1, 26)),
    { every, gaps } = LEVELS[25].rise;
  for (let n = 0; n < every * 2; n++) {
    s.board = EMPTY();
    s.board[19] = Array(10).fill(0);
    dropHere(s);
  }
  assert.equal(s.risen, 2);
  const roof = ready(createBlockState(1, 21));
  roof.riseIn = 1;
  roof.board[0][0] = 9;
  roof.board[0][9] = 9;
  dropHere(roof);
  assert.equal(roof.phase, 'lost');
  assert.equal(roof.reason, 'roof');
  assert.equal(roof.board[0][0], 9, 'nothing was shoved through the roof');
  assert.ok(gaps.length >= 2);
});
test('Blockfall retry restores the rise countdown and older districts never rise', () => {
  const plain = ready(createBlockState(1, 20));
  assert.equal(riseLeft(plain), null);
  for (let n = 0; n < 6; n++) dropHere(plain);
  assert.equal(plain.risen, 0);
  const h = harness({ seed: 2 });
  h.env.progress = { unlocked: () => 22, unlock() {} };
  const game = createGame(h.env);
  game.update(1 / 60, input([], ['Space']));
  for (let n = 0; n < 200; n++) game.update(1 / 60, input());
  game.update(1 / 60, input([], ['Space']));
  for (let n = 0; n < 30; n++) game.update(1 / 60, input());
  const dropped = game.getState();
  assert.equal(dropped.level, 22);
  assert.ok(dropped.riseIn < LEVELS[21].rise.every);
  game.update(1 / 60, input([], ['KeyX']));
  assert.equal(game.getState().riseIn, LEVELS[21].rise.every);
  assert.equal(game.getState().risen, 0);
});
test('Blockfall an old twenty-district save resumes at 20 and the rise countdown draws', () => {
  const h = harness();
  h.env.progress = { unlocked: () => 20, unlock() {} };
  const g = createGame(h.env);
  assert.equal(g.getState().menu.cursor, 20);
  assert.equal(g.getState().menu.total, 30);
  const s = ready(createBlockState(1, 29)),
    drawn = [],
    ctx = mockContext();
  ctx.fillText = (value) => drawn.push(String(value));
  s.riseIn = 1;
  s.heaveFx = 0.2;
  drawGame(ctx, s, h.env);
  assert.ok(drawn.some((t) => /RISE IN 1/.test(t)));
  const zh = harness({ lang: 'zh' });
  const texts = [];
  ctx.fillText = (value) => texts.push(String(value));
  drawGame(ctx, s, zh.env);
  assert.ok(texts.some((t) => /1块后抬升/.test(t)));
});
