import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/bubble-pop.js';
import { LEVELS } from '../src/games/bubble-pop-levels.js';
import { trace } from '../src/games/bubble-pop-aim.js';
import {
  AIM_MAX,
  AIM_MIN,
  CREATURE,
  LIMIT,
  PUFFER,
  ROW_H,
  deepest,
  neighbors,
  resolveBubble,
} from '../src/games/bubble-pop-rules.js';
import {
  BLOW_KEY,
  BLOW_TIME,
  CUE_LIMIT,
  SPRAY_LIMIT,
  TANK_AT,
  TANK_FULL,
} from '../src/games/bubble-pop-tank.js';
import { voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const COUNT = LEVELS.length;
const CJK = /[㐀-鿿]/;
const SILENT = { sound() {} };
const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;
const OWN_CUES = ['popMid', 'popBig', 'plink', 'tankFull', 'blow', 'creak', 'refuse'];
const TANK_TAP = {
  x: TANK_AT.x + TANK_AT.w / 2,
  y: TANK_AT.y + TANK_AT.h / 2,
  down: true,
  clicked: true,
};

function openLevel(level, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  const store = { unlocked: level };
  h.env.progress = {
    unlocked: () => store.unlocked,
    unlock: (n) => {
      store.unlocked = Math.max(store.unlocked, n);
    },
  };
  const g = createGame(h.env);
  if (level > 1) g.update(1 / 60, input([], ['Space']));
  return { ...h, g, store };
}
const busy = (s) =>
  Boolean(
    s.shot ||
    s.capture ||
    s.ceilingMotion ||
    s.blow ||
    s.transition > 0 ||
    s.pressureWarning > 0 ||
    s.popped.length ||
    (s.shotBudget && s.shotsLeft <= 0),
  );
const pointerAt = (angle) => ({
  x: 240 + Math.cos(angle) * 120,
  y: 297 + Math.sin(angle) * 120,
  down: true,
  clicked: true,
});
function outcome(s, a, color) {
  const { plan } = trace(s, a);
  if (!plan) return null;
  const copy = {
    board: s.board.map((r) => r.slice()),
    obstacles: s.obstacles,
    ceiling: s.ceiling,
    popped: [],
    score: 0,
    combo: 0,
    freed: 0,
  };
  const removed = resolveBubble(copy, plan.row, plan.col, color, SILENT);
  let same = 0;
  for (const [r, c] of neighbors(plan.row, plan.col)) if (copy.board[r][c] === color) same++;
  const low = s.board.reduce((n, row, i) => (row.includes(CREATURE) ? i : n), -1);
  const above = (b) =>
    b
      .slice(0, low + 1)
      .flat()
      .filter((v) => v >= 0).length;
  const kinds = (kind) => copy.popped.filter((p) => p.kind === kind);
  return {
    removed,
    above: low < 0 ? 0 : above(s.board) - above(copy.board),
    same,
    freed: copy.freed,
    row: plan.row,
    col: plan.col,
    dropped: kinds('detach').length,
    crabsDropped: kinds('detach').filter((p) => p.color === CREATURE).length,
    blasted: kinds('blast').length,
    swam: kinds('swim').length,
    cleared: copy.board.flat().every((v) => v < 0),
  };
}
function candidates(s, step = 0.02) {
  const found = [];
  for (const swap of s.current === s.next ? [false] : [false, true]) {
    const line = [];
    for (let a = AIM_MIN; a <= AIM_MAX + 1e-9; a += step) {
      const result = outcome(s, a, swap ? s.next : s.current);
      line.push(result && { ...result, a, swap });
    }
    line.forEach((c, i) => {
      if (!c) return;
      const twin = (o) => Boolean(o) && o.row === c.row && o.col === c.col;
      found.push({ ...c, sturdy: twin(line[i - 1]) && twin(line[i + 1]) });
    });
  }
  return found;
}
const good = (c) =>
  c.above * 5 + c.freed * 200 + c.removed * 10 - (c.removed ? 0 : 25) + c.same * 6 - c.row * 0.5;
const waste = (c) => -c.removed * 100 - c.row;
const cut = (c) => (c.cleared ? -1000 : c.dropped * 50 + c.removed);
const plain = (c) => (c.removed && !c.dropped && !c.cleared ? 100 - c.removed : -1000);
function best(options, score) {
  const sturdy = options.filter((c) => c.sturdy),
    pool = sturdy.length ? sturdy : options;
  return pool.reduce((a, c) => (!a || score(c) > score(a) ? c : a), null);
}

function settle(g, hz = 60) {
  for (let f = 0; f < hz * 30; f++) {
    const s = g.getState();
    if (s.phase !== 'playing' || (!busy(s) && !s.queuedFire)) return s;
    g.update(1 / hz, input());
  }
  assert.fail('the table never settled');
}
function shoot(g, score, hz = 60, step = 0.02) {
  const before = settle(g, hz),
    aimed = best(candidates(before, step), score);
  if (aimed.swap) g.update(1 / hz, input([], ['KeyX']));
  g.update(1 / hz, input([], [], pointerAt(aimed.a)));
  for (let f = 0; f < hz * 10 && g.getState().shots === before.shots; f++)
    g.update(1 / hz, input());
  const fired = g.getState();
  assert.equal(fired.shots, before.shots + 1, 'the chosen shot was fired');
  const choice = outcome(before, fired.lastShotAngle, aimed.swap ? before.next : before.current);
  for (let f = 0; f < hz * 10 && (g.getState().shot || g.getState().capture); f++)
    g.update(1 / hz, input());
  const landed = g.getState();
  return { aimed, choice, before, landed, after: settle(g, hz) };
}
function fillTank(g, hz = 60) {
  for (let n = 0; n < 40; n++) {
    const s = settle(g, hz);
    if (s.air >= TANK_FULL) return s;
    assert.equal(s.phase, 'playing');
    shoot(g, cut, hz);
  }
  assert.fail('the tank never filled');
}
function lowerPusher(g, rows = 1, hz = 60) {
  const target = settle(g, hz).ceilingStart + rows * ROW_H - 1e-6;
  for (let n = 0; n < 60; n++) {
    const s = settle(g, hz);
    assert.equal(s.phase, 'playing', 'the pusher came down without ending the cavern');
    if (s.ceiling >= target) return s;
    shoot(g, waste, hz);
  }
  assert.fail('the pusher never moved');
}
function armed(level = 1, options = {}) {
  const run = openLevel(level, options);
  fillTank(run.g);
  const state = lowerPusher(run.g);
  assert.equal(state.air, TANK_FULL);
  assert.equal(state.tank.ready, true);
  return { ...run, state };
}
const press = (g, ...codes) => g.update(1 / 60, input([], codes));
const spent = (s) => s.blowBacks + s.holdBacks;
function untilWarning(g, hz = 60) {
  for (let n = 0; n < 80; n++) {
    const s = settle(g, hz);
    if (s.phase !== 'playing') return s;
    const choice = best(candidates(s), waste);
    g.update(1 / hz, input([], [], pointerAt(choice.a)));
    for (let f = 0; f < hz * 12; f++) {
      const now = g.getState();
      if (now.pressureWarning > 0 || now.phase !== 'playing') return now;
      if (f > 5 && !busy(now) && !now.queuedFire) break;
      g.update(1 / hz, input());
    }
  }
  assert.fail('the pusher never warned');
}
const core = (s) => ({
  air: s.air,
  ceiling: s.ceiling,
  misses: s.misses,
  score: s.score,
  shots: s.shots,
  blowBacks: s.blowBacks,
  holdBacks: s.holdBacks,
  board: s.board,
});
const textWidth = (text, size) =>
  [...text].reduce((w, c) => w + (CJK.test(c) || c === '·' ? size : size * 0.6), 0);
function textRecorder() {
  const ctx = mockContext(),
    texts = [];
  ctx.fillText = (text, x, y) =>
    texts.push({
      text: String(text),
      x,
      y,
      size: parseInt(ctx.font.match(/(\d+)px/)[1], 10),
      align: ctx.textAlign,
    });
  return { ctx, texts };
}
function drawnTexts(g) {
  const { ctx, texts } = textRecorder();
  g.draw(ctx);
  for (const t of texts) {
    const w = textWidth(t.text, t.size),
      left = t.align === 'center' ? t.x - w / 2 : t.align === 'right' ? t.x - w : t.x;
    assert(left >= -0.5 && left + w <= 480.5, `"${t.text}" stays on the canvas`);
    assert(t.y >= 0 && t.y <= 312, `"${t.text}" stays on the canvas vertically`);
  }
  return texts.map((t) => t.text);
}

test('identity: the signature and the voice are declared, well formed and as assigned', () => {
  assert.deepEqual(meta.signature.name, { en: 'Blow-back tank', zh: '回气罐' });
  const { en, zh } = meta.signature.description;
  assert(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert(CJK.test(zh) && !CJK.test(en) && zh.length <= 70);
  assert(/anchor/i.test(en) && /\bB\b/.test(en) && /pusher/i.test(en) && /each cavern/i.test(en));
  assert(/锚/.test(zh) && /B/.test(zh) && /推板/.test(zh) && /每座洞穴/.test(zh));
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sine');
  assert.equal(meta.audio.pitch, 1.6);
  for (const cue of OWN_CUES) assert(Object.hasOwn(meta.audio.cues, cue), `cue ${cue}`);
  assert.equal(BLOW_KEY, 'KeyB');
  const button = meta.touchControls.find((b) => b.code === BLOW_KEY);
  assert(button && TOUCH_CODE.test(button.code) && button.side === 'right');
  assert(button.label.en.length <= 6 && CJK.test(button.label.zh) && button.label.zh.length <= 3);
  assert(!['Escape', 'KeyP', 'KeyR'].includes(BLOW_KEY));
  const row = meta.keys.find((k) => /^B\b/.test(k.keys.en));
  assert(
    row && /tank/i.test(row.label.en) && /气罐/.test(row.label.zh) && /^B\b/.test(row.keys.zh),
  );
  assert(/air tank/i.test(meta.description.en) && /press B/.test(meta.description.en));
  assert(/气罐/.test(meta.description.zh) && /按 B/.test(meta.description.zh));
});

test('identity: a new cavern shows an empty tank in the state, the status line and on the canvas', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = openLevel(1, { lang });
    const s = g.getState();
    assert.deepEqual(s.tank, { air: 0, full: TANK_FULL, ready: false, refusal: 'low' });
    assert.equal(s.air, 0);
    assert.equal(spent(s), 0);
    assert.equal(s.ceilingStart, s.ceiling);
    assert(s.status.en.endsWith(`· Air 0/${TANK_FULL}`), s.status.en);
    assert(s.status.zh.endsWith(`· 气罐 0/${TANK_FULL}`), s.status.zh);
    const texts = drawnTexts(g);
    assert(texts.includes(lang === 'zh' ? '气罐' : 'AIR'));
    assert(texts.includes(`0/${TANK_FULL}`));
    assert(texts.some((t) => (lang === 'zh' ? /掉落的泡泡为气罐充气/ : /FILL THE TANK/).test(t)));
    assert(!texts.includes('B'), 'no key prompt while the tank cannot be used');
    JSON.stringify(s);
  }
});

test('identity: only capsules that fall from a cut anchor fill the tank, one unit each', () => {
  let cuts = 0,
    plains = 0,
    misses = 0;
  for (const seed of [1, 2, 3]) {
    const { g, sounds } = openLevel(2, { seed });
    for (const policy of [plain, waste, cut, plain, cut, waste, cut]) {
      const s = settle(g);
      if (s.phase !== 'playing' || s.level !== 2) break;
      const options = candidates(s);
      if (policy === plain && plain(best(options, plain)) < 0) continue;
      const heard = sounds.length,
        { choice, before, after } = shoot(g, policy);
      if (after.level !== 2) break;
      const expected = Math.min(TANK_FULL, before.air + choice.dropped);
      assert.equal(after.air, expected, `seed ${seed}: ${choice.dropped} dropped`);
      if (choice.dropped) {
        cuts++;
        assert(sounds.slice(heard).includes('plink'), 'dropped capsules plink');
        assert.equal(after.tank.air, expected);
      } else {
        assert(!sounds.slice(heard).includes('plink'));
        if (choice.removed) plains++;
        else misses++;
      }
    }
  }
  assert(
    cuts >= 3 && plains >= 2 && misses >= 3,
    `${cuts} cuts, ${plains} matches, ${misses} misses`,
  );
});

test('identity: B on a full tank shoves the pusher back one row and empties the tank', () => {
  const { g, sounds, ends } = armed(1);
  shoot(g, waste);
  const before = settle(g);
  assert.equal(before.misses, 1);
  assert.equal(before.ceiling, before.ceilingStart + ROW_H);
  assert(before.status.en.endsWith('· Tank full: B blows the pusher back'), before.status.en);
  assert(before.status.zh.endsWith('· 气罐已满：按 B 顶回推板'), before.status.zh);
  const heard = sounds.length;
  press(g, BLOW_KEY);
  const during = g.getState();
  assert.equal(during.air, 0);
  assert.equal(during.misses, 1, 'the miss gauge is untouched');
  assert.equal(during.blowBacks, 1);
  assert(during.blow && during.ceiling < before.ceiling && during.ceiling > before.ceilingStart);
  assert.deepEqual(sounds.slice(heard), ['blow']);
  assert(during.status.en.endsWith('· Blowing the pusher back'));
  assert(during.spray.length > 0 && during.spray.length <= SPRAY_LIMIT);
  let last = during.ceiling,
    frames = 1;
  while (g.getState().blow) {
    g.update(1 / 60, input());
    const now = g.getState().ceiling;
    assert(now <= last + 1e-9, 'the pusher only rises during a blow-back');
    last = now;
    frames++;
  }
  assert(Math.abs(frames / 60 - BLOW_TIME) <= 1 / 60 + 1e-9, `${frames} frames`);
  const after = g.getState();
  assert.equal(after.ceiling, after.ceilingStart);
  assert.equal(after.score, before.score, 'a blow-back pays no score');
  assert.equal(after.shots, before.shots);
  assert.deepEqual(after.board, before.board);
  assert.equal(after.tank.refusal, 'low');
  assert.equal(ends.length, 0);
});

test('identity: the Blow touch button and a tap on the tank are the same route, and neither aims nor fires', () => {
  const code = meta.touchControls.find((b) => /Blow/.test(b.label.en)).code;
  const viaTouch = armed(1, { seed: 2 });
  viaTouch.g.update(1 / 60, input([], [code]));
  assert.equal(viaTouch.g.getState().blowBacks, 1);
  const viaTap = armed(1, { seed: 2 });
  const before = viaTap.state;
  viaTap.g.update(1 / 60, input([], [], TANK_TAP));
  for (let f = 0; f < 20; f++)
    viaTap.g.update(1 / 60, input([], [], { ...TANK_TAP, clicked: false }));
  const held = viaTap.g.getState();
  assert.equal(held.blowBacks, 1);
  assert.equal(held.shots, before.shots, 'the tap did not launch a capsule');
  assert.equal(held.aimTarget, before.aimTarget, 'the tap did not aim');
  assert(Math.abs(held.angle - before.angle) < 1e-6);
  assert.equal(held.queuedFire, false);
  assert.deepEqual(core(settle(viaTap.g)), core(settle(viaTouch.g)));
  viaTap.g.update(1 / 60, input());
  viaTap.g.update(1 / 60, input([], [], pointerAt(-1.4)));
  assert(
    Math.abs(viaTap.g.getState().aimTarget + 1.4) < 1e-9,
    'a new press on the table aims again',
  );
  const field = armed(1, { seed: 2 });
  field.g.update(1 / 60, input([], [], pointerAt(-1.4)));
  assert.equal(settle(field.g).blowBacks, 0, 'a tap on the table never releases the tank');
  assert.equal(field.g.getState().shots, field.state.shots + 1);
});

test('identity: a tank that is not full, a pusher at its start and a busy table are refused at no cost', () => {
  const low = openLevel(1);
  for (let n = 0; n < 5; n++) {
    const before = low.g.getState();
    press(low.g, BLOW_KEY);
    const after = low.g.getState();
    assert.deepEqual(core(after), core(before));
    assert.equal(after.tankNote, 'low');
    assert.equal(low.sounds.at(-1), 'refuse');
  }
  assert.equal(low.sounds.filter((n) => n === 'refuse').length, 5);
  assert(drawnTexts(low.g).some((t) => /TANK 0\/\d · CUT AN ANCHOR/.test(t)));

  const home = openLevel(1);
  const full = fillTank(home.g);
  assert.equal(full.ceiling, full.ceilingStart);
  assert.deepEqual(full.tank, { air: TANK_FULL, full: TANK_FULL, ready: false, refusal: 'home' });
  assert(full.status.en.endsWith('· Tank full, kept for a pusher warning'));
  assert(full.status.zh.endsWith('· 气罐已满，留待推板警告'));
  for (const route of [input([], [BLOW_KEY]), input([], [], TANK_TAP)]) {
    home.g.update(1 / 60, route);
    home.g.update(1 / 60, input());
    const after = home.g.getState();
    assert.deepEqual(core(after), core(full), 'a refusal changes nothing');
    assert.equal(after.tankNote, 'home');
    assert.equal(home.sounds.at(-1), 'refuse');
  }
  const homeTexts = drawnTexts(home.g);
  assert(homeTexts.some((t) => /PUSHER AT ITS START · SAVE IT FOR A WARNING/.test(t)));
  assert(homeTexts.includes('FULL') && !homeTexts.includes('B'));

  const flying = armed(1, { seed: 3 });
  press(flying.g, 'Space');
  assert(flying.g.getState().shot);
  assert.equal(flying.g.getState().tank.ready, false);
  press(flying.g, BLOW_KEY);
  assert.equal(flying.g.getState().blowBacks, 0);
  assert.equal(flying.g.getState().air, TANK_FULL);
  assert.equal(flying.g.getState().tankNote, 'wait');
  assert.equal(flying.sounds.at(-1), 'refuse');

  const moving = openLevel(1, { seed: 3 });
  fillTank(moving.g);
  lowerPusher(moving.g);
  untilWarning(moving.g);
  let caught = 0;
  for (let f = 0; f < 200 && !caught; f++) {
    const now = moving.g.getState();
    if (now.ceilingMotion && now.pressureWarning <= 0) {
      assert.equal(now.tank.ready, false);
      press(moving.g, BLOW_KEY);
      assert.equal(spent(moving.g.getState()), 0, 'no blow-back while the pusher is moving');
      assert.equal(moving.g.getState().air, TANK_FULL);
      assert.equal(moving.g.getState().tankNote, 'wait');
      caught++;
    } else moving.g.update(1 / 60, input());
  }
  assert.equal(caught, 1);
  const settled = settle(moving.g);
  assert.equal(settled.ceiling, settled.ceilingStart + 2 * ROW_H);
  assert.equal(settled.tank.ready, true, 'the tank is ready again once the pusher has stopped');
  press(moving.g, BLOW_KEY);
  assert.equal(moving.g.getState().blowBacks, 1);
});

test('identity: B during the pusher warning spends the tank to stop the move, even at the start', () => {
  for (const route of ['key', 'tap']) {
    const { g, sounds } = openLevel(1, { seed: 2 });
    fillTank(g);
    const warned = untilWarning(g);
    assert.equal(warned.ceiling, warned.ceilingStart, 'the pusher has not moved yet');
    assert(warned.ceilingMotion && warned.pressureWarning > 0);
    assert.equal(warned.tank.ready, true);
    assert(warned.status.en.endsWith('· Tank full: B stops the pusher now'), warned.status.en);
    assert(warned.status.zh.endsWith('· 气罐已满：立刻按 B 顶住推板'), warned.status.zh);
    const texts = drawnTexts(g);
    assert(texts.includes('PUSHER WARNING · B BLOWS IT BACK NOW') && texts.includes('B'));
    const heard = sounds.length;
    g.update(1 / 60, route === 'key' ? input([], [BLOW_KEY]) : input([], [], TANK_TAP));
    const held = g.getState();
    assert.equal(held.ceilingMotion, null);
    assert.equal(held.pressureWarning, 0);
    assert.equal(held.air, 0);
    assert.equal(held.holdBacks, 1);
    assert.equal(held.blowBacks, 0);
    assert.equal(held.shots, warned.shots, `the ${route} did not launch a capsule`);
    assert.deepEqual(sounds.slice(heard), ['blow']);
    assert(drawnTexts(g).includes('BLOW-BACK! THE PUSHER IS HELD WHERE IT WAS'));
    for (let f = 0; f < 120; f++) g.update(1 / 60, input());
    const after = g.getState();
    assert.equal(after.ceiling, after.ceilingStart, 'the pusher stayed where it was');
    assert.equal(after.misses, 0);
    assert(!sounds.slice(heard).includes('creak'));
    press(g, BLOW_KEY);
    assert.equal(spent(g.getState()), 1, 'the tank is empty again');
    assert.equal(g.getState().tankNote, 'low');
  }
  const idle = openLevel(1, { seed: 2 });
  fillTank(idle.g);
  untilWarning(idle.g);
  const moved = settle(idle.g);
  assert.equal(
    moved.ceiling,
    moved.ceilingStart + ROW_H,
    'without B the same warning moves the pusher',
  );
  assert(idle.sounds.includes('creak'));
  const empty = openLevel(1, { seed: 2 });
  const before = untilWarning(empty.g);
  assert.equal(before.tank.ready, false);
  assert(drawnTexts(empty.g).includes('PUSHER WARNING'));
  press(empty.g, BLOW_KEY);
  assert.equal(empty.g.getState().tankNote, 'low');
  assert.equal(
    settle(empty.g).ceiling,
    before.ceilingStart + ROW_H,
    'an unfilled tank stops nothing',
  );
});

test('identity: once B stops the pusher the launcher opens at once and the capsule lands where the guide says', () => {
  let landings = 0;
  for (const seed of [1, 2, 3, 4]) {
    const { g } = openLevel(3, { seed });
    fillTank(g);
    const warned = untilWarning(g);
    assert.equal(warned.tank.ready, true);
    press(g, 'Space');
    assert.equal(g.getState().shot, null, 'the launcher is shut while the pusher warns');
    g.update(1 / 60, input([], [BLOW_KEY, 'Space']));
    assert.equal(g.getState().holdBacks, 1);
    assert.equal(
      g.getState().shots,
      warned.shots + 1,
      'the same press launches once the move is off',
    );
    const fired = g.getState(),
      after = settle(g),
      plan = outcome(warned, fired.lastShotAngle, warned.current);
    assert.equal(after.ceiling, warned.ceiling);
    if (!plan.removed) {
      assert.equal(after.board[plan.row][plan.col], warned.current, `seed ${seed}`);
      landings++;
    } else assert(after.score > warned.score);
  }
  assert(landings >= 2, `${landings} capsules landed in the socket the guide showed`);
});

test('identity: a tank held as insurance stops the move that would have lost the cavern', () => {
  const lastStand = (seed, save) => {
    const { g, ends } = openLevel(1, { seed });
    fillTank(g);
    for (let n = 0; n < 40; n++) {
      const warned = untilWarning(g);
      if (warned.phase !== 'playing') return { fatal: false };
      if (LIMIT - deepest(warned) > ROW_H) continue;
      if (save) press(g, BLOW_KEY);
      for (let f = 0; f < 150; f++) g.update(1 / 60, input());
      return { fatal: true, state: g.getState(), ends };
    }
    return { fatal: false };
  };
  let stands = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const lost = lastStand(seed, false);
    if (!lost.fatal) continue;
    stands++;
    assert.equal(lost.state.phase, 'lost', `seed ${seed}: the move crosses the line`);
    assert.equal(lost.state.reason, 'line');
    assert.equal(lost.state.air, TANK_FULL, 'with a full tank still unspent');
    const saved = lastStand(seed, true);
    assert.equal(saved.state.phase, 'playing', `seed ${seed}: the tank stopped it`);
    assert.equal(saved.state.air, 0);
    assert.equal(saved.state.holdBacks, 1);
    assert.equal(saved.ends.length, 0);
  }
  assert(stands >= 3, `${stands} of six seeds came down to a last warning`);
});

test('identity: holding B does nothing more, and B never swaps, aims or fires', () => {
  const { g, state } = armed(1, { seed: 4 });
  const held = input([BLOW_KEY], []);
  for (let f = 0; f < 90; f++) g.update(1 / 60, held);
  assert.deepEqual(core(g.getState()), core(state), 'a held key is not a press');
  press(g, BLOW_KEY);
  for (let f = 0; f < 90; f++) g.update(1 / 60, input([BLOW_KEY], [BLOW_KEY]));
  const after = settle(g);
  assert.equal(after.blowBacks, 1, 'one tank pays for one blow-back however long B is mashed');
  assert.equal(after.shots, state.shots);
  assert.equal(after.current, state.current);
  assert.equal(after.next, state.next);
  assert(Math.abs(after.angle - state.angle) < 1e-6);
});

test('identity: a full tank banks nothing more, so the air a cut drops beyond it is lost', () => {
  let spills = 0;
  for (const seed of [1, 2, 3]) {
    const { g } = openLevel(27, { seed });
    let wasted = 0;
    for (let n = 0; n < 30; n++) {
      const s = settle(g);
      if (s.level !== 27 || s.phase !== 'playing') break;
      const { choice, before, landed } = shoot(g, (c) => c.dropped * 50 + c.removed);
      if (!choice.dropped) continue;
      const gain = Math.min(choice.dropped, TANK_FULL - before.air);
      assert.equal(landed.air, before.air + gain);
      assert.equal(landed.airWasted, before.airWasted + choice.dropped - gain);
      assert.equal(landed.tankNote, gain ? (landed.air === TANK_FULL ? 'full' : 'gain') : 'spill');
      assert(landed.score - before.score >= choice.dropped * 35, 'the drop still scores');
      wasted += choice.dropped - gain;
      if (!gain) {
        spills++;
        if (landed.phase === 'playing')
          assert(drawnTexts(g).some((t) => /TANK ALREADY FULL/.test(t)));
      }
    }
    assert(wasted > 0, `seed ${seed}: air was dropped past a full tank`);
  }
  assert(spills > 0, 'a cut landed on a tank that was already full');
});

test('identity: spending the tank buys a row that the same play without it never gets, at the price of the tank', () => {
  const survive = (useTank) => {
    const { g, ends } = armed(1, { seed: 5 });
    shoot(g, waste);
    shoot(g, waste);
    if (useTank) {
      press(g, BLOW_KEY);
      settle(g);
    }
    const start = g.getState();
    let shots = 0;
    while (g.getState().phase === 'playing' && shots < 80) {
      shoot(g, waste);
      shots++;
    }
    assert.equal(g.getState().phase, 'lost');
    assert.equal(ends.length, 1);
    return { start, shots };
  };
  const kept = survive(false),
    spent = survive(true);
  assert.equal(kept.start.misses, 2);
  assert.equal(spent.start.misses, 2, 'the miss gauge is left alone');
  assert.equal(kept.start.ceiling - spent.start.ceiling, ROW_H);
  assert.equal(LIMIT - deepest(spent.start) - (LIMIT - deepest(kept.start)), ROW_H);
  assert(spent.shots > kept.shots, `${spent.shots} shots against ${kept.shots}`);
  assert.equal(spent.start.air, 0, 'and the price is the whole tank');
  assert.equal(kept.start.air, TANK_FULL);
});

test('identity: a release is worth one row however far the pusher has come, and a tank cannot be farmed', () => {
  const { g, state } = armed(1, { seed: 6 });
  for (let n = 0; n < state.maxMisses; n++) shoot(g, waste);
  const twoDown = settle(g);
  assert.equal(twoDown.ceiling, twoDown.ceilingStart + 2 * ROW_H, 'the pusher moved again');
  press(g, BLOW_KEY);
  const after = settle(g);
  assert.equal(after.ceiling, after.ceilingStart + ROW_H, 'a release is worth one row, never two');
  assert.equal(after.air, 0);
  for (let n = 0; n < 6; n++) press(g, BLOW_KEY);
  assert.equal(settle(g).ceiling, after.ceiling, 'an empty tank buys nothing');
  assert.equal(g.getState().blowBacks, 1);
  const widestGauge = Math.max(...LEVELS.map((level) => level.misses));
  assert(
    TANK_FULL > widestGauge,
    'a capsule stacked to be dropped is a miss first, so a tank costs more misses than its row returns',
  );
});

test('identity: the tank starts empty on the next cavern, from the cavern select and in a new game', () => {
  const run = openLevel(1, { seed: 2 });
  fillTank(run.g);
  for (let n = 0; n < 80 && run.g.getState().level === 1; n++) shoot(run.g, good);
  const next = settle(run.g);
  assert.equal(next.level, 2);
  assert.equal(next.air, 0);
  assert.equal(next.airWasted, 0);
  assert.equal(next.blowBacks, 0);
  assert.equal(next.blow, null);
  assert.equal(next.tankNote, '');
  assert.deepEqual(next.spray, []);
  assert.deepEqual(next.cues, []);
  assert.equal(next.ceilingStart, LEVELS[1].drop * ROW_H);
  assert.equal(next.tank.refusal, 'low');

  const spentThenRetry = armed(1, { seed: 2 });
  press(spentThenRetry.g, BLOW_KEY);
  assert.equal(settle(spentThenRetry.g).blowBacks, 1);
  const retry = openLevel(1, { seed: 2 }).g.getState();
  assert.equal(retry.air, 0);
  assert.equal(retry.blowBacks, 0);
  assert.equal(retry.ceiling, retry.ceilingStart);

  const picked = openLevel(26).g.getState();
  assert.equal(picked.air, 0);
  assert.equal(picked.ceilingStart, 2 * ROW_H);
  assert.equal(picked.ceiling, picked.ceilingStart);
});

const BEFORE_THE_TANK = {
  1: { score: 1850, shots: 12, frames: 2176 },
  8: { score: 2585, shots: 17, frames: 2799 },
  21: { score: 2055, shots: 13, frames: 2287 },
  30: { score: 4005, shots: 8, frames: 1150 },
};
test('identity: a player who never releases the tank gets the scores and timing recorded before it existed', () => {
  for (const [level, old] of Object.entries(BEFORE_THE_TANK)) {
    const { g } = openLevel(Number(level), { seed: 5 });
    let idle = 0,
      frames = 0,
      filled = 0;
    for (; frames < 60 * 300; frames++) {
      const s = g.getState();
      if (s.phase !== 'playing' || s.level !== Number(level)) break;
      filled = Math.max(filled, s.air);
      assert.equal(spent(s), 0);
      assert.equal(s.ceiling >= s.ceilingStart, true);
      if (
        s.shot ||
        s.capture ||
        s.ceilingMotion ||
        s.transition > 0 ||
        s.pressureWarning > 0 ||
        s.popped.some((p) => p.z < 24.001) ||
        s.queuedFire
      ) {
        idle = 0;
        g.update(1 / 60, input());
        continue;
      }
      idle += 1 / 60;
      if (idle < 0.25) {
        g.update(1 / 60, input());
        continue;
      }
      const choice = candidates(s).reduce((a, c) => (!a || good(c) > good(a) ? c : a), null);
      if (choice.swap) g.update(1 / 60, input([], ['KeyX']));
      g.update(1 / 60, input([], [], pointerAt(choice.a)));
      idle = 0;
    }
    const end = g.getState();
    assert.deepEqual(
      { score: end.score, shots: end.shots, frames },
      old,
      `cavern ${level} plays as it did before the tank`,
    );
    assert(filled > 0, `cavern ${level}: the tank filled along the way and changed nothing`);
  }
});

test('identity: the same shots and the same release give the same game at 30, 60 and 120 Hz', () => {
  for (const [level, seed] of [
    [1, 7],
    [22, 7],
  ]) {
    const results = [30, 60, 120].map((hz) => {
      const { g } = openLevel(level, { seed });
      fillTank(g, hz);
      lowerPusher(g, 1, hz);
      shoot(g, waste, hz);
      g.update(1 / hz, input([], [BLOW_KEY]));
      const blown = settle(g, hz);
      shoot(g, cut, hz);
      shoot(g, good, hz);
      const s = settle(g, hz);
      return { blown: core(blown), end: core(s), level: s.level, phase: s.phase };
    });
    assert.equal(results[0].blown.blowBacks, 1);
    assert.equal(results[0].blown.ceiling, LEVELS[level - 1].drop * ROW_H);
    assert.deepEqual(results[0], results[1], `cavern ${level} at 30 and 60 Hz`);
    assert.deepEqual(results[1], results[2], `cavern ${level} at 60 and 120 Hz`);
  }
  const held = [30, 60, 120].map((hz) => {
    const { g } = openLevel(7, { seed: 7 });
    fillTank(g, hz);
    const warned = untilWarning(g, hz);
    assert(warned.pressureWarning > 0);
    for (let f = 0; f < hz / 5; f++) g.update(1 / hz, input());
    g.update(1 / hz, input([], [BLOW_KEY]));
    const stopped = settle(g, hz);
    shoot(g, good, hz);
    return { stopped: core(stopped), end: core(settle(g, hz)) };
  });
  assert.equal(held[0].stopped.holdBacks, 1);
  assert.equal(held[0].stopped.ceiling, LEVELS[6].drop * ROW_H);
  assert.deepEqual(held[0], held[1], 'a stopped warning at 30 and 60 Hz');
  assert.deepEqual(held[1], held[2], 'a stopped warning at 60 and 120 Hz');
});

test('identity: a puffer ring banks no air, what a burst cuts loose does, and crabs that fall count', () => {
  let ringOnly = 0,
    ringAndDrop = 0,
    crabDrops = 0;
  const ring = (c) => (c.blasted && !c.dropped && !c.cleared ? 1 : 0),
    spare = (c) => good(c) - c.blasted * 1000;
  for (let level = 21; level <= COUNT; level++)
    for (const seed of [1, 2, 3]) {
      const { g } = openLevel(level, { seed });
      for (let n = 0; n < 60; n++) {
        const s = settle(g);
        if (s.phase !== 'playing' || s.level !== level) break;
        const wanted =
            seed === 3
              ? spare
              : ringOnly < 6 && ring(best(candidates(s, 0.04), ring))
                ? ring
                : good,
          { choice, before, landed } = shoot(g, wanted, 60, 0.04);
        assert.equal(landed.level, level);
        assert.equal(
          landed.air + landed.airWasted - before.air - before.airWasted,
          choice.dropped,
          `cavern ${level} seed ${seed}: ${choice.blasted} blasted, ${choice.dropped} dropped`,
        );
        const fell = (kind) => landed.popped.filter((p) => p.kind === kind).length;
        assert.equal(fell('detach'), choice.dropped);
        assert.equal(fell('blast'), choice.blasted);
        assert.equal(fell('swim'), choice.swam);
        if (choice.blasted && !choice.dropped) ringOnly++;
        if (choice.blasted && choice.dropped) ringAndDrop++;
        crabDrops += choice.crabsDropped;
      }
    }
  assert(ringOnly >= 3, `${ringOnly} bursts that only popped their ring`);
  assert(ringAndDrop >= 3, `${ringAndDrop} bursts that also cut an anchor`);
  assert(crabDrops >= 1, `${crabDrops} crabs fell with a cut anchor`);
  const reef = {
    board: Array.from({ length: 12 }, () => Array(12).fill(-1)),
    obstacles: [],
    ceiling: 0,
    popped: [],
    score: 0,
    combo: 0,
    freed: 0,
  };
  reef.board[0] = [0, 0, -1, -1, 1, -1, -1, -1, -1, PUFFER, -1, -1];
  reef.board[1][4] = 1;
  reef.board[1][0] = 2;
  resolveBubble(reef, 0, 5, 1, SILENT);
  assert.equal(reef.lastDrop, 0, 'a plain match drops nothing');
  resolveBubble(reef, 0, 2, 0, SILENT);
  assert.deepEqual(
    reef.popped.slice(3).map((p) => p.kind),
    ['match', 'match', 'match', 'detach', 'swim'],
  );
  assert.equal(reef.lastDrop, 1, 'the hanging capsule counts, the puffer that swims off does not');
});

test('identity: on Deep Puffers the tank works after a burst and never lifts the pusher above its lowered start', () => {
  const { g, sounds } = openLevel(26, { seed: 2 });
  const start = g.getState();
  assert.equal(start.ceilingStart, 2 * ROW_H);
  assert(start.board.flat().includes(PUFFER));
  fillTank(g);
  press(g, BLOW_KEY);
  assert.equal(g.getState().tankNote, 'home');
  assert.equal(g.getState().ceiling, 2 * ROW_H);
  lowerPusher(g);
  assert.equal(g.getState().ceiling, 3 * ROW_H);
  press(g, BLOW_KEY);
  const back = settle(g);
  assert.equal(back.ceiling, 2 * ROW_H);
  assert.equal(back.blowBacks, 1);
  assert(sounds.includes('blow'));
  press(g, BLOW_KEY);
  assert.equal(g.getState().ceiling, 2 * ROW_H);
  assert.equal(g.getState().tankNote, 'low');
});

test('identity: every cue of the voice is reached in play and nothing undeclared is emitted', () => {
  const heard = new Set();
  const known = voiceSounds(meta.audio);
  const listen = (sounds) => {
    for (const name of sounds) {
      assert(known.includes(name), `sound ${name} is declared`);
      heard.add(name);
    }
  };
  const tour = armed(1, { seed: 1 });
  press(tour.g, BLOW_KEY);
  settle(tour.g);
  press(tour.g, BLOW_KEY);
  listen(tour.sounds);
  for (const level of [2, 7, 15, 22, 27])
    for (const seed of [1, 2]) {
      const run = openLevel(level, { seed });
      for (let n = 0; n < 40; n++) {
        const s = settle(run.g);
        if (s.phase !== 'playing' || s.level !== level) break;
        shoot(run.g, n % 3 ? cut : good);
      }
      listen(run.sounds);
    }
  for (const cue of [...OWN_CUES, 'coin', 'shoot', 'hit', 'move', 'win'])
    assert(heard.has(cue), `cue ${cue} was heard`);
});

test('identity: whenever the state says the tank is ready, B works on that very tick, and only then', () => {
  let releases = 0,
    refusals = 0;
  for (const level of [1, 12, 21, 26])
    for (const seed of [1, 2, 3]) {
      const { g } = openLevel(level, { seed });
      const dice = seeded(seed * 31 + level);
      let idle = 0;
      for (let f = 0; f < 60 * 75; f++) {
        const s = g.getState();
        if (s.phase !== 'playing' || s.level !== level) break;
        assert(Number.isInteger(s.air) && s.air >= 0 && s.air <= TANK_FULL);
        assert(s.ceiling >= s.ceilingStart, 'the pusher never rises above its start');
        const pressB = dice() < 0.2,
          tap = !pressB && dice() < 0.05;
        if (pressB || tap) {
          g.update(1 / 60, pressB ? input([], [BLOW_KEY]) : input([], [], TANK_TAP));
          const after = g.getState();
          if (s.tank.ready) {
            assert.equal(spent(after), spent(s) + 1, `cavern ${level} frame ${f}`);
            assert.equal(after.air, 0);
            releases++;
          } else {
            assert.equal(spent(after), spent(s), `cavern ${level} frame ${f}`);
            assert(after.air >= s.air);
            if (!s.shot && !s.capture) assert.equal(after.tankNote, s.tank.refusal);
            refusals++;
          }
          continue;
        }
        if (busy(s) || s.queuedFire) {
          idle = 0;
          g.update(1 / 60, input());
          continue;
        }
        if (++idle < 12) {
          g.update(1 / 60, input());
          continue;
        }
        const roll = dice(),
          choice = best(candidates(s), roll < 0.45 ? waste : roll < 0.8 ? cut : good);
        g.update(1 / 60, input([], [], pointerAt(choice.a)));
        idle = 0;
      }
    }
  assert(releases >= 6, `${releases} releases`);
  assert(refusals >= 500, `${refusals} refusals`);
});

test('identity: gains, a full tank, the ready prompt, a release and every refusal draw in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const zh = lang === 'zh';
    const run = openLevel(4, { lang, seed: 3 });
    const { g } = run;
    let gainSeen = false;
    for (let n = 0; n < 30 && settle(g).air < TANK_FULL; n++) {
      const { choice, after } = shoot(g, (c) =>
        c.dropped && c.dropped < 4 ? 50 - c.row : cut(c) / 100,
      );
      if (choice.dropped && after.air < TANK_FULL) {
        const texts = drawnTexts(g);
        assert(
          texts.some((t) =>
            (zh ? /^充气 \+\d · 气罐 \d\/\d$/ : /^\+\d AIR · TANK \d\/\d$/).test(t),
          ),
          texts.join(' | '),
        );
        gainSeen = true;
      }
    }
    assert(gainSeen, 'a partial fill was drawn');
    assert.equal(settle(g).air, TANK_FULL);
    assert(drawnTexts(g).some((t) => (zh ? /气罐已满/ : /TANK FULL/).test(t)));
    for (let f = 0; f < 200; f++) g.update(1 / 60, input());
    assert(
      drawnTexts(g).some((t) =>
        (zh ? /推板警告时按 B 可顶住推板/ : /B STOPS THE PUSHER WHEN IT WARNS/).test(t),
      ),
    );
    lowerPusher(g);
    for (let f = 0; f < 200; f++) g.update(1 / 60, input());
    const ready = drawnTexts(g);
    assert(
      ready.some((t) =>
        (zh ? /按 B 或点按气罐，推板顶回一排/ : /B OR TAP THE TANK BLOWS BACK A ROW/).test(t),
      ),
    );
    assert(ready.includes('B'), 'the key cap is drawn while the tank can be released');
    press(g, BLOW_KEY);
    let moved = 0;
    const ctx = mockContext();
    ctx.translate = () => moved++;
    g.draw(ctx);
    assert(moved > 0, 'the release shakes the cavern');
    const blowing = drawnTexts(g);
    assert(
      blowing.some((t) =>
        (zh ? /回气！推板被顶回一排/ : /BLOW-BACK! THE PUSHER IS SHOVED UP A ROW/).test(t),
      ),
    );
    assert(!blowing.includes('B'));
    for (let f = 0; f < 12; f++) {
      g.update(1 / 60, input());
      g.draw(mockContext());
    }
    press(g, BLOW_KEY);
    assert(
      drawnTexts(g).some((t) =>
        (zh ? /等台面稳定后再回气/ : /WAITS FOR THE TABLE TO SETTLE/).test(t),
      ),
    );
    settle(g);
    press(g, BLOW_KEY);
    assert(drawnTexts(g).some((t) => (zh ? /切断锚点让泡泡掉落来充气/ : /CUT AN ANCHOR/).test(t)));
  }
});

test('identity: the spray, the shake and the queued cues stay bounded and stop with the run', () => {
  const { g, ends } = armed(1, { seed: 4 });
  press(g, BLOW_KEY);
  let peak = 0;
  for (let f = 0; f < 120; f++) {
    const s = g.getState();
    peak = Math.max(peak, s.spray.length);
    assert(s.spray.length <= SPRAY_LIMIT && s.cues.length <= CUE_LIMIT);
    assert(s.shake >= 0 && s.shake <= 0.3);
    for (const p of s.spray) assert(Number.isFinite(p.x) && Number.isFinite(p.y) && p.life > 0);
    g.update(1 / 60, input());
  }
  assert(peak > 0);
  const calm = g.getState();
  assert.deepEqual(calm.spray, []);
  assert.equal(calm.shake, 0);
  while (g.getState().phase === 'playing') shoot(g, waste);
  assert.equal(ends.length, 1);
  let moved = 0;
  const ctx = mockContext();
  ctx.translate = () => moved++;
  g.draw(ctx);
  assert.equal(moved, 0, 'nothing shakes on the end screen');
  const frozen = JSON.stringify(g.getState());
  g.update(1 / 30, input([BLOW_KEY], [BLOW_KEY], TANK_TAP));
  assert.equal(JSON.stringify(g.getState()), frozen);
});

test('identity: a cut-and-waste abuser who blows back at every chance still ends every cavern exactly once', () => {
  let releases = 0;
  for (let level = 1; level <= COUNT; level++) {
    const { g, ends } = openLevel(level, { seed: 3 });
    let n = 0;
    for (; n < 200; n++) {
      const s = settle(g);
      if (s.phase !== 'playing' || s.level !== level) break;
      assert(s.ceiling >= s.ceilingStart);
      if (s.tank.ready) {
        press(g, BLOW_KEY);
        releases++;
        continue;
      }
      shoot(g, n % 4 === 0 ? cut : waste, 60, 0.04);
    }
    const end = g.getState();
    assert(end.phase !== 'playing' || end.level > level, `cavern ${level} ended after ${n} shots`);
    assert(ends.length <= 1);
    if (end.phase === 'lost') assert(['line', 'budget'].includes(end.reason));
  }
  assert(releases >= 10, `${releases} releases across the campaign`);
});

test('identity: long seeded runs that mash every key and the tank stay finite, bounded and end at most once', () => {
  const finite = (value, path = 'state') => {
    if (typeof value === 'number') assert(Number.isFinite(value), `${path} is finite`);
    else if (value && typeof value === 'object')
      for (const [key, child] of Object.entries(value)) finite(child, `${path}.${key}`);
  };
  const codes = ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'Enter', 'KeyX', BLOW_KEY];
  for (const lang of ['en', 'zh'])
    for (const [level, seed] of [
      [1, 11],
      [9, 12],
      [23, 13],
      [30, 14],
    ]) {
      const { g, ends, sounds } = openLevel(level, { seed, lang });
      const dice = seeded(seed * 17),
        ctx = mockContext();
      let held = [];
      for (let f = 0; f < 60 * 120; f++) {
        if (f % 12 === 0) held = codes.filter(() => dice() < 0.25);
        const pointer =
          dice() < 0.03
            ? TANK_TAP
            : { x: dice() * 480, y: dice() * 320, down: dice() < 0.1, clicked: dice() < 0.02 };
        g.update(1 / 60, input(held, f % 12 === 0 ? held : [], pointer));
        if (f % 90 === 0) {
          const s = g.getState();
          finite(s);
          JSON.stringify(s);
          assert(s.spray.length <= SPRAY_LIMIT && s.cues.length <= CUE_LIMIT);
          assert(s.popped.length <= 180);
          assert(s.air >= 0 && s.air <= TANK_FULL && s.ceiling >= s.ceilingStart);
          g.draw(ctx);
        }
      }
      assert(ends.length <= 1);
      const known = voiceSounds(meta.audio);
      for (const name of new Set(sounds)) assert(known.includes(name), `sound ${name}`);
    }
});

const BLIND = {
  random: (rnd) => {
    let held = [];
    return (f, hz) => {
      if (f % Math.round(hz * 0.25)) return { held };
      const k = Math.floor(rnd() * 3);
      held = k === 0 ? ['ArrowLeft'] : k === 1 ? ['ArrowRight'] : [];
      return { held, pressed: [rnd() < 0.6 ? 'Space' : rnd() < 0.2 ? 'KeyX' : 'Enter'] };
    };
  },
  mash: (rnd) => () => ({
    held: [rnd() < 0.5 ? 'ArrowLeft' : rnd() < 0.5 ? 'ArrowRight' : 'KeyA'],
    pressed: [...(rnd() < 0.4 ? ['Space'] : []), ...(rnd() < 0.2 ? ['KeyX'] : [])],
  }),
  fixedStraight: () => (f, hz) => ({ pressed: f % Math.round(hz * 0.4) ? [] : ['Space'] }),
  fixedAngled: () => (f, hz) => ({
    held: f / hz < 1.4 ? ['ArrowLeft'] : [],
    pressed: f % Math.round(hz * 0.4) ? [] : ['Space'],
  }),
  timedFast: () => (f, hz) => ({
    held: Math.floor(f / hz / 0.8) % 2 ? ['ArrowRight'] : ['ArrowLeft'],
    pressed: f % Math.round(hz * 0.5) ? [] : ['Space'],
  }),
  timedSlow: () => (f, hz) => ({
    held: Math.floor(f / hz / 3) % 2 ? ['ArrowRight'] : ['ArrowLeft'],
    pressed: f % Math.round(hz * 0.5) ? [] : ['Space'],
  }),
};
test('identity: blind play that also mashes B wins at most a quarter of any cavern from 3, over six seeds', () => {
  const SEEDS = 6,
    hz = 30;
  let wins = 0,
    total = 0,
    releases = 0;
  for (let level = 3; level <= COUNT; level++) {
    let levelWins = 0;
    for (const [name, make] of Object.entries(BLIND)) {
      let policyWins = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const { g } = openLevel(level, { seed }),
          policy = make(seeded(seed * 7 + 3));
        let last = 0;
        for (let f = 0; f < 45 * hz; f++) {
          if (f % 6 === 0) {
            const s = g.getState();
            if (s.phase !== 'playing' || s.level !== level) {
              policyWins += s.phase === 'won' || s.level > level ? 1 : 0;
              break;
            }
            last = spent(s);
          }
          const k = policy(f, hz);
          g.update(1 / hz, input(k.held ?? [], [...(k.pressed ?? []), BLOW_KEY]));
        }
        releases += last;
      }
      assert(policyWins / SEEDS <= 0.25, `cavern ${level} ${name} won ${policyWins}/${SEEDS}`);
      levelWins += policyWins;
      total += SEEDS;
    }
    wins += levelWins;
    assert(levelWins / (SEEDS * Object.keys(BLIND).length) <= 0.25, `cavern ${level}`);
  }
  assert(wins / total <= 0.1, `blind win rate ${wins}/${total}`);
  assert(releases > 50, `the mashers did release the tank ${releases} times`);
});
