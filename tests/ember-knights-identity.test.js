import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/ember-knights.js';
import { RULES, STAGE_COUNT, attackSpec } from '../src/games/ember-knights-stages.js';
import { SHARED_SOUNDS, voiceProblems } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const HZ = 120;
const KEYS = [
  { guard: 'KeyS', heavy: 'KeyK', light: 'KeyJ', toward: 'KeyD', away: 'KeyA' },
  { guard: 'ArrowDown', heavy: 'Period', light: 'Comma', toward: 'ArrowLeft', away: 'ArrowRight' },
];
const HEAVY = attackSpec('heavy').damage;
const kindledDamage = (embers) => Math.round(HEAVY * RULES.kindlePower[embers]);
const CJK = /[一-鿿]/;

const step = (g, seconds, held = [], pressed = [], hz = HZ) => {
  for (let n = 0; n < Math.round(seconds * hz); n++)
    g.update(1 / hz, input(held, n === 0 ? pressed : []));
};
const close = (g) => step(g, 0.6, [KEYS[0].toward, KEYS[1].toward]);
function duel(options = {}) {
  const h = harness({ mode: 2, ...options }),
    g = createGame(h.env);
  step(g, 1.3, [KEYS[0].toward, KEYS[1].toward]);
  return { g, h };
}
function parryOnce(g, defender = 0) {
  const attacker = 1 - defender,
    before = g.getState().parries;
  g.update(1 / HZ, input([KEYS[attacker].heavy]));
  for (let n = 0; n < 200 && g.getState().parries === before; n++) {
    const swing = g.getState().fighters[attacker].attack,
      ready = swing && swing.phase === 'windup' && swing.startup - swing.age < 0.1,
      keys = ready ? [KEYS[defender].guard] : [];
    g.update(1 / HZ, input(keys, keys));
  }
  assert.equal(g.getState().parries, before + 1, 'the timed guard parried the heavy blow');
  step(g, 1.7);
  close(g);
}
function bank(g, embers, defender = 0) {
  for (let n = 0; n < embers; n++) parryOnce(g, defender);
  assert.equal(g.getState().fighters[defender].embers, embers);
}
function kindle(g, index = 0, others = []) {
  const { guard, heavy } = KEYS[index];
  g.update(1 / HZ, input([guard, ...others], [guard]));
  g.update(1 / HZ, input([guard, heavy, ...others], [heavy]));
}
const soundsSince = (h, mark) => h.sounds.slice(mark);

test('identity: the signature and the voice are declared and well formed', () => {
  assert.deepEqual(meta.signature.name, { en: 'Kindled blade', zh: '燃刃' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && en !== zh);
  assert.match(en, /Guard/);
  assert.match(en, /Heavy/);
  assert.match(zh, /举盾/);
  assert.match(zh, /重击/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sawtooth');
  assert.equal(meta.audio.pitch, 0.8);
  const own = Object.keys(meta.audio.cues).filter((name) => !Object.hasOwn(SHARED_SOUNDS, name));
  assert.ok(own.length >= 3 && own.length <= 8, `${own.length} cues of its own`);
  for (const name of ['parry', 'ember1', 'ember2', 'ember3', 'kindle', 'sear', 'crush', 'snuff'])
    assert.ok(own.includes(name), name);
  assert.ok(
    meta.audio.cues.parry.length >= 2,
    'the anvil clang is a two-tone phrase, not a single beep',
  );
  assert.ok(
    meta.keys.some((k) => /Kindled strike/.test(k.label.en) && /燃刃/.test(k.label.zh)),
    'the key guide lists the kindled strike',
  );
});

test('identity: each parry banks one ember, up to the cap, with a rising cue', () => {
  const { g, h } = duel();
  assert.equal(g.getState().kindle.cap, RULES.emberCap);
  assert.equal(RULES.emberCap, 3);
  for (let n = 1; n <= RULES.emberCap; n++) {
    const mark = h.sounds.length;
    parryOnce(g);
    assert.equal(g.getState().fighters[0].embers, n);
    assert.ok(soundsSince(h, mark).includes(`ember${n}`), `ember${n} cue`);
  }
  const mark = h.sounds.length;
  parryOnce(g);
  assert.equal(g.getState().fighters[0].embers, RULES.emberCap, 'a fourth parry banks nothing');
  assert.ok(soundsSince(h, mark).includes('parry'), 'a parry at the cap still clangs');
  assert.ok(!soundsSince(h, mark).some((name) => name.startsWith('ember')));
  assert.equal(g.getState().fighters[1].embers, 0, 'the attacker banks nothing');
});

test('identity: a block that is not a parry banks nothing', () => {
  const { g } = duel();
  g.update(1 / HZ, input(['KeyS', 'Period'], ['KeyS']));
  step(g, 0.8, ['KeyS']);
  const [a] = g.getState().fighters;
  assert.equal(a.blocks, 1);
  assert.equal(g.getState().parries, 0);
  assert.equal(a.embers, 0);
});

for (const embers of [1, 2, 3])
  test(`identity: Guard held + Heavy tapped spends ${embers} ember(s) on a stronger strike`, () => {
    const { g, h } = duel();
    bank(g, embers);
    const mark = h.sounds.length;
    kindle(g);
    const swing = g.getState().fighters[0].attack;
    assert.equal(swing.type, 'heavy');
    assert.equal(swing.kindled, embers);
    assert.equal(swing.damage, kindledDamage(embers));
    assert.equal(g.getState().fighters[0].embers, 0, 'every banked ember is spent at once');
    assert.equal(g.getState().fighters[0].blocking, false, 'the guard drops for the swing');
    step(g, 0.7);
    const s = g.getState();
    assert.equal(s.fighters[1].health, 100 - kindledDamage(embers));
    assert.equal(s.kindle.strikes, 1);
    assert.equal(s.kindle.crushes, 0, 'an unguarded target is seared, not crushed');
    assert.deepEqual(
      soundsSince(h, mark).filter((name) => ['kindle', 'sear', 'shoot', 'hit'].includes(name)),
      ['kindle', 'sear'],
    );
  });

test('identity: banking pays more per ember than spending them one at a time', () => {
  const bonus = [1, 2, 3].map((n) => kindledDamage(n) - HEAVY);
  assert.ok(bonus[0] > 0);
  assert.ok(bonus[1] > 2 * bonus[0]);
  assert.ok(bonus[2] > 3 * bonus[0] && bonus[2] > bonus[0] + bonus[1]);
  assert.ok(kindledDamage(3) < 100, 'even a full blade does not end a round on its own');
});

test('identity: a kindled strike crushes a raised guard that stops a plain heavy', () => {
  const plain = duel();
  bank(plain.g, 1);
  plain.g.update(1 / HZ, input(['KeyK', 'ArrowDown'], ['KeyK', 'ArrowDown']));
  step(plain.g, 0.7, ['ArrowDown']);
  let [a, b] = plain.g.getState().fighters;
  assert.equal(b.health, 100, 'the plain heavy is blocked');
  assert.equal(b.blocks, 1);
  assert.equal(b.guardBreak, 0);
  assert.ok(a.stun > 0, 'and the attacker recoils');
  assert.equal(a.embers, 1, 'a plain swing keeps the ember');
  assert.equal(plain.g.getState().kindle.strikes, 0);

  const kindled = duel();
  bank(kindled.g, 1);
  const mark = kindled.h.sounds.length;
  kindle(kindled.g, 0, ['ArrowDown']);
  step(kindled.g, 0.7, ['ArrowDown']);
  [a, b] = kindled.g.getState().fighters;
  assert.equal(b.health, 100 - kindledDamage(1), 'the guard does not stop a kindled strike');
  assert.ok(b.guardBreak > 0, 'the guard is broken');
  assert.equal(b.blocking, false);
  assert.equal(b.blocks, 0, 'it does not count as a block');
  assert.equal(a.stun, 0, 'no block recoil');
  assert.equal(kindled.g.getState().kindle.crushes, 1);
  assert.ok(soundsSince(kindled.h, mark).includes('crush'));
  assert.ok(!soundsSince(kindled.h, mark).includes('sear'));
});

test('identity: a perfectly timed parry cannot stop a kindled strike either', () => {
  const { g } = duel();
  bank(g, 2);
  kindle(g);
  const parriesBefore = g.getState().parries;
  let tapped = false;
  for (let n = 0; n < 120 && g.getState().kindle.crushes === 0; n++) {
    const swing = g.getState().fighters[0].attack,
      ready = swing && swing.phase === 'windup' && swing.startup - swing.age < 0.1,
      keys = ready ? ['ArrowDown'] : [];
    tapped ||= Boolean(ready);
    g.update(1 / HZ, input(keys, keys));
  }
  const s = g.getState();
  assert.ok(tapped);
  assert.equal(s.kindle.crushes, 1);
  assert.equal(s.parries, parriesBefore, 'no parry is counted');
  assert.equal(s.fighters[1].health, 100 - kindledDamage(2));
  assert.equal(s.fighters[1].embers, 0, 'the crushed defender banks nothing');
  assert.equal(s.fighters[0].stun, 0);
});

test('identity: the embers are spent even when the strike whiffs or is interrupted', () => {
  const whiff = duel();
  bank(whiff.g, 2);
  step(whiff.g, 1, ['KeyA']);
  kindle(whiff.g);
  step(whiff.g, 1.4);
  let s = whiff.g.getState();
  assert.equal(s.kindle.strikes, 1);
  assert.equal(s.fighters[0].embers, 0);
  assert.equal(s.fighters[1].health, 100, 'out of reach: the embers bought nothing');

  const cut = duel();
  bank(cut.g, 2);
  kindle(cut.g);
  cut.g.update(1 / HZ, input(['Comma'], ['Comma']));
  step(cut.g, 0.5);
  s = cut.g.getState();
  assert.ok(s.fighters[0].health < 100, 'a quick poke lands during the long windup');
  assert.equal(s.fighters[1].health, 100, 'and cancels the kindled strike');
  assert.equal(s.fighters[0].embers, 0);
});

test('identity: a clean hit or being parried snuffs every ember; a block keeps them', () => {
  const hit = duel();
  bank(hit.g, 2);
  const mark = hit.h.sounds.length;
  hit.g.update(1 / HZ, input(['Comma'], ['Comma']));
  step(hit.g, 0.5);
  assert.ok(hit.g.getState().fighters[0].health < 100);
  assert.equal(hit.g.getState().fighters[0].embers, 0);
  assert.ok(soundsSince(hit.h, mark).includes('snuff'));

  const blocked = duel();
  bank(blocked.g, 2);
  blocked.g.update(1 / HZ, input(['KeyS', 'Comma'], ['KeyS', 'Comma']));
  step(blocked.g, 0.5, ['KeyS']);
  assert.equal(blocked.g.getState().fighters[0].health, 100);
  assert.equal(blocked.g.getState().fighters[0].embers, 2, 'a held guard protects the embers');
  assert.ok(!blocked.h.sounds.includes('snuff'));

  const parried = duel();
  bank(parried.g, 2);
  parryOnce(parried.g, 1);
  const [a, b] = parried.g.getState().fighters;
  assert.equal(a.embers, 0, 'the parried attacker loses the embers');
  assert.equal(b.embers, 1, 'and the defender banks one');
});

test('identity: with no embers Guard + Heavy does exactly what it did before: nothing', () => {
  const strip = (f) => ({ ...f, heavyWasDown: false, kindleBuffer: 0 });
  const guardOnly = duel().g,
    both = duel(),
    fresh = duel().g.getState();
  guardOnly.update(1 / HZ, input(['KeyS'], ['KeyS']));
  step(guardOnly, 0.5, ['KeyS']);
  both.g.update(1 / HZ, input(['KeyS'], ['KeyS']));
  both.g.update(1 / HZ, input(['KeyS', 'KeyK'], ['KeyK']));
  step(both.g, 0.5 - 1 / HZ, ['KeyS', 'KeyK']);
  const s = both.g.getState();
  assert.deepEqual(strip(s.fighters[0]), strip(guardOnly.getState().fighters[0]));
  assert.equal(s.fighters[0].attack, null);
  assert.equal(s.fighters[0].blocking, true);
  assert.equal(s.fighters[1].health, fresh.fighters[1].health);
  assert.deepEqual(s.kindle, fresh.kindle);
  assert.ok(!both.h.sounds.includes('kindle') && !both.h.sounds.includes('shoot'));
});

test('identity: a held Heavy never kindles: the strike needs a fresh press under a held guard', () => {
  const { g, h } = duel();
  bank(g, 1);
  step(g, 1, ['KeyA']);
  g.update(1 / HZ, input(['KeyK'], ['KeyK']));
  step(g, 0.3, ['KeyK']);
  step(g, 2.5, ['KeyK', 'KeyS']);
  let s = g.getState();
  assert.equal(s.fighters[0].attack, null, 'the guard holds; a held Heavy does not swing');
  assert.equal(s.fighters[0].blocking, true);
  assert.equal(s.fighters[0].embers, 1);
  assert.equal(s.kindle.strikes, 0);
  assert.equal(h.sounds.filter((name) => name === 'shoot').length, 2, 'two plain heavies in all');
  g.update(1 / HZ, input(['KeyS']));
  g.update(1 / HZ, input(['KeyS', 'KeyK']));
  s = g.getState();
  assert.equal(s.fighters[0].attack?.kindled, 1, 'releasing and pressing Heavy again kindles');
  assert.equal(s.kindle.strikes, 1);
});

test('identity: refused in the air and without stamina, keeping the embers', () => {
  const air = duel();
  bank(air.g, 1);
  air.g.update(1 / HZ, input(['KeyW'], ['KeyW']));
  step(air.g, 0.1);
  assert.equal(air.g.getState().fighters[0].grounded, false);
  kindle(air.g);
  let f = air.g.getState().fighters[0];
  assert.equal(f.attack.type, 'heavy');
  assert.equal(f.attack.kindled, 0, 'an airborne Guard + Heavy is the plain heavy it always was');
  assert.equal(f.attack.damage, HEAVY);
  assert.equal(f.embers, 1);

  const tired = duel();
  bank(tired.g, 1);
  step(tired.g, 1, ['KeyA']);
  step(tired.g, 36, ['KeyS']);
  assert.ok(tired.g.getState().fighters[0].stamina < 1);
  tired.g.update(1 / HZ, input(['KeyS', 'KeyK'], ['KeyK']));
  step(tired.g, 0.2, ['KeyS', 'KeyK']);
  f = tired.g.getState().fighters[0];
  assert.equal(f.attack, null, 'no stamina, no strike');
  assert.equal(f.embers, 1);
  assert.equal(tired.g.getState().kindle.strikes, 0);
  step(tired.g, 3);
  kindle(tired.g);
  assert.equal(tired.g.getState().fighters[0].attack?.kindled, 1, 'rested, the same press works');
});

test('identity: both players kindle with their own keys and the touch buttons reach them', () => {
  const solo = meta.touchControls,
    side = (code) => solo.find((b) => b.code === code).side;
  assert.notEqual(side('KeyS'), side('KeyK'), 'one thumb holds Guard while the other taps Heavy');
  const pair = meta.multiplayerTouchControls;
  for (const [guard, heavy, where] of [
    ['KeyS', 'KeyK', 'left'],
    ['ArrowDown', 'Period', 'right'],
  ]) {
    assert.equal(pair.find((b) => b.code === guard).side, where);
    assert.equal(pair.find((b) => b.code === heavy).side, where);
  }
  for (const index of [0, 1]) {
    const { g } = duel();
    bank(g, 1, index);
    const { guard, heavy } = KEYS[index];
    g.update(1 / 60, input([guard], [guard]));
    g.update(1 / 60, input([guard], [heavy]));
    const s = g.getState();
    assert.equal(s.fighters[index].attack?.kindled, 1, `player ${index + 1} touch tap`);
    assert.equal(s.fighters[index].embers, 0);
    step(g, 0.7);
    assert.equal(g.getState().fighters[1 - index].health, 100 - kindledDamage(1));
  }
});

test('identity: solo play banks, teaches and scores the strike; champions never bank embers', () => {
  for (const lang of ['en', 'zh']) {
    const h = harness({ lang }),
      g = createGame(h.env);
    assert.equal(g.getState().fighters[0].kindles, true);
    assert.equal(g.getState().fighters[1].kindles, false);
    assert.equal(g.getState().kindle.hint, false, 'no prompt before the first ember');
    for (let n = 0; n < HZ * 40 && g.getState().parries === 0; n++) {
      const swing = g.getState().fighters[1].attack,
        ready = swing && swing.phase === 'windup' && swing.startup - swing.age < 0.1,
        keys = ready ? ['KeyS'] : [];
      g.update(1 / HZ, input(keys, keys));
    }
    let s = g.getState();
    assert.equal(s.fighters[0].embers, 1);
    assert.equal(s.kindle.hint, true, 'the first ember shows the prompt');
    assert.ok(h.sounds.includes('ember1'));
    const texts = [],
      ctx = mockContext();
    ctx.fillText = (value) => texts.push(String(value));
    g.draw(ctx);
    assert.ok(
      texts.some((text) =>
        (lang === 'en' ? /HOLD GUARD \(S\).*HEAVY \(K\)/ : /举盾\(S\).*重击\(K\)/).test(text),
      ),
      'the prompt names the keys',
    );
    assert.ok(texts.some((text) => text === (lang === 'en' ? 'EMBERS' : '余烬')));
    const scoreBefore = s.score;
    kindle(g);
    assert.equal(g.getState().kindle.hint, false, 'the prompt leaves once the strike is thrown');
    step(g, 0.7);
    s = g.getState();
    assert.equal(s.fighters[1].health, s.fighters[1].maxHealth - kindledDamage(1));
    assert.equal(s.score, scoreBefore + kindledDamage(1) * 5, 'scored like any other damage');
  }
  const h = harness();
  h.env.progress = { unlocked: () => STAGE_COUNT, unlock() {} };
  const g = createGame(h.env);
  g.update(1 / 60, input([], ['Space']));
  for (let n = 0; n < HZ * 30; n++) {
    const s = g.getState(),
      [a, b] = s.fighters;
    if (s.parries > 0 && a.stun > 0.5) break;
    g.update(1 / HZ, input(Math.abs(a.x - b.x) > 44 ? ['KeyD'] : ['KeyK']));
  }
  const s = g.getState();
  assert.ok(s.parries > 0 && s.fighters[0].stun > 0.5, 'the regent parried the player');
  assert.equal(s.fighters[1].embers, 0);
  assert.equal(s.kindle.hint, false);
  assert.ok(h.sounds.includes('parry'), 'a champion parry still rings the anvil');
  assert.ok(!h.sounds.some((name) => name.startsWith('ember')));
});

test('identity: the prompt times out, returns with the next ember and stops once learned', () => {
  const { g } = duel();
  bank(g, 1);
  assert.equal(g.getState().kindle.hint, true);
  step(g, RULES.kindleHint);
  assert.equal(g.getState().kindle.hint, false, 'it fades on its own');
  parryOnce(g);
  assert.equal(g.getState().fighters[0].embers, 2);
  assert.equal(g.getState().kindle.hint, true, 'an unused blade is prompted again');
  kindle(g);
  step(g, 1.6);
  close(g);
  bank(g, 1);
  assert.equal(g.getState().kindle.hint, false, 'a player who has used it is not told again');
});

test('identity: the prompt leaves with a snuffed blade and is taught to each player separately', () => {
  const snuffed = duel();
  bank(snuffed.g, 1);
  assert.equal(snuffed.g.getState().kindle.hint, true);
  snuffed.g.update(1 / HZ, input(['Comma'], ['Comma']));
  step(snuffed.g, 0.5);
  assert.equal(snuffed.g.getState().fighters[0].embers, 0);
  assert.equal(snuffed.g.getState().kindle.hint, false, 'no ember left to spend, no prompt');

  const { g } = duel();
  bank(g, 1);
  kindle(g);
  assert.equal(g.getState().kindle.hint, false);
  step(g, 1.6);
  close(g);
  bank(g, 1, 1);
  assert.equal(g.getState().kindle.hint, true, 'player 2 has not used it yet and is prompted');
  kindle(g, 1);
  assert.equal(g.getState().kindle.hint, false);
  step(g, 1.6);
  close(g);
  bank(g, 1);
  bank(g, 1, 1);
  assert.equal(g.getState().kindle.hint, false, 'both have learned it');
});

test('identity: embers reset on a new round and on a new instance', () => {
  const { g } = duel();
  bank(g, 2);
  bank(g, 1, 1);
  assert.equal(g.getState().kindle.hint, true);
  for (let n = 0; n < HZ * 60 && g.getState().round === 1; n++) {
    const [a, b] = g.getState().fighters;
    g.update(1 / HZ, input(Math.abs(a.x - b.x) > 35 ? ['KeyJ', 'KeyD'] : ['KeyJ']));
  }
  const s = g.getState();
  assert.equal(s.round, 2);
  assert.equal(s.kindle.hint, false, 'the prompt does not carry into the new round');
  assert.deepEqual(
    s.fighters.map((f) => [f.embers, f.kindleBuffer, f.health]),
    [
      [0, 0, 100],
      [0, 0, 100],
    ],
  );
  const fresh = createGame(harness({ mode: 2 }).env).getState();
  assert.deepEqual(
    fresh.fighters.map((f) => f.embers),
    [0, 0],
  );
  assert.deepEqual(fresh.kindle, { cap: 3, hint: false, strikes: 0, crushes: 0 });
});

test('identity: a plain heavy thrown with embers banked is the old heavy, and they stay banked', () => {
  const { g } = duel();
  bank(g, 3);
  g.update(1 / HZ, input(['KeyK'], ['KeyK']));
  const swing = g.getState().fighters[0].attack;
  assert.equal(swing.kindled, 0);
  assert.equal(swing.damage, HEAVY);
  step(g, 0.7);
  const s = g.getState();
  assert.equal(s.fighters[1].health, 100 - HEAVY);
  assert.equal(s.fighters[0].embers, 3);
  assert.deepEqual([s.kindle.strikes, s.kindle.crushes], [0, 0]);
});

test('identity: mashing Heavy with a flickering guard plays out exactly as before the mechanic', () => {
  const h = harness({ seed: 9 });
  let unlocked = 1;
  h.env.progress = { unlocked: () => unlocked, unlock: (n) => (unlocked = Math.max(unlocked, n)) };
  const g = createGame(h.env);
  let banked = 0;
  for (let n = 0; n < 60 * 75; n++) {
    const s = g.getState();
    if (s.phase !== 'playing' || s.roundPause > 0) break;
    banked = Math.max(banked, s.fighters[0].embers);
    const far = Math.abs(s.fighters[1].x - s.fighters[0].x) > 34,
      keys = far
        ? ['KeyJ', 'KeyK', s.fighters[1].x > s.fighters[0].x ? 'KeyD' : 'KeyA']
        : ['KeyJ', 'KeyK'];
    g.update(1 / 60, input(Math.floor(n / 12) % 2 ? [...keys, 'KeyS'] : keys));
  }
  const s = g.getState();
  assert.ok(banked >= 1, 'the masher parried by accident and held embers');
  assert.equal(s.kindle.strikes, 0, 'but a held Heavy never spends them');
  assert.ok(!h.sounds.includes('kindle'));
  assert.equal(s.phase, 'lost');
  assert.equal(s.remaining.toFixed(5), '23.80833');
  assert.deepEqual(
    s.fighters.map((f) => f.health),
    [0, 21],
  );
  assert.equal(s.score, 490);
  assert.equal(s.parries, 7);
});

test('identity: parry, kindle and crush play out identically at 30, 60 and 120 Hz', () => {
  const run = (hz) => {
    const h = harness({ mode: 2 }),
      g = createGame(h.env);
    const plan = [
      [1.3, ['KeyD', 'ArrowLeft'], []],
      [0.1, ['Period'], []],
      [0.3, [], []],
      [0.3, ['KeyS'], ['KeyS']],
      [1.8, [], []],
      [0.5, ['KeyD', 'ArrowLeft'], []],
      [0.1, ['KeyS', 'ArrowDown'], ['KeyS', 'ArrowDown']],
      [0.1, ['KeyS', 'KeyK', 'ArrowDown'], ['KeyK']],
      [0.7, ['ArrowDown'], []],
      [1.2, [], []],
    ];
    for (const [seconds, held, pressed] of plan) step(g, seconds, held, pressed, hz);
    return { s: g.getState(), sounds: h.sounds };
  };
  const base = run(120);
  assert.equal(base.s.parries, 1);
  assert.deepEqual(base.s.kindle, { cap: 3, hint: false, strikes: 1, crushes: 1 });
  assert.equal(base.s.fighters[1].health, 100 - kindledDamage(1));
  for (const hz of [30, 60]) {
    const { s, sounds } = run(hz);
    assert.deepEqual(s.kindle, base.s.kindle, `${hz} Hz`);
    assert.equal(s.parries, base.s.parries);
    assert.deepEqual(sounds, base.sounds, `${hz} Hz sounds`);
    for (let i = 0; i < 2; i++) {
      assert.equal(s.fighters[i].health, base.s.fighters[i].health, `health ${hz}`);
      assert.equal(s.fighters[i].embers, base.s.fighters[i].embers, `embers ${hz}`);
      assert.ok(Math.abs(s.fighters[i].x - base.s.fighters[i].x) < 1e-3, `x ${hz}`);
      assert.ok(Math.abs(s.fighters[i].stamina - base.s.fighters[i].stamina) < 1e-3, `st ${hz}`);
    }
  }
});

test('identity: every cue of the voice is emitted by a reachable event', () => {
  const { g, h } = duel();
  bank(g, 3);
  parryOnce(g);
  kindle(g, 0, ['ArrowDown']);
  step(g, 1.6, ['ArrowDown']);
  close(g);
  bank(g, 1);
  kindle(g);
  step(g, 1.6);
  close(g);
  bank(g, 1);
  g.update(1 / HZ, input(['Comma'], ['Comma']));
  step(g, 0.5);
  assert.equal(g.getState().phase, 'playing');
  for (const name of Object.keys(meta.audio.cues))
    assert.ok(h.sounds.includes(name), `${name} was emitted`);
  for (const name of new Set(h.sounds))
    assert.ok(
      Object.hasOwn(meta.audio.cues, name) || Object.hasOwn(SHARED_SOUNDS, name),
      `${name} is a declared sound`,
    );
});

function textCanvas() {
  const ctx = mockContext(),
    drawn = [];
  for (const name of ['fillRect', 'strokeRect', 'translate', 'scale', 'moveTo', 'lineTo'])
    ctx[name] = (...args) => args.forEach((value) => assert.ok(Number.isFinite(value), name));
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    drawn.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  return { ctx, drawn };
}
function assertFits(drawn, label) {
  for (const { text, x, y, size, align } of drawn) {
    const width = [...text].reduce(
        (sum, ch) => sum + (CJK.test(ch) || /[（）：，。！·]/.test(ch) ? size : size * 0.62),
        0,
      ),
      left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    assert.ok(left >= 0 && left + width <= 480, `${label}: "${text}" is inside the canvas`);
    assert.ok(y >= 0 && y + size <= 320, `${label}: "${text}" at y ${y}`);
    assert.ok(size >= 9, `${label}: "${text}" is readable`);
    assert.ok(!/undefined|NaN|\[object/.test(text), `${label}: "${text}"`);
  }
}

for (const lang of ['en', 'zh'])
  test(`identity: embers, the prompt, the kindled swing and the crush all draw (${lang})`, () => {
    const { g } = duel({ lang }),
      { ctx, drawn } = textCanvas(),
      has = (pattern) => drawn.some((d) => pattern.test(d.text));
    const snap = () => {
      const before = g.getState();
      g.draw(ctx);
      assert.deepEqual(g.getState(), before, 'drawing changes nothing');
    };
    snap();
    assert.ok(
      has(lang === 'en' ? /^EMBERS$/ : /^余烬$/),
      'the ember pips are labelled from the start',
    );
    bank(g, 3);
    snap();
    assert.ok(has(lang === 'en' ? /EMBER BANKED.*KINDLED STRIKE/ : /余烬入刃.*燃刃一击/));
    kindle(g, 0, ['ArrowDown']);
    step(g, 0.2, ['ArrowDown']);
    assert.equal(g.getState().fighters[0].attack.phase, 'windup');
    snap();
    assert.ok(has(lang === 'en' ? /^KINDLED STRIKE$/ : /^燃刃一击$/), 'the action line names it');
    for (let n = 0; n < 60 && g.getState().kindle.crushes === 0; n++) {
      g.update(1 / HZ, input(['ArrowDown']));
      snap();
    }
    assert.equal(g.getState().kindle.crushes, 1);
    for (let n = 0; n < 50; n++) {
      g.update(1 / HZ, input());
      snap();
    }
    assert.ok(has(lang === 'en' ? /GUARD BROKEN/ : /防御破除/));
    assertFits(drawn, lang);
    for (const { text } of drawn)
      if (lang === 'en') assert.ok(!CJK.test(text), `English screen shows "${text}"`);
      else assert.ok(!/[A-Za-z]{3,}/.test(text), `Chinese screen shows "${text}"`);
    const menu = harness({ lang });
    menu.env.progress = { unlocked: () => 6, unlock() {} };
    const select = textCanvas();
    createGame(menu.env).draw(select.ctx);
    assert.ok(
      select.drawn.some((d) => (lang === 'en' ? /kindled strike/ : /燃刃一击/).test(d.text)),
      'the stage select mentions the kindled strike',
    );
    assertFits(select.drawn, `${lang} select`);
  });

test('identity: the opening frame already shows the ember-lit hall, not the old navy one', () => {
  const colours = new Set(),
    ctx = mockContext();
  const record = (value) =>
    typeof value === 'string' && colours.add(value.slice(0, 7).toLowerCase());
  const target = new Proxy(ctx, {
    set(inner, key, value) {
      if (key === 'fillStyle' || key === 'strokeStyle') record(value);
      inner[key] = value;
      return true;
    },
  });
  createGame(harness().env).draw(target);
  for (const old of ['#151f2e', '#222938', '#67d6c1', '#162132']) assert.ok(!colours.has(old), old);
  for (const ember of ['#120d0b', '#ff8a3a', '#ffd27a']) assert.ok(colours.has(ember), ember);
});

function kindleBot(s, n) {
  const [a, b] = s.fighters,
    swing = b.attack,
    dist = Math.abs(a.x - b.x);
  if (swing && swing.phase === 'windup' && swing.startup - swing.age < 0.1 && dist < 80)
    return input(['KeyS'], ['KeyS']);
  if (a.embers > 0 && !a.attack && a.stun === 0 && dist < 50)
    return n % 2 ? input(['KeyS', 'KeyK'], ['KeyK']) : input(['KeyS']);
  return input(dist > 40 ? [b.x > a.x ? 'KeyD' : 'KeyA'] : []);
}
for (const [mode, seed] of [
  [2, 5],
  [2, 23],
  [1, 7],
])
  test(`identity: a long seeded run that uses the strike stays finite and bounded (mode ${mode}, seed ${seed})`, () => {
    const h = harness({ mode, seed }),
      g = createGame(h.env),
      random = seeded(seed + 500),
      rival = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Comma', 'Period'];
    let held = [],
      strikes = 0,
      frozen = null;
    for (let n = 0; n < 60 * 240; n++) {
      const s = g.getState();
      if (n % 20 === 0) held = rival.filter(() => random() < 0.3);
      const mine = kindleBot(s, n);
      g.update(1 / 60, {
        held: (...codes) => mine.held(...codes) || codes.some((code) => held.includes(code)),
        pressed: (...codes) => mine.pressed(...codes),
        pointer: mine.pointer,
      });
      const now = g.getState();
      assert.equal(JSON.stringify(JSON.parse(JSON.stringify(now))), JSON.stringify(now));
      for (const f of now.fighters) {
        for (const key of ['x', 'y', 'vx', 'vy', 'health', 'stamina', 'embers', 'kindleBuffer'])
          assert.ok(Number.isFinite(f[key]), key);
        assert.ok(Number.isInteger(f.embers) && f.embers >= 0 && f.embers <= RULES.emberCap);
        assert.ok(f.kindleBuffer >= 0 && f.kindleBuffer <= RULES.kindleBuffer);
        assert.ok(f.health >= 0 && f.health <= f.maxHealth);
        if (f.attack) assert.ok(f.attack.kindled >= 0 && f.attack.kindled <= RULES.emberCap);
      }
      assert.ok(now.particles <= 100);
      assert.ok(now.kindle.strikes >= strikes && now.kindle.crushes <= now.kindle.strikes);
      assert.ok(Number.isFinite(now.score) && now.score >= 0);
      strikes = now.kindle.strikes;
      if (frozen) assert.deepEqual(now, frozen, 'frozen after the end');
      else if (now.phase !== 'playing') frozen = now;
      if (n % 45 === 0) g.draw(mockContext());
    }
    assert.ok(strikes > 0, 'the run really used the kindled strike');
    assert.ok(h.ends.length <= 1);
    assert.equal(h.ends.length, frozen ? 1 : 0);
  });
