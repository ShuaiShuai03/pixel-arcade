import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  findMatches,
  applySwap,
  legalSwaps,
  rakeRow,
  LEVELS,
  LEVEL_COUNT,
  RAKE,
  meta,
} from '../src/games/gem-match.js';
import { InputState } from '../src/shared/input.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;
const CJK = /[　-鿿＀-￯]/;
const POD = 6;
const OWN_CUES = ['chime1', 'chime2', 'chime3', 'chime4', 'rake', 'thud', 'pat'];
const BLIND_CAP = 0.25;
const BLIND_LEVELS = Array.from({ length: LEVEL_COUNT - 2 }, (_, i) => i + 3);
const LEVEL_NUMBERS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const rows = (text) => text.split(' ').map((row) => [...row].map(Number));
const TWO_LINES = rows('0100122 2210311 2021313 1101203 0213320 2303103 1120313');
const BED_ROW = rows('1211011 2110112 0100101 0033010 1102201 3210202 0020330');
const LAST_SWAP = rows('0123012 2301230 0123012 3230123 0123012 2301230 0123012');
const POD_DROP = rows('0323031 0033212 2331131 1021103 0110023 0231211 2211321');
const cellPoint = (p) => ({ x: 139 + p.x * 34, y: 65 + p.y * 34, clicked: true });
const slid = (row, direction) => row.map((_, x) => row[(x - direction + 7) % 7]);
const cleared = (s) => s.mode === 'garden-clear' || s.phase === 'won';
const podsOf = (board) =>
  board.flatMap((row, y) => row.flatMap((v, x) => (v === POD ? [`${x},${y}`] : [])));

function scriptedRandom(boards, tail) {
  const queue = boards.flatMap((board) => board.flat()),
    rest = seeded(tail);
  let next = 0;
  return () => (next < queue.length ? (queue[next++] + 0.5) / 4 : rest());
}
function open(level, { seed = 1, lang = 'en', board, launch = true } = {}) {
  const h = harness({ seed, lang });
  if (board) h.env.random = scriptedRandom(level > 1 ? [TWO_LINES, board] : [board], seed);
  h.env.progress = { unlocked: () => level, unlock() {} };
  const g = createGame(h.env);
  if (level > 1 && launch) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
const tap = (g, code, hz = 60) => g.update(1 / hz, input([], [code]));
function settle(g, hz = 60) {
  const poll = Math.ceil(hz / 10);
  for (let i = 0; i < hz * 20 && g.getState().resolving; i += poll)
    for (let k = 0; k < poll; k++) g.update(1 / hz, input());
}
function untilSlid(g, hz = 60) {
  for (let i = 0; i < hz * 2 && g.getState().mode === 'rake'; i++) g.update(1 / hz, input());
  return g.getState();
}
function cursorToRow(g, row, hz = 60) {
  for (let n = (row - g.getState().cursor.y + 7) % 7; n > 0; n--) tap(g, 'ArrowDown', hz);
}
function rake(g, row, direction, hz = 60) {
  cursorToRow(g, row, hz);
  tap(g, direction > 0 ? 'KeyE' : 'KeyQ', hz);
}
function swap(g, move, hz = 60) {
  for (const p of [move.a, move.b]) g.update(1 / hz, input([], [], cellPoint(p)));
}

function dropGems(board) {
  for (let x = 0; x < 7; x++) {
    const column = [];
    for (let y = 6; y >= 0; y--) if (board[y][x] >= 0) column.push(board[y][x]);
    for (let y = 6; y >= 0; y--) board[y][x] = column[6 - y] ?? -1;
  }
}
function pickPods(board) {
  let picked = 0;
  for (let x = 0; x < 7; x++)
    if (board[6][x] === POD) {
      board[6][x] = -1;
      picked++;
    }
  if (picked) dropGems(board);
  return picked;
}
const podDepth = (board, picked) =>
  picked * 7 + board.flat().reduce((sum, v, i) => sum + (v === POD ? Math.floor(i / 7) : 0), 0);
function boardValue(s, after) {
  const board = after.map((row) => row.slice()),
    soil = s.soil.map((row) => row.slice()),
    wanted = s.objective.goals
      .filter((g) => g.kind === 'collect' && g.progress < g.target)
      .map((g) => g.color),
    wantsSoil = s.objective.goals.some((g) => g.kind === 'soil' && g.progress < g.target),
    wantsPods = s.objective.goals.some((g) => g.kind === 'pods' && g.progress < g.target);
  let value = 0,
    picked = pickPods(board);
  for (let round = 1; findMatches(board).length; round++) {
    for (const key of findMatches(board)) {
      const [y, x] = key.split(',').map(Number),
        gem = board[y][x];
      value +=
        round * (1 + (wanted.includes(gem) ? 6 : 0) + (wantsSoil && soil[y][x] === gem ? 8 : 0));
      if (soil[y][x] === gem) soil[y][x] = -1;
      board[y][x] = -1;
    }
    dropGems(board);
    for (let n = pickPods(board); n; n = pickPods(board)) picked += n;
  }
  if (wantsPods) value += 10 * (podDepth(board, picked) - podDepth(s.board, 0));
  return value;
}
function bestOf(options) {
  let best = options[0];
  for (const option of options) if (option.value > best.value) best = option;
  return best;
}
const bestSwap = (s) =>
  bestOf(
    legalSwaps(s.board).map((move) => ({
      move,
      value: boardValue(s, applySwap(s.board, move.a, move.b)),
    })),
  );
function bestRake(s) {
  const options = [];
  for (let y = 0; y < 7; y++)
    for (const direction of [1, -1])
      options.push({ y, direction, value: boardValue(s, rakeRow(s.board, y, direction)) });
  return bestOf(options);
}
function play(level, policy, { seed = 1, hz = 60, lang = 'en' } = {}) {
  const { g, h } = open(level, { seed, lang }),
    pick = seeded(seed * 31 + level),
    plan = [];
  for (let guard = 0; guard < 80; guard++) {
    const s = g.getState();
    if (s.phase !== 'playing' || s.mode === 'garden-clear') break;
    let action;
    if (policy === 'blind-swap') {
      const moves = legalSwaps(s.board);
      action = { move: moves[Math.floor(pick() * moves.length)] };
    } else if (policy === 'blind-rake' || (policy === 'blind-mix' && pick() < 0.5))
      action = { y: Math.floor(pick() * 7), direction: pick() < 0.5 ? 1 : -1 };
    else if (policy === 'blind-mix') {
      const moves = legalSwaps(s.board);
      action = { move: moves[Math.floor(pick() * moves.length)] };
    } else {
      const swapOption = bestSwap(s),
        rakeOption = bestRake(s);
      action =
        policy === 'rake-only' ||
        (policy === 'rake-aware' && rakeOption.value >= 1.5 * Math.max(1, swapOption.value))
          ? rakeOption
          : swapOption;
    }
    plan.push(action.move ? ['swap', action.move] : ['rake', action.y, action.direction]);
    if (action.move) swap(g, action.move, hz);
    else rake(g, action.y, action.direction, hz);
    settle(g, hz);
  }
  const s = g.getState();
  return { g, h, s, plan, cleared: cleared(s) };
}
function finiteTree(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is finite`);
  else if (Array.isArray(value)) value.forEach((v, i) => finiteTree(v, `${path}[${i}]`));
  else if (value && typeof value === 'object')
    for (const [key, v] of Object.entries(value)) finiteTree(v, `${path}.${key}`);
}
function textCanvas() {
  const ctx = mockContext(),
    drawn = [];
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    drawn.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  return { ctx, drawn };
}
function shown(g) {
  const { ctx, drawn } = textCanvas();
  g.draw(ctx);
  return drawn;
}
const widthOf = (text, size) =>
  [...text].reduce(
    (sum, ch) => sum + (CJK.test(ch) || /[：，。！·×]/.test(ch) ? size : size * 0.62),
    0,
  );
function assertLegible(drawn, lang, label) {
  for (const { text, x, y, size, align } of drawn) {
    const w = widthOf(text, size),
      left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    assert.ok(left >= 0 && left + w <= 480, `${label}: "${text}" leaves the canvas`);
    assert.ok(y >= 0 && y + size <= 320, `${label}: "${text}" at y ${y}`);
    assert.ok(size >= 9, `${label}: "${text}" is too small`);
    assert.doesNotMatch(text, /undefined|NaN|\[object/, label);
    if (lang === 'en') assert.doesNotMatch(text, CJK, `${label}: English shows "${text}"`);
    else assert.doesNotMatch(text, /[A-Za-z]{5,}/, `${label}: Chinese shows "${text}"`);
  }
}

test('Rake is declared with its keys, touch buttons, signature copy and triangle@1.8 voice', () => {
  assert.deepEqual(meta.signature.name, { en: 'Rake', zh: '耙地' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.match(en, /Q or E/);
  assert.match(en, /wrapping/);
  assert.match(en, new RegExp(`costs ${RAKE.cost} move`));
  assert.match(zh, /Q或E/);
  assert.match(zh, new RegExp(`花${RAKE.cost}步`));
  assert.ok(CJK.test(zh) && !CJK.test(en));
  assert.equal(RAKE.cost, 1);
  const key = meta.keys.find((k) => k.keys === 'Q / E');
  assert.ok(key && /Rake/.test(key.label.en) && /耙/.test(key.label.zh));
  for (const code of ['KeyQ', 'KeyE']) {
    const button = meta.touchControls.find((c) => c.code === code);
    assert.ok(button, `${code} has a touch button`);
    assert.match(button.code, TOUCH_CODE);
    assert.match(button.label.en, /^Rake/);
    assert.match(button.label.zh, /耙/);
    assert.ok(button.label.en.length <= 8 && button.label.zh.length <= 4);
  }
  assert.match(meta.description.en, /rake the cursor row sideways with Q \/ E for a move/);
  assert.match(meta.description.zh, /按Q \/ E花一步/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'triangle');
  assert.equal(meta.audio.pitch, 1.8);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `cue ${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  const pitches = ['chime1', 'chime2', 'chime3', 'chime4'].map((cue) => meta.audio.cues[cue][0][0]);
  assert.deepEqual(
    pitches,
    [...pitches].sort((a, b) => a - b),
  );
  assert.equal(new Set(pitches).size, 4, 'the chime climbs with each cascade step');
});

test('Q and E slide the cursor row one step, wrap the end gem and spend exactly one move', () => {
  for (const seed of [1, 2, 3, 4, 5, 6])
    for (let row = 0; row < 7; row++)
      for (const direction of [1, -1]) {
        const { g, h } = open(1, { seed }),
          before = g.getState();
        assert.deepEqual(before.rakeOffer, { state: 'ready', row: 1, cost: 1, used: 0 });
        cursorToRow(g, row);
        assert.equal(g.getState().rakeOffer.state, 'ready');
        assert.equal(g.getState().rakeOffer.row, row + 1);
        tap(g, direction > 0 ? 'KeyE' : 'KeyQ');
        const during = g.getState();
        assert.equal(during.mode, 'rake');
        assert.ok(during.resolving);
        assert.deepEqual(during.board, before.board, 'the board changes when the slide lands');
        assert.equal(during.moves, before.moves);
        assert.equal(during.rake.y, row);
        assert.equal(during.rake.direction, direction);
        assert.ok(during.rake.time > 0 && during.rake.time < RAKE.seconds);
        assert.equal(during.rakeOffer.state, 'busy');
        assert.equal(h.sounds.at(-1), 'rake');
        const after = untilSlid(g),
          label = `seed ${seed} row ${row} direction ${direction}`;
        assert.deepEqual(after.board[row], slid(before.board[row], direction), label);
        assert.equal(
          after.board[row][direction > 0 ? 0 : 6],
          before.board[row][direction > 0 ? 6 : 0],
        );
        for (let y = 0; y < 7; y++)
          if (y !== row) assert.deepEqual(after.board[y], before.board[y], label);
        assert.equal(after.moves, before.moves - 1, label);
        assert.equal(after.rakes, 1);
        assert.equal(after.rake, null);
        assert.deepEqual(after.cursor, { x: 0, y: row });
        assert.deepEqual(after.soil, before.soil);
        assert.equal(after.lastRake.matched, findMatches(after.board).length > 0);
        assert.ok(after.time - during.time < RAKE.seconds + 1e-9);
      }
});

test('the Rake touch buttons work through the real InputState, and a held button rakes once', () => {
  for (const [code, direction] of [
    ['KeyE', 1],
    ['KeyQ', -1],
  ]) {
    const { g, h } = open(1, { board: LAST_SWAP }),
      pad = new InputState(),
      before = g.getState();
    assert.deepEqual(before.board, LAST_SWAP);
    pad.pointer = { ...pad.pointer, ...cellPoint({ x: 4, y: 3 }), down: true };
    g.update(1 / 60, pad);
    pad.flush();
    pad.pointer.down = false;
    g.update(1 / 60, pad);
    pad.flush();
    assert.deepEqual(g.getState().selected, { x: 4, y: 3 });
    assert.deepEqual(g.getState().cursor, { x: 4, y: 3 }, 'a tapped gem aims the rake at its row');
    assert.equal(g.getState().rakeOffer.row, 4);
    pad.down(code, 'touch-rake');
    g.update(1 / 60, pad);
    pad.flush();
    assert.equal(g.getState().mode, 'rake');
    assert.equal(g.getState().selected, null);
    for (let frame = 0; frame < 600; frame++) {
      g.update(1 / 60, pad);
      pad.flush();
    }
    pad.up('touch-rake');
    const s = g.getState();
    assert.equal(s.rakes, 1, 'holding the button does not rake again');
    assert.equal(s.moves, before.moves - 1);
    assert.equal(h.sounds.filter((name) => name === 'rake').length, 1);
    assert.equal(s.lastRake.direction, direction);
    assert.equal(s.lastRake.y, 3);
  }
  const { g } = open(1);
  for (let frame = 0; frame < 120; frame++) g.update(1 / 60, input(['KeyQ', 'KeyE']));
  assert.equal(g.getState().rakes, 0, 'a key that is only held never rakes');
  assert.equal(g.getState().moves, LEVELS[0].moves);
});

test('one rake lines up two matches no single swap can: six gems for one move', () => {
  const { g, h } = open(1, { board: TWO_LINES }),
    start = g.getState();
  assert.deepEqual(start.board, TWO_LINES);
  const swapBest = Math.max(
    ...legalSwaps(start.board).map((m) => findMatches(applySwap(start.board, m.a, m.b)).length),
  );
  assert.equal(swapBest, 4, 'the best adjacent swap clears four gems at once');
  assert.equal(
    legalSwaps(start.board).some((m) =>
      findMatches(applySwap(start.board, m.a, m.b)).includes('0,0'),
    ),
    false,
    'no adjacent swap can match on the top-left cell',
  );
  tap(g, 'KeyE');
  let s = untilSlid(g);
  assert.equal(s.mode, 'clear');
  assert.equal(s.combo, 1);
  assert.deepEqual([...s.pending].sort(), ['0,0', '0,5', '1,0', '1,5', '2,0', '2,5']);
  assert.equal(
    s.board[0][0],
    TWO_LINES[0][6],
    'the gem pushed off the right edge came back on the left',
  );
  assert.equal(s.lastRake.matched, true);
  assert.equal(h.sounds.at(-1), 'chime1');
  for (let i = 0; i < 60 && g.getState().mode === 'clear'; i++) g.update(1 / 60, input());
  s = g.getState();
  assert.equal(s.score, 6 * 20, 'a raked match scores 20 a gem like any other');
  assert.equal(s.moves, LEVELS[0].moves - 1);
  settle(g);
  assert.equal(g.getState().moves, LEVELS[0].moves - 1, 'the cascade costs nothing more');
  assert.ok(!h.sounds.includes('thud'));
});

test('a rake that lines nothing up still costs the move, while an illegal swap stays free', () => {
  const raked = open(1, { board: TWO_LINES }),
    swapped = open(1, { board: TWO_LINES });
  tap(raked.g, 'KeyQ');
  const s = untilSlid(raked.g);
  assert.equal(s.mode, 'ready');
  assert.deepEqual(s.board[0], slid(TWO_LINES[0], -1));
  assert.deepEqual(s.board.slice(1), TWO_LINES.slice(1));
  assert.equal(s.moves, LEVELS[0].moves - 1);
  assert.equal(s.score, 0);
  assert.equal(s.lastRake.matched, false);
  assert.equal(s.feedback, 'rake-wasted');
  assert.deepEqual(raked.h.sounds, ['rake', 'thud']);
  assert.match(s.status.en, /Rake made no match · 1 move spent/);
  assert.match(s.status.zh, /耙地没有连线 · 花掉1步/);
  const illegal = { a: { x: 1, y: 0 }, b: { x: 2, y: 0 } };
  assert.equal(applySwap(TWO_LINES, illegal.a, illegal.b), null);
  swap(swapped.g, illegal);
  settle(swapped.g);
  const t = swapped.g.getState();
  assert.deepEqual(t.board, TWO_LINES);
  assert.equal(t.moves, LEVELS[0].moves);
  assert.equal(t.feedback, 'invalid');
});

test('a wasted rake that leaves no matching swap gets the usual free remix, nothing more', () => {
  const { g, h } = open(1, { board: LAST_SWAP });
  assert.ok(legalSwaps(g.getState().board).length > 0);
  rake(g, 3, -1);
  let s = untilSlid(g);
  assert.equal(findMatches(s.board).length, 0);
  assert.equal(legalSwaps(s.board).length, 0);
  assert.equal(s.mode, 'mix-lift');
  assert.equal(s.mixes, 1);
  assert.match(s.status.en, /NO MATCHING SWAP LEFT · FREE REMIX/);
  assert.ok(h.sounds.includes('thud'));
  settle(g);
  s = g.getState();
  assert.equal(s.mode, 'ready');
  assert.equal(s.moves, LEVELS[0].moves - 1, 'only the rake itself was paid for');
  assert.equal(s.score, 0);
  assert.equal(findMatches(s.board).length, 0);
  assert.ok(legalSwaps(s.board).some((m) => findMatches(applySwap(s.board, m.a, m.b)).length));
});

test('the rake reads the cursor before anything else on the same step', () => {
  const { g } = open(1, { seed: 3 }),
    before = g.getState();
  cursorToRow(g, 2);
  g.update(1 / 60, input([], ['KeyE', 'ArrowDown', 'Space', 'KeyH'], cellPoint({ x: 5, y: 6 })));
  let s = g.getState();
  assert.equal(s.mode, 'rake');
  assert.equal(s.rake.y, 2, 'the row the HUD named is the row that slides');
  assert.deepEqual(s.cursor, { x: 0, y: 2 });
  assert.equal(s.selected, null);
  assert.equal(s.hint, null);
  s = untilSlid(g);
  assert.deepEqual(s.board[2], slid(before.board[2], 1));
  const both = open(1, { seed: 3 }).g;
  both.update(1 / 60, input([], ['KeyQ', 'KeyE']));
  assert.equal(both.getState().mode, 'ready', 'Q and E together cancel out');
  assert.equal(both.getState().moves, LEVELS[0].moves);
});

test('raking is ignored while the board resolves, on the select screen and after the garden ends', () => {
  for (const seed of [1, 2, 3]) {
    const plain = open(1, { seed }),
      mashed = open(1, { seed }),
      move = legalSwaps(plain.g.getState().board)[0];
    swap(plain.g, move);
    swap(mashed.g, move);
    for (let frame = 0; frame < 900 && plain.g.getState().resolving; frame++) {
      plain.g.update(1 / 60, input());
      mashed.g.update(1 / 60, input([], [frame % 2 ? 'KeyQ' : 'KeyE']));
      assert.equal(mashed.g.getState().rakes, 0);
    }
    assert.deepEqual(mashed.g.getState(), plain.g.getState(), `seed ${seed}`);
    assert.deepEqual(mashed.h.sounds, plain.h.sounds);
    tap(mashed.g, 'KeyE');
    const sliding = mashed.g.getState();
    for (const code of ['KeyQ', 'KeyE', 'KeyQ']) tap(mashed.g, code);
    assert.equal(mashed.g.getState().rake.direction, sliding.rake.direction);
    assert.equal(mashed.g.getState().rake.y, sliding.rake.y);
    assert.equal(untilSlid(mashed.g).rakes, 1, 'a slide in flight cannot be raked again');
  }
  const menu = open(9, { launch: false });
  for (const code of ['KeyQ', 'KeyE']) tap(menu.g, code);
  assert.equal(menu.g.getState().menu.cursor, 9);
  assert.equal(menu.g.getState().rakes, 0);
  assert.equal(menu.g.getState().rakeOffer.used, 0);
  assert.deepEqual(menu.h.sounds, []);
});

test('raking cannot be farmed: every rake costs a move and the garden ends when they run out', () => {
  for (const level of [1, 4, 22]) {
    const { g, h } = open(level, { seed: 2 }),
      budget = LEVELS[level - 1].moves;
    let spent = 0;
    for (let turn = 0; turn < 80; turn++) {
      const s = g.getState();
      if (s.phase !== 'playing' || s.mode === 'garden-clear') break;
      assert.equal(s.moves, budget - spent);
      assert.equal(s.rakes, spent);
      rake(g, turn % 7, turn % 3 ? 1 : -1);
      spent++;
      settle(g);
    }
    const s = g.getState();
    assert.ok(spent <= budget);
    assert.equal(s.moves, budget - spent);
    assert.ok(
      s.score >= s.totalCleared * 20 && s.score <= s.totalCleared * 20 * 5,
      'points come only from matched gems',
    );
    if (!cleared(s)) {
      assert.equal(s.phase, 'lost');
      assert.equal(spent, budget);
      assert.equal(h.ends.length, 1);
      assert.equal(s.rakeOffer.state, 'off');
      const frozen = g.getState();
      for (let frame = 0; frame < 60; frame++)
        g.update(1 / 60, input(['KeyE'], ['KeyE', 'KeyQ'], cellPoint({ x: 2, y: 2 })));
      assert.deepEqual(g.getState(), frozen);
      assert.equal(h.ends.length, 1);
    }
  }
});

test('rakes reset with each garden and each new game, and the first-rake prompt is taught once', () => {
  const hint = /RAKE THE CURSOR ROW SIDEWAYS · ALWAYS COSTS 1 MOVE/;
  for (const seed of [1, 2, 3]) {
    const { g, h } = open(1, { seed });
    assert.ok(
      shown(g).some((d) => hint.test(d.text)),
      'a new game teaches the rake on the canvas',
    );
    assert.equal(g.getState().rakeTaught, false);
    rake(g, 3, 1);
    settle(g);
    assert.equal(g.getState().rakeTaught, true);
    for (let turn = 0; turn < 40 && !cleared(g.getState()); turn++) {
      const s = g.getState();
      assert.equal(s.phase, 'playing', `seed ${seed} still has moves`);
      assert.ok(!shown(g).some((d) => hint.test(d.text)), 'the prompt goes once the rake is used');
      swap(g, bestSwap(s).move);
      settle(g);
    }
    let s = g.getState();
    assert.equal(s.mode, 'garden-clear');
    assert.equal(s.rakes, 1);
    assert.equal(s.rakeOffer.state, 'off');
    assert.doesNotMatch(s.status.en, /Rake/);
    const kept = { moves: s.moves, score: s.score };
    for (const code of ['KeyQ', 'KeyE']) tap(g, code);
    s = g.getState();
    assert.equal(s.level, 1, 'a rake key does not start the next garden');
    assert.deepEqual({ moves: s.moves, score: s.score }, kept);
    assert.equal(h.sounds.filter((name) => name === 'rake').length, 1);
    tap(g, 'Space');
    s = g.getState();
    assert.equal(s.level, 2);
    assert.equal(s.moves, LEVELS[1].moves);
    assert.equal(s.rakes, 0);
    assert.equal(s.rake, null);
    assert.equal(s.lastRake, null);
    assert.deepEqual(s.furrows, Array(7).fill(0));
    assert.deepEqual(s.rakeOffer, { state: 'ready', row: 1, cost: 1, used: 0 });
    assert.equal(s.rakeTaught, true);
    assert.ok(!shown(g).some((d) => hint.test(d.text)));
    const again = createGame(harness({ seed }).env),
      fresh = again.getState();
    assert.equal(fresh.rakes, 0);
    assert.equal(fresh.rakeTaught, false);
    assert.equal(fresh.moves, LEVELS[0].moves);
    assert.ok(shown(again).some((d) => hint.test(d.text)));
  }
});

test('a gardener who never rakes plays the old game: same boards, exact 20-a-gem scoring', () => {
  const recorded = [
    { level: 5, score: 2160, cleared: 105 },
    { level: 21, score: 660, cleared: 33 },
  ];
  for (const { level, score, cleared: gems } of recorded) {
    const { g, h } = open(level, { seed: 3 });
    let earned = 0,
      wasClearing = false,
      swaps = 0;
    for (let turn = 0; turn < 60 && g.getState().phase === 'playing'; turn++) {
      swap(g, legalSwaps(g.getState().board)[0]);
      swaps++;
      for (let frame = 0; frame < 1200 && g.getState().resolving; frame++) {
        const s = g.getState(),
          clearing = s.mode === 'clear';
        if (clearing && !wasClearing) earned += 20 * s.pending.length * Math.min(s.combo, 5);
        wasClearing = clearing;
        g.update(1 / 60, input());
      }
    }
    const s = g.getState();
    assert.equal(s.phase, 'lost');
    assert.equal(s.score, score, `garden ${level} scores what it did before the rake existed`);
    assert.equal(s.totalCleared, gems);
    assert.equal(s.score, earned, '20 a gem times the cascade step');
    assert.equal(swaps, LEVELS[level - 1].moves, 'only swaps spent moves');
    assert.equal(s.rakes, 0);
    assert.equal(s.lastRake, null);
    assert.equal(s.rakeTaught, false);
    assert.deepEqual(s.furrows, Array(7).fill(0));
    assert.ok(!h.sounds.some((name) => ['rake', 'thud'].includes(name)));
  }
});

test('a raked run is identical at 30, 60 and 120 Hz', () => {
  for (const level of [2, 8, 24]) {
    const runs = [30, 60, 120].map((hz) => {
      const { g, h } = open(level, { seed: 5 });
      for (let turn = 0; turn < 9; turn++) {
        const s = g.getState();
        if (s.phase !== 'playing' || s.mode !== 'ready') break;
        if (turn % 3 === 2) swap(g, legalSwaps(s.board)[0], hz);
        else rake(g, (turn * 3) % 7, turn % 2 ? -1 : 1, hz);
        settle(g, hz);
      }
      return { s: g.getState(), sounds: h.sounds };
    });
    for (const run of runs.slice(1)) {
      assert.deepEqual(run.s.board, runs[0].s.board, `garden ${level}`);
      assert.deepEqual(run.s.soil, runs[0].s.soil);
      assert.equal(run.s.score, runs[0].s.score);
      assert.equal(run.s.moves, runs[0].s.moves);
      assert.equal(run.s.rakes, runs[0].s.rakes);
      assert.equal(run.s.harvested, runs[0].s.harvested);
      assert.deepEqual(run.s.collected, runs[0].s.collected);
      assert.deepEqual(run.sounds, runs[0].sounds);
    }
    assert.ok(runs[0].s.rakes >= 4);
  }
});

test('soil stays with its tile: gems slide over the beds, and a raked match turns its own bed', () => {
  const { g, h } = open(3, { board: BED_ROW }),
    start = g.getState();
  assert.deepEqual(start.board, BED_ROW);
  assert.equal(start.objective.goals[0].progress, 0);
  rake(g, 4, 1);
  let s = untilSlid(g);
  assert.deepEqual(s.soil, start.soil, 'the beds do not slide with the row');
  assert.deepEqual(s.board[4], slid(BED_ROW[4], 1));
  assert.deepEqual([...s.pending].sort(), ['4,0', '4,1', '4,2', '4,3', '5,3', '6,3']);
  assert.equal(s.soil[4][2], 1);
  assert.equal(s.soil[5][3], 0);
  for (let i = 0; i < 60 && g.getState().mode === 'clear'; i++) g.update(1 / 60, input());
  s = g.getState();
  assert.equal(s.soil[4][2], -1, 'the leaf bed turned under the raked leaves');
  assert.equal(s.soil[5][3], -1, 'the rose bed turned under the column the rake completed');
  assert.equal(s.soil[4][1], 3, 'a bed of another kind stays');
  assert.equal(s.objective.goals[0].progress, 2);
  assert.equal(h.sounds.at(-1), 'pat');
  settle(g);
  assert.equal(g.getState().moves, LEVELS[2].moves - 1);
  const other = open(3, { board: BED_ROW });
  rake(other.g, 4, -1);
  const wasted = untilSlid(other.g);
  assert.deepEqual(wasted.soil, start.soil);
  assert.equal(wasted.objective.goals[0].progress, 0);
  assert.equal(wasted.moves, LEVELS[2].moves - 1);
});

test('seed pods ride the rake sideways and round the edge, and are only ever picked on the bottom row', () => {
  let wraps = 0;
  for (const seed of [1, 2, 3, 4])
    for (const level of [21, 22, 27, 30]) {
      const { g } = open(level, { seed }),
        direction = seed % 2 ? 1 : -1;
      for (let step = 0; step < 4; step++) {
        const before = g.getState();
        if (before.phase !== 'playing' || before.mode !== 'ready') break;
        const [x, y] = podsOf(before.board)[0].split(',').map(Number),
          landing = (x + direction + 7) % 7,
          label = `garden ${level} seed ${seed} step ${step}`;
        rake(g, y, direction);
        const after = untilSlid(g);
        assert.equal(after.board[y][landing], POD, label);
        assert.equal(podsOf(after.board).length, podsOf(before.board).length, label);
        assert.equal(after.harvested, before.harvested, 'a slide alone never harvests');
        assert.equal(after.moves, before.moves - 1);
        if (landing !== x + direction) wraps++;
        settle(g);
        const settled = g.getState();
        assert.ok(!settled.board[6].includes(POD), 'no pod rests on the harvest row');
        assert.ok(settled.harvested >= before.harvested);
      }
    }
  assert.ok(wraps > 0, 'a pod pushed off one edge came back on the other');
});

test('on pod garden 21 one rake clears the column under a pod and the old rule harvests it', () => {
  const { g, h } = open(21, { board: POD_DROP }),
    start = g.getState(),
    planted = POD_DROP.map((row) => row.slice());
  planted[2][3] = POD;
  assert.deepEqual(start.board, planted);
  assert.deepEqual(start.objective.goals, [{ kind: 'pods', target: 3, progress: 0 }]);
  rake(g, 4, 1);
  let s = untilSlid(g);
  assert.deepEqual([...s.pending].sort(), ['3,3', '4,3', '5,3', '6,3']);
  assert.equal(s.harvested, 0);
  assert.equal(s.board[2][3], POD);
  settle(g);
  s = g.getState();
  assert.ok(s.harvested >= 1, 'the pod fell four rows and was picked on the bottom row');
  assert.equal(s.moves, LEVELS[20].moves - 1, 'four swaps of walking saved for one rake');
  assert.equal(s.rakes, 1);
  assert.equal(s.objective.goals[0].progress, s.harvested);
  assert.ok(h.sounds.includes('coin'));
});

test('a bot that takes a rake when it clearly beats the best swap clears the gardens, pods included', () => {
  const seeds = [1, 2, 3, 4];
  let rakeAwareLeft = 0,
    swapOnlyLeft = 0,
    rakes = 0;
  for (const level of LEVEL_NUMBERS) {
    let wins = 0;
    for (const seed of seeds) {
      const aware = play(level, 'rake-aware', { seed }),
        plain = play(level, 'swap-only', { seed });
      wins += aware.cleared;
      rakes += aware.plan.filter(([kind]) => kind === 'rake').length;
      rakeAwareLeft += aware.s.moves;
      swapOnlyLeft += plain.s.moves;
      assert.equal(plain.s.rakes, 0);
      assert.ok(aware.h.ends.length <= 1);
    }
    assert.ok(wins >= 3, `garden ${level}: the rake-aware bot cleared ${wins}/4`);
  }
  assert.ok(rakes >= 30, `the bot raked ${rakes} times`);
  assert.ok(
    rakeAwareLeft > swapOnlyLeft,
    `raking saves moves: ${rakeAwareLeft} left against ${swapOnlyLeft}`,
  );
});

test('a greedy raker who never swaps cannot stall any garden: it clears or runs out of moves', () => {
  for (const level of LEVEL_NUMBERS)
    for (const seed of [1, 2]) {
      const run = play(level, 'rake-only', { seed }),
        s = run.s,
        budget = LEVELS[level - 1].moves;
      assert.ok(run.plan.every(([kind]) => kind === 'rake'));
      assert.equal(s.rakes, run.plan.length);
      assert.equal(s.moves, budget - run.plan.length, `garden ${level} seed ${seed}`);
      assert.ok(run.cleared || (s.phase === 'lost' && s.moves === 0), `garden ${level} ended`);
      assert.equal(run.h.ends.length, s.phase === 'playing' ? 0 : 1);
      finiteTree(s);
    }
});

test('every cue of the voice is reached in play and nothing undeclared is emitted', () => {
  const heard = new Set(),
    known = voiceSounds(meta.audio);
  for (const level of [3, 5, 12, 21, 26])
    for (const seed of [1, 2, 3])
      for (const policy of ['rake-aware', 'rake-only'])
        for (const name of play(level, policy, { seed }).h.sounds) heard.add(name);
  const wasted = open(1, { board: TWO_LINES });
  tap(wasted.g, 'KeyQ');
  settle(wasted.g);
  for (const name of wasted.h.sounds) heard.add(name);
  for (const cue of [...OWN_CUES, 'coin', 'win', 'lose', 'move']) assert.ok(heard.has(cue), cue);
  for (const name of heard) assert.ok(known.includes(name), `${name} is shared or declared`);
});

test('the rake HUD, prompts and status follow the cursor and hide when the rake cannot be used', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = open(1, { lang, board: TWO_LINES }),
      has = (text) => shown(g).some((d) => d.text === text),
      word = (en, zh) => (lang === 'en' ? en : zh);
    assert.ok(has(word('RAKE', '耙地')));
    assert.ok(has(word('ROW 1', '第1行')));
    assert.ok(has('Q') && has('E'));
    assert.ok(has(word('1 MOVE EACH', '每次花1步')));
    assert.ok(has(word('USED 0', '已耙0次')));
    assert.match(
      g.getState().status[lang],
      word(/Rake Q \/ E: row 1, 1 move$/, /耙地 Q \/ E：第1行，花1步$/),
    );
    cursorToRow(g, 5);
    assert.ok(has(word('ROW 6', '第6行')));
    assert.match(g.getState().status[lang], word(/row 6, 1 move$/, /第6行，花1步$/));
    cursorToRow(g, 0);
    tap(g, 'KeyE');
    for (let frame = 0; frame < 6; frame++) g.update(1 / 60, input());
    assert.equal(g.getState().mode, 'rake');
    assert.ok(has(word('WAIT...', '稍候...')));
    assert.ok(!has('Q') && !has('E') && !has(word('ROW 1', '第1行')), 'no key prompt mid-slide');
    assert.ok(
      has(
        word(
          'Raking row 1 · the end gem wraps round · 1 move',
          '正在耙第1行 · 末端宝石绕回另一侧 · 花1步',
        ),
      ),
    );
    assert.match(g.getState().status[lang], word(/Rake: wait for the board$/, /耙地：等棋盘落稳$/));
    assertLegible(shown(g), lang, `${lang} mid-slide`);
    settle(g);
    assert.ok(has(word('USED 1', '已耙1次')));
    assert.ok(has('Q') && has('E'));
    assertLegible(shown(g), lang, `${lang} after a rake`);
  }
});

test('slides, furrows, bursts and both screens draw in English and Chinese', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = open(25, { lang, seed: 2 }),
      modes = new Set();
    assertLegible(shown(g), lang, `${lang} opening frame`);
    for (let turn = 0; turn < 8 && g.getState().phase === 'playing'; turn++) {
      if (g.getState().mode !== 'ready') break;
      rake(g, (turn * 2) % 7, turn % 2 ? 1 : -1);
      for (let frame = 0; frame < 900 && g.getState().resolving; frame++) {
        g.update(1 / 60, input());
        if (frame % 3 === 0) {
          modes.add(g.getState().mode);
          const { ctx, drawn } = textCanvas();
          assert.doesNotThrow(() => g.draw(ctx));
          assertLegible(drawn, lang, `${lang} turn ${turn} frame ${frame}`);
        }
      }
      assert.ok(g.getState().furrows.some((life) => life > 0));
    }
    for (const mode of ['rake', 'clear', 'fall']) assert.ok(modes.has(mode), `${mode} was drawn`);
    const won = play(2, 'rake-aware', { lang, seed: 1 });
    assert.equal(won.s.mode, 'garden-clear');
    for (let frame = 0; frame < 30; frame++) won.g.update(1 / 60, input());
    assertLegible(shown(won.g), lang, `${lang} garden restored`);
    assert.ok(!shown(won.g).some((d) => d.text === 'Q'), 'no rake prompt between gardens');
    const lost = play(4, 'blind-rake', { lang, seed: 1 });
    assert.equal(lost.s.phase, 'lost');
    assertLegible(shown(lost.g), lang, `${lang} out of moves`);
    assert.ok(!shown(lost.g).some((d) => d.text === 'Q'));
    const menu = open(12, { lang, launch: false }).g;
    for (let frame = 0; frame < 40; frame++) menu.update(1 / 60, input());
    assertLegible(shown(menu), lang, `${lang} garden select`);
  }
});

test('effects never reach the game random stream and the opening frame already shows the look', () => {
  const calls = { drawn: 0, quiet: 0 },
    runs = ['drawn', 'quiet'].map((kind) => {
      const h = harness({ seed: 6 }),
        random = h.env.random;
      h.env.random = () => {
        calls[kind]++;
        return random();
      };
      const g = createGame(h.env);
      for (let turn = 0; turn < 6; turn++) {
        rake(g, turn, turn % 2 ? 1 : -1);
        for (let frame = 0; frame < 900 && g.getState().resolving; frame++) {
          g.update(1 / 60, input());
          if (kind === 'drawn') g.draw(mockContext());
        }
      }
      return g.getState();
    });
  assert.deepEqual(runs[0], runs[1]);
  assert.equal(calls.drawn, calls.quiet);
  const fills = new Set(),
    ctx = mockContext();
  let style = '';
  Object.defineProperty(ctx, 'fillStyle', { get: () => style, set: (v) => (style = v) });
  ctx.fillRect = () => fills.add(style);
  createGame(harness().env).draw(ctx);
  for (const old of ['#172d30', '#10262a', '#091e23', '#1d3a39', '#233f3d'])
    assert.ok(!fills.has(old), `the house teal ${old} is gone`);
  assert.ok(fills.size >= 40, `the opening frame uses ${fills.size} colours`);
});

test('long seeded runs with rakes, swaps and stray keys stay finite, bounded and end at most once', () => {
  const codes = [
    'KeyQ',
    'KeyE',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Space',
    'Enter',
    'KeyH',
  ];
  for (const lang of ['en', 'zh'])
    for (const [level, seed] of [
      [1, 11],
      [8, 12],
      [22, 13],
      [30, 14],
    ]) {
      const { g, h } = open(level, { seed, lang }),
        random = seeded(seed * 7),
        ctx = mockContext();
      for (let frame = 0; frame < 6000; frame++) {
        const pressed = frame % 5 === 0 ? [codes[Math.floor(random() * codes.length)]] : [],
          pointer =
            frame % 37 === 0
              ? { x: random() * 480, y: random() * 320, clicked: true, down: frame % 2 === 0 }
              : {};
        g.update(1 / 60, input([], pressed, pointer));
        if (frame % 150 === 0) {
          const s = g.getState();
          finiteTree(s);
          assert.ok(s.sparkles.length <= 98);
          assert.equal(s.furrows.length, 7);
          assert.ok(s.furrows.every((life) => life >= 0 && life <= RAKE.furrowSeconds));
          assert.ok(s.moves >= 0);
          assert.doesNotThrow(() => JSON.stringify(s));
          g.draw(ctx);
        }
      }
      assert.ok(h.ends.length <= 1);
      assert.ok(['playing', 'won', 'lost'].includes(g.getState().phase));
    }
});

function blindKeys(level, kind, seed) {
  const { g } = open(level, { seed }),
    random = seeded(seed + 7),
    keys = [
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Space',
      'Enter',
      'KeyH',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyQ',
      'KeyE',
    ];
  for (let frame = 0; frame < 30 * 90; frame++) {
    let pressed = [];
    if (kind === 'mash') pressed = [keys[frame % keys.length]];
    else if (kind === 'random') pressed = [keys[Math.floor(random() * keys.length)]];
    else if (frame % 4 === 0) pressed = [random() < 0.5 ? 'KeyQ' : 'KeyE'];
    g.update(1 / 30, input([], pressed));
  }
  return g.getState();
}

test('blind rakers win at most 25% of any garden from garden 3, and no more than blind swappers', () => {
  const seeds = Array.from({ length: 16 }, (_, i) => i + 1),
    keySeeds = [1, 2, 3, 4, 5, 6],
    totals = { 'blind-swap': 0, 'blind-rake': 0, 'blind-mix': 0 };
  for (const level of BLIND_LEVELS) {
    for (const policy of Object.keys(totals)) {
      const wins = seeds.filter((seed) => play(level, policy, { seed }).cleared).length;
      totals[policy] += wins;
      if (policy !== 'blind-swap')
        assert.ok(
          wins / seeds.length <= BLIND_CAP,
          `garden ${level} ${policy}: ${wins}/${seeds.length}`,
        );
    }
    for (const kind of ['mash', 'random', 'rake-keys']) {
      const wins = keySeeds.filter((seed) => cleared(blindKeys(level, kind, seed))).length;
      assert.ok(
        wins / keySeeds.length <= BLIND_CAP,
        `garden ${level} ${kind}: ${wins}/${keySeeds.length}`,
      );
    }
  }
  assert.ok(
    totals['blind-rake'] <= totals['blind-swap'],
    `random rakes won ${totals['blind-rake']}, random swaps ${totals['blind-swap']}`,
  );
  assert.ok(
    totals['blind-mix'] <= totals['blind-swap'],
    `rakes mixed with swaps won ${totals['blind-mix']}, random swaps ${totals['blind-swap']}`,
  );
});
