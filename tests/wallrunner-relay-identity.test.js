import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/wallrunner-relay.js';
import { COURSES, LEVEL_COUNT, PADS, SPRINGS } from '../src/games/wallrunner-relay-levels.js';
import { BATON, SPLITS } from '../src/games/wallrunner-relay-baton.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const COURSE_IDS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const FRAME_RATES = [30, 60, 120];
const OWN_CUES = ['sprint', 'handoff', 'coldpass', 'clatter', 'pickup', 'nopass', 'warn', 'relay'];
const CJK = /[㐀-鿿]/;
const OLD_GAME = [
  [453, 550, 0, 5],
  [626, 600, 0, 8],
  [749, 526, 0, 6],
  [741, 554, 0, 3],
  [326, 550, 4, 3],
  [287, 550, 1, 3],
  [401, 600, 0, 8],
  [603, 514, 0, 4],
  [403, 600, 3, 4],
  [516, 550, 0, 7],
  [561, 550, 0, 3],
  [418, 550, 3, 4],
  [545, 600, 0, 3],
  [834, 650, 0, 5],
  [526, 600, 0, 9],
  [640, 600, 3, 7],
  [499, 600, 0, 7],
  [850, 600, 0, 8],
  [877, 650, 0, 8],
  [789, 562, 0, 8],
  [472, 550, 0, 6],
  [477, 550, 0, 5],
  [434, 550, 0, 6],
  [322, 550, 4, 3],
  [510, 550, 0, 5],
  [414, 550, 0, 5],
  [486, 550, 0, 6],
  [447, 550, 0, 7],
  [653, 600, 0, 8],
  [638, 600, 0, 8],
];
const RESTING_MISSES = [5, 9, 11, 16, 24];
const OLD_GAME_LATE_REACTIONS = [
  [16, 1540, 600, 4, 3, 16],
  [18, 1950, 600, 4, 0, 22],
  [27, 486, 550, 0, 0, 6],
  [30, 1520, 600, 0, 9, 17],
];

function memoryStore(value) {
  const store = {
    value,
    unlocked: () => store.value,
    unlock(n) {
      store.value = Math.max(store.value, n);
    },
  };
  return store;
}
function open(course, { lang = 'en', seed = 1 } = {}) {
  const h = harness({ lang, seed }),
    g = createGame({ ...h.env, progress: memoryStore(course) });
  if (course > 1) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
const cleared = (s, course) => s.course > course || s.phase === 'won';
const passed = (s, course) => cleared(s, course) || s.phase === 'lost';
const centre = (s) => s.player.x + s.player.w / 2;

const GRAVITY = 900;
const RUN = 110;
const GROUND_ACCEL = 900;
const AIR_ACCEL = 450;
const FALL_SEEN = 290;
const SUBSTEPS = 4;
const mulberry = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let z = Math.imul(seed ^ (seed >>> 15), seed | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
};
const chalkOn = (o, top, bottom) => o.chalk.L.some(([a, b]) => b > top + 4 && a < bottom - 4);
function makeBot({ delay = 0, jitter = 0, lead = 3, seed = 1, restTo = 97, everyPad = false }) {
  const rng = mulberry(seed),
    aim = new Map(),
    pressedRight = [],
    memory = { clock: 0, pausedUntil: 0 };
  const aimFor = (key) => {
    if (!aim.has(key)) aim.set(key, (rng() * 2 - 1) * jitter);
    return aim.get(key);
  };
  return function decide(S, dt) {
    const p = S.player,
      solids = S.solids,
      now = memory.clock,
      lag = Math.round(delay / dt),
      held = ['KeyX'],
      pressed = [];
    memory.clock += dt;
    let ex = p.x,
      speed = p.vx;
    const accel = (p.ground ? GROUND_ACCEL : AIR_ACCEL) * (dt / SUBSTEPS);
    for (let k = Math.max(0, pressedRight.length - lag); !p.running && k < pressedRight.length; k++)
      for (let i = 0; i < SUBSTEPS; i++) {
        speed += Math.max(-accel, Math.min(accel, (pressedRight[k] ? RUN : 0) - speed));
        ex += speed * (dt / SUBSTEPS);
      }
    for (const o of solids)
      if (o.x >= p.x + p.w - 1 && o.y < p.y + p.h - 2 && o.y + o.h > p.y)
        ex = Math.min(ex, o.x - p.w);
    const flying = !p.ground && !p.running,
      ey = flying
        ? p.y + p.vy * delay + 0.5 * GRAVITY * delay * delay
        : p.y + (p.running ? p.vy * delay : 0),
      feet = ey + p.h,
      front = ex + p.w,
      feetThen = p.y + p.h;
    if (!p.ground && p.y > FALL_SEEN && p.vy > 300) memory.pausedUntil = now + delay + 0.1;
    if (now < memory.pausedUntil) {
      pressedRight.push(false);
      return input([], []);
    }
    const roofs = solids.filter((o) => !o.boundary),
      sup = roofs
        .filter(
          (o) =>
            ex + p.w > o.x &&
            ex < o.x + o.w &&
            (p.ground ? Math.abs(o.y - feetThen) < 1 : o.y >= feetThen - 1 && o.y <= feet + 1),
        )
        .sort((a, b) => a.y - b.y)[0],
      landed = Boolean(sup) && !p.running,
      pad = S.pads.find(
        (q) =>
          ex + p.w / 2 + (speed * speed) / (2 * GROUND_ACCEL) >= q.x0 &&
          ex + p.w / 2 <= q.x1 &&
          Math.abs(q.y - feet) < 8,
      ),
      leftWall = solids.find((o) => o.x + o.w <= ex + 1 && o.x + o.w >= ex - 45 && o.y < feet - 4),
      rightWall = solids
        .filter((o) => o.x >= front - 1 && o.x <= front + 45 && o.y < feet - 4)
        .sort((a, b) => a.x - b.x)[0],
      inShaft =
        leftWall &&
        rightWall &&
        !p.running &&
        feet > rightWall.y + 2 &&
        !chalkOn(rightWall, ey, feet),
      padBelow =
        everyPad &&
        S.pads.some(
          (q) =>
            !S.padsSeen.includes(q.id) &&
            q.y > feet + 4 &&
            ex + p.w / 2 >= q.x0 - 8 &&
            ex + p.w / 2 <= q.x1 + 8,
        );
    let jump = false;
    if (inShaft) jump = !(pad && S.energy < restTo) && S.energy > 12 && !padBelow;
    else if (landed) {
      const edge = sup.x + sup.w,
        next = roofs.filter((o) => o.x >= edge - 0.5 && o.x > sup.x).sort((a, b) => a.x - b.x)[0];
      if (next) {
        const gap = next.x - edge,
          rise = sup.y - next.y,
          toEdge = edge - front,
          walkOff = p.w + RUN * Math.sqrt((2 * Math.max(0, -rise)) / GRAVITY) >= gap + 2;
        if (gap > 0.5)
          jump =
            speed >= RUN - 10 &&
            toEdge <= lead + aimFor(`${sup.x}:${S.lives}`) &&
            !(rise < 0 && walkOff);
        else if (rise > 0) jump = !chalkOn(next, sup.y - p.h, sup.y) && toEdge <= 30;
      }
    }
    const waiting = Boolean(pad) && S.energy < restTo && (landed || inShaft);
    if (waiting) jump = false;
    else held.push('ArrowRight');
    pressedRight.push(!waiting);
    if (jump) pressed.push('Space');
    return input(held, pressed);
  };
}
const RACER = { restTo: 0, everyPad: true };
function playBot(course, { hz = 60, seconds = 100, delay = 0, lang = 'en', ...bot } = {}) {
  const { g, h } = open(course, { lang }),
    decide = makeBot({ delay, ...bot }),
    lag = Math.round(delay * hz),
    history = [];
  let frames = 0,
    lost = 0;
  for (; frames < seconds * hz; frames++) {
    const now = g.getState();
    if (passed(now, course)) break;
    history.push(now);
    g.update(1 / hz, decide(history[Math.max(0, history.length - 1 - lag)], 1 / hz));
    lost += Number(g.getState().lives < now.lives);
  }
  return { g, h, frames, lost, end: g.getState() };
}
function botUntil(g, stop, { hz = 60, seconds = 60, ...bot } = {}) {
  const decide = makeBot(bot);
  for (let i = 0; i < seconds * hz; i++) {
    const s = g.getState();
    if (stop(s)) return s;
    g.update(1 / hz, decide(s, 1 / hz));
  }
  return g.getState();
}
function hold(g, frames, held = [], pressed = [], hz = 60) {
  for (let i = 0; i < frames; i++) g.update(1 / hz, input(held, i === 0 ? pressed : []));
  return g.getState();
}
function holdUntil(g, stop, held = [], hz = 60, seconds = 30) {
  for (let i = 0; i < seconds * hz; i++) {
    const s = g.getState();
    if (stop(s)) return s;
    g.update(1 / hz, input(held));
  }
  return g.getState();
}
function fallOnce(g, right = 'ArrowRight') {
  return holdUntil(g, (s) => s.lives < 5, [right]);
}
function textCanvas() {
  const ctx = mockContext(),
    drawn = [];
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    drawn.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  return { ctx, drawn };
}
const widthOf = (text, size) =>
  [...text].reduce((sum, ch) => sum + (/[^\x00-\x7f]/.test(ch) ? size : size * 0.62), 0);
function assertFits(drawn, label) {
  for (const { text, x, y, size, align } of drawn) {
    const w = widthOf(text, size),
      left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    assert.ok(left >= 0 && left + w <= 480, `${label}: "${text}" spans ${left}..${left + w}`);
    assert.ok(y >= 0 && y + size <= 320, `${label}: "${text}" at y ${y}`);
    assert.ok(!/undefined|NaN|\[object/.test(text), `${label}: "${text}"`);
  }
}
function assertLanguage(drawn, lang) {
  for (const { text } of drawn)
    if (lang === 'en') assert.doesNotMatch(text, CJK, `English screen shows "${text}"`);
    else assert.doesNotMatch(text, /[A-Za-z]{3,}/, `Chinese screen shows "${text}"`);
}
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}

test('the signature and the voice are declared, bilingual and well formed', () => {
  assert.deepEqual(meta.signature.name, { en: 'Baton', zh: '接力棒' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.match(en, /split/);
  assert.match(en, /hot/);
  assert.match(en, /cold/);
  assert.match(en, /drops/);
  assert.match(en, /pick it up/);
  assert.match(zh, CJK);
  assert.doesNotMatch(en, CJK);
  assert.match(meta.description.en, /baton/);
  assert.match(meta.description.zh, /接力棒/);
  assert.match(meta.description.en, /25 spare energy/);
  assert.ok(meta.keys.some((k) => /Baton/.test(k.label.en) && /接力棒/.test(k.label.zh)));
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'square');
  assert.equal(meta.audio.pitch, 1.4);
  for (const cue of OWN_CUES) assert.ok(Array.isArray(meta.audio.cues[cue]), `cue ${cue}`);
  const own = Object.keys(meta.audio.cues).filter((name) => !Object.hasOwn(SHARED_SOUNDS, name));
  assert.deepEqual(own.sort(), [...OWN_CUES].sort());
  assert.ok(Object.hasOwn(meta.audio.cues, 'shoot'), 'the spring launch is re-voiced');
  assert.equal(meta.audio.cues.handoff.length, 3);
  assert.equal(meta.audio.cues.coldpass.length, 2);
});

test('every course has one split per leg, and each split is the slowest no-rest scripted run plus 15% and 0.6 s', () => {
  assert.equal(SPLITS.length, LEVEL_COUNT);
  assert.equal(BATON.splitFactor, 1.15);
  assert.equal(BATON.splitGrace, 0.6);
  for (const course of COURSE_IDS) {
    const row = SPLITS[course - 1],
      runs = FRAME_RATES.map((hz) => playBot(course, { hz, ...RACER }));
    assert.equal(row.length, PADS[course - 1].length, `course ${course} legs`);
    for (const [k, r] of runs.entries()) {
      const last = r.end.relay.last,
        label = `course ${course} @${FRAME_RATES[k]}`;
      assert.ok(cleared(r.end, course) && r.lost === 0, `${label} clears`);
      assert.equal(last.course, course);
      assert.deepEqual(
        last.marks,
        row.map(() => 'hot'),
        `${label} every hand-off clean`,
      );
      assert.ok(last.perfect && last.carried, `${label} perfect relay`);
      assert.equal(last.points, row.length * BATON.cleanPoints + BATON.relayBonus, label);
      last.times.forEach((t, i) =>
        assert.ok(t <= row[i], `${label} leg ${i + 1}: ${t} > ${row[i]}`),
      );
    }
    row.forEach((split, i) => {
      const slowest = Math.max(...runs.map((r) => r.end.relay.last.times[i])),
        bound = slowest * BATON.splitFactor + BATON.splitGrace;
      assert.ok(split >= bound - 1e-6, `course ${course} leg ${i + 1}: ${split} < ${bound}`);
      assert.ok(split <= bound + 0.1 + 1e-6, `course ${course} leg ${i + 1}: ${split} is loose`);
      assert.ok(Math.abs(split * 10 - Math.round(split * 10)) < 1e-9, 'whole tenths');
    });
  }
});

test('the springboard courses can only make their splits from the coils, and a launch leaves the hot reserve alone', () => {
  for (const course of COURSE_IDS.slice(20)) {
    const r = playBot(course, RACER);
    assert.ok(r.end.springJumps >= 1, `course ${course} launches from a coil`);
    assert.ok(r.end.relay.last.perfect, `course ${course} perfect with springs`);
    assert.ok(r.h.sounds.includes('shoot') && r.h.sounds.includes('handoff'));
  }
  const { g, h } = open(22);
  const first = botUntil(g, (s) => s.baton.pad === 1, RACER);
  assert.equal(first.baton.heat, 'hot');
  assert.equal(first.baton.reserve, BATON.hotReserve);
  const jumps = first.springJumps;
  const later = botUntil(g, (s) => s.springJumps > jumps, RACER);
  assert.ok(later.springJumps > jumps && later.baton.pad === 1);
  assert.equal(later.baton.reserve, BATON.hotReserve, 'a spring launch costs no spare energy');
  assert.equal(later.energy, 100);
  assert.equal(later.baton.heat, 'hot');
  const walker = open(22);
  const fell = fallOnce(walker.g);
  assert.equal(fell.lives, 4, 'walking off the first coil without a launch falls');
  assert.equal(fell.batonView.state, 'dropped');
  const spring = SPRINGS[21][0];
  assert.ok(fell.baton.x >= spring.x0 && fell.baton.x <= spring.x1, 'the baton lies on the coil');
  const back = holdUntil(walker.g, (s) => s.baton.carried, ['ArrowRight']);
  assert.ok(back.baton.carried && back.onSpring, 'picked up while standing on the springboard');
  walker.g.update(1 / 60, input(['ArrowRight'], ['Space']));
  assert.equal(
    walker.g.getState().springJumps,
    1,
    'the coil still launches a runner with the baton',
  );
  assert.ok(h.sounds.includes('shoot') && h.sounds.includes('handoff'));
});

test('skipping the optional shaft pad on course 9 is judged by the split the board shows', () => {
  const direct = playBot(9, { restTo: 0 }).end.relay.last;
  assert.deepEqual(direct.marks, ['hot', 'hot', 'hot'], 'the direct line hands off three times');
  assert.equal(direct.perfect, true);
  assert.equal(direct.points, 3 * BATON.cleanPoints + BATON.relayBonus);
  assert.ok(direct.times[1] <= SPLITS[8][1]);
  const { g } = open(9);
  botUntil(g, (s) => s.baton.pad === 1, { restTo: 0 });
  const waited = hold(g, Math.ceil(SPLITS[8][1] * 60) + 6);
  assert.equal(waited.batonView.late, true);
  assert.match(waited.status.en, /late/);
  const next = botUntil(g, (s) => s.baton.pad > 1, { restTo: 0 });
  assert.equal(next.baton.marks[1], 'cold', 'a late runner is cold whichever pad comes next');
  assert.equal(next.batonView.reserve, 0);
});

test('a course starts with the baton in hand and the clock waits for the first move', () => {
  const { g } = open(1);
  let s = g.getState();
  assert.equal(s.batonView.state, 'carried');
  assert.equal(s.batonView.heat, 'ready');
  assert.equal(s.batonView.running, false);
  assert.equal(s.batonView.limit, SPLITS[0][0]);
  assert.equal(s.batonView.left, SPLITS[0][0]);
  assert.deepEqual(s.splits, SPLITS[0]);
  assert.equal(s.batonView.legs, 2);
  assert.match(s.status.en, /Baton READY · 5\.5s/);
  assert.match(s.status.zh, /接力棒就绪 · 5\.5秒/);
  s = hold(g, 60 * 12);
  assert.equal(s.batonView.running, false, 'an idle runner never starts the clock');
  assert.equal(s.batonView.left, SPLITS[0][0]);
  assert.equal(s.lives, 5);
  s = hold(g, 30, ['ArrowRight']);
  assert.equal(s.batonView.running, true);
  assert.ok(Math.abs(s.batonView.left - (SPLITS[0][0] - 0.5)) < 0.01, `left ${s.batonView.left}`);
  const jumper = open(1);
  const up = hold(jumper.g, 6, [], ['Space']);
  assert.equal(up.batonView.running, true, 'a jump on the spot also fires the gun');
});

test('beating the split hands the baton off hot: 25 spare energy, 40 relay points, and the pad is still worth exactly 50', () => {
  for (const keys of [
    { right: 'ArrowRight', label: 'arrows and touch buttons' },
    { right: 'KeyD', label: 'A/D' },
  ]) {
    const { g, h } = open(1);
    const decide = makeBot(RACER);
    let s = g.getState();
    for (let i = 0; i < 600 && s.baton.pad === 0; i++) {
      const move = decide(s, 1 / 60);
      g.update(
        1 / 60,
        input(move.held('ArrowRight') ? [keys.right] : [], move.pressed('Space') ? ['Space'] : []),
      );
      s = g.getState();
    }
    assert.equal(s.baton.pad, 1, keys.label);
    assert.deepEqual(s.baton.marks, ['hot']);
    assert.ok(s.baton.times[0] <= SPLITS[0][0]);
    assert.equal(s.batonView.heat, 'hot');
    assert.equal(s.batonView.reserve, 25);
    assert.equal(s.baseScore, 50, 'the first pad is worth exactly 50');
    assert.equal(s.relay.points, 40);
    assert.equal(s.score, 90);
    assert.equal(s.baton.note, 'clean');
    assert.ok(s.sparks.length > 0 && s.sparks.every((spark) => spark.kind === 'hot'));
    assert.equal(h.sounds.at(-1), 'handoff');
    assert.ok(!h.sounds.includes('coldpass'));
    assert.match(s.status.en, /Baton HOT \+25 · 4\.5s/);
    assert.match(s.status.zh, /接力棒热 \+25 · 4\.5秒/);
    assert.equal(s.batonView.limit, SPLITS[0][1], 'the next split starts at the hand-off');
    assert.equal(s.batonView.anchor, true, 'the last leg runs to the beacon');
  }
});

test('arriving late still passes the baton, but cold: no spare energy, no points, same old score', () => {
  const { g, h } = open(1);
  hold(g, 1, ['ArrowRight']);
  let s = hold(g, 60 * 3);
  assert.equal(s.batonView.running, true);
  s = botUntil(g, (now) => now.baton.pad === 1, RACER);
  assert.deepEqual(s.baton.marks, ['cold']);
  assert.ok(s.baton.times[0] > SPLITS[0][0]);
  assert.equal(s.batonView.heat, 'cold');
  assert.equal(s.batonView.reserve, 0);
  assert.equal(s.baseScore, 50);
  assert.equal(s.relay.points, 0);
  assert.equal(s.score, 50);
  assert.equal(s.energy, 100);
  assert.equal(s.baton.note, 'cold');
  assert.equal(h.sounds.at(-1), 'coldpass');
  assert.ok(!h.sounds.includes('handoff'));
  assert.match(s.status.en, /Baton COLD · 4\.5s/);
  assert.match(s.status.zh, /接力棒冷 · 4\.5秒/);
  const end = botUntil(g, (now) => now.course === 2, RACER);
  assert.deepEqual(end.relay.last.marks, ['cold', 'hot']);
  assert.equal(end.relay.last.perfect, false, 'one cold hand-off spoils the relay bonus');
  assert.equal(end.relay.last.points, 40);
  assert.equal(end.relay.points, 40);
  assert.equal(end.baseScore, 550, 'the old course score is untouched');
});

test('the clock the HUD shows decides the hand-off: on time is hot and late is cold over 80 arrival ticks', () => {
  for (const hz of [60, 120]) {
    const base = open(1),
      direct = botUntil(base.g, (s) => s.baton.pad === 1, { hz, ...RACER }),
      spare = Math.round((SPLITS[0][0] - direct.baton.times[0]) * hz);
    let hot = 0,
      cold = 0;
    for (let wait = spare - 20; wait < spare + 20; wait++) {
      const { g } = open(1);
      hold(g, 1, ['ArrowRight'], [], hz);
      hold(g, wait, [], [], hz);
      const decide = makeBot(RACER);
      let before = g.getState(),
        s = before;
      for (let i = 0; i < hz * 20 && s.baton.pad === 0; i++) {
        before = s;
        g.update(1 / hz, decide(s, 1 / hz));
        s = g.getState();
      }
      const mark = s.baton.marks[0],
        label = `${hz} Hz wait ${wait}`;
      assert.equal(mark, s.baton.times[0] <= SPLITS[0][0] + 1e-9 ? 'hot' : 'cold', label);
      if (before.batonView.late)
        assert.equal(mark, 'cold', `${label}: the board already said late`);
      if (before.batonView.left > 1 / hz + 1e-6)
        assert.equal(mark, 'hot', `${label}: the board showed ${before.batonView.left}s left`);
      if (/late/.test(before.status.en)) assert.equal(mark, 'cold', label);
      hot += Number(mark === 'hot');
      cold += Number(mark === 'cold');
    }
    assert.ok(hot >= 10 && cold >= 10, `${hz} Hz saw ${hot} hot and ${cold} cold`);
  }
});

test('the hot reserve is real: the same reckless climb costs a cold runner a life while a hot runner is still on the wall', () => {
  const climb = (late) => {
    const { g, h } = open(3);
    if (late) {
      hold(g, 1, ['ArrowRight']);
      hold(g, 60 * 5);
    }
    const at = botUntil(g, (s) => s.baton.pad === 1, RACER);
    holdUntil(g, (s) => s.wallContact && s.player.vx === 0, ['ArrowRight']);
    const ready = hold(g, 30, ['ArrowRight']);
    let s = ready,
      frames = 0;
    const trace = [];
    for (; frames < 60 * 60 && s.lives === 5; frames++) {
      g.update(1 / 60, input(['ArrowRight', 'KeyX']));
      s = g.getState();
      trace.push({ energy: s.energy, reserve: s.baton.reserve, lives: s.lives });
    }
    return { h, at, ready, s, frames, trace };
  };
  const hot = climb(false),
    cold = climb(true);
  assert.equal(hot.at.baton.heat, 'hot');
  assert.equal(cold.at.baton.heat, 'cold');
  assert.equal(hot.ready.energy, 100);
  assert.equal(cold.ready.energy, 100);
  assert.equal(hot.ready.player.x, cold.ready.player.x);
  assert.equal(cold.s.lives, 4);
  assert.equal(cold.s.cause, 'energy');
  const then = hot.trace[cold.frames - 1];
  assert.equal(then.lives, 5, 'the hot runner is still alive when the cold one collapses');
  assert.equal(then.energy, 0);
  assert.ok(then.reserve > 0 && then.reserve < BATON.hotReserve, `reserve ${then.reserve}`);
  assert.ok(hot.frames > cold.frames + 60, `hot lasts ${hot.frames - cold.frames} frames longer`);
  assert.equal(hot.s.lives, 4, 'the reserve is finite');
  assert.equal(hot.s.cause, 'energy');
  assert.equal(hot.s.baton.reserve, 0);
  assert.equal(hot.s.batonView.state, 'dropped');
  assert.ok(hot.trace.every((step) => step.reserve <= BATON.hotReserve && step.reserve >= 0));
  assert.ok(cold.trace.every((step) => step.reserve === 0));
  assert.ok(hot.h.sounds.includes('sprint'), 'wall-running ticks');
  assert.ok(hot.h.sounds.filter((name) => name === 'sprint').length <= hot.frames / 15 + 8);
});

test('resting to full on a pad is safe but slow: it misses splits that a runner who leaves at once makes', () => {
  const missed = [];
  for (const course of COURSE_IDS) {
    const rest = playBot(course, { restTo: 97 }),
      go = playBot(course, { restTo: 0 });
    assert.ok(cleared(rest.end, course) && cleared(go.end, course));
    assert.ok(
      go.end.relay.last.marks.every((mark) => mark === 'hot'),
      `course ${course}`,
    );
    assert.ok(go.frames <= rest.frames);
    if (rest.end.relay.last.cold > 0) {
      missed.push(course);
      assert.ok(rest.frames > go.frames, `course ${course}: the rest costs time`);
      assert.ok(rest.end.relay.points < go.end.relay.points);
    }
  }
  assert.deepEqual(missed, RESTING_MISSES);
});

test('losing a life drops the baton on the last safe roof and the runner respawns on the pad without it', () => {
  const { g, h } = open(1);
  const s = fallOnce(g);
  const roof = COURSES[0].solids[1];
  assert.equal(s.lives, 4);
  assert.equal(s.batonView.state, 'dropped');
  assert.equal(s.baton.carried, false);
  assert.equal(s.baton.heat, 'cold');
  assert.equal(s.baton.drops, 1);
  assert.equal(s.baton.y, roof.y);
  assert.ok(s.baton.x >= roof.x + BATON.inset && s.baton.x <= roof.x + roof.w - BATON.inset);
  assert.equal(s.baton.x, roof.x + roof.w - BATON.inset, 'at the lip the runner left');
  assert.equal(s.onPad, true);
  assert.ok(Math.abs(centre(s) - 100) < 1);
  assert.ok(s.batonView.dx > 80 && Math.abs(s.batonView.dy) < 1);
  assert.match(s.status.en, /Baton DROPPED → 9m/);
  assert.match(s.status.zh, /接力棒掉落 → 9米/);
  assert.equal(s.baton.note, 'drop');
  assert.equal(h.sounds.at(-1), 'hit');
  const idle = hold(g, 30);
  assert.ok(h.sounds.includes('clatter'), 'the baton clatters after it lands');
  assert.equal(h.sounds.filter((name) => name === 'clatter').length, 1);
  assert.equal(idle.batonView.state, 'dropped');
  assert.equal(idle.batonView.running, true, 'the split clock keeps running');
  const waiting = hold(g, 60 * 8);
  assert.equal(waiting.baton.x, s.baton.x, 'a dropped baton stays put');
  assert.equal(waiting.batonView.late, true);
  assert.ok(!h.sounds.includes('warn') || waiting.batonView.late);
});

test('touching the dropped baton picks it up cold, by arrows, by A/D and from either side', () => {
  for (const [right, left] of [
    ['ArrowRight', 'ArrowLeft'],
    ['KeyD', 'KeyA'],
  ]) {
    const { g, h } = open(1);
    fallOnce(g, right);
    const near = holdUntil(g, (s) => s.baton.carried || centre(s) > 180, [right]);
    assert.equal(near.baton.carried, false, 'not picked up from a distance');
    const got = holdUntil(g, (s) => s.baton.carried, [right]);
    assert.ok(got.baton.carried);
    assert.ok(Math.abs(centre(got) - got.baton.x) <= BATON.reach + got.player.w / 2 + 2);
    assert.equal(got.batonView.heat, 'cold');
    assert.equal(got.batonView.reserve, 0);
    assert.equal(got.baton.note, 'pickup');
    assert.equal(h.sounds.at(-1), 'pickup');
    assert.match(got.status.en, /Baton COLD/);
    assert.match(got.status.zh, /接力棒冷/);
    assert.equal(got.lives, 4);
    const far = open(1);
    fallOnce(far.g, right);
    holdUntil(far.g, (s) => centre(s) >= 150, [right]);
    hold(far.g, 1, [right], ['Space']);
    const landed = holdUntil(far.g, (s) => s.player.ground && centre(s) > 230, [right]);
    assert.equal(landed.baton.carried, false, 'a jump from well before it clears the baton');
    assert.ok(landed.batonView.dx < 0, 'now the baton is behind');
    assert.match(landed.status.en, /Baton DROPPED ← \d+m/);
    holdUntil(far.g, (s) => centre(s) > 270, [right]);
    holdUntil(far.g, (s) => s.player.x <= 237, [left]);
    hold(far.g, 1, [left], ['Space']);
    const over = holdUntil(far.g, (s) => s.player.ground && centre(s) < 200, [left]);
    assert.equal(over.baton.carried, false);
    assert.ok(over.batonView.dx > 0, 'the jump back lands on the far side of it');
    const back = holdUntil(far.g, (s) => s.baton.carried, [right]);
    assert.ok(back.baton.carried, 'going back for it works');
    assert.equal(back.lives, 4);
  }
});

test('running on without the baton: pads refuse the hand-off once, still pay 50, and the course ends with no relay bonus', () => {
  const { g, h } = open(1);
  fallOnce(g);
  holdUntil(g, (s) => centre(s) >= 150, ['ArrowRight']);
  hold(g, 1, ['ArrowRight'], ['Space']);
  holdUntil(g, (s) => s.player.ground && centre(s) > 230, ['ArrowRight']);
  const pad = botUntil(g, (s) => s.onPad && s.checkpoint === 1, RACER);
  assert.equal(pad.baton.carried, false);
  assert.equal(pad.baton.pad, 0, 'no hand-off without the baton');
  assert.deepEqual(pad.baton.marks, []);
  assert.equal(pad.baseScore, 50);
  assert.equal(pad.score, 50);
  assert.equal(pad.baton.note, 'nobaton');
  assert.equal(h.sounds.filter((name) => name === 'nopass').length, 1);
  assert.match(pad.status.en, /Baton DROPPED ← \d+m/);
  hold(g, 20, ['ArrowLeft']);
  hold(g, 40, ['ArrowRight']);
  assert.equal(h.sounds.filter((name) => name === 'nopass').length, 1, 'refused once per pad');
  const fetch = open(1);
  fallOnce(fetch.g);
  holdUntil(fetch.g, (s) => centre(s) >= 150, ['ArrowRight']);
  hold(fetch.g, 1, ['ArrowRight'], ['Space']);
  holdUntil(fetch.g, (s) => s.player.ground && centre(s) > 230, ['ArrowRight']);
  holdUntil(fetch.g, (s) => centre(s) > 270, ['ArrowRight']);
  holdUntil(fetch.g, (s) => s.player.x <= 237, ['ArrowLeft']);
  hold(fetch.g, 1, ['ArrowLeft'], ['Space']);
  holdUntil(fetch.g, (s) => s.player.ground && centre(s) < 200, ['ArrowLeft']);
  holdUntil(fetch.g, (s) => s.baton.carried, ['ArrowRight']);
  const fetched = botUntil(fetch.g, (s) => s.course === 2, RACER);
  assert.deepEqual(fetched.relay.last.marks, ['cold', 'hot'], 'the detour costs the split');
  assert.equal(fetched.relay.last.carried, true);
  assert.equal(fetched.relay.last.points, 40);
  const end = botUntil(g, (s) => s.course === 2, RACER);
  assert.equal(end.relay.last.carried, false);
  assert.equal(end.relay.last.perfect, false);
  assert.equal(end.relay.last.points, 0);
  assert.equal(end.relay.points, 0);
  assert.equal(end.baseScore, 550);
  assert.equal(end.score, 550);
  assert.equal(end.batonView.state, 'carried', 'the next course starts with a baton again');
  assert.equal(end.batonView.heat, 'ready');
  assert.ok(!h.sounds.includes('relay'));
});

test('a second lost life leaves a dropped baton where it lies, and a fall beside it gives it straight back', () => {
  const { g } = open(1);
  const first = fallOnce(g);
  hold(g, 60, []);
  holdUntil(g, (s) => centre(s) >= 150, ['ArrowRight']);
  hold(g, 1, ['ArrowRight'], ['Space']);
  holdUntil(g, (s) => s.player.ground && centre(s) > 230, ['ArrowRight']);
  const again = holdUntil(g, (s) => s.lives < 4, ['ArrowRight']);
  assert.equal(again.lives, 3);
  assert.equal(again.baton.drops, 1);
  assert.equal(again.baton.x, first.baton.x);
  assert.equal(again.baton.y, first.baton.y);
  assert.equal(again.batonView.state, 'dropped');
  const needle = open(15);
  const pad = PADS[14][1],
    at = botUntil(needle.g, (s) => s.baton.pad === 1, RACER);
  assert.equal(pad.x1 - pad.x0, 26, 'a pad on a 30 px roof');
  assert.equal(at.batonView.heat, 'hot');
  const fell = holdUntil(needle.g, (s) => s.lives < 5, ['ArrowRight']);
  assert.equal(fell.batonView.state, 'dropped');
  assert.equal(fell.batonView.reserve, 0);
  assert.ok(Math.abs(fell.batonView.dx) < BATON.reach + fell.player.w / 2);
  const after = hold(needle.g, 2);
  assert.ok(after.baton.carried, 'the baton fell at the runner’s feet and is picked straight up');
  assert.equal(after.batonView.heat, 'cold');
  assert.equal(after.baton.drops, 1);
  assert.equal(after.baton.note, 'pickup');
  assert.equal(after.baton.pad, 1, 'the hand-off already made still stands');
});

test('a greedy runner who shuttles over every pad cannot stall a course or earn more than its relay cap', () => {
  for (const course of COURSE_IDS) {
    const { g, h } = open(course),
      decide = makeBot(RACER),
      cap = SPLITS[course - 1].length * BATON.cleanPoints + BATON.relayBonus;
    let s = g.getState(),
      shuttle = 0,
      seen = 1;
    for (let frame = 0; frame < 60 * 150 && !passed(s, course); frame++) {
      if (s.padsSeen.length > seen) {
        seen = s.padsSeen.length;
        shuttle = 48;
      }
      if (shuttle > 0) {
        shuttle--;
        g.update(1 / 60, input([Math.floor(shuttle / 8) % 2 ? 'ArrowLeft' : 'ArrowRight']));
      } else g.update(1 / 60, decide(s, 1 / 60));
      s = g.getState();
      assert.ok(s.baton.marks.length <= SPLITS[course - 1].length || s.course !== course);
    }
    assert.ok(passed(s, course), `course ${course} still ends`);
    const earned = s.relay.last?.course === course ? s.relay.last.points : s.relay.points;
    assert.ok(earned <= cap, `course ${course} earned ${earned} of ${cap}`);
    assert.ok(h.ends.length <= 1);
  }
});

test('hand-offs cannot be farmed: each pad passes the baton once and relay points are capped per course', () => {
  const { g } = open(2);
  const at = botUntil(g, (s) => s.baton.pad === 1, RACER);
  assert.equal(at.relay.points, 40);
  for (let lap = 0; lap < 6; lap++) {
    hold(g, 25, ['ArrowLeft']);
    hold(g, 25, ['ArrowRight']);
  }
  let s = g.getState();
  assert.equal(s.relay.points, 40);
  assert.equal(s.baton.pad, 1);
  assert.deepEqual(s.baton.marks, ['hot']);
  assert.equal(s.baseScore, 50);
  assert.equal(s.batonView.reserve, BATON.hotReserve, 'the reserve is not topped up either');
  s = botUntil(g, (now) => now.course === 3, RACER);
  const cap = SPLITS[1].length * BATON.cleanPoints + BATON.relayBonus;
  assert.ok(s.relay.last.points <= cap);
  assert.equal(s.relay.last.marks.length, SPLITS[1].length);
  for (const course of COURSE_IDS) {
    const best = SPLITS[course - 1].length * BATON.cleanPoints + BATON.relayBonus;
    assert.ok(best <= 4 * 40 + 150, `course ${course} relay cap ${best}`);
  }
});

test('a runner who rests like the old scripted player gets the old game: same frames, score, kicks and jumps', () => {
  for (const course of COURSE_IDS) {
    const r = playBot(course, { restTo: 97 }),
      [frames, score, kicks, jumps] = OLD_GAME[course - 1];
    assert.equal(r.frames, frames, `course ${course} frames`);
    assert.equal(r.end.baseScore, score, `course ${course} score`);
    assert.equal(r.end.kicks, kicks, `course ${course} kicks`);
    assert.equal(r.end.jumps, jumps, `course ${course} jumps`);
    assert.equal(r.end.score, score + r.end.relay.points, 'relay points are tallied apart');
  }
  for (const [course, frames, score, lost, kicks, jumps] of OLD_GAME_LATE_REACTIONS) {
    const r = playBot(course, { delay: 0.25, jitter: 8, lead: 4, seed: 2 });
    assert.deepEqual(
      [r.frames, r.end.baseScore, r.lost, r.end.kicks, r.end.jumps],
      [frames, score, lost, kicks, jumps],
    );
  }
});

test('the baton gives the same result at 30, 60 and 120 Hz for the same timed inputs', () => {
  const runs = FRAME_RATES.map((hz) => {
    const { g } = open(3);
    for (let frame = 0; frame < hz * 16; frame++) {
      const t = frame / hz,
        tap = [0.5, 1.2, 1.7, 5.4, 6.1, 9.0, 11.5].some((at) => Math.abs(t - at) < 0.5 / hz),
        resting = t >= 3 - 1e-9 && t < 3.5 - 1e-9;
      g.update(1 / hz, input(resting ? [] : ['ArrowRight', 'KeyX'], tap ? ['Space'] : []));
    }
    return g.getState();
  });
  for (const s of runs.slice(1)) {
    const a = runs[0];
    assert.ok(Math.abs(s.player.x - a.player.x) < 1e-6);
    assert.ok(Math.abs(s.player.y - a.player.y) < 1e-6);
    assert.ok(Math.abs(s.energy - a.energy) < 1e-6);
    assert.equal(s.lives, a.lives);
    assert.equal(s.batonView.state, a.batonView.state);
    assert.equal(s.batonView.heat, a.batonView.heat);
    assert.equal(s.baton.pad, a.baton.pad);
    assert.deepEqual(s.baton.marks, a.baton.marks);
    assert.equal(s.baton.drops, a.baton.drops);
    assert.equal(s.relay.points, a.relay.points);
    assert.ok(Math.abs(s.baton.clock - a.baton.clock) < 1e-6);
    assert.ok(Math.abs(s.baton.x - a.baton.x) < 1e-6);
    assert.ok(Math.abs(s.baton.reserve - a.baton.reserve) < 1e-6);
  }
  const perfect = FRAME_RATES.map((hz) => playBot(14, { hz, ...RACER }).end.relay);
  for (const relay of perfect) {
    assert.equal(relay.points, perfect[0].points);
    assert.deepEqual(relay.last.marks, perfect[0].last.marks);
    relay.last.times.forEach((t, i) => assert.ok(Math.abs(t - perfect[0].last.times[i]) < 0.05));
  }
});

test('the baton resets on a new course and a new instance, and relay points carry through the run', () => {
  const { g, h } = open(1);
  let s = botUntil(g, (now) => now.course === 2, RACER);
  assert.equal(s.relay.last.course, 1);
  assert.equal(s.relay.last.perfect, true);
  assert.equal(s.relay.points, 2 * BATON.cleanPoints + BATON.relayBonus);
  assert.equal(h.sounds.at(-1), 'relay', 'a perfect relay has its own fanfare');
  assert.equal(s.batonView.state, 'carried');
  assert.equal(s.batonView.heat, 'ready');
  assert.equal(s.batonView.reserve, 0, 'the spare energy does not carry into the next course');
  assert.equal(s.batonView.running, false);
  assert.equal(s.baton.pad, 0);
  assert.deepEqual(s.baton.marks, []);
  assert.deepEqual(s.baton.times, []);
  assert.equal(s.baton.drops, 0);
  assert.deepEqual(s.sparks, []);
  assert.deepEqual(s.splits, SPLITS[1]);
  s = botUntil(g, (now) => now.course === 3, RACER);
  assert.equal(s.relay.perfects, 2);
  assert.equal(s.relay.points, 5 * BATON.cleanPoints + 2 * BATON.relayBonus);
  assert.equal(s.score, s.baseScore + s.relay.points);
  const fresh = createGame(harness().env).getState();
  assert.equal(fresh.relay.points, 0);
  assert.equal(fresh.relay.last, null);
  assert.equal(fresh.batonView.heat, 'ready');
  assert.equal(fresh.score, 0);
  const dropped = open(1);
  fallOnce(dropped.g);
  const retry = createGame(harness().env).getState();
  assert.equal(retry.batonView.state, 'carried');
  assert.equal(retry.lives, 5);
});

test('the split warning blips in the last second, twice at most, and never after the split has gone', () => {
  const { g, h } = open(1);
  hold(g, 1, ['ArrowRight']);
  hold(g, Math.round((SPLITS[0][0] - 1.2) * 60));
  assert.ok(!h.sounds.includes('warn'));
  hold(g, 30);
  assert.equal(h.sounds.filter((name) => name === 'warn').length, 1);
  hold(g, 60 * 4);
  assert.equal(h.sounds.filter((name) => name === 'warn').length, 2);
  const s = g.getState();
  assert.equal(s.batonView.late, true);
  assert.equal(s.batonView.left, 0);
  assert.match(s.status.en, /Baton READY · late/);
  assert.match(s.status.zh, /接力棒就绪 · 超时/);
});

test('the final score is the old score plus the relay tally, reported once', () => {
  const win = playBot(LEVEL_COUNT, RACER);
  assert.equal(win.end.phase, 'won');
  assert.equal(win.h.ends.length, 1);
  assert.equal(win.end.relay.last.perfect, true);
  assert.equal(win.end.score, win.end.baseScore + win.end.relay.points);
  assert.equal(win.h.ends[0].score, win.end.score);
  assert.equal(win.h.sounds.at(-1), 'win');
  assert.ok(win.h.sounds.includes('relay'));
  const frozen = JSON.stringify(win.g.getState());
  win.g.update(1 / 60, input(['ArrowRight'], ['Space']));
  assert.equal(JSON.stringify(win.g.getState()), frozen);
  const lose = open(1);
  botUntil(lose.g, (s) => s.baton.pad === 1, RACER);
  for (let i = 0; i < 60 * 60 && lose.h.ends.length === 0; i++)
    lose.g.update(1 / 60, input(['ArrowRight']));
  assert.equal(lose.h.ends.length, 1);
  assert.equal(lose.h.ends[0].won, false);
  assert.equal(lose.h.ends[0].score, 50 + 40);
  assert.equal(lose.g.getState().batonView.state, 'dropped');
  assert.equal(lose.h.sounds.at(-1), 'lose');
  lose.g.draw(mockContext());
});

test('every sound the game makes is declared and each new cue is reached by play', () => {
  const heard = new Set();
  const listen = (h) => h.sounds.forEach((name) => heard.add(name));
  listen(playBot(3, RACER).h);
  listen(playBot(22, RACER).h);
  const late = open(1);
  hold(late.g, 1, ['ArrowRight']);
  hold(late.g, 60 * 6);
  botUntil(late.g, (s) => s.course === 2, RACER);
  listen(late.h);
  const drop = open(1);
  fallOnce(drop.g);
  hold(drop.g, 30);
  holdUntil(drop.g, (s) => s.baton.carried, ['ArrowRight']);
  listen(drop.h);
  const skip = open(1);
  fallOnce(skip.g);
  holdUntil(skip.g, (s) => centre(s) >= 150, ['ArrowRight']);
  hold(skip.g, 1, ['ArrowRight'], ['Space']);
  botUntil(skip.g, (s) => s.onPad && s.checkpoint === 1, RACER);
  listen(skip.h);
  for (const cue of [...OWN_CUES, 'shoot', 'coin', 'hit', 'move']) assert.ok(heard.has(cue), cue);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `${name} is shared or declared`);
});

test('the baton, the timing board and every relay message draw and fit in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const seen = [];
    const shoot = (g, label) => {
      const { ctx, drawn } = textCanvas();
      g.draw(ctx);
      assertFits(drawn, `${lang} ${label}`);
      assertLanguage(drawn, lang);
      seen.push(...drawn.map((d) => d.text));
      return drawn.map((d) => d.text);
    };
    const start = open(1, { lang });
    const opening = shoot(start.g, 'opening');
    assert.ok(opening.includes(lang === 'en' ? 'SPLIT' : '分段'));
    assert.ok(opening.some((text) => text.startsWith(lang === 'en' ? 'BATON: beat' : '接力棒：')));
    assert.ok(opening.includes(COURSES[0].tip[lang]), 'the course tip is still shown');
    botUntil(start.g, (s) => s.baton.pad === 1, RACER);
    const clean = shoot(start.g, 'clean');
    assert.ok(clean.some((text) => text.startsWith(lang === 'en' ? 'CLEAN HAND-OFF' : '漂亮交接')));
    for (let i = 0; i < 40; i++) {
      start.g.update(1 / 60, input(['ArrowRight']));
      if (i % 4 === 0) shoot(start.g, 'sparks');
    }
    botUntil(start.g, (s) => s.course === 2, RACER);
    const banner = shoot(start.g, 'banner');
    assert.ok(banner.includes(lang === 'en' ? 'COURSE CLEAR!' : '赛道完成！'));
    assert.ok(banner.includes(lang === 'en' ? 'PERFECT RELAY +230' : '完美接力 +230'));
    const late = open(1, { lang });
    hold(late.g, 1, ['ArrowRight']);
    hold(late.g, 60 * 6);
    shoot(late.g, 'late');
    botUntil(late.g, (s) => s.baton.pad === 1, RACER);
    const cold = shoot(late.g, 'cold');
    assert.ok(cold.some((text) => text.startsWith(lang === 'en' ? 'COLD HAND-OFF' : '冷交接')));
    botUntil(late.g, (s) => s.course === 2, RACER);
    assert.ok(
      shoot(late.g, 'partial').includes(
        lang === 'en' ? 'RELAY 1/2 CLEAN +40' : '漂亮交接 1/2 · +40',
      ),
    );
    const drop = open(1, { lang });
    fallOnce(drop.g);
    const dropped = shoot(drop.g, 'dropped');
    assert.ok(
      dropped.some((text) => text.startsWith(lang === 'en' ? 'BATON DROPPED' : '接力棒掉了')),
    );
    hold(drop.g, 60 * 4);
    const lying = shoot(drop.g, 'lying');
    assert.ok(
      lying.some((text) => text.startsWith(lang === 'en' ? 'Baton dropped' : '接力棒掉落')),
    );
    holdUntil(drop.g, (s) => centre(s) >= 150, ['ArrowRight']);
    hold(drop.g, 1, ['ArrowRight'], ['Space']);
    const away = botUntil(drop.g, (s) => s.onPad && s.checkpoint === 1, RACER);
    assert.equal(away.baton.carried, false);
    const refused = shoot(drop.g, 'refused');
    assert.ok(refused.some((text) => text.startsWith(lang === 'en' ? 'No baton' : '没有接力棒')));
    assert.ok(
      refused.some((text) => (lang === 'en' ? /^\d+m$/ : /^\d+米$/).test(text)),
      'an off-screen baton has an edge arrow with its distance',
    );
    botUntil(drop.g, (s) => s.course === 2, RACER);
    assert.ok(
      shoot(drop.g, 'no baton').some((text) =>
        text.startsWith(lang === 'en' ? 'NO BATON AT THE BEACON' : '没带接力棒冲线'),
      ),
    );
    const pick = open(1, { lang });
    fallOnce(pick.g);
    holdUntil(pick.g, (s) => s.baton.carried, ['ArrowRight']);
    assert.ok(
      shoot(pick.g, 'pickup').some((text) =>
        text.startsWith(lang === 'en' ? 'Baton recovered' : '捡回接力棒'),
      ),
    );
    for (const course of [3, 9, 16, 22, 30]) {
      const play = open(course, { lang }),
        decide = makeBot({ delay: 0.25, jitter: 8, lead: 4, restTo: 60 }),
        history = [];
      for (let frame = 0; frame < 60 * 30; frame++) {
        const now = play.g.getState();
        if (passed(now, course)) break;
        history.push(now);
        play.g.update(1 / 60, decide(history[Math.max(0, history.length - 15)], 1 / 60));
        if (frame % 20 === 0) shoot(play.g, `course ${course}`);
      }
    }
    assert.ok(seen.every((text) => !/undefined|NaN/.test(text)));
  }
});

test('a long seeded run with the baton in play stays finite and bounded and ends at most once', () => {
  for (const seed of [3, 11, 29]) {
    const { g, h } = open(1, { seed, lang: seed % 2 ? 'en' : 'zh' }),
      rng = seeded(seed * 31),
      decide = makeBot({ ...RACER, seed }),
      ctx = mockContext();
    let wild = 0,
      keys = [];
    for (let frame = 0; frame < 60 * 150; frame++) {
      const s = g.getState();
      if (frame % 200 === 0) wild = rng() < 0.45 ? 40 + Math.floor(rng() * 60) : 0;
      if (wild > 0) {
        wild--;
        if (frame % 10 === 0)
          keys = [['ArrowLeft'], ['ArrowRight', 'KeyX'], [], ['KeyD'], ['KeyA', 'KeyX']][
            Math.floor(rng() * 5)
          ];
        g.update(rng() < 0.05 ? 1 / 30 : 1 / 60, input(keys, rng() < 0.2 ? ['Space'] : []));
      } else g.update(1 / 60, decide(s, 1 / 60));
      if (frame % 25) continue;
      const now = g.getState();
      finiteDeep(now);
      JSON.parse(JSON.stringify(now));
      assert.ok(now.sparks.length <= 48 && now.streak.length <= 30 && now.trail.length <= 40);
      assert.ok(now.cues.length <= 4);
      assert.ok(now.baton.marks.length <= now.batonView.legs);
      assert.ok(now.baton.times.length <= now.batonView.legs);
      assert.ok(now.baton.reserve >= 0 && now.baton.reserve <= BATON.hotReserve);
      assert.ok(now.batonView.left >= 0 && now.batonView.left <= now.batonView.limit);
      assert.ok(now.relay.points >= 0 && now.score === now.baseScore + now.relay.points);
      assert.ok(['ready', 'hot', 'cold'].includes(now.batonView.heat));
      if (now.batonView.state === 'dropped') {
        assert.equal(now.batonView.reserve, 0);
        const roof = now.solids.find(
          (o) =>
            !o.boundary && now.baton.x >= o.x && now.baton.x <= o.x + o.w && o.y === now.baton.y,
        );
        assert.ok(roof, 'a dropped baton always lies on a roof');
      }
      g.draw(ctx);
      if (now.phase !== 'playing') break;
    }
    assert.ok(h.ends.length <= 1);
    const known = voiceSounds(meta.audio);
    for (const name of new Set(h.sounds)) assert.ok(known.includes(name), name);
  }
});

test('blind play over fourteen seeds wins under 5% of runs and earns almost no relay points', () => {
  const random = (seed) => {
    const rng = seeded(seed);
    let keys = [];
    return (frame) => {
      if (frame % 12 === 0)
        keys = [['ArrowLeft'], ['ArrowRight', 'KeyX'], [], ['ArrowRight'], ['ArrowRight', 'KeyX']][
          Math.floor(rng() * 5)
        ];
      return input(keys, rng() < 0.2 ? ['Space'] : []);
    };
  };
  const rhythm = (period) => (frame) => {
    const t = frame / 60,
      first = Math.abs(t - Math.floor(t / period + 1e-9) * period) < 0.5 / 60;
    return input(['ArrowRight', 'KeyX'], first ? ['Space'] : []);
  };
  const makers = [
    () => () => input(),
    () => () => input([], ['Space']),
    ...Array.from({ length: 14 }, (_, i) => () => random(i + 7)),
    ...[0.4, 0.75, 1.5].map((period) => () => rhythm(period)),
  ];
  let wins = 0,
    points = 0,
    clean = 0,
    runs = 0;
  for (const course of COURSE_IDS.slice(2))
    for (const make of makers) {
      const { g } = open(course),
        policy = make();
      for (let frame = 0; frame < 60 * 45; frame++) {
        g.update(1 / 60, policy(frame));
        if (frame % 30 === 0 && passed(g.getState(), course)) break;
      }
      const s = g.getState();
      runs++;
      wins += Number(cleared(s, course));
      points += s.relay.points;
      clean += s.relay.clean;
    }
  assert.equal(runs, 28 * 19);
  assert.ok(wins / runs <= 0.05, `blind wins ${wins}/${runs}`);
  assert.ok(points / runs < 10, `blind relay points per run ${points / runs}`);
  assert.ok(clean / runs < 0.5, `blind clean hand-offs per run ${clean / runs}`);
});
