import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  createSkyState,
  stepSky,
  meta,
  hullRects,
  SECTORS,
  SECTOR_COUNT,
} from '../src/games/sky-raiders.js';
import { makeCarrier } from '../src/games/sky-raiders-ai.js';
import { VENT, VENT_KEYS, MUZZLE_OFFSET } from '../src/games/sky-raiders-vent.js';
import { MINE } from '../src/games/sky-raiders-mines.js';
import { SHARED_SOUNDS, voiceProblems } from '../src/shared/audio.js';
import { InputState } from '../src/shared/input.js';
import { harness, input, mockContext, seeded } from './harness.js';

const CJK = /[一-鿿]/;
const OWN_CUES = ['shootHot', 'ventReady', 'vent', 'ventCool', 'ventDeny', 'ventStall', 'overheat'];
const OVERHEAT_LOCKOUT = 2.5;

function openSector(level, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  let unlocked = level;
  h.env.progress = { unlocked: () => unlocked, unlock: (n) => (unlocked = Math.max(unlocked, n)) };
  const g = createGame(h.env);
  if (level > 1) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
const steer = (p, x, y, slack = 3) => {
  const keys = [];
  if (x > p.x + slack) keys.push('ArrowRight');
  else if (x < p.x - slack) keys.push('ArrowLeft');
  if (y > p.y + slack) keys.push('ArrowDown');
  else if (y < p.y - slack) keys.push('ArrowUp');
  return keys;
};
const coneHolds = (p, x, y, margin = 0) => {
  const d = p.y - MUZZLE_OFFSET - y;
  return (
    d >= margin &&
    d <= VENT.reach - margin &&
    Math.abs(x - p.x) <= VENT.mouth + VENT.flare * d - margin
  );
};
const raidersAbove = (s) =>
  s.enemies
    .filter((e) => !e.dead && !e.boss && e.y > 40 && e.y < s.player.y - 20)
    .sort((a, b) => b.y - a.y);
const beside = (target) => target.x + (target.x > 240 ? -34 : 34);

function stalkKeys(s) {
  const p = s.player,
    target = raidersAbove(s)[0],
    keys = target ? steer(p, beside(target), Math.min(288, target.y + 85)) : steer(p, 240, 270);
  if (p.heat < 90 && !p.overheated) keys.push('Space');
  return keys;
}
function stalk(g, { press = (s) => s.vent.aimed, key = 'KeyV', seconds = 40, hz = 60 } = {}) {
  for (let n = 0; n < hz * seconds; n++) {
    const s = g.getState();
    if (s.phase !== 'playing') break;
    if (press(s)) {
      g.update(1 / hz, input(stalkKeys(s), [key]));
      return { before: s, after: g.getState() };
    }
    g.update(1 / hz, input(stalkKeys(s)));
  }
  return null;
}
const run = (g, seconds, held = [], pressed = [], hz = 60) => {
  for (let n = 0; n < Math.round(seconds * hz); n++)
    g.update(1 / hz, input(held, n === 0 ? pressed : []));
  return g.getState();
};
const count = (list, name) => list.filter((item) => item === name).length;
const isShot = (name) => name === 'shoot' || name === 'shootHot' || name === 'ventReady';
function secondsUntilNextShot(g, h, limit = 6, hz = 120) {
  const mark = h.sounds.length;
  for (let n = 1; n <= limit * hz; n++) {
    g.update(1 / hz, input(['Space']));
    if (h.sounds.slice(mark).some(isShot)) return n / hz;
  }
  return Infinity;
}
const finiteDeep = (value, path = '') => {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `non-finite ${path}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
};
const withoutVentNoise = (s) =>
  JSON.stringify({ ...s, vent: { ...s.vent, refuse: 0, denied: '', wasDown: false } });

test('identity: the signature, the keys and the voice are declared and well formed', () => {
  assert.deepEqual(meta.signature.name, { en: 'Thermal vent', zh: '热能排放' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && en !== zh);
  assert.match(en, /Firing builds heat/);
  assert.match(en, /cools/);
  assert.match(en, new RegExp(`${VENT.heat}\\+`));
  assert.match(en, /\bV\b/);
  assert.match(en, new RegExp(`rest ${VENT.recovery} s`));
  assert.match(en, new RegExp(`stall ${VENT.stall} s`));
  assert.match(zh, /射击积累热量/);
  assert.match(zh, new RegExp(`${VENT.heat}以上`));
  assert.match(zh, new RegExp(`熄火${VENT.stall}秒`));
  assert.ok(
    meta.keys.some(
      (k) => /Thermal vent/.test(k.label.en) && /热能排放/.test(k.label.zh) && k.keys === 'V / L',
    ),
    'the key guide lists the vent',
  );
  assert.deepEqual(VENT_KEYS, ['KeyV', 'KeyL']);
  const button = meta.touchControls.find((c) => c.code === 'KeyV');
  assert.deepEqual(button, { code: 'KeyV', side: 'right', label: { en: 'Vent', zh: '排热' } });
  for (const c of meta.touchControls)
    assert.match(
      c.code,
      /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/,
    );
  assert.match(meta.description.en, /press V to vent/);
  assert.match(meta.description.en, /never stops rounds/);
  assert.match(meta.description.zh, /按 V 排热/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sawtooth');
  assert.equal(meta.audio.pitch, 1.2);
  const own = Object.keys(meta.audio.cues).filter((name) => !Object.hasOwn(SHARED_SOUNDS, name));
  assert.deepEqual([...own].sort(), [...OWN_CUES].sort());
  assert.ok(own.length >= 3 && own.length <= 8);
  assert.ok(Object.hasOwn(meta.audio.cues, 'shoot'), 'the cannon rattle re-voices the shared shot');
  assert.ok(meta.audio.cues.vent.length >= 2 && meta.audio.cues.shoot.length >= 2);
});

test('identity: at 80 heat V dumps all heat as a flame that burns the raider above and rests the cannon', () => {
  const { g, h } = openSector(1),
    fresh = g.getState();
  assert.deepEqual(fresh.vent, {
    ready: false,
    aimed: false,
    chirped: false,
    recover: 0,
    rest: 0,
    stalled: false,
    refuse: 0,
    denied: '',
    wasDown: false,
    used: 0,
    burns: 0,
  });
  assert.deepEqual(fresh.flames, []);
  const vented = stalk(g);
  assert.ok(vented, 'the stalking pilot found a raider in the cone with the cannon hot');
  const { before, after } = vented;
  assert.ok(before.player.heat >= VENT.heat && before.vent.ready && before.vent.aimed);
  assert.match(before.status.en, /Vent ready/);
  assert.match(before.status.zh, /可排热/);
  assert.ok(h.sounds.includes('ventReady'), 'a chirp announced the vent');
  assert.equal(after.player.heat, 0, 'every point of heat is dumped');
  assert.equal(after.flames.length, 1);
  assert.equal(after.vent.used, 1);
  assert.equal(after.vent.ready, false);
  assert.ok(after.vent.recover > 0);
  assert.ok(after.shake > 0);
  assert.equal(count(h.sounds, 'vent'), 1);
  assert.ok(after.player.vy > before.player.vy, 'the vent kicks the ship back');
  const target = raidersAbove(before)[0],
    ventedAt = after.elapsed,
    mark = h.sounds.length;
  const later = run(g, 0.35, ['Space']);
  assert.equal(later.flames.length, 0, 'the flame is short');
  assert.equal(later.shake, 0);
  assert.equal(later.vent.burns, 1);
  assert.equal(later.vent.rest, VENT.recovery);
  assert.equal(later.vent.stalled, false);
  assert.ok(!later.enemies.some((e) => e.id === target.id && !e.dead), 'the raider burned');
  assert.equal(later.kills, before.kills + 1);
  assert.equal(
    later.score,
    before.score + target.score,
    'a flame kill pays what a cannon kill pays',
  );
  assert.ok(!h.sounds.slice(mark).some(isShot), 'the cannon cannot fire while it rests');
  const wait = secondsUntilNextShot(g, h),
    silent = g.getState().elapsed - ventedAt;
  assert.ok(wait < 1 && silent >= VENT.recovery && silent < VENT.recovery + VENT.life + 0.2);
  assert.ok(h.sounds.includes('ventCool'), 'a tick says the cannon is back');
  assert.equal(g.getState().vent.recover, 0);
});

test('identity: L is the same vent, and the touch button reaches it through the real input path', () => {
  const byV = openSector(1),
    byL = openSector(1);
  stalk(byV.g);
  stalk(byL.g, { key: 'KeyL' });
  assert.equal(JSON.stringify(byL.g.getState()), JSON.stringify(byV.g.getState()));
  assert.equal(byL.g.getState().vent.used, 1);

  const { g, h } = openSector(1),
    inp = new InputState();
  let touched = 0;
  for (let n = 0; n < 60 * 40 && g.getState().vent.burns === 0; n++) {
    const s = g.getState();
    inp.clear();
    for (const code of stalkKeys(s)) inp.down(code, `kb-${code}`);
    if (s.vent.aimed && !touched) {
      inp.down('KeyV', 'touch-KeyV');
      touched = n;
    }
    g.update(1 / 60, inp);
    inp.flush();
  }
  const s = g.getState();
  assert.ok(touched > 0);
  assert.equal(s.vent.used, 1);
  assert.equal(s.vent.burns, 1);
  assert.equal(count(h.sounds, 'vent'), 1);

  const tap = openSector(1),
    pulse = new InputState();
  for (let n = 0; n < 60 * 40 && tap.g.getState().vent.used === 0; n++) {
    const now = tap.g.getState();
    for (const code of stalkKeys(now)) pulse.pulse(code);
    if (now.vent.aimed) pulse.pulse('KeyV');
    tap.g.update(1 / 60, pulse);
    pulse.flush();
  }
  assert.equal(tap.g.getState().vent.used, 1, 'a tapped touch button vents too');
});

test('identity: the decision is real: venting kills now and costs the cannon, holding on keeps firing', () => {
  const a = openSector(1, { seed: 2 }),
    b = openSector(1, { seed: 2 });
  const vented = stalk(a.g),
    ventFrame = Math.round(vented.before.elapsed * 60);
  for (let n = 0; n < ventFrame + 1; n++) b.g.update(1 / 60, input(stalkKeys(b.g.getState())));
  assert.equal(b.g.getState().elapsed, vented.after.elapsed, 'both runs are at the same moment');
  const target = raidersAbove(vented.before)[0],
    marks = [a.h.sounds.length, b.h.sounds.length];
  for (let n = 0; n < 48; n++) {
    a.g.update(1 / 60, input(stalkKeys(a.g.getState())));
    b.g.update(1 / 60, input(stalkKeys(b.g.getState())));
  }
  const sa = a.g.getState(),
    sb = b.g.getState();
  assert.ok(!sa.enemies.some((e) => e.id === target.id && !e.dead), 'vented: the raider is gone');
  assert.ok(
    sb.enemies.some((e) => e.id === target.id && !e.dead),
    'not vented: it lives',
  );
  assert.ok(sa.score > sb.score);
  assert.ok(sa.player.heat < 5 && sb.player.heat > 70, 'one cannon is cold, the other still hot');
  assert.equal(a.h.sounds.slice(marks[0]).filter(isShot).length, 0, 'venting silenced the cannon');
  assert.ok(b.h.sounds.slice(marks[1]).filter(isShot).length >= 3, 'holding on kept it firing');
});

function ventIntoEmptySky(seed = 1) {
  const { g, h } = openSector(1, { seed }),
    clear = (s) =>
      s.vent.ready &&
      !s.vent.aimed &&
      !s.enemies.some((e) => !e.dead && Math.abs(e.x - s.player.x) < 110 && e.y > s.player.y - 190);
  for (let n = 0; n < 60 * 30; n++) {
    const s = g.getState(),
      p = s.player,
      nearest = raidersAbove(s)[0],
      keys = steer(p, nearest && nearest.x < 240 ? 440 : 40, 280);
    if (p.heat < 90) keys.push('Space');
    if (clear(s)) {
      g.update(1 / 60, input(keys, ['KeyV']));
      return { g, h, before: s, after: g.getState() };
    }
    g.update(1 / 60, input(keys));
  }
  return null;
}
test('identity: a flame that burns nothing stalls the cannon for longer than overheating would', () => {
  const missed = ventIntoEmptySky();
  assert.ok(missed, 'the pilot found empty sky with the cannon hot');
  const { g, h, before, after } = missed;
  assert.equal(after.player.heat, 0);
  assert.equal(after.flames.length, 1);
  assert.equal(after.vent.stalled, false, 'the stall is only known once the flame is spent');
  const ventedAt = after.elapsed,
    spent = run(g, 0.35, ['Space']);
  assert.equal(spent.vent.stalled, true);
  assert.equal(spent.vent.burns, 0);
  assert.equal(spent.vent.rest, VENT.stall);
  assert.equal(count(h.sounds, 'ventStall'), 1);
  assert.equal(spent.score, before.score, 'a wasted vent scores nothing');
  assert.equal(spent.kills, before.kills);
  secondsUntilNextShot(g, h);
  const stall = g.getState().elapsed - ventedAt;
  assert.ok(Math.abs(stall - VENT.stall) < 0.2, `stalled for ${stall.toFixed(2)} s`);
  assert.equal(g.getState().vent.stalled, false);

  const hot = openSector(1, { seed: 1 });
  let overheatedAt = 0;
  for (let n = 0; n < 60 * 20 && !overheatedAt; n++) {
    const s = hot.g.getState();
    hot.g.update(1 / 60, input([...steer(s.player, 40, 280), 'Space']));
    if (hot.g.getState().player.overheated) overheatedAt = hot.g.getState().elapsed;
  }
  assert.ok(overheatedAt > 0 && hot.h.sounds.includes('overheat'));
  assert.equal(hot.g.getState().vent.ready, false, 'an overheated cannon has missed its vent');
  secondsUntilNextShot(hot.g, hot.h);
  const lockout = hot.g.getState().elapsed - overheatedAt;
  assert.ok(Math.abs(lockout - OVERHEAT_LOCKOUT) < 0.2, `locked for ${lockout.toFixed(2)} s`);
  assert.ok(stall > lockout, 'venting blind is worse than overheating');
  assert.ok(VENT.recovery < OVERHEAT_LOCKOUT, 'a vent that burns something is better than both');
});

test('identity: below 80 heat the key is refused with one buzz and costs nothing', () => {
  const script = (n) => (n < 150 ? ['Space', 'ArrowLeft'] : ['ArrowLeft']),
    a = openSector(1, { seed: 3 }),
    b = openSector(1, { seed: 3 });
  let peak = 0;
  for (let n = 0; n < 240; n++) {
    a.g.update(1 / 60, input(script(n), n >= 30 && n < 150 ? ['KeyV'] : []));
    b.g.update(1 / 60, input(script(n)));
    peak = Math.max(peak, b.g.getState().player.heat);
    if (n === 30) {
      const s = a.g.getState();
      assert.equal(s.vent.denied, 'cold');
      assert.ok(s.vent.refuse > 0 && s.vent.refuse <= VENT.refuse);
      assert.deepEqual(s.flames, []);
    }
  }
  const sa = a.g.getState(),
    sb = b.g.getState();
  assert.ok(peak > 20 && peak < VENT.heat, `the cannon only reached ${peak} heat`);
  assert.equal(withoutVentNoise(sa), withoutVentNoise(sb), 'refused presses change nothing');
  assert.equal(sa.vent.used, 0);
  assert.equal(sa.vent.denied, '', 'the refusal clears by itself');
  const buzzes = count(a.h.sounds, 'ventDeny');
  assert.ok(buzzes >= 2 && buzzes <= 5, `120 mashed presses buzzed ${buzzes} times`);
  assert.deepEqual(
    a.h.sounds.filter((name) => name !== 'ventDeny'),
    b.h.sounds,
  );
});

test('identity: an overheated or resting cannon refuses the vent, and a held key never vents by itself', () => {
  const hot = openSector(1, { seed: 1 });
  for (let n = 0; n < 60 * 20 && !hot.g.getState().player.overheated; n++)
    hot.g.update(1 / 60, input([...steer(hot.g.getState().player, 40, 280), 'Space']));
  const twin = JSON.stringify(hot.g.getState().player);
  hot.g.update(1 / 600, input([], ['KeyV']));
  const refused = hot.g.getState();
  assert.equal(refused.vent.denied, 'overheated');
  assert.equal(refused.vent.used, 0);
  assert.deepEqual(refused.flames, []);
  assert.equal(refused.player.overheated, true);
  assert.ok(Math.abs(refused.player.heat - JSON.parse(twin).heat) < 0.1);
  assert.equal(count(hot.h.sounds, 'ventDeny'), 1);

  const { g, h } = openSector(1);
  stalk(g);
  run(g, 0.1);
  g.update(1 / 60, input([], ['KeyL']));
  const resting = g.getState();
  assert.equal(resting.vent.denied, 'recovering');
  assert.equal(resting.vent.used, 1);
  assert.equal(count(h.sounds, 'vent'), 1);
  assert.equal(count(h.sounds, 'ventDeny'), 1);

  const held = openSector(1, { seed: 1 });
  let ready = 0;
  for (let n = 0; n < 60 * 12; n++) {
    const s = held.g.getState();
    if (s.vent.ready) ready++;
    held.g.update(1 / 60, input([...steer(s.player, 40, 280), 'Space', 'KeyV'], n ? [] : ['KeyV']));
  }
  const s = held.g.getState();
  assert.ok(ready > 30, 'the vent was ready for a while under the held key');
  assert.equal(s.vent.used, 0, 'holding V from a cold cannon never vents');
  assert.equal(count(held.h.sounds, 'ventDeny'), 1, 'and it is refused exactly once');
  assert.ok(held.h.sounds.includes('overheat'), 'so the held key ends in an overheat');
});

test('identity: a pilot who never vents flies the old game exactly', () => {
  const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  const PINNED = [
    [1, 1, 40, 'playing', 350, 3, 1, 0, 40, 430.39924, 272.413537, 50.2, 309, 13],
    [9, 4, 35, 'lost', 610, 4, 0, 0, 19.391667, 411.066111, 267.263918, 64.8, 235, 23],
    [27, 6, 30, 'lost', 640, 3, 0, 0, 14.491667, 422.337387, 261.896577, 88.4, 265, 25],
  ];
  for (const [level, seed, seconds, ...old] of PINNED) {
    const { g, h } = openSector(level, { seed });
    for (let n = 0; n < 60 * seconds; n++) {
      const segment = Math.floor(n / 12),
        keys = ['Space', KEYS[(segment * 7 + 3) % 4]];
      if (segment % 5 === 2) keys.push(KEYS[(segment * 3) % 4]);
      const pressed = n % 12 === 0 && segment % 4 === 1 ? ['KeyK'] : [];
      g.update(1 / 60, input([...keys, ...pressed], pressed));
    }
    const s = g.getState();
    assert.deepEqual(
      [
        s.phase,
        s.score,
        s.kills,
        s.lives,
        s.pulses,
        +s.elapsed.toFixed(6),
        +s.player.x.toFixed(6),
        +s.player.y.toFixed(6),
        +s.player.heat.toFixed(6),
        s.nextId,
        s.bullets.length,
      ],
      old,
      `sector ${level} seed ${seed} matches the game before the vent existed`,
    );
    assert.equal(s.vent.used, 0);
    assert.deepEqual(s.flames, []);
    assert.equal(s.shake, 0);
    assert.ok(h.sounds.includes('overheat'), 'holding fire still overheats');
    assert.ok(!h.sounds.includes('vent') && !h.sounds.includes('ventDeny'));
  }
});
function pilotInput(state, { goal = null, fire = null } = {}) {
  const p = state.player,
    live = state.enemies.filter((e) => !e.dead && e.y < p.y - 25),
    boss = live.find((e) => e.boss),
    target = boss ?? live.toSorted((a, b) => b.y - a.y)[0],
    aim = target
      ? {
          x: target.x + (target.parts?.l > 0 ? -26 : target.parts?.r > 0 ? 26 : 0),
          y: target.y + (target.boss ? 18 : 0),
          vx: target.vx,
          vy: target.vy,
        }
      : null,
    flight = aim ? Math.max(0.1, (p.y - 19 - aim.y) / Math.max(100, 330 - p.vy + aim.vy)) : 0;
  let goalX = aim ? aim.x + aim.vx * flight - p.vx * flight : 240,
    goalY = 265;
  const pod = state.pickups.find(
    (e) =>
      e.y > 160 &&
      e.y < 290 &&
      ((e.kind === 'shield' && state.lives < 3) ||
        (e.kind === 'power' && p.power < 3) ||
        (e.kind === 'charge' && state.pulses < 3)),
  );
  if (pod && !boss) {
    goalX = pod.x;
    goalY = pod.y;
  }
  if (goal) {
    goalX = goal.x;
    goalY = goal.y;
  }
  const hostile = state.bullets.filter((b) => b.owner === 'enemy'),
    zones = state.hazards.flatMap((hz) =>
      hz.rects.map((rect) => ({ rect, urgent: hz.warn <= 0 || hz.warn < 1.2 })),
    );
  let best = null;
  for (const dx of [-1, 0, 1])
    for (const dy of [-1, 0, 1]) {
      const norm = dx && dy ? Math.SQRT1_2 : 1,
        tx = dx * 163 * norm,
        ty = dy * 163 * norm;
      let cost = 0;
      for (const seconds of [0.15, 0.35, 0.55, 0.8]) {
        const blend = Math.min(1, seconds / 0.18),
          x = Math.max(
            24,
            Math.min(456, p.x + p.vx * seconds + (tx - p.vx) * seconds * blend * 0.5),
          ),
          y = Math.max(
            72,
            Math.min(288, p.y + p.vy * seconds + (ty - p.vy) * seconds * blend * 0.5),
          );
        cost += Math.abs(x - goalX) * 0.055 + Math.abs(y - goalY) * 0.035;
        if (y < 150) cost += (150 - y) * 0.1;
        for (const b of hostile) {
          const d = Math.hypot(x - b.x - b.vx * seconds, y - b.y - b.vy * seconds);
          if (d < 22) cost += 600;
          if (d < 65) cost += (65 - d) * 0.7;
        }
        for (const m of state.mines) {
          const d = Math.hypot(x - m.x - m.vx * seconds, y - m.y - m.vy * seconds);
          if (d < 26) cost += 500;
          else if (d < 40) cost += (40 - d) * 4;
        }
        for (const { rect, urgent } of zones)
          if (
            x > rect.x - 18 &&
            x < rect.x + rect.w + 18 &&
            y > rect.y - 19 &&
            y < rect.y + rect.h + 19
          )
            cost += urgent ? 500 : 60;
        for (const e of state.enemies)
          if (!e.dead)
            for (const r of hullRects(e)) {
              const ex = r.x + (e.vx ?? 0) * seconds,
                ey = r.y + (e.vy ?? 0) * seconds;
              if (x > ex - 17 && x < ex + r.w + 17 && y > ey - 18 && y < ey + r.h + 18) cost += 300;
            }
      }
      if (!best || cost < best.cost) best = { dx, dy, cost };
    }
  const held = [],
    wantsFire = fire ?? (!boss || boss.parts?.l > 0 || boss.parts?.r > 0 || boss.open !== false);
  if (p.heat < (fire === null ? 82 : 93) && !p.overheated && wantsFire) held.push('Space');
  if (best.dx) held.push(best.dx > 0 ? 'ArrowRight' : 'ArrowLeft');
  if (best.dy) held.push(best.dy > 0 ? 'ArrowDown' : 'ArrowUp');
  const danger = hostile.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 60),
    press =
      state.pulses > 0 && state.chargeClock === 0 && danger && p.invincible < 0.1 ? ['KeyK'] : [];
  return { held, press };
}
function delayedView(history, delay, now, hz) {
  const index = Math.max(0, history.length - 1 - Math.round(delay * hz)),
    view = structuredClone(history[index]),
    age = (history.length - 1 - index) / hz;
  for (const group of [view.bullets, view.enemies, view.pickups, view.mines])
    for (const item of group) {
      item.x += item.vx * age;
      item.y += item.vy * age;
    }
  return Object.assign(view, {
    player: now.player,
    pulses: now.pulses,
    lives: now.lives,
    chargeClock: now.chargeClock,
  });
}
function ventPilot(
  level,
  { seed = 1, hz = 60, delay = 0.3, until = (s, start) => s.level > start, each = () => {} } = {},
) {
  const { g, h } = openSector(level, { seed }),
    every = Math.round(hz * 0.117),
    history = [],
    start = g.getState().level;
  let held = [],
    press = [];
  for (let n = 0; n < hz * 600; n++) {
    const now = g.getState();
    history.push(now);
    if (history.length > 2 * hz) history.shift();
    if (now.phase !== 'playing' || until(now, start)) break;
    each(now, g);
    if (n % every === 0) {
      ({ held, press } = pilotInput(delayedView(history, delay, now, hz)));
      if (now.vent.aimed) press = [...press, 'KeyV'];
    } else press = [];
    g.update(1 / hz, input(held, press));
  }
  return { g, h, s: g.getState(), start };
}

test('identity: the vent state rides into the next sector like heat does and resets on a new game', () => {
  const run1 = ventPilot(1, { seed: 1 }),
    arrived = run1.s;
  assert.equal(arrived.level, 2, 'the venting pilot cleared sector 1');
  assert.ok(arrived.vent.used >= 1 && arrived.vent.burns >= 1);
  assert.ok(arrived.flames.length <= 1);
  const later = run(run1.g, 0.5);
  assert.deepEqual(later.flames, [], 'no flame outlives its third of a second');
  assert.equal(later.vent.burns, arrived.vent.burns, 'the lesson learned is kept for the run');
  const again = createGame(run1.h.env).getState();
  assert.equal(again.menu.cursor, 2, 'a new game offers the sector select');
  assert.equal(again.vent.used, 0);
  assert.equal(again.vent.burns, 0);
  assert.equal(again.vent.recover, 0);
  assert.deepEqual(again.flames, []);
  assert.equal(again.player.heat, 0);
  const retry = openSector(2, { seed: 9 }).g.getState();
  assert.equal(retry.level, 2);
  assert.deepEqual(retry.vent, createGame(harness().env).getState().vent);
});

function record(level, seed, frames, policy) {
  const { g } = openSector(level, { seed }),
    script = [],
    samples = [];
  for (let n = 0; n < frames; n++) {
    const s = g.getState(),
      step = s.phase === 'playing' ? policy(s, n) : { held: [], pressed: [] };
    script.push(step);
    g.update(1 / 30, input([...step.held, ...step.pressed], step.pressed));
    samples.push(JSON.stringify(g.getState()));
  }
  return { script, samples, final: g.getState() };
}
function replay(level, seed, script, hz) {
  const { g, h } = openSector(level, { seed }),
    samples = [];
  for (const step of script) {
    for (let sub = 0; sub < hz / 30; sub++)
      g.update(1 / hz, input([...step.held, ...step.pressed], sub ? [] : step.pressed));
    samples.push(JSON.stringify(g.getState()));
  }
  return { samples, h };
}
const ventWhenAimed = (s) => ({ held: stalkKeys(s), pressed: s.vent.aimed ? ['KeyV'] : [] });
const ventOnTheClock = (s, n) => ({
  held: [...steer(s.player, 40, 280), 'Space'],
  pressed: n % 20 === 0 ? [n % 40 ? 'KeyL' : 'KeyV'] : [],
});
for (const [label, level, seed, policy, check] of [
  ['burning raiders', 1, 1, ventWhenAimed, (s) => s.vent.burns >= 1],
  ['stalls and refusals', 1, 2, ventOnTheClock, (s) => s.vent.used > s.vent.burns],
  ['lighting mines', 27, 3, ventWhenAimed, (s) => s.vent.used >= 1],
])
  test(`identity: ${label} plays out identically at 30, 60 and 120 Hz`, () => {
    const taped = record(level, seed, 30 * 30, policy);
    assert.ok(
      check(taped.final),
      `the recording really vents (${JSON.stringify(taped.final.vent)})`,
    );
    for (const hz of [30, 60, 120]) {
      const again = replay(level, seed, taped.script, hz);
      assert.equal(again.samples.length, taped.samples.length);
      for (let i = 0; i < again.samples.length; i++)
        assert.equal(again.samples[i], taped.samples[i], `${hz} Hz, sample ${i}`);
      assert.ok(again.h.ends.length <= 1);
    }
  });
function guided(level, seed, plan, { seconds = 150, hz = 60 } = {}) {
  const { g, h } = openSector(level, { seed }),
    every = Math.round(hz * 0.117),
    history = [];
  let held = [];
  for (let n = 0; n < hz * seconds; n++) {
    const now = g.getState();
    history.push(now);
    if (history.length > 2 * hz) history.shift();
    if (now.phase !== 'playing' || now.level > level) return null;
    const step = plan(now) ?? {};
    if (step.press) {
      g.update(1 / hz, input(held, ['KeyV']));
      return { g, h, before: now, after: g.getState() };
    }
    let press = [];
    if (n % every === 0) ({ held, press } = pilotInput(delayedView(history, 0.3, now, hz), step));
    g.update(1 / hz, input(held, press));
  }
  return null;
}
function firstSeed(seeds, attempt) {
  for (const seed of seeds) {
    const found = attempt(seed);
    if (found) return { ...found, seed };
  }
  return null;
}
const unlitMines = (s) =>
  s.mines.filter((m) => m.fuse < 0 && m.y > 30 && m.y < s.player.y - 40).sort((a, b) => b.y - a.y);
const raidersGone = (s) => !s.enemies.some((e) => !e.dead && !e.boss);
const cannonMisses = (s) =>
  !s.mines.some(
    (m) =>
      m.fuse < 0 && m.y < s.player.y && Math.abs(m.x - s.player.x) - 12 < (s.player.y - m.y) * 0.14,
  );
const minePlan = (pick) => (s) => {
  const p = s.player,
    mine = pick(unlitMines(s));
  if (!mine || !raidersGone(s) || s.waves.length) return { fire: cannonMisses(s) };
  return {
    goal: { x: mine.x + (mine.x > 240 ? -40 : 40), y: Math.min(286, mine.y + 100) },
    fire: cannonMisses(s),
    press: s.vent.aimed && coneHolds(p, mine.x, mine.y, 4) && !s.blasts.length,
    mine,
  };
};

test('identity: on a minefield sector the flame lights the mine it touches and its blast is the mine rule', () => {
  assert.ok(SECTORS[24].mines && SECTOR_COUNT >= 34);
  let target = null;
  const plan = minePlan((mines) => mines[0]),
    lit = firstSeed([1, 2, 3, 4, 5, 6], (seed) =>
      guided(25, seed, (s) => {
        const step = plan(s);
        if (step.press) target = step.mine;
        return step;
      }),
    );
  assert.ok(lit, 'the pilot vented at a mine in sector 25');
  const { g, h, before } = lit,
    bangs = count(h.sounds, 'hit'),
    others = before.mines.filter((m) => m.id !== target.id).map((m) => m.id);
  let fuse = -1,
    blasts = 0;
  for (let n = 0; n < 30; n++) {
    g.update(1 / 60, input());
    const s = g.getState(),
      now = s.mines.find((m) => m.id === target.id);
    if (now && now.fuse >= 0) fuse = Math.max(fuse, now.fuse);
    blasts = Math.max(blasts, s.blasts.length);
  }
  const s = g.getState(),
    alsoGone = others.filter((id) => !s.mines.some((m) => m.id === id)).length;
  assert.ok(
    fuse > 0 && fuse <= MINE.chain,
    'the flame lights the fuse; the mine goes off by itself',
  );
  assert.ok(!s.mines.some((m) => m.id === target.id), 'the mine went off');
  assert.ok(blasts >= 1);
  assert.ok(count(h.sounds, 'hit') > bangs);
  assert.equal(
    s.score,
    before.score + MINE.score * (1 + alsoGone),
    'a lit mine pays what a shot mine pays',
  );
  assert.equal(s.vent.burns, before.vent.burns + 1, 'a mine is fuel: the cannon only rests');
  assert.equal(s.vent.rest, VENT.recovery);
  assert.equal(s.vent.stalled, false);
  assert.equal(s.lives, before.lives, 'the blast does not hurt the pilot');
});

test('identity: one vent at the end of a mine row sets off the whole row through the chain', () => {
  let target = null;
  const endOfRow = (mines) =>
      mines
        .filter((m) => mines.filter((o) => Math.abs(o.y - m.y) < 1).length === 4)
        .sort((a, b) => Math.abs(b.x - 240) - Math.abs(a.x - 240))[0],
    plan = minePlan(endOfRow),
    lit = firstSeed([1, 2, 3, 4, 5, 6, 7, 8], (seed) =>
      guided(27, seed, (s) => {
        const step = plan(s);
        if (step.press) target = step.mine;
        return step;
      }),
    );
  assert.ok(lit, 'the pilot vented at a row of four mines in sector 27');
  const { g, before } = lit,
    row = before.mines.filter((m) => Math.abs(m.y - target.y) < 1);
  assert.equal(row.length, 4);
  const far = row.filter((m) => !coneHolds(before.player, m.x, m.y, -MINE.r - 2));
  assert.ok(far.length >= 1, 'at least one mine of the row is outside the flame');
  const s = run(g, 0.9);
  for (const m of row) assert.ok(!s.mines.some((o) => o.id === m.id), `mine ${m.id} went off`);
  assert.ok(s.score >= before.score + 4 * MINE.score);
  assert.equal(s.vent.burns, before.vent.burns + 1);
});

test('identity: enemy rounds fly through the flame untouched', () => {
  const caught = firstSeed([1, 2, 3, 4, 5, 6], (seed) => {
    const { g } = openSector(2, { seed });
    for (let n = 0; n < 60 * 40; n++) {
      const s = g.getState();
      if (s.phase !== 'playing') return null;
      const p = s.player,
        round = s.bullets.find(
          (b) => b.owner === 'enemy' && coneHolds(p, b.x, b.y, 10) && p.y - b.y > 70,
        );
      if (s.vent.ready && round) {
        g.update(1 / 60, input([], ['KeyV']));
        return { g, round, before: s };
      }
      g.update(1 / 60, input(stalkKeys(s)));
    }
    return null;
  });
  assert.ok(caught, 'a round was inside the cone when the vent opened');
  const { g, round } = caught;
  let inside = 0;
  for (let n = 0; n < 12; n++) {
    g.update(1 / 60, input());
    const s = g.getState(),
      now = s.bullets.find((b) => b.id === round.id);
    if (s.flames.length && now && n >= 8 && coneHolds(s.player, now.x, now.y)) inside++;
  }
  const s = g.getState(),
    still = s.bullets.find((b) => b.id === round.id);
  assert.equal(s.flames.length, 1, 'the flame is still burning');
  assert.ok(inside >= 1, 'the round sat inside the full flame');
  assert.ok(still, 'and it is still flying');
  assert.ok(still.y > round.y);
});

test('identity: the flame strips turret mounts but an armored core gives it nothing to burn', () => {
  const mounts = (boss) => boss.parts.l + boss.parts.r,
    bossOf = (s) => s.enemies.find((e) => e.boss && !e.dead),
    stripPlan = () => {
      let hot = false;
      return (s) => {
        const boss = bossOf(s);
        if (!boss || !raidersGone(s) || boss.age < 4) return {};
        if (s.player.heat >= 90) hot = true;
        if (s.player.heat < VENT.heat) hot = false;
        return {
          goal: { x: hot ? boss.x : boss.x + (boss.x > 240 ? -80 : 80), y: boss.y + 110 },
          fire: !hot,
          press: hot && s.vent.aimed,
        };
      };
    };
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const strip = guided(5, seed, stripPlan());
    assert.ok(strip, `seed ${seed}: the pilot vented under the turret carrier of sector 5`);
    const armed = bossOf(strip.before),
      struck = bossOf(strip.after);
    assert.equal(strip.after.vent.burns, strip.before.vent.burns + 1, `seed ${seed}: it burned`);
    const lost = mounts(armed) - mounts(struck);
    assert.ok(lost > 0 && lost <= 2 * VENT.damage, `seed ${seed}: the mounts lost ${lost}`);
    const burned = bossOf(run(strip.g, 0.35));
    assert.equal(burned.hp, armed.hp, 'the core behind live turrets is untouched');
    assert.equal(strip.g.getState().vent.stalled, false, `seed ${seed}: no stall`);
    assert.equal(strip.g.getState().vent.rest, VENT.recovery);
  }

  let latched = false;
  const bare = firstSeed([1, 2, 3, 4], (seed) =>
    guided(1, seed, (s) => {
      const boss = bossOf(s);
      if (!boss || !raidersGone(s) || boss.age < 4) return {};
      if (s.player.heat >= 90) latched = true;
      if (s.player.heat < VENT.heat) latched = false;
      const under = coneHolds(s.player, boss.x, boss.y + 20, 8);
      return {
        goal: { x: latched ? boss.x : boss.x + (boss.x > 240 ? -75 : 75), y: boss.y + 105 },
        fire: !latched,
        press: latched && s.vent.ready && under && boss.open !== false,
      };
    }),
  );
  assert.ok(bare, 'the pilot vented straight into the open core of sector 1');
  assert.equal(bare.before.vent.aimed, false, 'the core is not a target');
  assert.doesNotMatch(bare.before.status.en, /Vent ready/);
  const s = run(bare.g, 0.4);
  assert.equal(s.vent.burns, bare.before.vent.burns, 'the flame found nothing to burn');
  assert.equal(s.vent.stalled, true, 'so the cannon stalls');
  assert.ok(bare.h.sounds.includes('ventStall'));
});

test('identity: the venting pilot clears minefield sectors, and the flame lights mines along the way', () => {
  let litByFlame = 0;
  for (const [level, seed] of [
    [25, 1],
    [26, 1],
    [28, 2],
    [30, 3],
    [34, 3],
  ]) {
    let previous = null;
    const flown = ventPilot(level, {
      seed,
      each: (now) => {
        if (previous && now.flames.length && !now.waves.length && !previous.blasts.length)
          litByFlame += now.mines.filter(
            (m) => m.fuse > 0 && previous.mines.some((o) => o.id === m.id && o.fuse < 0),
          ).length;
        previous = now;
      },
    });
    assert.ok(
      flown.s.level > level || flown.s.phase === 'won',
      `sector ${level}: ${flown.s.phase} (${flown.s.damageCause})`,
    );
    assert.ok(flown.s.vent.burns >= 1, `sector ${level}: the flame burned something`);
    assert.equal(flown.s.vent.burns, flown.s.vent.used, `sector ${level}: every aimed vent burned`);
    assert.ok(flown.h.ends.length <= 1);
  }
  assert.ok(litByFlame >= 1, 'a flame lit at least one mine in ordinary play');
});

test('identity: every cue of the voice is played by something a pilot can do', () => {
  const heard = new Set(),
    burned = openSector(1);
  stalk(burned.g);
  secondsUntilNextShot(burned.g, burned.h);
  const missed = ventIntoEmptySky();
  run(missed.g, 0.4);
  const cold = openSector(1);
  cold.g.update(1 / 60, input(['Space'], ['KeyV']));
  const hot = openSector(1);
  run(hot.g, 12, ['Space', 'ArrowLeft', 'ArrowDown']);
  for (const { h } of [burned, missed, cold, hot]) for (const name of h.sounds) heard.add(name);
  for (const name of [...OWN_CUES, 'shoot']) assert.ok(heard.has(name), `${name} was never played`);
  assert.ok(hot.h.sounds.indexOf('overheat') < hot.h.sounds.lastIndexOf('ventCool'));
  for (const name of heard)
    assert.ok(
      Object.hasOwn(meta.audio.cues, name) || Object.hasOwn(SHARED_SOUNDS, name),
      `${name} is declared`,
    );
  const perSecond = hot.h.sounds.length / hot.g.getState().elapsed;
  assert.ok(perSecond < 8, `${perSecond.toFixed(1)} sounds a second`);
});

function canvasLog() {
  const ctx = mockContext(),
    log = { texts: [], fills: new Set(), shakes: 0 };
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    log.texts.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  ctx.fillRect = () => log.fills.add(String(ctx.fillStyle));
  ctx.translate = () => log.shakes++;
  return { ctx, log };
}
const widthOf = (text, size) =>
  [...text].reduce(
    (sum, ch) => sum + (CJK.test(ch) || /[（）：，。！·]/.test(ch) ? size : size * 0.62),
    0,
  );
function tour(lang) {
  const { ctx, log } = canvasLog(),
    draw = (g) => g.draw(ctx),
    watched = (g, seconds, held = [], pressed = []) => {
      for (let n = 0; n < seconds * 60; n++) {
        g.update(1 / 60, input(held, n ? [] : pressed));
        draw(g);
      }
    };
  const first = canvasLog(),
    opening = openSector(1, { lang });
  opening.g.draw(first.ctx);
  watched(opening.g, 0.2, [], ['KeyV']);
  for (let n = 0; n < 60 * 40 && opening.g.getState().vent.used === 0; n++) {
    const s = opening.g.getState();
    opening.g.update(1 / 60, input(stalkKeys(s), s.vent.aimed ? ['KeyV'] : []));
    draw(opening.g);
  }
  const shakesAfterVent = log.shakes;
  watched(opening.g, 0.2, ['Space']);
  watched(opening.g, 0.3, ['Space'], ['KeyV']);
  const taught = log.texts.length;
  for (let n = 0; n < 60 * 8; n++) {
    const s = opening.g.getState();
    opening.g.update(1 / 60, input([...steer(s.player, 40, 280), 'Space']));
    draw(opening.g);
  }
  const afterLesson = log.texts.slice(taught).map((d) => d.text);
  const hot = openSector(1, { lang });
  watched(hot.g, 9, [...steer(hot.g.getState().player, 40, 280), 'Space']);
  watched(hot.g, 0.2, ['Space'], ['KeyV']);
  return { log, first: first.log, shakesAfterVent, afterLesson };
}
test('identity: the HUD, the prompts and the flame draw in both languages and fit the canvas', () => {
  const expected = {
    en: [
      'VENT NEEDS 80 HEAT',
      'HEAT 80+: GET CLOSE, V VENTS A FLAME',
      'PRESS V: BURN IT NOW',
      'V VENT READY',
      'RESTING',
      'CANNON RESTING',
      'COOLING',
      'OVERHEATED: TOO LATE TO VENT',
    ],
    zh: [
      '热量不足80，无法排热',
      '热量80以上：贴近敌机按 V 喷火',
      '按 V：立即喷火',
      'V 可排热',
      '休整中',
      '火炮休整中',
      '冷却中',
      '已过热：来不及排热',
    ],
  };
  for (const lang of ['en', 'zh']) {
    const { log, first, shakesAfterVent, afterLesson } = tour(lang),
      shown = (phrase) => log.texts.some((d) => d.text.includes(phrase));
    for (const phrase of expected[lang]) assert.ok(shown(phrase), `${lang}: "${phrase}" was drawn`);
    assert.ok(
      log.texts.some((d) => d.text === 'V'),
      'the key cap is drawn over the ship',
    );
    for (const { text, x, size, align } of log.texts) {
      if (lang === 'en') assert.doesNotMatch(text, CJK, `English screen shows "${text}"`);
      else assert.doesNotMatch(text, /[A-Za-z]{3,}/, `Chinese screen shows "${text}"`);
      assert.ok(size >= 9, `"${text}" is drawn at ${size}px`);
      if (text.length === 1) continue;
      const w = widthOf(text, size),
        left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      assert.ok(left >= 0 && left + w <= 480, `${lang}: "${text}" fits the canvas`);
    }
    assert.ok(shakesAfterVent >= 1, 'the vent shakes the screen');
    for (const colour of ['#ff5a2a', '#ff9a3c', '#fff1b8'])
      assert.ok(log.fills.has(colour), `the flame is drawn in ${colour}`);
    assert.ok(
      !afterLesson.some((text) => /GET CLOSE|BURN IT NOW|贴近敌机|立即喷火/.test(text)),
      'once a flame has burned something the lesson is not repeated',
    );
    assert.ok(first.fills.has('#1f1230'), 'the opening frame has the dawn panel');
    assert.ok(!first.fills.has('#102436') && !first.fills.has('#162c42'), 'and no house navy');
    assert.ok(first.fills.has('#ffb866') && first.fills.has('#ffe2cf'), 'dawn bands and contrails');
    assert.ok(first.fills.size >= 14, `the opening frame uses ${first.fills.size} colours`);
  }
});

test('identity: a wasted vent says so, shows no target first, and nothing is left on screen at the end', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = openSector(1, { lang }),
      { ctx, log } = canvasLog();
    let before = null;
    for (let n = 0; n < 60 * 30 && !before; n++) {
      const s = g.getState(),
        keys = [...steer(s.player, raidersAbove(s)[0]?.x < 240 ? 440 : 40, 280)];
      if (s.player.heat < 90) keys.push('Space');
      const clear =
        s.vent.ready &&
        !s.vent.aimed &&
        !s.enemies.some(
          (e) => !e.dead && Math.abs(e.x - s.player.x) < 110 && e.y > s.player.y - 190,
        );
      if (clear) {
        g.draw(ctx);
        before = s;
      }
      g.update(1 / 60, input(keys, clear ? ['KeyV'] : []));
    }
    assert.ok(before);
    const shown = (en, zh) => log.texts.some((d) => d.text.includes(lang === 'en' ? en : zh));
    assert.ok(shown('VENT: NO TARGET', '排热：无目标'), 'the gauge warns that nothing is in reach');
    assert.ok(shown('VENT READY: FLY UNDER A TARGET', '可排热：飞到目标下方'));
    assert.ok(!log.texts.some((d) => /BURN IT NOW|立即喷火/.test(d.text)));
    for (let n = 0; n < 30; n++) g.update(1 / 60, input());
    g.draw(ctx);
    assert.ok(shown('STALLED', '熄火'));
    assert.ok(shown('FLAME BURNED NOTHING: CANNON STALLED', '火焰扑空：火炮熄火'));
  }
  const lost = firstSeed([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], (seed) => {
    const { g, h } = openSector(4, { seed });
    for (let n = 0; n < 60 * 120; n++) {
      const s = g.getState();
      if (s.phase !== 'playing') return null;
      const p = s.player,
        keys = p.heat < 90 && !p.overheated ? ['Space'] : [],
        doomed =
          s.lives === 1 &&
          p.invincible === 0 &&
          s.vent.ready &&
          s.bullets.some(
            (b) => b.owner === 'enemy' && Math.hypot(b.x - p.x, b.y - p.y) < 28 && b.vy > 0,
          );
      g.update(1 / 60, input(keys, doomed ? ['KeyV'] : []));
      const after = g.getState();
      if (after.phase === 'lost' && (s.flames.length || s.shake > 0)) return { g, h, s, after };
    }
    return null;
  });
  assert.ok(lost, 'a run ended while its flame was still burning');
  assert.deepEqual(lost.after.flames, [], 'the flame is cleared with the run');
  assert.equal(lost.after.shake, 0, 'and so is the shake');
  const { ctx, log } = canvasLog();
  lost.g.draw(ctx);
  assert.equal(log.shakes, 0, 'the end screen does not shake');
  assert.equal(lost.h.ends.length, 1);
});

const MASH_KEYS = [
  'Space',
  'KeyK',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyJ',
  'KeyX',
  'KeyV',
  'KeyL',
];
const lowestTargetX = (s) => {
  const live = s.enemies.filter((e) => !e.dead),
    target = live.find((e) => e.boss) ?? live.sort((a, b) => b.y - a.y)[0];
  return target ? target.x + (target.parts?.l > 0 ? -26 : target.parts?.r > 0 ? 26 : 0) : null;
};
const ventTap = (c) => (c.n % 6 === 0 ? ['KeyV'] : []);
const BLIND_WITH_VENT = {
  'hold fire and mash V': (c) => ({ held: ['Space'], pressed: ventTap(c) }),
  'sweep, fire and mash V': (c) => ({
    held: ['Space', Math.floor(c.t / 1.5) % 2 ? 'ArrowLeft' : 'ArrowRight'],
    pressed: ventTap(c),
  }),
  'mash every key': (c) => {
    const held = MASH_KEYS.filter(() => c.random() < 0.5);
    return { held, pressed: c.n % 4 === 0 ? held.filter((k) => /Key[KVLX]/.test(k)) : [] };
  },
  'park, track and mash V': (c, s) => {
    const x = lowestTargetX(s),
      held = ['Space'];
    if (x !== null && x > s.player.x + 6) held.push('ArrowRight');
    else if (x !== null && x < s.player.x - 6) held.push('ArrowLeft');
    if (s.player.y < 262) held.push('ArrowDown');
    else if (s.player.y > 275) held.push('ArrowUp');
    return { held, pressed: ventTap(c) };
  },
};
function blindRun(level, name, seed, seconds) {
  const { g } = openSector(level, { seed }),
    c = { n: 0, t: 0, random: seeded(seed * 31 + 5) };
  for (; c.n < 60 * seconds; c.n++) {
    const s = g.getState();
    if (s.phase !== 'playing' || s.level > level) break;
    c.t = c.n / 60;
    const { held, pressed } = BLIND_WITH_VENT[name](c, s);
    g.update(1 / 60, input([...held, ...pressed], pressed));
  }
  const s = g.getState();
  return { cleared: s.phase === 'won' || s.level > level, vents: s.vent.used };
}
for (const name of Object.keys(BLIND_WITH_VENT))
  test(`identity: blind play with the vent (${name}) clears at most 25% of any sector from sector 3 on`, (t) => {
    const parked = name.startsWith('park'),
      seeds = parked ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4],
      line = [];
    let vents = 0;
    for (let level = 3; level <= SECTOR_COUNT; level++) {
      const runs = seeds.map((seed) => blindRun(level, name, seed, parked ? 150 : 120)),
        wins = runs.filter((r) => r.cleared).length / seeds.length;
      vents += runs.reduce((sum, r) => sum + r.vents, 0);
      if (wins) line.push(`${level}:${Math.round(wins * 100)}%`);
      assert.ok(wins <= 0.25, `${name} cleared ${wins * 100}% of sector ${level}`);
    }
    t.diagnostic(`${name}: ${vents} vents, wins ${line.join(' ') || 'none'}`);
    assert.ok(vents > 60, `the policy really vents (${vents} times)`);
  });

const FUZZ_KEYS = [...MASH_KEYS, 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Enter'];
for (const [level, seed, hz] of [
  [1, 1, 60],
  [14, 2, 30],
  [27, 3, 120],
  [34, 4, 144],
])
  test(`identity: long seeded play with the vent in use stays finite and bounded (sector ${level}, ${hz} Hz)`, (t) => {
    const random = seeded(seed * 13 + 1),
      { g, h } = openSector(level, { seed, lang: seed % 2 ? 'en' : 'zh' }),
      ctx = mockContext();
    let held = [],
      vents = 0;
    for (let n = 0; n < hz * 90; n++) {
      if (random() < 0.06) held = FUZZ_KEYS.filter((k) => random() < (k === 'Space' ? 0.9 : 0.25));
      const pressed = random() < 0.2 ? ['KeyV', 'KeyL', 'KeyK'].filter(() => random() < 0.5) : [];
      g.update(1 / hz, input([...held, ...pressed], pressed));
      if (n % 15) continue;
      const s = g.getState();
      finiteDeep(s);
      g.draw(ctx);
      vents = Math.max(vents, s.vent.used);
      assert.ok(s.flames.length <= 1 && s.particles.length <= 160, 'effects are capped');
      assert.ok(s.player.heat >= 0 && s.player.heat <= 100);
      assert.ok(s.vent.recover >= 0 && s.vent.recover <= VENT.stall);
      assert.ok(s.vent.refuse >= 0 && s.vent.refuse <= VENT.refuse);
      assert.ok(s.vent.burns <= s.vent.used && s.shake >= 0 && s.shake <= VENT.shake);
      assert.ok(!s.vent.ready || (s.player.heat >= VENT.heat && !s.player.overheated));
      assert.ok(!s.vent.aimed || s.vent.ready);
      assert.equal(JSON.stringify(s), JSON.stringify(JSON.parse(JSON.stringify(s))));
      if (s.phase !== 'playing') {
        assert.deepEqual(s.flames, []);
        assert.equal(h.ends.length, 1);
        break;
      }
    }
    assert.ok(h.ends.length <= 1);
    t.diagnostic(
      `${vents} vents, ${g.getState().phase} after ${g.getState().elapsed.toFixed(0)} s`,
    );
    assert.ok(vents >= 1, 'the fuzz really vents');
  });

test('identity: ten minutes of a venting campaign stay finite, bounded and end at most once', (t) => {
  let frames = 0;
  const flown = ventPilot(1, {
    seed: 6,
    until: () => false,
    each: (now) => {
      if (frames++ % 30) return;
      finiteDeep(now);
      assert.ok(now.flames.length <= 1 && now.particles.length <= 160 && now.bullets.length < 400);
      assert.ok(now.vent.burns <= now.vent.used);
      assert.ok(now.player.heat >= 0 && now.player.heat <= 100);
    },
  });
  const { s, h } = flown;
  t.diagnostic(
    `${s.elapsed.toFixed(0)} s, sector ${s.level}, ${s.vent.used} vents, ${s.vent.burns} burned something, score ${s.score}`,
  );
  assert.ok(s.elapsed > 500 || s.phase !== 'playing');
  assert.ok(s.level >= 8, `the venting pilot reached sector ${s.level}`);
  assert.ok(s.vent.used >= 5);
  assert.equal(s.vent.burns, s.vent.used, 'a vent pressed on an aimed HUD always burns');
  assert.equal(h.ends.length, s.phase === 'playing' ? 0 : 1);
  assert.ok(s.score > 0 && Number.isFinite(s.score));
});

const TICK = 1 / 120;
function underCarrier(shape, dx, dy, turrets = 9) {
  const h = harness({ seed: 3 }),
    s = createSkyState(5);
  Object.assign(s, { spawnClock: 1e9, hazardClock: 1e9, spawned: s.quota, carrierSpawned: true });
  const boss = Object.assign(makeCarrier(s), {
    shape,
    y: 88,
    vx: 40,
    vy: 0,
    age: 3,
    parts: { l: turrets, r: turrets },
    partMax: 9,
  });
  s.enemies = [boss];
  Object.assign(s.player, { x: boss.x + dx, y: boss.y + dy, heat: 95, invincible: 100 });
  return { s, h, boss };
}
const mountSum = (boss) => boss.parts.l + boss.parts.r;
for (const shape of ['carrier', 'dread', 'wasp'])
  test(`identity: under a ${shape} with live turrets, a vent the HUD calls aimed always burns a mount`, (t) => {
    let aimed = 0,
      centred = 0,
      refusedAim = 0;
    for (const dx of [-120, -64, -48, -32, -16, 0, 16, 32, 48, 64, 120])
      for (const dy of [56, 62, 68, 74, 80, 86, 92, 98, 104, 110, 116, 122, 128, 150])
        for (let phase = 0; phase < 12; phase++) {
          const { s, h, boss } = underCarrier(shape, dx, dy);
          for (let n = 0; n <= phase; n++) stepSky(s, TICK, input(['ArrowRight']), h.env);
          const label = `${shape} dx ${dx} dy ${dy} phase ${phase}`,
            before = mountSum(boss),
            hp = boss.hp;
          if (!s.vent.aimed) {
            refusedAim++;
            continue;
          }
          aimed++;
          if (dx === 0) centred++;
          stepSky(s, TICK, input(['ArrowRight'], ['KeyV']), h.env);
          assert.equal(s.vent.used, 1, label);
          assert.equal(s.vent.burns, 1, `${label}: the flame burned on the tick of the press`);
          assert.ok([4, 8].includes(before - mountSum(boss)), `${label}: a mount lost 4`);
          for (let n = 0; n < 48; n++) stepSky(s, TICK, input(), h.env);
          assert.equal(s.vent.stalled, false, `${label}: the cannon did not stall`);
          assert.equal(s.vent.rest, VENT.recovery, label);
          assert.ok(!h.sounds.includes('ventStall'), label);
          assert.equal(boss.hp, hp, `${label}: the core is flame-proof`);
          assert.ok(before - mountSum(boss) <= 8, `${label}: each mount burns once per flame`);
        }
    t.diagnostic(`${aimed} aimed vents (${centred} centred), ${refusedAim} positions out of reach`);
    assert.ok(aimed >= 300, `${aimed} aimed vents were tried`);
    assert.ok(centred >= 60, `${centred} of them were centred under the core`);
    assert.ok(refusedAim >= 100, 'the grid also covers positions out of reach');
  });

test('identity: a carrier with no turrets left is never a target and its core never burns', () => {
  for (const shape of ['carrier', 'dread', 'wasp'])
    for (const dx of [-32, 0, 32])
      for (const dy of [62, 86, 110])
        for (let phase = 0; phase < 12; phase += 3) {
          const { s, h, boss } = underCarrier(shape, dx, dy, 0);
          for (let n = 0; n <= phase; n++) stepSky(s, TICK, input(), h.env);
          assert.equal(s.vent.ready, true);
          assert.equal(s.vent.aimed, false, `${shape} ${dx},${dy}: the core is not a target`);
          const hp = boss.hp;
          stepSky(s, TICK, input([], ['KeyV']), h.env);
          for (let n = 0; n < 48; n++) stepSky(s, TICK, input(), h.env);
          assert.equal(boss.hp, hp);
          assert.equal(s.vent.burns, 0);
          assert.equal(s.vent.stalled, true);
        }
});
