import test from 'node:test';
import assert from 'node:assert/strict';
import { createBastionState, createGame, meta, stepBastion } from '../src/games/iron-bastion.js';
import { nav, route } from '../src/games/iron-bastion-ai.js';
import {
  BASE,
  FIELD_COUNT,
  LANES,
  MAGAZINE,
  START_KITS,
  START_SALVAGE,
  coverFor,
  fieldOf,
} from '../src/games/iron-bastion-data.js';
import {
  circleHitsRect,
  fireShell,
  resolveTankContacts,
  stepShells,
  sweepCircleRect,
} from '../src/games/iron-bastion-physics.js';
import { harness, input, mockContext, seeded } from './harness.js';

function enemy(id, x, y, hp = 2) {
  return {
    id,
    x,
    y,
    r: 12,
    mass: 100,
    rounds: 120,
    vx: 0,
    vy: 0,
    angle: Math.PI / 2,
    omega: 0,
    turret: Math.PI / 2,
    turretOmega: 0,
    bearing: Math.PI / 2,
    role: 'raider',
    hp,
    cooldown: 999,
    charge: 0,
    aim: 0,
    think: 999,
    jink: 1,
    jinkTime: 999,
    flash: 0,
    muzzle: 0,
  };
}
const shell = (id, x, y, vx, vy, extra = {}) => ({
  id,
  x,
  y,
  vx,
  vy,
  r: 2,
  mass: 0.02,
  owner: 'enemy',
  shooter: 'offscreen',
  life: 2,
  ...extra,
});
// An empty bench on field 1: no cover, no enemies, nothing scheduled to arrive.
function empty() {
  const s = createBastionState();
  s.tiles = [];
  s.enemies = [];
  s.player.x = 100;
  s.player.y = 200;
  s.spawnClock = 999;
  return s;
}

test('Bastion shell has real radius at a narrow brick gap, reached through the public step path', () => {
  const s = empty();
  s.tiles = [
    { id: 'left', x: 204, y: 257, w: 22, h: 22, hp: 2, steel: false },
    { id: 'right', x: 228, y: 257, w: 22, h: 22, hp: 2, steel: false },
  ];
  s.bullets = [shell('gap', 227, 200, 0, 300, { owner: 'player', shooter: 'player' })];
  stepShells(s, 0.3, harness().env);
  assert.equal(s.bullets.length, 0);
  assert.deepEqual(s.tiles.map((t) => t.hp).sort(), [1, 2]);
});
test('Bastion starts and stops through finite acceleration with opposing keys cancelling', () => {
  const game = createGame(harness().env),
    start = game.getState();
  game.update(1 / 120, input(['ArrowRight']));
  const next = game.getState();
  assert.ok(Number.isFinite(next.player.vx));
  assert.ok(Math.hypot(next.player.vx, next.player.vy) < 5);
  assert.ok(Math.hypot(next.player.x - start.player.x, next.player.y - start.player.y) < 0.1);
  const other = createGame(harness().env);
  other.update(1 / 30, input(['ArrowLeft', 'ArrowRight']));
  assert.equal(other.getState().player.x, start.player.x);
});
test('Bastion holds kits when no repair is needed and publishes every essential touch action', () => {
  const game = createGame(harness().env),
    before = game.getState();
  game.update(1 / 30, input([], ['KeyH']));
  assert.equal(game.getState().kits, before.kits);
  assert.ok(before.kits > 0);
  for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyX', 'KeyH'])
    assert.ok(meta.touchControls.some((c) => c.code === code && c.side));
});
test('Bastion circle sweep respects a rounded corner rather than an expanded-box false hit', () => {
  const t = sweepCircleRect(0, 0, 20, 20, 2, { x: 10, y: 10, w: 10, h: 10 });
  assert.ok(Math.abs(t - (10 - Math.sqrt(2)) / 20) < 1e-10);
  assert.equal(sweepCircleRect(0, 7.9, 20, 0, 2, { x: 10, y: 10, w: 10, h: 10 }), Infinity);
  assert.equal(sweepCircleRect(0, 0, 0, 5, 2, { x: 10, y: 10, w: 10, h: 10 }), Infinity);
  assert.equal(sweepCircleRect(15, 15, 1, 1, 2, { x: 10, y: 10, w: 10, h: 10 }), 0);
  assert.equal(circleHitsRect(8, 15, 2, { x: 10, y: 10, w: 10, h: 10 }), true);
});
test('Bastion firing removes carried-round mass and conserves momentum in translated frames', () => {
  for (const velocity of [0, 100, -70]) {
    const s = empty(),
      p = s.player;
    p.vx = velocity;
    p.vy = 35;
    p.turret = 0.4;
    const mass = p.mass,
      px = mass * p.vx,
      py = mass * p.vy;
    assert.equal(fireShell(s, p, 'player', harness().env), true);
    const b = s.bullets[0];
    assert.ok(Math.abs(p.mass + b.mass - mass) < 1e-10);
    assert.ok(Math.abs(p.mass * p.vx + b.mass * b.vx - px) < 1e-10);
    assert.ok(Math.abs(p.mass * p.vy + b.mass * b.vy - py) < 1e-10);
  }
});
test('Bastion a captured round adds mass, preserves momentum and cannot create passive kinetic energy', () => {
  for (const speed of [100, 160]) {
    const s = empty(),
      p = s.player;
    p.vx = 100;
    const oldMass = p.mass,
      oldVelocity = p.vx;
    s.bullets = [shell('capture', p.x - 10, p.y, speed, 0)];
    const momentum = oldMass * oldVelocity + 0.02 * speed,
      energy = 0.5 * oldMass * oldVelocity ** 2 + 0.01 * speed ** 2;
    stepShells(s, 0.001, harness().env);
    assert.ok(Math.abs(p.mass - oldMass - 0.02) < 1e-10);
    assert.ok(Math.abs(p.mass * p.vx - momentum) < 1e-9);
    assert.ok(0.5 * p.mass * p.vx ** 2 <= energy + 1e-8);
    assert.equal(s.lives, 3);
  }
});
test('Bastion muzzle next to a wall cannot shoot through it', () => {
  const s = empty();
  s.player.x = 100;
  s.player.y = 150;
  s.player.turret = 0;
  s.tiles = [{ id: 'wall', x: 112, y: 130, w: 22, h: 40, hp: 2, steel: false }];
  fireShell(s, s.player, 'player', harness().env);
  stepShells(s, 1 / 60, harness().env);
  assert.equal(s.bullets.length, 0);
  assert.equal(s.tiles[0].hp, 1);
});
test('Bastion fast shells hit nearest brick/steel geometry and expire before distant targets', () => {
  const s = empty();
  s.tiles = [
    { id: 'steel', x: 160, y: 90, w: 22, h: 22, hp: null, steel: true },
    { id: 'brick', x: 100, y: 90, w: 22, h: 22, hp: 2, steel: false },
  ];
  s.bullets = [shell('fast', 60, 100, 20000, 0, { owner: 'player', shooter: 'player' })];
  stepShells(s, 1 / 30, harness().env);
  assert.equal(s.tiles.find((t) => t.id === 'brick').hp, 1);
  assert.equal(s.bullets.length, 0);
  s.bullets = [shell('short', 50, 200, 1000, 0, { life: 0.001 })];
  stepShells(s, 1 / 30, harness().env);
  assert.equal(s.lives, 4);
  assert.equal(s.bullets.length, 0);
});
test('Bastion shells stop on steel without damaging it and on the arena wall', () => {
  const s = empty();
  s.tiles = [{ id: 'steel', x: 150, y: 90, w: 22, h: 22, hp: null, steel: true }];
  s.bullets = [
    shell('into-steel', 100, 100, 1000, 0, { owner: 'player', shooter: 'player' }),
    shell('into-wall', 300, 100, 0, -500, { owner: 'player', shooter: 'player' }),
    shell('into-side', 300, 150, -800, 0, { owner: 'player', shooter: 'player' }),
    shell('into-right', 300, 170, 800, 0, { owner: 'player', shooter: 'player' }),
    shell('into-floor', 300, 180, 0, 800, { owner: 'player', shooter: 'player' }),
  ];
  stepShells(s, 0.5, harness().env);
  assert.equal(s.bullets.length, 0);
  assert.equal(s.tiles.length, 1);
  assert.equal(s.tiles[0].hp, null);
  assert.equal(s.score, 0);
});
test('Bastion passive solid tank contact preserves momentum without damaging armor', () => {
  const s = empty();
  s.player.x = 100;
  s.player.y = 150;
  s.player.vx = 80;
  s.enemies = [enemy('A', 120, 150)];
  s.enemies[0].vx = -20;
  const before = s.player.mass * 80 + s.enemies[0].mass * -20,
    energy = 0.5 * s.player.mass * 80 ** 2 + 0.5 * s.enemies[0].mass * 20 ** 2;
  resolveTankContacts(s);
  assert.ok(
    Math.abs(s.player.mass * s.player.vx + s.enemies[0].mass * s.enemies[0].vx - before) < 1e-8,
  );
  assert.ok(
    0.5 * s.player.mass * s.player.vx ** 2 + 0.5 * s.enemies[0].mass * s.enemies[0].vx ** 2 <=
      energy + 1e-8,
  );
  assert.ok(Math.hypot(s.player.x - s.enemies[0].x, s.player.y - s.enemies[0].y) >= 24 - 1e-8);
  assert.equal(s.lives, 4);
});
test('Bastion tanks pressed into a corner or a brick stay inside the arena and outside solids', () => {
  const s = empty();
  s.tiles = [{ id: 'brick', x: 60, y: 100, w: 22, h: 22, hp: 2, steel: false }];
  for (const [x, y, vx, vy] of [
    [5, 40, -50, -50],
    [475, 320, 50, 50],
    [5, 320, -50, 50],
    [475, 40, 50, -50],
    [71, 111, 0, 0],
    [71, 111.0000001, 0, 0],
  ]) {
    s.player.x = x;
    s.player.y = y;
    s.player.vx = vx;
    s.player.vy = vy;
    resolveTankContacts(s);
    const p = s.player;
    assert.ok(p.x >= 20 && p.x <= 460 && p.y >= 56 && p.y <= 300);
    assert.ok(!circleHitsRect(p.x, p.y, 11.9, s.tiles[0]));
    assert.ok(Number.isFinite(p.vx) && Number.isFinite(p.vy));
  }
});
test('Bastion simultaneous last-enemy and beacon impacts resolve all damage before one terminal result', () => {
  const results = [];
  for (const reverse of [false, true]) {
    const s = empty();
    s.baseHealth = 1;
    s.enemies = [enemy('last', 200, 100, 1)];
    s.bullets = [
      shell('player-shot', 180, 100, 1000, 0, { owner: 'player', shooter: 'player' }),
      shell('base-shot', 240, 274, 0, 1000),
    ];
    if (reverse) s.bullets.reverse();
    let snapshot = null;
    const h = harness();
    h.env.end = () => {
      snapshot = structuredClone(s);
    };
    stepShells(s, 0.02, h.env);
    assert.equal(s.phase, 'lost');
    assert.equal(s.baseHealth, 0);
    assert.equal(s.enemies.length, 0);
    assert.deepEqual(s, snapshot);
    results.push({ score: s.score, defeated: s.defeated, base: s.baseHealth });
  }
  assert.deepEqual(results[0], results[1]);
});
test('Bastion tied brick damage and shell interception are order-independent', () => {
  for (const reverse of [false, true]) {
    const s = empty();
    s.tiles = [{ id: 'brick', x: 100, y: 90, w: 22, h: 22, hp: 1, steel: false }];
    s.bullets = [
      shell('a', 80, 95, 1000, 0, { owner: 'player', shooter: 'player' }),
      shell('b', 80, 107, 1000, 0, { owner: 'player', shooter: 'player' }),
    ];
    if (reverse) s.bullets.reverse();
    stepShells(s, 0.03, harness().env);
    assert.equal(s.tiles.length, 0);
    assert.equal(s.score, 10);
  }
  const s = empty();
  s.bullets = [
    shell('left', 150, 120, 1000, 0, { owner: 'player', shooter: 'player' }),
    shell('right', 180, 120, -1000, 0),
  ];
  stepShells(s, 0.03, harness().env);
  assert.equal(s.bullets.length, 0);
  assert.ok(s.particles.some((p) => p.kind === 'intercept'));
  assert.equal(s.score, 0);
  assert.equal(s.lives, 4);
});
test('Bastion repair covers tank, beacon, both and preserves full or out-of-range kits', () => {
  for (const [armor, base, near, expectedArmor, expectedBase, spent] of [
    [4, 4, true, 4, 5, 1],
    [2, 5, false, 4, 5, 1],
    [2, 3, true, 4, 4, 1],
    [4, 5, true, 4, 5, 0],
    [4, 3, false, 4, 3, 0],
  ]) {
    const s = empty();
    s.lives = armor;
    s.baseHealth = base;
    s.player.x = near ? 166 : 100;
    s.player.y = near ? 284 : 100;
    stepBastion(s, 1 / 120, input([], ['KeyH']), harness().env);
    assert.equal(s.lives, expectedArmor);
    assert.equal(s.baseHealth, expectedBase);
    assert.equal(s.kits, START_KITS - spent);
  }
  const s = empty();
  s.kits = 0;
  stepBastion(s, 1 / 120, input([], ['KeyE']), harness().env);
  assert.match(s.toast.en, /No repair kits/);
});
test('Bastion reinforcement warnings cannot materialize a tank into an occupied lane', () => {
  const s = empty();
  s.player.x = 100;
  s.player.y = 60;
  s.pendingSpawn = { x: 100, y: 60, warning: 0.001, role: 'raider', hp: 1 };
  stepBastion(s, 1 / 120, input(), harness().env);
  assert.equal(s.enemies.length, 0);
  assert.ok(s.pendingSpawn.warning > 1);
  assert.ok(LANES.includes(s.pendingSpawn.x));
  for (let n = 0; n < 120; n++) stepBastion(s, 1 / 120, input(), harness().env);
  assert.equal(s.enemies.length, 0);
  for (let n = 0; n < 24; n++) stepBastion(s, 1 / 120, input(), harness().env);
  assert.equal(s.enemies.length, 1);
  assert.ok(Math.hypot(s.enemies[0].x - s.player.x, s.enemies[0].y - s.player.y) > 24);
});
test('Bastion waits and retries when every lane is blocked at arrival', () => {
  const s = empty(),
    h = harness();
  s.player.x = 240;
  s.player.y = 60;
  s.enemies = LANES.filter((x) => x !== 240).map((x, n) => enemy(`blocker${n}`, x, 60));
  s.pendingSpawn = { x: 240, y: 60, warning: 0.001, role: 'raider', hp: 1 };
  stepBastion(s, 1 / 120, input(), h.env);
  assert.equal(s.enemies.length, 4);
  assert.ok(s.pendingSpawn.warning > 0 && s.pendingSpawn.warning <= 0.2);
});
test('Bastion engineers preserve tank position and retained-kit reachability', () => {
  const s = empty();
  s.player.x = 119;
  s.player.y = 147;
  s.transition = 0.001;
  s.clearing = true;
  s.kits = 0;
  s.pickups = [{ id: 'retained', x: 119, y: 147, kind: 'kit' }];
  const old = { x: s.player.x, y: s.player.y };
  stepBastion(s, 1 / 120, input(), harness().env);
  assert.equal(s.field, 2);
  assert.ok(Math.hypot(s.player.x - old.x, s.player.y - old.y) < 1e-8);
  assert.ok(s.tiles.every((t) => !circleHitsRect(old.x, old.y, 12, t)));
  assert.ok(s.tiles.every((t) => !circleHitsRect(119, 147, 22, t)));
  assert.ok(s.constructionSkipped.length > 0);
  assert.equal(s.kits, 2);
  assert.equal(s.pickups.length, 0);
});
test('Bastion depletion of carried rounds has a visible terminal outcome instead of silent lost controls', () => {
  const s = empty();
  s.player.rounds = 0;
  const h = harness();
  stepBastion(s, 1 / 120, input(['Space']), h.env);
  assert.equal(s.phase, 'lost');
  assert.equal(h.ends.length, 1);
  assert.match(h.ends[0].message, /rounds/i);
});
test('Bastion last live round resolves before depletion and can secure the final field or rearm the next', () => {
  for (const field of [1, FIELD_COUNT]) {
    const s = empty();
    s.field = field;
    s.spawned = s.toSpawn;
    s.player.rounds = 0;
    s.enemies = [enemy('last', 200, 100, 1)];
    s.bullets = [shell('final', 180, 100, 1000, 0, { owner: 'player', shooter: 'player' })];
    const h = harness();
    stepBastion(s, 1 / 30, input(), h.env);
    assert.notEqual(s.phase, 'lost');
    if (field === FIELD_COUNT) {
      assert.equal(s.phase, 'won');
      assert.equal(h.ends.length, 1);
    } else {
      assert.ok(s.transition > 0);
      for (let n = 0; n < 260; n++) stepBastion(s, 1 / 120, input(), h.env);
      assert.equal(s.field, 2);
      assert.equal(s.player.rounds, fieldOf(2).ammo);
      assert.equal(s.phase, 'playing');
    }
  }
  const miss = empty();
  miss.player.rounds = 0;
  miss.bullets = [
    shell('miss', 100, 100, 100, 0, { owner: 'player', shooter: 'player', life: 0.02 }),
  ];
  const h = harness();
  stepBastion(miss, 1 / 120, input(), h.env);
  assert.equal(miss.phase, 'playing');
  stepBastion(miss, 1 / 30, input(), h.env);
  assert.equal(miss.phase, 'lost');
  assert.match(h.ends[0].message, /rounds/i);
});
test('Bastion full stock exhausts finitely and engineer ammunition load conserves vehicle momentum', () => {
  const s = empty(),
    stock = s.player.rounds;
  for (let n = 0; n < stock + 100; n++) fireShell(s, s.player, 'player', harness().env);
  assert.equal(s.bullets.length, stock);
  assert.equal(s.player.rounds, 0);
  assert.ok(s.player.mass > 80);
  s.bullets = [];
  s.transition = 0.001;
  s.clearing = true;
  s.player.vx = 40;
  s.player.vy = 0;
  const oldX = s.player.x,
    oldMass = s.player.mass;
  stepBastion(s, 1 / 60, input(), harness().env);
  assert.equal(s.field, 2);
  assert.equal(s.player.rounds, fieldOf(2).ammo);
  assert.ok(s.player.mass > oldMass);
  const momentum = s.player.mass * s.player.vx;
  assert.ok(momentum <= oldMass * 40 + 1e-8);
  assert.ok(momentum >= oldMass * (40 - 350 / 60) - 1e-8);
  assert.ok(Math.abs(s.player.x - oldX) < 1);
});
test('Bastion ordinary steel-stop movement recovers through real steering without passive damage', () => {
  const s = empty();
  s.player.x = 166;
  s.player.y = 284;
  s.tiles = [{ id: 'steel', x: 150, y: 200, w: 40, h: 22, hp: null, steel: true }];
  for (let n = 0; n < 120; n++) stepBastion(s, 1 / 60, input(['ArrowUp']), harness().env);
  const stopped = { ...s.player };
  assert.ok(stopped.y > 222 + 11);
  for (let n = 0; n < 60; n++) stepBastion(s, 1 / 60, input(['ArrowRight']), harness().env);
  assert.ok(s.player.x > stopped.x + 15);
  assert.equal(s.lives, 4);
  assert.equal(s.baseHealth, 5);
});
test('Bastion empty kit inventory can recover from floor supply and full packs leave it available', () => {
  const s = empty();
  s.kits = 0;
  s.lives = 2;
  s.pickups = [{ id: 'supply', x: 121.99, y: 200, kind: 'kit' }];
  stepBastion(s, 1 / 120, input(), harness().env);
  assert.equal(s.kits, 1);
  stepBastion(s, 1 / 120, input([], ['KeyH']), harness().env);
  assert.equal(s.lives, 4);
  assert.equal(s.kits, 0);
  s.kits = 3;
  s.pickups = [{ id: 'saved', x: s.player.x, y: s.player.y, kind: 'kit' }];
  stepBastion(s, 1 / 120, input(), harness().env);
  assert.equal(s.pickups.length, 1);
});
test('Bastion body-contact and shell outcomes do not depend on array order', () => {
  const results = [];
  for (const reverse of [false, true]) {
    const s = empty();
    s.player.x = 100;
    s.player.y = 150;
    s.player.vx = 100;
    s.enemies = [enemy('A', 120, 150), enemy('B', 140, 150)];
    s.enemies[0].vx = -20;
    s.enemies[1].vx = -10;
    if (reverse) s.enemies.reverse();
    resolveTankContacts(s);
    results.push(
      [s.player, ...s.enemies]
        .toSorted((a, b) => a.id.localeCompare(b.id))
        .map((a) => ({ id: a.id, x: a.x, y: a.y, vx: a.vx, vy: a.vy })),
    );
  }
  assert.deepEqual(results[0], results[1]);
  const outcome = [];
  for (const reverse of [false, true]) {
    const s = empty();
    s.tiles = [
      { id: 'near', x: 100, y: 100, w: 22, h: 22, hp: 2, steel: false },
      { id: 'far', x: 160, y: 100, w: 22, h: 22, hp: 2, steel: false },
    ];
    if (reverse) s.tiles.reverse();
    s.bullets = [shell('shot', 50, 110, 10000, 0, { owner: 'player', shooter: 'player' })];
    stepShells(s, 0.02, harness().env);
    outcome.push(s.tiles.toSorted((a, b) => a.id.localeCompare(b.id)));
  }
  assert.deepEqual(outcome[0], outcome[1]);
});
test('Bastion driving/steering are frame-rate invariant and brake dissipates kinetic energy', () => {
  const states = [];
  for (const hz of [30, 60, 120]) {
    const s = empty();
    s.player.angle = 0;
    s.player.bearing = 0;
    s.player.turret = 0;
    for (let n = 0; n < hz; n++) stepBastion(s, 1 / hz, input(['ArrowRight']), harness().env);
    states.push(s);
  }
  for (const s of states) {
    assert.ok(Math.abs(s.player.x - states[0].player.x) < 1e-8);
    assert.ok(Math.abs(s.player.vx - states[0].player.vx) < 1e-8);
  }
  const s = states[0],
    energy = 0.5 * s.player.mass * (s.player.vx ** 2 + s.player.vy ** 2);
  stepBastion(s, 1 / 30, input(['KeyX']), harness().env);
  assert.ok(0.5 * s.player.mass * (s.player.vx ** 2 + s.player.vy ** 2) < energy);
});
test('Bastion actual idle losses, resets and terminal callbacks remain stable', () => {
  for (const hz of [30, 60, 120]) {
    const h = harness(),
      game = createGame(h.env);
    let callback = null;
    h.env.end = (r) => {
      h.ends.push(r);
      callback = game.getState();
    };
    for (let n = 0; n < hz * 180 && game.getState().phase === 'playing'; n++)
      game.update(1 / hz, input());
    assert.equal(game.getState().phase, 'lost');
    assert.equal(h.ends.length, 1);
    assert.deepEqual(game.getState(), callback);
    const final = game.getState();
    game.update(1 / hz, input(['Space'], ['KeyH']));
    assert.deepEqual(game.getState(), final);
    const fresh = createGame(h.env).getState();
    assert.equal(fresh.field, 1);
    assert.equal(fresh.lives, 4);
    assert.equal(fresh.baseHealth, 5);
    assert.equal(fresh.player.rounds, fieldOf(1).ammo);
    assert.equal(fresh.player.charge, MAGAZINE);
    assert.equal(fresh.kits, START_KITS);
  }
});
test('Bastion seeded public-input simulations are finite, deterministic and drawable in both languages', () => {
  const games = [createGame(harness({ seed: 19 }).env), createGame(harness({ seed: 19 }).env)],
    random = seeded(5);
  let held = [];
  const finite = (v) => {
    if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (v && typeof v === 'object') Object.values(v).forEach(finite);
  };
  for (let n = 0; n < 2400; n++) {
    if (n % 30 === 0)
      held = [['ArrowLeft'], ['ArrowRight'], ['ArrowUp'], ['ArrowDown'], ['KeyX']][
        Math.floor(random() * 5)
      ].concat(random() < 0.7 ? ['Space'] : []);
    for (const g of games) g.update(1 / 60, input(held, n % 240 === 0 ? ['KeyH'] : []));
    if (n % 120 === 0) {
      const a = games[0].getState();
      finite(a);
      assert.ok(a.enemies.length <= 4 && a.bullets.length < 100 && a.particles.length <= 120);
      assert.deepEqual(a, games[1].getState());
      games[0].draw(mockContext());
    }
  }
  createGame(harness({ lang: 'zh' }).env).draw(mockContext());
});
test('Bastion cover is rebuilt fresh for every field and never shares objects with the table', () => {
  const a = coverFor(3),
    b = coverFor(3);
  a[0].hp = 0;
  assert.notEqual(b[0].hp, 0);
  assert.ok(fieldOf(3).tiles.every((t) => t.hp !== 0));
  assert.equal(fieldOf(0).n, 1);
  assert.equal(fieldOf(999).n, FIELD_COUNT);
});

// Ricochet plates (fields 25 on): elastic bounces off faces and corners, never through.
const plate = (x, y) => ({
  id: `plate:${x}:${y}`,
  x,
  y,
  w: 22,
  h: 22,
  hp: null,
  steel: true,
  plate: true,
});
test('Bastion plates bounce a shell off a face elastically and keep the plate whole', () => {
  const s = empty(),
    env = harness().env;
  s.tiles = [plate(200, 100)];
  s.bullets = [shell('flat', 150, 111, 300, 0)];
  stepShells(s, 0.25, env);
  const flat = s.bullets[0];
  assert.ok(flat && flat.vx === -300 && flat.vy === 0, 'straight back off the left face');
  assert.equal(flat.bounces, 1);
  assert.ok(flat.x < 198, 'it never entered the plate');
  // A slanting shell keeps its speed: only the component into the face reverses.
  const t = empty();
  t.tiles = [plate(200, 100)];
  t.bullets = [shell('slant', 150, 80, 300, 200)];
  stepShells(t, 0.25, env);
  const slant = t.bullets[0];
  assert.ok(slant && slant.vx === -300 && slant.vy === 200, `${slant?.vx},${slant?.vy}`);
  assert.equal(s.tiles.length, 1);
  assert.equal(s.tiles[0].hp, null);
});
test('Bastion a corner bounce follows the corner normal, and plates stop a shell after three bounces', () => {
  const s = empty(),
    env = harness().env;
  s.tiles = [plate(200, 100)];
  // Aimed at the top-left corner along the diagonal: it comes straight back.
  s.bullets = [shell('corner', 180, 80, 200, 200)];
  stepShells(s, 0.15, env);
  const corner = s.bullets.find((b) => b.id === 'corner');
  assert.ok(corner.vx < -199 && corner.vy < -199, `${corner.vx},${corner.vy}`);
  // Between two facing plates a shell bounces three times, then the fourth plate face stops it.
  const t = empty();
  t.tiles = [plate(100, 150), plate(160, 150)];
  t.bullets = [shell('rally', 140, 161, 400, 0)];
  stepShells(t, 0.5, env);
  assert.equal(t.bullets.length, 0, 'the shell was finally stopped');
});
test('Bastion a ricochet can strike the tank that fired it', () => {
  const s = empty(),
    env = harness().env;
  s.tiles = [plate(160, 189)];
  s.player.x = 100;
  s.player.y = 200;
  s.bullets = [shell('own', 115, 200, 300, 0, { owner: 'player', shooter: 'player' })];
  const lives = s.lives;
  stepShells(s, 0.3, env);
  assert.equal(s.lives, lives - 1, 'the rebound hit the shooter');
  const t = empty();
  t.bullets = [shell('own', 115, 200, 300, 0, { owner: 'player', shooter: 'player' })];
  stepShells(t, 0.3, env);
  assert.equal(t.lives, lives, 'without a plate the shell never comes back');
});
test('Bastion ricochet fields: ten fields with plates, one connected layout each, and the menu holds them', () => {
  const plated = Array.from({ length: FIELD_COUNT }, (_, i) => fieldOf(i + 1)).filter((f) =>
    f.tiles.some((t) => t.plate),
  );
  assert.equal(FIELD_COUNT, 34);
  assert.deepEqual(
    plated.map((f) => f.n),
    [25, 26, 27, 28, 29, 30, 31, 32, 33, 34],
  );
  for (const f of plated) {
    assert.ok(f.tiles.filter((t) => t.plate).every((t) => t.steel));
    // No plate stands in the beacon's corridor, where a rebound would fall on the beacon.
    assert.ok(
      f.tiles.every((t) => !t.plate || t.x + t.w <= 180 || t.x >= 300),
      `field ${f.n} keeps plates off the beacon corridor`,
    );
  }
  assert.ok(
    fieldOf(34).tiles.filter((t) => t.plate).length >
      fieldOf(25).tiles.filter((t) => t.plate).length,
  );
  const roles = new Set(fieldOf(34).roster.map((e) => e.role));
  assert.equal(roles.size, 4, 'the finale fields every kind of tank');
  const g = createGame(harness().env);
  g.draw(mockContext());
  const s = createBastionState(25);
  const ctx = mockContext();
  createGame(harness({ lang: 'zh' }).env).draw(ctx);
  assert.ok(s.tiles.some((t) => t.plate));
});
test('Bastion an old save on field 24 opens the select there and its clear unlocks field 25', () => {
  let saved = 24;
  const h = harness();
  h.env.progress = { unlocked: () => saved, unlock: (n) => (saved = Math.max(saved, n)) };
  const g = createGame(h.env);
  assert.equal(g.getState().menu.cursor, 24);
  g.update(1 / 60, input([], ['ArrowRight']));
  assert.equal(g.getState().menu.cursor, 24, 'field 25 stays locked');
  g.update(1 / 60, input([], ['Space']));
  assert.equal(g.getState().field, 24);
});

test('Bastion engineers refuse a tile held by a tank, an arrival, a kit or returning cover, at no cost', () => {
  const blockers = [
    [(s) => (s.enemies = [enemy('blocker', 95, 159)]), /a tank is on the tile ahead/],
    [
      (s) => (s.pendingSpawn = { x: 95, y: 159, warning: 5, role: 'raider', hp: 1 }),
      /a tank is on the tile ahead/,
    ],
    [(s) => (s.pickups = [{ id: 'kit:x', x: 95, y: 159, kind: 'kit' }]), /a repair kit lies/],
    [
      (s) =>
        (s.constructionSkipped = [
          { id: 'slot', x: 84, y: 148, w: 22, h: 22, hp: 2, steel: false },
        ]),
      /cover already stands/,
    ],
  ];
  for (const [block, reason] of blockers) {
    const s = empty(),
      h = harness();
    block(s);
    stepBastion(s, 1 / 120, input([], ['KeyB']), h.env);
    assert.equal(h.sounds[0], 'refuse');
    assert.match(s.toast.en, reason);
    assert.equal(s.salvage, START_SALVAGE);
    assert.equal(s.bricksLaid, 0);
    assert.ok(s.tiles.every((t) => !t.built));
  }
  const s = empty(),
    h = harness();
  stepBastion(s, 1 / 120, input([], ['KeyB']), h.env);
  assert.deepEqual(h.sounds, ['build']);
  assert.deepEqual(
    s.tiles.map((t) => [t.x, t.y, t.hp, t.steel, t.built]),
    [[84, 148, 2, false, true]],
  );
  assert.equal(s.salvage, START_SALVAGE - 1);
});
test('Bastion path finding sees a brick laid after another brick fell', () => {
  const s = empty(),
    scout = { x: 95, y: 120, angle: Math.PI / 2 },
    goal = { x: 95, y: 240 };
  s.tiles = [{ id: 'fallen', x: 288, y: 172, w: 22, h: 22, hp: 2, steel: false }];
  const detour = nav(s, { x: 299, y: 120, angle: Math.PI / 2 }, { x: 299, y: 240 });
  assert.ok(Math.sin(detour) < 0.5, 'a tank behind the far brick steers round it');
  assert.ok(Math.sin(nav(s, scout, goal)) > 0.99, 'while the scout has a straight road');
  s.tiles = [];
  s.player.x = 130;
  s.player.y = 159;
  s.player.angle = Math.PI;
  s.player.bearing = Math.PI;
  stepBastion(s, 1 / 120, input([], ['KeyB']), harness().env);
  assert.deepEqual(
    s.tiles.map((t) => [t.x, t.y]),
    [[84, 148]],
  );
  assert.equal(s.tiles.length, 1, 'the same number of tiles as before, in another place');
  assert.ok(Math.sin(nav(s, scout, goal)) < 0.5, 'the scout steers round the new brick');
});

const ROW_Y = 148;
const IDLE_LIMIT = 10;
const laid = (n, col, y = ROW_Y) => ({
  id: `1:built:${n}`,
  x: 12 + 24 * col,
  y,
  w: 22,
  h: 22,
  hp: 2,
  steel: false,
  built: true,
});
function sealedYard(role, x, player) {
  const s = empty();
  s.tiles = [9, 10].map((col, n) => laid(n, col));
  for (let col = 0; col < 19; col++)
    if (col !== 9 && col !== 10)
      s.tiles.push({
        id: `steel:${col}`,
        x: 12 + 24 * col,
        y: ROW_Y,
        w: 22,
        h: 22,
        hp: null,
        steel: true,
      });
  s.bricksLaid = 2;
  s.salvage = 0;
  s.spawned = s.toSpawn;
  s.player.x = player.x;
  s.player.y = player.y;
  s.enemies = [{ ...enemy('enemy:1:0', x, 90, 1), role, cooldown: 0, think: 0, jinkTime: 0 }];
  return s;
}
function longestIdle(s, env, seconds) {
  const seen = new Map();
  let longest = 0;
  for (let n = 0; n < seconds * 60 && s.phase === 'playing'; n++) {
    stepBastion(s, 1 / 60, input(['KeyX']), env);
    for (const e of s.enemies) {
      const mark = seen.get(e.id) ?? { x: e.x, y: e.y, rounds: e.rounds, at: s.time };
      if (Math.hypot(e.x - mark.x, e.y - mark.y) > 3 || e.rounds !== mark.rounds)
        Object.assign(mark, { x: e.x, y: e.y, rounds: e.rounds, at: s.time });
      seen.set(e.id, mark);
      longest = Math.max(longest, s.time - mark.at);
    }
  }
  return longest;
}
test('Bastion a tank sealed out by laid bricks shoots through them and resumes the assault', () => {
  for (const [role, x, player] of [
    ['gunner', 100, { x: 420, y: 290 }],
    ['heavy', 380, { x: 30, y: 290 }],
    ['scout', 60, { x: 30, y: 290 }],
    ['raider', 240, { x: 120, y: 230 }],
  ]) {
    const s = sealedYard(role, x, player),
      h = harness({ seed: 4 });
    stepBastion(s, 1 / 60, input(['KeyX']), h.env);
    const target = s.enemies[0].breach;
    assert.ok(target, `${role}: the sealed tank picks a brick to breach`);
    assert.ok(target.x >= 228 && target.x <= 298 && target.y >= ROW_Y && target.y <= ROW_Y + 22);
    const idle = longestIdle(s, h.env, 30);
    assert.ok(idle < IDLE_LIMIT, `${role} stood ${idle.toFixed(1)} s without moving or firing`);
    assert.ok(
      s.tiles.filter((t) => t.built).length < 2,
      `${role}: a laid brick is shot out within 30 s`,
    );
    assert.equal(s.tiles.filter((t) => t.steel).length, 17, 'steel is untouched');
    longestIdle(s, h.env, 30);
    const tank = s.enemies[0];
    assert.ok(tank.rounds < 120, `${role} fired`);
    assert.ok(
      s.baseHealth < 5 || s.lives < 4 || tank.y > ROW_Y,
      `${role}: the assault is back on within a minute`,
    );
    assert.ok(
      !tank.breach || s.tiles.some((t) => t.built),
      `${role}: nothing is breached once both bricks are gone`,
    );
  }
});
test('Bastion a breach goes for the fewest bricks, and laid bricks never send a tank across the grid edge', () => {
  const s = sealedYard('gunner', 100, { x: 420, y: 290 }),
    far = { x: 60, y: 90, angle: Math.PI / 2 },
    goal = { x: 240, y: 238 };
  s.tiles.push({ id: 'authored', x: 60, y: 124, w: 22, h: 22, hp: 2, steel: false });
  const plan = route(s, far, goal);
  assert.ok(plan.breach.x >= 228 && plan.breach.y >= ROW_Y, 'it heads for the laid gap');
  assert.ok(Math.cos(plan.heading) > 0, 'driving round the authored brick, not through it');
  s.tiles = s.tiles.filter((t) => !t.built);
  assert.equal(route(s, far, goal).breach, null, 'an open gap needs no breach');
  const t = empty();
  t.tiles = [100, 124, 148, 172, 196, 220].map((y, n) => ({
    id: `post:${n}`,
    x: 36,
    y,
    w: 22,
    h: 22,
    hp: null,
    steel: true,
  }));
  t.tiles.push({ id: 'sill', x: 12, y: 244, w: 22, h: 22, hp: null, steel: true });
  t.tiles.push(laid(0, 14, 196));
  t.bricksLaid = 1;
  const cornered = { x: 20, y: 128, angle: Math.PI / 2 },
    heading = nav(t, cornered, goal);
  assert.ok(Math.sin(heading) < -0.9, `out of the corridor the way it came in: ${heading}`);
});
test('Bastion every field: a wall of laid bricks across the yard never freezes a tank or stops the assault', () => {
  for (let n = 1; n <= FIELD_COUNT; n++) {
    const s = createBastionState(n),
      h = harness({ seed: n });
    for (let col = 0; col < 19; col++) {
      const brick = { ...laid(s.bricksLaid, col), id: `${n}:built:${s.bricksLaid}` },
        clear = (t) =>
          brick.x + brick.w <= t.x ||
          t.x + t.w <= brick.x ||
          brick.y + brick.h <= t.y ||
          t.y + t.h <= brick.y;
      if (![BASE, ...s.tiles].every(clear)) continue;
      s.tiles.push(brick);
      s.bricksLaid++;
    }
    assert.ok(s.bricksLaid >= 8, `field ${n} is walled with ${s.bricksLaid} bricks`);
    const idle = longestIdle(s, h.env, 150);
    assert.ok(idle < IDLE_LIMIT, `field ${n}: a tank stood ${idle.toFixed(1)} s idle`);
    assert.equal(s.phase, 'lost', `field ${n}: the assault got through at ${s.time.toFixed(0)} s`);
    assert.equal(h.ends.length, 1);
  }
});
