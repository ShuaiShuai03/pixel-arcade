import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, canPlace, meta, LEVELS, LEVEL_COUNT } from '../src/games/blockfall.js';
import {
  HOIST_CHARGES,
  HOIST_TIME,
  HOIST_NOTE_TIME,
  HOIST_HINT_PIECES,
  HOIST_HINT_DEPTH,
  CONTACT_LIMIT,
  LOCK,
} from '../src/games/blockfall-rules.js';
import { createFx, stepFx, clearFx, drawFx, MAX_PARTICLES } from '../src/games/blockfall-fx.js';
import { textWidth, HOIST_NOTES, HOIST_PROMPT } from '../src/games/blockfall-text.js';
import { voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const TICK = 1 / 60;
const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;
const OWN_CUES = ['winch', 'hook', 'jam', 'rumble', 'raise', 'lit'];

function open(level = 1, { seed = 1, lang = 'en', hz = 60 } = {}) {
  const h = harness({ seed, lang });
  let unlocked = level,
    draws = 0;
  const random = h.env.random;
  h.env.random = () => {
    draws++;
    return random();
  };
  h.env.progress = {
    unlocked: () => unlocked,
    unlock: (n) => {
      unlocked = Math.max(unlocked, n);
    },
  };
  const game = createGame(h.env);
  if (level > 1) game.update(1 / hz, input([], ['Space']));
  return { game, ...h, draws: () => draws };
}
function begin(level = 1, options = {}) {
  const session = open(level, options);
  while (session.game.getState().ready > 0) session.game.update(TICK, input());
  return session;
}
const tap = (game, ...codes) => game.update(TICK, input([], codes));
function wait(game, frames, held = []) {
  for (let n = 0; n < frames; n++) game.update(TICK, input(held));
}
function until(game, reached, held = [], limit = 4000) {
  for (let n = 0; n < limit; n++) {
    const st = game.getState();
    if (reached(st)) return st;
    game.update(TICK, input(held));
  }
  assert.fail('the awaited state never came');
}
const settled = (st) =>
  st.phase !== 'playing' || st.litTimer > 0 || (st.piece && !st.clearTimer && st.ready <= 0);
function steer(game, { turns = 0, x }) {
  for (let n = 0; n < turns; n++) tap(game, 'ArrowUp');
  for (let n = 0; n < 12 && game.getState().piece.x !== x; n++)
    tap(game, game.getState().piece.x < x ? 'ArrowRight' : 'ArrowLeft');
  assert.equal(game.getState().piece.x, x);
}
function drop(game) {
  tap(game, 'Space');
  return until(game, settled);
}
function place(game, name, target) {
  assert.equal(game.getState().piece.name, name);
  steer(game, target);
  return drop(game);
}
const cells = (st) => st.board.flat().filter(Boolean).length;
const ledger = (st) => st.injected + st.placed - st.removed - st.discarded;
const core = (st) => ({
  board: st.board,
  piece: st.piece,
  score: st.score,
  lines: st.lines,
  locks: st.locks,
  hold: st.hold,
  preview: st.preview,
  hoists: st.hoists,
  hoisted: st.hoisted,
  fall: st.fall,
  groundedTime: st.groundedTime,
  contactAge: st.contactAge,
  lockResets: st.lockResets,
  time: st.time,
});
function drawnText(game) {
  const out = [],
    ctx = mockContext();
  ctx.fillText = (value, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)[1]);
    out.push({ value: String(value), x, y, size, align: ctx.textAlign });
  };
  game.draw(ctx);
  return out;
}
const shows = (game, value) => drawnText(game).some((t) => t.value === value);

test('identity: the signature and the voice are declared, well formed and as assigned', () => {
  assert.deepEqual(meta.signature.name, { en: 'Crane hoist', zh: '吊车回升' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 150, `${en.length} characters`);
  assert.match(en, /\bV\b.*hoist.*top/i);
  assert.match(en, /three hooks.*spends one.*returns one/i);
  assert.match(zh, /按V.*吊回.*三个吊钩.*用掉一个.*收回一个/);
  assert.notEqual(en, zh);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 0.8);
  for (const cue of OWN_CUES) assert.ok(Array.isArray(meta.audio.cues[cue]), cue);
  assert.ok(meta.audio.cues.hit.length >= 2, 'the lock is re-voiced as a two-tone girder clank');
  const key = meta.keys.find((k) => k.keys === 'V');
  assert.match(key.label.en, /hoist/i);
  assert.match(key.label.zh, /吊/);
  const button = meta.touchControls.find((c) => c.code === 'KeyV');
  assert.match(button.code, TOUCH_CODE);
  assert.match(button.label.en, /hoist/i);
  assert.match(button.label.zh, /\p{Script=Han}/u);
  assert.match(meta.description.en, /V has the site crane hoist/);
  assert.match(meta.description.zh, /按V让工地吊车/);
  const retry = meta.keys.find((k) => k.keys === 'X');
  assert.match(retry.label.en, /score, queue and hooks/);
  assert.match(retry.label.zh, /分数、队列和吊钩/);
  assert.equal(HOIST_CHARGES, 3);
  assert.deepEqual(Object.keys(HOIST_NOTES).sort(), [
    'blocked',
    'earned',
    'empty',
    'ready',
    'reeling',
    'top',
  ]);
  for (const [en, zh] of [...Object.values(HOIST_NOTES), HOIST_PROMPT]) {
    assert.notEqual(en, zh);
    assert.match(zh, /\p{Script=Han}/u);
    assert.ok(textWidth(en, 12) <= 128 && textWidth(zh, 12) <= 128, `${en} / ${zh}`);
  }
});

test('identity: V hoists the falling piece to the top with its column and rotation, for one hook', () => {
  const { game, sounds } = begin(1, { seed: 3 });
  assert.equal(game.getState().hoists, HOIST_CHARGES);
  tap(game, 'ArrowUp');
  tap(game, 'ArrowRight');
  tap(game, 'ArrowRight');
  const low = until(game, (st) => st.grounded, ['ArrowDown']);
  tap(game, 'ArrowLeft');
  const before = game.getState();
  assert.ok(before.lockResets >= 1 && before.piece.y > 10 && before.touched);
  assert.equal(before.hoistReady, true);
  sounds.length = 0;
  tap(game, 'KeyV');
  const up = game.getState();
  assert.equal(up.piece.y, 0);
  assert.equal(up.piece.x, before.piece.x);
  assert.equal(up.piece.rotation, before.piece.rotation);
  assert.deepEqual(up.piece.matrix, before.piece.matrix);
  assert.equal(up.piece.name, low.piece.name);
  assert.equal(up.hoists, HOIST_CHARGES - 1);
  assert.equal(up.hoisted, 1);
  assert.equal(up.locks, 0);
  assert.deepEqual([up.groundedTime, up.contactAge, up.touched], [0, 0, false]);
  assert.equal(up.lockResets, before.lockResets, 'the reset budget is not refunded');
  assert.equal(up.ghostY, before.ghostY, 'the ghost still marks the same landing');
  assert.equal(up.score, before.score);
  assert.deepEqual(up.board, before.board);
  assert.deepEqual(sounds, ['winch']);
  assert.ok(up.hoistTimer > 0 && up.hoistTimer <= HOIST_TIME);
  assert.equal(up.hoistFrom, before.piece.y);
  const frames = Math.round(HOIST_TIME * 60);
  wait(game, frames - 2);
  assert.equal(game.getState().piece.y, 0, 'the cable is still reeling in');
  wait(game, 2);
  assert.equal(game.getState().hoistTimer, 0);
  assert.deepEqual(sounds, ['winch', 'hook']);
  const falling = until(game, (st) => st.piece.y > 0);
  assert.ok(Math.abs(falling.time - up.time - HOIST_TIME - LEVELS[0].interval) < 2 * TICK);
});

test('identity: the Hoist touch button is the same route, and the canvas and the menu ignore it', () => {
  const button = meta.touchControls.find((c) => /hoist/i.test(c.label.en));
  const byKey = begin(1, { seed: 5 }),
    byTouch = begin(1, { seed: 5 });
  wait(byKey.game, 200);
  wait(byTouch.game, 200);
  tap(byKey.game, 'KeyV');
  byTouch.game.update(TICK, input([], [button.code]));
  assert.deepEqual(byTouch.game.getState(), byKey.game.getState());
  assert.equal(byTouch.game.getState().hoisted, 1);
  const plain = begin(1, { seed: 5 }),
    poked = begin(1, { seed: 5 });
  for (let n = 0; n < 200; n++) {
    plain.game.update(TICK, input());
    poked.game.update(
      TICK,
      input([], [], { x: 60 + n, y: 20 + n, down: true, clicked: n % 7 === 0 }),
    );
  }
  assert.deepEqual(poked.game.getState(), plain.game.getState());
  const picker = harness();
  picker.env.progress = { unlocked: () => 4, unlock() {} };
  const menu = createGame(picker.env);
  for (let n = 0; n < 5; n++) menu.update(TICK, input(['KeyV'], ['KeyV']));
  assert.equal(menu.getState().menu.cursor, 4, 'V neither moves nor starts in the district select');
  assert.equal(menu.getState().hoisted, 0);
  assert.deepEqual(picker.sounds, []);
});

function supplyRun(rescue) {
  const session = begin(14);
  const { game } = session;
  assert.equal(game.getState().piece.name, 'O');
  until(game, (st) => st.grounded);
  const marks = {};
  if (rescue) {
    tap(game, 'KeyV');
    marks.afterHoist = game.getState().hoists;
    steer(game, { x: 5 });
    drop(game);
  } else until(game, (st) => st.locks === 1 && st.piece);
  place(game, 'O', { x: 7 });
  marks.beforeClear = game.getState().hoists;
  place(game, 'I', { turns: 1, x: 7 });
  return { ...session, marks, state: game.getState() };
}
test('identity: a hoist rescues a misdrop on a fixed supply, and the double it sets up returns the hook', () => {
  const lost = supplyRun(false),
    saved = supplyRun(true);
  assert.equal(lost.state.lines, 0, 'the square that landed on the lip blocks the pit');
  assert.equal(lost.state.hoists, HOIST_CHARGES);
  assert.equal(saved.state.lines, 2);
  assert.equal(saved.state.levelLines, 2);
  assert.equal(saved.marks.afterHoist, HOIST_CHARGES - 1, 'the rescue costs a hook');
  assert.equal(saved.marks.beforeClear, HOIST_CHARGES - 1);
  assert.equal(saved.state.hoists, HOIST_CHARGES, 'two lines at once reel the hook back');
  assert.equal(saved.state.hoistNote, 'earned');
  assert.ok(saved.sounds.includes('raise'));
  assert.ok(saved.state.score > lost.state.score + 300 * 14 - 100);
  assert.equal(saved.state.locks, lost.state.locks);
  assert.equal(cells(saved.state), ledger(saved.state));
  assert.equal(cells(lost.state), ledger(lost.state));
  assert.ok(saved.state.time > lost.state.time - 1, 'the hoist also costs the time to fall again');
});

test('identity: a district gives three hooks; the fourth press is refused once, at no cost', () => {
  const { game, sounds } = begin(1, { seed: 2 });
  for (let n = 1; n <= HOIST_CHARGES; n++) {
    until(game, (st) => st.piece.y >= 3 && st.hoistReady);
    tap(game, 'KeyV');
    assert.equal(game.getState().hoists, HOIST_CHARGES - n);
    assert.equal(game.getState().hoisted, n);
  }
  const empty = until(game, (st) => st.piece.y >= 3);
  assert.equal(empty.hoistReady, false);
  assert.equal(empty.hoistRefusal, 'empty');
  assert.match(empty.status.en, /Hooks 0\/3: none left/);
  assert.match(empty.status.zh, /吊钩0\/3：已用完/);
  const twin = begin(1, { seed: 2 });
  for (let n = 1; n <= HOIST_CHARGES; n++) {
    until(twin.game, (st) => st.piece.y >= 3 && st.hoistReady);
    tap(twin.game, 'KeyV');
  }
  until(twin.game, (st) => st.piece.y >= 3);
  sounds.length = 0;
  tap(game, 'KeyV');
  tap(twin.game);
  const refused = game.getState();
  assert.deepEqual(core(refused), core(twin.game.getState()), 'a refusal changes nothing');
  assert.equal(refused.hoistRefused, 1);
  assert.equal(refused.hoistNote, 'empty');
  assert.deepEqual(sounds, ['jam']);
  for (let n = 0; n < 20; n++) tap(game, 'KeyV');
  assert.equal(game.getState().hoistRefused, 1, 'the buzz is not repeated while the note shows');
  assert.equal(sounds.filter((name) => name === 'jam').length, 1);
  assert.ok(shows(game, 'NO HOOKS LEFT'));
  until(game, (st) => st.locks >= 1 && st.piece && st.piece.y >= 2);
  wait(game, Math.ceil(HOIST_NOTE_TIME * 60));
  tap(game, 'KeyV');
  assert.equal(game.getState().hoistRefused, 2);
  assert.equal(game.getState().hoists, 0);
  assert.equal(game.getState().hoisted, HOIST_CHARGES);
});

function underOverhang() {
  const session = begin(6);
  const { game } = session;
  place(game, 'J', { x: 5 });
  assert.equal(game.getState().piece.name, 'L');
  steer(game, { turns: 1, x: 7 });
  until(game, (st) => st.grounded, ['ArrowDown']);
  return session;
}
test('identity: a piece already at the top or tucked under an overhang is refused with a buzz', () => {
  const top = begin(1, { seed: 4 });
  assert.equal(top.game.getState().hoistRefusal, 'top');
  assert.match(top.game.getState().status.en, /Hooks 3\/3: piece is at the top/);
  const before = core(top.game.getState());
  tap(top.game, 'KeyV');
  const after = top.game.getState();
  assert.deepEqual({ ...core(after), fall: 0, time: 0 }, { ...before, fall: 0, time: 0 });
  assert.equal(after.hoistNote, 'top');
  assert.equal(after.hoistRefused, 1);
  assert.deepEqual(top.sounds, ['jam']);
  assert.ok(shows(top.game, 'ALREADY ON TOP'));

  const { game, sounds } = underOverhang();
  assert.equal(game.getState().hoistReady, true, 'beside the overhang the way up is open');
  tap(game, 'ArrowLeft');
  const tucked = game.getState();
  assert.equal(tucked.piece.x, 6);
  assert.equal(tucked.hoistReady, false);
  assert.equal(tucked.hoistRefusal, 'blocked');
  assert.match(tucked.status.en, /Hooks 3\/3: blocked above/);
  assert.match(tucked.status.zh, /吊钩3\/3：上方被挡住/);
  sounds.length = 0;
  tap(game, 'KeyV');
  const held = game.getState();
  assert.equal(held.piece.y, tucked.piece.y);
  assert.equal(held.hoists, HOIST_CHARGES);
  assert.equal(held.hoisted, 0);
  assert.equal(held.hoistNote, 'blocked');
  assert.deepEqual(sounds, ['jam']);
  assert.ok(shows(game, 'BLOCKED ABOVE'));
  tap(game, 'ArrowRight');
  assert.equal(game.getState().hoistReady, true);
  assert.equal(game.getState().hoistNote, 'blocked');
  assert.ok(!shows(game, 'BLOCKED ABOVE'), 'the note goes as soon as it stops being true');
  assert.ok(shows(game, 'V ↑ RE-AIM'));
  tap(game, 'KeyV');
  assert.equal(game.getState().piece.y, 0);
  assert.equal(game.getState().piece.x, 7);
  assert.equal(game.getState().hoists, HOIST_CHARGES - 1);
});

test('identity: the reading pause, a line clear and a locked piece ignore V and never buffer it', () => {
  const paused = open(1, { seed: 6 });
  for (let n = 0; n < 30; n++) tap(paused.game, 'KeyV');
  assert.equal(paused.game.getState().hoistRefusal, 'idle');
  assert.equal(paused.game.getState().hoistRefused, 0);
  assert.deepEqual(paused.sounds, []);

  const { game, sounds } = begin(14);
  place(game, 'O', { x: 5 });
  place(game, 'O', { x: 7 });
  steer(game, { turns: 1, x: 7 });
  tap(game, 'Space');
  const clearing = game.getState();
  assert.ok(clearing.clearTimer > 0 && clearing.piece === null);
  assert.equal(clearing.hoistRefusal, 'idle');
  sounds.length = 0;
  for (let n = 0; n < 5; n++) tap(game, 'KeyV');
  assert.equal(game.getState().hoistRefused, 0);
  assert.equal(game.getState().hoisted, 0);
  assert.deepEqual(sounds, []);
  const next = until(game, settled);
  assert.equal(next.lines, 2);
  assert.equal(next.piece.y, 0);
  assert.equal(next.hoists, HOIST_CHARGES, 'a full rack gains nothing from a double');
  assert.equal(next.hoisted, 0);
  assert.equal(next.hoistNote, null);
});

test('identity: a hoist pays no score, and dropping the same rows again pays nothing twice', () => {
  const plain = begin(1, { seed: 7 }),
    hoister = begin(1, { seed: 7 });
  const landed = until(plain.game, (st) => st.grounded, ['ArrowDown']);
  until(hoister.game, (st) => st.grounded, ['ArrowDown']);
  assert.equal(hoister.game.getState().score, landed.score);
  assert.ok(landed.score >= 17);
  for (let n = 0; n < HOIST_CHARGES; n++) {
    tap(hoister.game, 'KeyV');
    assert.equal(hoister.game.getState().score, landed.score);
    until(hoister.game, (st) => st.grounded, ['ArrowDown']);
    assert.equal(hoister.game.getState().score, landed.score);
  }
  const a = until(plain.game, (st) => st.locks === 1),
    b = until(hoister.game, (st) => st.locks === 1);
  assert.equal(b.score, a.score);
  assert.deepEqual(b.board, a.board);
  assert.equal(b.placed, 4);
  assert.equal(cells(b), ledger(b));
  assert.equal(b.hoists, 0);
});

test('identity: hold, hard drop, kicks and the ghost keep working around a hoist', () => {
  const { game, sounds } = begin(1, { seed: 8 });
  until(game, (st) => st.piece.y >= 6);
  tap(game, 'KeyV', 'Space');
  const dropped = until(game, settled);
  assert.equal(dropped.locks, 1, 'a drop pressed with V is just a drop');
  assert.equal(dropped.hoists, HOIST_CHARGES);
  until(game, (st) => st.piece.y >= 5);
  const second = game.getState().piece.name;
  tap(game, 'KeyV', 'KeyC');
  const swapped = game.getState();
  assert.equal(swapped.hold, second, 'a hold pressed with V is just a hold');
  assert.equal(swapped.hoists, HOIST_CHARGES);
  assert.equal(swapped.hoisted, 0);
  until(game, (st) => st.piece.y >= 5);
  tap(game, 'KeyV');
  assert.ok(game.getState().hoistTimer > 0);
  const hung = game.getState();
  tap(game, 'ArrowUp');
  tap(game, 'ArrowLeft');
  const aimed = game.getState();
  assert.equal(aimed.piece.rotation, aimed.piece.name === 'O' ? 0 : 1, 'it turns on the hook');
  assert.equal(aimed.piece.x, hung.piece.x - 1, 'and it slides on the hook');
  assert.ok(aimed.hoistTimer > 0 && aimed.piece.y <= 1);
  assert.ok(aimed.ghostY > aimed.piece.y);
  sounds.length = 0;
  tap(game, 'Space');
  const locked = game.getState();
  assert.equal(locked.hoistTimer, 0, 'a drop ends the reel');
  assert.equal(locked.locks, 2);
  assert.ok(!sounds.includes('hook'));
  until(game, settled);
  until(game, (st) => st.piece.y >= 5);
  tap(game, 'KeyV');
  const reeling = game.getState();
  assert.ok(reeling.hoistTimer > 0 && reeling.holdUsed === false);
  tap(game, 'KeyC');
  const back = game.getState();
  assert.equal(back.piece.name, second, 'the held piece comes back from the top');
  assert.equal(back.hoistTimer, 0, 'the swap ends the reel');
  assert.equal(back.hoists, HOIST_CHARGES - 2);
  assert.equal(back.piece.y, 0);
  assert.equal(cells(back), ledger(back));
});

test('identity: holding V does nothing, and after a retry V waits for the keys to be released', () => {
  const { game } = begin(1, { seed: 9 });
  until(game, (st) => st.piece.y >= 4);
  wait(game, 30, ['KeyV']);
  assert.equal(game.getState().hoisted, 0, 'a held key is not a press');
  game.update(TICK, input(['KeyV', 'ArrowLeft'], ['KeyX']));
  assert.equal(game.getState().retries, 1);
  assert.equal(game.getState().rearm, true);
  for (let n = 0; n < 400; n++) game.update(TICK, input(['ArrowLeft'], ['KeyV']));
  const waiting = game.getState();
  assert.equal(waiting.hoisted, 0);
  assert.equal(waiting.hoistRefused, 0);
  assert.equal(waiting.hoistRefusal, 'idle');
  game.update(TICK, input(['KeyV']));
  assert.equal(game.getState().rearm, true, 'V is one of the keys that must be let go');
  tap(game);
  assert.equal(game.getState().rearm, false);
  until(game, (st) => st.hoistReady);
  tap(game, 'KeyV');
  assert.equal(game.getState().hoisted, 1);
});

test('identity: a retry brings back all three hooks together with the score and the queue', () => {
  const { game, sounds } = begin(1, { seed: 11 });
  const entry = game.getState();
  const names = [];
  for (let n = 0; n < 4; n++) {
    names.push(game.getState().piece.name);
    until(game, (st) => st.piece.y >= 3 + n);
    if (n < 2) tap(game, 'KeyV');
    steer(game, { x: n % 2 ? 0 : 6 });
    drop(game);
  }
  until(game, (st) => st.piece.y >= 3);
  tap(game, 'KeyV');
  const used = game.getState();
  assert.equal(used.hoists, 0);
  assert.ok(used.hoistTimer > 0 && used.score > 0 && used.locks === 4);
  sounds.length = 0;
  tap(game, 'KeyX');
  const again = game.getState();
  assert.equal(again.hoists, HOIST_CHARGES);
  assert.equal(again.hoistTimer, 0);
  assert.equal(again.hoistNote, null);
  assert.equal(again.hoisted, 3, 'the lifetime count is a record, not a resource');
  assert.equal(again.score, entry.score);
  assert.equal(again.rng, entry.rng);
  assert.deepEqual(again.board, entry.board);
  assert.deepEqual(again.preview, entry.preview);
  assert.equal(again.piece.name, entry.piece.name);
  assert.deepEqual(sounds, ['move']);
  tap(game);
  const replay = [];
  for (let n = 0; n < 4; n++) {
    replay.push(game.getState().piece.name);
    drop(game);
  }
  assert.deepEqual(replay, names);
});

function districtSix({ hoistFirst = false, hoistLast = false } = {}) {
  const session = begin(6);
  const { game } = session;
  if (hoistFirst) {
    until(game, (st) => st.piece.y >= 3);
    tap(game, 'KeyV');
  }
  place(game, 'J', { x: 0 });
  place(game, 'L', { x: 3 });
  place(game, 'T', { x: 0 });
  place(game, 'O', { x: 6 });
  const mid = game.getState();
  const double = place(game, 'O', { x: 8 });
  if (hoistLast) {
    until(game, (st) => st.piece.y >= 3);
    tap(game, 'KeyV');
  }
  return { ...session, mid, double };
}
function singleLine() {
  const session = begin(6);
  const { game } = session;
  until(game, (st) => st.piece.y >= 3);
  tap(game, 'KeyV');
  place(game, 'J', { x: 0 });
  place(game, 'L', { x: 3 });
  place(game, 'T', { x: 0 });
  place(game, 'O', { x: 3 });
  place(game, 'O', { x: 0 });
  return { ...session, state: place(game, 'I', { x: 6 }) };
}
test('identity: two lines at once return one hook, never above three; a single line returns none', () => {
  const full = districtSix();
  assert.equal(full.double.lines, 2);
  assert.equal(full.double.hoists, HOIST_CHARGES, 'a full rack stays at three');
  assert.equal(full.double.hoistNote, null);
  const spent = districtSix({ hoistFirst: true });
  assert.equal(spent.mid.hoists, HOIST_CHARGES - 1);
  assert.equal(spent.double.hoists, HOIST_CHARGES);
  assert.equal(spent.double.hoistNote, 'earned');
  assert.ok(shows(spent.game, '+1 HOOK'));
  assert.match(spent.double.status.en, /Hooks 3\/3/);

  const { state } = singleLine();
  assert.equal(state.lines, 1);
  assert.equal(state.level, 6);
  assert.equal(state.hoists, HOIST_CHARGES - 1, 'one line is not enough to win a hook back');
  assert.equal(state.hoistNote, null);
});

test('identity: a cleared district starts the next with three hooks, and so does a new game', () => {
  const { game, sounds, double } = districtSix({ hoistLast: true });
  assert.equal(double.hoists, HOIST_CHARGES);
  assert.equal(game.getState().hoists, HOIST_CHARGES - 1);
  place(game, 'I', { x: 6 });
  const lit = game.getState();
  assert.ok(lit.litTimer > 0 && lit.level === 6);
  assert.equal(sounds.at(-1), 'lit');
  const next = until(game, (st) => st.level === 7 && st.ready <= 0);
  assert.equal(next.hoists, HOIST_CHARGES);
  assert.equal(next.hoistTimer, 0);
  assert.equal(next.hoistNote, null);
  assert.equal(next.hoisted, 1);
  assert.equal(cells(next), ledger(next));
  const fresh = open(1).game.getState();
  assert.deepEqual(
    [fresh.hoists, fresh.hoisted, fresh.hoistRefused, fresh.hoistTimer, fresh.hoistMax],
    [HOIST_CHARGES, 0, 0, 0, HOIST_CHARGES],
  );
  assert.equal(open(9).game.getState().hoists, HOIST_CHARGES);
});

test('identity: on a rising floor a hoist delays the rise but never cancels or advances it', () => {
  const { game, sounds } = begin(21, { seed: 3 }),
    every = LEVELS[20].rise.every;
  for (let n = 0; n < every - 1; n++) {
    steer(game, { x: [0, 3, 6][n % 3] });
    drop(game);
  }
  assert.equal(game.getState().riseIn, 1);
  const calm = until(game, (st) => st.piece.y >= 4);
  tap(game, 'KeyV');
  const hung = game.getState();
  assert.equal(hung.piece.y, 0);
  assert.deepEqual([hung.riseIn, hung.risen], [1, 0], 'the floor counts locked pieces only');
  assert.deepEqual(hung.board, calm.board);
  wait(game, 90);
  assert.equal(game.getState().risen, 0, 'nothing rises while the piece hangs on the hook');
  steer(game, { x: 6 });
  sounds.length = 0;
  drop(game);
  const risen = game.getState();
  assert.equal(risen.risen, 1);
  assert.equal(risen.riseIn, every);
  assert.equal(risen.board[19].filter((v) => v === 9).length, 9);
  assert.equal(risen.hoists, HOIST_CHARGES - 1);
  assert.equal(risen.piece.y, 0, 'the next piece starts above the lifted stack');
  assert.equal(cells(risen), ledger(risen));
  assert.ok(sounds.includes('rumble'));
  until(game, (st) => st.piece.y >= 4);
  tap(game, 'KeyV');
  const second = game.getState();
  assert.equal(second.piece.y, 0);
  assert.equal(second.hoists, HOIST_CHARGES - 2);
  assert.equal(second.riseIn, every);
  for (let n = 0; n < every; n++) {
    steer(game, { x: [0, 3, 6][n % 3] });
    drop(game);
  }
  assert.equal(game.getState().risen, 2);
  assert.equal(cells(game.getState()), ledger(game.getState()));
});

test('identity: timed hoists give the same board, score and hooks at 30, 60 and 120 Hz', () => {
  const play = (hz) => {
    const { game, sounds } = open(22, { seed: 4, hz }),
      frames = 30 * hz;
    for (let n = 0; n < frames; n++) {
      const t = n / hz,
        every = (p, phase = 0) =>
          Math.abs((t - phase) / p - Math.round((t - phase) / p)) < 1e-6 && t >= phase;
      const pressed = [];
      if (every(0.5)) pressed.push(Math.round(t / 0.5) % 2 ? 'ArrowLeft' : 'ArrowRight');
      if (every(2.5, 1)) pressed.push('Space');
      if (every(5, 4.5)) pressed.push('KeyV');
      game.update(1 / hz, input([], pressed));
    }
    const s = game.getState();
    return {
      board: s.board,
      locks: s.locks,
      score: s.score,
      piece: s.piece,
      hoists: s.hoists,
      hoisted: s.hoisted,
      refused: s.hoistRefused,
      risen: s.risen,
      cues: sounds.filter((name) => ['winch', 'hook', 'jam', 'rumble'].includes(name)),
    };
  };
  const base = play(60);
  assert.equal(base.hoisted, HOIST_CHARGES);
  assert.ok(base.refused >= 1 && base.locks >= 8 && base.risen >= 1);
  assert.deepEqual(play(30), base);
  assert.deepEqual(play(120), base);
});

const OLD_KEYS = [
  'phase',
  'reason',
  'level',
  'score',
  'lines',
  'levelLines',
  'board',
  'bag',
  'rng',
  'supply',
  'preview',
  'hold',
  'piece',
  'placed',
  'removed',
  'injected',
  'discarded',
  'locks',
  'riseIn',
  'risen',
  'heaveFx',
  'retries',
  'time',
  'holdUsed',
  'rearm',
  'fall',
  'groundedTime',
  'contactAge',
  'touched',
  'lockResets',
  'maxDropY',
  'clearTimer',
  'clearing',
  'litTimer',
  'ready',
  'buffer',
  'repeat',
  'lastDir',
  'flash',
  'totalLevels',
  'unlocked',
  'next',
  'grounded',
  'ghostY',
  'objective',
  'menu',
];
const OLD_CODES = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'KeyZ',
  'KeyC',
  'Space',
  'KeyX',
  'ArrowDown',
  null,
  null,
];
function fingerprint(level, seed, hz, frames) {
  const h = harness({ seed });
  h.env.progress = { unlocked: () => level, unlock() {} };
  const game = createGame(h.env),
    random = seeded(seed * 31 + level);
  if (level > 1) game.update(1 / hz, input([], ['Space']));
  let hash = 2166136261,
    hooks = 0;
  for (let n = 0; n < frames; n++) {
    const code = n % 9 === 0 ? OLD_CODES[Math.floor(random() * OLD_CODES.length)] : null,
      soft = random() < 0.25;
    game.update(
      1 / hz,
      input(soft ? ['ArrowDown'] : [], code && !(code === 'KeyX' && random() < 0.8) ? [code] : []),
    );
    if (n % 20 === 0) {
      const st = game.getState();
      hooks += st.hoisted + st.hoistRefused + st.hoistTimer;
      const text = JSON.stringify(OLD_KEYS.map((k) => st[k])) + h.sounds.length + h.ends.length;
      for (let i = 0; i < text.length; i++)
        hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
    }
  }
  return { hash, hooks };
}
test('identity: a player who never hoists gets the game as it was before the crane', () => {
  const recorded = [
    [1, 5, 60, 2738447887],
    [6, 2, 120, 1212879739],
    [14, 9, 60, 2133905793],
    [21, 3, 30, 2510116281],
    [25, 7, 60, 3959939057],
    [30, 4, 120, 732289846],
  ];
  for (const [level, seed, hz, hash] of recorded) {
    const run = fingerprint(level, seed, hz, 60 * hz);
    assert.equal(run.hash, hash, `district ${level} at ${hz} Hz`);
    assert.equal(run.hooks, 0);
  }
});

test('identity: every cue of the voice is reached in play and nothing undeclared is emitted', () => {
  const heard = new Set();
  const collect = (sounds) => sounds.forEach((name) => heard.add(name));
  const six = districtSix({ hoistLast: true });
  until(six.game, (st) => st.hoistTimer === 0);
  place(six.game, 'I', { x: 6 });
  collect(six.sounds);
  const rise = begin(21, { seed: 3 });
  for (let n = 0; n < LEVELS[20].rise.every; n++) {
    steer(rise.game, { x: [0, 3, 6][n % 3] });
    drop(rise.game);
  }
  tap(rise.game, 'KeyV');
  tap(rise.game, 'KeyC');
  collect(rise.sounds);
  const end = begin(1, { seed: 2 });
  for (let n = 0; n < 40 && end.game.getState().phase === 'playing'; n++) tap(end.game, 'Space');
  collect(end.sounds);
  collect(singleLine().sounds);
  for (const cue of [...OWN_CUES, 'hit', 'coin', 'move', 'lose']) assert.ok(heard.has(cue), cue);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), name);
  assert.equal(six.sounds.filter((name) => name === 'winch').length, 1);
  assert.equal(six.sounds.filter((name) => name === 'hook').length, 1);
  assert.equal(six.sounds.filter((name) => name === 'raise').length, 1);
  assert.equal(rise.sounds.filter((name) => name === 'rumble').length, 1);
});

function replay(seed, level, ticks) {
  const { game } = open(level, { seed }),
    random = seeded(seed * 17 + level + 3),
    codes = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyZ', 'ArrowDown', 'Space', null, null, null];
  for (let n = 0; n < ticks; n++) {
    const code = n % 11 === 0 ? codes[Math.floor(random() * codes.length)] : null,
      soft = random() < 0.3;
    game.update(TICK, input(soft ? ['ArrowDown'] : [], code ? [code] : []));
  }
  return game;
}
test('identity: whenever the state says the hoist is ready, V works on that very tick', () => {
  let ready = 0,
    hinted = 0,
    refused = 0;
  for (const [seed, level] of [
    [1, 1],
    [2, 9],
    [3, 13],
    [4, 16],
    [5, 21],
    [6, 30],
  ])
    for (let ticks = 150; ticks < 1500; ticks += 29) {
      const game = replay(seed, level, ticks),
        st = game.getState();
      if (st.phase !== 'playing') break;
      if (st.hoistHint) {
        hinted++;
        assert.equal(st.hoistReady, true, 'the prompt only shows when the hoist will work');
        assert.ok(st.piece.y >= HOIST_HINT_DEPTH && st.locks < HOIST_HINT_PIECES);
      }
      assert.equal(st.hoistReady, st.hoistRefusal === null);
      tap(game, 'KeyV');
      const after = game.getState();
      if (st.hoistReady) {
        ready++;
        assert.equal(after.hoisted, st.hoisted + 1, `seed ${seed} tick ${ticks}`);
        assert.equal(after.hoists, st.hoists - 1);
        assert.deepEqual([after.piece.x, after.piece.y], [st.piece.x, 0]);
        assert.equal(after.piece.rotation, st.piece.rotation);
        assert.deepEqual(after.board, st.board);
        continue;
      }
      refused++;
      const twin = replay(seed, level, ticks);
      tap(twin);
      assert.deepEqual(core(after), core(twin.getState()), `seed ${seed} tick ${ticks}`);
    }
  assert.ok(ready >= 60, `${ready} ready samples`);
  assert.ok(refused >= 20, `${refused} refused samples`);
  assert.ok(hinted >= 5, `${hinted} hinted samples`);
});

test('identity: the first pieces teach the hoist on the canvas in both languages, until it is used', () => {
  for (const [lang, prompt, label, note] of [
    ['en', 'V: HOIST BACK UP', 'HOIST V', 'V ↑ RE-AIM'],
    ['zh', '按V：吊回井顶', '吊车 V', 'V ↑ 重新瞄准'],
  ]) {
    const { game } = open(1, { seed: 3, lang });
    assert.ok(shows(game, label), 'the hook rack is on the opening frame');
    assert.ok(!shows(game, prompt) && !shows(game, note));
    until(game, (st) => st.ready <= 0);
    assert.ok(!shows(game, prompt), 'no prompt while the piece is still at the top');
    assert.ok(!shows(game, note));
    const deep = until(game, (st) => st.piece.y >= HOIST_HINT_DEPTH);
    assert.equal(deep.hoistHint, true);
    assert.ok(shows(game, prompt));
    assert.ok(shows(game, note));
    const banner = drawnText(game).find((t) => t.value === prompt);
    assert.equal(banner.align, 'center');
    assert.ok(textWidth(prompt, banner.size) <= 140);
    assert.ok(banner.size >= 12);
    drop(game);
    until(game, (st) => st.piece.y >= HOIST_HINT_DEPTH);
    assert.ok(shows(game, prompt), 'the second piece still teaches');
    tap(game, 'KeyV');
    assert.equal(game.getState().hoistHint, false);
    assert.ok(!shows(game, prompt));
    assert.ok(shows(game, lang === 'en' ? 'HOISTING' : '回升中'));
    until(game, (st) => st.piece.y >= HOIST_HINT_DEPTH);
    assert.ok(!shows(game, prompt), 'once used, the prompt never returns');
    assert.ok(shows(game, note), 'the rack keeps its small ready line');
    const quiet = open(1, { seed: 3, lang });
    until(quiet.game, (st) => st.ready <= 0);
    for (let n = 0; n < HOIST_HINT_PIECES; n++) drop(quiet.game);
    until(quiet.game, (st) => st.piece.y >= HOIST_HINT_DEPTH);
    assert.equal(quiet.game.getState().hoistHint, false, 'the prompt gives up after three pieces');
    assert.ok(!shows(quiet.game, prompt));
  }
});

test('identity: the status line reports ready, hoisting, spent and blocked hooks in both languages', () => {
  const { game } = begin(1, { seed: 3 });
  until(game, (st) => st.piece.y >= 2);
  assert.match(game.getState().status.en, /Hooks 3\/3: V hoists the piece · /);
  assert.match(game.getState().status.zh, /吊钩3\/3：按V吊回方块 · /);
  tap(game, 'KeyV');
  assert.match(game.getState().status.en, /Hooks 2\/3: hoisting · /);
  assert.match(game.getState().status.zh, /吊钩2\/3：回升中 · /);
  until(game, (st) => st.hoistTimer === 0);
  assert.match(game.getState().status.en, /Hooks 2\/3: piece is at the top · /);
  assert.match(game.getState().status.zh, /吊钩2\/3：方块已在井顶 · /);
  const picker = harness();
  picker.env.progress = { unlocked: () => 3, unlock() {} };
  const menu = createGame(picker.env);
  assert.doesNotMatch(menu.getState().status.en, /Hooks/);
  menu.update(TICK, input([], ['Space']));
  const pause = menu.getState();
  assert.ok(pause.ready > 0 && pause.level === 3);
  assert.match(pause.status.en, /Hooks 3\/3 · /, 'the reading pause shows the rack alone');
  assert.match(pause.status.zh, /吊钩3\/3 · /);
});

test('identity: every hoist, dust, spark and rubble state draws in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const { game } = begin(6, { lang });
    game.draw(mockContext());
    until(game, (st) => st.piece.y >= HOIST_HINT_DEPTH);
    game.draw(mockContext());
    tap(game, 'KeyV');
    game.draw(mockContext());
    wait(game, 5);
    game.draw(mockContext());
    place(game, 'J', { x: 0 });
    game.draw(mockContext());
    place(game, 'L', { x: 3 });
    place(game, 'T', { x: 0 });
    place(game, 'O', { x: 6 });
    steer(game, { x: 8 });
    tap(game, 'Space');
    assert.ok(game.getState().clearTimer > 0);
    game.draw(mockContext());
    wait(game, 4);
    game.draw(mockContext());
    until(game, settled);
    assert.ok(shows(game, lang === 'en' ? '+1 HOOK' : '吊钩 +1'));
    tap(game, 'KeyV');
    assert.ok(shows(game, lang === 'en' ? 'ALREADY ON TOP' : '已在井顶'));
    place(game, 'I', { x: 6 });
    assert.ok(shows(game, lang === 'en' ? 'DISTRICT LIT' : '城区已点亮'));
    const rise = begin(24, { lang, seed: 2 });
    for (let n = 0; n < LEVELS[23].rise.every; n++) {
      rise.game.draw(mockContext());
      drop(rise.game);
    }
    assert.equal(rise.game.getState().risen, 1);
    rise.game.draw(mockContext());
    wait(rise.game, 3);
    rise.game.draw(mockContext());
    const lost = begin(1, { lang, seed: 2 });
    for (let n = 0; n < 40 && lost.game.getState().phase === 'playing'; n++)
      tap(lost.game, 'Space');
    const over = lost.game.getState();
    assert.equal(over.phase, 'lost');
    assert.deepEqual([over.hoistReady, over.hoistRefusal, over.hoistHint], [false, 'idle', false]);
    assert.doesNotMatch(over.status.en, /V hoists/);
    assert.ok(!shows(lost.game, lang === 'en' ? 'V ↑ RE-AIM' : 'V ↑ 重新瞄准'));
    lost.game.draw(mockContext());
    const picker = harness({ lang });
    picker.env.progress = { unlocked: () => 12, unlock() {} };
    const menu = createGame(picker.env);
    menu.update(TICK, input([], ['ArrowLeft']));
    menu.draw(mockContext());
    for (const t of drawnText(game).concat(drawnText(rise.game), drawnText(lost.game))) {
      const width = textWidth(t.value, t.size),
        left = t.align === 'center' ? t.x - width / 2 : t.x;
      assert.ok(left >= 0 && left + width <= 480 && t.y + t.size <= 320, `${lang} ${t.value}`);
      if (t.x < 150) assert.ok(left + width <= 146, `${lang} left panel ${t.value}`);
    }
  }
});

test('identity: the cosmetic effects stay bounded, use their own dice and stop with the run', () => {
  const session = begin(21, { seed: 5 });
  const { game } = session;
  assert.equal(session.draws(), 1, 'the game seeds itself once from env.random');
  const fills = () => {
    let count = 0;
    const ctx = mockContext();
    ctx.fillRect = () => count++;
    game.draw(ctx);
    return count;
  };
  const quiet = fills();
  until(game, (st) => st.piece.y >= 6);
  tap(game, 'KeyV');
  assert.ok(fills() > quiet, 'the reel throws sparks');
  for (let n = 0; n < 40 && game.getState().phase === 'playing'; n++) {
    tap(game, 'Space');
    wait(game, 2);
  }
  assert.equal(game.getState().phase, 'lost');
  assert.equal(session.draws(), 1);
  const still = fills();
  wait(game, 30);
  assert.equal(fills(), still, 'nothing keeps animating after the end');

  const fx = createFx(),
    landed = { x: 2, y: 19, w: 4 },
    view = (over) => ({
      level: 1,
      retries: 0,
      locks: 0,
      lines: 0,
      hold: null,
      clearing: 0,
      risen: 0,
      hoisted: 0,
      hoists: 3,
      refused: 0,
      ...over,
    }),
    sim = (over) => ({
      level: 1,
      retries: 0,
      locks: 0,
      clearing: [],
      risen: 0,
      hoisted: 0,
      hoists: 3,
      hoistRefused: 0,
      hoistFrom: 12,
      landed,
      piece: { x: 3, y: 0, matrix: [[1, 1, 1, 1]] },
      ...over,
    });
  for (let n = 0; n < 400; n++) {
    stepFx(
      fx,
      1 / 120,
      view(),
      sim({ locks: 1, clearing: [16, 17, 18, 19], risen: 1, hoisted: 1, hoistRefused: 1 }),
    );
    assert.ok(fx.particles.length <= MAX_PARTICLES);
  }
  assert.equal(fx.particles.length, MAX_PARTICLES);
  assert.ok(fx.jolt > 0);
  for (const p of fx.particles)
    for (const value of [p.x, p.y, p.vx, p.vy, p.age, p.life]) assert.ok(Number.isFinite(value));
  drawFx(mockContext(), fx);
  stepFx(fx, 1 / 60, view({ hoists: 2 }), sim());
  assert.ok(fx.pip > 0, 'a returned hook flashes its pip');
  for (let n = 0; n < 120; n++) stepFx(fx, 1 / 60);
  assert.equal(fx.particles.length, 0, 'every particle burns out');
  assert.deepEqual([fx.pip, fx.jolt], [0, 0]);
  stepFx(fx, 1 / 60, view(), sim({ locks: 1 }));
  assert.ok(fx.particles.length > 0);
  stepFx(fx, 1 / 60, view(), sim({ retries: 1, locks: 1 }));
  assert.equal(fx.particles.length, 0, 'a retry sweeps the dust away');
  stepFx(fx, 1 / 60, view(), sim({ locks: 1 }));
  clearFx(fx);
  assert.equal(fx.particles.length, 0);
});

test('identity: long seeded runs that hoist at random stay finite, bounded and end at most once', () => {
  const codes = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyZ', 'KeyC', 'Space', 'KeyX', 'KeyV'];
  let hoisted = 0;
  for (const [level, seed] of [
    [1, 21],
    [6, 22],
    [17, 23],
    [22, 24],
    [25, 25],
    [30, 26],
  ]) {
    const { game, ends, sounds } = open(level, { seed }),
      random = seeded(seed),
      known = voiceSounds(meta.audio);
    for (let n = 0; n < 9000; n++) {
      const roll = random(),
        code =
          n % 7 === 0
            ? roll < 0.3
              ? 'KeyV'
              : roll < 0.34
                ? 'KeyX'
                : codes[Math.floor(random() * 6)]
            : null,
        soft = random() < 0.35;
      game.update(1 / 120, input(soft ? ['ArrowDown'] : [], code ? [code] : []));
      if (n % 37 !== 0) continue;
      const s = game.getState();
      assert.ok(Number.isInteger(s.hoists) && s.hoists >= 0 && s.hoists <= HOIST_CHARGES);
      assert.ok(s.hoistTimer >= 0 && s.hoistTimer <= HOIST_TIME);
      assert.ok(s.hoistNoteT >= 0 && s.hoistNoteT <= HOIST_NOTE_TIME);
      for (const value of [s.hoisted, s.hoistRefused, s.hoistFrom, s.score, s.time, s.fall])
        assert.ok(Number.isFinite(value) && value >= 0);
      assert.equal(typeof s.hoistReady, 'boolean');
      assert.equal(typeof s.hoistHint, 'boolean');
      assert.ok(s.hoistNote === null || typeof s.hoistNote === 'string');
      assert.equal(cells(s), ledger(s));
      if (s.piece && s.phase === 'playing')
        assert.ok(canPlace(s.board, s.piece.matrix, s.piece.x, s.piece.y));
      assert.ok(JSON.stringify(s).length < 8000);
      assert.equal(JSON.stringify(JSON.parse(JSON.stringify(s))), JSON.stringify(s));
      assert.ok(s.contactAge <= CONTACT_LIMIT + 1e-6 && s.groundedTime <= LOCK + 1e-6);
      assert.ok(s.lockResets <= 15);
      if (n % 370 === 0) game.draw(mockContext());
    }
    hoisted += game.getState().hoisted;
    assert.ok(ends.length <= 1);
    for (const name of new Set(sounds)) assert.ok(known.includes(name), name);
  }
  assert.ok(hoisted >= 12, `${hoisted} hoists across the runs`);
});

const BLIND_KEYS = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyZ',
  'KeyC',
  'Space',
  'KeyX',
  'KeyV',
  'KeyV',
];
const sweeping = (period, dropEvery, hoistEvery) => () => (n, hz) => {
  const dir = Math.floor(n / hz / period) % 2 ? 'ArrowLeft' : 'ArrowRight',
    every = (s) => n % Math.round(s * hz) === 0,
    pressed = [];
  if (every(dropEvery)) pressed.push('Space');
  else if (every(hoistEvery)) pressed.push('KeyV');
  return input([dir], pressed);
};
const BLIND = {
  hoistOnly: () => (n) => (n % 20 === 0 ? input([], ['KeyV']) : input()),
  mash: (seed) => {
    const r = seeded(seed + 300);
    return () => {
      const keys = BLIND_KEYS.filter(() => r() < 0.3);
      return input(keys, keys);
    };
  },
  random: (seed) => {
    const r = seeded(seed + 400);
    return (n, hz) =>
      n % Math.round(hz / 6) === 0
        ? input([], [BLIND_KEYS[Math.floor(r() * BLIND_KEYS.length)]])
        : input();
  },
  slowHoist: sweeping(1.5, 1.2, 0.7),
  mediumHoist: sweeping(0.7, 0.5, 0.3),
  fastHoist: sweeping(0.3, 0.5, 0.2),
};
test('identity: blind play that also presses V still wins at most a quarter of any district from 3', () => {
  const hz = 60,
    seeds = [1, 2, 3];
  let used = 0;
  for (let level = 3; level <= LEVEL_COUNT; level++) {
    let wins = 0,
      runs = 0;
    for (const make of Object.values(BLIND))
      for (const seed of seeds) {
        const { game } = open(level, { seed }),
          policy = make(seed);
        runs++;
        for (let n = 0; n < 60 * hz; n++) {
          game.update(1 / hz, policy(n, hz));
          if (n % 12 !== 11) continue;
          const s = game.getState();
          if (s.level > level || s.litTimer > 0 || s.phase === 'won') wins++;
          if (s.phase !== 'playing' || s.level > level || s.litTimer > 0) break;
        }
        used += game.getState().hoisted;
      }
    assert.ok(wins <= runs * 0.25, `district ${level}: ${wins}/${runs} blind wins`);
  }
  assert.ok(used > 300, `${used} blind hoists`);
});

const STALLERS = {
  late: (state) => (state.grounded && state.groundedTime > LOCK - 0.12 ? ['KeyV'] : []),
  wiggling: (state, n) =>
    state.grounded && state.contactAge > CONTACT_LIMIT - 0.12
      ? ['KeyV']
      : state.grounded && n % 9 === 0
        ? [n % 18 ? 'ArrowLeft' : 'ArrowRight']
        : [],
};
function stall(level, policy) {
  const { game, ends } = open(level, { seed: level }),
    descent = 20 * LEVELS[level - 1].interval + CONTACT_LIMIT,
    readingPause = 2.4;
  let lastLock = 0,
    lastLocks = 0,
    hooksThisPiece = 0,
    before = 0,
    state = game.getState();
  for (let n = 0; n < 30 * 600 && state.phase === 'playing'; n++) {
    game.update(1 / 30, input([], policy(state, n)));
    state = game.getState();
    hooksThisPiece += state.hoisted - before;
    before = state.hoisted;
    if (state.locks === lastLocks) continue;
    const limit =
      (lastLocks ? 0 : readingPause) +
      (hooksThisPiece + 1) * descent +
      hooksThisPiece * HOIST_TIME +
      0.1;
    assert.ok(
      state.time - lastLock <= limit,
      `district ${level}: a piece hung for ${(state.time - lastLock).toFixed(1)} s`,
    );
    lastLock = state.time;
    lastLocks = state.locks;
    hooksThisPiece = 0;
  }
  assert.equal(state.phase, 'lost', `district ${level} ends`);
  assert.ok(['roof', 'supply'].includes(state.reason));
  assert.equal(ends.length, 1);
  assert.equal(state.hoisted, HOIST_CHARGES, 'three hooks, then the crane is spent');
  assert.equal(state.hoists, 0);
  if (LEVELS[level - 1].rise) assert.ok(state.risen >= 1, `district ${level} still rises`);
  assert.equal(cells(state), ledger(state));
}
for (const [name, policy] of Object.entries(STALLERS))
  test(`identity: a ${name} staller who hoists every piece at the last moment cannot hold up any district`, () => {
    for (let level = 1; level <= LEVEL_COUNT; level++) stall(level, policy);
  });
