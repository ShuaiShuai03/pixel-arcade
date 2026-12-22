import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta, GARDEN_COUNT } from '../src/games/bomb-garden.js';
import { GARDENS } from '../src/games/bomb-garden-gardens.js';
import { createFx, MAX_MOTES, MAX_RINGS } from '../src/games/bomb-garden-fx.js';
import {
  FUSE,
  WET_FUSE,
  FRONT_STEP,
  ACTIVE,
  CAN_USES,
  SOAK_RATIO,
  REGROW,
  SPROUT,
  WET_REGROW,
  ROOT_RATIO,
  ESCAPE_WALK,
  HEDGE,
  walkingDistances,
} from '../src/games/bomb-garden-rules.js';
import { voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const TICK = 1 / 240;
const K = (x, y) => `${x},${y}`;
const MOVES = [
  [-1, 0, 'KeyA', 'ArrowLeft'],
  [1, 0, 'KeyD', 'ArrowRight'],
  [0, -1, 'KeyW', 'ArrowUp'],
  [0, 1, 'KeyS', 'ArrowDown'],
];
const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;
const has = (cells, x, y) => cells.some(([cx, cy]) => cx === x && cy === y);
const sorted = (cells) => cells.map(([x, y]) => K(x, y)).sort();

function openAt(level, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  let unlocked = level;
  h.env.progress = {
    unlocked: () => unlocked,
    unlock: (n) => {
      unlocked = Math.max(unlocked, n);
    },
  };
  const g = createGame(h.env);
  if (level > 1) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
function duel(options = {}) {
  const h = harness({ mode: 2, ...options });
  return { g: createGame(h.env), h };
}
const press = (g, ...codes) => g.update(TICK, input([], codes));
const tap = (g, ...codes) => g.update(TICK, input(codes, codes));
function runTo(g, time) {
  for (let n = 0; n < 240 * 400; n++) {
    const s = g.getState();
    if (s.phase !== 'playing' || s.elapsed >= time - 1e-9) return;
    g.update(TICK, input());
  }
  assert.fail(`time ${time} was never reached`);
}
const wait = (g, seconds) => runTo(g, g.getState().elapsed + seconds);

function walkTo(g, index, tx, ty) {
  for (let steps = 0; steps < 4000; steps++) {
    const s = g.getState(),
      p = s.players[index];
    assert.ok(p.alive && s.phase === 'playing', 'the walker is still in play');
    if (p.moving) {
      g.update(TICK, input());
      continue;
    }
    if (p.x === tx && p.y === ty) return;
    const queue = [{ x: p.x, y: p.y, first: null }],
      seen = new Set([K(p.x, p.y)]);
    let direction = null;
    for (let i = 0; i < queue.length && !direction; i++) {
      const n = queue[i];
      if (n.x === tx && n.y === ty) direction = n.first;
      else
        for (const [dx, dy, solo, second] of MOVES) {
          const x = n.x + dx,
            y = n.y + dy;
          if (
            seen.has(K(x, y)) ||
            s.board[y]?.[x] !== 0 ||
            s.bombs.some((b) => b.x === x && b.y === y) ||
            [...s.players, ...s.enemies].some(
              (q) => q.id !== p.id && q.alive && q.x === x && q.y === y,
            )
          )
            continue;
          seen.add(K(x, y));
          queue.push({ x, y, first: n.first ?? (index === 0 ? solo : second) });
        }
    }
    assert.ok(direction, `a floor route exists to ${tx},${ty}`);
    g.update(TICK, input([direction]));
  }
  assert.fail(`walk to ${tx},${ty} exceeded its budget`);
}

function drawnText(g) {
  const calls = [],
    state = { font: '', textAlign: 'left', fillStyle: '' };
  const ctx = new Proxy(
    { measureText: () => ({ width: 0 }), canvas: { width: 480, height: 320 } },
    {
      get: (target, name) =>
        name === 'fillText'
          ? (text, x, y) => calls.push({ text: String(text), x, y, ...state })
          : name in target
            ? target[name]
            : name in state
              ? state[name]
              : () => {},
      set: (target, name, value) => ((state[name] = value), true),
    },
  );
  g.draw(ctx);
  return calls.map((c) => {
    const size = Number(/(\d+)px/.exec(c.font)[1]),
      width = [...c.text].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e80 ? size : size * 0.6), 0),
      left =
        c.textAlign === 'center' ? c.x - width / 2 : c.textAlign === 'right' ? c.x - width : c.x;
    return { text: c.text, size, left, right: left + width, top: c.y, bottom: c.y + size };
  });
}
function assertOnCanvas(g, where) {
  const boxes = drawnText(g);
  for (const b of boxes) {
    assert.ok(b.left >= 0 && b.right <= 480, `${where}: "${b.text}" ${b.left}-${b.right}`);
    assert.ok(b.top >= 0 && b.bottom <= 320, `${where}: "${b.text}" is off the canvas`);
    assert.ok(b.size >= 9, `${where}: "${b.text}" is too small`);
  }
  return boxes.map((b) => b.text);
}
function assertFinite(value, where) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), where);
  else if (value && typeof value === 'object')
    for (const [name, child] of Object.entries(value)) assertFinite(child, `${where}.${name}`);
}

function gardener(useCan) {
  return (s) => {
    const p = s.players[0];
    if (!p.alive || p.moving || s.respawn > 0 || s.transition > 0) return [];
    const danger = new Set(s.danger.map(([x, y]) => K(x, y)));
    const free = (x, y) =>
      s.board[y]?.[x] === 0 &&
      !s.bombs.some((b) => b.x === x && b.y === y) &&
      !s.enemies.some((e) => e.alive && e.x === x && e.y === y);
    const target = (x, y) =>
      MOVES.some(
        ([dx, dy]) =>
          s.board[y + dy]?.[x + dx] === 2 ||
          s.enemies.some((e) => e.alive && e.x === x + dx && e.y === y + dy),
      );
    const fleeing = danger.has(K(p.x, p.y));
    if (!fleeing && s.bombs.some((b) => b.owner === 0)) return [];
    if (!fleeing && target(p.x, p.y))
      return useCan && s.can.uses[0] > 0 && !has(s.wetCells, p.x, p.y)
        ? ['KeyE', 'Space']
        : ['Space'];
    const queue = [{ x: p.x, y: p.y, first: null }],
      seen = new Set([K(p.x, p.y)]);
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i];
      if (n.first && (fleeing ? !danger.has(K(n.x, n.y)) : target(n.x, n.y))) return [n.first];
      for (const [dx, dy, code] of MOVES) {
        const x = n.x + dx,
          y = n.y + dy;
        if (!free(x, y) || seen.has(K(x, y)) || (!fleeing && danger.has(K(x, y)))) continue;
        seen.add(K(x, y));
        queue.push({ x, y, first: n.first ?? code });
      }
    }
    return [];
  };
}
function clearGardenOne(seed, useCan) {
  const { g, h } = openAt(1, { seed }),
    decide = gardener(useCan);
  let soaks = 0,
    most = 0;
  for (let f = 0; f < 30 * 240; f++) {
    const s = g.getState();
    if (s.phase !== 'playing' || s.level !== 1) break;
    most = Math.max(most, s.soakedCells.length);
    const keys = decide(s);
    g.update(
      1 / 30,
      input(
        keys,
        keys.filter((k) => k === 'Space' || k === 'KeyE'),
      ),
    );
    soaks = Math.max(soaks, CAN_USES - g.getState().can.uses[0]);
  }
  return { g, h, soaks, most };
}

test('identity: the signature and the voice are declared, well formed and as assigned', () => {
  assert.deepEqual(meta.signature.name, { en: 'Watering can', zh: '浇水壶' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(/[一-鿿]/.test(zh) && !/[一-鿿]/.test(en) && en !== zh);
  assert.ok(/\bE\b/.test(en) && zh.includes('E'), 'the description names the key');
  assert.ok(/hedge roots/.test(en) && zh.includes('树篱'), 'and what it does to hedge roots');
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'triangle');
  assert.equal(meta.audio.pitch, 0.9);
  for (const cue of ['plip', 'dry', 'sizzle', 'crate', 'rustle'])
    assert.ok(Array.isArray(meta.audio.cues[cue]), `cue ${cue}`);
  assert.ok(Object.keys(meta.audio.cues).length <= 12);
  const can = meta.keys.find((k) => /watering can/i.test(k.label.en));
  assert.ok(can && can.label.zh.includes('浇水壶'));
  assert.ok(/\bE\b/.test(can.keys.en) && /period/i.test(can.keys.en) && can.keys.zh.includes('E'));
  for (const list of [meta.touchControls, meta.multiplayerTouchControls])
    for (const c of list) {
      assert.match(c.code, TOUCH_CODE);
      assert.ok(c.label.en && c.label.zh && !['Escape', 'KeyP', 'KeyR'].includes(c.code));
    }
});

test('identity: E soaks the cell the gardener stands on and a bomb planted there burns 3 s', () => {
  const { g, h } = openAt(1),
    before = g.getState();
  assert.deepEqual(before.can, {
    max: CAN_USES,
    uses: [CAN_USES],
    taught: false,
    prompt: 0,
    refused: null,
  });
  assert.equal(CAN_USES, 3);
  assert.deepEqual(before.wetCells, []);
  assert.deepEqual(before.soakedCells, []);
  press(g, 'KeyE');
  let s = g.getState();
  assert.deepEqual(s.can.uses, [2]);
  assert.equal(s.players[0].water, 2);
  assert.deepEqual(s.wetCells, [[1, 1]]);
  assert.deepEqual(s.soakedCells, [[1, 1]]);
  assert.deepEqual(h.sounds, ['plip']);
  assert.equal(s.score, 0);
  press(g, 'Space');
  s = g.getState();
  assert.ok(Math.abs(s.bombs[0].fuse - WET_FUSE) < 1e-9, 'the soaked cell gives the slow fuse');
  const dry = openAt(1).g;
  press(dry, 'Space');
  assert.ok(Math.abs(dry.getState().bombs[0].fuse - FUSE) < 1e-9, 'dry soil keeps the quick fuse');
  const alt = openAt(1);
  walkTo(alt.g, 0, 2, 1);
  press(alt.g, 'KeyK');
  assert.deepEqual(alt.g.getState().soakedCells, [[2, 1]]);
  assert.deepEqual(alt.g.getState().can.uses, [2]);
  const both = openAt(1).g;
  press(both, 'KeyE', 'Space');
  assert.ok(Math.abs(both.getState().bombs[0].fuse - WET_FUSE) < 1e-9, 'water lands first');
});

test('identity: the Water touch buttons soak for the right gardener in solo and in the duel', () => {
  const button = meta.touchControls.find((c) => c.code === 'KeyE');
  assert.deepEqual(button.label, { en: 'Water', zh: '浇水' });
  assert.equal(button.side, 'right');
  const solo = openAt(1);
  tap(solo.g, button.code);
  assert.deepEqual(solo.g.getState().soakedCells, [[1, 1]]);
  for (let i = 0; i < 30; i++) solo.g.update(1 / 60, input([button.code]));
  assert.deepEqual(solo.g.getState().can.uses, [2], 'holding the button is not a second press');

  const pad = meta.multiplayerTouchControls,
    one = pad.find((c) => c.side === 'left' && /water/i.test(c.label.en)),
    two = pad.find((c) => c.side === 'right' && /water/i.test(c.label.en));
  assert.equal(one.code, 'KeyE');
  assert.equal(two.code, 'Period');
  assert.ok(one.label.zh.includes('浇水') && two.label.zh.includes('浇水'));
  const { g, h } = duel();
  assert.deepEqual(g.getState().can.uses, [3, 3]);
  tap(g, one.code);
  assert.deepEqual(g.getState().can.uses, [2, 3]);
  assert.deepEqual(g.getState().soakedCells, [[1, 1]]);
  tap(g, two.code);
  assert.deepEqual(g.getState().can.uses, [2, 2]);
  assert.deepEqual(sorted(g.getState().soakedCells), ['1,1', '13,7']);
  assert.deepEqual(h.sounds, ['plip', 'plip']);
  tap(g, 'Space', 'Enter');
  for (const b of g.getState().bombs) assert.ok(Math.abs(b.fuse - WET_FUSE) < 1e-9);
  const keys = duel().g;
  press(keys, 'KeyK');
  assert.deepEqual(keys.getState().can.uses, [2, 3], 'K is the second player-one key');
  const solitary = openAt(1).g;
  press(solitary, 'Period');
  assert.deepEqual(solitary.getState().can.uses, [3], 'period belongs to player two only');
});

test('identity: watering a live bomb stretches the fuse it has left by 3 / 2.4, once', () => {
  assert.ok(Math.abs(SOAK_RATIO - WET_FUSE / FUSE) < 1e-12);
  assert.ok(Math.abs(SOAK_RATIO - 1.25) < 1e-12);
  const { g, h } = duel();
  press(g, 'Space');
  const planted = g.getState().elapsed;
  runTo(g, planted + 1.2);
  const left = g.getState().bombs[0].fuse;
  assert.ok(Math.abs(left - 1.2) < 1e-9);
  press(g, 'KeyE');
  let s = g.getState();
  assert.ok(Math.abs(s.bombs[0].fuse - (left - TICK) * SOAK_RATIO) < 1e-9);
  assert.ok(Math.abs(s.bombs[0].at - (planted + 1.2 + TICK + (1.2 - TICK) * 1.25)) < 1e-9);
  const due = s.bombs[0].at;
  press(g, 'KeyE');
  s = g.getState();
  assert.equal(s.can.refused, 'wet');
  assert.ok(Math.abs(s.bombs[0].at - due) < 1e-12, 'a second watering changes nothing');
  assert.deepEqual(s.can.uses, [2, 3]);
  walkTo(g, 0, 2, 3);
  runTo(g, due - 2 * TICK);
  assert.equal(g.getState().bombs.length, 1, 'still burning after the dry 2.4 s');
  assert.ok(g.getState().elapsed > planted + FUSE + 0.25);
  assert.ok(!h.sounds.includes('sizzle'));
  runTo(g, due + TICK);
  assert.equal(g.getState().bombs.length, 0);
  assert.ok(h.sounds.includes('sizzle'));
});

function until(g, reached, seconds = 30) {
  const limit = g.getState().elapsed + seconds;
  while (!reached(g.getState())) {
    const s = g.getState();
    assert.ok(s.phase === 'playing' && s.elapsed < limit, 'the awaited moment arrives');
    g.update(TICK, input());
  }
}
function hedgeGarden(options = {}) {
  const { g, h } = openAt(25, options);
  walkTo(g, 0, 3, 1);
  press(g, 'Space');
  walkTo(g, 0, 1, 2);
  until(g, (s) => s.board[1][4] === 0);
  wait(g, 0.7);
  return { g, h, initial: openAt(25, options).g.getState() };
}
function burnHedge(g, soakFirst = false) {
  walkTo(g, 0, 3, 3);
  press(g, ...(soakFirst ? ['KeyE', 'Space'] : ['Space']));
  const fuse = g.getState().bombs[0].fuse;
  walkTo(g, 0, 2, 1);
  until(g, (s) => s.board[3][4] === 0);
  const cut = g.getState();
  wait(g, 0.7);
  return { cut, fuse };
}
const rootAt = (s, x, y) => s.sprouts.find((r) => r.x === x && r.y === y);
function assertRoomForAll(s, x, y, where) {
  for (const a of [...s.players, ...s.enemies].filter((e) => e.alive)) {
    assert.ok(a.x !== x || a.y !== y, `${where}: never over an actor`);
    assert.ok(!a.moving || a.moving.x !== x || a.moving.y !== y, `${where}: nor where one steps`);
    const room = Math.max(...walkingDistances(s.board, a.x, a.y).values());
    assert.ok(room >= ESCAPE_WALK, `${where}: actor ${a.id} keeps ${room} steps of room`);
  }
  assert.ok(!s.bombs.some((b) => b.x === x && b.y === y), `${where}: never over a bomb`);
}

function laneDuel(soak) {
  const { g, h } = duel();
  walkTo(g, 0, 13, 1);
  walkTo(g, 1, 13, 4);
  press(g, ...(soak ? ['KeyE', 'Space'] : ['Space']));
  const planted = g.getState().elapsed;
  walkTo(g, 0, 10, 1);
  runTo(g, planted + 2.85);
  const activeBeforeStep = g.getState().flames.filter((f) => f.active).length;
  walkTo(g, 1, 13, 3);
  runTo(g, planted + 3.6);
  return { g, h, planted, activeBeforeStep, s: g.getState() };
}

test('identity: the long fuse is a real choice: it catches a rival who steps in late, and it keeps the lane shut', () => {
  assert.ok(FUSE + 2 * FRONT_STEP + ACTIVE < 2.85 && 2.85 < WET_FUSE);
  const quick = laneDuel(false);
  assert.equal(quick.activeBeforeStep, 0, 'the quick blast is already over');
  assert.ok(quick.s.players.every((p) => p.alive));
  assert.equal(quick.s.phase, 'playing');
  assert.equal(quick.h.ends.length, 0);
  assert.deepEqual(quick.s.can.uses, [3, 3]);

  const slow = laneDuel(true);
  assert.equal(slow.activeBeforeStep, 0, 'the slow bomb has not gone off yet');
  assert.equal(slow.s.players[1].alive, false);
  assert.equal(slow.s.players[0].alive, true);
  assert.equal(slow.s.phase, 'won');
  assert.equal(slow.h.ends.length, 1);
  assert.equal(slow.h.ends[0].won, true);
  assert.match(slow.h.ends[0].message, /Player 1/);
  assert.deepEqual(slow.s.can.uses, [2, 3]);

  const lane = (soak, at) => {
    const { g } = duel();
    press(g, ...(soak ? ['KeyE', 'Space'] : ['Space']));
    const planted = g.getState().elapsed;
    walkTo(g, 0, 2, 3);
    runTo(g, planted + at);
    return g.getState();
  };
  const open = lane(false, 2.85),
    shut = lane(true, 2.85);
  assert.equal(open.bombs.length, 0);
  assert.ok(!has(open.danger, 2, 1), 'after a quick fuse the lane is walkable again');
  assert.equal(shut.bombs.length, 1);
  assert.ok(has(shut.danger, 2, 1) && has(shut.danger, 1, 3), 'the soaked bomb still blocks it');
});

test('identity: a soaked cell stays wet for the garden, so the quick fuse is gone there', () => {
  const { g } = duel();
  press(g, 'KeyE');
  walkTo(g, 0, 3, 1);
  wait(g, 20);
  walkTo(g, 0, 1, 1);
  assert.ok(has(g.getState().wetCells, 1, 1));
  press(g, 'Space');
  assert.ok(Math.abs(g.getState().bombs[0].fuse - WET_FUSE) < 1e-9);
  walkTo(g, 0, 2, 3);
  wait(g, 3.6);
  const s = g.getState();
  assert.equal(s.bombs.length, 0);
  assert.ok(has(s.wetCells, 1, 1), 'a blast does not dry the soil');
  assert.deepEqual(s.soakedCells, [[1, 1]]);
  walkTo(g, 0, 2, 1);
  press(g, 'Space');
  assert.ok(Math.abs(g.getState().bombs[0].fuse - FUSE) < 1e-9, 'the next cell is still dry');
});

test('identity: the can holds three soaks; a fourth, a wet cell and a held key are refused at no cost', () => {
  const { g, h } = openAt(1);
  for (const [x, y] of [
    [1, 1],
    [2, 1],
    [3, 1],
  ]) {
    walkTo(g, 0, x, y);
    press(g, 'KeyE');
  }
  let s = g.getState();
  assert.deepEqual(s.can.uses, [0]);
  assert.equal(s.soakedCells.length, 3);
  assert.equal(h.sounds.filter((n) => n === 'plip').length, 3);
  walkTo(g, 0, 1, 2);
  const wetBefore = sorted(g.getState().wetCells);
  press(g, 'KeyE');
  s = g.getState();
  assert.equal(s.can.refused, 'empty');
  assert.deepEqual(s.can.uses, [0]);
  assert.deepEqual(sorted(s.wetCells), wetBefore);
  assert.ok(!has(s.wetCells, 1, 2));
  assert.equal(h.sounds.at(-1), 'dry');
  press(g, 'Space');
  assert.ok(Math.abs(g.getState().bombs[0].fuse - FUSE) < 1e-9, 'an empty can leaves the fuse');
  for (let i = 0; i < 300; i++) g.update(1 / 120, input(['KeyE', 'KeyK'], i % 2 ? ['KeyE'] : []));
  s = g.getState();
  assert.deepEqual(s.can.uses, [0], 'mashing never goes below zero or refills');
  assert.equal(s.soakedCells.length, 3);
  assert.equal(s.score, 0, 'watering never scores');
  wait(g, 1.5);
  assert.equal(g.getState().can.refused, null, 'the refusal note fades');

  const wet = openAt(8);
  walkTo(wet.g, 0, 4, 3);
  const authored = sorted(wet.g.getState().wetCells);
  assert.ok(authored.includes('4,3'));
  press(wet.g, 'KeyE');
  s = wet.g.getState();
  assert.equal(s.can.refused, 'wet');
  assert.deepEqual(s.can.uses, [3], 'authored wet soil costs nothing');
  assert.deepEqual(s.soakedCells, []);
  assert.deepEqual(sorted(s.wetCells), authored);
  assert.deepEqual(
    wet.h.sounds.filter((n) => n === 'dry' || n === 'plip'),
    ['dry'],
  );

  const held = openAt(1);
  for (let i = 0; i < 60; i++) held.g.update(1 / 60, input(['KeyE']));
  assert.deepEqual(held.g.getState().can.uses, [3], 'holding without a press does nothing');
  assert.deepEqual(held.h.sounds, []);
});

test('identity: a press during a stride waters the cell the gardener arrives on', () => {
  const { g } = openAt(1);
  g.update(TICK, input(['KeyD']));
  assert.ok(g.getState().players[0].moving);
  press(g, 'KeyE');
  let s = g.getState();
  assert.deepEqual(s.can.uses, [3]);
  assert.deepEqual(s.soakedCells, []);
  assert.equal(s.players[0].pendingWater, true);
  wait(g, 0.3);
  s = g.getState();
  assert.deepEqual(s.soakedCells, [[2, 1]]);
  assert.deepEqual(s.can.uses, [2]);
  assert.equal(s.players[0].pendingWater, false);
});

test('identity: the select screen, a fallen gardener and a finished duel ignore the can', () => {
  const h = harness();
  h.env.progress = { unlocked: () => 5, unlock() {} };
  const g = createGame(h.env);
  assert.ok(g.getState().menu);
  press(g, 'KeyE', 'KeyK', 'Period');
  assert.ok(g.getState().menu);
  assert.deepEqual(g.getState().can.uses, [3]);
  assert.deepEqual(h.sounds, []);

  const fallen = openAt(1);
  press(fallen.g, 'Space');
  while (fallen.g.getState().lives === 3) fallen.g.update(TICK, input());
  const sounds = fallen.h.sounds.length;
  press(fallen.g, 'KeyE');
  assert.deepEqual(fallen.g.getState().soakedCells, []);
  assert.deepEqual(fallen.g.getState().can.uses, [3]);
  assert.equal(fallen.h.sounds.length, sounds);

  const over = duel();
  press(over.g, 'Space');
  while (over.g.getState().phase === 'playing') over.g.update(TICK, input());
  const frozen = JSON.stringify(over.g.getState());
  for (let i = 0; i < 30; i++) over.g.update(1 / 60, input(['Period'], ['Period', 'KeyE']));
  assert.equal(JSON.stringify(over.g.getState()), frozen);
  assert.equal(over.h.ends.length, 1);
});

test('identity: a retry refills the can and dries what was soaked, with the score rolled back', () => {
  const { g, h } = openAt(8, { seed: 4 }),
    initial = g.getState();
  walkTo(g, 0, 2, 1);
  press(g, 'KeyE');
  walkTo(g, 0, 3, 1);
  press(g, 'KeyE', 'Space');
  let s = g.getState();
  assert.deepEqual(s.can.uses, [1]);
  assert.equal(s.wetCells.length, initial.wetCells.length + 2);
  assert.ok(Math.abs(s.bombs[0].fuse - WET_FUSE) < 1e-9);
  while (g.getState().lives === 3) g.update(TICK, input());
  assert.equal(g.getState().lives, 2);
  while (g.getState().respawn > 0) g.update(TICK, input());
  s = g.getState();
  assert.deepEqual(s.can.uses, [3]);
  assert.deepEqual(s.soakedCells, []);
  assert.deepEqual(sorted(s.wetCells), sorted(initial.wetCells));
  assert.deepEqual(s.board, initial.board);
  assert.equal(s.score, 0);
  assert.equal(s.players[0].water, 3);
  assert.equal(s.players[0].pendingWater, false);
  assert.equal(s.can.taught, true, 'the lesson is not repeated');
  assert.equal(h.ends.length, 0);
  walkTo(g, 0, 3, 1);
  press(g, 'Space');
  assert.ok(Math.abs(g.getState().bombs[0].fuse - FUSE) < 1e-9, 'the cell is dry again');
});

test('identity: a cleared garden starts the next with a full can and only its authored wet soil', () => {
  const { g, h, soaks, most } = clearGardenOne(3, true);
  assert.equal(soaks, 3, 'the gardener emptied the can in garden 1');
  assert.equal(most, 3);
  while (g.getState().transition > 0) g.update(1 / 60, input());
  const s = g.getState();
  assert.equal(s.level, 2);
  assert.deepEqual(s.can.uses, [3]);
  assert.deepEqual(s.soakedCells, []);
  assert.deepEqual(sorted(s.wetCells), sorted(openAt(2).g.getState().wetCells));
  assert.equal(s.can.taught, true);
  assert.equal(h.ends.length, 0);
  const fresh = createGame(harness({ seed: 3 }).env).getState();
  assert.deepEqual(fresh.can, { max: 3, uses: [3], taught: false, prompt: 0, refused: null });
  assert.deepEqual(fresh.soakedCells, []);
});

test('identity: a gardener who never waters plays the old game: same clear, same score, dry soil', () => {
  const dry = clearGardenOne(3, false),
    again = clearGardenOne(3, false),
    wet = clearGardenOne(3, true);
  assert.equal(dry.soaks, 0);
  assert.equal(dry.most, 0);
  assert.equal(dry.g.getState().level, 2);
  assert.ok(!dry.h.sounds.some((n) => ['plip', 'dry', 'sizzle'].includes(n)));
  assert.equal(JSON.stringify(dry.g.getState()), JSON.stringify(again.g.getState()));
  assert.deepEqual(dry.h.sounds, again.h.sounds);
  assert.notEqual(
    JSON.stringify(wet.g.getState().score) + wet.g.getState().elapsed,
    JSON.stringify(dry.g.getState().score) + dry.g.getState().elapsed,
    'using the can changes how the same garden plays out',
  );
  const { g, h } = openAt(8);
  walkTo(g, 0, 3, 3);
  press(g, 'Space');
  assert.ok(Math.abs(g.getState().bombs[0].fuse - FUSE) < 1e-9);
  walkTo(g, 0, 2, 1);
  wait(g, 3);
  walkTo(g, 0, 4, 3);
  press(g, 'Space');
  assert.ok(Math.abs(g.getState().bombs[0].fuse - WET_FUSE) < 1e-9);
  const s = g.getState();
  assert.deepEqual(s.can.uses, [3]);
  assert.deepEqual(s.soakedCells, []);
  assert.deepEqual(sorted(s.wetCells), sorted(openAt(8).g.getState().wetCells));
  assert.ok(!h.sounds.includes('plip') && !h.sounds.includes('dry'));
});

test('identity: a watered fuse is the same at 30, 60 and 120 Hz', () => {
  const states = [30, 60, 120].map((hz) => {
    const { g } = duel();
    g.update(TICK, input([], ['Space']));
    for (let i = 0; i < hz / 2; i++) g.update(1 / hz, input());
    g.update(1 / hz, input(['KeyD'], ['KeyE', 'Period']));
    for (let i = 1; i < hz / 2; i++) g.update(1 / hz, input(['KeyD']));
    return g.getState();
  });
  const expected = (FUSE - 0.5 - TICK) * SOAK_RATIO - (0.5 - TICK);
  for (const s of states) {
    assert.ok(Math.abs(s.elapsed - (1 + TICK)) < 1e-9);
    assert.ok(Math.abs(s.bombs[0].fuse - expected) < 1e-7, `fuse ${s.bombs[0].fuse}`);
    assert.deepEqual(s.can.uses, [2, 2]);
    assert.deepEqual(sorted(s.soakedCells), ['1,1', '13,7']);
    assert.ok(Math.abs(s.players[0].px - states[0].players[0].px) < 1e-7);
  }
  const runs = [30, 60, 120].map((hz) => {
    const { g, h } = openAt(1, { seed: 3 }),
      decide = gardener(true);
    let keys = [];
    for (let f = 0; f < 240 * 40 && g.getState().level === 1; f++) {
      const fresh = f % (240 / 30) === 0;
      if (fresh) keys = decide(g.getState());
      if (f % (240 / hz) === 0) {
        const pressed = fresh ? keys.filter((k) => k === 'Space' || k === 'KeyE') : [];
        g.update(1 / hz, input(keys, pressed));
      }
    }
    return { s: g.getState(), plips: h.sounds.filter((n) => n === 'plip').length };
  });
  for (const r of runs) {
    assert.equal(r.plips, runs[0].plips);
    assert.equal(r.s.score, runs[0].s.score);
    assert.deepEqual(r.s.can, runs[0].s.can);
    assert.deepEqual(r.s.board, runs[0].s.board);
    assert.ok(Math.abs(r.s.elapsed - runs[0].s.elapsed) < 1e-6);
  }
  assert.ok(runs[0].plips >= 1);
});

test('identity: every cue of the voice is reached in play and nothing undeclared is emitted', () => {
  const heard = new Set();
  const soak = openAt(1);
  press(soak.g, 'KeyE');
  press(soak.g, 'KeyE');
  assert.deepEqual(soak.h.sounds, ['plip', 'dry']);
  walkTo(soak.g, 0, 3, 1);
  press(soak.g, 'Space');
  walkTo(soak.g, 0, 1, 2);
  wait(soak.g, 3);
  assert.ok(soak.h.sounds.includes('hit'), 'a dry bomb pops');
  assert.ok(soak.h.sounds.includes('crate'), 'a broken crate rattles');
  assert.ok(!soak.h.sounds.includes('sizzle'), 'a dry bomb does not sizzle');
  assert.equal(soak.g.getState().board[1][4], 0);
  const damp = openAt(1);
  walkTo(damp.g, 0, 3, 1);
  press(damp.g, 'KeyE', 'Space');
  walkTo(damp.g, 0, 1, 2);
  wait(damp.g, 3.4);
  assert.ok(damp.h.sounds.includes('sizzle'), 'a soaked bomb sizzles');
  const authored = openAt(8);
  walkTo(authored.g, 0, 4, 3);
  press(authored.g, 'Space');
  walkTo(authored.g, 0, 3, 2);
  wait(authored.g, 3.4);
  assert.ok(authored.h.sounds.includes('sizzle'), 'authored wet soil sizzles the same way');
  const upgrade = openAt(2);
  walkTo(upgrade.g, 0, 3, 1);
  press(upgrade.g, 'Space');
  walkTo(upgrade.g, 0, 1, 2);
  wait(upgrade.g, 3);
  walkTo(upgrade.g, 0, 4, 1);
  wait(upgrade.g, 0.5);
  assert.equal(upgrade.g.getState().players[0].range, 3);
  assert.ok(upgrade.h.sounds.includes('coin'), 'an upgrade chimes');
  const hedge = hedgeGarden();
  burnHedge(hedge.g);
  assert.ok(!hedge.h.sounds.includes('rustle'), 'a crate breaking beside it speaks for both');
  walkTo(hedge.g, 0, 4, 1);
  until(hedge.g, (s) => s.board[3][4] === HEDGE);
  burnHedge(hedge.g);
  assert.equal(hedge.h.sounds.at(-1), 'rustle', 'a hedge burning alone rustles');
  const long = clearGardenOne(5, true);
  for (const h of [soak.h, damp.h, authored.h, upgrade.h, hedge.h, long.h])
    for (const n of h.sounds) heard.add(n);
  const declared = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(declared.includes(name), `${name} is declared`);
  for (const cue of Object.keys(meta.audio.cues)) assert.ok(heard.has(cue), `${cue} is emitted`);
  const sizzles = long.h.sounds.filter((n) => n === 'sizzle').length;
  assert.ok(sizzles >= 1 && sizzles <= 3, 'one sizzle per soaked bomb in garden 1');
});

test('identity: the first dry bomb teaches the can on the canvas, in both languages, once', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = openAt(1, { lang });
    const idle = assertOnCanvas(g, `${lang} start`);
    assert.ok(idle.includes(lang === 'en' ? 'CAN' : '水壶'), 'the HUD names the can');
    assert.ok(!idle.some((t) => /SOAK THIS CELL|浇湿这一格/.test(t)));
    press(g, 'Space');
    assert.ok(g.getState().can.prompt > 3.9);
    const words = assertOnCanvas(g, `${lang} prompt`);
    assert.ok(
      words.some((t) =>
        lang === 'en' ? /WATER \(E\): SOAK THIS CELL/.test(t) : /浇水（E）：浇湿这一格/.test(t),
      ),
      words.join(' | '),
    );
    press(g, 'KeyE');
    assert.equal(g.getState().can.prompt, 0);
    assert.equal(g.getState().can.taught, true);
    assert.ok(
      !assertOnCanvas(g, `${lang} soaked`).some((t) => /SOAK THIS CELL|浇湿这一格/.test(t)),
    );
    press(g, 'KeyE');
    const refused = assertOnCanvas(g, `${lang} refused`);
    assert.ok(refused.includes(lang === 'en' ? 'ALREADY WET' : '这里已经湿了'));
    walkTo(g, 0, 3, 2);
    wait(g, 4);
    press(g, 'Space');
    assert.equal(g.getState().bombs.length, 1);
    assert.equal(g.getState().can.prompt, 0, 'no second lesson');
    walkTo(g, 0, 1, 1);
    wait(g, 3);
    const legend = assertOnCanvas(g, `${lang} legend`);
    assert.ok(
      legend.some((t) =>
        lang === 'en' ? /E \/ K: WATERING CAN/.test(t) : /E \/ K：浇水壶/.test(t),
      ),
      'the strip keeps the key in view',
    );
  }
  const ignored = openAt(1);
  press(ignored.g, 'Space');
  wait(ignored.g, 4.1);
  assert.equal(ignored.g.getState().can.prompt, 0, 'the hint times out');
  assert.equal(ignored.g.getState().can.taught, false);
  const wet = openAt(8);
  walkTo(wet.g, 0, 4, 3);
  press(wet.g, 'Space');
  assert.equal(wet.g.getState().can.prompt, 0, 'no hint on soil that is already wet');
  for (const lang of ['en', 'zh']) {
    const { g } = duel({ lang });
    walkTo(g, 1, 13, 6);
    press(g, 'Enter');
    assert.ok(g.getState().can.prompt > 0);
    const words = assertOnCanvas(g, `${lang} duel prompt`);
    assert.ok(words.some((t) => t.includes(lang === 'en' ? 'WATER (.)' : '浇水（.）')));
    walkTo(g, 1, 12, 7);
    wait(g, 5);
    assert.equal(g.getState().phase, 'playing');
    const strip = assertOnCanvas(g, `${lang} duel legend`);
    assert.ok(
      strip.some((t) =>
        lang === 'en'
          ? /WATERING CAN: P1 E · P2 PERIOD/.test(t)
          : /浇水壶：玩家1 E · 玩家2 句号键/.test(t),
      ),
    );
  }
});

test('identity: every watered, splashing and bursting state draws in both languages and modes', () => {
  let frames = 0;
  for (const lang of ['en', 'zh'])
    for (const mode of [1, 2]) {
      const h = harness({ lang, mode, seed: 2 }),
        g = createGame(h.env),
        look = () => {
          g.draw(mockContext());
          assertOnCanvas(g, `${lang} mode ${mode}`);
          frames++;
        };
      look();
      walkTo(g, 0, 2, 1);
      press(g, 'Space');
      look();
      press(g, 'KeyE', 'Period');
      look();
      press(g, 'KeyE', 'Period');
      look();
      walkTo(g, 0, 1, 2);
      for (let i = 0; i < 260; i++) {
        g.update(1 / 60, input());
        if (i % 4 === 0) look();
      }
      assert.ok(h.sounds.includes('sizzle'));
      for (let n = 0; n < 4; n++) press(g, 'KeyE');
      look();
    }
  assert.ok(frames > 250);
  const empty = openAt(8, { lang: 'zh' });
  walkTo(empty.g, 0, 2, 1);
  press(empty.g, 'KeyE');
  walkTo(empty.g, 0, 3, 1);
  press(empty.g, 'KeyE');
  walkTo(empty.g, 0, 3, 2);
  press(empty.g, 'KeyE');
  walkTo(empty.g, 0, 3, 3);
  press(empty.g, 'KeyE');
  assert.ok(assertOnCanvas(empty.g, 'zh empty').includes('水壶空了'));
  empty.g.draw(mockContext());
});

test('identity: the cosmetic effects stay bounded and never touch the game random stream', () => {
  const fx = createFx();
  for (let n = 0; n < 400; n++) {
    fx.splash(n % 15, n % 9);
    fx.petals(n % 15, n % 9);
    fx.leaves(n % 15, n % 9);
    fx.steam(n % 15, n % 9);
    fx.tap(n % 15, n % 9);
    fx.blast(0.2);
    if (n % 3 === 0) fx.step(1 / 240);
    const view = fx.view();
    assert.ok(view.motes.length <= MAX_MOTES && view.rings.length <= MAX_RINGS);
  }
  for (let n = 0; n < 600; n++) fx.step(1 / 60);
  const settled = fx.view();
  assert.equal(settled.motes.length, 0);
  assert.equal(settled.rings.length, 0);
  assert.equal(settled.shake, 0);
  assertFinite(settled, 'fx');

  const drawn = openAt(1, { seed: 6 }),
    plain = openAt(1, { seed: 6 }),
    decide = gardener(true);
  for (let f = 0; f < 30 * 30; f++) {
    const keys = decide(plain.g.getState()),
      pressed = keys.filter((k) => k === 'Space' || k === 'KeyE');
    plain.g.update(1 / 30, input(keys, pressed));
    drawn.g.update(1 / 30, input(keys, pressed));
    drawn.g.draw(mockContext());
  }
  assert.equal(JSON.stringify(drawn.g.getState()), JSON.stringify(plain.g.getState()));
});

test('identity: long seeded runs that water at random stay finite, bounded and end at most once', () => {
  const KEYS = [
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Space',
    'Enter',
    'KeyE',
    'KeyK',
    'Period',
  ];
  let soaks = 0;
  for (const mode of [1, 2])
    for (let seed = 1; seed <= 5; seed++) {
      const level = mode === 1 ? 1 + ((seed * 7) % GARDEN_COUNT) : 1,
        rnd = seeded(seed * 613 + mode),
        h = harness({ seed, mode });
      if (mode === 1) h.env.progress = { unlocked: () => level, unlock() {} };
      const g = createGame(h.env);
      if (mode === 1 && level > 1) g.update(1 / 60, input([], ['Space']));
      const authored = g.getState().wetCells.length;
      assert.equal(authored, mode === 1 ? GARDENS[level - 1].wet.length : 0);
      for (let f = 0; f < 60 * 90 && g.getState().phase === 'playing'; f++) {
        const held = KEYS.filter(() => rnd() < 0.2),
          pressed = held.filter(() => rnd() < 0.5);
        g.update([1 / 60, 1 / 30, 1 / 120, 0.2][f % 4], input(held, pressed));
        if (f % 9) continue;
        const s = g.getState();
        assertFinite(s, `mode ${mode} seed ${seed}`);
        assert.equal(JSON.stringify(JSON.parse(JSON.stringify(s))), JSON.stringify(s));
        assert.equal(s.can.uses.length, mode);
        for (const [i, uses] of s.can.uses.entries()) {
          assert.ok(Number.isInteger(uses) && uses >= 0 && uses <= CAN_USES);
          assert.equal(s.players[i].water, uses);
        }
        const spent = s.can.uses.reduce((n, uses) => n + CAN_USES - uses, 0);
        assert.equal(s.soakedCells.length, spent, 'one soaked cell per use spent');
        assert.ok(
          s.soakedCells.every(
            ([x, y]) => has(s.wetCells, x, y) && [0, HEDGE].includes(s.board[y][x]),
          ),
        );
        if (s.level === level) assert.equal(s.wetCells.length, authored + spent);
        assert.ok(s.bombs.length < 40 && s.fronts.length < 400 && s.flames.length < 135);
        assert.ok(s.can.prompt >= 0 && s.can.prompt <= 4);
        soaks = Math.max(soaks, spent);
        g.draw(mockContext());
      }
      assert.ok(h.ends.length <= 1);
      assert.equal(h.ends.length, g.getState().phase === 'playing' ? 0 : 1);
    }
  assert.ok(soaks >= 3, 'the random runs really did water');
});

test('identity: blind play that also mashes the can still clears no more than a quarter of runs', (t) => {
  const DIRECTIONS = ['KeyA', 'KeyD', 'KeyW', 'KeyS'],
    RUNS = 4,
    BLIND = {
      mashWater: () => () => ['KeyE', 'Space'],
      mashWalkWater: () => (time) => [DIRECTIONS[Math.floor(time * 3) % 4], 'KeyE', 'Space'],
      randomWater: (rnd) => {
        let until = 0,
          code = 'Space';
        return (time) => {
          if (time >= until) {
            until = time + 0.1 + rnd() * 0.35;
            code = [...DIRECTIONS, 'ArrowLeft', 'ArrowUp', 'Space', 'KeyJ', 'KeyE', 'KeyK'][
              Math.floor(rnd() * 10)
            ];
          }
          return [code];
        };
      },
    };
  for (const name of Object.keys(BLIND)) {
    const row = [];
    for (let level = 3; level <= GARDEN_COUNT; level++) {
      let wins = 0;
      for (let seed = 1; seed <= RUNS; seed++) {
        const { g } = openAt(level, { seed }),
          pick = BLIND[name](seeded(seed * 53 + level)),
          seconds = Math.min(120, GARDENS[level - 1].time);
        for (let f = 0, time = 0; time < seconds; f++, time += 1 / 30) {
          if (f % 15 === 0 && (g.getState().phase !== 'playing' || g.getState().level !== level))
            break;
          const keys = pick(time);
          g.update(
            1 / 30,
            input(keys, f % 2 ? keys : keys.filter((k) => k === 'Space' || k === 'KeyE')),
          );
        }
        const s = g.getState();
        if (s.level > level || s.phase === 'won') wins++;
      }
      row.push(wins);
      assert.ok(wins <= RUNS / 4, `${name} garden ${level}: ${wins}/${RUNS}`);
    }
    t.diagnostic(`${name.padEnd(14)} wins of ${RUNS}, gardens 3-${GARDEN_COUNT}: ${row.join(' ')}`);
  }
});

function regrowth(water) {
  const { g, h } = hedgeGarden(),
    { cut } = burnHedge(g),
    cutAt = cut.elapsed;
  assert.equal(cut.board[3][4], 0);
  assert.ok(Math.abs(rootAt(cut, 4, 3).in - REGROW) < 0.01, 'a dry root starts at 7 s');
  walkTo(g, 0, 4, 3);
  const left = rootAt(g.getState(), 4, 3).in;
  let due = g.getState().elapsed + left;
  if (water) {
    press(g, 'KeyE');
    let s = g.getState();
    assert.ok(Math.abs(rootAt(s, 4, 3).in - (left - TICK) * ROOT_RATIO) < 1e-9);
    assert.deepEqual(s.can.uses, [2]);
    assert.deepEqual(s.soakedCells, [[4, 3]]);
    assert.ok(has(s.wetCells, 4, 3));
    assert.equal(h.sounds.at(-1), 'plip');
    due = s.elapsed + rootAt(s, 4, 3).in;
    press(g, 'KeyE');
    s = g.getState();
    assert.equal(s.can.refused, 'wet');
    assert.deepEqual(s.can.uses, [2]);
    assert.ok(
      Math.abs(s.elapsed + rootAt(s, 4, 3).in - due) < 1e-9,
      'a second soak changes nothing',
    );
  }
  walkTo(g, 0, 4, 1);
  until(g, (s) => s.board[3][4] === HEDGE);
  const grown = g.getState();
  assert.ok(Math.abs(grown.elapsed - due) < 3 * TICK, `grew at ${grown.elapsed}, due ${due}`);
  assert.equal(rootAt(grown, 4, 3), undefined);
  assertRoomForAll(grown, 4, 3, water ? 'watered' : 'dry');
  const again = burnHedge(g).cut;
  return { g, h, took: grown.elapsed - cutAt, grown, again };
}

test('identity: a watered hedge root grows back in 4/7 of the time and its soil stays wet under the hedge', () => {
  assert.equal(REGROW, 7);
  assert.equal(WET_REGROW, 4);
  assert.ok(Math.abs(ROOT_RATIO - 4 / 7) < 1e-12);
  const dry = regrowth(false),
    wet = regrowth(true);
  assert.ok(Math.abs(dry.took - REGROW) < 0.02, `a dry root took ${dry.took} s`);
  assert.ok(wet.took < dry.took - 2 && wet.took > WET_REGROW, `a watered root took ${wet.took} s`);
  assert.deepEqual(dry.grown.wetCells, []);
  assert.deepEqual(dry.grown.can.uses, [3]);
  assert.ok(has(wet.grown.wetCells, 4, 3), 'the regrown hedge stands on wet soil');
  assert.deepEqual(wet.grown.soakedCells, [[4, 3]]);
  assert.equal(wet.grown.board[3][4], HEDGE);
  assert.ok(Math.abs(rootAt(dry.again, 4, 3).in - REGROW) < 0.01, 'dry soil: 7 s again');
  assert.ok(Math.abs(rootAt(wet.again, 4, 3).in - WET_REGROW) < 0.01, 'wet soil: 4 s from now on');
  assert.deepEqual(wet.again.can.uses, [2], 'the quick regrowth costs no further water');
  assert.equal(wet.g.getState().score, dry.g.getState().score, 'and it never scores');
});

test('identity: watering beside a hedge slows the bomb there, not the hedge it burns', () => {
  const { g, h } = hedgeGarden(),
    { cut, fuse } = burnHedge(g, true);
  assert.ok(Math.abs(fuse - WET_FUSE) < 1e-9);
  assert.ok(has(cut.wetCells, 3, 3) && !has(cut.wetCells, 4, 3));
  assert.deepEqual(cut.soakedCells, [[3, 3]]);
  assert.equal(cut.board[3][4], 0, 'the hedge burns all the same');
  assert.ok(Math.abs(rootAt(cut, 4, 3).in - REGROW) < 0.01, 'its dry root still takes 7 s');
  assert.ok(h.sounds.includes('sizzle'));
  const hedged = openAt(25).g.getState();
  assert.equal(hedged.board[3][4], HEDGE);
  assert.ok(!has(hedged.wetCells, 4, 3));
});

test('identity: a retry in a hedge garden restores the hedges, the dry soil and a full can together', () => {
  const { g, h, initial } = hedgeGarden();
  assert.equal(initial.level, 25);
  assert.ok(initial.board.flat().filter((cell) => cell === HEDGE).length >= 6);
  burnHedge(g);
  walkTo(g, 0, 4, 3);
  press(g, 'KeyE');
  walkTo(g, 0, 3, 3);
  press(g, 'KeyE', 'Space');
  let s = g.getState();
  assert.deepEqual(s.can.uses, [1]);
  assert.equal(s.sprouts.length, 1);
  assert.equal(s.board[3][4], 0);
  assert.equal(s.soakedCells.length, 2);
  while (g.getState().lives === 3) g.update(TICK, input());
  while (g.getState().respawn > 0) g.update(TICK, input());
  s = g.getState();
  assert.equal(s.lives, 2);
  assert.deepEqual(s.board, initial.board, 'hedges and crates are back');
  assert.deepEqual(s.sprouts, []);
  assert.deepEqual(s.can.uses, [3]);
  assert.deepEqual(s.soakedCells, []);
  assert.deepEqual(s.wetCells, initial.wetCells);
  assert.equal(s.score, 0);
  assert.equal(h.ends.length, 0);
  burnHedge(g);
  assert.ok(
    Math.abs(rootAt(g.getState(), 4, 3).in - (REGROW - 0.7)) < 0.02,
    'the once-watered cell is dry again: the root is back on the 7 s clock',
  );
});

function hedger() {
  return (s) => {
    const p = s.players[0];
    if (!p.alive || p.moving || s.respawn > 0 || s.transition > 0) return [];
    const danger = new Set(s.danger.map(([x, y]) => K(x, y))),
      thirsty = (x, y, least) =>
        s.can.uses[0] > 0 &&
        !has(s.wetCells, x, y) &&
        s.sprouts.some((r) => r.x === x && r.y === y && r.in > least);
    const free = (x, y) =>
      s.board[y]?.[x] === 0 &&
      !s.bombs.some((b) => b.x === x && b.y === y) &&
      !s.enemies.some((e) => e.alive && e.x === x && e.y === y);
    const target = (x, y) =>
      MOVES.some(
        ([dx, dy]) =>
          s.board[y + dy]?.[x + dx] === 2 ||
          s.board[y + dy]?.[x + dx] === HEDGE ||
          s.enemies.some((e) => e.alive && e.x === x + dx && e.y === y + dy),
      );
    const fleeing = danger.has(K(p.x, p.y));
    if (!fleeing && thirsty(p.x, p.y, 0.5)) return ['KeyE'];
    if (!fleeing && s.bombs.some((b) => b.owner === 0)) return [];
    const errand = s.sprouts.some((r) => thirsty(r.x, r.y, 2));
    if (!fleeing && !errand && target(p.x, p.y)) return ['Space'];
    const queue = [{ x: p.x, y: p.y, first: null }],
      seen = new Set([K(p.x, p.y)]);
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i];
      if (
        n.first &&
        (fleeing ? !danger.has(K(n.x, n.y)) : thirsty(n.x, n.y, 2) || target(n.x, n.y))
      )
        return [n.first];
      for (const [dx, dy, code] of MOVES) {
        const x = n.x + dx,
          y = n.y + dy;
        if (!free(x, y) || seen.has(K(x, y)) || (!fleeing && danger.has(K(x, y)))) continue;
        seen.add(K(x, y));
        queue.push({ x, y, first: n.first ?? code });
      }
    }
    return !fleeing && target(p.x, p.y) ? ['Space'] : [];
  };
}

test('identity: a gardener who waters roots in the hedge gardens never gets anyone boxed in', (t) => {
  const totals = { cut: 0, regrown: 0, watered: 0 };
  for (const level of [24, 27, 31, 32]) {
    const { g, h } = openAt(level),
      decide = hedger();
    let before = g.getState();
    for (let f = 0; f < 30 * 90; f++) {
      const s = g.getState();
      if (s.phase !== 'playing' || s.level !== level) break;
      const steady = s.respawn === 0 && before.respawn === 0;
      for (let y = 0; steady && y < s.board.length; y++)
        for (let x = 0; x < s.board[y].length; x++) {
          const was = before.board[y][x],
            now = s.board[y][x];
          if (was === HEDGE && now === 0) {
            totals.cut++;
            const expected = has(s.wetCells, x, y) ? WET_REGROW : REGROW;
            assert.ok(Math.abs(rootAt(s, x, y).in - expected) < 0.05, `root at ${x},${y}`);
          }
          if (was === 0 && now === HEDGE) {
            totals.regrown++;
            if (has(s.soakedCells, x, y)) totals.watered++;
            assert.ok(rootAt(before, x, y).in < 0.05, 'only a ripe root grows');
            assertRoomForAll(s, x, y, `garden ${level} f=${f}`);
          }
        }
      for (const r of s.sprouts) {
        assert.ok(r.in >= 0 && r.in <= REGROW + 1e-9);
        if (has(s.wetCells, r.x, r.y)) assert.ok(r.in <= WET_REGROW + 1e-9, 'wet roots are quick');
      }
      assert.ok(s.soakedCells.every(([x, y]) => [0, HEDGE].includes(s.board[y][x])));
      assert.ok(s.can.uses[0] >= 0 && s.soakedCells.length === CAN_USES - s.can.uses[0]);
      if (f % 30 === 0) g.draw(mockContext());
      before = s;
      const keys = decide(s);
      g.update(
        1 / 30,
        input(
          keys,
          keys.filter((k) => k === 'Space' || k === 'KeyE'),
        ),
      );
    }
    assert.ok(h.ends.length <= 1);
  }
  t.diagnostic(
    `hedges cut ${totals.cut}, regrown ${totals.regrown}, of which on watered soil ${totals.watered}`,
  );
  assert.ok(totals.cut >= 20 && totals.regrown >= 10);
  assert.ok(totals.watered >= 3, 'watered roots really did grow back');
});

test('identity: hedge gardens draw roots, watered sprouts and the can line in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = hedgeGarden({ lang });
    burnHedge(g);
    walkTo(g, 0, 4, 3);
    press(g, 'KeyE');
    walkTo(g, 0, 3, 3);
    g.draw(mockContext());
    until(g, (s) => rootAt(s, 4, 3).in < SPROUT - 0.1 && rootAt(s, 4, 3).in > 1.1);
    const sprouting = drawnText(g),
      count = sprouting.find((b) => b.text === '2' && b.size === 9);
    assert.ok(count, 'the sprout shows its countdown');
    assert.ok(count.left > 15 + 4 * 30 && count.right < 15 + 5 * 30, 'above its own cell');
    const words = assertOnCanvas(g, `${lang} sprout`);
    assert.ok(
      words.some((w) =>
        lang === 'en' ? /HEDGES STOP JETS, THEN REGROW/.test(w) : /树篱可挡喷焰/.test(w),
      ),
    );
    assert.ok(
      words.some((w) =>
        lang === 'en'
          ? w === 'E / K: WATERING CAN · BOMBS BURN 3s · ROOTS REGROW IN 4s'
          : w === 'E / K：浇水壶 · 炸弹烧3秒 · 树根4秒重长',
      ),
      words.join(' | '),
    );
    walkTo(g, 0, 4, 1);
    until(g, (s) => s.board[3][4] === HEDGE);
    g.draw(mockContext());
    assertOnCanvas(g, `${lang} regrown`);
  }
  for (const lang of ['en', 'zh'])
    for (let level = 23; level <= GARDEN_COUNT; level++) {
      const { g } = openAt(level, { lang });
      g.draw(mockContext());
      for (let i = 0; i < 60 * 5; i++) g.update(1 / 60, input());
      const strip = drawnText(g).filter((b) => b.top >= 280);
      assert.ok(
        strip.every((b) => b.left >= 15 && b.right <= 465),
        `${lang} garden ${level} strip`,
      );
      assert.ok(strip.some((b) => /ROOTS REGROW IN 4s|树根4秒重长/.test(b.text)));
    }
  const plain = openAt(22).g;
  for (let i = 0; i < 60 * 5; i++) plain.update(1 / 60, input());
  assert.ok(!drawnText(plain).some((b) => /ROOTS REGROW/.test(b.text)), 'no hedges, no root line');
});
