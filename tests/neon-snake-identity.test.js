import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta, LEVELS, LEVEL_COUNT } from '../src/games/neon-snake.js';
import { COLS, ROWS } from '../src/games/neon-snake-levels.js';
import { warp } from '../src/games/neon-snake-rules.js';
import { MOLT, moltShed } from '../src/games/neon-snake-molt.js';
import { drawGame, noticeBox, readyPanel } from '../src/games/neon-snake-hud.js';
import { InputState } from '../src/shared/input.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;
const CJK = /[一-鿿]/;
const KEY = { R: 'ArrowRight', L: 'ArrowLeft', U: 'ArrowUp', D: 'ArrowDown' };
const OWN_CUES = ['molt', 'moltNo', 'husk', 'turn', 'gate', 'focus', 'warp', 'clear'];
const MEADOW_TWO_FRUIT = 'RRRRRRRRUUURRRRRRRD';
const MEADOW_REST = 'DDDDDDLLLLLLLLLLLLLLU';
const WARP_TWO_FRUIT = 'RRRRRRRRRRRRRRRRRUU';
const WARP_ONTO_PAD = 'UUL';
const WARP_COIL = 'LURR';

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
const skipReady = (g, hz = 60) => {
  while (g.getState().ready > 0) g.update(1 / hz, input());
};
const moving = (s) => s.phase === 'playing' && !s.betweenGardens;

function drive(g, script, hz = 60) {
  for (const token of script) {
    if (token === 'X') {
      g.update(1 / hz, input([], ['KeyX']));
      continue;
    }
    const steps = g.getState().steps;
    g.update(1 / hz, input([], [KEY[token]]));
    for (let n = 0; n < hz * 2; n++) {
      const s = g.getState();
      if (s.steps !== steps || !moving(s)) break;
      g.update(1 / hz, input());
    }
  }
  return g.getState();
}
function meadow(script = MEADOW_TWO_FRUIT, options) {
  const game = openAt(1, options);
  skipReady(game.g);
  drive(game.g, script);
  return game;
}
function warpPads(script, options) {
  const game = openAt(21, options);
  skipReady(game.g);
  drive(game.g, script);
  return game;
}
const play = (s) => ({
  snake: s.snake,
  husk: s.husk,
  food: s.food,
  score: s.score,
  steps: s.steps,
  eaten: s.eaten,
  level: s.level,
  stageFruit: s.stageFruit,
  phase: s.phase,
  crash: s.crash,
  direction: s.direction,
  molt: s.molt,
  brake: s.brake,
});
const finiteDeep = (v) => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v));
  else if (v && typeof v === 'object') Object.values(v).forEach(finiteDeep);
};

const DIRS = [
  { x: 1, y: 0, key: 'ArrowRight' },
  { x: 0, y: 1, key: 'ArrowDown' },
  { x: -1, y: 0, key: 'ArrowLeft' },
  { x: 0, y: -1, key: 'ArrowUp' },
];
const cellId = (x, y) => y * COLS + x;
const onBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const headingOf = (d) => DIRS.findIndex((v) => v.x === d.x && v.y === d.y);

function reachesTail(rocks, body, portals) {
  const blocked = new Set([...body.slice(0, -1), ...rocks].map((p) => cellId(p.x, p.y))),
    tail = body.at(-1),
    seen = new Set([cellId(body[0].x, body[0].y)]),
    queue = [body[0]];
  for (const p of queue)
    for (const d of DIRS) {
      if (!onBoard(p.x + d.x, p.y + d.y)) continue;
      const { x, y } = warp(portals, { x: p.x + d.x, y: p.y + d.y });
      if (seen.has(cellId(x, y))) continue;
      if (x === tail.x && y === tail.y) return true;
      if (blocked.has(cellId(x, y))) continue;
      seen.add(cellId(x, y));
      queue.push({ x, y });
    }
  return false;
}

function route(s) {
  const food = s.food,
    length = s.snake.length,
    rocks = new Set(s.rocks.map((p) => cellId(p.x, p.y))),
    gates = new Map(s.gates.map((g) => [cellId(g.x, g.y), g])),
    body = new Map(s.snake.map((p, i) => [cellId(p.x, p.y), i])),
    husk = new Set((s.husk?.cells ?? []).map((p) => cellId(p.x, p.y))),
    huskMoves = s.husk?.left ?? 0,
    seen = new Set(),
    queue = [
      { x: s.snake[0].x, y: s.snake[0].y, dir: headingOf(s.direction), depth: 0, parent: null },
    ];
  for (const p of queue) {
    if (p.depth >= 140) break;
    for (let n = 0; n < 4; n++) {
      if ((n + 2) % 4 === p.dir || !onBoard(p.x + DIRS[n].x, p.y + DIRS[n].y)) continue;
      const raw = { x: p.x + DIRS[n].x, y: p.y + DIRS[n].y },
        { x, y } = warp(s.portals, raw),
        d = p.depth;
      if (rocks.has(cellId(x, y))) continue;
      if (d < huskMoves && (husk.has(cellId(x, y)) || husk.has(cellId(raw.x, raw.y)))) continue;
      if (x !== raw.x || y !== raw.y) {
        const lying = body.get(cellId(raw.x, raw.y));
        let solid = lying !== undefined && lying <= length - 2 - d;
        for (let t = p, k = d; t.parent && k >= d - length + 2 && !solid; t = t.parent, k--)
          if (t.x === raw.x && t.y === raw.y) solid = true;
        if (solid) continue;
      }
      const eating = x === food.x && y === food.y,
        old = body.get(cellId(x, y));
      let blocked = old !== undefined && old <= length - (eating ? 1 : 2) - d,
        occupied = old !== undefined && old <= length - 1 - d;
      for (let t = p, k = d; t.parent && k >= d - length + 1 && !blocked; t = t.parent, k--)
        if (t.x === x && t.y === y) {
          occupied = true;
          blocked = eating || k >= d - length + 2;
        }
      const gate = gates.get(cellId(x, y));
      if (
        blocked ||
        (gate && !occupied && Math.floor((s.stageSteps + d) / s.gatePeriod) % 2 !== gate.group)
      )
        continue;
      const visit = `${cellId(x, y)},${n},${d < length ? d : length + ((d - length) % (2 * s.gatePeriod))}`;
      if (seen.has(visit)) continue;
      seen.add(visit);
      const node = { x, y, dir: n, depth: d + 1, parent: p };
      if (!eating) {
        queue.push(node);
        continue;
      }
      const path = [];
      for (let t = node; t.parent; t = t.parent) path.push(t);
      const cells = path.map((c) => ({ x: c.x, y: c.y }));
      if (reachesTail(s.rocks, [...cells, ...s.snake].slice(0, length + 1), s.portals))
        return path.reverse().map((c) => c.dir);
    }
  }
  return null;
}

function survive(s) {
  const body = new Set(s.snake.slice(0, -1).map((p) => cellId(p.x, p.y))),
    blocked = new Set(
      [...s.rocks, ...s.gates, ...(s.husk?.cells ?? [])].map((p) => cellId(p.x, p.y)),
    ),
    heading = headingOf(s.direction),
    tail = s.snake.at(-1);
  let best = heading,
    bestScore = -Infinity;
  for (let n = 0; n < 4; n++) {
    if ((n + 2) % 4 === heading || !onBoard(s.snake[0].x + DIRS[n].x, s.snake[0].y + DIRS[n].y))
      continue;
    const raw = { x: s.snake[0].x + DIRS[n].x, y: s.snake[0].y + DIRS[n].y },
      { x, y } = warp(s.portals, raw);
    if (body.has(cellId(x, y)) || blocked.has(cellId(x, y)) || body.has(cellId(raw.x, raw.y)))
      continue;
    if (blocked.has(cellId(raw.x, raw.y))) continue;
    const seen = new Set([cellId(x, y)]),
      queue = [{ x, y }];
    for (const p of queue)
      for (const d of DIRS) {
        if (!onBoard(p.x + d.x, p.y + d.y)) continue;
        const { x: nx, y: ny } = warp(s.portals, { x: p.x + d.x, y: p.y + d.y });
        if (seen.has(cellId(nx, ny))) continue;
        if (body.has(cellId(nx, ny)) || blocked.has(cellId(nx, ny))) continue;
        seen.add(cellId(nx, ny));
        queue.push({ x: nx, y: ny });
      }
    const score = seen.size * 10 - Math.abs(x - tail.x) - Math.abs(y - tail.y);
    if (score > bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return DIRS[best].key;
}

function makeBot({ molts = () => false, focus = true } = {}) {
  let steps = -1,
    food = '',
    level = 0,
    stepAt = 0,
    pending = false;
  return (s) => {
    if (s.betweenGardens) {
      steps = -1;
      return { held: [], pressed: ['Enter'] };
    }
    const held = focus && s.stepTime < 0.17 && (s.braking || s.brake > 0.2) ? ['Space'] : [];
    if (s.ready > 0) return { held, pressed: [] };
    const seenFood = `${s.food.x},${s.food.y}`;
    if (s.level !== level || seenFood !== food || s.steps !== steps) {
      level = s.level;
      food = seenFood;
      steps = s.steps;
      stepAt = s.time;
      pending = true;
    }
    const pressed = [];
    if (pending && s.time >= stepAt + 0.04) {
      pending = false;
      if (s.molt.ready && molts(s)) return { held, pressed: ['KeyX'] };
      const path = route(s),
        key = path ? DIRS[path[0]].key : survive(s);
      if (key !== DIRS[headingOf(s.direction)].key) pressed.push(key);
    }
    return { held, pressed };
  };
}
const cleared = (s, start) => s.phase === 'won' || s.betweenGardens || s.level > start;
function botLevel(g, level, bot, { hz = 60, seconds = 150, each = () => {} } = {}) {
  for (let n = 0; n < hz * seconds; n++) {
    const s = g.getState();
    if (s.phase !== 'playing' || cleared(s, level)) break;
    each(s);
    const { held, pressed } = bot(s);
    g.update(1 / hz, input(held, pressed));
  }
  return g.getState();
}

test('Molt is declared with its key, touch button, signature copy and square@1.5 voice', () => {
  assert.equal(meta.signature.name.en, 'Molt');
  assert.equal(meta.signature.name.zh, '蜕皮');
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(!CJK.test(en) && CJK.test(zh) && en !== zh);
  for (const fact of [
    'X',
    'once a level',
    'length 5',
    `${MOLT.cost} points`,
    `${MOLT.huskMoves} moves`,
  ])
    assert.ok(en.includes(fact), `English copy states "${fact}"`);
  for (const fact of ['X', '每关', '长度至少为5', `${MOLT.cost}分`, `${MOLT.huskMoves}步`])
    assert.ok(zh.includes(fact), `Chinese copy states "${fact}"`);
  const button = meta.touchControls.find((c) => c.code === 'KeyX');
  assert.ok(button && TOUCH_CODE.test(button.code) && button.side === 'right');
  assert.ok(button.label.en.length <= 6 && CJK.test(button.label.zh));
  const row = meta.keys.find((k) => k.keys === 'X');
  assert.ok(row && /Molt/.test(row.label.en) && /蜕皮/.test(row.label.zh));
  assert.ok(!meta.touchControls.some((c) => ['Escape', 'KeyP', 'KeyR'].includes(c.code)));
  assert.ok(/X molts/.test(meta.description.en) && /蜕皮/.test(meta.description.zh));
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 1.5);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `cue ${cue}`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  assert.ok(meta.audio.cues.coin.length >= 3, 'eating is an arpeggio');
  const [, sweep] = meta.audio.cues.molt;
  assert.ok(sweep[0] > sweep[1] * 3, 'the shed sweep descends');
  assert.equal(moltShed(5), 2);
  assert.equal(moltShed(6), 2);
  assert.equal(moltShed(8), 3);
  assert.equal(moltShed(16), 5);
});

test('X sheds the tail third as a husk, costs 150 points and is offered with a hint', () => {
  const { g, h } = meadow();
  const before = g.getState();
  assert.equal(before.snake.length, 5);
  assert.equal(before.score, 200);
  assert.equal(before.molt.state, 'ready');
  assert.equal(before.molt.sheds, 2);
  assert.equal(before.notice.kind, 'hint');
  assert.equal(before.husk, null);
  assert.match(before.status.en, /Molt ready \(X, -150\)/);
  assert.match(before.status.zh, /蜕皮可用/);
  g.update(1 / 60, input([], ['KeyX']));
  const s = g.getState();
  assert.deepEqual(s.snake, before.snake.slice(0, 3));
  assert.deepEqual(s.husk, { cells: before.snake.slice(3), left: MOLT.huskMoves });
  assert.equal(s.score, 50);
  assert.equal(s.eaten, 2);
  assert.equal(s.stageFruit, 2);
  assert.equal(s.target, LEVELS[0].target, 'the fruit target does not change');
  assert.deepEqual(s.food, before.food);
  assert.equal(s.brake, before.brake);
  assert.deepEqual(s.molt, {
    state: 'used',
    ready: false,
    used: true,
    count: 1,
    cost: 150,
    minLength: 5,
    sheds: 0,
    huskMoves: 3,
  });
  assert.equal(s.notice.kind, 'molt');
  assert.deepEqual(
    h.sounds.filter((n) => n === 'molt'),
    ['molt'],
  );
  assert.match(s.status.en, /Husk solid for 3/);
  assert.match(s.status.zh, /蜕壳还挡路3步/);
  assert.equal(h.ends.length, 0);
});

test('the Molt touch button works through the real InputState, and holding it molts once', () => {
  const { g, h } = meadow();
  const pad = new InputState();
  pad.down('KeyX', 'touch-molt');
  g.update(1 / 60, pad);
  pad.flush();
  assert.equal(g.getState().snake.length, 3);
  assert.equal(g.getState().score, 50);
  const held = play(g.getState());
  for (let n = 0; n < 6; n++) {
    g.update(1 / 600, pad);
    pad.flush();
  }
  pad.up('touch-molt');
  assert.deepEqual(play(g.getState()), held, 'a held button does nothing further');
  assert.equal(h.sounds.filter((n) => n === 'molt').length, 1);
  assert.equal(h.sounds.filter((n) => n === 'moltNo').length, 0);
});

test('molting escapes a coil that kills the unshed snake, and the level then pays 150 less', () => {
  const coil = 'DLUR';
  const kept = meadow();
  const lost = drive(kept.g, coil);
  assert.equal(lost.phase, 'lost');
  assert.equal(lost.crash.reason, 'body');
  assert.equal(kept.h.ends.length, 1);
  assert.equal(kept.h.ends[0].score, 200);

  const shed = meadow(`${MEADOW_TWO_FRUIT}X`);
  const alive = drive(shed.g, coil);
  assert.equal(alive.phase, 'playing');
  assert.deepEqual(alive.snake[0], { x: 19, y: 5 });
  assert.equal(alive.snake.length, 3);
  assert.equal(shed.h.ends.length, 0);

  const plain = meadow(MEADOW_TWO_FRUIT + MEADOW_REST).g.getState();
  const molted = meadow(`${MEADOW_TWO_FRUIT}X${MEADOW_REST}`).g.getState();
  for (const s of [plain, molted]) {
    assert.ok(s.betweenGardens);
    assert.equal(s.eaten, 4);
    assert.equal(s.stageFruit, LEVELS[0].target);
  }
  assert.equal(plain.score, 600);
  assert.equal(molted.score, 450);
  assert.equal(plain.snake.length, 7);
  assert.equal(molted.snake.length, 5);
});

test('the husk is solid for exactly three moves, then fades with a cue', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = meadow(`${MEADOW_TWO_FRUIT}X`, { lang });
    const s = drive(g, 'LLU');
    assert.equal(s.phase, 'lost');
    assert.deepEqual(s.crash, { x: 17, y: 4, reason: 'husk' });
    assert.equal(s.husk.left, 1, 'the husk is kept on screen where the run ended');
    assert.equal(h.ends.length, 1);
    assert.equal(h.ends[0].won, false);
    assert.equal(h.ends[0].score, 50);
    assert.match(h.ends[0].message, lang === 'en' ? /^Level 1: The shed husk/ : /^第1关：蜕下的壳/);
    assert.ok(!h.sounds.includes('husk'));
    const frozen = g.getState();
    for (let n = 0; n < 30; n++) g.update(1 / 60, input(['Space'], ['KeyX', 'ArrowDown']));
    assert.deepEqual(g.getState(), frozen);
  }
  const { g, h } = meadow(`${MEADOW_TWO_FRUIT}X`);
  const left = [];
  for (const move of 'LLL') left.push(drive(g, move).husk?.left ?? 0);
  assert.deepEqual(left, [2, 1, 0]);
  const faded = g.getState();
  assert.equal(faded.husk, null);
  assert.equal(faded.molt.huskMoves, 0);
  assert.equal(faded.puffs.length, 2);
  assert.deepEqual(
    h.sounds.filter((n) => n === 'husk'),
    ['husk'],
  );
  const through = drive(g, 'U');
  assert.equal(through.phase, 'playing');
  assert.deepEqual(through.snake[0], { x: 16, y: 4 }, 'the fourth move crosses the old husk');
  for (let n = 0; n < 60; n++) g.update(1 / 60, input());
  assert.equal(g.getState().puffs.length, 0);
  assert.match(g.getState().status.en, /Molt used/);
});

test('refusals cost nothing, cue once and never change play', () => {
  const kinds = [];
  const refuse = (g, h, kind) => {
    const before = play(g.getState()),
      cues = h.sounds.filter((n) => n === 'moltNo').length;
    g.update(1e-6, input(['KeyX'], ['KeyX']));
    const s = g.getState();
    assert.deepEqual(play(s), before, `${kind}: play is untouched`);
    assert.equal(s.molt.state, kind);
    assert.equal(s.notice.kind, kind);
    assert.equal(h.sounds.filter((n) => n === 'moltNo').length, cues + 1, `${kind}: one cue`);
    for (let n = 0; n < 20; n++) g.update(1e-6, input(['KeyX'], ['KeyX']));
    assert.deepEqual(play(g.getState()), before);
    assert.equal(h.sounds.filter((n) => n === 'moltNo').length, cues + 1, `${kind}: no spam`);
    assert.ok(!h.sounds.includes('molt') || kind === 'used');
    kinds.push(kind);
  };
  const fresh = openAt(1);
  refuse(fresh.g, fresh.h, 'countdown');
  assert.match(fresh.g.getState().status.en, /Molt after the start/);
  skipReady(fresh.g);
  assert.equal(fresh.g.getState().notice, null, 'the refusal note expires');
  refuse(fresh.g, fresh.h, 'short');
  drive(fresh.g, 'RRRRRRRRUUU');
  assert.equal(fresh.g.getState().snake.length, 4);
  assert.equal(fresh.g.getState().molt.state, 'short');
  assert.equal(fresh.g.getState().moltHinted, false);

  const long = openAt(7);
  skipReady(long.g);
  assert.ok(long.g.getState().snake.length >= MOLT.minLength);
  assert.equal(long.g.getState().score, 0);
  refuse(long.g, long.h, 'poor');
  assert.match(long.g.getState().status.zh, /蜕皮需150分/);

  const used = meadow(`${MEADOW_TWO_FRUIT}X`);
  refuse(used.g, used.h, 'used');
  assert.equal(used.g.getState().molt.count, 1);
  assert.equal(used.g.getState().score, 50, 'a second molt is never paid for or granted');
  drive(used.g, 'DDDLLLLLL');
  assert.equal(used.g.getState().notice, null);
  used.g.update(1 / 60, input([], ['KeyX']));
  assert.equal(used.g.getState().phase, 'playing');
  assert.equal(used.h.sounds.filter((n) => n === 'moltNo').length, 2, 'asking again later cues');
  assert.deepEqual(kinds, ['countdown', 'short', 'poor', 'used']);
});

test('Molt renews on the next level, is silent on the clear screen and fresh on a new game', () => {
  const { g, h } = meadow(`${MEADOW_TWO_FRUIT}X${MEADOW_REST}`);
  let s = g.getState();
  assert.ok(s.betweenGardens);
  assert.equal(s.husk, null);
  assert.equal(s.molt.state, 'closed');
  assert.match(s.status.en, /Molt renews/);
  const sounds = h.sounds.length,
    waiting = play(s);
  for (let n = 0; n < 40; n++) g.update(1 / 60, input(['KeyX'], ['KeyX']));
  assert.deepEqual(play(g.getState()), waiting);
  assert.equal(h.sounds.length, sounds);
  g.update(1 / 60, input([], ['Enter']));
  s = g.getState();
  assert.equal(s.level, 2);
  assert.equal(s.score, 450);
  assert.deepEqual(
    [s.molt.used, s.molt.count, s.molt.state, s.husk, s.notice],
    [false, 1, 'countdown', null, null],
  );
  skipReady(g);
  assert.equal(g.getState().molt.state, 'short');
  s = drive(g, 'RRRRRRUUX');
  assert.equal(s.eaten, 5);
  assert.equal(s.score, 400);
  assert.equal(s.snake.length, 3);
  assert.equal(s.molt.count, 2);
  assert.equal(s.husk.cells.length, 2);

  const again = createGame(h.env).getState();
  assert.deepEqual(
    [again.molt.used, again.molt.count, again.husk, again.notice, again.moltHinted],
    [false, 0, null, null, false],
  );
  const retry = openAt(1).g.getState();
  assert.equal(retry.molt.state, 'countdown');
  assert.equal(retry.score, 0);
});

test('a player who never molts gets the old game: same body, fruit and 600 points', () => {
  const script = MEADOW_TWO_FRUIT + MEADOW_REST;
  const plain = openAt(1),
    asking = openAt(1);
  asking.g.update(1 / 60, input([], ['KeyX']));
  plain.g.update(1 / 60, input());
  skipReady(plain.g);
  skipReady(asking.g);
  const a = drive(plain.g, script),
    b = drive(asking.g, script);
  assert.deepEqual(play(a), play(b));
  assert.equal(a.time, b.time);
  assert.equal(a.score, 4 * 100 + 200);
  assert.equal(a.snake.length, LEVELS[0].snake.length + 4);
  assert.equal(a.steps, script.length);
  assert.equal(a.molt.count, 0);
  assert.equal(a.husk, null);
  assert.deepEqual(a.puffs, []);
  assert.ok(!plain.h.sounds.some((n) => ['molt', 'moltNo', 'husk'].includes(n)));
  assert.equal(plain.h.sounds.filter((n) => n === 'coin').length, 3);
  assert.equal(plain.h.sounds.filter((n) => n === 'clear').length, 1);
});

test('a molted run is identical at 30, 60 and 120 Hz', () => {
  const scripts = [
    [1, `${MEADOW_TWO_FRUIT}XDL`],
    [1, `${MEADOW_TWO_FRUIT}XLLU`],
    [1, `${MEADOW_TWO_FRUIT}X${MEADOW_REST}`],
    [21, `${WARP_TWO_FRUIT}${WARP_ONTO_PAD}${WARP_COIL}XDDL`],
  ];
  for (const [level, script] of scripts) {
    const states = [30, 60, 120].map((hz) => {
      const { g, h } = openAt(level);
      skipReady(g, hz);
      const s = drive(g, script, hz);
      return { ...play(s), stageSteps: s.stageSteps, warps: s.warps, ends: h.ends.length };
    });
    assert.deepEqual(states[0], states[1], `level ${level} ${script} at 30 Hz`);
    assert.deepEqual(states[2], states[1], `level ${level} ${script} at 120 Hz`);
    assert.equal(states[1].molt.count, 1);
  }
});

test('on portal level 21 a husk split across a jump plugs the pad it lies on for three moves', () => {
  const lead = WARP_TWO_FRUIT + WARP_ONTO_PAD + WARP_COIL;
  const pad = LEVELS[20].portals[0];
  assert.deepEqual(
    [pad.a, pad.b],
    [
      { x: 4, y: 11 },
      { x: 19, y: 2 },
    ],
  );

  const kept = warpPads(lead);
  assert.equal(kept.g.getState().warps, 1);
  assert.deepEqual(kept.g.getState().snake.slice(-2), [pad.a, { x: 20, y: 2 }]);
  const passed = drive(kept.g, 'DL');
  assert.equal(passed.phase, 'playing');
  assert.equal(passed.warps, 2, 'unshed, the tail leaves the pad in time and the head warps');
  assert.deepEqual(passed.snake[0], pad.b);

  const shed = warpPads(`${lead}X`);
  const s = shed.g.getState();
  assert.equal(s.score, 50);
  assert.deepEqual(s.husk.cells, [pad.a, { x: 20, y: 2 }]);
  assert.equal(s.snake.length, 4);
  const plugged = drive(shed.g, 'DL');
  assert.equal(plugged.phase, 'lost');
  assert.deepEqual(plugged.crash, { ...pad.a, reason: 'husk' });
  assert.equal(plugged.warps, 1);
  assert.match(shed.h.ends[0].message, /^Level 21: The shed husk/);

  const patient = warpPads(`${lead}X`);
  const through = drive(patient.g, 'DDLU');
  assert.equal(through.phase, 'playing');
  assert.equal(through.husk, null);
  assert.equal(through.warps, 2, 'once the husk fades the pad works again');
  assert.deepEqual(through.snake[0], pad.b);
  assert.deepEqual(through.direction, { x: 0, y: -1 });
  assert.ok(patient.h.sounds.filter((n) => n === 'warp').length === 2);
});

test('a bot that molts as soon as it can still clears all 30 levels and pays for each molt', () => {
  let molts = 0;
  for (let level = 1; level <= LEVEL_COUNT; level++) {
    const { g, h } = openAt(level, { seed: level });
    let brakeAtMolt = null,
      husked = 0;
    const s = botLevel(g, level, makeBot({ molts: () => true }), {
      each: (now) => {
        if (now.husk) husked++;
        if (now.husk?.left === MOLT.huskMoves && brakeAtMolt === null) brakeAtMolt = now.brake;
        if (now.husk)
          assert.ok(
            !now.husk.cells.some((c) => c.x === now.food.x && c.y === now.food.y),
            'fruit never sits under the husk',
          );
      },
    });
    assert.ok(cleared(s, level), `level ${level} cleared (${s.phase} ${s.crash?.reason})`);
    const target = LEVELS[level - 1].target;
    assert.equal(s.stageFruit, target);
    assert.equal(s.molt.count, 1, `level ${level} molted`);
    assert.equal(s.score, target * 100 + 200 - MOLT.cost);
    assert.ok(s.snake.length < LEVELS[level - 1].snake.length + target);
    assert.ok(husked > 0 && brakeAtMolt !== null);
    assert.equal(s.husk, null);
    assert.equal(h.ends.length, level === LEVEL_COUNT ? 1 : 0);
    molts += s.molt.count;
  }
  assert.equal(molts, LEVEL_COUNT);
});

test('a shed tail no longer holds a gate open: gates ignore the husk', () => {
  for (const level of [5, 8, 29, 30]) {
    let seen = false;
    const { g } = openAt(level, { seed: level });
    const bot = makeBot({
      molts: (s) => {
        const shed = s.snake.slice(-s.molt.sheds);
        return s.gates.some(
          (gate) =>
            shed.some((p) => p.x === gate.x && p.y === gate.y) &&
            Math.floor(s.stageSteps / s.gatePeriod) % 2 !== gate.group,
        );
      },
    });
    const s = botLevel(g, level, bot, {
      each: (now) => {
        if (now.husk?.left !== MOLT.huskMoves) return;
        const gate = now.gates.find((q) => now.husk.cells.some((p) => p.x === q.x && p.y === q.y));
        if (!gate || Math.floor(now.stageSteps / now.gatePeriod) % 2 === gate.group) return;
        assert.equal(gate.open, false, `level ${level}: the gate under the husk shut`);
        seen = true;
      },
    });
    assert.ok(cleared(s, level), `level ${level} cleared (${s.phase} ${s.crash?.reason})`);
    assert.ok(seen, `level ${level} shed a tail that lay in a gate`);
  }
});

test('every cue of the voice is emitted by a reachable event', () => {
  const heard = new Set();
  const listen = (h) => h.sounds.forEach((n) => heard.add(n));
  const coil = meadow(`${MEADOW_TWO_FRUIT}XLLLU`);
  listen(coil.h);
  const refused = openAt(1);
  refused.g.update(1 / 60, input(['Space'], ['KeyX']));
  listen(refused.h);
  const crash = meadow(`${MEADOW_TWO_FRUIT}DLUR`);
  listen(crash.h);
  for (const level of [5, 21, 30]) {
    const { g, h } = openAt(level, { seed: 2 });
    botLevel(g, level, makeBot());
    listen(h);
  }
  for (const cue of [...OWN_CUES, 'coin', 'win', 'lose'])
    assert.ok(heard.has(cue), `${cue} was heard`);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `${name} is declared`);
  const turns = meadow(MEADOW_TWO_FRUIT).h.sounds;
  assert.equal(
    turns.filter((n) => n === 'turn').length,
    2,
    'one tick per turn, none when straight',
  );
  assert.equal(turns.filter((n) => n === 'focus').length, 0);
});

function textCanvas() {
  const ctx = mockContext(),
    drawn = [];
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    drawn.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  return { ctx, drawn };
}
const widthOf = (text, size) =>
  [...text].reduce(
    (sum, ch) => sum + (CJK.test(ch) || /[：，。！·（）]/.test(ch) ? size : size * 0.62),
    0,
  );
function spans(drawn) {
  return drawn
    .filter((d) => d.text.length > 1)
    .map((d) => {
      const w = widthOf(d.text, d.size),
        left = d.align === 'center' ? d.x - w / 2 : d.align === 'right' ? d.x - w : d.x;
      return { ...d, left, right: left + w };
    });
}

test('molt states, hints, husks and effects draw legibly in both languages', () => {
  const stages = {
    countdown: (lang) => {
      const game = openAt(1, { lang });
      game.g.update(1 / 60, input([], ['KeyX']));
      return game.g;
    },
    short: (lang) => {
      const game = openAt(1, { lang });
      skipReady(game.g);
      game.g.update(1 / 60, input([], ['KeyX']));
      return game.g;
    },
    poor: (lang) => {
      const game = openAt(30, { lang });
      skipReady(game.g);
      game.g.update(1 / 60, input([], ['KeyX']));
      return game.g;
    },
    hint: (lang) => meadow(MEADOW_TWO_FRUIT, { lang }).g,
    molt: (lang) => meadow(`${MEADOW_TWO_FRUIT}X`, { lang }).g,
    husk: (lang) => meadow(`${MEADOW_TWO_FRUIT}XLL`, { lang }).g,
    puffs: (lang) => meadow(`${MEADOW_TWO_FRUIT}XLLL`, { lang }).g,
    used: (lang) => {
      const game = meadow(`${MEADOW_TWO_FRUIT}XLLL`, { lang });
      game.g.update(1 / 60, input([], ['KeyX']));
      return game.g;
    },
    crashed: (lang) => meadow(`${MEADOW_TWO_FRUIT}XLLU`, { lang }).g,
    cleared: (lang) => meadow(`${MEADOW_TWO_FRUIT}X${MEADOW_REST}`, { lang }).g,
    portal: (lang) => warpPads(`${WARP_TWO_FRUIT}${WARP_ONTO_PAD}${WARP_COIL}X`, { lang }).g,
  };
  const expected = {
    countdown: ['MOLT: WAIT', '蜕皮：稍候', /Wait for the start/, /开始之后才能蜕皮/],
    short: ['MOLT: LEN 5+', '蜕皮需长度5', /Too short to molt/, /身体太短/],
    poor: ['MOLT: 150 PTS', '蜕皮需150分', /costs 150 points/, /蜕皮要花150分/],
    hint: ['X MOLT -150', 'X 蜕皮 -150', /X: MOLT sheds your tail third/, /按X蜕皮/],
    molt: ['HUSK SOLID 3', '蜕壳挡路 3', /husk blocks for 3 moves/, /蜕壳会挡路3步/],
    husk: ['HUSK SOLID 1', '蜕壳挡路 1', /husk blocks/, /蜕壳会挡路/],
    puffs: ['MOLT USED', '蜕皮已用', /husk blocks/, /蜕壳会挡路/],
    used: ['MOLT USED', '蜕皮已用', /Already molted/, /本关已经蜕过皮/],
    crashed: ['HUSK SOLID 1', '蜕壳挡路 1', null, null],
    cleared: ['MOLT RENEWS', '蜕皮将重置', null, null],
    portal: ['HUSK SOLID 3', '蜕壳挡路 3', /husk blocks/, /蜕壳会挡路/],
  };
  for (const [name, make] of Object.entries(stages))
    for (const lang of ['en', 'zh']) {
      const g = make(lang),
        zh = lang === 'zh',
        { ctx, drawn } = textCanvas(),
        [labelEn, labelZh, toastEn, toastZh] = expected[name];
      g.draw(ctx);
      g.draw(mockContext());
      const lines = spans(drawn),
        label = lines.find((d) => d.text === (zh ? labelZh : labelEn)),
        wanted = zh ? toastZh : toastEn,
        toast = wanted && lines.find((d) => wanted.test(d.text));
      assert.ok(label, `${lang} ${name}: header shows the molt state`);
      assert.ok(label.left >= 384 && label.right <= 470 && label.size >= 10);
      assert.equal(Boolean(toast), Boolean(wanted), `${lang} ${name}: toast`);
      for (const d of lines) {
        assert.ok(d.left >= 0 && d.right <= 480, `${lang} ${name}: "${d.text}" fits`);
        assert.ok(d.y >= 0 && d.y + d.size <= 320);
        if (zh) assert.doesNotMatch(d.text, /[A-Za-z]{5,}/);
        else assert.doesNotMatch(d.text, CJK);
      }
      if (!toast) continue;
      const s = g.getState(),
        box = noticeBox(s, toast.right - toast.left + 18),
        head = { x: s.snake[0].x * 20, y: 40 + s.snake[0].y * 20 };
      assert.ok(toast.size >= 11 && toast.left >= box.x && toast.right <= box.x + box.w);
      assert.ok(box.y >= 40 && box.y + box.h <= 320);
      assert.ok(head.y + 20 <= box.y || head.y >= box.y + box.h, 'the toast is off the head');
      if (s.ready > 0) {
        const panel = readyPanel(LEVELS[s.level - 1]);
        assert.ok(box.y + box.h <= panel.y || box.y >= panel.y + panel.h);
      }
    }
  for (const level of LEVELS) {
    const top = noticeBox({ ready: 1, level: level.n, snake: [{ x: 3, y: 2 }] }, 200),
      bottom = noticeBox({ ready: 1, level: level.n, snake: [{ x: 3, y: 12 }] }, 200),
      panel = readyPanel(level);
    for (const box of [top, bottom])
      assert.ok(box.y + box.h <= panel.y || box.y >= panel.y + panel.h, `level ${level.n}`);
  }
  const box = (head, food) => noticeBox({ ready: 0, level: 1, snake: [head], food }, 100).y;
  assert.equal(box({ x: 3, y: 2 }), 300);
  assert.equal(box({ x: 3, y: 12 }), 42);
  assert.equal(box({ x: 3, y: 2 }, { x: 9, y: 13 }), 42, 'the toast keeps off the fruit row');
  assert.equal(box({ x: 3, y: 0 }, { x: 9, y: 13 }), 300, 'but never sits on the head');
  assert.equal(box({ x: 3, y: 13 }, { x: 9, y: 0 }), 42);
});

test('the neon board draws every theme with hard shapes and no stroke across a jump', () => {
  for (const level of [1, 5, 12, 20, 22, 26, 30]) {
    const { g } = openAt(level, { seed: 4 });
    const bot = makeBot({ molts: () => true });
    const fills = new Set();
    let frames = 0;
    botLevel(g, level, bot, {
      seconds: 25,
      each: () => {
        if (frames++ % 20) return;
        const ctx = mockContext();
        let pen = null,
          alpha = 1;
        Object.defineProperty(ctx, 'globalAlpha', {
          get: () => alpha,
          set: (v) => {
            assert.ok(v > 0 && v <= 1);
            alpha = v;
          },
        });
        ctx.fillRect = (x, y, w, h) => {
          for (const v of [x, y, w, h]) assert.ok(Number.isFinite(v));
          fills.add(ctx.fillStyle);
        };
        ctx.moveTo = (x, y) => (pen = { x, y });
        ctx.lineTo = (x, y) => {
          assert.ok(pen && Math.hypot(pen.x - x, pen.y - y) <= 20.5);
          pen = { x, y };
        };
        g.draw(ctx);
        assert.equal(alpha, 1, 'alpha is restored after the husk');
      },
    });
    assert.ok(fills.size >= 14, `level ${level} uses a neon palette (${fills.size} fills)`);
    assert.ok(fills.has('#04050b'), 'the board is near-black');
  }
  const { ctx, drawn } = textCanvas();
  drawGame(ctx, openAt(1).g.getState(), harness().env, { cursor: 3, unlocked: 12 });
  assert.ok(drawn.some((d) => d.text === 'CHOOSE A LEVEL'));
});

test('long seeded runs with molting stay finite, bounded and end at most once', () => {
  for (const seed of [3, 11, 29, 47]) {
    const { g, h } = openAt(1 + (seed % 5) * 6, { seed });
    const bot = makeBot({ molts: () => true }),
      random = seeded(seed);
    const known = voiceSounds(meta.audio);
    let wobble = [];
    for (let n = 0; n < 60 * 150; n++) {
      const s = g.getState();
      if (s.phase !== 'playing') break;
      if (n % 90 === 0)
        wobble =
          random() < 0.18 ? [['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'][n % 4]] : [];
      const { held, pressed } = bot(s);
      g.update(
        1 / 60,
        input(held, [...pressed, ...(n % 90 === 0 ? wobble : []), ...(n % 7 ? [] : ['KeyX'])]),
      );
      if (n % 150 === 0) {
        finiteDeep(s);
        assert.ok(s.score >= 0 && s.queue.length <= 2 && s.celebration.length <= 4);
        assert.ok(s.puffs.length <= 12);
        assert.ok(!s.husk || (s.husk.cells.length <= 9 && s.husk.left >= 1 && s.husk.left <= 3));
        assert.ok(s.snake.length >= 2 && s.snake.length <= 40);
        assert.ok(s.molt.count <= s.level);
        JSON.parse(JSON.stringify(s));
        g.draw(mockContext());
      }
    }
    const end = g.getState();
    finiteDeep(end);
    assert.ok(h.ends.length <= 1);
    assert.equal(h.ends.length, end.phase === 'playing' ? 0 : 1);
    assert.ok(end.molt.count >= 1, `seed ${seed} molted`);
    for (const name of new Set(h.sounds)) assert.ok(known.includes(name), name);
    const perSecond = h.sounds.length / Math.max(1, end.time);
    assert.ok(perSecond < 5, `${perSecond.toFixed(1)} sounds a second`);
  }
});

test('blind idle, mashing and random play that also hammers X still clears nothing', () => {
  const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const policies = {
    idle: () => ({ held: [], pressed: ['KeyX'] }),
    mash: (random) => {
      const key = KEYS[Math.floor(random() * 4)];
      return { held: [key, 'Space', 'KeyX'], pressed: [key, 'Enter', 'KeyC', 'KeyX'] };
    },
    random: (random, n) =>
      n % 6 === 0
        ? { held: [], pressed: [KEYS[Math.floor(random() * 4)], 'KeyX'] }
        : { held: [], pressed: [] },
  };
  for (const [name, policy] of Object.entries(policies))
    for (let level = 3; level <= LEVEL_COUNT; level += 2) {
      let wins = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const { g } = openAt(level, { seed });
        const random = seeded(77 + seed);
        for (let n = 0; n < 60 * 40; n++) {
          const s = g.getState();
          if (s.phase !== 'playing' || cleared(s, level)) break;
          const { held, pressed } = policy(random, n);
          g.update(1 / 60, input(held, pressed));
        }
        wins += cleared(g.getState(), level) ? 1 : 0;
      }
      assert.ok(wins / 6 <= 0.25, `${name} with X won ${wins}/6 of level ${level}`);
    }
});
