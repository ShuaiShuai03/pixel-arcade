import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, createClimbState, stepClimb, meta } from '../src/games/lantern-climber.js';
import {
  CHAIN_MAX,
  CHAIN_WINDOW,
  EMBER_LIGHT,
  EMBER_STEPS,
  HINTS,
  LIFE_BONUS,
  MEDALS,
  medalFor,
  LIGHT_DRAIN,
  RAIL_STEPS,
  SECTIONS,
  SHRINES,
  stepHint,
} from '../src/games/lantern-climber-layout.js';
import { harness, input, mockContext, seeded } from './harness.js';
test('lantern: zero and invalid time preserve the complete state without reading actions', () => {
  const h = harness(),
    g = createGame(h.env),
    before = structuredClone(g.getState());
  let reads = 0;
  const controls = {
    held() {
      reads++;
      return true;
    },
    pressed() {
      reads++;
      return true;
    },
    pointer: { clicked: false },
  };
  for (const dt of [0, -1, NaN, Infinity]) g.update(dt, controls);
  assert.deepEqual(g.getState(), before);
  assert.equal(reads, 0);
  assert.equal(h.sounds.length, 0);
  assert.equal(h.ends.length, 0);
});
test('lantern: horizontal control uses finite acceleration and opposing commands are neutral', () => {
  const g = createGame(harness().env),
    before = g.getState();
  g.update(1 / 120, input(['ArrowRight']));
  assert.ok(g.getState().player.vx > 0 && g.getState().player.vx < 40);
  const h = createGame(harness().env);
  h.update(1 / 120, input(['ArrowLeft', 'ArrowRight']));
  assert.equal(h.getState().player.vx, 0);
  assert.equal(h.getState().player.x, before.player.x);
});
test('lantern: releasing jump does not delete airborne momentum', () => {
  const a = createGame(harness().env),
    b = createGame(harness().env);
  a.update(1 / 120, input(['Space'], ['Space']));
  b.update(1 / 120, input(['Space'], ['Space']));
  for (let n = 0; n < 12; n++) {
    a.update(1 / 120, input(['Space']));
    b.update(1 / 120, input());
  }
  assert.ok(Math.abs(a.getState().player.vy - b.getState().player.vy) < 1e-7);
  assert.ok(Math.abs(a.getState().player.y - b.getState().player.y) < 1e-7);
});
test('lantern: stamina, light and relight/grip/climb controls are inspectable and bilingual', () => {
  const s = createGame(harness().env).getState();
  assert.ok(Number.isFinite(s.stamina) && s.stamina > 0);
  assert.ok(Number.isFinite(s.light) && s.light > 0);
  assert.ok(s.rails.length > 0);
  assert.equal(meta.name.zh, '提灯攀登');
  for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyZ', 'KeyX']) {
    const c = meta.touchControls.find((c) => c.code === code);
    assert.ok(c, code);
    assert.ok(c.label.en);
    assert.match(c.label.zh, /\p{Script=Han}/u);
  }
});
test('lantern: initial drawing and fresh restart preserve initial gameplay', () => {
  const g = createGame(harness({ lang: 'zh' }).env),
    before = structuredClone(g.getState());
  g.draw(mockContext());
  assert.deepEqual(g.getState(), before);
  g.update(1 / 120, input(['ArrowRight']));
  const fresh = createGame(harness().env).getState();
  assert.equal(fresh.lives, before.lives);
  assert.equal(fresh.score, 0);
  assert.equal(fresh.checkpoint, 0);
});

const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const JUMP_HEIGHT = (324 * 324) / (2 * 800);
// Precise legal-key pilot: jumps plain steps, grips the rail for every step too high to jump.
// With hunt set, it first hops straight up to catch any ember floating over its ledge. A racer
// rests only below rails, and only up to restTo Grip.
function routePilot({ hunt = false, restTo = 98, racer = false } = {}) {
  let last = 0,
    prevJump = false,
    hop = null;
  return (s) => {
    const p = s.player,
      held = [],
      pressed = [];
    if (s.respawn > 0) return input();
    if (p.ground !== null) last = p.ground;
    if (hop && p.ground !== null && s.jumpCount > hop.jumps) hop = null;
    const from = s.ledges[last],
      to = s.ledges[Math.min(18, last + 1)],
      cx = p.x + p.w / 2;
    let jump = false;
    if (p.ground !== null) {
      if (s.light < 75 && s.canRelight) pressed.push('KeyX');
      if (s.stamina < restTo && s.resting && (!racer || RAIL_STEPS.includes(last)))
        return input([], pressed);
      const ember = hunt && s.embers.find((e) => !e.taken && e.step + 1 === last);
      if (ember) {
        const off = ember.x - cx;
        if (Math.abs(off) > 4) held.push(off > 0 ? 'ArrowRight' : 'ArrowLeft');
        jump = Math.abs(off) <= 7 && s.resting;
        if (jump && !prevJump) {
          pressed.push('Space');
          hop = { ledge: last, x: ember.x, jumps: s.jumpCount };
        }
        prevJump = jump;
        return input(held, pressed);
      }
      const railStep = RAIL_STEPS.includes(last),
        goal = railStep ? s.rails[0].x : to.x + to.w / 2,
        dir = Math.sign(goal - (from.x + from.w / 2)) || 1,
        edge = dir > 0 ? p.x + p.w >= from.x + from.w - 4 : p.x <= from.x + 4;
      held.push(dir > 0 ? 'ArrowRight' : 'ArrowLeft');
      if (railStep) held.push('KeyZ');
      jump = edge;
    } else if (RAIL_STEPS.includes(last)) {
      if (p.grip !== null || Math.abs(cx - s.rails[0].x) < 30) {
        held.push('KeyZ');
        held.push(p.y + p.h > to.y - 6 ? 'ArrowUp' : 'ArrowLeft');
      } else held.push(cx < s.rails[0].x ? 'ArrowRight' : 'ArrowLeft');
    } else if (hop) {
      const l = s.ledges[hop.ledge],
        center = clampTo(hop.x, l.x + 8, l.x + l.w - 8);
      if (cx < center - 2) held.push('ArrowRight');
      else if (cx > center + 2) held.push('ArrowLeft');
    } else {
      const center = to.x + to.w / 2;
      if (cx < center - 20) held.push('ArrowRight');
      else if (cx > center + 20) held.push('ArrowLeft');
    }
    if (jump && !prevJump) pressed.push('Space');
    prevJump = jump;
    return input(held, pressed);
  };
}
function playRoute(seed, hz, seconds = 240, style = {}) {
  const h = harness({ seed }),
    g = createGame(h.env),
    pilot = routePilot(style),
    gripped = new Set();
  let lowestStamina = 100,
    lowestLight = 100;
  for (let n = 0; n < hz * seconds && g.getState().phase === 'playing'; n++) {
    const s = g.getState();
    if (s.player.grip !== null) gripped.add(s.player.grip);
    lowestStamina = Math.min(lowestStamina, s.stamina);
    lowestLight = Math.min(lowestLight, s.light);
    g.update(1 / hz, pilot(s));
    if (n % (hz * 2) === 0) g.draw(mockContext());
  }
  return { h, g, gripped, lowestStamina, lowestLight, state: g.getState() };
}
for (const hz of [30, 60, 120])
  test(`lantern: legal keys reach all three summits and use every required rail (${hz}Hz)`, () => {
    const { h, g, gripped, state } = playRoute(1, hz);
    assert.equal(state.phase, 'won');
    assert.equal(state.beacons, 3);
    assert.equal(state.ledges.filter((l) => l.lit).length, 19);
    // Every ledge pays 100 times the ascent chain; the summit adds the medal and life bonus.
    assert.ok(state.score - state.bonus > 1800 && state.score - state.bonus <= 7200);
    assert.equal(state.bestChain, CHAIN_MAX);
    assert.equal(state.embersTaken, 0);
    assert.equal(state.bonus, (state.medal?.bonus ?? 0) + state.lives * LIFE_BONUS);
    assert.deepEqual([...gripped].sort(), [0, 1, 2, 3]);
    assert.equal(h.ends.length, 1);
    const final = structuredClone(g.getState());
    g.update(1 / 30, input(['KeyZ', 'ArrowUp'], ['Space', 'KeyX']));
    assert.deepEqual(g.getState(), final);
    assert.equal(h.ends.length, 1);
    g.draw(mockContext());
  });
test('lantern: embers float above the climbing arc and a straight hop catches every one', () => {
  for (const hz of [30, 60, 120])
    for (const seed of [1, 2, 3, 5, 8, 13, 21]) {
      const plain = playRoute(seed, hz).state;
      assert.equal(plain.embersTaken, 0, `plain route ${seed} ${hz}Hz`);
      const { state, h, lowestLight } = playRoute(seed, hz, 240, { hunt: true });
      assert.equal(state.phase, 'won', `hunter ${seed} ${hz}Hz`);
      assert.equal(state.lives, 4);
      assert.equal(state.embersTaken, EMBER_STEPS.length);
      assert.ok(state.embers.every((e) => e.taken));
      assert.ok(lowestLight > 60, `embers keep the lamp up: ${lowestLight}`);
      // The detour costs time: at 60Hz the hunter is clearly slower than the plain route.
      if (hz === 60) assert.ok(state.time > plain.time + 5, `${state.time} vs ${plain.time}`);
      assert.equal(h.ends.length, 1);
    }
});
test('lantern: tight Grip pacing earns gold while the cautious route earns silver', () => {
  for (const seed of [1, 2, 3, 8]) {
    const racer = playRoute(seed, 60, 240, { racer: true, restTo: 70 });
    assert.equal(racer.state.phase, 'won', `racer ${seed}`);
    assert.equal(racer.state.medal.id, 'gold', `racer ${seed} ${racer.state.time}`);
    assert.equal(racer.state.bonus, MEDALS[0].bonus + racer.state.lives * LIFE_BONUS);
    assert.match(racer.h.ends[0].message, /Gold lantern in \d+\.\d s/);
  }
  const careful = playRoute(1, 60);
  assert.equal(careful.state.medal.id, 'silver');
  const zh = harness({ seed: 1, lang: 'zh' }),
    g = createGame(zh.env),
    pilot = routePilot();
  for (let n = 0; n < 60 * 240 && g.getState().phase === 'playing'; n++)
    g.update(1 / 60, pilot(g.getState()));
  assert.match(zh.ends[0].message, /获得银灯/);
});
test('lantern: medal times are ordered and a slow summit earns no medal', () => {
  assert.deepEqual(
    MEDALS.map((m) => m.id),
    ['gold', 'silver', 'bronze'],
  );
  assert.ok(MEDALS.every((m, i) => i === 0 || m.time > MEDALS[i - 1].time));
  assert.equal(medalFor(MEDALS[0].time).id, 'gold');
  assert.equal(medalFor(MEDALS[0].time + 0.01).id, 'silver');
  assert.equal(medalFor(MEDALS[2].time + 0.01), null);
  const s = createClimbState(),
    top = s.ledges[18];
  for (const id of [6, 12]) s.ledges[id].lit = true;
  s.time = 200;
  s.lives = 2;
  Object.assign(s.player, { x: top.x + 20, y: top.y - 30, vy: 60, ground: null });
  for (let n = 0; n < 60 && s.phase === 'playing'; n++) stepClimb(s, 1 / 60, input());
  assert.equal(s.phase, 'won');
  assert.equal(s.medal, null);
  assert.equal(s.bonus, 2 * LIFE_BONUS);
});
test('lantern: the ascent chain grows inside its window, caps, and breaks on a pause or a fall', () => {
  const s = createClimbState(),
    landOn = (id) => {
      const l = s.ledges[id];
      Object.assign(s.player, { x: l.x + 20, y: l.y - 40, vx: l.vx, vy: 0, ground: null });
      for (let n = 0; n < 240 && s.player.ground !== id; n++) stepClimb(s, 1 / 240, input());
      assert.equal(s.player.ground, id);
    };
  const scores = [];
  for (const id of [1, 2, 3, 4, 5]) {
    const before = s.score;
    landOn(id);
    scores.push(s.score - before);
  }
  assert.deepEqual(scores, [100, 200, 300, 400, 400]);
  assert.equal(s.chain, CHAIN_MAX);
  for (let n = 0; n < 240 * (CHAIN_WINDOW + 0.1); n++) stepClimb(s, 1 / 240, input());
  assert.equal(s.chainTimer, 0);
  let before = s.score;
  landOn(6);
  assert.equal(s.score - before, 100);
  landOn(7);
  assert.equal(s.chain, 2);
  Object.assign(s.player, { x: 40, y: s.ledges[s.checkpoint].y + 150, vy: 400, ground: null });
  for (let n = 0; n < 240 && s.lives === 4; n++) stepClimb(s, 1 / 240, input());
  assert.equal(s.lives, 3);
  assert.equal(s.chain, 0);
  for (let n = 0; n < 240; n++) stepClimb(s, 1 / 240, input());
  before = s.score;
  landOn(8);
  assert.equal(s.score - before, 100);
  assert.equal(s.bestChain, CHAIN_MAX);
});
test('lantern: an ember refills the lamp once, keeps the chain alive and is not caught while recovering', () => {
  const s = createClimbState(),
    e = s.embers[0],
    l = s.ledges[e.step + 1];
  assert.ok(e.y < l.y - 60 && e.x > l.x && e.x < l.x + l.w);
  l.lit = true;
  s.light = 50;
  s.chain = 2;
  s.chainTimer = 1;
  Object.assign(s.player, { x: e.x - 7, y: l.y - 22, vx: l.vx, vy: 0, ground: l.id });
  s.at = l.id;
  stepClimb(s, 1 / 240, input([], ['Space']));
  for (let n = 0; n < 240 && !e.taken; n++) stepClimb(s, 1 / 240, input());
  assert.ok(e.taken);
  assert.equal(s.embersTaken, 1);
  assert.ok(Math.abs(s.light - (50 + EMBER_LIGHT)) < 1);
  assert.ok(s.chainTimer > CHAIN_WINDOW - 0.5);
  const score = s.score;
  for (let n = 0; n < 360; n++) stepClimb(s, 1 / 240, input());
  assert.equal(s.embersTaken, 1);
  assert.equal(s.score, score);
  const full = createClimbState(),
    f = full.embers[1];
  full.light = 95;
  full.respawn = 0.5;
  Object.assign(full.player, { x: f.x - 7, y: f.y - 11 });
  stepClimb(full, 1 / 240, input());
  assert.equal(full.embers[1].taken, false);
  full.respawn = 0;
  Object.assign(full.player, { x: f.x - 7, y: f.y - 11, vy: 0, ground: null });
  stepClimb(full, 1 / 240, input());
  assert.equal(full.embers[1].taken, true);
  assert.equal(full.light, 100);
});
test('lantern: an ember cannot revive an ascent chain that has already lapsed', () => {
  const s = createClimbState(),
    e = s.embers[0];
  s.chain = 3;
  s.chainTimer = 0.01;
  for (let n = 0; n < 10; n++) stepClimb(s, 1 / 240, input());
  assert.equal(s.chain, 0);
  Object.assign(s.player, { x: e.x - 7, y: e.y - 11, vx: 0, vy: 0, ground: null });
  stepClimb(s, 1 / 240, input());
  assert.ok(e.taken);
  assert.equal(s.chainTimer, 0);
  const l = s.ledges[1];
  Object.assign(s.player, { x: l.x + 20, y: l.y - 40, vx: l.vx, vy: 0, ground: null });
  const before = s.score;
  for (let n = 0; n < 240 && s.player.ground !== 1; n++) stepClimb(s, 1 / 240, input());
  assert.equal(s.score - before, 100);
});
test('lantern: every seeded tower stays solvable by the same legal route', () => {
  for (const seed of [2, 3, 5, 8, 13, 21]) {
    const { state } = playRoute(seed, 60);
    assert.equal(state.phase, 'won', `seed ${seed}`);
  }
});
test('lantern: the ramp brings narrower ledges, wider gaps, faster decks and more required rails', () => {
  const s = createClimbState(),
    thirds = [s.ledges.slice(0, 7), s.ledges.slice(7, 13), s.ledges.slice(13)],
    meanWidth = (list) => list.reduce((sum, l) => sum + l.w, 0) / list.length,
    gap = (a, b) => (a.id % 2 ? a.x - (b.x + b.w) : b.x - (a.x + a.w)),
    maxGap = (list) =>
      Math.max(
        ...list.slice(1).map((l, i) => (RAIL_STEPS.includes(list[i].id) ? 0 : gap(list[i], l))),
      ),
    peakSpeed = (list) => Math.max(...list.map((l) => Math.abs(l.vx))),
    peakDrift = (list) =>
      Math.max(...list.map((l) => (l.moving ? Math.abs(l.vx) / Math.sqrt(l.k) : 0)));
  assert.ok(
    meanWidth(thirds[0]) > meanWidth(thirds[1]) && meanWidth(thirds[1]) > meanWidth(thirds[2]),
  );
  assert.ok(maxGap(thirds[0]) < maxGap(thirds[1]) && maxGap(thirds[1]) < maxGap(thirds[2]));
  assert.ok(
    peakSpeed(thirds[0]) < peakSpeed(thirds[1]) && peakSpeed(thirds[1]) < peakSpeed(thirds[2]),
  );
  assert.ok(peakDrift(thirds[0]) < peakDrift(thirds[1]));
  assert.equal(thirds[0].filter((l) => l.moving).length, 1);
  const risesFor = (ids) => ids.map((id) => s.ledges[id].y - s.ledges[id + 1].y);
  assert.deepEqual(
    risesFor(RAIL_STEPS).map((rise, i, all) => i === 0 || rise > all[i - 1]),
    [true, true, true, true],
  );
  assert.equal(RAIL_STEPS.filter((id) => id < 6).length, 1);
  assert.equal(RAIL_STEPS.filter((id) => id >= 6 && id < 12).length, 1);
  assert.equal(RAIL_STEPS.filter((id) => id >= 12).length, 2);
  assert.ok(LIGHT_DRAIN[0] < LIGHT_DRAIN[1] && LIGHT_DRAIN[1] < LIGHT_DRAIN[2]);
});
test('lantern: each railed step is too high to jump and needs Grip, plain steps are jumpable', () => {
  const s = createClimbState();
  assert.equal(s.rails.length, RAIL_STEPS.length);
  for (const [i, id] of RAIL_STEPS.entries()) {
    const low = s.ledges[id],
      high = s.ledges[id + 1],
      rail = s.rails[i];
    assert.ok(low.y - high.y > JUMP_HEIGHT + 8);
    assert.ok(rail.y < high.y && rail.y + rail.h > low.y);
    const jumper = createClimbState();
    Object.assign(jumper.player, { x: low.x + 40, y: low.y - 22, vx: 0, vy: 0, ground: id });
    jumper.edge = id;
    let highest = Infinity;
    for (let n = 0; n < 960; n++) {
      stepClimb(jumper, 1 / 240, input([], n % 120 === 0 ? ['Space'] : []));
      highest = Math.min(highest, jumper.player.y);
    }
    assert.ok(highest > low.y - 22 - JUMP_HEIGHT - 0.1);
    assert.ok(highest + 22 > high.y);
    assert.equal(jumper.player.ground, id);
  }
  for (let id = 0; id < 18; id++)
    if (!RAIL_STEPS.includes(id)) assert.ok(s.ledges[id].y - s.ledges[id + 1].y < JUMP_HEIGHT - 8);
});
test('lantern: grip stamina decides the tall climbs and lamp fuel decides the long stretch', () => {
  const climb = (stamina) => {
    const s = createClimbState(),
      id = RAIL_STEPS[3],
      low = s.ledges[id],
      rail = s.rails[3];
    Object.assign(s.player, { x: rail.x - 7, y: low.y - 30, vx: 0, vy: 0, ground: null });
    s.stamina = stamina;
    s.checkpoint = 13;
    s.at = id;
    let top = false;
    for (let n = 0; n < 240 * 12 && s.lives === 4 && !top; n++) {
      stepClimb(s, 1 / 240, input(['KeyZ', 'ArrowUp']));
      top = s.player.y + 22 < s.ledges[id + 1].y - 6;
    }
    return { s, top };
  };
  const full = climb(100);
  assert.ok(full.top);
  assert.ok(full.s.stamina < 40 && full.s.stamina > 0);
  const tired = climb(55);
  assert.equal(tired.top, false);
  assert.ok(tired.s.lives < 4 || tired.s.player.grip === null);
  const idle = createClimbState();
  Object.assign(idle.player, {
    x: idle.ledges[13].x + 30,
    y: idle.ledges[13].y - 22,
    ground: 13,
  });
  idle.checkpoint = 13;
  idle.level = 3;
  const brazierFree = idle.ledges.slice(14, 18).every((l) => !l.shrine);
  assert.ok(brazierFree && SHRINES.includes(13) && !SHRINES.includes(15));
  for (let n = 0; n < 240 * 36 && idle.lives === 4; n++) stepClimb(idle, 1 / 240, input());
  assert.ok(idle.light < 15 && idle.lives === 4);
  for (let n = 0; n < 240 * 6 && idle.lives === 4; n++) stepClimb(idle, 1 / 240, input());
  assert.equal(idle.lastCause, 'light');
  assert.equal(idle.lives, 3);
});
test('lantern: the route pilot is pushed near empty on both meters', () => {
  const { lowestStamina, lowestLight } = playRoute(1, 60);
  assert.ok(lowestStamina < 40, `stamina ${lowestStamina}`);
  assert.ok(lowestLight < 60, `lamp ${lowestLight}`);
});
test('lantern: tower variation is deterministic per seed, differs between seeds and keeps rails fixed', () => {
  const layout = (seed) => {
    const g = createGame(harness({ seed }).env);
    return g.getState();
  };
  const a = layout(7),
    b = layout(7),
    c = layout(8),
    base = createClimbState();
  assert.deepEqual(a, b);
  assert.notDeepEqual(
    a.ledges.map((l) => [l.x, l.w, l.vx]),
    c.ledges.map((l) => [l.x, l.w, l.vx]),
  );
  assert.deepEqual(a.rails, base.rails);
  assert.deepEqual(createClimbState().ledges, base.ledges);
  const random = seeded(99);
  for (let n = 0; n < 40; n++) {
    const t = createClimbState(random);
    assert.equal(t.ledges.length, 19);
    for (const l of t.ledges) {
      assert.ok(l.x >= 40 && l.x + l.w <= 400);
      assert.ok(l.w >= 66);
      assert.equal(l.moving, base.ledges[l.id].moving);
      assert.equal(l.y, base.ledges[l.id].y);
    }
    for (const id of RAIL_STEPS) {
      assert.equal(t.ledges[id].x, base.ledges[id].x);
      assert.equal(t.ledges[id + 1].x + t.ledges[id + 1].w, 190);
    }
    const sway = (id) => Math.abs(t.ledges[id].vx) / Math.sqrt(t.ledges[id].k);
    assert.ok(sway(8) > 20 && sway(8) < 36);
    assert.equal(Math.sign(t.ledges[7].vx), Math.sign(t.ledges[8].vx));
  }
  const g1 = harness({ seed: 4 }),
    g2 = harness({ seed: 4 }),
    p1 = createGame(g1.env),
    p2 = createGame(g2.env);
  for (let n = 0; n < 600; n++) {
    const controls = input(
      n % 90 < 45 ? ['ArrowRight'] : ['ArrowLeft'],
      n % 50 === 0 ? ['Space'] : [],
    );
    p1.update(1 / 60, controls);
    p2.update(1 / 60, controls);
  }
  assert.deepEqual(p1.getState(), p2.getState());
});
test('lantern: touch labels do not promise a grip that Up and Down do not give', () => {
  const label = (code) => meta.touchControls.find((c) => c.code === code).label;
  assert.equal(label('ArrowUp').en, 'Climb ↑');
  assert.equal(label('ArrowDown').en, 'Climb ↓');
  assert.equal(label('ArrowUp').zh, '上爬↑');
  assert.equal(label('ArrowDown').zh, '下爬↓');
  for (const code of ['ArrowUp', 'ArrowDown']) {
    assert.doesNotMatch(label(code).en, /grip/i);
    assert.doesNotMatch(label(code).zh, /抓握/);
  }
  assert.equal(label('KeyZ').en, 'Hold Grip');
  assert.match(label('KeyZ').zh, /抓握/);
  assert.match(meta.description.en, /On touch, hold Grip with one thumb and Climb with the other/);
  assert.match(meta.description.zh, /触屏时一指按住抓握，另一指按上爬\/下爬/);
  const gripKey = meta.keys.find((k) => k.keys.includes('Z'));
  assert.match(gripKey.label.en, /touch: Grip \+ Climb/);
  assert.match(gripKey.label.zh, /触屏：抓握＋上爬/);
  const hold = (keys) => {
    const s = createClimbState(),
      low = s.ledges[13],
      rail = s.rails[2];
    Object.assign(s.player, { x: rail.x - 7, y: low.y - 40, vx: 0, vy: 0, ground: null });
    s.edge = null;
    for (let n = 0; n < 60; n++) stepClimb(s, 1 / 60, input(keys));
    return s.player.grip;
  };
  assert.equal(hold(['ArrowUp']), null);
  assert.equal(hold(['ArrowUp', 'KeyZ']), 2);
});
function drawnText(lang, mutate) {
  const h = harness({ lang }),
    g = createGame(h.env),
    ctx = mockContext(),
    texts = [];
  ctx.fillText = (text, x, y) =>
    texts.push({ text, x, y, size: Number(/(\d+)px/.exec(ctx.font)[1]) });
  mutate?.(g);
  g.draw(ctx);
  return texts;
}
test('lantern: the current section hint is drawn on the canvas in both languages and fits', () => {
  const en = drawnText('en'),
    zh = drawnText('zh');
  const hintEn = en.find((t) => t.y === 45),
    hintZh = zh.find((t) => t.y === 45);
  assert.equal(hintEn.text, SECTIONS[0].hint.en);
  assert.equal(hintZh.text, SECTIONS[0].hint.zh);
  for (const list of [en, zh])
    for (const t of list) {
      const wide = /\p{Script=Han}|[↑↓↕＋]/u.test(t.text) ? 1 : 0.62;
      const width = [...t.text].length * t.size * (wide || 0.62);
      const left = t.x - (t.x === 240 || t.x === 470 ? width / (t.x === 240 ? 2 : 1) : 0);
      assert.ok(width <= 470, t.text);
      assert.ok(t.x === 470 || t.x === 240 || t.x + width <= 480 || t.text === '↕', t.text);
      assert.ok(left >= 0, t.text);
    }
  for (const hint of [...SECTIONS.map((s) => s.hint), ...Object.values(HINTS)]) {
    assert.ok(hint.en.length * 12 * 0.62 <= 460, hint.en);
    assert.ok([...hint.zh].length * 12 <= 460, hint.zh);
    assert.match(hint.zh, /\p{Script=Han}/u);
  }
});
test('lantern: embers, the chain badge and the pace timer are drawn in both languages', () => {
  const lift = (g) => {
    const s = g.getState();
    assert.ok(s.embers.length === EMBER_STEPS.length && s.pace === 'gold');
  };
  for (const [lang, label] of [
    ['en', 'LAMP +20'],
    ['zh', '灯油+20'],
  ]) {
    const texts = drawnText(lang, (g) => {
      lift(g);
      for (let n = 0; n < 30; n++) g.update(1 / 30, input());
    });
    const timer = texts.find((t) => t.y === 5 && /^\d+\.\ds$/.test(t.text));
    assert.equal(timer.text, '1.0s');
    assert.ok(timer.x - timer.text.length * 14 * 0.31 > 160 && timer.x + 40 < 400);
    const h = harness({ lang }),
      g = createGame(h.env),
      ctx = mockContext(),
      drawn = [],
      rects = [];
    ctx.fillText = (text) => drawn.push(text);
    ctx.fillRect = (x, y) => rects.push({ x, y, color: ctx.fillStyle });
    const s = g.getState();
    // Hop for the first ember from its ledge and draw the catch.
    const pilot = routePilot({ hunt: true });
    for (let n = 0; n < 60 * 20 && g.getState().embersTaken === 0; n++)
      g.update(1 / 60, pilot(g.getState()));
    g.draw(ctx);
    assert.ok(drawn.includes(label), lang);
    assert.ok(
      drawn.some((t) => /^×[234]$/.test(t)),
      'chain badge',
    );
    // The snapshot taken before play is independent of the live game.
    assert.ok(s.embers.every((e) => !e.taken) && g.getState().embers[0].taken);
  }
  const ctx = mockContext(),
    glows = [];
  ctx.fillRect = (x, y, w, hh) => glows.push({ x, y, w, hh, color: ctx.fillStyle });
  const h = harness(),
    g = createGame(h.env);
  g.draw(ctx);
  const first = g.getState().embers[0];
  assert.ok(glows.some((r) => r.color === '#e8873a' && Math.abs(r.x + 4 - first.x) < 1));
});
test('lantern: the first ember is taught by the hint until it is caught', () => {
  const s = createClimbState();
  s.at = EMBER_STEPS[0] + 1;
  assert.equal(stepHint(s), HINTS.ember);
  s.embers[0].taken = true;
  assert.notEqual(stepHint(s), HINTS.ember);
});
test('lantern: the hint follows the situation: rail, rest, deck, lamp and section', () => {
  const at = (id, change = () => {}) => {
    const s = createClimbState();
    s.at = id;
    s.level = Math.min(3, 1 + Math.floor(id / 6));
    change(s);
    return stepHint(s);
  };
  assert.equal(at(5), HINTS.rail);
  assert.equal(
    at(5, (s) => (s.stamina = 40)),
    HINTS.rest,
  );
  assert.equal(
    at(5, (s) => ((s.stamina = 40), (s.player.grip = 0))),
    HINTS.rail,
  );
  assert.equal(
    at(3, (s) => (s.player.grip = 0)),
    HINTS.rail,
  );
  assert.equal(at(6), HINTS.deck);
  assert.equal(at(10), HINTS.deck);
  assert.equal(at(1), SECTIONS[0].hint);
  assert.equal(
    at(13, (s) => (s.light = 20)),
    HINTS.lamp,
  );
  assert.equal(at(12), SECTIONS[2].hint);
  const texts = drawnText('en', (g) => {
    const s = g.getState();
    assert.equal(s.status.en.includes(SECTIONS[0].hint.en), true);
  });
  assert.ok(texts.length > 4);
  const railed = drawnText('zh', () => {});
  assert.ok(railed.length > 4);
});
