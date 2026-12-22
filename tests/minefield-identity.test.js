import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/minefield.js';
import { CORE_CHARGES, LEVEL_COUNT, planOf } from '../src/games/minefield-levels.js';
import { certifiedField, neighbors, splitCells } from '../src/games/minefield-field.js';
import { deduceVisible } from '../src/games/minefield-solver.js';
import { CORE_BONUS } from '../src/games/minefield-core.js';
import { noticeFits } from '../src/games/minefield-draw.js';
import {
  CORE_LIFT_TIME,
  DRILL_TIME,
  DUST_CAP,
  RING_CAP,
  STAMP_CAP,
  advanceFx,
  createFx,
  watchFx,
} from '../src/games/minefield-fx.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const OWN_CUES = ['core', 'thunk', 'proof', 'scan', 'probe', 'travel'];
const SEEDS = [1, 2, 3, 4, 5, 6];
const frame = (g, hz, pressed = [], pointer = {}, held = []) =>
  g.update(1 / hz, input(held, pressed, pointer));
const key = (g, ...k) => frame(g, 60, k);
const idle = (g, frames, hz = 60) => {
  for (let n = 0; n < frames; n++) frame(g, hz);
};
const pointAt = (s, i) => ({
  clicked: true,
  x: s.layout.x + ((i % s.width) + 0.5) * s.layout.cell,
  y: s.layout.y + (Math.floor(i / s.width) + 0.5) * s.layout.cell,
});
const tapCell = (g, i, keys = [], hz = 60) => frame(g, hz, keys, pointAt(g.getState(), i));
const cleared = (s) => s.betweenStages || s.phase === 'won';
const taken = (s) => s.samples.filter(Boolean).length;
const numbered = (s) => s.numbers.flatMap((v, i) => (s.revealed[i] && v > 0 ? [i] : []));

function scene(level, seed = 1, lang = 'en') {
  const h = harness({ seed, lang });
  h.env.progress = { unlocked: () => level, unlock() {} };
  const g = createGame(h.env);
  if (level > 1) key(g, 'Space');
  const first = g.getState().cursor;
  key(g, 'Space');
  return { h, g, field: certifiedField(planOf(level), first, seeded(seed)) };
}

function trueSplit(field, i) {
  return splitCells(i, field.w, field.h, field.cross).map(
    (group) => group.filter((n) => field.mask[n] && field.mines[n]).length,
  );
}

function selectMode(g) {
  while (g.getState().tapMode !== 2) key(g, 'KeyV');
}

function readyClues(g) {
  selectMode(g);
  return numbered(g.getState()).filter((i) => {
    tapCell(g, i);
    return g.getState().coreReady;
  });
}

function sampleUpTo(g, count) {
  let done = 0;
  for (const i of numbered(g.getState())) {
    if (done >= count) break;
    const before = g.getState().cores;
    tapCell(g, i, ['KeyB']);
    if (g.getState().cores < before) done++;
  }
  return done;
}

function solve(g, { hz = 60, wait = 0, beforeHint = () => {} } = {}) {
  const act = (code) => {
    frame(g, hz, [code]);
    idle(g, Math.round(wait * hz), hz);
  };
  for (let n = 0; n < 900; n++) {
    let s = g.getState();
    if (s.phase !== 'playing' || cleared(s)) return s;
    beforeHint(g);
    act('KeyH');
    s = g.getState();
    if (!s.hint) return s;
    while (g.getState().flags[s.cursor]) act('KeyF');
    act('Space');
  }
  return g.getState();
}

function walkTo(g, target) {
  for (let guard = 0; guard < 60 && g.getState().cursor !== target; guard++) {
    const s = g.getState(),
      dx = (target % s.width) - (s.cursor % s.width),
      dy = Math.floor(target / s.width) - Math.floor(s.cursor / s.width);
    key(g, dy ? (dy > 0 ? 'ArrowDown' : 'ArrowUp') : dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    idle(g, 2);
  }
}

const publicField = (s) => ({
  w: s.width,
  h: s.height,
  mask: s.mask,
  cross: s.cross,
  numbers: s.numbers,
  count: s.mineCount,
  regions: s.regions,
});

function finiteTree(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is finite`);
  else if (Array.isArray(value)) value.forEach((v, n) => finiteTree(v, `${path}[${n}]`));
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteTree(v, `${path}.${k}`);
}

test('identity: the signature and voice are declared, well formed and teach the trade', () => {
  assert.deepEqual(meta.signature.name, { en: 'Core sample', zh: '岩芯取样' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.notEqual(en, zh);
  assert.match(en, /Press B/);
  assert.ok(en.includes(`${CORE_CHARGES} cores`) && en.includes(`scores ${CORE_BONUS}`));
  assert.ok(
    zh.includes('按B') && zh.includes(`${CORE_CHARGES}次`) && zh.includes(`${CORE_BONUS}分`),
  );
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sine');
  assert.equal(meta.audio.pitch, 0.7);
  for (const cue of OWN_CUES) {
    assert.ok(Object.hasOwn(meta.audio.cues, cue), `cue ${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  const touch = meta.touchControls.find((c) => c.code === 'KeyB');
  assert.deepEqual(touch.label, { en: 'Core', zh: '取芯' });
  assert.ok(meta.keys.some((k) => k.keys === 'B' && k.label.en && k.label.zh));
  assert.match(meta.description.en, /B a core sample that splits a number/);
  assert.match(meta.description.zh, /B消耗岩芯取样/);
  for (const code of meta.touchControls.map((c) => c.code))
    assert.ok(!['Escape', 'KeyP', 'KeyR'].includes(code));
});

test('identity: B on a revealed number spends a core and shows its side and corner counts', () => {
  let sampled = 0;
  for (const seed of SEEDS) {
    const { h, g, field } = scene(1, seed),
      ready = readyClues(g);
    if (!ready.length) continue;
    const target = ready[0];
    key(g, 'ArrowLeft');
    walkTo(g, target);
    const before = g.getState();
    assert.equal(before.cursor, target);
    assert.equal(before.coreReady, true);
    assert.equal(before.cores, CORE_CHARGES);
    assert.ok(before.samples.every((v) => v === null));
    h.sounds.length = 0;
    key(g, 'KeyB');
    const after = g.getState(),
      [sides, corners] = trueSplit(field, target);
    assert.deepEqual(after.samples[target], [sides, corners]);
    assert.equal(sides + corners, after.numbers[target]);
    assert.equal(after.cores, CORE_CHARGES - 1);
    assert.equal(after.coreMax, CORE_CHARGES);
    assert.equal(after.coreReady, false);
    assert.deepEqual(h.sounds, ['core']);
    assert.ok(after.notice.en.includes(`${sides} on its sides, ${corners} on its corners`));
    assert.ok(after.notice.zh.includes(`正向${sides}雷，斜角${corners}雷`));
    assert.ok(noticeFits(after.notice.en, 'en') && noticeFits(after.notice.zh, 'zh'));
    assert.ok(before.status.en.includes(`cores left ${CORE_CHARGES}/${CORE_CHARGES}, ready`));
    assert.ok(before.status.zh.includes(`岩芯剩${CORE_CHARGES}/${CORE_CHARGES}，可取`));
    assert.ok(after.status.en.includes(`cores left ${CORE_CHARGES - 1}/${CORE_CHARGES} ·`));
    assert.ok(after.status.zh.includes(`岩芯剩${CORE_CHARGES - 1}/${CORE_CHARGES} ·`));
    assert.equal(after.score, before.score);
    assert.deepEqual(after.revealed, before.revealed);
    sampled++;
  }
  assert.ok(sampled >= SEEDS.length - 1, `${sampled} of ${SEEDS.length} openings offered a core`);
});

test('identity: the touch route works by tapping a clue then the Core button, or both at once', () => {
  for (const seed of SEEDS) {
    const { g, field } = scene(3, seed),
      ready = readyClues(g);
    if (ready.length < 2) continue;
    const [first, second] = ready;
    tapCell(g, first);
    assert.equal(g.getState().cursor, first);
    assert.equal(g.getState().coreReady, true);
    idle(g, 5);
    key(g, meta.touchControls.find((c) => c.label.en === 'Core').code);
    assert.deepEqual(g.getState().samples[first], trueSplit(field, first));
    key(g, 'KeyV');
    assert.equal(g.getState().tapMode, 0);
    const before = g.getState();
    assert.equal(before.cursor, first);
    tapCell(g, second, ['KeyB']);
    const after = g.getState();
    assert.equal(after.cursor, second);
    assert.deepEqual(after.samples[second], trueSplit(field, second));
    assert.equal(after.cores, CORE_CHARGES - 2);
    assert.deepEqual(after.revealed, before.revealed, 'a core tap never reveals or chords');
    assert.equal(after.phase, 'playing');
  }
});

test('identity: the HUD promise and the action agree on every tile, and charges never go negative', () => {
  for (const level of [1, 9, 21, 26])
    for (const seed of SEEDS) {
      const { g, field } = scene(level, seed),
        s0 = g.getState(),
        order = s0.mask.flatMap((v, i) => (v ? [i] : [])),
        random = seeded(seed * 31 + level);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      selectMode(g);
      for (const i of order) {
        tapCell(g, i);
        const before = g.getState();
        key(g, 'KeyB');
        const after = g.getState(),
          spent = before.cores - after.cores;
        assert.equal(spent, before.coreReady ? 1 : 0, `field ${level} seed ${seed} tile ${i}`);
        assert.ok(after.cores >= 0 && after.cores <= CORE_CHARGES);
        assert.equal(taken(after), CORE_CHARGES - after.cores);
        if (spent) assert.deepEqual(after.samples[i], trueSplit(field, i));
        else assert.deepEqual(after.samples, before.samples);
        assert.equal(after.score, before.score);
        assert.deepEqual(after.revealed, before.revealed);
        assert.ok(noticeFits(after.notice.en, 'en') && noticeFits(after.notice.zh, 'zh'));
      }
      assert.equal(g.getState().phase, 'playing');
    }
});

test('identity: every refusal costs nothing, says why and plays the refusal cue', () => {
  const fresh = harness(),
    unopened = createGame(fresh.env);
  key(unopened, 'KeyB');
  assert.match(unopened.getState().notice.en, /Open a tile first/);
  assert.match(unopened.getState().notice.zh, /请先揭开一格/);
  assert.equal(unopened.getState().cores, CORE_CHARGES);
  assert.equal(unopened.getState().started, false);
  assert.equal(unopened.getState().coreReady, false);
  assert.deepEqual(fresh.sounds, ['thunk']);

  const expected = { covered: 0, flag: 0, zero: 0, sampled: 0, onesided: 0, empty: 0 };
  for (const seed of SEEDS) {
    const { h, g } = scene(2, seed);
    selectMode(g);
    const refuse = (i, pattern, kind) => {
      tapCell(g, i);
      const before = g.getState();
      assert.equal(before.coreReady, false);
      h.sounds.length = 0;
      key(g, 'KeyB');
      const after = g.getState();
      assert.match(after.notice.en, pattern);
      assert.deepEqual(h.sounds, ['thunk']);
      assert.equal(after.cores, before.cores);
      assert.deepEqual(after.samples, before.samples);
      assert.deepEqual(after.revealed, before.revealed);
      assert.deepEqual(after.flags, before.flags);
      assert.equal(after.score, before.score);
      expected[kind]++;
    };
    const s = g.getState(),
      covered = s.revealed.findIndex((v, i) => !v && s.mask[i]),
      blank = s.numbers.findIndex((v) => v === 0);
    refuse(covered, /Covered ground/, 'covered');
    key(g, 'KeyF');
    assert.equal(g.getState().flags[covered], true);
    refuse(covered, /flag is in the way/, 'flag');
    if (blank >= 0) refuse(blank, /nothing to split/, 'zero');
    for (const i of numbered(s)) {
      const hidden = splitCells(i, s.width, s.height, s.cross).map(
        (group) => group.filter((n) => s.mask[n] && !s.revealed[n] && !s.verified[n]).length,
      );
      if (!hidden[0] || !hidden[1]) refuse(i, /one side/, 'onesided');
    }
    const ready = readyClues(g);
    if (ready.length) {
      tapCell(g, ready[0], ['KeyB']);
      assert.equal(g.getState().cores, CORE_CHARGES - 1);
      refuse(ready[0], /already split/, 'sampled');
    }
    for (const i of ready.slice(1, CORE_CHARGES)) tapCell(g, i, ['KeyB']);
    if (g.getState().cores === 0) {
      refuse(covered, /No core samples left/, 'empty');
      assert.ok(g.getState().status.en.includes(`cores left 0/${CORE_CHARGES}, all spent`));
      assert.ok(g.getState().status.zh.includes(`岩芯剩0/${CORE_CHARGES}，已用完`));
      for (let n = 0; n < 40; n++) key(g, 'KeyB');
      assert.equal(g.getState().cores, 0);
      assert.equal(taken(g.getState()), CORE_CHARGES);
    }
  }
  for (const [kind, count] of Object.entries(expected))
    assert.ok(count > 0, `refusal ${kind} was exercised`);
});

test('identity: a sample changes only the core state, and public state never leaks a mine', () => {
  const allowed = new Set([
    'cores',
    'samples',
    'notice',
    'inspect',
    'hint',
    'coreReady',
    'status',
    'cursor',
  ]);
  for (const level of [1, 5, 8, 12, 15, 21, 25, 30])
    for (const seed of SEEDS.slice(0, 4)) {
      const { g, field } = scene(level, seed);
      for (const i of numbered(g.getState())) {
        const before = g.getState();
        tapCell(g, i, ['KeyB']);
        const after = g.getState();
        for (const name of Object.keys(after))
          if (!allowed.has(name))
            assert.deepEqual(after[name], before[name], `field ${level}: ${name} is untouched`);
        assert.deepEqual(after.mines, []);
        assert.equal('field' in after, false);
        assert.ok(after.numbers.every((v, n) => (after.revealed[n] ? Number.isInteger(v) : !v)));
        after.samples.forEach((sample, n) => {
          if (!sample) return;
          assert.ok(after.revealed[n] && after.numbers[n] > 0);
          assert.deepEqual(sample, trueSplit(field, n));
          assert.equal(sample[0] + sample[1], after.numbers[n]);
        });
        assert.equal(taken(after), CORE_CHARGES - after.cores);
      }
      finiteTree(g.getState());
      assert.deepEqual(JSON.parse(JSON.stringify(g.getState())), g.getState());
    }
});

test('identity: a sampled count is real information the plain clues do not give', () => {
  const center = {
    w: 3,
    h: 3,
    mask: Array(9).fill(true),
    cross: Array(9).fill(false),
    numbers: [0, 0, 0, 0, 2, 0, 0, 0, 0],
    count: 2,
    regions: [],
  };
  const revealed = center.numbers.map((_, i) => i === 4),
    none = Array(9).fill(false),
    samples = Array(9).fill(null);
  assert.deepEqual(deduceVisible(center, revealed, none).safe, []);
  samples[4] = [2, 0];
  const split = deduceVisible(center, revealed, none, samples);
  assert.deepEqual(split.safe, [0, 2, 6, 8]);
  assert.deepEqual(split.mines, []);
  assert.deepEqual(split.proofs.get(0).source, { en: 'Core B2 corners', zh: '岩芯 B2 斜角' });
  samples[4] = [0, 2];
  assert.deepEqual(deduceVisible(center, revealed, none, samples).safe, [1, 3, 5, 7]);

  let plain = 0,
    cored = 0;
  for (const level of [2, 8, 12, 20, 21, 28, 30])
    for (const seed of SEEDS) {
      const { g, field } = scene(level, seed),
        s0 = g.getState(),
        before = deduceVisible(publicField(s0), s0.revealed, s0.verified).safe;
      sampleUpTo(g, CORE_CHARGES);
      const s1 = g.getState(),
        after = deduceVisible(publicField(s1), s1.revealed, s1.verified, s1.samples).safe;
      assert.ok(
        before.every((i) => after.includes(i)),
        'a sample never hides a proof',
      );
      assert.ok(
        after.every((i) => !field.mines[i]),
        'every proof from a sample is true',
      );
      plain += before.length;
      cored += after.length;
    }
  assert.ok(cored > plain * 1.1, `samples proved ${cored} safe tiles against ${plain} without`);
});

test('identity: H stays truthful with samples on the board and may cite a core', () => {
  let cited = 0,
    hints = 0;
  for (const level of [3, 8, 14, 22, 27])
    for (const seed of SEEDS) {
      const { g, field } = scene(level, seed);
      sampleUpTo(g, CORE_CHARGES);
      const end = solve(g, {
        beforeHint: (game) => {
          const before = game.getState();
          key(game, 'KeyH');
          const s = game.getState();
          hints++;
          assert.ok(s.hint, `field ${level} seed ${seed}: H finds a proof`);
          assert.equal(field.mines[s.cursor], false);
          assert.ok(s.hint.cells.every((i) => !s.revealed[i]));
          const core = /^Core ([A-Z])(\d+) /.exec(s.hint.source.en);
          if (core) {
            const tile = (Number(core[2]) - 1) * s.width + core[1].charCodeAt(0) - 65;
            assert.ok(s.samples[tile], 'a cited core is a sample the board shows');
            assert.ok(noticeFits(s.notice.en, 'en') && noticeFits(s.notice.zh, 'zh'));
            assert.ok(s.hint.source.zh.startsWith('岩芯 '));
            cited++;
          }
          assert.deepEqual(s.samples, before.samples);
        },
      });
      assert.ok(cleared(end), `field ${level} seed ${seed} clears with samples in use`);
    }
  assert.ok(cited >= 10, `${cited} of ${hints} hints cited a core sample`);
});

test('identity: each unspent core is worth a bonus at the clear, so a sample has a price', () => {
  for (const level of [2, 8, 24])
    for (const seed of SEEDS.slice(0, 3)) {
      const scores = [];
      for (let want = 0; want <= CORE_CHARGES; want++) {
        const { h, g } = scene(level, seed);
        let spent = 0;
        const end = solve(g, {
          beforeHint: (game) => {
            if (spent < want) spent += sampleUpTo(game, want - spent);
          },
        });
        assert.ok(cleared(end));
        const safe = end.mask.filter(Boolean).length - end.mineCount;
        assert.equal(end.cores, CORE_CHARGES - spent);
        assert.equal(end.coreBonus, end.cores * CORE_BONUS);
        assert.equal(end.score, safe * 10 + 500 + end.cores * CORE_BONUS);
        assert.equal(end.coreBonusEach, CORE_BONUS);
        if (end.cores)
          assert.ok(
            end.notice.en.includes(`+${end.coreBonus}`) &&
              end.notice.zh.includes(`+${end.coreBonus}分`),
          );
        else assert.equal(end.notice.en, 'Field clear. Enter travels to the next one.');
        assert.ok(noticeFits(end.notice.en, 'en') && noticeFits(end.notice.zh, 'zh'));
        assert.equal(h.ends.length, 0);
        scores[spent] = end.score;
      }
      assert.equal(scores.length, CORE_CHARGES + 1, 'every spend from none to all was reached');
      for (let spent = 1; spent <= CORE_CHARGES; spent++)
        assert.equal(scores[spent], scores[0] - spent * CORE_BONUS);
    }
});

test('identity: a player who never samples keeps the old run plus the full core bonus', () => {
  for (const level of [1, 7, 16, 30]) {
    const { h, g } = scene(level, 3),
      end = solve(g),
      safe = end.mask.filter(Boolean).length - end.mineCount;
    assert.ok(cleared(end));
    assert.equal(end.cores, CORE_CHARGES);
    assert.ok(end.samples.every((v) => v === null));
    assert.equal(end.score, safe * 10 + 500 + CORE_CHARGES * CORE_BONUS);
    assert.ok(h.sounds.every((name) => !['core', 'thunk'].includes(name)));
    if (level === LEVEL_COUNT) {
      assert.equal(h.ends.length, 1);
      assert.equal(h.ends[0].score, end.score);
      assert.equal(h.ends[0].message, 'All 30 survey fields mapped!');
    }
  }
});

test('identity: charges and samples reset on the next field, a retry and a new instance', () => {
  const { h, g } = scene(1, 4);
  assert.equal(sampleUpTo(g, 2), 2);
  const end = solve(g);
  assert.ok(end.betweenStages);
  assert.equal(end.cores, CORE_CHARGES - 2);
  h.sounds.length = 0;
  key(g, 'KeyB');
  assert.deepEqual(g.getState().samples, end.samples);
  assert.deepEqual(h.sounds, [], 'no core and no cue while the clear card is up');
  key(g, 'Enter');
  const next = g.getState();
  assert.equal(next.level, 2);
  assert.equal(next.cores, CORE_CHARGES);
  assert.equal(next.coreBonus, 0);
  assert.equal(next.samples.length, next.mask.length);
  assert.ok(next.samples.every((v) => v === null));
  assert.equal(next.coreReady, false);
  assert.equal(next.score, end.score);
  assert.deepEqual(h.sounds, ['travel']);
  const retry = scene(1, 4).g.getState(),
    again = scene(1, 4).g.getState();
  assert.equal(retry.cores, CORE_CHARGES);
  assert.ok(retry.samples.every((v) => v === null));
  assert.deepEqual(retry, again);
  for (let level = 1; level <= LEVEL_COUNT; level++)
    assert.equal(planOf(level).cores, CORE_CHARGES);
});

test('identity: a loss keeps the samples on the map and freezes the tool', () => {
  for (const lang of ['en', 'zh']) {
    const { h, g, field } = scene(6, 2, lang);
    assert.ok(sampleUpTo(g, 2) > 0);
    const mine = field.mines.findIndex(Boolean);
    key(g, 'KeyV');
    while (g.getState().tapMode !== 0) key(g, 'KeyV');
    tapCell(g, mine);
    const lost = g.getState();
    assert.equal(lost.phase, 'lost');
    assert.ok(taken(lost) > 0);
    assert.equal(lost.coreReady, false);
    h.sounds.length = 0;
    for (const i of numbered(lost)) tapCell(g, i, ['KeyB']);
    assert.deepEqual(g.getState(), lost);
    assert.deepEqual(h.sounds, []);
    assert.equal(h.ends.length, 1);
    g.draw(mockContext());
  }
});

test('identity: cross sensors split into their row arm and their column arm', () => {
  let crossSamples = 0,
    plainSamples = 0;
  for (let level = 21; level <= LEVEL_COUNT; level++)
    for (const seed of SEEDS.slice(0, 4)) {
      const { g, field } = scene(level, seed),
        s0 = g.getState(),
        ready = readyClues(g),
        picks = [
          ready.find((i) => s0.cross[i]),
          ready.find((i) => !s0.cross[i]),
          ready.findLast((i) => s0.cross[i]),
        ].filter((i, n, list) => i !== undefined && list.indexOf(i) === n);
      for (const i of picks) {
        tapCell(g, i, ['KeyB']);
        const s = g.getState(),
          x = i % s.width,
          y = Math.floor(i / s.width);
        if (!s.cross[i]) {
          const near = neighbors(i, s.width, s.height),
            sides = near.filter((n) => n % s.width === x || Math.floor(n / s.width) === y);
          assert.deepEqual(s.samples[i], [
            sides.filter((n) => field.mines[n]).length,
            near.filter((n) => !sides.includes(n) && field.mines[n]).length,
          ]);
          assert.match(s.notice.en, /core: \d on its sides, \d on its corners/);
          plainSamples++;
          continue;
        }
        const row = [-2, -1, 1, 2]
            .map((d) => x + d)
            .filter((nx) => nx >= 0 && nx < s.width)
            .map((nx) => y * s.width + nx),
          column = [-2, -1, 1, 2]
            .map((d) => y + d)
            .filter((ny) => ny >= 0 && ny < s.height)
            .map((ny) => ny * s.width + x);
        assert.deepEqual(s.samples[i], [
          row.filter((n) => field.mines[n]).length,
          column.filter((n) => field.mines[n]).length,
        ]);
        assert.equal(s.samples[i][0] + s.samples[i][1], s.numbers[i]);
        assert.match(s.notice.en, /cross core: \d along its row, \d along its column/);
        assert.match(s.notice.zh, /十字岩芯：横向\d雷，纵向\d雷/);
        key(g, 'KeyI');
        const inspected = g.getState().notice;
        assert.ok(
          inspected.en.includes(` Core: row ${s.samples[i][0]}, column ${s.samples[i][1]}.`),
        );
        assert.ok(inspected.zh.includes(`岩芯：横${s.samples[i][0]}纵${s.samples[i][1]}。`));
        assert.match(inspected.en, / cross: clue /);
        assert.ok(noticeFits(inspected.en, 'en') && noticeFits(inspected.zh, 'zh'));
        key(g, 'KeyC');
        assert.equal(g.getState().phase, 'playing');
        assert.match(g.getState().notice.en, /Chord needs \d+ flags here|Field clear|core/);
        crossSamples++;
      }
      g.draw(mockContext());
      assert.ok(cleared(solve(g)), `field ${level} seed ${seed} clears after sampling`);
    }
  assert.ok(crossSamples >= 10, `${crossSamples} cross sensors were sampled`);
  assert.ok(plainSamples >= 10, `${plainSamples} plain clues were sampled on cross fields`);
});

test('identity: a greedy sampler clears every field, so cores can never stall a survey', () => {
  for (let level = 1; level <= LEVEL_COUNT; level++) {
    const { h, g } = scene(level, 40 + level),
      end = solve(g, { beforeHint: (game) => sampleUpTo(game, CORE_CHARGES) });
    assert.ok(cleared(end), `field ${level}: ${end.notice.en}`);
    assert.ok(end.cores >= 0 && taken(end) === CORE_CHARGES - end.cores);
    assert.equal(h.ends.length, level === LEVEL_COUNT ? 1 : 0);
  }
});

test('identity: the same sampled survey ends in the same state at 30, 60 and 120 Hz', () => {
  for (const level of [4, 22]) {
    const finals = [30, 60, 120].map((hz) => {
      const h = harness({ seed: 9 });
      h.env.progress = { unlocked: () => level, unlock() {} };
      const g = createGame(h.env);
      frame(g, hz, ['Space']);
      frame(g, hz, ['Space']);
      idle(g, Math.round(0.4 * hz), hz);
      for (const i of numbered(g.getState())) {
        tapCell(g, i, ['KeyB'], hz);
        idle(g, Math.round(0.3 * hz), hz);
      }
      const end = solve(g, { hz, wait: 0.25 });
      assert.ok(cleared(end));
      assert.ok(taken(end) > 0);
      return JSON.stringify(g.getState());
    });
    assert.equal(finals[0], finals[1]);
    assert.equal(finals[1], finals[2]);
  }
});

test('identity: holding B, waiting and drawing never spend a core or change the state', () => {
  const { g } = scene(3, 2),
    ready = readyClues(g);
  tapCell(g, ready[0]);
  const before = JSON.stringify(g.getState());
  for (let n = 0; n < 90; n++) frame(g, 60, [], {}, ['KeyB']);
  assert.equal(JSON.stringify(g.getState()), before);
  frame(g, 60, ['KeyB'], {}, ['KeyB']);
  for (let n = 0; n < 90; n++) frame(g, 60, [], {}, ['KeyB']);
  const sampled = JSON.stringify(g.getState());
  assert.equal(g.getState().cores, CORE_CHARGES - 1);
  for (let n = 0; n < 600; n++) {
    frame(g, 60);
    if (n % 7 === 0) g.draw(mockContext());
  }
  assert.equal(JSON.stringify(g.getState()), sampled);
  for (const dt of [NaN, -1, 0, Infinity]) g.update(dt, input([], ['KeyB']));
  assert.equal(JSON.stringify(g.getState()), sampled);
});

test('identity: every cue of the voice is emitted by a reachable event', () => {
  const { h, g, field } = scene(2, 3),
    heard = new Set();
  const collect = () => {
    for (const name of h.sounds) heard.add(name);
  };
  h.sounds.length = 0;
  sampleUpTo(g, 1);
  assert.equal(h.sounds.at(-1), 'core');
  const covered = g.getState().revealed.findIndex((v, i) => !v && !field.mines[i]);
  tapCell(g, covered, ['KeyB']);
  assert.equal(h.sounds.at(-1), 'thunk');
  key(g, 'KeyI');
  assert.equal(h.sounds.at(-1), 'scan');
  key(g, 'KeyF');
  assert.equal(h.sounds.at(-1), 'move');
  key(g, 'KeyF');
  key(g, 'KeyF');
  tapCell(g, field.mines.findIndex(Boolean), ['KeyX']);
  assert.equal(h.sounds.at(-1), 'probe');
  key(g, 'KeyX');
  assert.equal(h.sounds.at(-1), 'thunk');
  key(g, 'KeyH');
  assert.equal(h.sounds.at(-1), 'proof');
  key(g, 'Space');
  assert.equal(h.sounds.at(-1), 'coin');
  assert.ok(solve(g).betweenStages);
  assert.equal(h.sounds.at(-1), 'win');
  key(g, 'Enter');
  assert.equal(h.sounds.at(-1), 'travel');
  collect();
  const lostRun = scene(3, 5);
  tapCell(lostRun.g, lostRun.field.mines.findIndex(Boolean));
  assert.equal(lostRun.h.sounds.at(-1), 'lose');
  const menu = harness();
  menu.env.progress = { unlocked: () => 4, unlock() {} };
  const select = createGame(menu.env);
  frame(select, 60, [], { clicked: true, x: 440, y: 190 });
  assert.equal(menu.sounds.at(-1), 'hit');
  for (const name of [...lostRun.h.sounds, ...menu.sounds]) heard.add(name);
  for (const cue of [...OWN_CUES, 'coin', 'move', 'win', 'lose', 'hit'])
    assert.ok(heard.has(cue), `cue ${cue} was heard`);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `sound ${name} is declared`);
});

test('identity: the survey map draws in every core state in both languages', () => {
  for (const lang of ['en', 'zh'])
    for (const level of [1, 13, 25, 30]) {
      const { g, field } = scene(level, 2, lang),
        ctx = mockContext();
      g.draw(ctx);
      const ready = readyClues(g);
      if (ready.length) {
        tapCell(g, ready[0]);
        g.draw(ctx);
        key(g, 'KeyB');
        for (let n = 0; n < Math.ceil((DRILL_TIME + CORE_LIFT_TIME) * 60) + 4; n++) {
          frame(g, 60);
          if (n % 6 === 0) g.draw(ctx);
        }
      }
      sampleUpTo(g, CORE_CHARGES);
      key(g, 'KeyB');
      g.draw(ctx);
      const covered = g.getState().revealed.findIndex((v, i) => !v && g.getState().mask[i]);
      tapCell(g, covered, ['KeyF']);
      g.draw(ctx);
      key(g, 'KeyF');
      g.draw(ctx);
      key(g, 'KeyF');
      if (g.getState().probes) {
        tapCell(g, field.mines.findIndex(Boolean), ['KeyX']);
        g.draw(ctx);
      }
      key(g, 'KeyH');
      idle(g, 30);
      g.draw(ctx);
      const before = JSON.stringify(g.getState());
      g.draw(ctx);
      assert.equal(JSON.stringify(g.getState()), before);
      const end = solve(g);
      assert.ok(cleared(end));
      g.draw(ctx);
      assert.ok(g.getState().status[lang].includes(lang === 'en' ? 'cores ' : '岩芯'));
    }
  for (const lang of ['en', 'zh']) {
    const kept = scene(1, 6, lang);
    assert.ok(solve(kept.g).betweenStages);
    kept.g.draw(mockContext());
    const fresh = createGame(harness({ lang }).env);
    fresh.draw(mockContext());
    const menu = harness({ lang });
    menu.env.progress = { unlocked: () => 12, unlock() {} };
    const select = createGame(menu.env);
    select.draw(mockContext());
    idle(select, 30);
    select.draw(mockContext());
  }
});

test('identity: cosmetic effects stay bounded, expire and never outlive their field', () => {
  const cells = 140,
    board = (level) => ({
      level,
      width: 14,
      height: 10,
      layout: { x: 72, y: 60, cell: 22 },
      mask: Array(cells).fill(true),
      revealed: Array(cells).fill(false),
      flags: Array(cells).fill(false),
      samples: Array(cells).fill(null),
      field: {},
      cursor: 5,
    }),
    fx = createFx(),
    s = board(1);
  watchFx(fx, s);
  for (let round = 0; round < 60; round++) {
    for (let i = 0; i < cells; i++) {
      if (i % 60 === round) s.revealed[i] = true;
      s.flags[i] = (i + round) % 3 === 0 && !s.revealed[i];
    }
    s.samples[round] = [1, 1];
    advanceFx(fx, s, 1 / 60);
    assert.ok(fx.dust.length <= DUST_CAP);
    assert.ok(fx.rings.length <= RING_CAP);
    assert.ok(fx.stamps.length <= STAMP_CAP);
    assert.equal(fx.drill.index, round);
    finiteTree(fx, 'fx');
  }
  assert.ok(fx.dust.length > 0 && fx.rings.length > 0 && fx.stamps.length > 0);
  s.revealed.fill(true);
  advanceFx(fx, s, 5);
  assert.ok(fx.dust.length <= DUST_CAP);
  for (let n = 0; n < 240; n++) advanceFx(fx, s, 1 / 60);
  assert.deepEqual([fx.dust.length, fx.rings.length, fx.stamps.length], [0, 0, 0]);
  assert.equal(fx.drill, null);
  s.samples[70] = [0, 2];
  advanceFx(fx, s, 1 / 60);
  assert.equal(fx.drill.index, 70);
  advanceFx(fx, board(2), 1 / 60);
  assert.equal(fx.drill, null);
  assert.equal(fx.level, 2);
  const before = fx.time;
  advanceFx(fx, null, 1 / 60);
  assert.ok(fx.time > before);
});

const MASH_KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Enter',
  'KeyF',
  'KeyC',
  'KeyX',
  'KeyH',
  'KeyI',
  'KeyV',
  'KeyB',
  'KeyB',
];

test('identity: blind mashing with the Core key stays far under the blind-play cap', () => {
  for (const level of [3, 12, 21, 30]) {
    let wins = 0;
    const seeds = Array.from({ length: 16 }, (_, n) => n + 1);
    for (const seed of seeds) {
      const h = harness({ seed });
      h.env.progress = { unlocked: () => level, unlock() {} };
      const g = createGame(h.env),
        random = seeded(seed * 13 + level);
      key(g, 'Space');
      for (let n = 0; n < 500; n++) {
        const code = MASH_KEYS[Math.floor(random() * MASH_KEYS.length)];
        if (n % 9 === 0) tapCell(g, Math.floor(random() * g.getState().mask.length), [code]);
        else key(g, code);
      }
      const s = g.getState();
      if (s.phase === 'won' || (s.betweenStages && s.level === level)) wins++;
      assert.ok(h.ends.length <= 1);
    }
    assert.ok(wins / seeds.length <= 0.1, `field ${level}: ${wins}/${seeds.length} blind clears`);
  }
});

test('identity: a long seeded run with cores in use stays finite, bounded and ends once', () => {
  for (const lang of ['en', 'zh'])
    for (const seed of [3, 17, 29]) {
      const h = harness({ seed, lang }),
        g = createGame(h.env),
        random = seeded(seed + 500),
        ctx = mockContext(),
        known = voiceSounds(meta.audio);
      let level = 1;
      for (let n = 0; n < 6000; n++) {
        const s = g.getState();
        if (s.phase !== 'playing') break;
        const roll = random();
        if (!s.started || s.betweenStages) key(g, s.betweenStages ? 'Enter' : 'Space');
        else if (roll < 0.3) {
          const clues = numbered(s);
          tapCell(g, clues[Math.floor(random() * clues.length)], ['KeyB']);
        } else if (roll < 0.36)
          tapCell(g, Math.floor(random() * s.mask.length), [
            MASH_KEYS[Math.floor(random() * MASH_KEYS.length)],
          ]);
        else {
          key(g, 'KeyH');
          if (g.getState().hint) {
            while (g.getState().flags[g.getState().cursor]) key(g, 'KeyF');
            key(g, 'Space');
          }
        }
        const after = g.getState();
        assert.equal(after.samples.length, after.mask.length);
        assert.ok(after.cores >= 0 && after.cores <= after.coreMax);
        assert.equal(taken(after), after.coreMax - after.cores);
        assert.ok(after.score >= s.score || after.level !== s.level);
        level = Math.max(level, after.level);
        if (n % 150 === 0) {
          finiteTree(after);
          g.draw(ctx);
        }
      }
      assert.ok(level >= 2, `seed ${seed} travelled past the first field`);
      assert.ok(h.ends.length <= 1);
      for (const name of new Set(h.sounds)) assert.ok(known.includes(name));
      g.draw(ctx);
    }
});
