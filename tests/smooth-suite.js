import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { harness, input, mockContext, seeded } from './harness.js';

export function trackedContext() {
  const bad = [],
    base = mockContext(),
    texts = [];
  let depth = 0;
  const ctx = new Proxy(base, {
    get(target, name) {
      const value = target[name];
      if (typeof value !== 'function') return value;
      return (...args) => {
        if (name === 'save') depth++;
        if (name === 'restore') depth--;
        if (name === 'fillText') texts.push(args[0]);
        if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) bad.push(name);
        if (name === 'arc' && args[2] < 0) bad.push('negative radius');
        return value(...args);
      };
    },
  });
  return { ctx, bad, texts, depth: () => depth };
}
export const makeEnv = (seed = 3, lang = 'en') => {
  const h = harness({ seed, lang });
  return h;
};
export function progressEnv(unlocked, options = {}) {
  const h = harness(options);
  let level = unlocked;
  h.env.progress = {
    unlocked: () => level,
    unlock: (n) => {
      level = Math.max(level, n);
    },
  };
  h.level = () => level;
  return h;
}
export function sharedChecks(module, { make, play, files = [] }) {
  const { meta, createGame, NAMES, LEVEL_COUNT } = module,
    id = meta.id;
  test(`${id}: draws smooth vector art and never uses the pixel helpers`, async () => {
    assert.equal(meta.art, 'smooth');
    for (const file of [`${id}.js`, ...files]) {
      const source = await readFile(new URL(`../src/games/${file}`, import.meta.url), 'utf8');
      assert.doesNotMatch(source, /pixelSprite|drawPixelText|imageSmoothingEnabled|monospace/);
    }
  });
  test(`${id}: twenty bilingual, uniquely named levels`, () => {
    assert.equal(LEVEL_COUNT, 20);
    assert.equal(NAMES.length, LEVEL_COUNT);
    for (const lang of ['en', 'zh'])
      assert.equal(new Set(NAMES.map((n) => n[lang])).size, LEVEL_COUNT);
  });
  test(`${id}: every level can be completed by legal input`, () => {
    for (let index = 0; index < LEVEL_COUNT; index++) {
      const result = play(index);
      assert.equal(result.outcome, 'clear', `level ${index + 1}: ${JSON.stringify(result.state)}`);
      assert.ok(result.score > 0, `level ${index + 1} pays a score`);
    }
  });
  test(`${id}: every level draws finite shapes with balanced state in both languages`, () => {
    for (const lang of ['en', 'zh'])
      for (let index = 0; index < LEVEL_COUNT; index++) {
        const h = progressEnv(index + 1, { lang, seed: index + 2 }),
          game = createGame(h.env),
          track = trackedContext(),
          random = seeded(index + 9);
        game.draw(track.ctx);
        if (index) game.update(1 / 60, input([], ['Enter']));
        for (let i = 0; i < 260; i++) {
          const held = random() < 0.4 ? ['Space'] : random() < 0.5 ? ['ArrowDown'] : ['ArrowRight'];
          game.update(1 / 30, input(held, i % 40 === 20 ? held : []));
          if (i % 26 === 0) game.draw(track.ctx);
        }
        assert.deepEqual(track.bad, [], `level ${index + 1}`);
        assert.equal(track.depth(), 0);
        assert.equal(game.getState().level, index + 1);
        if (lang === 'zh') assert.ok(track.texts.includes(meta.name.zh) || index === 0);
        JSON.parse(JSON.stringify(game.getState()));
      }
  });
  test(`${id}: the same seed and input replay identically, and a fresh game starts clean`, () => {
    const run = () => {
      const g = createGame(harness({ seed: 21 }).env);
      for (let i = 0; i < 300; i++)
        g.update(
          1 / 60,
          input(i % 90 < 40 ? ['ArrowRight'] : ['ArrowUp'], i === 100 ? ['Space'] : []),
        );
      return JSON.stringify(g.getState());
    };
    assert.equal(run(), run());
    const fresh = createGame(harness({ seed: 21 }).env).getState();
    assert.equal(fresh.score, 0);
    assert.equal(fresh.level, 1);
  });
  return { make };
}
