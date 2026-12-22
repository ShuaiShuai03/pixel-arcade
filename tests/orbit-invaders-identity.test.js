import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta, LEVEL_COUNT } from '../src/games/orbit-invaders.js';
import { levelOf } from '../src/games/orbit-invaders-waves.js';
import { body } from '../src/games/orbit-invaders-sprites.js';
import {
  MAX_RETURN_CHARGE,
  RETURN_RECOIL,
  RETURN_SHARDS,
} from '../src/games/orbit-invaders-plate.js';
import { InputState } from '../src/shared/input.js';
import { SHARED_SOUNDS, voiceProblems } from '../src/shared/audio.js';
import { harness, input, mockContext } from './harness.js';

const HZ = 60;
const HZS = [30, 60, 120];
const SEEDS = [1, 2, 3, 4, 5, 6];
const OWN_CUES = ['plate', 'pip1', 'pip2', 'volley', 'salvo', 'clank', 'lapse', 'refuse'];
const CJK = /[一-鿿]/;
const SHIP_ACCEL = 1400;
const PLATE_REACH = 22;
const PLATE_CLEAR = 29;
const HULL_CLEAR = 24;
const RAISE_LEAD = 0.14;
const SHARD = { speed: 340, fan: 45, gap: 9, y: 264 };
const RAIN_LEVEL = 18;
const SHIELD_LEVEL = 21;

function open(level = 1, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  let unlocked = level;
  h.env.progress = { unlocked: () => unlocked, unlock: (n) => (unlocked = Math.max(unlocked, n)) };
  const g = createGame(h.env);
  if (level > 1) g.update(1 / HZ, input([], ['Space']));
  return { g, h };
}
const step = (g, held = [], pressed = [], hz = HZ) => {
  g.update(1 / hz, input(held, pressed));
  return g.getState();
};
const tapGuard = (g, code = 'ShiftLeft') => step(g, [], [code]);
const cleared = (s, level) => s.phase === 'won' || s.wave > level;

function steerKeys(ship, goal) {
  const rest = ship.x + (ship.vx * Math.abs(ship.vx)) / (2 * SHIP_ACCEL),
    error = goal - rest;
  return error > 1.2 ? ['ArrowRight'] : error < -1.2 ? ['ArrowLeft'] : [];
}
const coverBlocks = (view, x) =>
  view.shields.some((b) => b.blocks.some((c) => c.hp > 0 && x > c.x - 3 && x < c.x + c.w + 3));
function arrivals(view) {
  return view.bullets
    .filter((b) => b.vy > 0 && b.y < 262)
    .map((b) => {
      const t = (262 - b.y) / b.vy;
      return { t, x: b.x + b.vx * t, damage: b.damage, y: b.y };
    })
    .filter((r) => r.t < 1.3 && !(r.y < 240 && coverBlocks(view, r.x)));
}
function catchSpot(view, rounds, want) {
  let best = null;
  for (let x = 32; x <= 448; x++) {
    const gaps = rounds.map((r) => Math.abs(r.x - x)),
      near = rounds.filter((r, i) => gaps[i] < PLATE_REACH);
    if (!near.length || gaps.some((gap) => gap >= PLATE_REACH && gap < PLATE_CLEAR)) continue;
    const first = Math.min(...near.map((r) => r.t)),
      last = Math.max(...near.map((r) => r.t)),
      away = Math.abs(x - view.ship.x),
      reach = away / 200 + (away > 3 ? 0.15 : 0),
      margin = Math.min(...gaps.map((gap) => (gap < PLATE_REACH ? PLATE_REACH - gap : gap - 25)));
    if (near.reduce((n, r) => n + r.damage, 0) !== want || last - first > 0.5) continue;
    if (first < view.barrierCooldown + 0.05 || reach > first) continue;
    if (!best || margin > best.margin) best = { x, first, reach, margin };
  }
  return best;
}
function safeSpot(view, rounds) {
  for (let reach = 0; reach < 440; reach += 4)
    for (const x of [view.ship.x - reach, view.ship.x + reach])
      if (x >= 22 && x <= 458 && !rounds.some((r) => Math.abs(r.x - x) < HULL_CLEAR)) return x;
  return view.ship.x;
}
function makeCatcher(want, worth = () => true) {
  let spot = null;
  return (view) => {
    const ship = view.ship;
    if (view.barrier > 0) return { held: steerKeys(ship, spot ?? ship.x), pressed: [] };
    const rounds = arrivals(view),
      plan = catchSpot(view, rounds, want);
    if (!plan || !worth(view, plan))
      return { held: steerKeys(ship, safeSpot(view, rounds)), pressed: [] };
    spot = plan.x;
    const ready = plan.first <= RAISE_LEAD && Math.abs(ship.x - spot) < 2.5;
    return { held: steerKeys(ship, spot), pressed: ready ? ['ShiftLeft'] : [] };
  };
}
function makeGunner(pick) {
  return (view) => {
    const ship = view.ship,
      rounds = arrivals(view).filter((r) => r.t < 0.7),
      target = pick(view);
    if (rounds.some((r) => Math.abs(r.x - ship.x) < HULL_CLEAR))
      return { held: steerKeys(ship, safeSpot(view, rounds)), pressed: [] };
    if (!target) return { held: [], pressed: [] };
    const goal = target.x + (target.motionVx ?? 0) * ((270 - target.y) / 390),
      held = steerKeys(ship, goal);
    if (Math.abs(ship.x - goal) < 6 && view.heat < 0.85) held.push('Space');
    return { held, pressed: [] };
  };
}
function playUntil(g, policy, done, seconds = 60, hz = HZ) {
  for (let frame = 0; frame < seconds * hz; frame++) {
    const view = g.getState();
    if (done(view)) return view;
    if (view.phase !== 'playing') return null;
    const keys = policy(view);
    g.update(1 / hz, input(keys.held, keys.pressed));
  }
  return null;
}
function charge(level, want, { seed = 1, lang = 'en', seconds = 60, hz = HZ } = {}) {
  const game = open(level, { seed, lang }),
    view = playUntil(
      game.g,
      makeCatcher(want),
      (s) => s.barrier > 0 && s.barrierCharge >= want,
      seconds,
      hz,
    );
  assert.ok(view, `level ${level} seed ${seed}: the plate catches ${want}`);
  return { ...game, view };
}

function firstHit(view, centre, k, delay) {
  const x0 = centre + k * SHARD.gap,
    y0 = SHARD.y + Math.abs(k) * 2;
  for (let t = 0; t < 0.9; t += 1 / 120) {
    const x = x0 + k * SHARD.fan * t,
      y = y0 - SHARD.speed * t,
      at = delay + t;
    for (const e of view.enemies) {
      const size = body(e),
        dx = Math.abs(x - e.x - (e.motionVx ?? 0) * at),
        dy = Math.abs(y - e.y - (e.motionVy ?? 0) * at);
      if (dx < size.w / 2 + 4 && dy < size.h / 2 + 4)
        return { id: e.id, solid: dx < size.w / 2 - 4 };
    }
    if (view.ufo) {
      const dx = Math.abs(x - view.ufo.x - 1 - view.ufo.vx * at);
      if (dx < 25 && Math.abs(y - view.ufo.y) < 10) return { id: 'ufo', solid: dx < 15 };
    }
  }
  return null;
}
function shotFrom(view, centre, delay, wanted) {
  const count = RETURN_SHARDS[Math.min(MAX_RETURN_CHARGE, view.barrierCharge)],
    half = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    const hit = firstHit(view, centre, i - half, delay);
    if (hit?.solid && wanted(hit.id, view)) return hit.id;
  }
  return null;
}
function makeSniper(wanted) {
  return (view) => {
    const ship = view.ship,
      here = Math.max(32, Math.min(448, ship.x));
    if (shotFrom(view, here, 0, wanted) !== null) return { held: [], pressed: ['ShiftLeft'] };
    let best = null;
    for (let centre = 32; centre <= 448; centre += 4) {
      const travel = Math.abs(centre - ship.x) / 190 + 0.1;
      if (travel > view.barrier - 0.1 || (best && travel >= best.travel)) continue;
      if (shotFrom(view, centre, travel, wanted) !== null) best = { centre, travel };
    }
    return { held: best ? steerKeys(ship, best.centre) : [], pressed: [] };
  };
}
function snipe(g, wanted) {
  const sniper = makeSniper(wanted),
    before = g.getState().plateLog.launches;
  return playUntil(g, sniper, (s) => s.plateLog.launches > before || s.barrier <= 0, 2);
}
const settle = (g, seconds = 1.2, held = []) => {
  let s = g.getState();
  for (let f = 0; f < seconds * HZ; f++) s = step(g, held);
  return s;
};

test('the signature and the voice are declared, well formed and on the assigned timbre', () => {
  assert.deepEqual(meta.signature.name, { en: 'Plate return-fire', zh: '护板反击' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 150, `English description is ${en.length} long`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && zh.length >= 30);
  for (const word of ['Shift', 'hit', 'shards', 'third', 'timer'])
    assert.ok(en.includes(word), word);
  for (const word of ['Shift', '碎片', '第三发', '时间']) assert.ok(zh.includes(word), word);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 0.9);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  const row = meta.keys.find((k) => k.label.en === 'Return fire');
  assert.ok(row && /Shift/.test(row.keys.en) && CJK.test(row.keys.zh) && CJK.test(row.label.zh));
  assert.ok(/return fire/.test(meta.description.en) && meta.description.zh.includes('反击'));
  assert.deepEqual(meta.touchControls.map((c) => c.code).toSorted(), [
    'ArrowLeft',
    'ArrowRight',
    'ShiftLeft',
    'Space',
  ]);
  assert.deepEqual(RETURN_SHARDS, [0, 2, 5]);
  assert.equal(MAX_RETURN_CHARGE, 2);
});

test('a fresh game shows the plate ready, uncharged and unused, with the mechanic in the status', () => {
  for (const lang of ['en', 'zh']) {
    const s = open(1, { lang }).g.getState();
    assert.equal(s.barrierCharge, 0);
    assert.deepEqual(s.volley, []);
    assert.deepEqual(s.plateLog, {
      raises: 0,
      catches: 0,
      launches: 0,
      breaks: 0,
      lapses: 0,
      refusals: 0,
    });
    assert.ok(s.status.en.endsWith('Plate ready') && s.status.zh.endsWith('护板就绪'));
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  }
});

test('Shift raises the plate, a caught round charges it and a second Shift launches two shards', () => {
  for (const seed of SEEDS)
    for (const code of seed % 2 ? ['ShiftLeft'] : ['ShiftRight']) {
      const { g, h, view } = charge(1, 1, { seed });
      assert.equal(view.barrierCharge, 1);
      assert.equal(view.barrierHp, 2);
      assert.equal(view.plateLog.catches, 1);
      assert.ok(h.sounds.includes('plate') && h.sounds.includes('pip1'));
      assert.ok(view.status.en.includes('1 caught: guard again returns ×2'));
      assert.ok(view.status.zh.includes('已接1发') && view.status.zh.includes('反击×2'));
      const cooldown = view.barrierCooldown,
        after = tapGuard(g, code);
      assert.equal(after.volley.length, 2, `seed ${seed}`);
      assert.ok(after.volley.every((p) => p.vy < 0 && p.shard && p.damage === 1));
      assert.equal(after.lastVolley, 2);
      assert.equal(after.barrier, 0);
      assert.equal(after.barrierWidth, 0);
      assert.equal(after.barrierHp, 0);
      assert.equal(after.barrierCharge, 0);
      assert.equal(after.plateLog.launches, 1);
      assert.ok(after.barrierCooldown < cooldown && after.barrierCooldown > 3.9);
      assert.ok(after.scopeFlash > 0);
      assert.equal(h.sounds.at(-1), 'volley');
      assert.ok(after.status.en.includes('Plate recharging'));
      assert.ok(after.status.zh.includes('护板充能'));
      assert.equal(h.ends.length, 0);
    }
});

function touchFrame(g, pad, held, taps) {
  for (const code of ['ArrowLeft', 'ArrowRight', 'Space'])
    if (held.includes(code)) pad.down(code, `touch-${code}`);
    else pad.up(`touch-${code}`);
  for (const code of taps) pad.down(code, `touch-${code}`);
  g.update(1 / HZ, pad);
  for (const code of taps) pad.up(`touch-${code}`);
  pad.flush();
}
test('the guard touch button double-taps: the first tap raises the plate, the second launches it', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    const { g, h } = open(1, { seed }),
      pad = new InputState(),
      catcher = makeCatcher(1);
    let view = g.getState();
    for (let f = 0; f < 60 * HZ && !(view.barrier > 0 && view.barrierCharge > 0); f++) {
      const keys = catcher(view);
      touchFrame(g, pad, keys.held, keys.pressed);
      view = g.getState();
    }
    assert.equal(view.barrierCharge, 1, `seed ${seed}`);
    assert.equal(view.plateLog.raises, 1);
    touchFrame(g, pad, [], ['ShiftLeft']);
    const after = g.getState();
    assert.equal(after.volley.length, 2);
    assert.equal(after.plateLog.launches, 1);
    assert.equal(h.sounds.at(-1), 'volley');
  }
});

test('a held guard key never launches: only a fresh tap does, and an unspent charge lapses', () => {
  const { g, h } = open(1, { seed: 2 }),
    pad = new InputState(),
    catcher = makeCatcher(1);
  let view = g.getState(),
    charged = false;
  for (let f = 0; f < 60 * HZ && view.plateLog.lapses === 0; f++) {
    const keys = catcher(view);
    for (const code of ['ArrowLeft', 'ArrowRight'])
      if (keys.held.includes(code)) pad.down(code, code);
      else pad.up(code);
    if (keys.pressed.length) pad.down('ShiftLeft', 'ShiftLeft');
    g.update(1 / HZ, pad);
    pad.flush();
    view = g.getState();
    charged ||= view.barrierCharge > 0;
  }
  assert.ok(charged);
  assert.equal(view.plateLog.launches, 0);
  assert.equal(view.plateLog.lapses, 1);
  assert.equal(view.barrierCharge, 0);
  assert.deepEqual(view.volley, []);
  assert.ok(h.sounds.includes('lapse'));
  const idle = open(1);
  for (let f = 0; f < 2 * HZ; f++) step(idle.g, ['ShiftLeft', 'ShiftRight']);
  assert.equal(idle.g.getState().plateLog.raises, 0);
});

test('the decision is real: an aimed launch thins the fleet, holding the plate keeps the cover', () => {
  for (const seed of SEEDS) {
    const launched = charge(1, 1, { seed }),
      before = launched.view,
      fired = snipe(launched.g, () => true);
    assert.equal(fired.plateLog.launches, 1, `seed ${seed}: a shot was lined up`);
    assert.equal(fired.barrier, 0);
    const after = settle(launched.g);
    assert.ok(after.enemies.length < before.enemies.length, `seed ${seed}: a shard killed`);
    assert.ok(after.score >= before.score + 100);
    assert.equal(after.shotsFired, 0);
    const held = charge(1, 1, { seed }),
      kept = step(held.g);
    assert.ok(kept.barrier > 0 && kept.barrierWidth > 0 && kept.barrierHp === 2);
    const later = settle(held.g, 2);
    assert.equal(later.plateLog.launches, 0);
    assert.equal(later.plateLog.lapses, 1);
    assert.equal(
      later.enemies.length,
      before.enemies.length,
      `seed ${seed}: holding kills nothing`,
    );
    assert.equal(later.score, before.score);
  }
});

test('a launch costs the plate at once and kicks the gun back for a quarter second', () => {
  const { g } = charge(1, 1, { seed: 3 }),
    quiet = Math.floor((RETURN_RECOIL - 4 / 240) * HZ) - 1;
  tapGuard(g);
  let s = g.getState();
  for (let f = 0; f < quiet; f++) s = step(g, ['Space']);
  assert.equal(s.shotsFired, 0, 'recoil holds the gun');
  for (let f = 0; f < 4; f++) s = step(g, ['Space']);
  assert.equal(s.shotsFired, 1, 'the gun is back after the recoil');
});

test('two caught hits make a five-shard salvo that wounds the dreadnought overhead', () => {
  const { g, h, view } = charge(RAIN_LEVEL, 2);
  assert.equal(view.barrierCharge, 2);
  assert.equal(view.barrierHp, 1);
  assert.equal(view.lives, 3);
  assert.ok(h.sounds.includes('pip2'));
  assert.ok(view.status.en.includes('2 caught: guard again returns ×5'));
  const boss = view.enemies.find((e) => e.role === 'commander'),
    after = tapGuard(g);
  assert.equal(after.volley.length, 5);
  assert.equal(after.lastVolley, 5);
  assert.equal(h.sounds.at(-1), 'salvo');
  const xs = after.volley.map((p) => p.vx);
  assert.deepEqual(xs, [-90, -45, 0, 45, 90]);
  const later = settle(g, 1.1),
    hurt = boss.hp - later.enemies.find((e) => e.role === 'commander').hp;
  assert.ok(hurt >= 1 && hurt <= 5, `the salvo took ${hurt} from the boss`);
  assert.deepEqual(later.volley, []);
});

test('greed is punished: a third hit breaks the plate and the charge is gone', () => {
  const { g, h } = open(RAIN_LEVEL),
    broken = playUntil(g, makeCatcher(3), (s) => s.plateLog.breaks > 0, 60);
  assert.ok(broken, 'three rounds reached the plate');
  assert.equal(broken.barrierCharge, 0);
  assert.equal(broken.barrier, 0);
  assert.equal(broken.barrierHp, 0);
  assert.equal(broken.lives, 3);
  assert.equal(broken.plateLog.launches, 0);
  assert.ok(h.sounds.includes('clank'));
  const after = tapGuard(g);
  assert.deepEqual(after.volley, []);
  assert.equal(after.plateLog.refusals, 1);
  assert.equal(after.plateNoteKind, 'recharging');
  assert.equal(h.sounds.at(-1), 'refuse');
});

test('refusals: an empty plate and a recharging plate refuse the tap and change nothing else', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = open(1, { lang });
    let s = tapGuard(g);
    assert.equal(s.plateLog.raises, 1);
    assert.equal(h.sounds.at(-1), 'plate');
    assert.ok(s.status.en.endsWith('Plate up, nothing caught yet'));
    assert.ok(s.status.zh.endsWith('护板展开，尚未接到来弹'));
    const up = s.barrier;
    for (let n = 1; n <= 5; n++) {
      s = tapGuard(g);
      assert.equal(s.plateLog.refusals, n);
      assert.equal(s.plateNoteKind, 'empty');
      assert.ok(s.plateNote > 0);
      assert.equal(h.sounds.at(-1), 'refuse');
    }
    assert.ok(s.barrier > 0 && s.barrier < up && s.barrierHp === 3);
    assert.equal(s.plateLog.launches, 0);
    assert.deepEqual(s.volley, []);
    s = settle(g, 1.1);
    assert.equal(s.barrier, 0);
    assert.equal(s.plateLog.lapses, 0, 'an empty plate has nothing to lose');
    const cooldown = s.barrierCooldown;
    s = tapGuard(g);
    assert.equal(s.plateNoteKind, 'recharging');
    assert.equal(s.plateLog.refusals, 6);
    assert.equal(s.plateLog.raises, 1);
    assert.ok(s.barrierCooldown < cooldown && s.barrier === 0);
    s = settle(g, 4);
    assert.equal(s.barrierCooldown, 0);
    assert.ok(s.status.en.endsWith('Plate ready'));
    s = tapGuard(g);
    assert.equal(s.plateLog.raises, 2);
    assert.equal(s.barrierHp, 3);
    assert.equal(s.barrierCharge, 0);
  }
});

test('shield projectors do not stop return fire: a shard kills a screened ship the gun cannot hurt', () => {
  const screened = (id, view) => view.enemies.some((e) => e.id === id && e.shielded);
  for (const seed of SEEDS) {
    const { g, view } = charge(SHIELD_LEVEL, 1, { seed }),
      projectors = view.enemies.filter((e) => e.role === 'projector').length;
    assert.ok(projectors >= 1 && view.enemies.some((e) => e.shielded), `seed ${seed}`);
    const fired = snipe(g, screened);
    assert.equal(fired.plateLog.launches, 1, `seed ${seed}: a screened ship was lined up`);
    let prior = fired,
      pierced = null;
    for (let f = 0; f < 1.2 * HZ && !pierced; f++) {
      const next = step(g);
      for (const e of prior.enemies)
        if (e.shielded && (next.enemies.find((o) => o.id === e.id)?.hp ?? 0) < e.hp) pierced = e;
      if (!pierced) prior = next;
    }
    assert.ok(pierced, `seed ${seed}: a shard went through the screen`);
    assert.equal(prior.shotsFired, 0);
    assert.equal(g.getState().enemies.filter((e) => e.role === 'projector').length, projectors);
    assert.ok(g.getState().score >= fired.score + 100);
  }
  const { g } = open(SHIELD_LEVEL),
    target = g.getState().enemies.find((e) => e.shielded && e.role === 'scout' && e.type === 2),
    gunner = makeGunner((view) => view.enemies.find((e) => e.id === target.id));
  let s = g.getState();
  for (let f = 0; f < 4 * HZ; f++) {
    const keys = gunner(s);
    s = step(g, keys.held, keys.pressed);
  }
  const survivor = s.enemies.find((o) => o.id === target.id);
  assert.ok(s.shotsFired >= 4);
  assert.equal(survivor.hp, target.hp, 'the gun is stopped on the screen');
  assert.equal(survivor.shielded, true);
});

test("shards fly over the player's own bunkers and never chip the cover", () => {
  let proven = 0;
  for (const seed of SEEDS) {
    const { g, view } = charge(1, 1, { seed }),
      bunker = view.shields
        .filter((b) => b.blocks.slice(0, 7).some((c) => c.hp > 0))
        .sort((a, b) => Math.abs(a.x + 21 - view.ship.x) - Math.abs(b.x + 21 - view.ship.x))[0],
      goal = bunker.x + 21;
    let s = view;
    while (s.barrier > 0.12 && Math.abs(s.ship.x - goal) > 5) s = step(g, steerKeys(s.ship, goal));
    if (s.barrier <= 0) continue;
    const cover = (state) => state.shields.find((b) => b.id === bunker.id).hp,
      before = cover(s);
    s = tapGuard(g);
    assert.equal(s.volley.length, 2);
    let crossed = 0,
      disturbed = false;
    for (let f = 0; f < 12; f++) {
      const live = s.shields.find((b) => b.id === bunker.id).blocks.filter((c) => c.hp > 0),
        over = s.volley.filter((p) =>
          live.some(
            (c) => Math.abs(p.x - c.x - 3) < 6 && Math.abs(p.y - c.y - 3) < 6 && p.y > c.y - 3,
          ),
        );
      disturbed ||= s.bullets.some(
        (b) => b.x > bunker.x - 8 && b.x < bunker.x + 50 && b.y > 225 && b.y < 268,
      );
      const next = step(g);
      for (const p of over) {
        crossed++;
        assert.ok(
          next.volley.some((q) => q.id === p.id),
          `seed ${seed}: a shard stopped on cover`,
        );
      }
      s = next;
    }
    if (!crossed || disturbed) continue;
    assert.equal(cover(s), before, `seed ${seed}: the bunker is untouched`);
    proven++;
  }
  assert.ok(proven >= 3, `only ${proven} seeds put shards through a bunker`);
});

test('a shard that reaches the bonus craft downs it for the usual 250, once', () => {
  const { g, h } = open(RAIN_LEVEL),
    flagship = (view) => view.enemies.find((e) => e.role === 'commander'),
    rightEscort = (view) =>
      view.enemies
        .filter((e) => e.role !== 'commander' && e.x > flagship(view).x)
        .sort((a, b) => a.x - b.x)[0],
    gunner = makeGunner(rightEscort);
  assert.ok(
    playUntil(g, gunner, (s) => !rightEscort(s), 12),
    'the escorts on the right are shot down before the craft arrives',
  );
  const craft = (id) => id === 'ufo',
    dodge = makeCatcher(99),
    sniper = makeSniper(craft),
    catcher = makeCatcher(2, (view, plan) => {
      const charged = { ...view, barrierCharge: 2 };
      for (let centre = plan.x - 90; centre <= plan.x + 90; centre += 6)
        if (centre >= 32 && centre <= 448) {
          const delay = plan.first + Math.abs(centre - plan.x) / 190 + 0.2;
          if (delay < plan.first + 0.6 && shotFrom(charged, centre, delay, craft) !== null)
            return true;
        }
      return false;
    });
  let before = null;
  const hit = playUntil(
    g,
    (view) => {
      if (!view.ufo) return dodge(view);
      if (view.barrier > 0 && view.barrierCharge > 0) {
        const keys = sniper(view);
        if (keys.pressed.length) before = view;
        return keys;
      }
      return catcher(view);
    },
    (s) => s.plateLog.launches > 0 && !s.volley.length,
    30,
  );
  assert.ok(hit && before, 'a salvo was lined up on the craft');
  assert.equal(hit.ufo, null);
  assert.equal(hit.ufoPasses, 0);
  assert.equal(hit.score, before.score + 250);
  assert.ok(h.sounds.includes('salvo'));
  const later = settle(g, 3);
  assert.equal(later.ufo, null);
  assert.equal(later.score - hit.score, (later.intercepts - hit.intercepts) * 10);
});

function drawnText(g) {
  const calls = [],
    ctx = new Proxy(mockContext(), {
      get: (target, key) => (key === 'fillText' ? (text) => calls.push(String(text)) : target[key]),
    });
  g.draw(ctx);
  return calls;
}
const textWidth = (text, size) =>
  [...text].reduce((w, c) => w + (/[一-鿿（）：·×]/.test(c) ? size : size * 0.6), 0);

test('whenever the HUD offers return fire, a tap on that very tick launches it', () => {
  for (const hz of HZS)
    for (const seed of SEEDS.slice(0, 3)) {
      const lead = open(1, { seed }),
        catcher = makeCatcher(1),
        keys = [];
      for (let s = lead.g.getState(); !(s.barrier > 0 && s.barrierCharge > 0);) {
        assert.ok(keys.length < 60 * hz && s.phase === 'playing', `${hz} Hz seed ${seed}: a catch`);
        keys.push(catcher(s));
        s = step(lead.g, keys.at(-1).held, keys.at(-1).pressed, hz);
      }
      let offered = 0;
      for (let wait = 0; wait < hz; wait++) {
        const { g } = open(1, { seed });
        for (const frame of keys) g.update(1 / hz, input(frame.held, frame.pressed));
        for (let f = 0; f < wait; f++) g.update(1 / hz, input());
        const s = g.getState(),
          offer = s.status.en.includes('guard again returns ×2'),
          prompt = drawnText(g).some((text) => text.includes('GUARD AGAIN: RETURN FIRE ×2')),
          after = step(g, [], ['ShiftLeft'], hz);
        assert.equal(prompt, offer, `${hz} Hz seed ${seed} wait ${wait}: canvas and status agree`);
        if (!offer) {
          assert.equal(after.plateLog.launches, 0);
          assert.equal(after.plateLog.lapses, 1);
          assert.equal(after.plateNoteKind, 'recharging');
          break;
        }
        assert.equal(after.plateLog.launches, 1, `${hz} Hz seed ${seed} wait ${wait}`);
        assert.equal(after.volley.length, 2);
        offered++;
      }
      assert.ok(offered >= hz * 0.6, `${hz} Hz seed ${seed}: offered on ${offered} ticks`);
    }
});

const pickTarget = (view) => {
  const open = view.enemies.filter((e) => !e.shielded),
    pool = open.some((e) => e.role === 'projector')
      ? open.filter((e) => e.role === 'projector')
      : open.length
        ? open
        : view.enemies;
  return pool.reduce(
    (best, e) =>
      !best ||
      Math.abs(e.x - view.ship.x) * 0.6 - e.y * 0.7 <
        Math.abs(best.x - view.ship.x) * 0.6 - best.y * 0.7
        ? e
        : best,
    null,
  );
};
function makeDuelist(want = 1) {
  const catcher = makeCatcher(want),
    sniper = makeSniper(() => true),
    gunner = makeGunner(pickTarget);
  return (view) => {
    if (view.barrier > 0) return view.barrierCharge > 0 ? sniper(view) : catcher(view);
    if (view.barrierCooldown < 0.6 && catchSpot(view, arrivals(view), want)) return catcher(view);
    return gunner(view);
  };
}
function record(level, seed, seconds) {
  const { g } = open(level, { seed }),
    duelist = makeDuelist(),
    timeline = [];
  for (let f = 0; f < seconds * 30; f++) {
    const view = g.getState(),
      keys = view.phase === 'playing' ? duelist(view) : { held: [], pressed: [] };
    timeline.push(keys);
    g.update(1 / 30, input(keys.held, keys.pressed));
  }
  return timeline;
}
function replay(level, seed, timeline, hz) {
  const { g, h } = open(level, { seed }),
    every = hz / 30,
    marks = [];
  for (let f = 0; f < timeline.length * every; f++) {
    const keys = timeline[Math.floor(f / every)];
    g.update(1 / hz, input(keys.held, f % every === 0 ? keys.pressed : []));
    if ((f + 1) % (hz * 2) === 0) {
      const s = g.getState();
      marks.push({
        x: s.ship.x,
        counts: [
          s.wave,
          s.score,
          s.lives,
          s.enemies.length,
          s.shotsFired,
          s.enemyShotsFired,
          s.intercepts,
          s.barrierCharge,
          s.volley.length,
          s.lastVolley,
          s.shields.reduce((n, b) => n + b.hp, 0),
        ],
        log: s.plateLog,
      });
    }
  }
  return { marks, state: g.getState(), sounds: h.sounds, ends: h.ends };
}
test('a battle with return fire is identical at 30, 60 and 120 Hz and for equal seeds', () => {
  for (const [level, seed] of [
    [1, 1],
    [1, 2],
    [5, 3],
    [SHIELD_LEVEL, 4],
  ]) {
    const timeline = record(level, seed, 24),
      runs = HZS.map((hz) => replay(level, seed, timeline, hz));
    assert.ok(runs[0].state.plateLog.launches >= 1, `level ${level}: the plate was launched`);
    for (const run of runs.slice(1)) {
      assert.equal(run.marks.length, runs[0].marks.length);
      run.marks.forEach((mark, i) => {
        assert.ok(Math.abs(mark.x - runs[0].marks[i].x) < 1e-6, `level ${level} mark ${i}`);
        assert.deepEqual(mark.counts, runs[0].marks[i].counts, `level ${level} mark ${i}`);
        assert.deepEqual(mark.log, runs[0].marks[i].log, `level ${level} mark ${i}`);
      });
    }
    const again = replay(level, seed, timeline, 60);
    assert.deepEqual(again.state, runs[1].state);
    assert.deepEqual(again.sounds, runs[1].sounds);
  }
});

test('a player who never taps twice gets exactly the old battle', () => {
  const script = [
    ['ArrowRight', 'Space'],
    ['ArrowLeft'],
    ['Space'],
    ['Space', 'ArrowLeft'],
    ['ArrowRight'],
    [],
  ];
  const pinned = [
    [
      3,
      5,
      {
        phase: 'lost',
        score: 585,
        lives: 0,
        enemies: 10,
        shots: 50,
        enemyShots: 72,
        intercepts: 6,
        cover: 23,
      },
    ],
    [
      21,
      2,
      {
        phase: 'playing',
        score: 2375,
        lives: 2,
        enemies: 3,
        shots: 56,
        enemyShots: 43,
        intercepts: 2,
        cover: 26,
      },
    ],
    [
      12,
      7,
      {
        phase: 'lost',
        score: 575,
        lives: 0,
        enemies: 4,
        shots: 48,
        enemyShots: 40,
        intercepts: 4,
        cover: 23,
      },
    ],
  ];
  for (const [level, seed, expected] of pinned) {
    const { g } = open(level, { seed });
    for (let f = 0; f < HZ * 24; f++) {
      g.update(
        1 / HZ,
        input(script[Math.floor(f / 30) % script.length], f % 360 === 200 ? ['ShiftLeft'] : []),
      );
      if (f % 20 === 0) assert.deepEqual(g.getState().volley, []);
    }
    const s = g.getState();
    assert.deepEqual(
      {
        phase: s.phase,
        score: s.score,
        lives: s.lives,
        enemies: s.enemies.length,
        shots: s.shotsFired,
        enemyShots: s.enemyShotsFired,
        intercepts: s.intercepts,
        cover: s.shields.reduce((n, b) => n + b.hp, 0),
      },
      expected,
      `level ${level}`,
    );
    assert.equal(s.plateLog.launches, 0);
    assert.equal(s.lastVolley, 0);
  }
});

const finite = (value, path = 'state') => {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), path);
  else if (value && typeof value === 'object')
    for (const [key, child] of Object.entries(value)) finite(child, `${path}.${key}`);
};
test('a greedy launcher cannot stall, farm or corrupt any level', () => {
  const sounds = new Set();
  for (let level = 1; level <= LEVEL_COUNT; level++) {
    const { g, h } = open(level, { seed: level }),
      limit = levelOf(level).time + 3;
    let s = g.getState();
    for (let f = 0; f < limit * 30 && s.phase === 'playing' && !cleared(s, level); f++) {
      const held = ['Space', Math.floor(f / 30 / 1.4) % 2 ? 'ArrowLeft' : 'ArrowRight'];
      s = step(g, held, f % 2 ? ['ShiftLeft'] : ['ShiftRight'], 30);
      if (f % 45 === 0) {
        finite(s);
        assert.ok(s.volley.length <= 5 && s.particles.length <= 60 && s.bullets.length < 60);
        assert.ok(s.barrierCharge >= 0 && s.barrierCharge <= MAX_RETURN_CHARGE);
        assert.ok(s.plateLog.launches <= s.plateLog.raises);
        assert.ok(s.plateLog.raises <= Math.floor(s.time / 5) + 1, `level ${level}: cooldown`);
        g.draw(mockContext());
      }
    }
    assert.ok(s.phase !== 'playing' || cleared(s, level), `level ${level} is still running`);
    assert.ok(h.ends.length <= 1);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    for (const name of h.sounds) sounds.add(name);
  }
  for (const cue of ['plate', 'pip1', 'volley', 'refuse']) assert.ok(sounds.has(cue), cue);
});

test('blind double-tapping of the guard key wins at most 25% of any level from level 3', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8],
    policies = {
      spam: (f, hz) => ({
        held: ['Space', Math.floor(f / hz / 2) % 2 ? 'ArrowLeft' : 'ArrowRight'],
        pressed: ['ShiftLeft'],
      }),
      doubleTap: (f, hz) => ({
        held: ['Space', Math.floor(f / hz / 1.1) % 2 ? 'ArrowLeft' : 'ArrowRight'],
        pressed: f % 155 === 0 || f % 155 === 12 ? ['ShiftLeft'] : [],
      }),
    };
  for (let level = 3; level <= LEVEL_COUNT; level++)
    for (const [name, policy] of Object.entries(policies)) {
      let wins = 0;
      for (const seed of seeds) {
        const { g } = open(level, { seed });
        let s = g.getState();
        for (let f = 0; f < 210 * 30; f++) {
          if (f % 15 === 0) {
            s = g.getState();
            if (s.phase !== 'playing' || cleared(s, level)) break;
          }
          const keys = policy(f, 30);
          g.update(1 / 30, input(keys.held, keys.pressed));
        }
        if (cleared(g.getState(), level)) wins++;
      }
      assert.ok(wins <= 2, `${name} won ${wins}/${seeds.length} of level ${level}`);
    }
});

test('the charge and the shards never cross into the next encounter, and a new game starts clean', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    const { g, h } = open(1, { seed }),
      duelist = makeDuelist();
    let launches = 0;
    const next = playUntil(
      g,
      (view) => {
        launches = view.plateLog.launches;
        return duelist(view);
      },
      (s) => s.wave === 2,
      105,
    );
    assert.ok(next, `seed ${seed}: the duelist clears encounter 1`);
    assert.ok(launches >= 1, `seed ${seed}: return fire was used`);
    assert.deepEqual(next.volley, []);
    assert.equal(next.barrierCharge, 0);
    assert.equal(next.barrier, 0);
    assert.ok(next.deploy > 0);
    assert.ok(!drawnText(g).some((text) => text.includes('THROW BACK')), 'the lesson is learned');
    const fresh = createGame(h.env).getState();
    assert.equal(fresh.barrierCharge, 0);
    assert.equal(fresh.plateLog.launches, 0);
    assert.deepEqual(fresh.volley, []);
    assert.equal(fresh.barrierCooldown, 0);
  }
});

test('the scope, the plate prompts and the shards draw in English and Chinese', () => {
  const copy = {
    en: {
      lesson: 'GUARD (SHIFT) RAISES A PLATE · PRESS AGAIN TO THROW BACK WHAT IT CAUGHT',
      empty: 'PLATE UP: CATCH ROUNDS TO CHARGE IT',
      refused: 'NOTHING CAUGHT YET: NO RETURN FIRE',
      charged: 'GUARD AGAIN: RETURN FIRE ×2',
      hud: 'RETURN ×2',
      recharging: 'PLATE RECHARGING: ',
    },
    zh: {
      lesson: '护板键（Shift）展开护板 · 接住来弹后再按一次，把它们打回去',
      empty: '护板已展开：接住来弹为它充能',
      refused: '还没接到来弹：无法反击',
      charged: '再按护板键（Shift）：反击 ×2',
      hud: '反击 ×2',
      recharging: '护板充能中：',
    },
  };
  for (const lang of ['en', 'zh']) {
    const words = copy[lang],
      shown = (g, text) => drawnText(g).some((line) => line.includes(text));
    for (const text of Object.values(words)) assert.ok(textWidth(text, 10) <= 448, text);
    assert.equal(CJK.test(words.lesson), lang === 'zh');
    const idle = open(1, { lang });
    assert.ok(shown(idle.g, words.lesson), 'the opening banner teaches the mechanic');
    tapGuard(idle.g);
    assert.ok(shown(idle.g, words.empty));
    tapGuard(idle.g);
    assert.ok(shown(idle.g, words.refused));
    settle(idle.g, 1.2);
    assert.ok(!shown(idle.g, words.recharging));
    tapGuard(idle.g);
    assert.ok(shown(idle.g, words.recharging));
    settle(idle.g, 1.2);
    assert.ok(!shown(idle.g, words.recharging), 'the note fades');
    const { g, view } = charge(1, 1, { seed: 2, lang });
    assert.ok(shown(g, words.charged) && shown(g, words.hud));
    assert.ok(drawnText(g).includes('×2'), 'the plate itself shows the count');
    tapGuard(g);
    assert.ok(!shown(g, words.charged) && !shown(g, words.hud));
    for (let f = 0; f < 30; f++) {
      step(g);
      g.draw(mockContext());
    }
    assert.ok(view.barrierCharge === 1);
    const full = charge(RAIN_LEVEL, 2, { lang });
    assert.ok(shown(full.g, lang === 'zh' ? '反击 ×5' : 'RETURN FIRE ×5'));
    tapGuard(full.g);
    full.g.draw(mockContext());
    const pierce =
      lang === 'zh'
        ? '护板反击（展开护板、接弹、再按一次）可以穿透护盾屏障'
        : 'RETURN FIRE (GUARD, CATCH, GUARD AGAIN) GOES THROUGH PROJECTOR SCREENS';
    assert.ok(textWidth(pierce, 9) <= 440);
    assert.ok(shown(open(SHIELD_LEVEL, { lang }).g, pierce), 'shield encounters state the rule');
    assert.ok(!shown(open(RAIN_LEVEL, { lang }).g, pierce));
    const shield = charge(SHIELD_LEVEL, 1, { lang });
    shield.g.draw(mockContext());
    const menu = harness({ lang });
    menu.env.progress = { unlocked: () => 12, unlock() {} };
    createGame(menu.env).draw(mockContext());
  }
});

function raiseAfterShots(hz, since, raised, returned) {
  const lead = open(RAIN_LEVEL),
    catcher = makeCatcher(2, (view) => view.time >= since),
    keys = [];
  for (let s = lead.g.getState(); !(s.barrier > 0 && s.barrierCharge >= 2);) {
    assert.ok(keys.length < 30 * hz && s.phase === 'playing', `${hz} Hz: two rounds are caught`);
    keys.push(catcher(s));
    s = step(lead.g, keys.at(-1).held, keys.at(-1).pressed, hz);
  }
  const raise = keys.findIndex((frame) => frame.pressed.length);
  for (let early = 1; early <= 48; early++) {
    const { g, h } = open(RAIN_LEVEL),
      tag = `${hz} Hz, volley after ${since} s, firing from ${early} frames before the raise`;
    for (let f = 0; f < raise; f++)
      g.update(1 / hz, input(f >= raise - early ? [...keys[f].held, 'Space'] : keys[f].held));
    const before = g.getState(),
      newest = before.shots.reduce((a, p) => (a && a.id > p.id ? a : p), null);
    assert.ok(before.shotsFired >= 1, tag);
    if (!newest || coverBlocks(before, newest.x)) continue;
    const age = Math.round((270 - newest.y) / (390 / 240)),
      up = step(g, [...keys[raise].held, 'Space'], keys[raise].pressed, hz);
    assert.equal(up.plateLog.raises, 1, tag);
    assert.equal(up.barrierHp, 3, `${tag}: the plate keeps all three hits`);
    assert.equal(up.shotsFired, before.shotsFired);
    assert.ok(
      up.shots.some((p) => p.id === newest.id && p.y < newest.y),
      `${tag}: the shot flies on`,
    );
    raised.add(age);
    for (let f = raise + 1; f < keys.length; f++)
      g.update(1 / hz, input(keys[f].held, keys[f].pressed));
    const charged = g.getState(),
      caught = 3 - charged.barrierHp;
    assert.equal(charged.plateLog.breaks, 0, tag);
    assert.equal(charged.barrierCharge, caught, `${tag}: only caught rounds cost the plate`);
    if (charged.intercepts > caught) continue;
    assert.equal(charged.barrierCharge, 2, `${tag}: both rounds charge the plate`);
    const after = step(g, [], ['ShiftLeft'], hz);
    assert.equal(after.volley.length, 5, `${tag}: the full return still fires`);
    assert.equal(h.sounds.at(-1), 'salvo');
    returned.add(age);
  }
}
test('a shot fired just before the plate rises flies on and never costs the plate a hit', () => {
  for (const hz of HZS) {
    const raised = new Set(),
      returned = new Set();
    for (const since of [0, 7, 9]) raiseAfterShots(hz, since, raised, returned);
    for (let age = 1; age <= 12; age++) {
      assert.ok(raised.has(age), `${hz} Hz: the plate rose ${age} substeps after a shot`);
      assert.ok(returned.has(age), `${hz} Hz: a full return ${age} substeps after a shot`);
    }
  }
});
