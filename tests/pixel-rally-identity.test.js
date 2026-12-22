import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta, roadCurve, routeSection, medalFor } from '../src/games/pixel-rally.js';
import {
  SWAP_KEY,
  SETTLE,
  LOOKAHEAD,
  WRONG_PROMPT,
  MAX_SKIDS,
  COMPOUNDS,
  GROUNDS,
  tyreEffect,
  tyreSuits,
  idealTyre,
  otherTyre,
} from '../src/games/pixel-rally-tyres.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const CJK = /\p{Script=Han}/u;
const TOUCH_CODE =
  /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/;
const OWN_CUES = ['gearUp', 'gearDown', 'pitGun', 'refuse', 'crunch', 'splash', 'tow', 'medal'];
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const HZ = 60;
const PUDDLE_GRIP = 0.32;
const ROAD_GROUNDS = ['tarmac', 'gravel', 'bridge', 'wet'];
const count = (list, name) => list.filter((x) => x === name).length;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

function steering(state, targetX) {
  const p = state.player,
    desiredVx = Math.max(-5, Math.min(5, (targetX - p.x) * 1.8)),
    desiredHeading = Math.atan2(desiredVx, Math.max(8, p.vz));
  if (p.heading < desiredHeading - 0.016) return ['ArrowRight'];
  if (p.heading > desiredHeading + 0.016) return ['ArrowLeft'];
  return [];
}
function laneDriver(state) {
  const p = state.player,
    options = routeSection(p.z)
      .lanes.map((lane) => {
        let risk = Math.abs(p.x - roadCurve(p.z) - lane) * 0.2;
        for (const other of state.traffic) {
          const dz = other.z - p.z;
          if (dz > -5 && dz < 55 && Math.abs(other.lane - lane) < 2.1)
            risk += 120 / (Math.max(0, dz) + 6);
        }
        return { lane, risk };
      })
      .sort((a, b) => a.risk - b.risk),
    close = state.traffic.some(
      (other) => other.z - p.z > 0 && other.z - p.z < 13 && Math.abs(other.x - p.x) < 2.2,
    );
  return [
    close ? 'ArrowDown' : 'ArrowUp',
    ...steering(state, roadCurve(p.z + Math.max(8, p.vz * 0.45)) + options[0].lane),
  ];
}
function follow(state, offset) {
  const p = state.player,
    slope = roadCurve(p.z + 0.5) - roadCurve(p.z - 0.5),
    speed = Math.max(8, p.vz),
    drift = Math.max(-5, Math.min(5, (roadCurve(p.z) + offset - p.x) * 1.8)),
    desiredHeading = Math.atan2(slope * speed + drift, speed);
  if (p.heading < desiredHeading - 0.016) return ['ArrowRight'];
  if (p.heading > desiredHeading + 0.016) return ['ArrowLeft'];
  return [];
}
function tailgater(state) {
  const p = state.player,
    lead = state.traffic.filter((car) => car.z > p.z + 4).sort((a, b) => a.z - b.z)[0];
  if (!lead) return laneDriver(state);
  const gap = lead.z - p.z - (lead.length + p.length) / 2,
    closing = p.vz - lead.vz,
    brake = (gap < 5 && closing > -1) || (gap < 9 && closing > 2) || (gap > 30 && closing > 12);
  return [brake ? 'ArrowDown' : 'ArrowUp', ...steering(state, lead.x)];
}
const ready = (s) => s.tyreSettle === 0;
const wanted = (s) => idealTyre(routeSection(s.distance + s.speed * 0.6).ground);
const POLICIES = {
  never: () => false,
  plan: (s) => ready(s) && s.tyre !== wanted(s),
  inverse: (s) => ready(s) && s.tyre === wanted(s),
  gravelSet: (s) => ready(s) && s.tyre !== 'gravel',
};
function open({ seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  return { h, g: createGame(h.env) };
}
function race({
  seed = 1,
  lang = 'en',
  hz = HZ,
  policy = 'never',
  driver = laneDriver,
  until,
  watch,
} = {}) {
  const { h, g } = open({ seed, lang }),
    splits = [];
  let s = g.getState(),
    last = 0;
  for (let n = 0; n < hz * 125 && s.phase === 'playing' && !until?.(s); n++) {
    g.update(1 / hz, input(driver(s), POLICIES[policy](s, n) ? [SWAP_KEY] : []));
    const next = g.getState();
    watch?.(next, s, n, g);
    while (splits.length < next.checkpoint) {
      splits.push(next.elapsed - last);
      last = next.elapsed;
    }
    s = next;
  }
  return { g, h, s, splits };
}
const finished = new Map();
function full(policy, seed) {
  const key = `${policy}:${seed}`;
  if (!finished.has(key)) finished.set(key, race({ seed, policy }));
  return finished.get(key);
}
function hold(g, seconds, keys = [], hz = HZ, pressed = []) {
  for (let n = 0; n < Math.round(seconds * hz); n++)
    g.update(1 / hz, input(keys, n === 0 ? pressed : []));
  return g.getState();
}
const tap = (g, code = SWAP_KEY, keys = [], hz = HZ) => {
  g.update(1 / hz, input(keys, [code]));
  return g.getState();
};
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}
function drawn(g) {
  const lines = [],
    ctx = mockContext();
  for (const name of ['fillRect', 'strokeRect', 'translate', 'scale', 'rotate', 'moveTo', 'lineTo'])
    ctx[name] = (...args) =>
      args.forEach((v) => {
        if (typeof v === 'number') assert.ok(Number.isFinite(v), `${name} got ${v}`);
      });
  ctx.fillText = (line) => lines.push(String(line));
  g.draw(ctx);
  return lines;
}
const playScore = (s) =>
  Math.floor(Math.min(s.distance, s.target)) + s.collected * 75 + s.passBonus + s.checkpoint * 150;

test('identity: the signature and the voice are declared and well formed', () => {
  assert.equal(meta.signature.name.en, 'Tyre swap');
  assert.equal(meta.signature.name.zh, '换胎');
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.match(en, /Space/);
  assert.match(en, /tarmac/i);
  assert.match(en, /gravel/i);
  assert.match(en, new RegExp(`${SETTLE.time} s`));
  assert.match(zh, CJK);
  assert.match(zh, /空格/);
  assert.notEqual(en, zh);
  assert.equal(meta.audio.wave, 'sawtooth');
  assert.equal(meta.audio.pitch, 1);
  assert.deepEqual(voiceProblems(meta.audio), []);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue), `${cue} is the game's own`);
  }
  const key = meta.keys.find((k) => k.keys === 'Space');
  assert.ok(key, 'the swap key is documented');
  assert.match(key.label.zh, CJK);
  const button = meta.touchControls.find((b) => b.code === SWAP_KEY);
  assert.ok(button, 'the swap has a touch button');
  assert.equal(button.label.en, 'Tyres');
  assert.match(button.label.zh, CJK);
  for (const control of meta.touchControls) {
    assert.match(control.code, TOUCH_CODE);
    assert.ok(!['Escape', 'KeyP', 'KeyR'].includes(control.code));
  }
  assert.match(meta.description.en, /Space to swap/);
  assert.match(meta.description.zh, /空格/);
});

test('identity: a fresh stage starts on tarmac tyres, with the swap prompted in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = open({ lang }),
      s = g.getState();
    assert.equal(s.tyre, 'tarmac');
    assert.equal(s.tyreSwaps, 0);
    assert.equal(s.tyreSettle, 0);
    assert.equal(s.tyreFit, true);
    assert.equal(s.ground, 'tarmac');
    assert.equal(s.tyreHint, 'start');
    assert.deepEqual(s.skids, []);
    assert.match(s.status.en, /Tyres: tarmac tyres suit tarmac/);
    assert.match(s.status.zh, /轮胎：柏油胎适合柏油/);
    const lines = drawn(g);
    if (lang === 'en') {
      assert.ok(lines.includes('SPACE OR TYRES BUTTON: SWAP T / G TYRES'));
      assert.ok(lines.includes('TARMAC · TYRES OK'));
      assert.ok(lines.includes('START'));
    } else {
      assert.ok(lines.some((line) => /空格/.test(line) && /换胎/.test(line)));
      assert.ok(lines.includes('柏油 · 轮胎合适'));
      assert.ok(lines.includes('出发'));
    }
  }
});

test('identity: Space and the Tyres touch button swap the compound and start the settling window', () => {
  const touch = meta.touchControls.find((b) => b.label.en === 'Tyres').code;
  for (const code of [SWAP_KEY, touch]) {
    const { g, h } = open();
    let s = tap(g, code);
    assert.equal(s.tyre, 'gravel');
    assert.equal(s.tyreSwaps, 1);
    assert.ok(near(s.tyreSettle, SETTLE.time - 1 / HZ, 1e-9));
    assert.equal(s.tyreHint, 'settling');
    assert.match(s.status.en, /gravel tyres settling/);
    assert.match(s.status.zh, /碎石胎磨合中/);
    assert.deepEqual(h.sounds, ['pitGun']);
    s = hold(g, SETTLE.time);
    assert.equal(s.tyreSettle, 0);
    assert.equal(s.tyre, 'gravel');
    assert.equal(s.tyreFit, false, 'gravel tyres do not suit the tarmac start');
    assert.match(s.status.en, /gravel tyres slip on tarmac/);
    assert.match(s.status.zh, /碎石胎在柏油上打滑/);
    s = tap(g, code);
    assert.equal(s.tyre, 'tarmac');
    assert.equal(s.tyreSwaps, 2);
    assert.equal(count(h.sounds, 'pitGun'), 2);
  }
});

test('identity: a held key swaps once, and no other key swaps', () => {
  const { g } = open();
  g.update(1 / HZ, input([SWAP_KEY], [SWAP_KEY]));
  let s = hold(g, 3, [SWAP_KEY]);
  assert.equal(s.tyreSwaps, 1, 'holding the key is one swap');
  assert.equal(s.tyre, 'gravel');
  assert.equal(s.distance, 0, 'the swap key does not drive the car');
  const other = open().g;
  for (const code of [
    'Enter',
    'KeyX',
    'KeyZ',
    'KeyF',
    'KeyJ',
    'KeyK',
    'Comma',
    'Period',
    'ShiftLeft',
  ])
    tap(other, code);
  other.update(1 / HZ, input([SWAP_KEY], []));
  s = other.getState();
  assert.equal(s.tyreSwaps, 0);
  assert.equal(s.tyre, 'tarmac');
});

test('identity: a swap during the settling window is refused once, with a cue, and changes nothing', () => {
  const a = open({ seed: 3 }),
    b = open({ seed: 3 }),
    window = Math.floor(SETTLE.time * HZ);
  for (let n = 0; n < HZ * 3; n++) {
    const first = n === 30,
      again = n > 30 && n < 30 + window && n % 7 === 0;
    a.g.update(1 / HZ, input(['ArrowUp'], first || again ? [SWAP_KEY] : []));
    b.g.update(1 / HZ, input(['ArrowUp'], first ? [SWAP_KEY] : []));
    const pressed = a.g.getState(),
      calm = b.g.getState();
    assert.equal(pressed.tyreRefused, n >= 35 && n < 29 + window, `frame ${n}`);
    assert.equal(calm.tyreRefused, false);
    assert.deepEqual({ ...pressed, tyreRefused: false }, calm, `frame ${n}`);
    if (pressed.tyreRefused) {
      assert.ok(drawn(a.g).includes('WAIT · TYRES SETTLING'));
      assert.ok(!drawn(b.g).includes('WAIT · TYRES SETTLING'));
    }
  }
  assert.equal(a.g.getState().tyreSwaps, 1);
  assert.equal(count(a.h.sounds, 'pitGun'), 1);
  assert.equal(count(a.h.sounds, 'refuse'), 1, 'one refusal cue for the whole window');
  assert.equal(count(b.h.sounds, 'refuse'), 0);
  const zh = open({ lang: 'zh' }).g;
  tap(zh);
  tap(zh);
  assert.ok(drawn(zh).includes('稍等 · 新胎磨合'));
});

test('identity: mashing the swap earns nothing and only slows the car down', () => {
  const calm = open({ seed: 2 }),
    mash = open({ seed: 2 });
  for (let n = 0; n < HZ * 12; n++) {
    calm.g.update(1 / HZ, input(['ArrowUp']));
    mash.g.update(1 / HZ, input(['ArrowUp'], n % 3 === 0 ? [SWAP_KEY] : []));
    const s = mash.g.getState();
    if (s.phase === 'playing') assert.equal(s.score, playScore(s), 'no score term for swaps');
  }
  const slow = mash.g.getState(),
    fast = calm.g.getState(),
    refusals = count(mash.h.sounds, 'refuse');
  assert.ok(slow.tyreSwaps <= Math.ceil(12 / SETTLE.time), `${slow.tyreSwaps} swaps in 12 s`);
  assert.ok(refusals <= slow.tyreSwaps && refusals >= slow.tyreSwaps - 1, `${refusals} refusals`);
  assert.ok(slow.distance < fast.distance - 40, `${slow.distance} against ${fast.distance}`);
  assert.ok(slow.score <= fast.score);
});

test('identity: a driver who never swaps gets the pre-swap game exactly', () => {
  const pinned = [
    [1, 1259.6418605580943, 2.0904237281424836, 31.368505613727358, 3334, 9, 5, 1100, 4],
    [2, 1208.1591699332141, 0.37979951109341864, 26.67119728357316, 2208, 0, 4, 700, 4],
    [19, 1295.5468556364315, 3.9002921065271683, 18.558820295354685, 3145, 6, 5, 1100, 3],
  ];
  for (const [
    seed,
    distance,
    carX,
    speed,
    score,
    collected,
    overtakes,
    passBonus,
    health,
  ] of pinned) {
    const { g, h } = open({ seed });
    for (let n = 0; n < HZ * 40; n++) g.update(1 / HZ, input(laneDriver(g.getState())));
    const s = g.getState();
    assert.ok(near(s.distance, distance, 1e-6), `seed ${seed} distance ${s.distance}`);
    assert.ok(near(s.carX, carX, 1e-6), `seed ${seed} carX ${s.carX}`);
    assert.ok(near(s.speed, speed, 1e-6), `seed ${seed} speed ${s.speed}`);
    assert.deepEqual(
      [s.score, s.collected, s.overtakes, s.passBonus, s.health],
      [score, collected, overtakes, passBonus, health],
      `seed ${seed}`,
    );
    assert.equal(s.tyre, 'tarmac');
    assert.equal(s.tyreSwaps, 0);
    assert.equal(count(h.sounds, 'pitGun') + count(h.sounds, 'refuse'), 0);
  }
});

test('identity: each compound is defined per surface, and tarmac tyres are the unchanged car', () => {
  for (const ground of Object.keys(GROUNDS)) {
    assert.deepEqual({ ...tyreEffect('tarmac', ground) }, { grip: 1, rolling: 0, drive: 1 });
    assert.notEqual(tyreSuits('tarmac', ground), tyreSuits('gravel', ground), ground);
    assert.equal(tyreSuits(idealTyre(ground), ground), true);
  }
  assert.equal(COMPOUNDS.tarmac.effect, null);
  for (const ground of ['tarmac', 'bridge']) {
    const e = tyreEffect('gravel', ground);
    assert.ok(
      e.grip <= 0.8 && e.rolling >= 0.4 && e.drive === 1,
      `${ground} punishes gravel tyres`,
    );
    assert.equal(idealTyre(ground), 'tarmac');
  }
  for (const ground of ['gravel', 'wet', 'puddle', 'grass']) {
    const e = tyreEffect('gravel', ground);
    assert.ok(e.grip >= 1.3 && e.rolling < 0 && e.drive >= 1, `${ground} rewards gravel tyres`);
    assert.equal(idealTyre(ground), 'gravel');
  }
  assert.equal(otherTyre('tarmac'), 'gravel');
  assert.equal(otherTyre('gravel'), 'tarmac');
  assert.notEqual(COMPOUNDS.tarmac.color, COMPOUNDS.gravel.color);
  assert.notEqual(COMPOUNDS.tarmac.letter, COMPOUNDS.gravel.letter);
});

test('identity: on the road the grip under the wheels follows the table for both compounds', () => {
  const checked = new Map();
  const watch = (next, prev) => {
    if (next.phase !== 'playing' || next.tyreSettle > 0 || prev.tyreSettle > 0) return;
    if (next.offroad > 0 || prev.offroad > 0 || next.tyre !== prev.tyre) return;
    const section = routeSection(next.distance);
    if (section !== routeSection(prev.distance) || section !== routeSection(prev.distance - 1))
      return;
    const dry = section.grip * tyreEffect(next.tyre, section.ground).grip,
      soaked = PUDDLE_GRIP * tyreEffect(next.tyre, 'puddle').grip,
      allowed = section.ground === 'wet' ? [dry, soaked] : [dry];
    assert.ok(
      allowed.some((grip) => near(next.grip, grip)),
      `${next.tyre} on ${next.ground} at ${next.distance}: ${next.grip}`,
    );
    assert.equal(next.tyreFit, tyreSuits(next.tyre, next.ground));
    const key = `${next.tyre}:${section.ground}`;
    checked.set(key, (checked.get(key) ?? 0) + 1);
  };
  race({ seed: 1, policy: 'plan', watch });
  race({ seed: 1, policy: 'inverse', watch });
  for (const tyre of ['tarmac', 'gravel'])
    for (const ground of ROAD_GROUNDS)
      assert.ok(checked.get(`${tyre}:${ground}`) > 100, `${tyre} tyres were measured on ${ground}`);
});

test('identity: puddles aquaplane tarmac tyres and splash; gravel tyres cut through', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const grips = {};
    for (const tyre of ['tarmac', 'gravel']) {
      let lowest = Infinity;
      const { h } = race({
        seed,
        policy: 'never',
        until: (s) => s.distance > 2300,
        driver: (s) => (s.distance < 2140 ? laneDriver(s) : ['ArrowUp', ...follow(s, -2)]),
        watch: (next, prev, n, g) => {
          if (next.distance > 1900 && next.tyre !== tyre && ready(next)) tap(g);
          if (next.ground === 'puddle') lowest = Math.min(lowest, next.grip);
        },
      });
      assert.ok(count(h.sounds, 'splash') >= 1, `seed ${seed} ${tyre}: a puddle splashes`);
      grips[tyre] = lowest;
    }
    assert.ok(near(grips.tarmac, PUDDLE_GRIP), `seed ${seed}: ${grips.tarmac}`);
    assert.ok(near(grips.gravel, PUDDLE_GRIP * tyreEffect('gravel', 'puddle').grip));
  }
});

test('identity: gravel tyres on tarmac cost the opening section on every seed', () => {
  for (const seed of SEEDS) {
    const stock = full('never', seed).splits[0],
      knobbly = race({ seed, policy: 'gravelSet', until: (s) => s.checkpoint >= 1 }).splits[0];
    assert.ok(knobbly > stock + 1, `seed ${seed}: ${knobbly} s against ${stock} s`);
  }
});

test('identity: fitting gravel tyres for the quarry beats staying on tarmac tyres', () => {
  const stock = SEEDS.map((seed) => full('never', seed).splits[1]),
    fitted = SEEDS.map((seed) => full('plan', seed).splits[1]);
  assert.ok(stock.every(Number.isFinite) && fitted.every(Number.isFinite));
  const faster = SEEDS.filter((_, i) => fitted[i] < stock[i]).length;
  assert.ok(faster >= 10, `faster through the quarry on ${faster} of ${SEEDS.length} seeds`);
  assert.ok(mean(fitted) < mean(stock) - 0.4, `${mean(fitted)} s against ${mean(stock)} s`);
});

test('identity: swapping for each surface wins time and medals; swapping the wrong way loses both', () => {
  const result = (policy) => {
    const runs = SEEDS.map((seed) => full(policy, seed)),
      won = runs.filter((r) => r.s.phase === 'won');
    return {
      runs,
      finishers: won.length,
      time: mean(won.map((r) => r.s.elapsed)),
      gold: won.filter((r) => r.s.medal?.id === 'gold').length,
    };
  };
  const never = result('never'),
    plan = result('plan'),
    inverse = result('inverse');
  for (const r of [never, plan, inverse]) assert.ok(r.finishers >= 10, `${r.finishers} finished`);
  assert.ok(plan.time < never.time - 2, `plan ${plan.time} s, never ${never.time} s`);
  assert.ok(inverse.time > never.time + 1, `inverse ${inverse.time} s, never ${never.time} s`);
  assert.ok(plan.gold > never.gold, `gold: plan ${plan.gold}, never ${never.gold}`);
  assert.ok(inverse.gold <= never.gold, `gold: inverse ${inverse.gold}, never ${never.gold}`);
  for (const { s, h } of plan.runs) {
    assert.equal(h.ends.length, 1);
    if (s.phase !== 'won') continue;
    assert.equal(s.tyreSwaps, 4, 'one swap before each change of surface');
    assert.deepEqual(s.medal, medalFor(s.elapsed));
    assert.equal(
      s.score,
      playScore(s) + s.health * 150 + Math.ceil(s.time) * 10 + (s.medal?.bonus ?? 0),
      'the swap adds no score term',
    );
    assert.equal(h.ends[0].score, s.score);
  }
});

test('identity: the settling window cuts grip and drive, so a badly timed swap hurts', () => {
  const { g } = open();
  let s = tap(g);
  hold(g, 0.1, ['ArrowUp']);
  s = g.getState();
  const tarmac = routeSection(0).grip * tyreEffect('gravel', 'tarmac').grip;
  assert.ok(near(s.grip, tarmac * SETTLE.grip), `unsettled grip ${s.grip}`);
  s = hold(g, SETTLE.time, ['ArrowUp']);
  assert.ok(near(s.grip, tarmac), `settled grip ${s.grip}`);

  const steady = open().g,
    fidget = open().g;
  hold(steady, 2, ['ArrowUp']);
  hold(fidget, 2, ['ArrowUp']);
  tap(fidget, SWAP_KEY, ['ArrowUp']);
  hold(fidget, SETTLE.time, ['ArrowUp']);
  tap(fidget, SWAP_KEY, ['ArrowUp']);
  hold(steady, 6, ['ArrowUp']);
  hold(fidget, 6 - SETTLE.time - 2 / HZ, ['ArrowUp']);
  const a = steady.getState(),
    b = fidget.getState();
  assert.ok(near(a.elapsed, b.elapsed, 1e-6));
  assert.equal(b.tyre, 'tarmac');
  assert.ok(b.distance < a.distance - 3, `two swaps cost ${a.distance - b.distance} m`);
  assert.ok(b.speed < a.speed);

  const drop = (swapAt) => {
    const car = open().g;
    if (swapAt === 'early') tap(car, SWAP_KEY, ['ArrowUp']);
    hold(car, 6, ['ArrowUp']);
    if (swapAt === 'late') tap(car, SWAP_KEY, ['ArrowDown']);
    const before = car.getState().speed,
      after = hold(car, 0.5, ['ArrowDown']);
    assert.equal(after.tyre, 'gravel');
    assert.equal(after.health, 4);
    return before - after.speed;
  };
  const settled = drop('early'),
    unsettled = drop('late');
  assert.ok(
    unsettled < settled - 1,
    `braking loses ${unsettled} m/s unsettled, ${settled} settled`,
  );
});

test('identity: the same timed drive with swaps agrees at 30, 60 and 120 Hz', () => {
  const runs = [30, 60, 120].map((hz) => {
    const { g, h } = open({ seed: 4 });
    hold(g, 2, ['ArrowUp'], hz);
    hold(g, 0.5, ['ArrowUp', 'ArrowRight'], hz, [SWAP_KEY]);
    hold(g, 0.5, ['ArrowUp', 'ArrowLeft'], hz, [SWAP_KEY]);
    hold(g, 1.5, ['ArrowUp'], hz, [SWAP_KEY]);
    hold(g, 0.7, ['ArrowDown'], hz, [SWAP_KEY]);
    return { s: g.getState(), sounds: h.sounds };
  });
  const [base] = runs;
  assert.equal(base.s.tyreSwaps, 3);
  assert.equal(count(base.sounds, 'refuse'), 1);
  for (const { s, sounds } of runs.slice(1)) {
    for (const field of ['distance', 'carX', 'speed', 'tyreSettle', 'grip', 'elapsed'])
      assert.ok(near(s[field], base.s[field], 1e-7), `${field}: ${s[field]} / ${base.s[field]}`);
    for (const field of ['tyre', 'tyreSwaps', 'tyreFit', 'ground', 'tyreHint', 'gear'])
      assert.equal(s[field], base.s[field], field);
    assert.equal(count(sounds, 'pitGun'), count(base.sounds, 'pitGun'));
    assert.equal(count(sounds, 'refuse'), count(base.sounds, 'refuse'));
  }
});

test('identity: a swap leaves the pass chain alone, and medals and splits still follow the clock', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const swapper = open({ seed }).g,
      twin = open({ seed }).g;
    let s = swapper.getState(),
      chained = false;
    for (let n = 0; n < HZ * 60 && !chained; n++) {
      const keys = laneDriver(s);
      chained = s.combo >= 1 && s.comboClock > 1;
      swapper.update(1 / HZ, input(keys, chained ? [SWAP_KEY] : []));
      twin.update(1 / HZ, input(keys));
      s = swapper.getState();
    }
    assert.ok(chained, `seed ${seed}: a clean pass happened before ${s.distance} m`);
    const kept = twin.getState();
    assert.equal(s.tyreSwaps, 1);
    assert.equal(s.tyre, 'gravel');
    assert.ok(s.combo >= 1);
    assert.deepEqual(
      [s.combo, s.comboClock, s.passBonus, s.overtakes, s.bestCombo],
      [kept.combo, kept.comboClock, kept.passBonus, kept.overtakes, kept.bestCombo],
      'the chain is the same with and without the swap',
    );
  }
  const { s } = full('plan', 3);
  assert.equal(s.checkpoint, 6);
  assert.ok(Number.isFinite(s.splitDelta));
  assert.ok(near(s.splitDelta, s.elapsed - 90, 0.05), 'the last split is the gold-pace gap');
});

test('identity: the slipstream tows on either compound and through a swap', () => {
  for (const seed of [1, 2, 3]) {
    const seen = { tarmac: 0, gravel: 0 };
    let swapped = 0;
    const { h, s } = race({
      seed,
      policy: 'never',
      driver: tailgater,
      until: (state) => state.elapsed > 45,
      watch: (next, prev, n, g) => {
        if (next.draft > 0.5 && ready(next)) seen[next.tyre]++;
        if (swapped || next.draft < 0.8 || !ready(next) || seen.tarmac < 60) return;
        const after = tap(g, SWAP_KEY, tailgater(next));
        assert.equal(after.tyre, 'gravel');
        assert.ok(after.tyreSettle > 0);
        assert.ok(after.draft > 0.5, `the tow holds through the swap: ${after.draft}`);
        swapped = n;
      },
    });
    assert.ok(swapped > 0, `seed ${seed}: tucked in behind a car`);
    assert.ok(seen.tarmac >= 60 && seen.gravel >= 60, JSON.stringify(seen));
    assert.ok(count(h.sounds, 'tow') >= 1);
    assert.equal(s.health, 4, 'following closely is not a collision');
  }
});

test('identity: every cue of the voice is fired by a reachable event', () => {
  const heard = new Set();
  for (const policy of ['never', 'plan', 'inverse'])
    for (const seed of SEEDS) for (const name of full(policy, seed).h.sounds) heard.add(name);
  const fumble = open();
  tap(fumble.g);
  tap(fumble.g);
  for (const name of fumble.h.sounds) heard.add(name);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `${name} is shared or declared`);
  for (const cue of OWN_CUES) assert.ok(heard.has(cue), `${cue} was heard`);
  const stock = full('never', 1).h.sounds;
  assert.ok(count(stock, 'crunch') >= 1, 'tarmac tyres crunch onto the gravel');
  assert.ok(count(stock, 'gearUp') >= 4 && count(stock, 'gearUp') <= 40, 'a sparse engine note');
  for (const seed of SEEDS) {
    const { s, h } = full('plan', seed);
    if (s.phase === 'won')
      assert.equal(h.sounds.at(-2) === 'medal', !!s.medal, `seed ${seed}: the medal chime`);
    assert.ok(h.sounds.length < s.elapsed * 3, 'no more than a few sounds a second');
  }
});

test('identity: whenever the prompt offers a swap, pressing on that tick swaps', () => {
  const offering = ['start', 'ahead', 'wrong'];
  let offered = 0,
    refused = 0;
  for (const seed of [2, 5]) {
    const { h } = race({
      seed,
      policy: 'never',
      watch: (next, prev, n, g) => {
        if (next.phase !== 'playing') return;
        if (n % 5 !== 0 && n % 41 !== 0) return;
        const shown = drawn(g).some((line) => /SPACE/.test(line));
        assert.equal(shown, offering.includes(next.tyreHint), `frame ${n}: ${next.tyreHint}`);
        if (n % 41 !== 0) return;
        const after = tap(g, SWAP_KEY, laneDriver(next));
        if (after.phase !== 'playing') return;
        if (ready(next)) {
          assert.equal(after.tyre, otherTyre(next.tyre), `frame ${n}`);
          assert.equal(after.tyreSwaps, next.tyreSwaps + 1);
          offered += Number(shown);
        } else {
          assert.equal(after.tyre, next.tyre);
          assert.equal(after.tyreSwaps, next.tyreSwaps);
          assert.equal(next.tyreHint, 'settling');
          refused++;
        }
      },
    });
    assert.ok(h.ends.length <= 1);
  }
  assert.ok(offered >= 10, `${offered} offered swaps were taken`);
  assert.ok(refused >= 10, `${refused} presses landed inside a settling window`);
});

test('identity: the next surface is announced before it arrives, and a wrong set is flagged', () => {
  const hints = { en: new Set(), zh: new Set() };
  for (const lang of ['en', 'zh'])
    race({
      seed: 1,
      lang,
      policy: 'never',
      until: (s) => s.distance > 1100,
      watch: (next, prev, n, g) => {
        const section = routeSection(next.distance),
          ahead = routeSection(next.distance + LOOKAHEAD);
        if (next.tyreHint === 'ahead') {
          assert.notEqual(ahead, section);
          assert.equal(next.tyreTarget, ahead.ground);
          assert.equal(tyreSuits(next.tyre, ahead.ground), false);
        }
        if (next.tyreHint === 'wrong') {
          assert.equal(next.tyreTarget, section.ground);
          assert.ok(next.distance - section.start < WRONG_PROMPT);
        }
        if (n % 10 === 0) for (const line of drawn(g)) hints[lang].add(line);
        if (next.distance > 520 && next.distance < 900 && next.offroad === 0) {
          assert.equal(next.tyreFit, false);
          assert.match(next.status.en, /tarmac tyres slip on gravel/);
          assert.match(next.status.zh, /柏油胎在碎石上打滑/);
        }
      },
    });
  assert.ok(hints.en.has('GRAVEL AHEAD · SPACE: G TYRES'));
  assert.ok(hints.en.has('GRAVEL · SPACE: G TYRES'));
  assert.ok(hints.en.has('GRAVEL · WRONG TYRES'));
  assert.ok(!hints.en.has('NARROW BRIDGE AHEAD · SPACE: G TYRES'));
  assert.ok(hints.zh.has('前方碎石 · 空格换碎石胎'));
  assert.ok(hints.zh.has('碎石 · 空格换碎石胎'));
  assert.ok(hints.zh.has('碎石 · 轮胎不合'));
  const fitted = new Set();
  race({
    seed: 1,
    policy: 'plan',
    until: (s) => s.distance > 1100,
    watch: (next, prev, n, g) => {
      if (n % 10 === 0) for (const line of drawn(g)) fitted.add(line);
    },
  });
  assert.ok(fitted.has('GRAVEL · TYRES OK'));
  assert.ok([...fitted].some((line) => /TYRES SETTLING/.test(line)));
  assert.ok(!fitted.has('GRAVEL · SPACE: G TYRES'));
});

test('identity: the stage, badge and effects draw in both languages without touching the state', () => {
  for (const lang of ['en', 'zh'])
    for (const policy of ['plan', 'inverse']) {
      const lines = new Set(),
        sections = new Set();
      let skids = 0,
        tinted = 0;
      const { g, s } = race({
        seed: 3,
        lang,
        policy,
        watch: (next, prev, n, game) => {
          if (n % 12 !== 0 && next.tyreSettle === 0) return;
          const before = game.getState();
          for (const line of drawn(game)) lines.add(line);
          assert.deepEqual(game.getState(), before);
          sections.add(next.section);
          skids = Math.max(skids, next.skids.length);
          tinted += next.dust.filter((p) => p.tyre === 'gravel').length;
        },
      });
      assert.equal(sections.size, 6);
      assert.ok(skids > 0 && skids <= MAX_SKIDS, `${skids} skid marks`);
      assert.ok(tinted > 0, 'gravel tyres colour the dust');
      const all = [...lines];
      if (lang === 'zh') {
        assert.ok(all.some((line) => /磨合/.test(line)));
        assert.ok(all.some((line) => (policy === 'plan' ? /轮胎合适/ : /轮胎不合/).test(line)));
        assert.ok(all.some((line) => /空格换(柏油胎|碎石胎)/.test(line)));
        assert.ok(all.includes('终点'));
      } else {
        assert.ok(all.some((line) => /TYRES SETTLING/.test(line)));
        assert.ok(all.some((line) => (policy === 'plan' ? /TYRES OK/ : /WRONG TYRES/).test(line)));
        assert.ok(all.some((line) => /AHEAD · SPACE: [TG] TYRES/.test(line)));
        assert.ok(all.includes('FINISH'));
      }
      assert.notEqual(s.phase, 'playing');
      const after = drawn(g);
      assert.ok(
        !after.some((line) => /SPACE|空格|SETTLING|磨合/.test(line)),
        'no prompt after the end',
      );
    }
});

test('identity: a long seeded drive with random swaps stays finite, bounded and ends once', () => {
  for (const seed of [5, 6, 7, 8]) {
    const random = seeded(seed + 50),
      { g, h } = open({ seed });
    let s = g.getState(),
      swerve = [];
    for (let n = 0; n < HZ * 125 && s.phase === 'playing'; n++) {
      if (n % 90 === 0)
        swerve = random() < 0.2 ? [random() < 0.5 ? 'ArrowLeft' : 'ArrowRight'] : [];
      const keys = swerve.length && n % 90 < 25 ? ['ArrowUp', ...swerve] : laneDriver(s);
      g.update(1 / HZ, input(keys, random() < 0.03 ? [SWAP_KEY] : []));
      s = g.getState();
      if (n % 30 === 0) {
        finiteDeep(s);
        assert.ok(s.skids.length <= MAX_SKIDS);
        assert.ok(s.dust.length < 80);
        assert.ok(s.sparks.length <= 40 && s.popups.length <= 5);
        assert.ok(JSON.stringify(s).length < 40000);
        assert.ok(['tarmac', 'gravel'].includes(s.tyre));
        assert.ok(s.tyreSettle >= 0 && s.tyreSettle <= SETTLE.time);
        assert.ok(s.gear >= 0 && s.gear <= 5);
      }
    }
    assert.ok(s.tyreSwaps > 10, `${s.tyreSwaps} swaps`);
    assert.notEqual(s.phase, 'playing');
    assert.equal(h.ends.length, 1);
    const sounds = h.sounds.length;
    for (let n = 0; n < 30; n++) g.update(1 / HZ, input(['ArrowUp'], [SWAP_KEY]));
    assert.deepEqual(g.getState(), s, 'the swap is dead after the finish');
    assert.equal(h.sounds.length, sounds);
    assert.equal(h.ends.length, 1);
    const fresh = createGame(h.env).getState();
    assert.equal(fresh.tyre, 'tarmac');
    assert.equal(fresh.tyreSwaps, 0);
    assert.equal(fresh.tyreSettle, 0);
    assert.deepEqual(fresh.skids, []);
  }
});

test('identity: blind play with the swap key stays under the old cap and never medals', () => {
  const blind = [
    ['gravel set', 40, (n) => n === 0],
    ['swap every 5 s', 12, (n) => n % (HZ * 5) === 0],
    ['mashing', 12, (n) => n % 4 === 0],
    ['random presses', 12, (n, random) => random() < 0.01],
  ];
  for (const [name, seeds, press] of blind) {
    let finishes = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const { g, h } = open({ seed }),
        random = seeded(seed + 100);
      for (let n = 0; n < HZ * 125 && h.ends.length === 0; n++)
        g.update(1 / HZ, input(['ArrowUp'], press(n, random) ? [SWAP_KEY] : []));
      const end = g.getState();
      assert.notEqual(end.phase, 'playing', `${name}, seed ${seed}: the clock still ends the run`);
      assert.equal(h.ends.length, 1);
      assert.equal(end.medal, null, `${name}, seed ${seed}`);
      finishes += Number(end.phase === 'won');
    }
    assert.ok(finishes / seeds <= 0.25, `${name}: ${finishes} of ${seeds} finished`);
  }
});
