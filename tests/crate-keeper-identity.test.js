import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, LEVELS, meta, solveLevel } from '../src/games/crate-keeper.js';
import { crateLayout } from '../src/games/crate-keeper-draw.js';
import { LEVEL_COUNT, PAR_PUSHES, roomScore } from '../src/games/crate-keeper-levels.js';
import {
  BLANK,
  MANIFESTS,
  SEAL_BASE,
  SEAL_PER_PUSH,
  STAMPS,
  sealBonus,
  strandedSquares,
} from '../src/games/crate-keeper-manifest.js';
import {
  DIRECTIONS,
  adjacent,
  deadSquares,
  moveState,
  parseLevel,
  reach,
  roomDone,
} from '../src/games/crate-keeper-solver.js';
import { voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const HZS = [30, 60, 120];
const LEVEL_IDS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const CHOICE_ROOMS = LEVEL_IDS.filter((n) => MANIFESTS[n - 1].choice);
const STEP = Object.fromEntries(DIRECTIONS.map(([key, dx, dy]) => [key, [dx, dy]]));
const OWN_CUES = ['stamp', 'misfile', 'seal', 'rubble', 'spoil', 'chalk'];
const CJK = /\p{Script=Han}/u;
const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;

function memoryStore(start = 1) {
  const store = {
    value: start,
    unlocked: () => store.value,
    unlock: (n) => {
      store.value = Math.max(store.value, n);
    },
  };
  return store;
}
function open(level, { lang = 'en', seed = 1, unlocked = level } = {}) {
  const h = harness({ lang, seed });
  h.env.progress = memoryStore(unlocked);
  const g = createGame(h.env);
  if (unlocked > 1) {
    for (let n = level; n < Math.min(unlocked, LEVEL_COUNT); n++)
      g.update(1 / 60, input([], ['ArrowLeft']));
    g.update(1 / 60, input([], ['Enter']));
  }
  assert.equal(g.getState().level, level);
  return { g, h };
}
function settle(g, hz = 120) {
  for (let n = 0; n < hz && g.getState().busy; n++) g.update(1 / hz, input());
  assert.equal(g.getState().busy, false);
}
function press(g, code, hz = 120) {
  g.update(1 / hz, input([], [code]));
  settle(g, hz);
}
function play(g, keys, hz = 120) {
  for (const code of keys) press(g, code, hz);
}
function tapCell(g, cell, hz = 120) {
  const s = g.getState(),
    { size, ox, oy } = crateLayout(s.w, s.h);
  g.update(
    1 / hz,
    input([], [], {
      x: ox + ((cell % s.w) + 0.5) * size,
      y: oy + (Math.floor(cell / s.w) + 0.5) * size,
      clicked: true,
    }),
  );
  settle(g, hz);
}

const searchCache = new Map();
function manifestSearch(level) {
  if (searchCache.has(level)) return searchCache.get(level);
  const { crates, docks } = MANIFESTS[level - 1],
    start = parseLevel(LEVELS[level - 1]),
    dockOf = Object.fromEntries(start.goals.map((g, i) => [g, docks[i]])),
    dead = new Set(deadSquares(start)),
    keysOf = (node) => (node.parent ? [...keysOf(node.parent), ...node.segment] : []),
    queue = [
      {
        state: start,
        stamps: Object.fromEntries(start.crates.map((c, i) => [c, crates[i]])),
        parent: null,
        segment: [],
        pushes: 0,
      },
    ],
    seen = new Set(),
    result = { sorted: null, unsorted: null, nodes: 0 };
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head],
      { state, stamps } = node;
    if (state.crates.some((c) => dead.has(c))) continue;
    const paths = reach(state),
      signature = `${state.crates.map((c) => c + stamps[c])}|${state.pits}|${Math.min(...paths.keys())}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.nodes++;
    if (roomDone(state)) {
      const kind = state.goals.every((g) => stamps[g] === dockOf[g]) ? 'sorted' : 'unsorted';
      result[kind] ??= { pushes: node.pushes, path: keysOf(node) };
      if (result.sorted && result.unsorted) break;
    }
    for (const crate of state.crates)
      for (const [key, dx, dy] of DIRECTIONS) {
        const behind = adjacent(state, crate, -dx, -dy);
        if (!paths.has(behind)) continue;
        const next = moveState({ ...state, player: behind }, dx, dy);
        if (next.player !== crate) continue;
        const to = adjacent(state, crate, dx, dy),
          { [crate]: stamp, ...rest } = stamps;
        queue.push({
          state: next,
          stamps: next.crates.includes(to) ? { ...rest, [to]: stamp } : rest,
          parent: node,
          segment: [...paths.get(behind), key],
          pushes: node.pushes + 1,
        });
      }
  }
  searchCache.set(level, result);
  return result;
}
const sortedRoute = (level) => manifestSearch(level).sorted.path;
const countOf = (list) =>
  Object.fromEntries([...STAMPS, BLANK].map((s) => [s, list.filter((x) => x === s).length]));

test('Crate Keeper declares the Manifest signature and a square voice at pitch 0.6', () => {
  assert.deepEqual(meta.signature.name, { en: 'Manifest', zh: '货单' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.doesNotMatch(en, CJK);
  assert.match(zh, CJK);
  assert.match(en, /stamp/);
  assert.match(en, /bonus/);
  assert.match(en, /extra pushes/);
  assert.match(en, /wrong dock or pit/);
  assert.match(zh, /印记/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 0.6);
  for (const cue of [...OWN_CUES, 'coin', 'move', 'hit', 'win'])
    assert.ok(Array.isArray(meta.audio.cues[cue]), cue);
  assert.match(meta.description.en, /stamps/);
  assert.match(meta.description.en, /manifest/);
  assert.match(meta.description.zh, /印记/);
  assert.match(meta.description.zh, /货单/);
  assert.equal(meta.touchControls.length, 9);
  for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])
    assert.ok(meta.touchControls.some((control) => control.code === code));
  for (const control of meta.touchControls) assert.match(control.code, TOUCH_CODE);
});

test('Crate Keeper manifest data gives every room stamps that balance, with one blank crate per pit', () => {
  assert.equal(MANIFESTS.length, LEVEL_COUNT);
  assert.ok(Object.isFrozen(MANIFESTS) && Object.isFrozen(MANIFESTS[0].crates));
  const used = new Set();
  LEVEL_IDS.forEach((level) => {
    const s = parseLevel(LEVELS[level - 1]),
      m = MANIFESTS[level - 1],
      label = `room ${level}`;
    assert.equal(m.crates.length, s.crates.length, label);
    assert.equal(m.docks.length, s.goals.length, label);
    assert.ok(
      m.docks.every((d) => STAMPS.includes(d)),
      label,
    );
    assert.ok(
      m.crates.every((c) => c === BLANK || STAMPS.includes(c)),
      label,
    );
    assert.equal(countOf(m.crates)[BLANK], s.pits.length, label);
    for (const stamp of STAMPS) assert.equal(countOf(m.crates)[stamp], countOf(m.docks)[stamp]);
    assert.ok(m.pushes >= PAR_PUSHES[level - 1], label);
    m.docks.forEach((d) => used.add(d));
  });
  assert.deepEqual([...used].sort(), [...STAMPS].sort());
  assert.equal(MANIFESTS[0].choice, false);
  assert.ok(CHOICE_ROOMS.length >= 18, `${CHOICE_ROOMS.length} rooms offer the choice`);
  assert.ok(CHOICE_ROOMS.some((n) => n <= 5));
  assert.ok(CHOICE_ROOMS.filter((n) => n > 20).length >= 8);
});

test('Crate Keeper every room has a fully sorted solution at the stored push count, and the seal pays only where a room can be finished unsorted', (t) => {
  let nodes = 0;
  for (const level of LEVEL_IDS) {
    const m = MANIFESTS[level - 1],
      par = PAR_PUSHES[level - 1],
      found = manifestSearch(level),
      label = `room ${level}`;
    nodes += found.nodes;
    assert.ok(found.sorted, `${label} can be fully sorted`);
    assert.equal(found.sorted.pushes, m.pushes, `${label} sorted push count`);
    assert.equal(Boolean(found.unsorted), m.choice, `${label} choice`);
    if (found.unsorted) assert.equal(found.unsorted.pushes, par, `${label} unsorted win at par`);
    assert.equal(sealBonus(level), m.choice ? SEAL_BASE + SEAL_PER_PUSH * (m.pushes - par) : 0);
    assert.equal(sealBonus(level) > 0, m.choice, label);
  }
  assert.equal(sealBonus(1), 0);
  assert.ok(CHOICE_ROOMS.filter((n) => MANIFESTS[n - 1].pushes > PAR_PUSHES[n - 1]).length >= 14);
  t.diagnostic(`stamped search visited ${nodes} states`);
});

test('Crate Keeper the sorted route seals every room through the game, costs its pushes and banks the bonus once', () => {
  for (const level of LEVEL_IDS) {
    const { g, h } = open(level),
      m = MANIFESTS[level - 1],
      label = `room ${level}`;
    play(g, sortedRoute(level));
    const s = g.getState();
    assert.equal(s.solved, true, label);
    assert.equal(s.pushes, m.pushes, label);
    assert.deepEqual(
      { sorted: s.manifest.sorted, total: s.manifest.total, sealed: s.manifest.sealed },
      { sorted: s.goals.length, total: s.goals.length, sealed: true },
      label,
    );
    assert.equal(s.manifest.bonus, sealBonus(level), label);
    assert.ok(
      s.sunkStamps.every((stamp) => stamp === BLANK),
      label,
    );
    assert.equal(h.sounds.at(-1), 'seal', label);
    assert.equal(s.score, 0, label);
    press(g, 'Enter');
    const after = g.getState();
    assert.equal(after.score, roomScore(level, s.moves) + sealBonus(level), label);
    if (m.choice)
      assert.ok(
        after.score > roomScore(level, solveLevel(LEVELS[level - 1]).length),
        `${label}: a clean sorted run outscores the par route`,
      );
    assert.equal(after.sealBonus, sealBonus(level), label);
    assert.deepEqual(after.sealedRooms, [level], label);
    assert.equal(after.level === level + 1 || after.phase === 'won', true, label);
    assert.equal(h.ends.length, level === LEVEL_COUNT ? 1 : 0, label);
  }
});

test('Crate Keeper the push-optimal route never seals a room that offers the choice', () => {
  for (const level of CHOICE_ROOMS) {
    const { g, h } = open(level);
    play(g, solveLevel(LEVELS[level - 1]));
    const s = g.getState();
    assert.equal(s.solved, true, `room ${level}`);
    assert.equal(s.pushes, PAR_PUSHES[level - 1]);
    assert.ok(s.manifest.sorted < s.manifest.total, `room ${level} sorted ${s.manifest.sorted}`);
    assert.equal(s.manifest.sealed, false);
    assert.ok(!h.sounds.includes('seal'));
    assert.match(s.status.en, /No seal/);
    assert.match(s.status.zh, /未盖章/);
    press(g, 'Enter');
    assert.equal(g.getState().score, roomScore(level, s.moves));
    assert.equal(g.getState().seals, 0);
    assert.equal(g.getState().sealBonus, 0);
  }
});

test('Crate Keeper room 1 teaches the manifest by key, WASD and tap, and still scores exactly 640', () => {
  const routes = [
    (g) => press(g, 'ArrowRight'),
    (g) => press(g, 'KeyD'),
    (g) => tapCell(g, g.getState().player + 1),
  ];
  for (const route of routes) {
    const { g, h } = open(1),
      before = g.getState();
    assert.deepEqual(before.crateStamps, ['peak']);
    assert.deepEqual(before.dockStamps, ['peak']);
    assert.deepEqual(before.manifest, {
      sorted: 0,
      total: 1,
      missorted: [],
      stranded: [],
      spoiled: false,
      open: true,
      sealed: false,
      pushes: 1,
      choice: false,
      bonus: 0,
    });
    assert.match(before.status.en, /Manifest 0\/1 sorted/);
    assert.match(before.status.zh, /货单对号 0\/1/);
    route(g);
    const s = g.getState();
    assert.equal(s.manifest.sorted, 1);
    assert.equal(s.manifest.sealed, true);
    assert.equal(s.notice, 'seal');
    assert.deepEqual(h.sounds, ['coin', 'seal']);
    assert.match(s.status.en, /Manifest 1\/1 sorted · Complete\. Manifest sealed\./);
    assert.match(s.status.zh, /货单已盖章/);
    assert.equal(s.score, 0);
    press(g, 'Enter');
    const next = g.getState();
    assert.equal(next.level, 2);
    assert.equal(next.score, 640);
    assert.equal(next.seals, 1);
    assert.equal(next.sealBonus, 0);
    assert.equal(next.notice, null);
    assert.deepEqual(next.crateStamps, ['bars']);
  }
});

test('Crate Keeper a tap on a far tile only walks: no crate moves and the manifest is untouched', () => {
  for (const level of [5, 16, 30]) {
    const { g, h } = open(level),
      before = g.getState(),
      [target, path] = [...reach(before)].sort((a, b) => b[1].length - a[1].length)[0];
    assert.ok(path.length >= 2, `room ${level}`);
    tapCell(g, target);
    for (let n = 0; n < 1200 && (g.getState().busy || g.getState().routeLength); n++)
      g.update(1 / 120, input());
    const after = g.getState();
    assert.equal(after.player, target);
    assert.equal(after.pushes, 0);
    assert.deepEqual(after.crates, before.crates);
    assert.deepEqual(after.crateStamps, before.crateStamps);
    assert.deepEqual(after.manifest, before.manifest);
    assert.ok(h.sounds.every((name) => name === 'move'));
  }
});

test('Crate Keeper room 5 is a real trade: par mis-sorts both docks, sorting costs four more pushes and pays 420', () => {
  const par = open(5),
    sorted = open(5);
  play(par.g, solveLevel(LEVELS[4]));
  play(sorted.g, sortedRoute(5));
  const p = par.g.getState(),
    s = sorted.g.getState();
  assert.equal(p.pushes, 9);
  assert.equal(s.pushes, 13);
  assert.ok(s.moves > p.moves);
  assert.deepEqual(
    [p.manifest.sorted, p.manifest.missorted.length, p.manifest.sealed],
    [0, 2, false],
  );
  assert.deepEqual(
    [s.manifest.sorted, s.manifest.missorted.length, s.manifest.sealed],
    [2, 0, true],
  );
  const parCues = par.h.sounds.filter((n) => OWN_CUES.includes(n));
  assert.ok(parCues.length >= 2 && parCues.every((n) => n === 'misfile'), parCues.join());
  const sortedCues = sorted.h.sounds.filter((n) => OWN_CUES.includes(n));
  assert.equal(sortedCues.at(-1), 'seal');
  assert.equal(sortedCues.filter((n) => n === 'seal').length, 1);
  assert.ok(sortedCues.includes('stamp'), sortedCues.join());
  assert.equal(p.manifest.bonus, 420);
  press(par.g, 'Enter');
  press(sorted.g, 'Enter');
  assert.equal(par.g.getState().score, roomScore(5, p.moves));
  assert.equal(sorted.g.getState().score, roomScore(5, s.moves) + 420);
  assert.ok(roomScore(5, s.moves) <= roomScore(5, p.moves));
  assert.equal(par.g.getState().seals, 0);
  assert.equal(sorted.g.getState().seals, 1);
});

test('Crate Keeper the seal cannot be farmed by undo, by shuffling a sorted crate or by replaying the room', () => {
  const { g, h } = open(5, { unlocked: 6 }),
    route = sortedRoute(5);
  play(g, route);
  for (let n = 0; n < 6; n++) {
    press(g, 'KeyZ');
    assert.equal(g.getState().manifest.sealed, false);
    assert.equal(g.getState().notice, null);
    press(g, route.at(-1));
    assert.equal(g.getState().manifest.sealed, true);
    assert.equal(g.getState().score, 0);
    assert.equal(g.getState().seals, 0);
  }
  assert.equal(h.sounds.filter((n) => n === 'seal').length, 7);
  const moves = g.getState().moves;
  press(g, 'Enter');
  press(g, 'Enter');
  assert.equal(g.getState().level, 6);
  assert.equal(g.getState().score, roomScore(5, moves) + 420);
  press(g, 'KeyM');
  g.update(1 / 60, input([], ['ArrowLeft']));
  g.update(1 / 60, input([], ['Enter']));
  assert.equal(g.getState().level, 5);
  assert.equal(g.getState().manifest.bonus, 0);
  play(g, route);
  assert.equal(g.getState().manifest.sealed, true);
  assert.doesNotMatch(g.getState().status.en, /\+420/);
  press(g, 'Enter');
  const again = g.getState();
  assert.equal(again.score, 2 * roomScore(5, moves) + 420);
  assert.equal(again.sealBonus, 420);
  assert.deepEqual(again.sealedRooms, [5]);
});

test('Crate Keeper undo, reset and a new instance restore every stamp and the sorted count', () => {
  for (const level of [9, 16, 28]) {
    const { g } = open(level),
      route = sortedRoute(level),
      view = () => {
        const s = g.getState();
        return JSON.stringify([s.player, s.crates, s.crateStamps, s.sunkStamps, s.manifest]);
      },
      trail = [view()];
    for (const code of route) {
      press(g, code);
      trail.push(view());
    }
    assert.equal(g.getState().manifest.sealed, true);
    for (let n = route.length - 1; n >= 0; n--) {
      press(g, 'KeyZ');
      assert.equal(view(), trail[n], `room ${level} undo to step ${n}`);
    }
    assert.equal(g.getState().undoCount, 0);
    const half = Math.floor(route.length / 2);
    play(g, route.slice(0, half));
    press(g, 'KeyX');
    assert.equal(view(), trail[0], `room ${level} reset`);
    press(g, 'KeyZ');
    assert.equal(view(), trail[half], `room ${level} undo of the reset`);
    play(g, route.slice(half));
    assert.equal(g.getState().manifest.sealed, true);
    press(g, 'KeyX');
    press(g, 'KeyZ');
    assert.equal(g.getState().solved, true);
    assert.equal(g.getState().manifest.sealed, true);
    const fresh = open(level).g.getState();
    assert.equal(
      JSON.stringify([
        fresh.player,
        fresh.crates,
        fresh.crateStamps,
        fresh.sunkStamps,
        fresh.manifest,
      ]),
      trail[0],
    );
    assert.equal(fresh.seals, 0);
    assert.equal(fresh.dust, 0);
  }
});

test('Crate Keeper a player who ignores the stamps scores exactly the old move-based total over all thirty rooms', () => {
  const h = harness(),
    g = createGame(h.env);
  let expected = 0;
  for (const level of LEVEL_IDS) {
    assert.equal(g.getState().level, level);
    play(g, solveLevel(g.getState()), 60);
    expected += roomScore(level, g.getState().moves);
    press(g, 'Enter', 60);
    assert.equal(g.getState().score, expected, `room ${level}`);
  }
  const end = g.getState(),
    forced = LEVEL_IDS.filter((n) => !MANIFESTS[n - 1].choice);
  assert.equal(end.phase, 'won');
  assert.equal(end.sealBonus, 0);
  assert.deepEqual(end.sealedRooms, forced);
  assert.equal(h.ends.length, 1);
  assert.equal(h.ends[0].score, expected);
  assert.match(h.ends[0].message, new RegExp(`Manifest seals: ${forced.length} of 30`));
  assert.ok(h.sounds.every((name) => voiceSounds(meta.audio).includes(name)));
});

test('Crate Keeper a sorted run and a par run end identically at 30, 60 and 120 Hz', () => {
  for (const level of [5, 23]) {
    const finals = HZS.map((hz) => {
      const out = [];
      for (const route of [sortedRoute(level), solveLevel(LEVELS[level - 1])]) {
        const { g } = open(level);
        play(g, route, hz);
        const s = g.getState();
        press(g, 'Enter', hz);
        const e = g.getState();
        out.push([s.player, s.crates, s.crateStamps, s.sunkStamps, s.moves, s.pushes]);
        out.push([s.manifest, e.score, e.seals, e.sealBonus, e.level]);
      }
      return JSON.stringify(out);
    });
    assert.equal(new Set(finals).size, 1, finals.join(' | '));
  }
});

test('Crate Keeper pits and the manifest: a blank crate fills a pit for free, a stamped crate in a pit spoils the seal until undone', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = open(21, { lang }),
      start = g.getState();
    assert.deepEqual(start.crateStamps, [BLANK, 'ring']);
    assert.deepEqual(start.dockStamps, ['ring']);
    assert.match(start.status.en, /blank crates fill pits/);
    assert.match(start.status.zh, /无印箱填坑/);
    const drawn = [],
      ctx = mockContext();
    ctx.fillText = (t) => drawn.push(String(t));
    g.draw(ctx);
    assert.ok(
      drawn.some((t) => (lang === 'en' ? /Blank crates fill pits/ : /无印箱填坑/).test(t)),
      drawn.join(' / '),
    );
    play(g, solveLevel(LEVELS[20]));
    const spoiled = g.getState();
    assert.equal(spoiled.solved, true);
    assert.deepEqual(spoiled.sunkStamps, ['ring']);
    assert.deepEqual(spoiled.crateStamps, [BLANK]);
    assert.equal(spoiled.manifest.spoiled, true);
    assert.equal(spoiled.manifest.open, false);
    assert.equal(spoiled.manifest.sealed, false);
    assert.equal(spoiled.manifest.sorted, 0);
    assert.ok(h.sounds.includes('spoil'));
    assert.ok(!h.sounds.includes('seal'));
    g.draw(ctx);
    while (g.getState().pits.length === 0) press(g, 'KeyZ');
    const lifted = g.getState();
    assert.equal(lifted.manifest.spoiled, false);
    assert.equal(lifted.manifest.open, true);
    assert.deepEqual(lifted.sunkStamps, []);
    assert.deepEqual([...lifted.crateStamps].sort(), [BLANK, 'ring']);
  }
  const { g, h } = open(21);
  let sawSpoilText = false;
  for (const code of sortedRoute(21)) {
    press(g, code);
    if (g.getState().notice !== 'rubble') continue;
    assert.equal(g.getState().manifest.open, true);
    assert.equal(g.getState().manifest.spoiled, false);
    const drawn = [],
      ctx = mockContext();
    ctx.fillText = (t) => drawn.push(String(t));
    g.draw(ctx);
    assert.ok(drawn.some((t) => /MANIFEST INTACT/.test(t)));
  }
  const sealed = g.getState();
  assert.deepEqual(
    h.sounds.filter((name) => OWN_CUES.includes(name)),
    ['rubble', 'seal'],
  );
  assert.deepEqual(sealed.sunkStamps, [BLANK]);
  assert.equal(sealed.manifest.sealed, true);
  assert.equal(sealed.pushes, PAR_PUSHES[20]);
  assert.equal(sealed.manifest.bonus, SEAL_BASE);
  const half = open(24),
    route = solveLevel(LEVELS[23]);
  for (const code of route) {
    press(half.g, code);
    const s = half.g.getState();
    if (s.manifest.spoiled && !s.solved) {
      sawSpoilText = /fell in a pit/.test(s.status.en) && /掉进了地坑/.test(s.status.zh);
      half.g.draw(mockContext());
      break;
    }
  }
  assert.equal(sawSpoilText, true);
  const finale = open(30);
  play(finale.g, sortedRoute(30));
  assert.deepEqual(finale.g.getState().sunkStamps, [BLANK, BLANK]);
  assert.equal(finale.g.getState().manifest.sealed, true);
  assert.ok(finale.h.sounds.includes('rubble'));
});

function strandingKeys(level, depth) {
  const start = parseLevel(LEVELS[level - 1]),
    { crates } = MANIFESTS[level - 1],
    off = strandedSquares(start, level),
    dead = deadSquares(start);
  let frontier = [
    {
      state: start,
      stamps: Object.fromEntries(start.crates.map((c, i) => [c, crates[i]])),
      keys: [],
    },
  ];
  for (let d = 0; d < depth; d++) {
    const next = [];
    for (const node of frontier)
      for (const [key, dx, dy] of DIRECTIONS) {
        const moved = moveState(node.state, dx, dy);
        if (moved === node.state) continue;
        const from = node.state.crates.find((c) => !moved.crates.includes(c)),
          to = moved.crates.find((c) => !node.state.crates.includes(c));
        let stamps = node.stamps;
        if (from !== undefined) {
          if (to === undefined) continue;
          const { [from]: stamp, ...rest } = stamps;
          stamps = { ...rest, [to]: stamp };
          if (dead.includes(to)) continue;
          if (stamp !== BLANK && off[stamp].includes(to))
            return { keys: [...node.keys, key], crate: to };
        }
        next.push({ state: moved, stamps, keys: [...node.keys, key] });
      }
    frontier = next;
  }
  return null;
}

test('Crate Keeper a crate pushed where it can no longer reach its stamp is marked, closes the seal and undo reopens it', () => {
  let found = null,
    level = 4;
  for (; level <= LEVEL_COUNT && !found; level++) found = strandingKeys(level, 7);
  level--;
  assert.ok(found, 'some room strands a stamped crate within seven steps');
  for (const lang of ['en', 'zh']) {
    const { g, h } = open(level, { lang });
    play(g, found.keys);
    const s = g.getState();
    assert.deepEqual(s.manifest.stranded, [found.crate]);
    assert.equal(s.notice, 'astray');
    assert.equal(h.sounds.at(-1), 'misfile');
    assert.equal(h.sounds.filter((name) => name === 'misfile').length, 1);
    assert.equal(s.manifest.open, false);
    assert.equal(s.deadlocked, false);
    assert.equal(s.manifest.spoiled, false);
    assert.match(s.status.en, /can no longer reach its stamp/);
    assert.match(s.status.zh, /到不了同印记的货位/);
    const drawn = [],
      ctx = mockContext();
    ctx.fillText = (t) => drawn.push(String(t));
    g.draw(ctx);
    assert.ok(drawn.includes('?'));
    assert.ok(drawn.some((t) => (lang === 'en' ? /NO SEAL/ : /盖不了章/).test(t)));
    press(g, 'KeyZ');
    assert.deepEqual(g.getState().manifest.stranded, []);
    assert.equal(g.getState().manifest.open, true);
  }
});

test('Crate Keeper the hint keeps its push-optimal step and says when that step ignores the stamps', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = open(5, { lang });
    g.update(1 / 120, input([], ['KeyH']));
    const s = g.getState();
    assert.equal(s.hintCode, solveLevel(LEVELS[4])[0]);
    assert.match(
      s.hint,
      lang === 'en' ? /^NEXT: .* · fastest clear, ignores stamps$/ : /不看印记$/,
    );
    assert.deepEqual(h.sounds, ['chalk']);
    assert.equal(s.moves, 0);
    const plain = open(1, { lang }).g;
    plain.update(1 / 120, input([], ['KeyH']));
    assert.doesNotMatch(plain.getState().hint, /stamps|印记/);
  }
});

test('Crate Keeper every cue of its own is emitted by a reachable event and nothing unknown is played', () => {
  const heard = new Set(),
    listen = (h) => h.sounds.forEach((name) => heard.add(name));
  const a = open(5);
  press(a.g, 'KeyH');
  play(a.g, solveLevel(LEVELS[4]));
  listen(a.h);
  const b = open(5);
  play(b.g, sortedRoute(5));
  press(b.g, 'Enter');
  listen(b.h);
  const c = open(21);
  play(c.g, solveLevel(LEVELS[20]));
  listen(c.h);
  const d = open(30);
  play(d.g, sortedRoute(30));
  listen(d.h);
  const e = open(1);
  press(e.g, 'ArrowLeft');
  press(e.g, 'ArrowLeft');
  press(e.g, 'ArrowLeft');
  listen(e.h);
  for (const cue of [...OWN_CUES, 'coin', 'move', 'hit', 'win']) assert.ok(heard.has(cue), cue);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), name);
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
  [...text].reduce((sum, ch) => sum + (/[^\x00-\x7f]/.test(ch) ? size : size * 0.62), 0);
function assertScreen(drawn, lang, label) {
  assert.ok(drawn.length > 0, label);
  for (const { text, x, y, size, align } of drawn) {
    assert.ok(size >= 11, `${label}: "${text}" is ${size}px`);
    if (text.length === 1) continue;
    const w = widthOf(text, size),
      left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    assert.ok(left >= 0 && left + w <= 480, `${label}: "${text}" spans ${left}..${left + w}`);
    assert.ok(y >= 0 && y + size <= 320, `${label}: "${text}" at y ${y}`);
    assert.ok(!/undefined|NaN|\[object/.test(text), `${label}: "${text}"`);
    if (lang === 'en') assert.doesNotMatch(text, CJK, `${label}: "${text}"`);
    else assert.doesNotMatch(text, /[A-Za-z]{3,}/, `${label}: "${text}"`);
  }
}

test('Crate Keeper the manifest panel, prompts, stamp effects and seal draw and fit in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const word = (en, zh) => (lang === 'en' ? en : zh);
    for (const level of LEVEL_IDS) {
      const { g } = open(level, { lang }),
        { ctx, drawn } = textCanvas(),
        m = MANIFESTS[level - 1],
        label = `${lang} room ${level}`;
      g.draw(ctx);
      assertScreen(drawn, lang, label);
      assert.ok(
        drawn.some((d) => d.text === word('MANIFEST', '货单')),
        label,
      );
      assert.ok(
        drawn.some(
          (d) =>
            d.text ===
            `${word('SORTED', '对号')} ${g.getState().manifest.sorted}/${m.docks.length}`,
        ),
        label,
      );
      assert.equal(
        drawn.some((d) => d.text === `+${sealBonus(level)}`),
        m.choice,
        label,
      );
      assert.ok(
        drawn.some((d) => d.text === word('SEALS', '盖章')),
        label,
      );
      assert.equal(
        drawn.some((d) => d.text.includes(`${m.pushes} ${word('pushes', '推')}`)),
        m.pushes > PAR_PUSHES[level - 1],
        label,
      );
      play(g, sortedRoute(level));
      drawn.length = 0;
      g.draw(ctx);
      assertScreen(drawn, lang, `${label} sealed`);
      assert.ok(
        drawn.some((d) => d.text.includes(word('MANIFEST SEALED', '货单'))),
        label,
      );
    }
    for (const level of [1, 5, 16, 21, 24, 30]) {
      const { g } = open(level, { lang }),
        { ctx, drawn } = textCanvas();
      for (const code of sortedRoute(level)) {
        g.update(1 / 60, input([], [code]));
        g.draw(ctx);
        assert.ok(g.getState().dust <= 24);
        settle(g, 60);
        g.draw(ctx);
        for (let n = 0; n < 4; n++) g.update(1 / 60, input());
        g.draw(ctx);
      }
      assertScreen(drawn, lang, `${lang} room ${level} sorted route`);
      assert.equal(
        drawn.some((d) => d.text.includes(word('STAMP MATCHES', '印记对上'))),
        MANIFESTS[level - 1].docks.length > 1,
        `${lang} room ${level}`,
      );
    }
    const par = open(5, { lang }),
      { ctx, drawn } = textCanvas();
    for (const code of solveLevel(LEVELS[4])) {
      press(par.g, code);
      par.g.draw(ctx);
    }
    assertScreen(drawn, lang, `${lang} par route`);
    assert.ok(drawn.some((d) => d.text.includes(word('WRONG STAMP', '印记不符'))));
    assert.ok(drawn.some((d) => d.text.includes(word('NO SEAL', '未盖章'))));
    assert.ok(drawn.some((d) => d.text.includes(word('COMPLETE', '已完成'))));
    const seal = open(5, { lang, unlocked: 6 }),
      menu = textCanvas();
    play(seal.g, sortedRoute(5));
    press(seal.g, 'Enter');
    press(seal.g, 'KeyM');
    seal.g.draw(menu.ctx);
    assertScreen(menu.drawn, lang, `${lang} select`);
    const rects = [],
      plain = mockContext();
    plain.fillRect = (...a) => rects.push(a);
    seal.g.draw(plain);
    const before = rects.length;
    rects.length = 0;
    const none = open(5, { lang, unlocked: 6 }).g;
    press(none, 'KeyM');
    assert.ok(none.getState().menu);
    none.draw(plain);
    assert.ok(before > rects.length, 'a sealed room is marked on the select');
  }
});

test('Crate Keeper effects stop with the run: the final frame draws no dust and no stamp flash', () => {
  const { g, h } = open(30);
  play(g, sortedRoute(30));
  g.update(1 / 120, input([], ['Enter']));
  const end = g.getState();
  assert.equal(end.phase, 'won');
  assert.equal(end.dust, 0);
  assert.equal(end.notice, null);
  assert.equal(h.ends.length, 1);
  assert.match(h.ends[0].message, /Manifest seals: 1 of 30/);
  assert.equal(h.ends[0].score, end.score);
  const frozen = structuredClone(end);
  g.draw(mockContext());
  for (const dt of [1 / 60, 1]) g.update(dt, input(['ArrowLeft'], ['ArrowLeft', 'KeyZ', 'Enter']));
  assert.deepEqual(g.getState(), frozen);
});

function randomFrame(random, g) {
  const keys = [
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyZ',
      'KeyX',
      'KeyH',
      'KeyM',
      'Enter',
    ],
    roll = random();
  if (roll < 0.5) return input();
  if (roll < 0.9) return input([], [keys[Math.floor(random() * 8)]]);
  if (roll < 0.902) return input([], ['KeyH']);
  if (roll < 0.96) return input([], [['KeyZ', 'KeyX', 'KeyM', 'Enter'][Math.floor(random() * 4)]]);
  const s = g.getState(),
    cell = Math.floor(random() * s.w * s.h),
    { size, ox, oy } = crateLayout(s.w, s.h);
  return input([], [], {
    x: ox + ((cell % s.w) + 0.5) * size,
    y: oy + (Math.floor(cell / s.w) + 0.5) * size,
    clicked: true,
  });
}

test('Crate Keeper long seeded random play keeps every stamp accounted for, state finite and effects bounded', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const level = [1, 5, 16, 21, 25, 30][seed - 1],
      { g, h } = open(level, { seed, unlocked: 30 }),
      random = seeded(seed * 104729),
      ctx = mockContext();
    for (let frame = 0; frame < 6000; frame++) {
      g.update(1 / 60, randomFrame(random, g));
      if (frame % 50) continue;
      const s = g.getState(),
        m = MANIFESTS[s.level - 1];
      assert.doesNotThrow(() => JSON.stringify(s));
      assert.equal(s.crateStamps.length, s.crates.length);
      assert.equal(s.sunkStamps.length, s.filled.length);
      assert.deepEqual(countOf([...s.crateStamps, ...s.sunkStamps]), countOf(m.crates));
      assert.deepEqual(s.dockStamps, m.docks);
      assert.ok(s.manifest.sorted >= 0 && s.manifest.sorted <= s.manifest.total);
      assert.ok(s.dust >= 0 && s.dust <= 24);
      assert.ok(
        [s.score, s.sealBonus, s.seals, s.moves, s.pushes, s.time, s.manifest.bonus].every(
          Number.isFinite,
        ),
      );
      assert.ok(s.sealBonus <= LEVEL_IDS.reduce((sum, n) => sum + sealBonus(n), 0));
      assert.equal(new Set(s.sealedRooms).size, s.sealedRooms.length);
      g.draw(ctx);
    }
    assert.ok(h.ends.length <= 1);
    const known = voiceSounds(meta.audio);
    assert.ok(h.sounds.every((name) => known.includes(name)));
  }
});

test('Crate Keeper blind random pushing almost never seals a room that offers the choice', (t) => {
  const seeds = Array.from({ length: 12 }, (_, i) => i + 1),
    keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyZ', 'KeyX', 'Enter'];
  let sealed = 0,
    runs = 0;
  for (const level of CHOICE_ROOMS)
    for (const seed of seeds) {
      const { g } = open(level, { seed }),
        random = seeded(seed * 7919 + level);
      for (let frame = 0; frame < 20 * 30; frame++) {
        const code = keys[Math.floor(random() * keys.length)];
        g.update(1 / 30, input([], frame % 3 === 0 ? [code] : []));
      }
      runs++;
      if (g.getState().sealBonus > 0) sealed++;
    }
  t.diagnostic(`${sealed} of ${runs} blind runs banked a seal bonus`);
  assert.ok(sealed / runs <= 0.05, `${sealed} of ${runs}`);
});
