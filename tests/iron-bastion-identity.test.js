import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/iron-bastion.js';
import {
  BASE,
  FIELD_COUNT,
  LANES,
  MAX_SALVAGE,
  START_SALVAGE,
  THEMES,
  fieldOf,
} from '../src/games/iron-bastion-data.js';
import { SALVAGE_REACH, buildSite, siteProblem } from '../src/games/iron-bastion-engineer.js';
import { SHARED_SOUNDS, voiceProblems } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const HZ = 60;
const HZS = [30, 60, 120];
const OWN_CUES = ['diesel', 'salvage', 'build', 'refuse', 'crumble', 'ping'];
const HINT = { en: 'B / Build: brick here', zh: 'B／砌砖键：在此砌砖' };
const STOPPING = 350;
const SHELL_SPEED = 300;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function open(field = 1, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang }),
    store = { value: field };
  h.env.progress = {
    unlocked: () => store.value,
    unlock: (n) => (store.value = Math.max(store.value, n)),
  };
  const g = createGame(h.env);
  if (field > 1) g.update(1 / HZ, input([], ['Space']));
  return { g, h, store };
}
function run(g, seconds, held = [], pressed = []) {
  for (let n = 0; n < Math.round(seconds * HZ); n++)
    g.update(1 / HZ, input(held, n === 0 ? pressed : []));
  return g.getState();
}
const press = (g, code) => {
  g.update(1 / HZ, input([], [code]));
  return g.getState();
};
function drive(g, axis, target, tol = 2, limit = 8) {
  const keys = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
  for (let n = 0; n < limit * HZ; n++) {
    const p = g.getState().player,
      speed = Math.hypot(p.vx, p.vy),
      gap = target - p[axis],
      glide = (speed * speed) / (2 * STOPPING);
    if (Math.abs(gap) <= tol && speed < 1) return true;
    g.update(1 / HZ, input(Math.abs(gap) > glide + tol * 0.5 ? [keys[gap > 0 ? 1 : 0]] : []));
  }
  return false;
}
function face(g, key) {
  g.update(1 / HZ, input([key]));
  return run(g, 0.7);
}
function aimAt(g, x, y, limit = 4) {
  for (let n = 0; n < limit * HZ; n++) {
    const p = g.getState().player,
      want = Math.atan2(y - p.y, x - p.x),
      err = wrap(want - (p.turret + (p.turretOmega * Math.abs(p.turretOmega)) / 48));
    if (Math.abs(wrap(want - p.turret)) < 0.01 && Math.abs(p.turretOmega) < 0.05) return true;
    g.update(
      1 / HZ,
      input(['KeyX', ...(err > 0.004 ? ['ArrowRight'] : err < -0.004 ? ['ArrowLeft'] : [])]),
    );
  }
  return false;
}
function shoot(g, times) {
  for (let k = 0; k < times; k++) {
    const rounds = g.getState().player.rounds;
    for (let n = 0; n < 2 * HZ && g.getState().player.rounds === rounds; n++)
      g.update(1 / HZ, input(['KeyX', 'Space']));
    run(g, 0.5, ['KeyX']);
  }
}
function gunner(g, done, limit = 120) {
  for (let n = 0; n < limit * HZ; n++) {
    const s = g.getState();
    if (done(s)) return true;
    const p = s.player,
      held = ['KeyX'],
      e = s.transition > 0 || s.clearing ? null : s.enemies.toSorted((a, b) => b.y - a.y)[0];
    if (e) {
      const flight = Math.hypot(e.x - p.x, e.y - p.y) / SHELL_SPEED,
        aim = Math.atan2(e.y + e.vy * flight - p.y, e.x + e.vx * flight - p.x),
        err = wrap(aim - (p.turret + (p.turretOmega * Math.abs(p.turretOmega)) / 48));
      if (err > 0.02) held.push('ArrowRight');
      else if (err < -0.02) held.push('ArrowLeft');
      if (
        Math.abs(wrap(aim - p.turret)) < 0.04 &&
        p.charge >= 1 &&
        !s.bullets.some((b) => b.owner === 'player')
      )
        held.push('Space');
    }
    g.update(1 / HZ, input(held));
  }
  return false;
}
const since = (h, mark) => h.sounds.slice(mark);
const count = (list, name) => list.filter((n) => n === name).length;
const built = (s) => s.tiles.filter((t) => t.built);
const bricks = (s) => s.tiles.filter((t) => !t.steel);
const core = (s) => {
  const { toast, status, ...rest } = s;
  return JSON.stringify(rest);
};
const allFinite = (v) =>
  typeof v === 'number'
    ? Number.isFinite(v)
    : v !== null && typeof v === 'object'
      ? Object.values(v).every(allFinite)
      : true;

function recorder() {
  const fills = [],
    texts = [],
    shifts = [],
    props = { font: '', textAlign: 'left', fillStyle: '' };
  const ctx = new Proxy(props, {
    get(target, key) {
      if (key === 'fillRect')
        return (x, y, w, h) => fills.push({ color: target.fillStyle, x, y, w, h });
      if (key === 'fillText') return (text, x, y) => texts.push({ text: String(text), x, y });
      if (key === 'translate') return (x, y) => shifts.push([x, y]);
      if (key === 'measureText') return (t) => ({ width: String(t).length * 7 });
      return key in target ? target[key] : () => {};
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx, fills, texts, shifts };
}
function frame(g) {
  const r = recorder();
  g.draw(r.ctx);
  return r;
}
const painted = (g, color) => frame(g).fills.some((f) => f.color === color);
function paintedWithin(g, seconds, color) {
  for (let n = 0; n < Math.round(seconds * HZ); n++) {
    if (painted(g, color)) return true;
    g.update(1 / HZ, input());
  }
  return false;
}

function breakThreeBricks(g) {
  for (const [x, y] of [
    [214, 295],
    [215, 267],
    [239, 267],
  ]) {
    assert.ok(aimAt(g, x, y), `turret settles on ${x},${y}`);
    shoot(g, 2);
  }
}
function collectUntilFull(g) {
  assert.ok(drive(g, 'x', 200));
  assert.ok(drive(g, 'y', 266));
  assert.ok(drive(g, 'x', 222));
}

test('identity: the signature and the voice are declared and well formed', () => {
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 0.7);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `cue ${cue} is declared`);
    assert.equal(Object.hasOwn(SHARED_SOUNDS, cue), false, `${cue} is a cue of its own`);
  }
  assert.ok(Object.keys(meta.audio.cues).length <= 12);
  const { name, description } = meta.signature;
  assert.equal(name.en, 'Field engineering');
  assert.equal(name.zh, '战地工程');
  assert.ok(description.en.length >= 60 && description.en.length <= 140, description.en.length);
  assert.notEqual(description.en, description.zh);
  assert.match(description.en, /start with one brick/);
  assert.match(description.en, /rubble/);
  assert.match(description.en, /three at most/);
  assert.match(description.en, /press B to spend one/);
  assert.match(description.zh, /瓦砾/);
  assert.match(description.zh, /按B/);
  assert.match(description.zh, /最多携带三块/);
  assert.ok(meta.keys.some((k) => k.keys === 'B' && k.label.en && k.label.zh));
  const button = meta.touchControls.find((c) => c.code === 'KeyB');
  assert.deepEqual(button.label, { en: 'Build', zh: '砌砖' });
  assert.equal(button.side, 'right');
  for (const c of meta.touchControls) {
    assert.match(c.code, /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter)$/);
    assert.ok(!['Escape', 'KeyP', 'KeyR'].includes(c.code));
  }
  assert.match(meta.description.en, /salvage bricks/);
  assert.match(meta.description.zh, /回收砖块/);
  assert.equal(MAX_SALVAGE, 3);
  assert.equal(START_SALVAGE, 1);
});

test('identity: B lays the starting brick on the free tile ahead of the hull, by key and by the touch code', () => {
  const touch = meta.touchControls.find((c) => c.label.en === 'Build').code;
  for (const code of ['KeyB', touch]) {
    const { g, h } = open(1),
      before = g.getState(),
      site = buildSite(before);
    assert.equal(before.salvage, START_SALVAGE);
    assert.equal(before.bricksLaid, 0);
    assert.deepEqual([site.x, site.y, site.w, site.h], [156, 244, 22, 22]);
    assert.equal(siteProblem(before, site), null);
    assert.match(before.status.en, /1\/3 bricks/);
    assert.match(before.status.zh, /砖块 1\/3/);
    const after = press(g, code),
      brick = built(after)[0];
    assert.equal(after.tiles.length, before.tiles.length + 1);
    assert.deepEqual(
      { x: brick.x, y: brick.y, w: brick.w, h: brick.h, hp: brick.hp, steel: brick.steel },
      { x: 156, y: 244, w: 22, h: 22, hp: 2, steel: false },
    );
    assert.equal(after.salvage, 0);
    assert.equal(after.bricksLaid, 1);
    assert.deepEqual(h.sounds, ['build']);
    assert.match(after.toast.en, /Brick laid: none left/);
    assert.match(after.status.en, /0\/3 bricks/);
    const p = after.player;
    assert.ok(Math.hypot(p.x - before.player.x, p.y - before.player.y) < 0.5, 'the hull is free');
  }
  const { g, h } = open(1);
  run(g, 1, ['KeyB']);
  assert.equal(g.getState().bricksLaid, 0, 'a held key that was never pressed builds nothing');
  assert.equal(g.getState().salvage, START_SALVAGE);
  assert.deepEqual(h.sounds, []);
});

test('identity: a laid brick is real brick: two hits break it, it scores nothing and its rubble is salvaged back', () => {
  const { g, h } = open(1);
  const authored = bricks(g.getState()).length,
    ammo = g.getState().player.rounds;
  for (let lap = 1; lap <= 3; lap++) {
    const laid = press(g, 'KeyB');
    assert.equal(laid.salvage, 0);
    assert.equal(bricks(laid).length, authored + 1);
    shoot(g, 1);
    assert.equal(built(g.getState())[0].hp, 1, 'one hit cracks it');
    const mark = h.sounds.length;
    shoot(g, 1);
    const broken = g.getState();
    assert.equal(built(broken).length, 0, 'the second hit breaks it');
    assert.equal(count(since(h, mark), 'crumble'), 1);
    assert.equal(broken.rubble.length, 1);
    assert.equal(broken.salvage, 0, 'rubble is not collected from where the tank stands');
    assert.equal(broken.score, 0, 'a brick the tank laid itself scores nothing');
    assert.equal(broken.player.rounds, ammo - lap * 2, 'breaking it cost two rounds');
    const site = { x: broken.rubble[0].x + 11, y: broken.rubble[0].y + 11 };
    assert.ok(Math.hypot(site.x - broken.player.x, site.y - broken.player.y) > SALVAGE_REACH);
    assert.ok(drive(g, 'y', site.y + 12));
    const back = g.getState();
    assert.equal(back.salvage, 1);
    assert.equal(back.rubble.length, 0);
    assert.equal(count(since(h, mark), 'salvage'), 1);
    assert.match(back.toast.en, /Brick salvaged: 1\/3/);
    assert.equal(bricks(back).length + back.salvage, authored + 1, 'bricks are conserved');
  }
  assert.equal(g.getState().bricksLaid, 3);
  assert.equal(g.getState().score, 0, 'laying, breaking and salvaging is not a score loop');
});

test('identity: salvage is capped at three and rubble waits on the ground while the store is full', () => {
  const { g, h } = open(1);
  breakThreeBricks(g);
  let s = g.getState();
  assert.equal(s.rubble.length, 3);
  assert.equal(s.salvage, 1);
  assert.equal(s.rubbleSeen, true);
  assert.equal(s.score, 30, 'authored brick still scores when the tank breaks it');
  collectUntilFull(g);
  s = g.getState();
  assert.equal(s.salvage, MAX_SALVAGE);
  assert.equal(s.rubble.length, 1, 'the third pile stays');
  const pile = s.rubble[0];
  assert.ok(
    Math.hypot(pile.x + 11 - s.player.x, pile.y + 11 - s.player.y) <= SALVAGE_REACH,
    'although the tank is standing on it',
  );
  assert.equal(count(h.sounds, 'salvage'), 2);
  run(g, 1);
  assert.equal(g.getState().salvage, MAX_SALVAGE);
  assert.equal(g.getState().rubble.length, 1);
  face(g, 'ArrowUp');
  const mark = h.sounds.length;
  s = press(g, 'KeyB');
  assert.equal(built(s).length, 1);
  assert.equal(
    s.salvage,
    MAX_SALVAGE,
    'spending one makes room, and the pile underfoot refills it',
  );
  assert.equal(s.rubble.length, 0);
  assert.deepEqual(since(h, mark), ['build', 'salvage']);
});

test('identity: refusals cost nothing: no bricks, cover, the beacon, the arrival road and a live shell', () => {
  const refused = (g, h, pattern, zhPattern) => {
    const before = g.getState(),
      mark = h.sounds.length,
      after = press(g, 'KeyB');
    assert.deepEqual(since(h, mark), ['refuse']);
    assert.match(after.toast.en, pattern);
    assert.match(after.toast.zh, zhPattern);
    assert.equal(after.salvage, before.salvage);
    assert.equal(after.bricksLaid, before.bricksLaid);
    assert.equal(after.tiles.length, before.tiles.length);
    assert.equal(after.score, before.score);
    return after;
  };
  const cover = open(1);
  assert.ok(drive(cover.g, 'x', 119));
  assert.ok(drive(cover.g, 'y', 220));
  let s = cover.g.getState();
  assert.equal(siteProblem(s, buildSite(s)), 'cover');
  assert.deepEqual([buildSite(s).x, buildSite(s).y], [108, 172]);
  assert.equal(
    frame(cover.g).texts.some((t) => t.text === HINT.en),
    false,
    'no prompt where it cannot work',
  );
  refused(cover.g, cover.h, /cover already stands/, /已有掩体/);
  assert.ok(paintedWithin(cover.g, 0.3, '#ff6a4a'), 'the refused tile is marked');
  run(cover.g, 1);
  assert.equal(painted(cover.g, '#ff6a4a'), false, 'and the mark fades');

  const beacon = open(1);
  assert.ok(drive(beacon.g, 'x', 188));
  s = beacon.g.getState();
  assert.equal(siteProblem(s, buildSite(s)), 'beacon');
  const site = buildSite(s);
  assert.ok(site.x < BASE.x + BASE.w && site.x + site.w > BASE.x);
  refused(beacon.g, beacon.h, /beacon stands on that tile/, /信标/);

  const road = open(1);
  assert.ok(drive(road.g, 'y', 104));
  s = road.g.getState();
  assert.equal(siteProblem(s, buildSite(s)), 'bounds');
  refused(road.g, road.h, /arrival road and walls stay clear/, /来袭道路/);
  face(road.g, 'ArrowLeft');
  assert.ok(drive(road.g, 'x', 24));
  s = road.g.getState();
  assert.ok(buildSite(s).col < 0);
  refused(road.g, road.h, /arrival road and walls stay clear/, /围墙/);

  const shell = open(1);
  shell.g.update(1 / HZ, input(['Space']));
  s = shell.g.getState();
  assert.equal(s.bullets.length, 1);
  assert.equal(siteProblem(s, buildSite(s)), 'shell');
  refused(shell.g, shell.h, /live shell is crossing/, /炮弹/);
  run(shell.g, 1.5);
  assert.equal(press(shell.g, 'KeyB').bricksLaid, 1, 'once the shell has gone the brick is laid');

  const empty = shell;
  s = refused(empty.g, empty.h, /No bricks: drive over glinting rubble/, /没有砖块/);
  const again = refused(empty.g, empty.h, /No bricks/, /没有砖块/);
  assert.equal(core(again).length > 0 && again.salvage, 0);
  assert.equal(count(empty.h.sounds, 'build'), 1);
});

function gatehouse(plan) {
  const { g, h } = open(2, { seed: 3 });
  assert.ok(drive(g, 'x', 160));
  assert.ok(drive(g, 'y', 207));
  face(g, plan === 'aside' ? 'ArrowLeft' : 'ArrowRight');
  const site = buildSite(g.getState());
  if (plan !== 'none') press(g, 'KeyB');
  const laid = g.getState();
  for (let n = 0; n < 16 * HZ && g.getState().time < 16; n++) g.update(1 / HZ, input());
  const mid = g.getState();
  for (let n = 0; n < 60 * HZ && g.getState().phase === 'playing'; n++) g.update(1 / HZ, input());
  return { site, laid, mid, end: g.getState(), h };
}
test('identity: a brick in the gunner’s line of fire saves the beacon’s screen; one laid aside or kept does not', () => {
  const none = gatehouse('none'),
    line = gatehouse('line'),
    aside = gatehouse('aside'),
    screen = (s) => s.tiles.filter((t) => !t.built && t.y >= 250).length;
  assert.deepEqual([line.site.x, line.site.y], [180, 196]);
  assert.deepEqual([aside.site.x, aside.site.y], [108, 196]);
  assert.equal(line.laid.salvage, 0, 'the brick is spent');
  assert.equal(none.laid.salvage, 1);
  assert.equal(screen(none.mid), 4, 'unshielded, the gunner breaks a screen brick by 16 s');
  assert.equal(screen(line.mid), 5, 'shielded, the screen is whole');
  assert.equal(built(line.mid).length, 0, 'because the laid brick took both shells');
  assert.equal(line.mid.rubble.length, 1, 'and left rubble to win back');
  assert.equal(screen(aside.mid), 4, 'a brick laid out of the line shields nothing');
  for (const r of [none, line, aside]) {
    assert.equal(r.end.phase, 'lost');
    assert.equal(r.h.ends.length, 1);
  }
  assert.equal(none.end.baseHealth, 4);
  assert.equal(aside.end.baseHealth, 4);
  assert.equal(line.end.baseHealth, 5, 'the beacon itself is never reached');
});

function ricochetYard(build) {
  const { g, h } = open(25, { seed: 2 });
  assert.ok(drive(g, 'x', 172));
  assert.ok(drive(g, 'y', 183));
  assert.ok(drive(g, 'x', 215));
  assert.ok(drive(g, 'x', 200));
  const s = g.getState(),
    site = buildSite(s),
    plate = s.tiles.find((t) => t.plate && t.x === 132 && t.y === 172);
  assert.ok(plate, 'field 25 has a plate left of the tank');
  assert.deepEqual([site.x, site.y], [156, 172], 'the free tile ahead touches the plate face');
  if (build) press(g, 'KeyB');
  const mark = h.sounds.length,
    lives = g.getState().lives;
  g.update(1 / HZ, input(['Space']));
  let bounces = 0;
  for (let n = 0; n < 30; n++) {
    g.update(1 / HZ, input());
    for (const b of g.getState().bullets) bounces = Math.max(bounces, b.bounces ?? 0);
  }
  return { g, h, lives, bounces, sounds: since(h, mark), end: g.getState() };
}
test('identity: on Ricochet Yard a laid brick masks a plate, so the rebound never comes back', () => {
  const bare = ricochetYard(false),
    masked = ricochetYard(true);
  assert.equal(bare.bounces, 1, 'the shell bounces off the plate');
  assert.equal(count(bare.sounds, 'ping'), 1);
  assert.equal(bare.end.lives, bare.lives - 1, 'and strikes the tank that fired it');
  assert.equal(masked.bounces, 0, 'the brick stops the shell short of the plate');
  assert.equal(count(masked.sounds, 'ping'), 0);
  assert.equal(masked.end.lives, masked.lives);
  assert.equal(built(masked.end)[0].hp, 1, 'at the price of one of its two hits');
  assert.equal(masked.end.salvage, 0);
  assert.ok(drive(bare.g, 'x', 181));
  const s = bare.g.getState();
  assert.equal(siteProblem(s, buildSite(s)), 'cover');
  assert.equal(
    s.tiles.some((t) => t.plate && t.x === buildSite(s).x),
    true,
  );
  const mark = bare.h.sounds.length,
    after = press(bare.g, 'KeyB');
  assert.ok(since(bare.h, mark).includes('refuse'), 'a plate cannot be built on');
  assert.equal(after.salvage, 1);
  assert.equal(after.tiles.filter((t) => t.plate).length, s.tiles.filter((t) => t.plate).length);
});

test('identity: salvage carries to the next field; laid bricks, rubble and cease-fire building do not', () => {
  const { g, h, store } = open(1);
  breakThreeBricks(g);
  collectUntilFull(g);
  face(g, 'ArrowUp');
  press(g, 'KeyB');
  face(g, 'ArrowLeft');
  let s = press(g, 'KeyB');
  assert.equal(s.salvage, 2);
  assert.equal(s.bricksLaid, 2);
  assert.equal(built(s).length, 2);
  assert.ok(gunner(g, (t) => t.transition > 0 || t.phase !== 'playing'));
  s = g.getState();
  assert.equal(s.phase, 'playing');
  assert.ok(s.transition > 0, 'field 1 is cleared');
  assert.equal(built(s).length, 1, 'one laid brick is still standing');
  assert.equal(s.rubble.length, 1, 'and the other lies in rubble');
  assert.equal(s.salvage, 2);
  const mark = h.sounds.length,
    during = press(g, 'KeyB');
  assert.deepEqual(since(h, mark), ['refuse']);
  assert.match(during.toast.en, /Cease fire/);
  assert.match(during.toast.zh, /停火/);
  assert.equal(during.salvage, 2);
  assert.equal(built(during).length, 1);
  assert.equal(
    frame(g).fills.some((f) => f.color === '#e9dc9a' && f.w === 6 && f.h === 2 && f.y >= 44),
    false,
    'no build marker during the cease-fire',
  );
  assert.ok(drive(g, 'y', during.rubble[0].y + 23));
  s = g.getState();
  assert.ok(s.transition > 0, 'still in the cease-fire');
  assert.equal(s.salvage, MAX_SALVAGE, 'rubble can be gathered while the guns are silent');
  assert.equal(s.rubble.length, 0);
  assert.deepEqual(since(h, mark), ['refuse', 'salvage']);
  s = run(g, 2.2);
  assert.equal(s.field, 2);
  assert.equal(store.value, 2);
  assert.equal(s.salvage, MAX_SALVAGE, 'the salvaged bricks ride along');
  assert.equal(s.bricksLaid, 2);
  assert.equal(built(s).length, 0, 'laid bricks stay behind');
  assert.equal(s.rubble.length, 0);
  assert.deepEqual(
    [...s.tiles, ...s.constructionSkipped].map((t) => t.id).sort(),
    fieldOf(2)
      .tiles.map((t) => t.id)
      .sort(),
  );
  const fresh = createGame(harness().env).getState();
  assert.equal(fresh.salvage, START_SALVAGE, 'a retry starts with the single issued brick');
  assert.equal(fresh.bricksLaid, 0);
  assert.equal(fresh.rubbleSeen, false);
  assert.equal(fresh.rubble.length, 0);
  const chosen = open(25).g.getState();
  assert.equal(chosen.field, 25);
  assert.equal(chosen.salvage, START_SALVAGE);
  const menu = open(7).h;
  const waiting = createGame(menu.env);
  waiting.update(1 / HZ, input(['KeyB'], ['KeyB']));
  assert.ok(waiting.getState().menu, 'B does nothing in the level select');
  assert.deepEqual(menu.sounds, []);
});

test('identity: a tank that never builds plays the old game, and only gathers salvage', () => {
  const { g, h } = open(1, { seed: 5 });
  breakThreeBricks(g);
  collectUntilFull(g);
  assert.ok(gunner(g, (s) => s.field === 2 && s.time > 40));
  const s = g.getState();
  assert.equal(s.field, 2);
  assert.equal(s.score, 1040);
  assert.equal(s.lives, 4);
  assert.equal(s.baseHealth, 5);
  assert.equal(s.kits, 3);
  assert.equal(s.defeated, 5);
  assert.equal(s.player.rounds, 29);
  assert.ok(Math.abs(s.time - 40) < 1e-6);
  assert.ok(Math.abs(s.player.x - 222.55473403353014) < 1e-6, s.player.x);
  assert.ok(Math.abs(s.player.y - 264.7260205474243) < 1e-6, s.player.y);
  assert.ok(Math.abs(s.player.turret - -2.1323778784310603) < 1e-6, s.player.turret);
  assert.equal(s.tiles.map((t) => t.hp ?? 's').join(''), '2222212222');
  assert.equal(s.enemies.length, 0);
  assert.equal(s.bricksLaid, 0);
  assert.equal(built(s).length, 0);
  assert.equal(s.salvage, MAX_SALVAGE);
  assert.equal(count(h.sounds, 'build') + count(h.sounds, 'refuse'), 0);
  assert.equal(h.ends.length, 0);
});

function scripted(field, seed, hz) {
  const { g, h } = open(field, { seed }),
    step = hz / 30,
    snaps = [];
  const script = (k) => [
    k >= 10 && k < 40
      ? ['Space']
      : k >= 45 && k < 76
        ? ['ArrowUp']
        : k >= 85 && k < 100
          ? ['ArrowRight']
          : k >= 110 && k < 140
            ? ['KeyX', 'ArrowLeft', 'Space']
            : k >= 160 && k < 185
              ? ['ArrowDown']
              : [],
    [3, 80, 105, 150, 190].includes(k) ? ['KeyB'] : k === 120 ? ['KeyH'] : [],
  ];
  for (let n = 0; n < hz * 8; n++) {
    const k = Math.floor(n / step),
      [held, pressed] = script(k);
    g.update(1 / hz, input(held, n % step === 0 ? pressed : []));
    if ((n + 1) % (hz * 2) === 0) snaps.push(JSON.stringify(g.getState()));
  }
  return { snaps, sounds: h.sounds, end: g.getState() };
}
test('identity: 30, 60 and 120 Hz agree exactly while bricks are laid, broken, salvaged and refused', () => {
  for (const [field, seed] of [
    [1, 3],
    [25, 2],
    [FIELD_COUNT, 7],
  ]) {
    const runs = HZS.map((hz) => scripted(field, seed, hz));
    assert.equal(runs[0].snaps.length, 4);
    runs[0].snaps.forEach((snap, i) => {
      assert.equal(runs[1].snaps[i], snap, `field ${field} 60 Hz checkpoint ${i}`);
      assert.equal(runs[2].snaps[i], snap, `field ${field} 120 Hz checkpoint ${i}`);
    });
    assert.deepEqual(runs[1].sounds, runs[0].sounds);
    assert.deepEqual(runs[2].sounds, runs[0].sounds);
    assert.ok(runs[0].end.bricksLaid >= 2, `field ${field}: the script laid bricks`);
  }
  const first = scripted(1, 3, 30);
  for (const cue of ['build', 'crumble', 'salvage', 'refuse'])
    assert.ok(first.sounds.includes(cue), `the field 1 script reaches ${cue}`);
});

test('identity: every cue of its own is played by something a player can do', () => {
  const heard = new Set();
  const loop = open(1);
  press(loop.g, 'KeyB');
  press(loop.g, 'KeyB');
  shoot(loop.g, 2);
  drive(loop.g, 'y', 270);
  for (const name of loop.h.sounds) heard.add(name);
  for (const name of ricochetYard(false).sounds) heard.add(name);
  const arrival = open(2);
  run(arrival.g, 7);
  assert.ok(arrival.g.getState().enemies.length > 0);
  for (const name of arrival.h.sounds) heard.add(name);
  for (const cue of OWN_CUES) assert.ok(heard.has(cue), `${cue} was played`);
  const known = new Set([...Object.keys(SHARED_SOUNDS), ...Object.keys(meta.audio.cues)]);
  for (const name of heard) assert.ok(known.has(name), `${name} is shared or declared`);
});

test('identity: the opening frame teaches B, the prompt steps aside once used and rubble is announced once', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = open(1, { lang }),
      first = frame(g),
      hint = first.texts.find((t) => t.text === HINT[lang]);
    assert.ok(hint, `${lang}: the prompt is on the first frame`);
    assert.ok(hint.y >= 46 && hint.y < 244 && Math.abs(hint.x - 167) < 1, 'above the tile ahead');
    assert.ok(first.texts.some((t) => t.text === (lang === 'en' ? 'BRICKS' : '砖块') && t.y < 44));
    const pips = (r) => r.fills.filter((f) => f.color === '#c8643c' && f.y === 18).length;
    assert.equal(pips(first), START_SALVAGE);
    assert.ok(
      first.fills.some((f) => f.color === '#e9dc9a' && f.x === 156 && f.y === 244),
      'the tile ahead is marked',
    );
    run(g, 4.2);
    const key = lang === 'en' ? /B: lay brick/ : /B砌砖/;
    assert.ok(
      frame(g).texts.some((t) => t.y === 31 && key.test(t.text)),
      'the notice names B',
    );
    press(g, 'KeyB');
    const used = frame(g);
    assert.equal(
      used.texts.some((t) => t.text === HINT[lang]),
      false,
    );
    assert.equal(pips(used), 0);
    run(g, 2.2);
    assert.equal(
      frame(g).texts.some((t) => t.y === 31 && key.test(t.text)),
      false,
      'with no bricks the notice does not offer B',
    );
    shoot(g, 2);
    const fallen = g.getState();
    assert.equal(fallen.rubbleSeen, true);
    assert.match(fallen.toast.en, /Rubble glints: drive over it/);
    assert.match(fallen.toast.zh, /瓦砾在闪光/);
    drive(g, 'y', 270);
    assert.equal(pips(frame(g)), 1);
    assert.equal(
      frame(g).texts.some((t) => t.text === HINT[lang]),
      false,
      'the prompt is not repeated',
    );
    run(g, 2.2);
    assert.ok(frame(g).texts.some((t) => t.y === 31 && key.test(t.text)));
    press(g, 'KeyB');
    shoot(g, 2);
    assert.doesNotMatch(g.getState().toast.en, /Rubble glints/, 'the rubble lesson is given once');
    const patient = open(1, { lang }).g;
    run(patient, 15.2);
    const later = frame(patient);
    assert.equal(
      later.texts.some((t) => t.text === HINT[lang]),
      false,
      'the prompt leaves the field after a quarter of a minute',
    );
    assert.ok(
      later.fills.some((f) => f.color === '#e9dc9a' && f.x === 156 && f.y === 244),
      'while the tile ahead stays marked',
    );
    assert.equal(patient.getState().salvage, START_SALVAGE);
  }
});

test('identity: the yard is olive and rust with tread marks, glints, a rising brick, dust and a bounded shake', () => {
  const { g } = open(1),
    first = frame(g),
    colors = new Set(first.fills.map((f) => f.color));
  assert.equal(first.fills[0].color, '#1e2015');
  assert.ok(colors.has('#1b1d12') && colors.has('#8a4a2a') && colors.has('#77714a'));
  for (const old of ['#192b30', '#14292f', '#87917d', '#83c9a6'])
    assert.equal(colors.has(old), false, `${old} of the old template is gone`);
  assert.deepEqual(first.shifts, [[0, 0]]);
  const treads = (r) => r.fills.filter((f) => /^#14150c(99|5c|2e)$/.test(f.color) && f.w === 3);
  assert.equal(treads(first).length, 0);
  press(g, 'KeyB');
  const rising = frame(g);
  assert.ok(
    rising.fills.some((f) => f.color === '#fff3c4' && f.x === 156 && f.w === 22 && f.h === 1),
    'the new brick rises course by course',
  );
  assert.ok(
    rising.fills.some((f) => f.color === '#d08a5ccc'),
    'in a puff of dust',
  );
  run(g, 1);
  assert.equal(
    frame(g).fills.some((f) => f.color === '#fff3c4' && f.x === 156 && f.w === 22 && f.h === 1),
    false,
  );
  shoot(g, 1);
  g.update(1 / HZ, input(['KeyX', 'Space']));
  assert.ok(paintedWithin(g, 0.6, '#d08a5ccc'), 'brick dust on a hit');
  run(g, 0.6);
  assert.equal(g.getState().rubble.length, 1);
  assert.ok(paintedWithin(g, 1.2, '#fff6c8'), 'salvageable rubble glints');
  drive(g, 'y', 250);
  assert.ok(treads(frame(g)).length >= 8, 'the hull leaves tread marks');
  assert.equal(paintedWithin(g, 1.2, '#fff6c8'), false, 'no rubble, no glint');
  run(g, 9);
  assert.equal(treads(frame(g)).length, 0, 'which fade away');

  const full = open(1);
  breakThreeBricks(full.g);
  collectUntilFull(full.g);
  assert.equal(full.g.getState().rubble.length, 1);
  assert.equal(
    paintedWithin(full.g, 1.2, '#fff6c8'),
    false,
    'rubble a full store cannot take is dull',
  );

  const yard = ricochetYard(false);
  let shaken = 0;
  for (let n = 0; n < 20; n++) {
    const [[x, y]] = frame(yard.g).shifts;
    assert.ok(Math.abs(x) <= 2 && Math.abs(y) <= 2);
    if (x || y) shaken++;
    yard.g.update(1 / HZ, input());
  }
  const calm = ricochetYard(false);
  run(calm.g, 1);
  assert.deepEqual(frame(calm.g).shifts, [[0, 0]], 'the shake dies away');
  for (let n = 0; n < 6 * HZ && yard.g.getState().phase === 'playing'; n++)
    yard.g.update(1 / HZ, input(['Space']));
  assert.equal(yard.g.getState().phase, 'lost', 'four rebounds wreck the tank');
  assert.equal(yard.h.ends.length, 1);
  for (let n = 0; n < 5; n++) {
    yard.g.update(1 / HZ, input());
    assert.deepEqual(frame(yard.g).shifts, [[0, 0]], 'nothing shakes once the run has ended');
  }
  assert.ok(shaken > 0, 'a hit on the tank shakes the yard');

  assert.equal(new Set(THEMES.map((t) => t.floor.join())).size, THEMES.length);
  assert.equal(new Set(THEMES.map((t) => t.road)).size, THEMES.length);
  const grounds = THEMES.map((_, theme) => {
    for (let n = 1; n <= FIELD_COUNT; n++) if (fieldOf(n).theme === theme) return n;
    return 0;
  });
  assert.ok(
    grounds.every((n) => n > 0),
    'every ground theme is used by a field',
  );
  for (const lang of ['en', 'zh'])
    for (const field of [...grounds, 25, FIELD_COUNT]) {
      const { g: game } = open(field, { lang });
      game.draw(mockContext());
      press(game, 'KeyB');
      run(game, 0.1, ['ArrowUp', 'Space']);
      game.draw(mockContext());
      press(game, 'KeyB');
      game.draw(mockContext());
      const seen = frame(game);
      assert.ok(seen.fills.length > 200);
      assert.ok(seen.texts.every((t) => t.x >= 0 && t.x <= 480));
    }
});

test('identity: long seeded play that builds stays finite, bounded, conserves bricks and ends at most once', () => {
  const codes = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyX'];
  for (const [field, seed] of [
    [1, 11],
    [12, 12],
    [25, 13],
    [FIELD_COUNT, 14],
  ]) {
    const { g, h } = open(field, { seed, lang: seed % 2 ? 'en' : 'zh' }),
      random = seeded(seed * 77),
      authored = fieldOf(field).tiles.filter((t) => !t.steel).length;
    let held = [],
      laid = 0;
    for (let n = 0; n < 90 * HZ; n++) {
      if (n % 30 === 0) {
        held = [codes[Math.floor(random() * codes.length)]];
        if (random() < 0.6) held.push('Space');
      }
      const pressed = n % 20 === 0 ? ['KeyB'] : n % 240 === 1 ? ['KeyH'] : [];
      g.update(1 / HZ, input(held, pressed));
      if (n % 60 === 0) {
        const s = g.getState();
        assert.ok(allFinite(s));
        assert.ok(Number.isInteger(s.salvage) && s.salvage >= 0 && s.salvage <= MAX_SALVAGE);
        assert.ok(s.rubble.length <= 60 && s.particles.length <= 120 && s.bullets.length < 100);
        if (s.field === field)
          assert.ok(
            bricks(s).length + s.salvage <= authored + MAX_SALVAGE,
            `field ${field}: bricks are never minted`,
          );
        assert.ok(s.tiles.length <= fieldOf(s.field).tiles.length + MAX_SALVAGE);
        laid = s.bricksLaid;
        g.draw(mockContext());
      }
    }
    assert.ok(laid >= 1, `field ${field}: the run laid ${laid} bricks`);
    assert.ok(h.ends.length <= 1);
    const end = g.getState();
    if (end.phase !== 'playing') {
      assert.equal(h.ends.length, 1);
      const frozen = JSON.stringify(end);
      for (let n = 0; n < 30; n++) g.update(1 / HZ, input(['Space', 'ArrowUp'], ['KeyB']));
      assert.equal(JSON.stringify(g.getState()), frozen);
    }
  }
});

test('identity: blind play that mashes B while driving and firing still loses its fields', () => {
  const DIRECTIONS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  let wins = 0,
    runs = 0,
    laid = 0;
  for (const field of [3, 9, 25])
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { g } = open(field, { seed }),
        random = seeded(seed * 7919 + 13);
      let held = [],
        state = g.getState();
      for (let n = 0; n < 100 * HZ; n++) {
        if (n % 20 === 0) held = [...DIRECTIONS, 'Space', 'KeyX'].filter(() => random() < 0.4);
        g.update(1 / HZ, input(held, random() < 0.05 ? ['KeyB'] : []));
        if (n % 10 === 0) {
          state = g.getState();
          if (state.phase !== 'playing' || state.field !== field) break;
        }
      }
      state = g.getState();
      wins += state.phase === 'won' || state.field > field ? 1 : 0;
      laid += state.bricksLaid;
      runs++;
    }
  assert.equal(runs, 18);
  assert.ok(laid >= runs, 'the mashing really lays bricks');
  assert.ok(wins / runs <= 0.25, `${wins}/${runs}`);
});

const GRID = { pitch: 12, x0: 20, y0: 56, cols: 37, rows: 21 };
const BLIND_MAX_WIN_RATE = 0.25;
const IDLE_LIMIT = 10;
const gridX = (n) => GRID.x0 + (n % GRID.cols) * GRID.pitch;
const gridY = (n) => GRID.y0 + Math.floor(n / GRID.cols) * GRID.pitch;
const reaches = (x, y, r, t) => {
  const px = Math.max(t.x, Math.min(x, t.x + t.w)),
    py = Math.max(t.y, Math.min(y, t.y + t.h));
  return (x - px) ** 2 + (y - py) ** 2 <= r * r;
};
const roadNodes = (tiles) =>
  Array.from({ length: GRID.cols * GRID.rows }, (_, n) =>
    [BASE, ...tiles].every((t) => !reaches(gridX(n), gridY(n), 12, t)),
  );
function nodeNear(free, x, y) {
  let best = -1,
    d = Infinity;
  for (let n = 0; n < free.length; n++) {
    const v = (gridX(n) - x) ** 2 + (gridY(n) - y) ** 2;
    if (free[n] && v < d) {
      d = v;
      best = n;
    }
  }
  return best;
}
function spread(free, from) {
  const steps = new Map([[from, 0]]),
    queue = [from];
  for (let k = 0; k < queue.length; k++) {
    const n = queue[k],
      x = n % GRID.cols,
      y = Math.floor(n / GRID.cols);
    for (const [ox, oy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const xx = x + ox,
        yy = y + oy,
        next = yy * GRID.cols + xx;
      if (xx < 0 || xx >= GRID.cols || yy < 0 || yy >= GRID.rows) continue;
      if (free[next] && !steps.has(next)) {
        steps.set(next, steps.get(n) + 1);
        queue.push(next);
      }
    }
  }
  return steps;
}
function closer(steps, n) {
  const x = n % GRID.cols;
  let next = n,
    best = steps.get(n) ?? Infinity;
  for (const m of [n - 1, n + 1, n - GRID.cols, n + GRID.cols])
    if (Math.abs((m % GRID.cols) - x) <= 1 && (steps.get(m) ?? Infinity) < best) {
      best = steps.get(m);
      next = m;
    }
  return next;
}
function cellToSeal(s) {
  const free = roadNodes(s.tiles),
    goal = nodeNear(free, 240, 238),
    steps = spread(free, goal),
    threat = s.enemies.toSorted((a, b) => b.y - a.y)[0] ?? s.pendingSpawn ?? { x: LANES[2], y: 60 },
    from = nodeNear(free, threat.x, threat.y);
  if (!steps.has(from)) return null;
  const cells = new Map();
  for (let node = from, hop = 0; hop < 200 && node !== goal; hop++) {
    const col = Math.floor((gridX(node) - 12) / 24),
      row = Math.floor((gridY(node) - 100) / 24);
    cells.set(`${col},${row}`, { col, row, x: 12 + 24 * col, y: 100 + 24 * row, w: 22, h: 22 });
    node = closer(steps, node);
  }
  let best = null,
    bestScore = -Infinity;
  for (const cell of cells.values()) {
    if (siteProblem(s, cell) || reaches(s.player.x, s.player.y, 14, cell)) continue;
    if (Math.hypot(cell.x + 11 - threat.x, cell.y + 11 - threat.y) < 40) continue;
    const walled = roadNodes([...s.tiles, cell]),
      after = spread(walled, nodeNear(walled, 240, 238)).get(nodeNear(walled, threat.x, threat.y)),
      detour = after === undefined ? 1000 : after - steps.get(from),
      score = detour * 10 - Math.hypot(cell.x + 11 - s.player.x, cell.y + 11 - s.player.y) / 10;
    if (score > bestScore) {
      bestScore = score;
      best = cell;
    }
  }
  return best;
}
const SIDES = [
  [0, 25, 'ArrowUp', -Math.PI / 2],
  [0, -25, 'ArrowDown', Math.PI / 2],
  [-25, 0, 'ArrowRight', 0],
  [25, 0, 'ArrowLeft', Math.PI],
];
function standBeside(cell, free, reach) {
  let best = null;
  for (const [ox, oy, key, angle] of SIDES) {
    const x = cell.x + 11 + ox,
      y = cell.y + 11 + oy,
      node = nodeNear(free, x, y);
    if (node < 0 || !reach.has(node) || Math.hypot(gridX(node) - x, gridY(node) - y) > 9) continue;
    if (!best || reach.get(node) < best.cost) best = { node, key, angle, cost: reach.get(node) };
  }
  return best;
}
function steer(p, x, y) {
  const held = [];
  if (x - p.x > 3) held.push('ArrowRight');
  else if (x - p.x < -3) held.push('ArrowLeft');
  if (y - p.y > 3) held.push('ArrowDown');
  else if (y - p.y < -3) held.push('ArrowUp');
  return held;
}
function sealerPlan(s) {
  const free = roadNodes(s.tiles),
    reach = spread(free, nodeNear(free, s.player.x, s.player.y));
  if (s.salvage > 0) {
    const cell = cellToSeal(s),
      stand = cell && standBeside(cell, free, reach);
    if (stand) return { lay: true, ...stand, free, back: spread(free, stand.node) };
  }
  if (s.salvage >= MAX_SALVAGE) return null;
  const pile = s.rubble
    .map((r) => ({ x: r.x + 11, y: r.y + 11, node: nodeNear(free, r.x + 11, r.y + 11) }))
    .filter((c) => reach.has(c.node))
    .sort((a, b) => reach.get(a.node) - reach.get(b.node))[0];
  return pile ? { lay: false, ...pile, free, back: spread(free, pile.node) } : null;
}
function sealerRun(field, seed) {
  const { g, h } = open(field, { seed }),
    seen = new Map();
  let plan = null,
    idle = 0,
    breached = false,
    state = g.getState();
  for (let n = 0; n < 100 * HZ; n++) {
    state = g.getState();
    if (state.phase !== 'playing' || state.field !== field) break;
    for (const e of state.enemies) {
      const mark = seen.get(e.id) ?? { x: e.x, y: e.y, rounds: e.rounds, at: state.time };
      if (Math.hypot(e.x - mark.x, e.y - mark.y) > 3 || e.rounds !== mark.rounds)
        Object.assign(mark, { x: e.x, y: e.y, rounds: e.rounds, at: state.time });
      seen.set(e.id, mark);
      idle = Math.max(idle, state.time - mark.at);
      breached ||= Boolean(e.breach);
    }
    const p = state.player,
      held = [],
      pressed = [];
    if (n % 30 === 0 && state.transition === 0) plan = sealerPlan(state);
    if (plan) {
      const here = nodeNear(plan.free, p.x, p.y),
        next = here === plan.node ? here : closer(plan.back, here),
        arrived = Math.hypot(gridX(plan.node) - p.x, gridY(plan.node) - p.y) <= 4;
      if (!plan.lay)
        held.push(...(arrived ? steer(p, plan.x, plan.y) : steer(p, gridX(next), gridY(next))));
      else if (!arrived) held.push(...steer(p, gridX(next), gridY(next)));
      else if (Math.abs(wrap(p.angle - plan.angle)) > 0.12) {
        if (n % 12 === 0) held.push(plan.key);
      } else if (Math.hypot(p.vx, p.vy) < 2 && !siteProblem(state, buildSite(state))) {
        pressed.push('KeyB');
        plan = null;
      }
    }
    if (n % 240 === 120 && !pressed.length) held.push('Space');
    g.update(1 / HZ, input(held, pressed));
  }
  state = g.getState();
  return {
    won: state.phase === 'won' || state.field > field,
    idle,
    breached,
    laid: state.bricksLaid,
    ends: h.ends.length,
  };
}
test('identity: a greedy lane sealer on fields 1-34 never leaves a tank idle and never wins by walling', () => {
  const seeds = [1, 2];
  let laid = 0,
    breached = 0,
    wins = 0;
  for (let field = 1; field <= FIELD_COUNT; field++) {
    let fieldWins = 0;
    for (const seed of seeds) {
      const r = sealerRun(field, seed);
      assert.ok(
        r.idle < IDLE_LIMIT,
        `field ${field} seed ${seed}: a tank stood ${r.idle.toFixed(1)} s without moving or firing`,
      );
      assert.ok(r.laid >= 1, `field ${field} seed ${seed}: the sealer laid ${r.laid} bricks`);
      assert.ok(r.ends <= 1);
      laid += r.laid;
      breached += r.breached ? 1 : 0;
      fieldWins += r.won ? 1 : 0;
    }
    assert.ok(
      fieldWins / seeds.length <= BLIND_MAX_WIN_RATE,
      `the sealer won ${fieldWins}/${seeds.length} of field ${field}`,
    );
    wins += fieldWins;
  }
  assert.ok(laid >= FIELD_COUNT * seeds.length * 2, `bricks laid: ${laid}`);
  assert.ok(breached >= 3, `runs in which a sealed tank chose a brick to breach: ${breached}`);
  assert.equal(wins, 0, 'walls buy time; they do not clear a field');
});
