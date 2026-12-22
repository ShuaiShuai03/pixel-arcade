import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/dungeon-dash.js';
import { LEVELS, LEVEL_COUNT } from '../src/games/dungeon-dash-levels.js';
import { BLAST_RADIUS, CRACKED } from '../src/games/dungeon-dash-kegs.js';
import {
  KEG_ROOM,
  KEY_CLEAR,
  PETRIFY,
  SET_KEY_CODE,
  TEASE,
  WARD,
} from '../src/games/dungeon-dash-key.js';
import { ALERT_TIME, GUARD_RING } from '../src/games/dungeon-dash-foes.js';
import { SPIKE_REACH } from '../src/games/dungeon-dash-world.js';
import { SHARED_SOUNDS, voiceProblems } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const HZ = 60;
const CJK = /[一-鿿]/;
const OWN_CUES = [
  'keyDown',
  'keyUp',
  'stoneWake',
  'stoneSet',
  'keyRefuse',
  'spikeSnap',
  'gateRumble',
  'drone',
];
const STATUE_LEVELS = [9, 16, 17, 19];
const LEVEL_NUMBERS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const cellOf = (p) => [Math.floor((p.x - 20) / 20), Math.floor((p.y - 30) / 20)];
const centre = ([cx, cy]) => ({ x: 30 + cx * 20, y: 40 + cy * 20 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const isStatue = (e) => e.wake === 'key';
const statuesOf = (s) => s.enemies.filter(isStatue);
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function open(level, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  h.env.progress = { unlocked: () => level, unlock() {} };
  const g = createGame(h.env);
  if (level > 1) g.update(1 / HZ, input([], ['Space']));
  assert.equal(g.getState().level, level);
  return { g, h };
}
function hold(g, seconds, held = [], pressed = [], hz = HZ) {
  for (let n = 0; n < Math.round(seconds * hz); n++)
    g.update(1 / hz, input(held, n === 0 ? pressed : []));
  return g.getState();
}
const press = (g, code) => hold(g, 1 / HZ, [], [code]);

function route(tiles, from, to) {
  const start = cellOf(from).join(','),
    goal = cellOf(to).join(','),
    prev = new Map([[start, null]]),
    queue = [cellOf(from)];
  for (let k = 0; k < queue.length && !prev.has(goal); k++) {
    const [x, y] = queue[k];
    for (const [a, b] of NEIGHBOURS) {
      const key = `${x + a},${y + b}`;
      if (tiles[y + b]?.[x + a] === 0 && !prev.has(key)) {
        prev.set(key, [x, y]);
        queue.push([x + a, y + b]);
      }
    }
  }
  if (!prev.has(goal)) return null;
  const path = [];
  for (let cur = goal.split(',').map(Number); cur; cur = prev.get(cur.join(','))) path.unshift(cur);
  return path;
}
function keysToward(from, to, dead) {
  const keys = [];
  if (to.x - from.x > dead) keys.push('ArrowRight');
  else if (from.x - to.x > dead) keys.push('ArrowLeft');
  if (to.y - from.y > dead) keys.push('ArrowDown');
  else if (from.y - to.y > dead) keys.push('ArrowUp');
  return keys;
}
function walkTo(g, target, { within = 2, seconds = 25, until } = {}) {
  for (let n = 0; n < seconds * HZ; n++) {
    const now = g.getState();
    if (until?.(now)) return now;
    if (!until && dist(now.player, target) <= within) return now;
    const path = route(now.tiles, now.player, target),
      aim = path && path.length > 1 ? centre(path[1]) : target;
    g.update(1 / HZ, input(keysToward(now.player, aim, 1)));
  }
  assert.fail(`walk to ${target.x},${target.y} did not finish`);
}
function dodgeKeys(now, seen, delay) {
  const p = now.player,
    lines = seen.projectiles.map((a) => {
      const speed = Math.hypot(a.vx, a.vy) || 1;
      return {
        x: a.x + a.vx * delay,
        y: a.y + a.vy * delay,
        dx: a.vx / speed,
        dy: a.vy / speed,
        len: 200,
      };
    });
  for (const e of seen.enemies)
    if (e.type === 'archer' && e.state === 'windup')
      lines.push({ x: e.x, y: e.y, dx: e.aim.x, dy: e.aim.y, len: 150 });
  for (const l of lines) {
    const rx = p.x - l.x,
      ry = p.y - l.y,
      along = rx * l.dx + ry * l.dy,
      side = rx * -l.dy + ry * l.dx;
    if (along > -6 && along < l.len && Math.abs(side) < 16) {
      const sign = side >= 0 ? 1 : -1,
        keys = [];
      if (Math.abs(l.dy) > 0.3) keys.push(-l.dy * sign > 0 ? 'ArrowRight' : 'ArrowLeft');
      if (Math.abs(l.dx) > 0.3) keys.push(l.dx * sign > 0 ? 'ArrowDown' : 'ArrowUp');
      return keys;
    }
  }
  return null;
}
function fightKeys(now, seen) {
  const p = now.player,
    foe = seen.enemies
      .filter((e) => e.state !== 'sleep' && !e.guarding && (e.type !== 'archer' || dist(e, p) < 70))
      .map((e) => ({ e, d: dist(e, p) }))
      .sort((a, b) => a.d - b.d)[0];
  if (!foe || foe.d >= 62) return null;
  const { e } = foe,
    reach = e.type === 'warden' ? 72 : 48;
  if (e.type !== 'archer' && (e.state === 'windup' || e.state === 'active') && foe.d < reach) {
    const away = keysToward(e, p, 2);
    return away.length ? away : ['ArrowLeft'];
  }
  return [...keysToward(p, e, 5), ...(foe.d < 40 ? ['Space'] : [])];
}
function shunKeys(now, seen) {
  const p = now.player;
  for (const e of seen.enemies) {
    if (e.type === 'archer' || (e.state !== 'windup' && e.state !== 'active')) continue;
    if (dist(e, p) >= (e.type === 'warden' ? 72 : 48)) continue;
    const away = keysToward(e, p, 2);
    return away.length ? away : ['ArrowLeft'];
  }
  return null;
}
function pickGoal(now) {
  const p = now.player,
    reach = (o) => route(now.tiles, p, o),
    pending = now.levers.filter((l) => !l.on && reach(l)),
    lever = pending.find((l) => l.opens !== 'spikes') ?? pending[0],
    shrine = now.health <= 3 ? now.shrines.find((r) => !r.used && reach(r)) : null,
    chest = now.flasks < 2 ? now.chests.find((c) => !c.opened && reach(c)) : null,
    potion = now.flasks < 3 ? now.potions.find((q) => reach(q)) : null;
  if (shrine || lever || chest) return { goal: shrine ?? lever ?? chest, use: true };
  if (potion) return { goal: potion };
  if (!now.hasKey) return { goal: now.key };
  const foes = LEVELS[now.level - 1].needsClear ? now.enemies.filter((e) => reach(e)) : [];
  return { goal: foes.length ? foes.sort((a, b) => dist(a, p) - dist(b, p))[0] : now.exit };
}
const cracksNear = (tiles, keg) =>
  tiles.some((row, y) =>
    row.some(
      (t, x) =>
        t === CRACKED && Math.hypot(30 + x * 20 - keg.x, 40 + y * 20 - keg.y) <= BLAST_RADIUS,
    ),
  );
function usefulKegs(now) {
  const useful = new Set(now.kegs.filter((k) => cracksNear(now.tiles, k)));
  for (let grown = true; grown;) {
    grown = false;
    for (const k of now.kegs)
      if (!useful.has(k) && [...useful].some((u) => dist(u, k) <= BLAST_RADIUS)) {
        useful.add(k);
        grown = true;
      }
  }
  return [...useful];
}
function fleeKeys(now, seen) {
  const p = now.player,
    lit = seen.kegs.filter((k) => k.fuse !== null);
  if (!lit.some((k) => dist(k, p) < BLAST_RADIUS + 20)) return null;
  const safe = (c) => lit.every((k) => dist(centre(c), k) > BLAST_RADIUS + 16),
    plates = new Set(now.hazards.filter((h) => !h.disabled).map((h) => cellOf(h).join())),
    start = cellOf(p),
    prev = new Map([[start.join(), null]]),
    queue = [start];
  for (let k = 0; k < queue.length; k++) {
    const cell = queue[k];
    if (safe(cell)) {
      let step = cell;
      while (prev.get(step.join()) && prev.get(step.join()).join() !== start.join())
        step = prev.get(step.join());
      return keysToward(p, centre(step), 2);
    }
    for (const [a, b] of NEIGHBOURS) {
      const next = [cell[0] + a, cell[1] + b];
      if (now.tiles[next[1]]?.[next[0]] !== 0 || prev.has(next.join())) continue;
      if (plates.has(next.join()) && !safe(cell)) {
        const plate = now.hazards.find((h) => cellOf(h).join() === next.join());
        if (plate.state !== 'safe') continue;
      }
      prev.set(next.join(), cell);
      queue.push(next);
    }
  }
  return keysToward(lit[0], p, 2);
}
function botFrame(now, seen, delay, fight = true) {
  const p = now.player,
    pressed = now.health <= 3 && now.flasks > 0 && now.healCooldown === 0 ? ['KeyH'] : [],
    reaction =
      fleeKeys(now, seen) ||
      dodgeKeys(now, seen, delay) ||
      (fight ? fightKeys(now, seen) : shunKeys(now, seen));
  if (reaction) return { held: reaction, pressed };
  let { goal, use } = pickGoal(now),
    path = route(now.tiles, p, goal);
  if (!path) {
    if (now.kegs.some((k) => k.fuse !== null)) return { held: [], pressed };
    const keg = usefulKegs(now)
      .filter((k) => route(now.tiles, p, k))
      .sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!keg) return { held: [], pressed };
    if (dist(keg, p) < 22) return { held: keysToward(p, keg, 3), pressed: ['Space', ...pressed] };
    goal = keg;
    use = false;
    path = route(now.tiles, p, keg);
  }
  if (use && dist(goal, p) < 24) return { held: [], pressed: [...pressed, 'KeyE'] };
  const target = path.length > 1 ? centre(path[1]) : goal,
    plate =
      path.length > 1
        ? now.hazards.findIndex((h) => !h.disabled && cellOf(h).join() === path[1].join())
        : -1,
    waiting =
      plate >= 0 &&
      seen.hazards[plate].state !== 'safe' &&
      Math.max(Math.abs(p.x - target.x), Math.abs(p.y - target.y)) > 18;
  if (waiting) return { held: [], pressed };
  const keys = keysToward(p, target, 2),
    sleeper =
      fight &&
      LEVELS[now.level - 1].needsClear &&
      now.enemies.find((e) => e.state === 'sleep' && dist(e, p) < 34);
  if (sleeper) keys.push(...keysToward(p, sleeper, 5), 'Space');
  return { held: keys, pressed };
}
function stepOffKey(now) {
  const [cx, cy] = cellOf(now.player),
    open = ([a, b], n) => now.tiles[cy + b * n]?.[cx + a * n] === 0,
    way = NEIGHBOURS.find((d) => open(d, 1) && open(d, 2)) ?? NEIGHBOURS.find((d) => open(d, 1));
  return keysToward(now.player, centre([cx + 2 * way[0], cy + 2 * way[1]]), 2);
}
const huntsFirst = (now) =>
  now.keyDown && LEVELS[now.level - 1].needsClear && now.enemies.length > 0;
const rushFrame = (now, seen, delay) => botFrame(now, seen, delay, false);
function farSpot(now) {
  const threats = [now.key, ...now.enemies.filter((e) => e.state !== 'sleep')],
    cells = [...flood(now.tiles, now.player)].map((c) => centre(c.split(',').map(Number)));
  let best = now.player,
    room = -1;
  for (const spot of cells) {
    if (now.hazards.some((h) => !h.disabled && dist(h, spot) < 30)) continue;
    const nearest = Math.min(...threats.map((t) => dist(t, spot)));
    if (nearest > room) {
      room = nearest;
      best = spot;
    }
  }
  return best;
}
function towards(now, target, shun) {
  const tiles = shun
      ? now.tiles.map((row, y) => row.map((t, x) => (dist(centre([x, y]), shun) < 24 ? 1 : t)))
      : now.tiles,
    path = route(tiles, now.player, target);
  if (shun && !path) return [];
  return keysToward(now.player, path && path.length > 1 ? centre(path[1]) : target, 2);
}
function parkingFrame(now, seen, delay, greedy) {
  if (now.keyDown && !now.enemies.length) {
    if (!now.keyArmed) return { held: stepOffKey(now), pressed: [] };
    if (dist(now.key, now.player) < 20)
      return { held: keysToward(now.player, now.key, 1), pressed: [] };
  }
  const frame = botFrame({ ...now, hasKey: now.hasKey || huntsFirst(now) }, seen, delay),
    wanted = greedy
      ? now.enemies.length > 0
      : now.enemies.some((e) => isStatue(e) && !e.wounded && e.state !== 'sleep');
  if (now.hasKey && wanted && now.keySpot === 'ok') frame.pressed.push(SET_KEY_CODE);
  return frame;
}
function botUntil(g, done, { seconds = 90, delay = 0.25, policy = botFrame } = {}) {
  const history = [],
    lag = Math.round(delay * HZ);
  for (let n = 0; n < seconds * HZ; n++) {
    const now = g.getState();
    history.push(now);
    if (done(now) || now.phase !== 'playing') return { now, history };
    const frame = policy(now, history[Math.max(0, history.length - 1 - lag)], delay);
    g.update(1 / HZ, input(frame.held, frame.pressed));
  }
  return { now: g.getState(), history };
}
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}
function flood(tiles, from) {
  const seen = new Set([cellOf(from).join()]),
    queue = [cellOf(from)];
  for (let k = 0; k < queue.length; k++) {
    const [x, y] = queue[k];
    for (const [a, b] of NEIGHBOURS)
      if (tiles[y + b]?.[x + a] === 0 && !seen.has(`${x + a},${y + b}`)) {
        seen.add(`${x + a},${y + b}`);
        queue.push([x + a, y + b]);
      }
  }
  return seen;
}
function assertKeySafe(s, label) {
  assert.ok(!(s.hasKey && s.keyDown), `${label}: the key is in hand and on the floor at once`);
  if (s.hasKey) return;
  const [cx, cy] = cellOf(s.key);
  assert.equal(s.tiles[cy][cx], 0, `${label}: the key lies in a wall`);
  if (!s.keyDown) return;
  assert.ok(flood(s.tiles, s.player).has(`${cx},${cy}`), `${label}: the key cannot be reached`);
  for (const h of s.hazards)
    assert.ok(
      h.disabled ||
        Math.abs(h.x - s.key.x) >= SPIKE_REACH ||
        Math.abs(h.y - s.key.y) >= SPIKE_REACH,
      `${label}: the key rests on spikes`,
    );
  for (const gate of s.gates)
    assert.ok(
      Math.abs(30 + gate.cx * 20 - s.key.x) >= 18 || Math.abs(40 + gate.cy * 20 - s.key.y) >= 18,
      `${label}: the key rests in a gateway`,
    );
  for (const keg of s.kegs)
    assert.ok(dist(keg, s.key) >= KEG_ROOM, `${label}: the key rests under a keg`);
}
const keyFields = (s) => ({
  hasKey: s.hasKey,
  keyDown: s.keyDown,
  keySets: s.keySets,
  key: s.key,
  score: s.score,
  petrify: s.petrify,
});
function walkOntoKey(g) {
  let before = g.getState();
  for (let n = 0; n < 25 * HZ; n++) {
    const path = route(before.tiles, before.player, before.key),
      aim = path && path.length > 1 ? centre(path[1]) : before.key;
    g.update(1 / HZ, input(keysToward(before.player, aim, 1)));
    const now = g.getState();
    if (now.hasKey) return { now, gained: now.score - before.score };
    before = now;
  }
  assert.fail('the key was not lifted');
}
function liftKeyOnNine(options) {
  const run = open(9, options),
    start = run.g.getState();
  assert.ok(statuesOf(start).length === 3 && statuesOf(start).every((e) => e.state === 'sleep'));
  walkTo(run.g, start.key, { until: (s) => s.hasKey });
  return run;
}

test('identity: the signature, the voice, the key and the touch button are declared', () => {
  assert.deepEqual(meta.signature.name, { en: 'Set the key down', zh: '放下钥匙' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && en !== zh);
  assert.match(en, /Q sets the key down as bait/);
  assert.match(en, /guards gather to guard it/);
  assert.match(en, /unhurt statues turn to stone/);
  assert.match(en, /walk back onto it to open the exit/);
  assert.match(zh, /按Q/);
  assert.match(zh, /守卫/);
  assert.match(zh, /雕像/);
  assert.match(zh, /出口/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 0.5);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `cue ${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  assert.ok(meta.audio.cues.stoneWake.length >= 3 && meta.audio.cues.stoneSet.length >= 3);
  assert.equal(SET_KEY_CODE, 'KeyQ');
  const row = meta.keys.find((k) => k.keys === 'Q');
  assert.deepEqual(row.label, { en: 'Set the key down', zh: '放下钥匙' });
  const button = meta.touchControls.find((c) => c.code === SET_KEY_CODE);
  assert.deepEqual(button, { code: 'KeyQ', side: 'right', label: { en: 'Key', zh: '钥匙' } });
  assert.match(meta.description.en, /Press Q to set the key down/);
  assert.match(meta.description.en, /guards and the warden that see it break off to stand guard/);
  assert.match(meta.description.zh, /看守钥匙/);
  assert.deepEqual([TEASE, WARD, ALERT_TIME, GUARD_RING], [60, 60, 2, 24]);
  assert.match(meta.description.zh, /按Q/);
  assert.match(LEVELS[8].tip.en, /Q sets it down/);
  assert.match(LEVELS[8].tip.zh, /按Q放下钥匙/);
});

test('Q sets the carried key at the feet, the exit stays shut, and walking back onto it lifts it', () => {
  const { g, h } = open(1),
    button = meta.touchControls.find((c) => c.label.en === 'Key').code;
  let s = g.getState();
  assert.equal(s.keySpot, 'none');
  assert.match(s.status.en, /Key: not found/);
  assert.match(s.status.zh, /钥匙：尚未找到/);
  const untouched = keyFields(s);
  s = press(g, button);
  assert.deepEqual(keyFields(s), untouched, 'no key in hand: nothing changes');
  assert.match(s.toast.en, /No key in hand/);
  assert.match(s.toast.zh, /手里没有钥匙/);
  assert.deepEqual(h.sounds, ['keyRefuse']);

  const first = walkOntoKey(g);
  s = first.now;
  assert.equal(first.gained, 100, 'the first lift scores once');
  assert.equal(h.sounds.at(-1), 'keyUp');
  assert.match(s.toast.en, /Q sets it down/);
  assert.doesNotMatch(s.toast.en, /statue/i, 'no statue talk in a chamber without statues');
  assert.equal(s.keySpot, 'ok');
  assert.match(s.status.en, /Key: in hand, Q sets it down/);
  assert.match(s.status.zh, /钥匙：在手，按Q可放下/);

  s = walkTo(g, centre([16, 11]));
  const feet = s.player,
    score = s.score;
  s = press(g, button);
  assert.equal(s.hasKey, false);
  assert.equal(s.keyDown, true);
  assert.equal(s.keySets, 1);
  assert.deepEqual(s.key, { x: feet.x, y: feet.y }, 'the key rests where the hero stood');
  assert.equal(s.score, score, 'setting the key down costs and earns nothing');
  assert.equal(h.sounds.at(-1), 'keyDown');
  assert.equal(s.keySpot, 'resting');
  assert.match(s.toast.en, /walk onto it to lift it again/);
  assert.match(s.status.en, /Key: set down$/);
  assert.match(s.status.zh, /钥匙：已放下$/);

  s = hold(g, 2);
  assert.equal(s.keyDown, true, 'standing on the key does not lift it straight back');
  assert.equal(s.keyArmed, false);
  const refused = keyFields(s);
  s = press(g, button);
  assert.deepEqual(keyFields(s), refused, 'Q with the key on the floor changes nothing');
  assert.match(s.toast.en, /walk onto it to lift it/);
  assert.equal(h.sounds.at(-1), 'keyRefuse');

  s = walkTo(g, s.exit);
  s = hold(g, 0.5);
  assert.equal(s.level, 1, 'the exit needs the key in hand');
  assert.equal(s.keyArmed, true);
  assert.match(s.status.en, /Walk onto the key to lift it, then reach the exit door/);
  assert.match(s.status.zh, /走到钥匙上把它拿起/);

  const lifts = h.sounds.filter((n) => n === 'keyUp').length;
  const again = walkOntoKey(g);
  s = again.now;
  assert.equal(s.keyDown, false);
  assert.equal(again.gained, 0, 'lifting it again scores nothing: no farming');
  assert.equal(h.sounds.filter((n) => n === 'keyUp').length, lifts + 1);
  assert.match(s.toast.en, /Key back in hand/);

  s = walkTo(g, s.exit, { until: (t) => t.level === 2 });
  assert.deepEqual(
    [s.hasKey, s.keyDown, s.keyArmed, s.keySets, s.petrify],
    [false, false, true, 0, 0],
    'a new chamber starts with a fresh key',
  );
});

test('a canvas tap never moves the key: the touch button is the only pointer route', () => {
  const { g } = open(1);
  let s = walkTo(g, g.getState().key, { until: (t) => t.hasKey });
  for (const pointer of [
    { x: 240, y: 160, down: true, clicked: true },
    { x: s.player.x, y: s.player.y, down: true, clicked: true },
  ])
    g.update(1 / HZ, input([], [], pointer));
  s = g.getState();
  assert.equal(s.hasKey, true);
  assert.equal(s.keySets, 0);
});

test('setting the key down turns unhurt statues back to stone, lifting it wakes them', () => {
  for (const lang of ['en', 'zh']) {
    const carry = liftKeyOnNine({ lang }),
      woken = carry.g.getState();
    assert.ok(statuesOf(woken).every((e) => e.state === 'approach'));
    assert.equal(carry.h.sounds.at(-1), 'stoneWake');
    assert.match(woken.toast.en, /Statues wake! Q sets the key down: unhurt ones turn to stone/);
    assert.match(woken.toast.zh, /按Q放下钥匙/);
    assert.match(woken.status.en, /Key: in hand, Q stills the statues/);
    assert.match(woken.status.zh, /按Q让雕像石化/);
    const fought = hold(carry.g, 12);
    assert.ok(fought.health < 5, 'carrying the key through the woken room costs hearts');

    const park = liftKeyOnNine({ lang });
    let s = press(park.g, SET_KEY_CODE);
    assert.equal(s.petrify > 0 && s.petrify <= PETRIFY, true);
    assert.ok(
      statuesOf(s).every((e) => e.state !== 'sleep'),
      'stone takes a moment',
    );
    assert.match(s.toast.en, /unhurt statues turn to stone/);
    assert.match(s.status.en, /Key: set down, statues hardening/);
    assert.match(s.status.zh, /雕像正在石化/);
    s = hold(park.g, PETRIFY + 0.05);
    assert.ok(statuesOf(s).every((e) => e.state === 'sleep'));
    assert.equal(s.stoneStatues, 3);
    assert.equal(park.h.sounds.filter((n) => n === 'stoneSet').length, 1);
    assert.match(s.toast.en, /3 statues stand as stone until the key is lifted/);
    assert.match(s.toast.zh, /3座雕像已石化/);
    assert.match(s.status.en, /Defeat 3 guardians · Key set down · Key: set down, 3 statues stone/);
    assert.match(s.status.zh, /钥匙已放下 · 钥匙：已放下，3座雕像石化/);
    s = hold(park.g, 12);
    assert.equal(s.health, 5, 'with the key on the floor the statues leave the hero alone');
    assert.ok(statuesOf(s).every((e) => e.state === 'sleep'));

    const wakes = park.h.sounds.filter((n) => n === 'stoneWake').length;
    walkTo(park.g, { x: s.key.x - KEY_CLEAR - 8, y: s.key.y });
    s = walkTo(park.g, s.key, { until: (t) => t.hasKey });
    assert.ok(
      statuesOf(s).every((e) => e.state === 'approach'),
      'they wake when it is lifted',
    );
    assert.equal(park.h.sounds.filter((n) => n === 'stoneWake').length, wakes + 1);
    assert.match(s.toast.en, /Key lifted: the statues wake/);
    assert.match(s.toast.zh, /雕像再次苏醒/);
    assert.equal(s.stoneStatues, 0);
  }
});

test('a statue that has begun its blow finishes it before it hardens: a late set-down costs a heart', () => {
  const { g } = liftKeyOnNine();
  let s = g.getState();
  for (let n = 0; n < 10 * HZ && !statuesOf(s).some((e) => e.state === 'windup'); n++)
    s = hold(g, 1 / HZ);
  assert.ok(statuesOf(s).some((e) => e.state === 'windup'));
  assert.equal(s.health, 5);
  s = press(g, SET_KEY_CODE);
  assert.equal(s.keyDown, true);
  let struckAfterDelay = false;
  for (let n = 0; n < 3 * HZ; n++) {
    s = hold(g, 1 / HZ);
    if (s.petrify === 0 && statuesOf(s).some((e) => e.state === 'active')) struckAfterDelay = true;
  }
  assert.ok(struckAfterDelay, 'the committed swing went on after the stone delay');
  assert.equal(s.health, 4, 'that swing landed');
  assert.ok(
    statuesOf(s).every((e) => e.state === 'sleep'),
    'then every unhurt statue hardened',
  );
  s = hold(g, 8);
  assert.equal(s.health, 4);
});

test('wounded statues stay awake, so fighting half of them first has a cost', () => {
  const { g, h } = liftKeyOnNine();
  let s = g.getState();
  for (let n = 0; n < 20 * HZ && !statuesOf(s).some((e) => e.wounded); n++) {
    const near = statuesOf(s).sort((a, b) => dist(a, s.player) - dist(b, s.player))[0],
      keys = keysToward(s.player, near, 6);
    g.update(1 / HZ, input(dist(near, s.player) < 44 ? [...keys, 'Space'] : []));
    s = g.getState();
  }
  const wounded = statuesOf(s).filter((e) => e.wounded),
    unhurt = statuesOf(s).filter((e) => !e.wounded);
  assert.ok(wounded.length >= 1 && unhurt.length >= 1, 'one statue is hurt, another is not');
  s = press(g, SET_KEY_CODE);
  assert.equal(s.keyDown, true);
  let alwaysAwake = true;
  for (let n = 0; n < 4 * HZ; n++) {
    s = hold(g, 1 / HZ);
    for (const id of wounded.map((e) => e.id)) {
      const e = s.enemies.find((o) => o.id === id);
      if (e && e.state === 'sleep') alwaysAwake = false;
    }
  }
  assert.ok(alwaysAwake, 'a wounded statue never turns to stone');
  assert.equal(s.lured, 0, 'and it is not drawn to the key either');
  for (const id of unhurt.map((e) => e.id)) {
    const e = s.enemies.find((o) => o.id === id);
    assert.ok(e.wounded || e.state === 'sleep', 'an unhurt statue did');
  }
  assert.ok(h.sounds.includes('stoneSet'));
  assert.ok(s.stoneStatues >= 1 && s.stoneStatues < 3);
});

test('refusals cost nothing: spikes, a gateway and a powder keg cannot hold the key', () => {
  const cases = [
    {
      level: 4,
      spot: 'spikes',
      toast: [/Not on the spikes/, /不能放在尖刺上/],
      stand: (s) => s.hazards.find((p) => cellOf(p).join() === '15,6'),
      wait: (s) => centre([16, 6]),
    },
    {
      level: 5,
      spot: 'gate',
      toast: [/Not in a gateway/, /不能放在闸门口/],
      stand: (s) => centre([s.gates[0].cx, s.gates[0].cy]),
      wait: (s) => centre([s.gates[0].cx, s.gates[0].cy + 2]),
    },
    {
      level: 22,
      spot: 'keg',
      toast: [/Not beside a powder keg/, /不能放在火药桶旁/],
      stand: (s) => s.kegs[0],
      wait: (s) => ({ x: s.kegs[0].x + 40, y: s.kegs[0].y }),
    },
  ];
  for (const { level, spot, toast, stand, wait } of cases) {
    const { g, h } = open(level);
    let s = botUntil(g, (now) => now.hasKey && !now.enemies.length).now;
    assert.ok(s.hasKey && s.level === level, `chamber ${level}: the key is in hand`);
    s = walkTo(g, wait(s));
    assert.equal(s.keySpot, 'ok', `chamber ${level}: beside the ${spot} is fine`);
    if (spot === 'spikes') {
      const plate = () => g.getState().hazards.find((p) => cellOf(p).join() === '15,6');
      for (let n = 0; n < 4 * HZ && plate().state !== 'active'; n++) hold(g, 1 / HZ);
      for (let n = 0; n < 4 * HZ && plate().state !== 'safe'; n++) hold(g, 1 / HZ);
    }
    s = walkTo(g, stand(s), { within: 3 });
    assert.equal(s.keySpot, spot, `chamber ${level}: the HUD already says no`);
    assert.match(s.status.en, /Key: in hand, no room here/);
    assert.match(s.status.zh, /此处不能放/);
    const before = keyFields(s),
      refusals = h.sounds.filter((n) => n === 'keyRefuse').length;
    s = press(g, SET_KEY_CODE);
    assert.deepEqual(keyFields(s), before, `chamber ${level}: a refusal changes nothing`);
    assert.match(s.toast.en, toast[0]);
    assert.match(s.toast.zh, toast[1]);
    assert.equal(h.sounds.filter((n) => n === 'keyRefuse').length, refusals + 1);
    s = walkTo(g, wait(s));
    assert.equal(s.health, 5);
    s = press(g, SET_KEY_CODE);
    assert.equal(s.keyDown, true, `chamber ${level}: one step away it works`);
    assertKeySafe(s, `chamber ${level}`);
  }
});

test('what the HUD promises is what Q does, over many spots and start ticks', () => {
  for (const level of [1, 5, 22, 27]) {
    const { g } = open(level),
      rng = seeded(level * 13 + 5);
    let s = botUntil(g, (now) => now.hasKey && !now.enemies.length).now;
    assert.ok(s.hasKey && s.level === level);
    const marks = [...s.gates.map((q) => centre([q.cx, q.cy])), ...s.kegs],
      floor = [...flood(s.tiles, s.player)].map((c) => centre(c.split(',').map(Number))),
      quiet = floor.filter((c) => s.hazards.every((p) => dist(p, c) > 30)),
      seen = { ok: 0, refused: 0 };
    for (let trial = 0; trial < 40; trial++) {
      const mark = marks.length && trial % 2 ? marks[Math.floor(rng() * marks.length)] : null,
        pool = mark ? quiet.filter((c) => dist(c, mark) < 45) : quiet,
        target = pool[Math.floor(rng() * pool.length)],
        frames = 10 + Math.floor(rng() * 90);
      for (let n = 0; n < frames; n++) {
        const now = g.getState(),
          path = route(now.tiles, now.player, target);
        g.update(1 / HZ, input(keysToward(now.player, path?.[1] ? centre(path[1]) : target, 1)));
      }
      const before = g.getState();
      assert.equal(before.hasKey, true);
      s = press(g, SET_KEY_CODE);
      assert.equal(s.keyDown, before.keySpot === 'ok', `chamber ${level} trial ${trial}`);
      if (!s.keyDown) {
        assert.deepEqual(keyFields(s), keyFields(before));
        seen.refused++;
        continue;
      }
      seen.ok++;
      assert.deepEqual(s.key, { x: before.player.x, y: before.player.y });
      assertKeySafe(s, `chamber ${level} trial ${trial}`);
      const away = quiet
        .filter((c) => dist(c, s.key) > KEY_CLEAR + 12)
        .sort((a, b) => dist(a, s.key) - dist(b, s.key))[0];
      walkTo(g, away, { until: (t) => t.keyArmed });
      s = walkTo(g, s.key, { until: (t) => t.hasKey });
      assert.equal(s.keyDown, false);
    }
    assert.ok(seen.ok >= 10, `chamber ${level}: ${seen.ok} set-downs`);
    if (marks.length) assert.ok(seen.refused >= 3, `chamber ${level}: ${seen.refused} refusals`);
    assert.equal(s.health, 5);
  }
});

test('a player who never sets the key down gets the old chamber: same wake, same score', () => {
  const { g, h } = open(9),
    { history, now } = botUntil(g, (s) => s.level === 10);
  assert.equal(now.level, 10);
  const lifted = history.findIndex((s) => s.hasKey),
    last = history.findLast((s) => s.level === 9);
  assert.ok(lifted > 0);
  assert.equal(history[lifted].score - history[lifted - 1].score, 100);
  for (const s of history.slice(lifted).filter((t) => t.level === 9)) {
    assert.ok(s.hasKey && !s.keyDown && s.keySets === 0 && s.petrify === 0);
    assert.ok(
      s.enemies.every((e) => e.state !== 'sleep'),
      'statues stay awake once woken',
    );
  }
  assert.equal(last.score, 100 + 3 * 100, 'key and three statues');
  assert.equal(now.score, last.score + 500, 'plus the exit');
  for (const cue of ['keyDown', 'stoneSet', 'keyRefuse']) assert.ok(!h.sounds.includes(cue));
  const fresh = createGame(harness().env).getState();
  assert.deepEqual(
    [fresh.hasKey, fresh.keyDown, fresh.keyArmed, fresh.keySets, fresh.petrify, fresh.keySpot],
    [false, false, true, 0, 0, 'none'],
  );
});

test('retry and chamber select start with the key where the chamber keeps it', () => {
  const first = liftKeyOnNine();
  press(first.g, SET_KEY_CODE);
  const parked = hold(first.g, 1);
  assert.equal(parked.keyDown, true);
  assert.equal(parked.stoneStatues, 3);
  const retry = open(9).g.getState();
  assert.deepEqual(
    [retry.hasKey, retry.keyDown, retry.keyArmed, retry.keySets, retry.petrify],
    [false, false, true, 0, 0],
  );
  assert.deepEqual(retry.key, centre([10, 5]));
  assert.ok(retry.enemies.every((e) => e.state === 'sleep' && e.wounded === false));
});

function waitFor(g, done, seconds, label) {
  for (let n = 0; n <= seconds * HZ; n++) {
    const now = g.getState();
    if (done(now)) return now;
    g.update(1 / HZ, input());
  }
  assert.fail(`${label} did not happen within ${seconds}s`);
}
function fetchOnTwo(options) {
  const run = open(2, options);
  walkOntoKey(run.g);
  waitFor(run.g, (s) => s.baitable === 1, 6, 'the woken guard coming into view');
  return run;
}
function retreat(g, done, seconds = 14) {
  const script = [];
  for (let n = 0; n < seconds * HZ; n++) {
    const now = g.getState();
    if (done(now)) return { now, script };
    const held = towards(now, farSpot(now));
    script.push(held);
    g.update(1 / HZ, input(held));
  }
  assert.fail('the retreat did not end');
}
const guardedBy = (s) => s.enemies.filter((e) => e.guarding && dist(e, s.key) < GUARD_RING + 1);

test('bait: chamber 2 teaches it, and a guard that sees the resting key breaks off to guard it', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = open(2, { lang });
    let s = walkOntoKey(g).now;
    assert.match(s.toast.en, /Key found\. Q sets it down as bait: guards break off to guard it/);
    assert.match(s.toast.zh, /按Q放下当诱饵：守卫会转去看守它/);
    assert.equal(s.toast.time > 3, true, 'the first-use prompt stays up for seconds');
    s = waitFor(g, (t) => t.baitable === 1, 6, 'the woken guard coming into view');
    assert.equal(s.enemies.length, 1);
    assert.match(s.status.en, /Key: in hand, Q baits 1 guard$/);
    assert.match(s.status.zh, /钥匙：在手，按Q可引开1名守卫$/);
    s = press(g, SET_KEY_CODE);
    assert.equal(s.keyDown, true);
    assert.equal(s.lured, 1, 'the guard took the bait on the tick the HUD promised it');
    assert.equal(s.guarding, 0, 'but it still hunts a hero who stands on the key');
    assert.match(s.toast.en, /Key set down as bait: 1 guard breaks off to guard it/);
    assert.match(s.toast.zh, /钥匙已放下当诱饵：1名守卫转去看守它/);
    assert.match(s.status.en, /Key: set down, 0 of 1 guard guarding it$/);
    assert.match(s.status.zh, /钥匙：已放下，1名守卫中0名在看守$/);
    assert.equal(h.sounds.at(-1), 'keyDown');

    const away = retreat(g, (t) => guardedBy(t).length === 1);
    s = away.now;
    assert.ok(dist(s.player, s.key) > WARD && dist(s.player, s.enemies[0]) > TEASE);
    const health = s.health;
    for (let n = 0; n < 10 * HZ; n++) {
      s = hold(g, 1 / HZ);
      assert.equal(guardedBy(s).length, 1, 'the guard stays on the key');
    }
    assert.equal(s.health, health, 'and leaves the hero alone');
    assert.equal(s.enemies[0].state, 'approach');
    assert.match(
      s.status.en,
      /Defeat 1 guardian · Key set down · Key: set down, 1 of 1 guard guarding it$/,
    );
    assert.match(s.status.zh, /1名守卫中1名在看守$/);
    assert.equal(s.level, 2, 'nothing is won by waiting');

    const carry = fetchOnTwo({ lang });
    for (const held of away.script) carry.g.update(1 / HZ, input(held));
    const hunted = hold(carry.g, 10);
    assert.equal(hunted.lured, 0);
    assert.ok(hunted.health < s.health, 'the same walk with the key in hand ends in blows');

    let edge = null;
    for (let n = 0; n < 8 * HZ && !edge; n++) {
      const before = g.getState();
      g.update(1 / HZ, input(towards(before, before.enemies[0])));
      const after = g.getState();
      if (after.enemies[0].alert > 0) edge = { before, after };
    }
    assert.ok(edge, 'coming close turns the guard on the hero');
    const reach = (t) => Math.min(dist(t.player, t.enemies[0]), dist(t.player, t.key));
    assert.ok(reach(edge.before) >= TEASE - 0.5, `still calm at ${reach(edge.before)}px`);
    assert.ok(reach(edge.after) < TEASE && reach(edge.after) > TEASE - 4);
    assert.equal(edge.after.enemies[0].guarding, false);
    assert.equal(edge.after.guarding, 0);
    s = retreat(g, (t) => guardedBy(t).length === 1).now;
    assert.equal(s.enemies[0].alert, 0, 'left alone, it goes back to the key');

    s = walkOntoKey(g).now;
    assert.equal(s.lured, 0, 'lifting the key ends the bait');
    assert.ok(s.enemies.every((e) => !e.lured && !e.guarding && e.alert === 0));
    assert.match(s.toast.en, /Key lifted: the guards are after you again/);
    assert.match(s.toast.zh, /守卫又冲你来了/);
    s = hold(g, 6);
    assert.ok(
      s.health < health || s.enemies[0].state !== 'approach' || dist(s.player, s.enemies[0]) < 40,
    );
  }
});

test('bait: archers keep shooting, sleepers stay asleep, statues are not bought off', () => {
  const gallery = open(6);
  walkOntoKey(gallery.g);
  let s = waitFor(gallery.g, (t) => t.enemies[0].state !== 'sleep', 6, 'the archer waking');
  assert.equal(s.enemies[0].type, 'archer');
  assert.equal(s.baitable, 0);
  assert.match(s.status.en, /Key: in hand, Q sets it down$/);
  s = press(gallery.g, SET_KEY_CODE);
  assert.equal(s.keyDown, true);
  assert.match(s.toast.en, /walk onto it to lift it again/);
  let shots = 0;
  for (let n = 0; n < 6 * HZ; n++) {
    s = hold(gallery.g, 1 / HZ);
    assert.ok(s.lured === 0 && s.guarding === 0);
    shots = Math.max(shots, s.projectiles.length);
  }
  assert.ok(shots > 0, 'the archer went on shooting at the hero');

  const store = open(7);
  s = botUntil(store.g, (t) => t.hasKey && t.keySpot === 'ok', { policy: rushFrame }).now;
  assert.ok(s.hasKey && s.health > 0);
  const asleep = s.enemies.filter((e) => e.state === 'sleep').map((e) => e.id);
  assert.ok(asleep.length >= 1 && s.enemies.length > asleep.length, 'some sleep, some are awake');
  s = press(store.g, SET_KEY_CODE);
  for (const id of asleep) {
    const e = s.enemies.find((o) => o.id === id);
    assert.ok(e.state === 'sleep' && !e.lured, 'a sleeper does not see the key');
  }
});

test('bait: over many chambers and start ticks the HUD count is the number of foes Q draws', () => {
  let drawn = 0,
    trials = 0;
  for (const level of [2, 3, 4, 5, 7, 10, 11, 14, 15, 18, 22, 28, 30])
    for (const wait of [0, 9, 23, 41]) {
      const { g } = open(level);
      let s = botUntil(g, (t) => t.hasKey && t.keySpot === 'ok', { policy: rushFrame }).now;
      if (!s.hasKey || s.phase !== 'playing') continue;
      s = hold(g, wait / HZ);
      if (!s.hasKey || s.phase !== 'playing' || s.keySpot !== 'ok') continue;
      const promised = s.baitable;
      assert.equal(
        /Q baits/.test(s.status.en),
        promised > 0 && !s.enemies.some((e) => isStatue(e) && !e.wounded && e.state !== 'sleep'),
      );
      s = press(g, SET_KEY_CODE);
      assert.equal(s.keyDown, true);
      assert.equal(s.lured, promised, `chamber ${level} after ${wait} frames`);
      for (const e of s.enemies.filter((o) => o.lured))
        assert.ok(e.type !== 'archer' && !isStatue(e) && e.state !== 'sleep');
      trials++;
      drawn += promised;
    }
  assert.ok(trials >= 36 && drawn >= 30, `${trials} trials drew ${drawn} foes`);
});

function scriptedTwo(hz) {
  const { g } = open(2),
    samples = [],
    plan = [
      [1, ['ArrowUp']],
      [3.2, ['ArrowRight']],
      [0.9, ['ArrowDown']],
      [0.4, ['ArrowRight'], [SET_KEY_CODE]],
      [1.9, ['ArrowUp']],
      [6, []],
      [1.4, ['ArrowDown']],
      [1, []],
      [2.2, ['ArrowUp']],
      [5, []],
    ];
  for (const [seconds, held, pressed = []] of plan) {
    for (let n = 0; n < Math.round(seconds * hz); n++)
      g.update(1 / hz, input(held, n === 0 ? pressed : []));
    samples.push(g.getState());
  }
  return samples;
}
test('bait: the lure, the alert and the walk to the key agree at 30, 60 and 120 Hz', () => {
  const [slow, mid, fast] = [30, 60, 120].map(scriptedTwo);
  assert.equal(slow[2].hasKey, true, 'the script lifts the key');
  assert.ok(slow[3].keyDown && slow[3].lured === 1, 'sets it down and draws the guard');
  assert.equal(slow[5].guarding, 1, 'the guard reaches the key');
  assert.ok(slow[6].enemies[0].alert > 0, 'walking back provokes it');
  assert.equal(slow.at(-1).guarding, 1, 'and it settles again');
  slow.forEach((a, i) => {
    for (const b of [mid[i], fast[i]]) {
      assert.deepEqual(
        [b.hasKey, b.keyDown, b.lured, b.guarding, b.health, b.score],
        [a.hasKey, a.keyDown, a.lured, a.guarding, a.health, a.score],
        `sample ${i}`,
      );
      assert.ok(dist(a.player, b.player) < 1e-6 && dist(a.key, b.key) < 1e-6, `sample ${i}`);
      a.enemies.forEach((e, k) => {
        const o = b.enemies[k];
        assert.deepEqual(
          [o.state, o.lured, o.guarding, o.hp],
          [e.state, e.lured, e.guarding, e.hp],
        );
        assert.ok(dist(e, o) < 1e-6 && Math.abs(e.alert - o.alert) < 1e-6, `sample ${i} guard`);
      });
    }
  });
});

test('bait and powder: a pack gathered on the key beside a keg goes up with it', () => {
  const { g } = open(22);
  let s = g.getState();
  const keg = s.kegs.find((k) => k.id === 1),
    spot = { x: keg.x, y: keg.y + 40 };
  for (const cell of [
    [3, 12],
    [17, 12],
    [18, 7],
  ])
    walkTo(g, centre(cell));
  s = walkOntoKey(g).now;
  assert.ok(s.enemies.length === 2 && s.enemies.every((e) => e.state === 'sleep'));
  for (const cell of [
    [18, 7],
    [17, 12],
    [11, 12],
  ])
    walkTo(g, centre(cell));
  s = walkTo(g, spot);
  s = waitFor(g, (t) => t.baitable === 2, 5, 'both guards waking in view');
  s = press(g, SET_KEY_CODE);
  assert.equal(s.lured, 2);
  assert.ok(
    dist(s.key, keg) > KEG_ROOM && dist(s.key, keg) < BLAST_RADIUS,
    'the bait lies inside the blast',
  );
  walkTo(g, centre([3, 12]), { until: (t) => dist(t.player, t.key) > 120 });
  s = waitFor(g, (t) => guardedBy(t).length === 2, 12, 'the pack gathering on the key');
  assert.ok(
    s.enemies.every((e) => dist(e, keg) < BLAST_RADIUS + 10),
    'right beside the keg',
  );
  const health = s.health,
    kills = s.kills;
  s = walkTo(g, { x: keg.x - 23, y: keg.y });
  hold(g, 2 / HZ, ['ArrowRight']);
  s = hold(g, 0.3, [], ['Space']);
  assert.ok(
    s.kegs.some((k) => k.fuse !== null),
    'the sword lit the keg',
  );
  assert.ok(
    s.enemies.every((e) => e.alert > 0 && !e.guarding),
    'the pack turns on the hero',
  );
  s = walkTo(g, centre([8, 10]), { until: (t) => t.blasts > 0 });
  s = hold(g, 1);
  assert.ok(s.blasts >= 1);
  assert.ok(s.kills - kills >= 1, `the blast killed ${s.kills - kills} of the gathered guards`);
  assert.ok(s.health >= health - 1);
  assert.equal(s.keyDown, true, 'and the key is still on the floor');
  assertKeySafe(s, 'after the blast');
});

test('bait and wait, then come back: no chamber stalls and the pack is still a fight', () => {
  let baited = 0,
    cleared = 0;
  for (const level of LEVEL_NUMBERS) {
    const { g, h } = open(level);
    let s = botUntil(g, (t) => t.hasKey && t.keySpot === 'ok', { policy: rushFrame }).now;
    if (s.phase !== 'playing' || !s.hasKey) {
      assert.equal(s.phase, 'lost', `chamber ${level}: the rush either gets the key or dies`);
      continue;
    }
    s = press(g, SET_KEY_CODE);
    const foes = s.enemies.length,
      blasts = s.blasts;
    let earlier = s;
    for (let n = 0; n < 25 * HZ && s.phase === 'playing'; n++) {
      if (n === 24 * HZ) earlier = s;
      g.update(1 / HZ, input(towards(s, farSpot(s), s.key)));
      s = g.getState();
      assert.equal(s.level, level, `chamber ${level}: waiting never opens the exit`);
      if (n % 30 === 0) assertKeySafe(s, `chamber ${level}`);
    }
    if (s.phase === 'playing') {
      assert.equal(s.keyDown, true, `chamber ${level}: the key is still down`);
      if (s.blasts === blasts) assert.equal(s.enemies.length, foes, 'no foe is lost by waiting');
      for (const e of s.enemies.filter((o) => o.guarding)) {
        const was = earlier.enemies.find((o) => o.id === e.id);
        assert.ok(
          dist(e, s.key) < GUARD_RING + 40 ||
            !was.guarding ||
            dist(was, s.key) - dist(e, s.key) > 5,
          `chamber ${level}: a guard is stuck off the key`,
        );
      }
      if (s.lured) baited++;
      const kills = s.kills,
        left = s.enemies.length,
        back = botUntil(g, (t) => t.level > level, {
          policy: (now, seen, delay) => parkingFrame(now, seen, delay, false),
          seconds: 100,
        }).now;
      assert.ok(back.level > level || back.phase !== 'playing', `chamber ${level} stalled`);
      if (back.level > level || back.phase === 'won') {
        cleared++;
        if (LEVELS[level - 1].needsClear && back.level > level)
          assert.equal(back.kills - kills, left, `chamber ${level}: every foe still had to fall`);
      }
    }
    assert.ok(h.ends.length <= 1);
  }
  assert.ok(baited >= 12, `${baited} chambers had foes guarding the bait`);
  assert.ok(cleared >= 20, `${cleared} chambers were cleared after the wait`);
});

test('bait then sneak to the exit: the door stays shut on every chamber', () => {
  for (const level of LEVEL_NUMBERS) {
    const { g, h } = open(level);
    let s = botUntil(g, (t) => t.hasKey && t.keySpot === 'ok', { policy: rushFrame }).now;
    if (s.phase !== 'playing' || !s.hasKey) continue;
    s = press(g, SET_KEY_CODE);
    assert.equal(s.keyDown, true);
    let atDoor = 0;
    for (let n = 0; n < 25 * HZ && s.phase === 'playing'; n++) {
      g.update(1 / HZ, input(towards(s, s.exit)));
      s = g.getState();
      assert.equal(s.level, level, `chamber ${level}: the sneak got out without the key`);
      assert.notEqual(s.phase, 'won');
      if (dist(s.player, s.exit) < 16) atDoor++;
    }
    assert.ok(h.ends.every((end) => !end.won));
    if (s.phase === 'playing' && !s.enemies.some((e) => e.state !== 'sleep' && !e.guarding))
      assert.ok(atDoor > 0, `chamber ${level}: the sneak reached the shut door`);
  }
});

function rectCanvas() {
  const ctx = mockContext(),
    texts = [],
    rects = [];
  ctx.fillText = (text) => texts.push(String(text));
  ctx.fillRect = (x, y, w, h) => rects.push({ x, y, w, h, color: ctx.fillStyle });
  return { ctx, texts, rects };
}
test('bait is readable: a Q prompt, a key mark over each guarding foe, the chip and the footer', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = fetchOnTwo({ lang });
    hold(g, 4.2);
    let view = rectCanvas();
    g.draw(view.ctx);
    assert.ok(view.texts.includes('Q'), 'the Q prompt floats over the hero');
    assert.ok(
      view.texts.some((t) => /Q: set the key down as bait|Q放下钥匙当诱饵/.test(t)),
      'the footer teaches the bait',
    );
    const set = waitFor(g, (t) => t.baitable === 1 && t.keySpot === 'ok', 4, 'a guard in view');
    assert.ok(set.hasKey);
    press(g, SET_KEY_CODE);
    retreat(g, (t) => guardedBy(t).length === 1);
    const guard = hold(g, 2.6).enemies[0],
      plate = (rects, e) =>
        rects.some((r) => r.x === e.x - 7 && r.y === e.y - 26 && r.w === 14 && r.h === 9);
    assert.equal(guard.guarding, true);
    view = rectCanvas();
    g.draw(view.ctx);
    assert.ok(plate(view.rects, guard), 'a key mark sits over the guarding foe');
    assert.ok(view.texts.includes(lang === 'en' ? 'BAIT 1' : '诱敌1'), 'the chip counts the bait');
    assert.ok(!view.texts.includes('Q'));
    assert.ok(view.texts.some((t) => /Guards hold the key|守卫看守着钥匙/.test(t)));
    const readable = textCanvas();
    g.draw(readable.ctx);
    assertReadable(readable.drawn, lang, `${lang} bait`);
    for (let n = 0; n < 8 * HZ && g.getState().enemies[0].alert === 0; n++) {
      const now = g.getState();
      g.update(1 / HZ, input(towards(now, now.enemies[0])));
    }
    const roused = g.getState().enemies[0];
    assert.ok(roused.alert > 0 && !roused.guarding);
    view = rectCanvas();
    g.draw(view.ctx);
    assert.ok(!plate(view.rects, roused), 'the mark goes when the foe turns on the hero');
  }
});

function scriptedNine(hz) {
  const { g } = open(9),
    samples = [],
    plan = [
      [1.2, ['ArrowUp']],
      [2, ['ArrowRight']],
      [0.5, ['ArrowLeft'], [SET_KEY_CODE]],
      [0.2, []],
      [2, []],
      [1, ['ArrowRight']],
      [0.4, ['ArrowLeft']],
      [1.5, ['ArrowLeft', 'Space'], [SET_KEY_CODE]],
    ];
  for (const [seconds, held, pressed = []] of plan) {
    for (let n = 0; n < Math.round(seconds * hz); n++)
      g.update(1 / hz, input(held, n === 0 ? pressed : []));
    samples.push(g.getState());
  }
  return samples;
}
test('the key and the statues behave the same at 30, 60 and 120 Hz', () => {
  const [slow, mid, fast] = [30, 60, 120].map(scriptedNine);
  assert.equal(slow[1].hasKey, true, 'the script lifts the key');
  assert.equal(slow[2].keyDown, true, 'and sets it down');
  assert.ok(slow[2].petrify > 0 && slow[3].petrify === 0, 'the stone delay is sampled mid-way');
  assert.equal(slow[4].stoneStatues, 3);
  assert.equal(slow[5].hasKey, true, 'and lifts it again');
  assert.equal(slow.at(-1).keySets, 2);
  slow.forEach((a, i) => {
    for (const b of [mid[i], fast[i]]) {
      assert.deepEqual(
        [b.hasKey, b.keyDown, b.keyArmed, b.keySets, b.score, b.health, b.stoneStatues],
        [a.hasKey, a.keyDown, a.keyArmed, a.keySets, a.score, a.health, a.stoneStatues],
        `sample ${i}`,
      );
      assert.ok(Math.abs(a.petrify - b.petrify) < 1e-6, `sample ${i} petrify`);
      assert.ok(dist(a.key, b.key) < 1e-6 && dist(a.player, b.player) < 1e-6, `sample ${i}`);
      assert.deepEqual(
        b.enemies.map((e) => [e.id, e.state, e.hp, e.wounded]),
        a.enemies.map((e) => [e.id, e.state, e.hp, e.wounded]),
        `sample ${i}`,
      );
      a.enemies.forEach((e, k) => assert.ok(dist(e, b.enemies[k]) < 1e-6, `sample ${i} statue`));
    }
  });
});

test('powder chamber: a key on the floor survives the blast beside it and still opens the exit', () => {
  const { g, h } = open(22);
  let s = botUntil(g, (now) => now.hasKey && !now.enemies.length).now;
  assert.equal(s.kegs.length, 2, 'both kegs are still there');
  const keg = s.kegs.find((k) => k.id === 0),
    spot = { x: keg.x + 24, y: keg.y };
  s = walkTo(g, spot);
  s = press(g, SET_KEY_CODE);
  assert.equal(s.keyDown, true, 'a pace from the keg is allowed');
  const rested = s.key;
  assert.ok(dist(rested, keg) < BLAST_RADIUS, 'the key lies inside the blast');
  s = walkTo(g, { x: keg.x - 22, y: keg.y });
  hold(g, 0.1, ['ArrowRight']);
  s = hold(g, 0.5, [], ['Space']);
  assert.ok(s.kegs.find((k) => k.id === 0).fuse > 0, 'the sword lit the keg');
  s = walkTo(g, { x: keg.x - 60, y: keg.y });
  for (let n = 0; n < 4 * HZ && g.getState().kegs.length; n++) hold(g, 1 / HZ);
  s = hold(g, 0.5);
  assert.equal(s.blasts, 2, 'the keg and its neighbour both blew');
  assert.equal(s.health, 5);
  assert.deepEqual(s.key, rested, 'the blast leaves the key where it was');
  assert.equal(s.keyDown, true);
  assertKeySafe(s, 'after the blast');
  s = walkTo(g, s.key, { until: (t) => t.hasKey });
  assert.equal(h.sounds.at(-1), 'keyUp');
  s = walkTo(g, s.exit, { until: (t) => t.level === 23 });
  assert.equal(s.level, 23);
});

test('a key-parking player clears every chamber, statues and powder included', () => {
  for (const greedy of [false, true])
    for (const level of greedy ? LEVEL_NUMBERS : STATUE_LEVELS) {
      const { g, h } = open(level),
        policy = (now, seen, delay) => parkingFrame(now, seen, delay, greedy),
        { history, now } = botUntil(g, (s) => s.level > level, { policy, seconds: 100 });
      assert.ok(
        now.level > level || now.phase === 'won',
        `chamber ${level} (${greedy ? 'greedy' : 'statues'}): ${now.phase}`,
      );
      assert.ok(Math.min(...history.map((s) => s.health)) >= 1, `chamber ${level}`);
      assert.ok(h.ends.length <= 1);
      history.forEach((s, n) => n % 15 === 0 && assertKeySafe(s, `chamber ${level}`));
      if (STATUE_LEVELS.includes(level)) {
        assert.ok(
          history.some((s) => s.keySets > 0),
          `chamber ${level}: the key was parked`,
        );
        assert.ok(
          history.some((s) => s.keyDown && s.stoneStatues > 0),
          `chamber ${level}: stone`,
        );
        assert.ok(h.sounds.includes('stoneSet') && h.sounds.includes('stoneWake'));
      }
      if (level > 20) assert.ok(history.some((s) => s.blasts > 0) || level === 22);
    }
});

test('long seeded abuse on every chamber: finite, bounded, the key never lost, one end at most', () => {
  const arrows = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'],
    quiet = new Set(['spikeSnap', 'drone']);
  for (const level of LEVEL_NUMBERS)
    for (const seed of [1, 2]) {
      const { g, h } = open(level, { seed, lang: seed === 1 ? 'en' : 'zh' }),
        rng = seeded(seed * 101 + level),
        ctx = mockContext();
      let held = [],
        loud = 0,
        mark = 0;
      for (let frame = 0; frame < 45 * HZ; frame++) {
        if (frame % 18 === 0) held = [arrows[Math.floor(rng() * 4)]];
        const pressed = [];
        if (rng() < 0.2) pressed.push(SET_KEY_CODE);
        if (rng() < 0.03) pressed.push('KeyE');
        if (rng() < 0.02) pressed.push('KeyK');
        g.update(1 / HZ, input([...held, ...(rng() < 0.5 ? ['Space'] : [])], pressed));
        if (frame % HZ === 0) {
          loud = Math.max(loud, h.sounds.slice(mark).filter((n) => OWN_CUES.includes(n)).length);
          mark = h.sounds.length;
        }
        if (frame % 30) continue;
        const s = g.getState();
        finiteDeep(s);
        assert.ok(s.particles.length <= 40 && s.projectiles.length <= 40);
        assert.ok(s.petrify >= 0 && s.petrify <= PETRIFY && s.keySets >= 0);
        assertKeySafe(s, `chamber ${level} seed ${seed} frame ${frame}`);
        g.draw(ctx);
        if (s.phase !== 'playing') break;
      }
      assert.ok(h.ends.length <= 1);
      assert.ok(loud <= 8, `chamber ${level}: ${loud} cues in one second`);
      const own = h.sounds.filter(
        (n) => OWN_CUES.includes(n) && !quiet.has(n) && n !== 'keyRefuse',
      );
      assert.ok(own.length <= 45 * 4, `chamber ${level}: ${own.length} key and stone cues`);
      const end = g.getState();
      if (end.phase !== 'playing') {
        const frozen = JSON.stringify(end);
        hold(g, 1, ['ArrowLeft', 'Space'], [SET_KEY_CODE]);
        assert.equal(JSON.stringify(g.getState()), frozen);
      }
    }
});

const blindTimed = (period, a, b, swing) => (_, m) => ({
  held: [
    a,
    Math.floor(m.frame / 60 / period) % 2 ? b : b === 'ArrowUp' ? 'ArrowDown' : 'ArrowUp',
  ].concat(swing ? ['Space'] : []),
  pressed: m.frame % 30 === 0 ? ['KeyE', SET_KEY_CODE] : m.frame % 30 === 15 ? [SET_KEY_CODE] : [],
});
const BLIND = {
  mash: () => ({ held: [], pressed: ['Space', 'Enter', 'KeyE', 'KeyK', 'KeyH', SET_KEY_CODE] }),
  randomKeys: (rng, m) => {
    if (m.frame % 12 === 0)
      m.held = [['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'][Math.floor(rng() * 4)]];
    const pressed = rng() < 0.1 ? ['KeyE'] : [];
    if (rng() < 0.1) pressed.push(SET_KEY_CODE);
    return { held: [...m.held, ...(rng() < 0.5 ? ['Space'] : [])], pressed };
  },
  holdRight: blindTimed(0.5, 'ArrowRight', 'ArrowUp', true),
  holdUp: blindTimed(1, 'ArrowUp', 'ArrowRight', true),
  holdDown: blindTimed(2, 'ArrowDown', 'ArrowRight', false),
};
test('blind players who also mash Q still win at most a quarter of any chamber from 3', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  for (const [name, policy] of Object.entries(BLIND))
    for (const level of LEVEL_NUMBERS.filter((n) => n >= 3)) {
      let wins = 0;
      for (const seed of seeds) {
        const { g } = open(level, { seed }),
          rng = seeded(seed * 31 + level),
          memory = { frame: 0, held: [] };
        for (; memory.frame < 60 * HZ; memory.frame++) {
          if (memory.frame % 30 === 0) {
            const now = g.getState();
            if (now.level > level || now.phase !== 'playing') break;
          }
          const frame = policy(rng, memory);
          g.update(1 / HZ, input(frame.held, frame.pressed));
        }
        const end = g.getState();
        if (end.level > level || end.phase === 'won') wins++;
      }
      assert.ok(wins / seeds.length <= 0.25, `${name} with Q won ${wins}/8 on chamber ${level}`);
    }
});

test('every cue of the voice is emitted by a reachable event', () => {
  const heard = new Set();
  const park = liftKeyOnNine();
  press(park.g, SET_KEY_CODE);
  hold(park.g, 8);
  press(park.g, SET_KEY_CODE);
  park.h.sounds.forEach((n) => heard.add(n));
  const hall = open(1);
  walkTo(hall.g, hall.g.getState().key, { until: (s) => s.hasKey });
  hall.h.sounds.forEach((n) => heard.add(n));
  const spikes = open(4);
  hold(spikes.g, 4);
  assert.ok(spikes.h.sounds.includes('spikeSnap'), 'a plate in earshot snaps');
  assert.ok(spikes.h.sounds.filter((n) => n === 'spikeSnap').length <= 4, 'sparsely');
  spikes.h.sounds.forEach((n) => heard.add(n));
  const gate = open(5);
  botUntil(gate.g, (s) => s.levers[0].on);
  assert.equal(gate.h.sounds.at(-1), 'gateRumble');
  gate.h.sounds.forEach((n) => heard.add(n));
  const fight = open(2);
  botUntil(fight.g, (s) => s.kills > 0);
  fight.h.sounds.forEach((n) => heard.add(n));
  for (const cue of [...OWN_CUES, 'hit', 'shoot']) assert.ok(heard.has(cue), `${cue} was heard`);
  for (const name of heard)
    assert.ok(
      Object.hasOwn(SHARED_SOUNDS, name) || Object.hasOwn(meta.audio.cues, name),
      `${name} is shared or declared`,
    );
  const idle = open(1);
  hold(idle.g, 30);
  assert.deepEqual(idle.h.sounds, ['drone', 'drone', 'drone', 'drone'], 'the drone ticks sparsely');
});

function textCanvas() {
  const ctx = mockContext(),
    drawn = [],
    calls = { fillRect: 0, translate: [] };
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    drawn.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  ctx.fillRect = () => calls.fillRect++;
  ctx.translate = (x, y) => calls.translate.push([x, y]);
  return { ctx, drawn, calls };
}
const widthOf = (text, size) =>
  [...text].reduce((sum, ch) => sum + (/[^\x00-\x7f]/.test(ch) ? size : size * 0.62), 0);
function assertReadable(drawn, lang, label) {
  for (const { text, x, y, size, align } of drawn) {
    assert.ok(size >= 9, `${label}: "${text}" is ${size}px`);
    assert.ok(!/undefined|NaN|\[object/.test(text), `${label}: "${text}"`);
    if (lang === 'en') assert.doesNotMatch(text, CJK, `${label}: "${text}"`);
    else assert.doesNotMatch(text, /[A-Za-z]{3,}/, `${label}: "${text}"`);
    if (text.length === 1) continue;
    const w = widthOf(text, size),
      left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    assert.ok(left >= 0 && left + w <= 480, `${label}: "${text}" spans ${left}..${left + w}`);
    assert.ok(y >= 0 && y + size <= 320, `${label}: "${text}" at y ${y}`);
  }
}
test('the crypt draws every key and statue state in both languages, and the HUD shows the key', () => {
  const chips = {
    en: ['NO KEY', 'Q: SET', 'STONE 3', 'SET DOWN', 'NOT HERE'],
    zh: ['未得钥匙', 'Q放下', '石化3', '已放下', '此处不可'],
  };
  for (const lang of ['en', 'zh']) {
    const shown = new Set(),
      look = (g, label) => {
        const { ctx, drawn, calls } = textCanvas();
        g.draw(ctx);
        assertReadable(drawn, lang, `${lang} ${label}`);
        assert.ok(calls.fillRect > 400, `${label}: the chamber, light and actors are drawn`);
        drawn.forEach((d) => shown.add(d.text));
        return drawn;
      };
    const fresh = open(9, { lang });
    look(fresh.g, 'opening');
    const run = liftKeyOnNine({ lang });
    let drawn = look(run.g, 'key in hand');
    assert.ok(
      drawn.some((d) => d.text === 'Q' && d.y < 280),
      'a Q prompt floats over the hero',
    );
    hold(run.g, 4.1);
    drawn = look(run.g, 'hint line');
    assert.ok(
      drawn.some((d) => /unhurt statues turn back to stone|未受伤的雕像变回石头/.test(d.text)),
      'the footer keeps teaching Q while statues can be stilled',
    );
    press(run.g, SET_KEY_CODE);
    hold(run.g, PETRIFY / 2);
    look(run.g, 'hardening');
    hold(run.g, 2.5);
    drawn = look(run.g, 'stone');
    assert.ok(!drawn.some((d) => d.text === 'Q' && d.y < 280), 'no Q prompt with the key down');
    assert.ok(drawn.some((d) => /the statues will wake|雕像会随之苏醒/.test(d.text)));
    const hall = open(1, { lang });
    walkTo(hall.g, hall.g.getState().key, { until: (s) => s.hasKey });
    hold(hall.g, 3);
    drawn = look(hall.g, 'hall, key in hand');
    assert.ok(drawn.some((d) => /Q: key|Q放钥匙/.test(d.text)));
    assert.ok(!drawn.some((d) => d.text === 'Q'), 'no statue prompt without statues');
    press(hall.g, SET_KEY_CODE);
    look(hall.g, 'hall, key down');
    const gate = open(5, { lang });
    botUntil(gate.g, (s) => s.hasKey && !s.enemies.length);
    const at = gate.g.getState().gates[0];
    walkTo(gate.g, centre([at.cx, at.cy]));
    hold(gate.g, 3);
    drawn = look(gate.g, 'gateway');
    assert.ok(!drawn.some((d) => /Q: key|Q放钥匙/.test(d.text)), 'no Q hint where it cannot work');
    press(gate.g, SET_KEY_CODE);
    look(gate.g, 'refusal');
    for (const chip of chips[lang]) assert.ok(shown.has(chip), `${lang}: HUD chip "${chip}"`);
  }
});

test('a keg blast shakes the screen a little, and never after the run has ended', () => {
  const { g } = open(21);
  let shook = 0;
  botUntil(g, (s) => {
    const { ctx, calls } = textCanvas();
    g.draw(ctx);
    const [x, y] = calls.translate[0] ?? [0, 0];
    shook = Math.max(shook, Math.abs(x), Math.abs(y));
    return s.blasts > 0 && s.shake === 0;
  });
  assert.ok(shook > 0 && shook <= 3, `shake of ${shook}px`);
  const lost = open(14);
  hold(lost.g, 90);
  assert.equal(lost.g.getState().phase, 'lost');
  const { ctx, calls } = textCanvas();
  lost.g.draw(ctx);
  assert.deepEqual(calls.translate, [], 'nothing is left shaking on the end screen');
});
