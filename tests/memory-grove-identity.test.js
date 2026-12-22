import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/memory-grove.js';
import { LEVELS, LEVEL_COUNT } from '../src/games/memory-grove-levels.js';
import { InputState } from '../src/shared/input.js';
import { SHARED_SOUNDS, voiceProblems } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const HZ = 60;
const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;
const CJK = /[　-鿿＀-￯]/;
const OWN_CUES = [
  'pluckLow',
  'pluckMid',
  'pluckHigh',
  'moonbeam',
  'beamDenied',
  'leafFall',
  'gust',
];
const BADGE = { x: 424, y: 256, clicked: true };
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const LEVEL_NUMBERS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const centre = (c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2, clicked: true });
const settled = (s) => s.mode === 'ready' || s.mode === 'level-clear' || s.phase !== 'playing';
const cleared = (s) => s.mode === 'level-clear' || s.phase === 'won';

function open(level, { seed = 1, lang = 'en', hz = HZ } = {}) {
  const h = harness({ seed, lang }),
    g = createGame({ ...h.env, progress: { unlocked: () => level, unlock() {} } });
  if (level > 1) g.update(1 / hz, input([], ['Space']));
  return { g, h };
}
function runUntil(g, done, { limit = 60, hz = HZ, seen } = {}) {
  let s = g.getState();
  seen?.(s);
  for (let f = 0; f < limit * hz && !done(s); f++) {
    g.update(1 / hz, input());
    s = g.getState();
    seen?.(s);
  }
  return s;
}
const learn = (known) => (s) => s.visible.forEach((v, i) => v !== null && known.set(i, v));
const untilReady = (g, known = new Map()) => runUntil(g, settled, { seen: learn(known) });
const idle = (g, seconds, hz = HZ) => {
  for (let f = 0; f < seconds * hz; f++) g.update(1 / hz, input());
  return g.getState();
};
const press = (g, ...codes) => {
  g.update(1 / HZ, input([], codes));
  return g.getState();
};
const tap = (g, i) => {
  g.update(1 / HZ, input([], [], centre(g.getState().cards[i])));
  return g.getState();
};
function toRow(g, row) {
  for (let n = 0; n < 8 && g.getState().moonbeam.row !== row; n++) press(g, 'ArrowDown');
  assert.equal(g.getState().moonbeam.row, row);
}
function beam(g, row, known = new Map()) {
  toRow(g, row);
  const lit = press(g, 'KeyM');
  return { lit, after: untilReady(g, known) };
}
function turnAll(g, cards, known = new Map()) {
  for (const i of cards) {
    tap(g, i);
    untilReady(g, known);
  }
  return g.getState();
}
const cellsOf = (known, symbol) => [...known].filter(([, v]) => v === symbol).map(([i]) => i);
function started(level, options) {
  const game = open(level, options),
    known = new Map();
  untilReady(game.g, known);
  return { ...game, known };
}

function bot(g, { beams = 'never', hz = HZ, cap = 40 } = {}) {
  const known = new Map();
  let heard = [],
    lastLit = -1,
    lastMode = '',
    gusts = 0;
  const see = (s) => {
    if (s.gust && s.gusts > gusts) {
      gusts = s.gusts;
      const { a, b } = s.gust,
        va = known.get(a),
        vb = known.get(b);
      known.delete(a);
      known.delete(b);
      if (va !== undefined) known.set(b, va);
      if (vb !== undefined) known.set(a, vb);
    }
    learn(known)(s);
    if (s.mode === 'listen' && lastMode !== 'listen') heard = [];
    if (s.lit >= 0 && s.lit !== lastLit) heard.push(s.lit);
    lastLit = s.lit;
    lastMode = s.mode;
  };
  const wantsBeam = (s, unknown) => {
    if (!s.moonbeam.ready || s.moonbeam.used >= cap) return false;
    return beams === 'greedy' || (beams === 'unknown' && unknown.length > 0);
  };
  const choose = (s) => {
    const hidden = s.matched.flatMap((m, i) => (m || s.flipped.includes(i) ? [] : [i])),
      unknown = hidden.filter((i) => !known.has(i));
    if (beams === 'unknown' && unknown.length && s.rule !== 'echo') {
      const row = Math.floor(unknown[0] / s.columns);
      if (s.moonbeam.cost === 0 || s.lives > 2) {
        if (s.moonbeam.row !== row) return input([], ['ArrowDown']);
        if (s.moonbeam.ready) return input([], ['KeyM']);
      }
    } else if (wantsBeam(s, unknown)) return input([], ['KeyM']);
    if (s.rule === 'echo')
      return heard.length < s.echo.length
        ? input()
        : input([], [], centre(s.cards[heard[s.echo.input]]));
    const goal = s.rule === 'route' ? s.route[s.routeIndex] : undefined,
      group = s.rule === 'triples' ? 3 : 2,
      pick = (i) => input([], [], centre(s.cards[i]));
    if (s.flipped.length) {
      const symbol = known.get(s.flipped[0]),
        mate = hidden.find((i) => known.get(i) === symbol);
      if ((s.rule !== 'route' || symbol === goal) && mate !== undefined) return pick(mate);
      return pick(unknown[0] ?? hidden[0]);
    }
    for (let v = 0; v < 10; v++) {
      const found = hidden.filter((i) => known.get(i) === (s.rule === 'route' ? goal : v));
      if (found.length >= (s.rule === 'route' ? 1 : group)) return pick(found[0]);
    }
    return pick(unknown[0] ?? hidden[0]);
  };
  return (limit = 500) => {
    let s = g.getState();
    for (let f = 0; f < limit * hz; f++) {
      s = g.getState();
      see(s);
      if (s.phase !== 'playing' || s.mode === 'level-clear') break;
      g.update(1 / hz, s.mode === 'ready' ? choose(s) : input());
    }
    return g.getState();
  };
}

function recordingContext() {
  const texts = [],
    ctx = mockContext();
  return new Proxy(ctx, {
    get: (target, p) =>
      p === 'fillText'
        ? (text, x, y) =>
            texts.push({
              text: String(text),
              x,
              y,
              size: parseInt(ctx.font.match(/(\d+)px/)[1], 10),
              align: ctx.textAlign,
            })
        : p === 'texts'
          ? texts
          : target[p],
    set: (target, p, v) => ((target[p] = v), true),
  });
}
const widthOf = (t) =>
  [...t.text].reduce((w, ch) => w + (CJK.test(ch) ? t.size : t.size * 0.62), 0);
function drawnTexts(g, label) {
  const ctx = recordingContext();
  g.draw(ctx);
  for (const t of ctx.texts) {
    const w = widthOf(t),
      left = t.align === 'center' ? t.x - w / 2 : t.x,
      right = left + w;
    assert.ok(
      left >= 0 && right <= 480 && t.y >= 0 && t.y + t.size <= 320,
      `${label}: "${t.text}"`,
    );
    if (t.x < 110 && t.align === 'left' && t.y > 46)
      assert.ok(right <= 106, `${label}: "${t.text}"`);
    if (t.x >= 380 && t.align === 'left') assert.ok(right <= 472, `${label}: "${t.text}"`);
    if (t.y >= 280) assert.ok(w <= 470, `${label}: "${t.text}"`);
  }
  return ctx.texts.map((t) => t.text);
}
function finite(value) {
  if (typeof value === 'number') return Number.isFinite(value);
  if (value && typeof value === 'object') return Object.values(value).every(finite);
  return true;
}

test('the signature, the voice, the key and the touch button are declared and well formed', () => {
  assert.equal(meta.signature.name.en, 'Moonbeam');
  assert.equal(meta.signature.name.zh, '月光');
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && zh !== en);
  assert.match(en, /Press M/);
  assert.match(en, /one leaf/);
  assert.match(en, /Wrong turns cost leaves/);
  assert.match(en, /none grow back/);
  assert.match(zh, /不会再长/);
  assert.match(en, /last leaf/);
  assert.match(zh, /按 M/);
  assert.match(zh, /最后一片叶子/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sine');
  assert.equal(meta.audio.pitch, 1.1);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  assert.ok(Object.keys(meta.audio.cues).length <= 12);
  const key = meta.keys.find((k) => k.keys === 'M');
  assert.match(key.label.en, /Moonbeam/);
  assert.match(key.label.zh, /月光/);
  const button = meta.touchControls.find((c) => c.code === 'KeyM');
  assert.match(button.code, TOUCH_CODE);
  assert.ok(button.label.en.length <= 6 && button.label.zh.length <= 3);
  assert.ok(!meta.touchControls.some((c) => ['Escape', 'KeyP', 'KeyR'].includes(c.code)));
  const fresh = open(1).g.getState();
  assert.equal(fresh.moonbeam.key, 'KeyM');
  assert.equal(fresh.moonbeam.seconds, 1.2);
});

test('M lights the focused row on level 1 for 1.2 s, free while leaves are unlimited', () => {
  const { g, h, known } = started(1);
  assert.equal(known.size, 6);
  const before = g.getState();
  assert.equal(before.lives, null);
  assert.deepEqual(before.moonbeam, {
    key: 'KeyM',
    seconds: 1.2,
    ready: true,
    refusal: null,
    cost: 0,
    row: 0,
    lit: -1,
    used: 0,
  });
  assert.ok(before.visible.every((v) => v === null));
  const lit = press(g, 'KeyM');
  assert.equal(lit.mode, 'beam');
  assert.equal(lit.moonbeam.lit, 0);
  assert.equal(lit.moonbeam.used, 1);
  assert.deepEqual(lit.beam, { row: 0, cards: [0, 1, 2], steps: [] });
  assert.equal(h.sounds.at(-1), 'moonbeam');
  assert.match(lit.status.en, /MOONBEAM \(free here\): this row shows its hidden cards/);
  assert.match(lit.status.en, /Moonbeam on row 1/);
  assert.match(lit.status.zh, /月光（此处免费）/);
  const mid = idle(g, 0.5);
  assert.deepEqual(mid.visible.slice(0, 3), [known.get(0), known.get(1), known.get(2)]);
  assert.deepEqual(mid.visible.slice(3), [null, null, null]);
  let frames = 31;
  while (g.getState().mode === 'beam' && frames < HZ * 10) {
    g.update(1 / HZ, input());
    frames++;
  }
  assert.ok(Math.abs(frames / HZ - 1.2) <= 2 / HZ, `the beam lasted ${frames} frames`);
  const after = g.getState();
  assert.equal(after.mode, 'ready');
  assert.equal(after.beam, null);
  assert.equal(after.moonbeam.lit, -1);
  assert.ok(after.visible.every((v) => v === null));
  assert.equal(after.lives, null);
  assert.equal(after.score, 0);
  assert.equal(after.turns, 0);
  assert.equal(after.started, false);
  assert.ok(!h.sounds.includes('leafFall'));
});

test('from level 3 a moonbeam spends exactly one leaf, which lands with its own note', () => {
  const { g, h } = started(3);
  assert.equal(g.getState().lives, 7);
  assert.equal(g.getState().moonbeam.cost, 1);
  assert.match(g.getState().status.en, /Moonbeam ready: M spends 1 of 7 leaves/);
  assert.match(g.getState().status.zh, /月光可用：按 M 花掉 7 片叶子中的 1 片/);
  toRow(g, 1);
  const lit = press(g, 'KeyM');
  assert.equal(lit.lives, 6);
  assert.deepEqual(lit.beam.cards, [4, 5, 6, 7]);
  assert.match(lit.status.en, /MOONBEAM \(-1 leaf\)/);
  assert.match(lit.status.zh, /月光（-1 叶）/);
  assert.ok(lit.leafDrop > 0);
  idle(g, 0.8);
  assert.ok(!h.sounds.includes('leafFall'));
  const after = untilReady(g);
  assert.equal(h.sounds.filter((name) => name === 'leafFall').length, 1);
  assert.equal(after.leafDrop, 0);
  assert.equal(after.lives, 6);
  assert.equal(after.score, 0);
  assert.equal(after.streak, 0);
});

test('the decision clock does not run while a row is lit, and a beam does not start it', () => {
  const { g, known } = started(8);
  beam(g, 0);
  idle(g, 3);
  assert.equal(g.getState().remaining, 70);
  assert.equal(g.getState().started, false);
  const first = [...known.keys()][0],
    mate = cellsOf(known, known.get(first)).find((i) => i !== first);
  turnAll(g, [first, mate]);
  const before = g.getState().remaining;
  assert.ok(before < 70);
  const lit = press(g, 'KeyM');
  assert.equal(lit.mode, 'beam');
  assert.equal(lit.remaining, before);
  assert.equal(idle(g, 1).remaining, before);
  const after = untilReady(g);
  assert.ok(before - after.remaining <= 1 / HZ + 1e-9);
  const later = idle(g, 1);
  assert.ok(Math.abs(after.remaining - later.remaining - 1) < 1e-6);
});

test('the Beam touch button works through the real InputState, and a held button beams once', () => {
  const { g } = started(3),
    pad = new InputState();
  pad.down('KeyM', 'touch-beam');
  for (let f = 0; f < HZ * 4; f++) {
    g.update(1 / HZ, pad);
    pad.flush();
  }
  assert.equal(g.getState().moonbeam.used, 1);
  assert.equal(g.getState().lives, 6);
  pad.up('touch-beam');
  pad.down('KeyM', 'touch-beam');
  g.update(1 / HZ, pad);
  pad.flush();
  assert.equal(g.getState().moonbeam.used, 2);
  assert.equal(g.getState().lives, 5);
});

test('a tap or click on the moon badge fires the beam on the focused row', () => {
  const { g, h } = started(3);
  toRow(g, 2);
  g.update(1 / HZ, input([], [], BADGE));
  const s = g.getState();
  assert.equal(s.mode, 'beam');
  assert.equal(s.moonbeam.lit, 2);
  assert.equal(s.lives, 6);
  assert.deepEqual(s.flipped, []);
  assert.equal(h.sounds.at(-1), 'moonbeam');
  const near = started(3).g;
  near.update(1 / HZ, input([], [], { x: BADGE.x, y: 240, clicked: true }));
  assert.equal(near.getState().moonbeam.used, 0);
});

test('a card tap or an arrow on the same step never changes the row the beam promised', () => {
  for (const seed of [1, 2, 3]) {
    const tapped = started(3, { seed }).g;
    toRow(tapped, 1);
    const promised = tapped.getState().moonbeam.row,
      far = tapped.getState().cards[10];
    tapped.update(1 / HZ, input([], ['KeyM'], centre(far)));
    const lit = tapped.getState();
    assert.equal(lit.moonbeam.lit, promised);
    assert.deepEqual(lit.beam.cards, [4, 5, 6, 7]);
    assert.deepEqual(lit.flipped, []);
    assert.deepEqual(lit.queue, [10]);
    const after = runUntil(tapped, (s) => s.mode !== 'beam');
    assert.deepEqual(after.flipped, [10]);
    assert.equal(after.lives, 6);
    const moved = started(3, { seed }).g;
    const s = press(moved, 'KeyM', 'ArrowDown');
    assert.equal(s.moonbeam.lit, 0);
    assert.equal(s.moonbeam.row, 1);
    assert.deepEqual(s.flipped, []);
    const both = started(3, { seed }).g;
    const t = press(both, 'KeyM', 'Space');
    assert.equal(t.moonbeam.lit, 0);
    assert.deepEqual(t.queue, [0]);
    assert.deepEqual(runUntil(both, (v) => v.mode !== 'beam').flipped, [0]);
  }
});

test('whenever the state says the beam is ready it fires on that row that tick, and never otherwise', () => {
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter'];
  let fired = 0,
    refused = 0;
  for (const level of [1, 3, 5, 7, 10, 16, 21, 26, 30])
    for (const seed of [1, 2, 3]) {
      const { g, h } = open(level, { seed }),
        rand = seeded(seed * 31 + level);
      for (let f = 0; f < 1800 && !h.ends.length; f++) {
        const before = g.getState();
        if (before.mode === 'level-clear') break;
        if (rand() < (before.moonbeam.ready ? 0.4 : 0.05)) {
          const s = press(g, 'KeyM');
          if (before.moonbeam.ready) {
            fired++;
            assert.equal(s.moonbeam.lit, before.moonbeam.row, `level ${level} frame ${f}`);
            assert.equal(s.moonbeam.used, before.moonbeam.used + 1);
            assert.equal(s.lives, before.lives === null ? null : before.lives - 1);
            assert.ok(s.lives === null || s.lives >= 1);
          } else {
            refused++;
            assert.equal(s.moonbeam.used, before.moonbeam.used, `level ${level} frame ${f}`);
            assert.ok(s.moonbeam.lit === before.moonbeam.lit || s.moonbeam.lit === -1);
          }
        } else if (rand() < 0.3)
          g.update(1 / HZ, input([], [keys[Math.floor(rand() * rand() * keys.length)]]));
        else g.update(1 / HZ, input());
      }
    }
  assert.ok(fired > 100 && refused > 500, `${fired} fired, ${refused} refused`);
});

test('refused with one cue and no cost during the preview, a flip, a reveal and a lit row', () => {
  const { g, h } = open(3);
  assert.equal(g.getState().mode, 'preview');
  for (let f = 0; f < 30; f++) press(g, 'KeyM');
  let s = g.getState();
  assert.equal(s.mode, 'preview');
  assert.equal(s.moonbeam.used, 0);
  assert.equal(s.lives, 7);
  assert.equal(s.moonbeam.refusal, 'wait');
  assert.deepEqual(h.sounds, ['beamDenied']);
  assert.match(s.status.en, /MOONBEAM: wait until the cards are still/);
  assert.match(s.status.zh, /月光：等牌停稳再用/);
  assert.match(s.status.en, /Moonbeam waits for still cards/);
  const known = new Map();
  untilReady(g, known);
  const a = 0,
    b = [...known].find(([, v]) => v !== known.get(a))[0];
  tap(g, a);
  assert.equal(g.getState().mode, 'opening');
  press(g, 'KeyM');
  untilReady(g);
  tap(g, b);
  runUntil(g, (v) => v.mode === 'reveal');
  press(g, 'KeyM');
  runUntil(g, (v) => v.mode === 'closing');
  press(g, 'KeyM');
  s = untilReady(g);
  assert.equal(s.moonbeam.used, 0);
  assert.equal(s.lives, 6);
  assert.equal(s.feedback, 'mismatch');
  press(g, 'KeyM');
  for (let f = 0; f < 20; f++) press(g, 'KeyM');
  s = g.getState();
  assert.equal(s.mode, 'beam');
  assert.equal(s.moonbeam.used, 1);
  assert.equal(s.lives, 5);
  assert.equal(h.sounds.filter((name) => name === 'moonbeam').length, 1);
});

test('the last leaf cannot be spent, so a moonbeam never loses the clearing', () => {
  const { g, h, known } = started(4);
  assert.equal(g.getState().lives, 3);
  beam(g, 0);
  beam(g, 1);
  let s = g.getState();
  assert.equal(s.lives, 1);
  assert.equal(s.moonbeam.ready, false);
  assert.equal(s.moonbeam.refusal, 'leaf');
  assert.match(s.status.en, /Moonbeam unavailable: last leaf/);
  assert.match(s.status.zh, /月光不可用：只剩最后一片叶子/);
  const sounds = h.sounds.length;
  for (let f = 0; f < HZ * 5; f++) press(g, 'KeyM');
  s = g.getState();
  assert.equal(s.lives, 1);
  assert.equal(s.phase, 'playing');
  assert.equal(s.moonbeam.used, 2);
  assert.deepEqual(h.sounds.slice(sounds), ['beamDenied']);
  assert.match(drawnTexts(g, 'last leaf').join('|'), /LAST LEAF/);
  const wrong = [...known].find(([, v]) => v !== known.get(0))[0];
  turnAll(g, [0, wrong]);
  assert.equal(g.getState().phase, 'lost');
  assert.equal(h.ends.length, 1);
  for (const n of LEVEL_NUMBERS.filter((level) => LEVELS[level - 1].lives !== null)) {
    const masher = open(n, { seed: n });
    for (let f = 0; f < HZ * 40; f++)
      masher.g.update(1 / HZ, input([], ['KeyM', f % 5 ? 'KeyM' : 'ArrowDown']));
    const end = masher.g.getState();
    assert.equal(end.phase, 'playing', `level ${n}`);
    assert.equal(end.lives, 1, `level ${n}`);
    assert.equal(end.moonbeam.used, LEVELS[n - 1].lives - 1, `level ${n}`);
    assert.equal(masher.h.ends.length, 0);
  }
});

test('a row with no hidden card is refused at no cost, and the next row still works', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { g, h, known } = started(3, { seed });
    const touching = [...new Set([0, 1, 2, 3].map((i) => known.get(i)))];
    for (const symbol of touching) turnAll(g, cellsOf(known, symbol));
    let s = g.getState();
    assert.ok([0, 1, 2, 3].every((i) => s.matched[i]) && !cleared(s), `seed ${seed}`);
    toRow(g, 0);
    s = g.getState();
    assert.equal(s.moonbeam.ready, false);
    assert.equal(s.moonbeam.refusal, 'row');
    assert.match(s.status.en, /Moonbeam: no hidden card in row 1/);
    const sounds = h.sounds.length;
    for (let f = 0; f < 10; f++) press(g, 'KeyM');
    s = g.getState();
    assert.equal(s.mode, 'ready');
    assert.equal(s.lives, 7);
    assert.equal(s.moonbeam.used, 0);
    assert.deepEqual(h.sounds.slice(sounds), ['beamDenied']);
    assert.match(s.status.en, /MOONBEAM: no hidden card is in this row/);
    assert.match(s.status.zh, /月光：这一行没有暗牌/);
    assert.match(drawnTexts(g, 'empty row').join('|'), /ROW CLEAR/);
    const row = Math.floor(s.matched.indexOf(false) / 4);
    const { lit } = beam(g, row);
    assert.equal(lit.mode, 'beam');
    assert.equal(lit.lives, 6);
    assert.ok(lit.beam.cards.every((i) => !s.matched[i]));
  }
});

test('the beam is ignored on the select screen, on a cleared clearing and after the run ends', () => {
  const menu = harness(),
    waiting = createGame({ ...menu.env, progress: { unlocked: () => 5, unlock() {} } });
  for (let f = 0; f < 30; f++) waiting.update(1 / HZ, input([], ['KeyM'], BADGE));
  assert.equal(waiting.getState().menu.cursor, 5);
  assert.equal(waiting.getState().moonbeam.ready, false);
  assert.deepEqual(menu.sounds, []);
  const { g, h, known } = started(1);
  for (const symbol of [0, 1, 2]) turnAll(g, cellsOf(known, symbol));
  assert.equal(g.getState().mode, 'level-clear');
  const sounds = h.sounds.length;
  for (let f = 0; f < 30; f++) g.update(1 / HZ, input([], ['KeyM'], BADGE));
  assert.equal(g.getState().mode, 'level-clear');
  assert.equal(g.getState().moonbeam.used, 0);
  assert.equal(h.sounds.length, sounds);
  assert.match(g.getState().status.en, /Moonbeam resting/);
  const lost = started(4),
    wrong = [...lost.known].find(([, v]) => v !== lost.known.get(0))[0];
  for (let n = 0; n < 3; n++) turnAll(lost.g, [0, wrong]);
  assert.equal(lost.g.getState().phase, 'lost');
  const frozen = JSON.stringify(lost.g.getState()),
    count = lost.h.sounds.length;
  for (let f = 0; f < 120; f++) lost.g.update(1 / HZ, input([], ['KeyM'], BADGE));
  assert.equal(JSON.stringify(lost.g.getState()), frozen);
  assert.equal(lost.h.sounds.length, count);
  assert.equal(lost.g.getState().beam, null);
  assert.equal(lost.g.getState().leafDrop, 0);
});

test('the decision is real: two leaves buy a perfect lantern trail that memory alone cannot promise', () => {
  let beamTurns = 0,
    plainTurns = 0,
    plainLeaves = 0;
  for (const seed of SEEDS) {
    const lit = open(5, { seed }),
      withBeams = bot(lit.g, { beams: 'unknown' })(),
      dark = open(5, { seed }),
      without = bot(dark.g)();
    assert.ok(cleared(withBeams) && cleared(without), `seed ${seed}`);
    assert.equal(withBeams.moonbeam.used, 2);
    assert.equal(withBeams.lives, 6);
    assert.equal(withBeams.levelTurns, 4);
    assert.equal(withBeams.score, 120 + 140 + 160 + 180 + 150);
    assert.equal(without.moonbeam.used, 0);
    assert.ok(without.levelTurns >= 4);
    beamTurns += withBeams.levelTurns;
    plainTurns += without.levelTurns;
    plainLeaves += 8 - without.lives;
  }
  assert.ok(plainTurns > beamTurns + SEEDS.length, `${plainTurns} turns against ${beamTurns}`);
  assert.ok(plainLeaves > 0);
});

test('triples: a beam leaves the turned card open and shows the rest of its row', () => {
  const { g, known } = started(7);
  const first = 4,
    mates = cellsOf(known, known.get(first)).filter((i) => i !== first);
  tap(g, first);
  untilReady(g);
  assert.deepEqual(g.getState().flipped, [first]);
  toRow(g, 1);
  const lit = press(g, 'KeyM');
  assert.deepEqual(lit.beam.cards, [3, 5]);
  const mid = idle(g, 0.6);
  assert.deepEqual(mid.visible.slice(3, 6), [known.get(3), known.get(4), known.get(5)]);
  const after = untilReady(g);
  assert.deepEqual(after.flipped, [first]);
  assert.equal(after.visible[first], known.get(first));
  assert.equal(after.visible[3], null);
  assert.equal(after.lives, 4);
  turnAll(g, mates);
  assert.ok(mates.every((i) => g.getState().matched[i]) && g.getState().matched[first]);
  assert.equal(g.getState().lives, 4);
});

test('echo: the beam shows the order numbers of the cue cards in its row, even when there are none', () => {
  let empty = 0;
  for (const seed of SEEDS.slice(0, 10)) {
    const { g, h } = open(10, { seed }),
      heard = [];
    runUntil(g, (s) => s.mode === 'ready', {
      seen: (s) => s.lit >= 0 && heard.at(-1) !== s.lit && heard.push(s.lit),
    });
    assert.equal(heard.length, 3);
    const order = new Map();
    for (const row of [0, 1, 2]) {
      const leaves = g.getState().lives,
        { lit } = beam(g, row);
      assert.equal(lit.mode, 'beam');
      assert.equal(lit.lives, leaves - 1);
      assert.ok(lit.beam.cards.every((i) => Math.floor(i / 4) === row));
      lit.beam.cards.forEach((i, k) => order.set(lit.beam.steps[k], i));
      if (!lit.beam.cards.length) {
        empty++;
        assert.match(lit.status.en, /MOONBEAM \(-1 leaf\): no cue card is in this row/);
        assert.match(lit.status.zh, /这一行没有提示牌/);
      } else assert.match(lit.status.en, /cue cards in this row show their numbers/);
    }
    assert.deepEqual(
      [1, 2, 3].map((n) => order.get(n)),
      heard,
      `seed ${seed}`,
    );
    const s = g.getState();
    assert.equal(s.lives, 1);
    assert.equal(s.moonbeam.refusal, 'leaf');
    assert.equal(s.echo.input, 0);
    for (const n of [1, 2, 3]) {
      tap(g, order.get(n));
      runUntil(g, (v) => v.mode === 'ready' || v.mode === 'listen');
    }
    assert.equal(g.getState().echo.length, 4);
    assert.equal(g.getState().lives, 1);
    assert.ok(h.sounds.includes('moonbeam'));
  }
  assert.ok(empty > 0);
});

test('wind: a beam is never a turn, never overlaps a gust, and re-reads the cards a gust moved', () => {
  for (const seed of SEEDS.slice(0, 8)) {
    const { g, h, known } = started(21, { seed });
    assert.equal(known.size, 8);
    const symbols = [...new Set(known.values())];
    turnAll(g, cellsOf(known, symbols[0]).slice(0, 1));
    tap(g, cellsOf(known, symbols[0])[1]);
    runUntil(g, settled);
    assert.equal(g.getState().gusts, 0);
    beam(g, 0);
    assert.equal(g.getState().gusts, 0);
    assert.equal(g.getState().windTurns, 1);
    tap(g, cellsOf(known, symbols[1])[0]);
    untilReady(g);
    tap(g, cellsOf(known, symbols[1])[1]);
    const gusting = runUntil(g, (s) => s.mode === 'gust');
    assert.equal(gusting.gusts, 1);
    const { a, b } = gusting.gust,
      leaves = gusting.lives,
      sounds = h.sounds.length;
    for (let f = 0; f < 10; f++) press(g, 'KeyM');
    assert.equal(g.getState().mode, 'gust');
    assert.equal(g.getState().lives, leaves);
    assert.equal(g.getState().moonbeam.used, 1);
    assert.deepEqual(h.sounds.slice(sounds), ['beamDenied']);
    runUntil(g, (s) => s.mode === 'ready');
    const truth = new Map();
    beam(g, Math.floor(a / 4), truth);
    if (Math.floor(b / 4) !== Math.floor(a / 4)) beam(g, Math.floor(b / 4), truth);
    assert.equal(truth.get(a), known.get(b), `seed ${seed}`);
    assert.equal(truth.get(b), known.get(a), `seed ${seed}`);
    const s = g.getState();
    assert.equal(s.gusts, 1);
    assert.equal(s.windTurns, 2);
    assert.equal(s.gust, null);
    assert.equal(s.mode, 'ready');
    turnAll(g, [a, cellsOf(known, known.get(b)).find((i) => i !== b)]);
    assert.equal(g.getState().matched[a], true);
  }
  for (const level of LEVEL_NUMBERS.slice(20))
    for (const seed of [1, 2]) {
      const { g } = open(level, { seed }),
        rand = seeded(level * 7 + seed);
      for (let f = 0; f < HZ * 60; f++) {
        const keys = ['KeyM', 'Space', 'ArrowRight', 'ArrowDown'];
        g.update(1 / HZ, input([], [keys[Math.floor(rand() * keys.length)]]));
        const s = g.getState();
        assert.ok(!(s.gust && s.beam), `level ${level} seed ${seed} frame ${f}`);
        if (s.phase !== 'playing' || s.mode === 'level-clear') break;
      }
    }
});

test('the beam count and the lit row reset on the next clearing and on a new instance', () => {
  const { g, known } = started(1);
  assert.equal(g.getState().beamHint, true);
  beam(g, 1);
  assert.equal(g.getState().beamHint, false);
  for (const symbol of [0, 1, 2]) turnAll(g, cellsOf(known, symbol));
  assert.equal(g.getState().mode, 'level-clear');
  assert.equal(g.getState().moonbeam.used, 1);
  press(g, 'Space');
  const next = g.getState();
  assert.equal(next.level, 2);
  assert.equal(next.moonbeam.used, 0);
  assert.equal(next.beam, null);
  assert.equal(next.beamNoteTime, 0);
  assert.equal(next.leafDrop, 0);
  assert.equal(next.beamHint, false);
  const fresh = open(1).g.getState();
  assert.equal(fresh.moonbeam.used, 0);
  assert.equal(fresh.beamHint, true);
  assert.equal(fresh.beam, null);
  const retry = started(3);
  beam(retry.g, 0);
  assert.equal(retry.g.getState().lives, 6);
  const again = started(3).g.getState();
  assert.equal(again.lives, 7);
  assert.equal(again.moonbeam.used, 0);
});

test('the hint shows from the first ready moment, hides when the beam cannot work, and ends at first use', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = started(1, { lang });
    idle(g, 2);
    const hint =
      lang === 'en'
        ? /M or Beam: a moonbeam lights this row \(free here\)/
        : /M 键或“月光”：照亮这一行（此处免费）/;
    assert.match(drawnTexts(g, `${lang} hint`).join('|'), hint);
    assert.match(drawnTexts(g, `${lang} badge`).join('|'), lang === 'en' ? /M: FREE/ : /M：免费/);
    press(g, 'KeyM');
    untilReady(g);
    idle(g, 3);
    assert.doesNotMatch(drawnTexts(g, `${lang} used`).join('|'), /M or Beam|M 键或/);
  }
  const paid = started(3).g;
  idle(paid, 2);
  const texts = drawnTexts(paid, 'paid hint').join('|');
  assert.match(texts, /M or Beam: a moonbeam lights this row for one leaf/);
  assert.match(texts, /M: -1 LEAF/);
  const echo = started(6).g;
  assert.match(
    drawnTexts(echo, 'echo hint').join('|'),
    /a moonbeam shows this row's cue numbers for one leaf/,
  );
  const short = started(4),
    wrong = [...short.known].find(([, v]) => v !== short.known.get(0))[0];
  turnAll(short.g, [0, wrong]);
  turnAll(short.g, [0, wrong]);
  idle(short.g, 4);
  assert.equal(short.g.getState().lives, 1);
  assert.equal(short.g.getState().beamHint, true);
  const last = drawnTexts(short.g, 'no spare leaf').join('|');
  assert.doesNotMatch(last, /M or Beam/);
  assert.match(last, /LAST LEAF/);
});

test('a player who never beams gets the old game: 570 on level 1 and no moonbeam sound', () => {
  const { g, h, known } = started(1);
  for (const symbol of [0, 1, 2]) turnAll(g, cellsOf(known, symbol));
  const s = g.getState();
  assert.equal(s.mode, 'level-clear');
  assert.equal(s.score, 570);
  assert.equal(s.bestStreak, 3);
  assert.equal(s.turns, 3);
  assert.equal(s.moonbeam.used, 0);
  assert.equal(s.beamNote, '');
  assert.ok(!h.sounds.some((name) => ['moonbeam', 'beamDenied', 'leafFall'].includes(name)));
  const beamed = started(1);
  beam(beamed.g, 0);
  beam(beamed.g, 1);
  for (const symbol of [0, 1, 2]) turnAll(beamed.g, cellsOf(beamed.known, symbol));
  assert.equal(beamed.g.getState().score, 570);
});

test('beams, turns and gusts give the same result at 30, 60 and 120 Hz', () => {
  for (const [level, beams] of [
    [5, 'unknown'],
    [13, 'unknown'],
    [15, 'unknown'],
    [18, 'unknown'],
    [28, 'unknown'],
    [3, 'greedy'],
    [7, 'greedy'],
    [10, 'greedy'],
    [12, 'greedy'],
    [16, 'greedy'],
    [25, 'greedy'],
    [30, 'greedy'],
  ]) {
    const outcomes = [30, 60, 120].map((hz) => {
      const { g } = open(level, { seed: 5, hz }),
        s = bot(g, { beams, hz })();
      return [s.score, s.turns, s.lives, s.moonbeam.used, s.mode, s.bestStreak, s.gusts, s.phase];
    });
    assert.ok(outcomes[0][3] > 0, `level ${level} ${beams} used a beam`);
    assert.deepEqual(outcomes[1], outcomes[0], `level ${level} ${beams} at 60 Hz`);
    assert.deepEqual(outcomes[2], outcomes[0], `level ${level} ${beams} at 120 Hz`);
  }
});

test('a greedy beamer cannot stall any clearing, and the clock still runs out on a beam masher', () => {
  for (const level of LEVEL_NUMBERS) {
    const { g, h } = open(level, { seed: level }),
      s = bot(g, { beams: 'greedy' })(700);
    assert.ok(cleared(s) || s.phase === 'lost', `level ${level} ended in ${s.mode}`);
    assert.ok(h.ends.length <= 1);
    if (LEVELS[level - 1].lives !== null) {
      assert.ok(s.moonbeam.used <= LEVELS[level - 1].lives - 1, `level ${level}`);
      assert.ok(s.moonbeam.used > 0, `level ${level}`);
    } else assert.equal(s.moonbeam.used, 40);
  }
  for (const level of LEVEL_NUMBERS.filter((n) => LEVELS[n - 1].clock > 0)) {
    const { g, h, known } = started(level, { seed: 2 }),
      def = LEVELS[level - 1];
    if (known.size) turnAll(g, cellsOf(known, known.get(0)).slice(0, 2));
    else turnAll(g, [0, 1]);
    assert.equal(g.getState().started, true);
    const budget = def.clock + def.lives * 1.2 + 5;
    for (let f = 0; f < budget * HZ && !h.ends.length; f++) g.update(1 / HZ, input([], ['KeyM']));
    assert.equal(h.ends.length, 1, `level ${level}`);
    assert.equal(h.ends[0].won, false);
    assert.equal(g.getState().remaining, 0);
    assert.ok(g.getState().lives >= 1);
  }
});

const BLIND_KEYS = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'Enter',
  'KeyT',
  'KeyH',
  'KeyA',
];
const BLIND = {
  random: (f, r) => input([], [BLIND_KEYS[Math.floor(r() * BLIND_KEYS.length)]]),
  randomBeam: (f, r) => {
    const keys = [...BLIND_KEYS, 'KeyM'];
    return input([], [keys[Math.floor(r() * keys.length)]]);
  },
  taps: (f, r) =>
    f % 7 === 0 ? input([], [], { x: r() * 480, y: r() * 320, clicked: true }) : input(),
  tapsBadge: (f, r) =>
    f % 7 === 0
      ? input([], [], f % 21 === 0 ? BADGE : { x: r() * 480, y: r() * 320, clicked: true })
      : input(),
  mashBeam: (f) => input([], ['Space', 'Enter', 'KeyM', f % 3 ? 'ArrowRight' : 'ArrowDown']),
  beamFirst: (f, r) =>
    f < 600
      ? input([], ['KeyM', f % 2 ? 'ArrowDown' : 'ArrowRight'])
      : input([], [BLIND_KEYS[Math.floor(r() * BLIND_KEYS.length)]]),
  cycleBeam: (f) => {
    const dir = Math.floor(f / 15) % 2 ? 'ArrowLeft' : 'ArrowRight';
    return input([dir], f % 2 ? [dir, 'Space'] : ['Space', 'KeyM']);
  },
};
function blindWin(policy, level, seed) {
  const { g, h } = open(level, { seed }),
    rand = seeded(seed + 77);
  for (let f = 0; f < HZ * 60 && !h.ends.length; f++) {
    g.update(1 / HZ, BLIND[policy](f, rand));
    if (f % 30 === 0 && g.getState().level > level) return true;
  }
  return Boolean(h.ends[0]?.won) || g.getState().level > level;
}
test('blind play with the moonbeam key stays under the 25% cap and does no better than without it', () => {
  const totals = {};
  for (const policy of Object.keys(BLIND)) {
    totals[policy] = 0;
    for (let level = 3; level <= LEVEL_COUNT; level++) {
      let wins = 0;
      for (const seed of SEEDS) wins += Number(blindWin(policy, level, seed));
      totals[policy] += wins;
      assert.ok(
        wins <= 0.25 * SEEDS.length,
        `${policy} level ${level}: ${wins} of ${SEEDS.length}`,
      );
    }
  }
  assert.ok(
    totals.randomBeam <= totals.random,
    `random keys: ${totals.randomBeam} with M, ${totals.random} without`,
  );
  assert.ok(
    totals.tapsBadge <= totals.taps,
    `taps: ${totals.tapsBadge} with the badge, ${totals.taps} without`,
  );
  for (const policy of ['mashBeam', 'beamFirst', 'cycleBeam'])
    assert.ok(totals[policy] <= 2, `${policy}: ${totals[policy]} wins in ${28 * SEEDS.length}`);
});

test('every cue of the voice is reached by play, and a mashed beam key stays quiet', () => {
  const heard = new Set();
  const first = started(3);
  beam(first.g, 0);
  turnAll(first.g, [...first.known.keys()]);
  first.h.sounds.forEach((name) => heard.add(name));
  const { g, h } = open(25, { seed: 3 });
  bot(g, { beams: 'unknown' })();
  h.sounds.forEach((name) => heard.add(name));
  const denied = open(3);
  press(denied.g, 'KeyM');
  denied.h.sounds.forEach((name) => heard.add(name));
  for (const cue of [...OWN_CUES, 'hit', 'coin', 'win'])
    assert.ok(heard.has(cue), `${cue} was emitted`);
  for (const name of heard)
    assert.ok(name in SHARED_SOUNDS || name in meta.audio.cues, `${name} is declared`);
  const masher = started(12);
  const before = masher.h.sounds.length;
  for (let f = 0; f < HZ * 10; f++) press(masher.g, 'KeyM');
  const burst = masher.h.sounds.slice(before);
  assert.ok(burst.length <= 30, `${burst.length} sounds in ten seconds`);
  assert.ok(burst.every((name) => ['moonbeam', 'beamDenied', 'leafFall'].includes(name)));
});

test('the beam, the falling leaf, the gust and every badge state draw in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const pairs = started(3, { lang });
    press(pairs.g, 'KeyM');
    for (const seconds of [0, 0.1, 0.5, 0.55]) {
      idle(pairs.g, seconds);
      const texts = drawnTexts(pairs.g, `${lang} pairs beam`).join('|');
      assert.match(texts, lang === 'en' ? /MOONBEAM \d\.\ds/ : /月光 \d\.\ds/);
      assert.match(texts, lang === 'en' ? /ROW LIT/ : /照亮中/);
    }
    const route = started(16, { lang });
    press(route.g, 'KeyM');
    idle(route.g, 0.5);
    const tags = drawnTexts(route.g, `${lang} lantern beam`);
    const shown = route.g.getState();
    for (const i of shown.beam.cards)
      assert.ok(tags.includes(String(shown.route.indexOf(shown.visible[i]) + 1)));
    const echo = started(10, { lang });
    press(echo.g, 'KeyM');
    idle(echo.g, 0.5);
    drawnTexts(echo.g, `${lang} echo beam`);
    press(echo.g, 'KeyM');
    assert.match(
      drawnTexts(echo.g, `${lang} refused`).join('|'),
      lang === 'en' ? /MOONBEAM: wait/ : /月光：等牌停稳再用/,
    );
    const windy = open(25, { lang, seed: 2 });
    for (let f = 0; f < HZ * 40 && !windy.g.getState().gust; f++)
      windy.g.update(1 / HZ, f % 40 === 0 ? input([], ['Space', 'ArrowRight']) : input());
    assert.ok(windy.g.getState().gust);
    idle(windy.g, 0.4);
    assert.match(
      drawnTexts(windy.g, `${lang} gust`).join('|'),
      lang === 'en' ? /WIND \d\.\ds/ : /起风 \d\.\ds/,
    );
    const select = createGame({
      ...harness({ lang }).env,
      progress: { unlocked: () => 22, unlock() {} },
    });
    for (let f = 0; f < 90; f++) select.update(1 / HZ, input());
    assert.doesNotThrow(() => select.draw(mockContext()));
    const firstFrame = createGame(harness({ lang }).env);
    assert.ok(drawnTexts(firstFrame, `${lang} first frame`).length > 5);
    for (const level of LEVEL_NUMBERS) {
      const any = open(level, { lang, seed: level });
      bot(any.g, { beams: 'greedy', cap: 3 })(40);
      drawnTexts(any.g, `${lang} level ${level}`);
    }
  }
});

test('long seeded runs with the beam in use stay finite and bounded and end at most once', () => {
  const keys = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Space',
    'Enter',
    'KeyT',
    'KeyM',
  ];
  for (const level of [1, 6, 12, 17, 21, 28, 30])
    for (const seed of [3, 9]) {
      const { g, h } = open(level, { seed }),
        rand = seeded(seed * 13 + level);
      let beams = 0;
      for (let f = 0; f < 20000; f++) {
        const roll = rand(),
          pointer =
            roll < 0.05
              ? BADGE
              : roll < 0.2
                ? { x: rand() * 480, y: rand() * 320, clicked: true }
                : {};
        g.update(
          [1 / 30, 1 / 60, 1 / 120][f % 3],
          input([], [keys[Math.floor(rand() * keys.length)]], pointer),
        );
        if (f % 400 === 0) {
          const s = g.getState();
          assert.ok(finite(JSON.parse(JSON.stringify(s))), `level ${level} seed ${seed}`);
          assert.ok(s.queue.length <= 2);
          assert.ok(!s.beam || s.beam.cards.length <= s.columns);
          assert.ok(s.lives === null || s.lives >= 0);
          assert.ok(s.leafDrop >= 0 && s.leafDrop <= 0.9);
          assert.ok(s.beamNoteTime >= 0 && s.beamNoteTime <= 1.8);
          beams = Math.max(beams, s.moonbeam.used);
          g.draw(mockContext());
        }
      }
      assert.ok(h.ends.length <= 1);
      assert.ok(beams > 0 || h.ends.length === 1, `level ${level} seed ${seed} used the beam`);
    }
});
