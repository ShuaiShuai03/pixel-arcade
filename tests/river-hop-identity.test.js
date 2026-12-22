import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, createRiverState, stepRiver, meta } from '../src/games/river-hop.js';
import {
  LEVELS,
  LEVEL_COUNT,
  STONE_HOLD,
  STONE_UNDER,
  TURTLE_DIVE,
  TURTLE_CYCLE,
  riverLanes,
} from '../src/games/river-hop-levels.js';
import {
  FROGLET_REACH,
  FROGLET_CLIMB,
  FROGLET_EDGE,
  FROGLET_SPOTS,
  frogletSpot,
} from '../src/games/river-hop-froglet.js';
import { escortCue, escortStatus } from '../src/games/river-hop-text.js';
import { drawRiver, ESCORT_RIGHT, ESCORT_SIZE } from '../src/games/river-hop-draw.js';
import { THEMES } from '../src/games/river-hop-scene.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const LEVEL_NUMBERS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const CJK = /[一-鿿]/;
const OWN_CUES = ['croak', 'plop', 'splash', 'peep', 'escort', 'forlorn'];
const ROW = 28,
  TOP = 34,
  center = (row) => TOP + row * ROW + 14;

const FLIGHT = 0.24,
  HOP_PX = 24,
  FEET_HALF = 11,
  SAMPLE = 0.03,
  BOT_REACH = FROGLET_REACH - 3,
  BOT_CLIMB = FROGLET_CLIMB + 0.06,
  STONE_LIMIT = STONE_HOLD - 0.3,
  MARGINS = [
    { feet: 5, car: 10 },
    { feet: 3, car: 6 },
    { feet: 2, car: 3 },
  ],
  KEYS = [
    { dx: 0, dy: -1, key: 'ArrowUp' },
    { dx: -1, dy: 0, key: 'ArrowLeft' },
    { dx: 1, dy: 0, key: 'ArrowRight' },
    { dx: 0, dy: 1, key: 'ArrowDown' },
  ];
const cycleOf = (t, lane) => ((t % lane.cycle) + lane.cycle) % lane.cycle;
const ferryAt = (lane, t) =>
  lane.ferry.center + lane.ferry.amp * Math.sin((t * 2 * Math.PI) / lane.ferry.period);
function laneVelocity(lane, t) {
  if (lane.kind !== 'ferry') return lane.speed;
  const { amp, period } = lane.ferry;
  return ((amp * 2 * Math.PI) / period) * Math.cos((t * 2 * Math.PI) / period);
}
function deckAt(lane, obj, from, t) {
  if (lane.kind === 'ferry') return ferryAt(lane, t);
  const x = obj.x + lane.speed * (t - from);
  if (!lane.span) return x;
  const lo = -obj.w - 24;
  return lo + ((((x - lo) % lane.span) + lane.span) % lane.span);
}
function buildModel(obs, margin) {
  const lanes = new Map(obs.lanes.map((l) => [l.row, l])),
    from = obs.time,
    q = obs.froglet,
    perchLane = lanes.get(q.row),
    perch = q.state === 'waiting' ? perchLane?.objects.find((o) => o.id === q.deck) : null,
    laneHit = (row, x, t) => {
      const lane = lanes.get(row);
      return (
        lane &&
        !lane.water &&
        lane.objects.some((o) => {
          const left = deckAt(lane, o, from, t);
          return x + 7 + margin.car > left && x - 7 - margin.car < left + o.w;
        })
      );
    },
    onDeck = (row, x, t) => {
      const lane = lanes.get(row);
      if (!lane || (lane.kind === 'turtles' && cycleOf(t, lane) >= 6.45)) return false;
      return lane.objects.some((o) => {
        if (o.under > 0 && t < from + o.under + 0.1) return false;
        const left = deckAt(lane, o, from, t);
        return x - FEET_HALF - margin.feet >= left && x + FEET_HALF + margin.feet <= left + o.w;
      });
    },
    onFreePad = (x) =>
      [0, 1, 2, 3].some(
        (n) =>
          !obs.homes.includes(n) &&
          x - FEET_HALF - 5 >= n * 120 + 18 &&
          x + FEET_HALF + 5 <= n * 120 + 102,
      ),
    standable = (row, x, t) => {
      if (x < 14 || x > 466) return false;
      if (row === 9 || row === 4) return true;
      if (row === 0) return onFreePad(x);
      return lanes.get(row)?.water ? onDeck(row, x, t) : !laneHit(row, x, t);
    },
    drift = (row, t, to) => {
      const lane = lanes.get(row);
      if (!lane?.water) return 0;
      return lane.kind === 'ferry' ? ferryAt(lane, to) - ferryAt(lane, t) : lane.speed * (to - t);
    },
    stones = (row) => lanes.get(row)?.kind === 'stones',
    frogletX = (t) => (perch ? deckAt(perchLane, perch, from, t) + q.offset : 0),
    meets = (row, x, t) => {
      if (!perch || row !== q.row) return false;
      const left = deckAt(perchLane, perch, from, t);
      return (
        x - FEET_HALF >= left &&
        x + FEET_HALF <= left + perch.w &&
        Math.abs(left + q.offset - x) <= BOT_REACH
      );
    };
  return {
    lanes,
    laneHit,
    standable,
    drift,
    stones,
    frogletX,
    meets,
    perchRow: perch ? q.row : null,
  };
}
function stay(model, row, x, t, until, since = t) {
  if (model.stones(row) && until - since > STONE_LIMIT) return null;
  let at = x;
  for (let tau = t; tau < until - 1e-9;) {
    const next = Math.min(until, tau + SAMPLE);
    at += model.drift(row, tau, next);
    tau = next;
    if (!model.standable(row, at, tau)) return null;
  }
  return at;
}
function hopFrom(model, node, move, lockedUntil) {
  const lane = model.lanes.get(node.row),
    carried = lane?.water ? laneVelocity(lane, node.t) : 0,
    row = node.row + move.dy;
  if (row < 0 || row > 9) return null;
  const landing = node.x + carried * FLIGHT + move.dx * HOP_PX;
  if (landing < 14 || landing > 466) return null;
  for (let tau = SAMPLE; tau <= FLIGHT + 1e-9; tau += SAMPLE) {
    const x = node.x + carried * tau + (move.dx * HOP_PX * tau) / FLIGHT,
      fraction = tau / FLIGHT,
      rows = [fraction < 0.25 ? null : row, fraction > 0.85 ? null : node.row];
    if (rows.some((r) => r !== null && model.laneHit(r, x, node.t + tau))) return null;
  }
  if (!model.standable(row, landing, node.t + FLIGHT)) return null;
  const x = stay(model, row, landing, node.t + FLIGHT, lockedUntil),
    since = move.dy === 0 && model.stones(row) ? node.since : node.t + FLIGHT;
  if (model.stones(row) && lockedUntil - since > STONE_LIMIT) return null;
  if (x === null) return null;
  const met = !node.carry && model.meets(row, landing, node.t + FLIGHT) ? node.t + FLIGHT : null;
  return { row, x, t: lockedUntil, since, carry: node.carry, met };
}
function pushHeap(heap, node) {
  heap.push(node);
  for (let i = heap.length - 1; i > 0;) {
    const parent = (i - 1) >> 1;
    if (heap[parent].f <= heap[i].f) break;
    [heap[parent], heap[i]] = [heap[i], heap[parent]];
    i = parent;
  }
}
function popHeap(heap) {
  const top = heap[0],
    last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    for (let i = 0; ;) {
      const l = 2 * i + 1,
        r = l + 1;
      let m = i;
      if (l < heap.length && heap[l].f < heap[m].f) m = l;
      if (r < heap.length && heap[r].f < heap[m].f) m = r;
      if (m === i) break;
      [heap[m], heap[i]] = [heap[i], heap[m]];
      i = m;
    }
  }
  return top;
}
function planEscort(model, obs, now, frog, lock, escort) {
  const free = [0, 1, 2, 3].filter((n) => !obs.homes.includes(n)).map((n) => n * 120 + 60),
    open = [],
    seen = new Set(),
    limit = now + Math.min(30, obs.timeLeft - 1),
    want = escort && model.perchRow !== null,
    cost = (n) => {
      if (!want || n.carry)
        return 0.5 * n.t + n.row * 0.6 + Math.min(...free.map((c) => Math.abs(n.x - c))) / 60;
      const gap = n.met === null ? Math.min(480, Math.abs(n.x - model.frogletX(n.t))) / 60 : 0;
      return 0.5 * n.t + (Math.abs(n.row - model.perchRow) + model.perchRow) * 0.6 + gap + 2;
    },
    push = (n) => pushHeap(open, { ...n, f: cost(n) });
  push({ ...frog, t: now, path: [] });
  for (let expanded = 0; open.length && expanded < 60000; expanded++) {
    const node = popHeap(open),
      stood = model.stones(node.row) ? Math.round((node.t - node.since) * 5) : 0;
    if (!node.carry && node.met !== null && node.t - node.met >= BOT_CLIMB) {
      node.carry = true;
      node.met = null;
      if (node.path.length)
        node.path = [...node.path.slice(0, -1), { ...node.path.at(-1), carry: true }];
    }
    const stage = node.carry ? 2 : node.met !== null ? 1 : 0,
      key = `${node.row}:${Math.round(node.x / 4)}:${Math.round(node.t * 10)}:${stood}:${stage}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (node.row === 0) {
      if (!want || node.carry) return node.path;
      continue;
    }
    if (node.t > limit) continue;
    const waited = stay(model, node.row, node.x, node.t, node.t + 0.1, node.since);
    if (waited !== null) push({ ...node, x: waited, t: node.t + 0.1 });
    for (const move of KEYS) {
      const next = hopFrom(model, node, move, node.t + lock);
      if (next)
        push({ ...next, path: [...node.path, { key: move.key, at: node.t, carry: next.carry }] });
    }
  }
  return null;
}
function escortBot({ hz, delay = 0, escort = true }) {
  const lag = Math.round(delay * hz),
    history = [],
    lock = 0.32 + delay;
  let sent = null,
    schedule = null,
    retryAt = -1;
  return (state) => {
    history.push(state);
    const obs = history[Math.max(0, history.length - 1 - lag)],
      none = input();
    const ready =
      obs.phase === 'playing' &&
      obs.spawnDelay === 0 &&
      obs.transition === 0 &&
      !obs.needsRelease &&
      obs.frog.grounded &&
      obs.frog.pose !== 'rescued';
    if (!ready) {
      schedule = null;
      return none;
    }
    if (sent?.level === obs.level && obs.time < sent.time + 0.3) return none;
    const now = obs.time + delay,
      carrying = obs.froglet.state === 'riding',
      missed = schedule?.carry && obs.froglet.state === 'waiting';
    if (schedule && (schedule.lives !== obs.lives || missed)) schedule = null;
    if (!schedule || schedule.level !== obs.level || schedule.rescued !== obs.rescued) {
      if (obs.totalTime < retryAt) return none;
      let path = null;
      for (const margin of MARGINS) {
        const model = buildModel(obs, margin),
          stone = obs.lanes
            .find((l) => l.kind === 'stones' && l.row === obs.frog.row)
            ?.objects.find((o) => o.load > 0),
          beside = !carrying && model.meets(obs.frog.row, obs.frog.x, obs.time),
          frog = {
            row: obs.frog.row,
            x: obs.frog.x + model.drift(obs.frog.row, obs.time, now),
            since: obs.time - (stone?.load ?? 0),
            carry: carrying,
            met: beside ? obs.time - obs.froglet.climb : null,
          };
        path = planEscort(model, obs, now, frog, lock, escort);
        if (path) break;
      }
      if (!path) {
        retryAt = obs.totalTime + 0.5;
        return none;
      }
      schedule = {
        level: obs.level,
        rescued: obs.rescued,
        lives: obs.lives,
        path: [...path],
        carry: carrying,
      };
    }
    const step = schedule.path[0];
    if (!step || now + 1e-9 < step.at) return none;
    schedule = { ...schedule, path: schedule.path.slice(1), carry: step.carry };
    sent = { level: obs.level, time: now };
    return input([step.key], [step.key]);
  };
}

function open(level = 1, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  if (level > 1) h.env.progress = { unlocked: () => level, unlock() {} };
  const g = createGame(h.env);
  if (level > 1) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
function play(g, act, { hz = 60, until, limit = 200 }) {
  let frames = 0;
  for (; frames < limit * hz; frames++) {
    const state = g.getState();
    if (state.phase !== 'playing' || until(state)) break;
    g.update(1 / hz, act(state, frames));
  }
  return { seconds: frames / hz, state: g.getState() };
}
const carried = (state) => state.froglet.state === 'riding';
const settled = (state) => state.froglet.state === 'home' || state.froglet.state === 'lost';
function escortRun(level, { hz = 60, delay = 0, escort = true, whole = false } = {}) {
  const { g, h } = open(level),
    bot = escortBot({ hz, delay, escort });
  let lives = 4,
    lost = 0,
    last = g.getState();
  const result = play(g, bot, {
    hz,
    limit: 300,
    until: (state) => {
      lost += Math.max(0, lives - state.lives);
      lives = state.lives;
      if (state.level !== level) return true;
      last = state;
      return !whole && (escort ? settled(state) : state.homes.length > 0);
    },
  });
  if (result.state.phase === 'won') last = result.state;
  return { g, h, lost, last, seconds: result.seconds, state: result.state };
}
const tapper = (taps, hz) => (state, frame) => {
  const tap = taps.find((t) => Math.round(t.at * hz) === frame);
  return tap ? input([tap.key], [tap.key]) : input();
};
const FIRST_PICKUP = [5, 5.4, 5.8, 6.2, 6.6, 7];
const firstPickupTaps = (key) => FIRST_PICKUP.map((at) => ({ at, key }));
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}
function place(s, row, x) {
  Object.assign(s.frog, {
    x,
    y: center(row),
    row,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    support: null,
    hop: null,
  });
  s.spawnDelay = 0;
  s.needsRelease = false;
}
function perchOf(s) {
  const lane = s.lanes.find((l) => l.row === s.froglet.row),
    deck = lane.objects.find((o) => o.id === s.froglet.deck);
  return { lane, deck };
}
function stillCrossing(level, time = 0) {
  const s = createRiverState(level);
  for (const lane of s.lanes) if (!lane.water) lane.objects = [];
  s.time = time;
  const { lane, deck } = perchOf(s);
  if (lane.kind === 'logs' || lane.kind === 'turtles') {
    lane.speed = 0;
    deck.x = 200;
  }
  stepRiver(s, 1e-6, input());
  return { s, lane, deck: perchOf(s).deck };
}
function simulate(s, seconds, hz = 120, keys = () => input()) {
  for (let n = 0; n < Math.round(seconds * hz); n++) stepRiver(s, 1 / hz, keys(n, s));
}

test('identity: the signature and the voice are declared, well formed and as assigned', () => {
  assert.deepEqual(meta.signature.name, { en: 'Froglet escort', zh: '护送小蛙' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && zh !== en);
  assert.match(en, /beside the froglet/i);
  assert.match(en, /half a second/i);
  assert.match(en, /double/i);
  assert.match(en, /lose that frog/i);
  assert.match(zh, /小蛙/);
  assert.match(zh, /半秒/);
  assert.match(zh, /翻倍/);
  assert.match(zh, /走丢/);
  assert.equal(meta.audio.wave, 'triangle');
  assert.equal(meta.audio.pitch, 1.6);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.deepEqual(
    Object.keys(meta.audio.cues).filter((name) => !Object.hasOwn(SHARED_SOUNDS, name)),
    OWN_CUES,
  );
  assert.match(meta.description.en, /froglet/i);
  assert.match(meta.description.zh, /小蛙/);
  const escortKey = meta.keys.find((k) => /froglet/i.test(k.label.en));
  assert.ok(escortKey && CJK.test(escortKey.label.zh));
  assert.equal(escortKey.keys, 'Arrows / WASD');
  assert.deepEqual(meta.touchControls.map((c) => c.code).toSorted(), [
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
  ]);
});

test('identity: six taps of Up, by arrow, touch code or W, land beside the froglet and it climbs on in half a second', () => {
  assert.ok(meta.touchControls.some((c) => c.code === 'ArrowUp'));
  const finals = ['ArrowUp', 'KeyW'].map((key) => {
    const { g, h } = open(1),
      fresh = g.getState();
    assert.equal(fresh.froglet.state, 'waiting');
    assert.equal(fresh.froglet.kind, 'logs');
    assert.equal(fresh.froglet.row, 3);
    assert.equal(fresh.froglet.climb, 0);
    assert.equal(fresh.escorts, 0);
    assert.match(fresh.status.en, /Froglet waiting on the log/);
    assert.match(fresh.status.zh, /小蛙在木头上等着/);
    const act = tapper(firstPickupTaps(key), 60),
      landed = play(g, act, { until: (s) => s.froglet.climb > 0 });
    assert.ok(landed.seconds > 7.2 && landed.seconds < 7.4, `landed at ${landed.seconds}`);
    assert.equal(landed.state.frog.row, 3);
    assert.equal(landed.state.froglet.state, 'waiting');
    assert.ok(Math.abs(landed.state.froglet.x - landed.state.frog.x) <= FROGLET_REACH);
    assert.match(landed.state.status.en, /Hold still/);
    assert.match(landed.state.status.zh, /别动/);
    assert.ok(!h.sounds.includes('peep'));
    const aboard = play(g, () => input(), { until: carried });
    assert.ok(
      Math.abs(aboard.seconds - FROGLET_CLIMB) <= 2 / 60,
      `the climb took ${aboard.seconds}s`,
    );
    assert.equal(aboard.state.froglet.climb, 0);
    assert.equal(aboard.state.froglet.x, aboard.state.frog.x);
    assert.equal(aboard.state.froglet.y, aboard.state.frog.y);
    assert.equal(aboard.state.lives, 4);
    assert.equal(aboard.state.score, 60);
    assert.equal(h.sounds.filter((name) => name === 'peep').length, 1);
    assert.match(aboard.state.status.en, /Froglet aboard/);
    assert.match(aboard.state.status.zh, /小蛙在背上/);
    for (let i = 0; i < 30; i++) g.update(1 / 60, input());
    const riding = g.getState();
    assert.equal(riding.froglet.x, riding.frog.x);
    assert.ok(riding.frog.x > aboard.state.frog.x, 'the log carries both of them');
    return riding;
  });
  assert.deepEqual(finals[0], finals[1]);
});

test('identity: an escorted home pays its pad bonus twice, and the plain route pays it once', () => {
  for (const level of [1, 5, 12, 21, 30])
    for (const escort of [true, false]) {
      const { g, h } = open(level),
        bot = escortBot({ hz: 60, escort });
      let before = g.getState();
      play(g, bot, {
        until: (state) => {
          if (state.rescued > 0) return true;
          before = state;
          return false;
        },
      });
      const after = g.getState(),
        gained = after.score - before.score - (before.minRow > 0 ? 10 : 0),
        pads = [0, 1 / 60].map((dt) => 250 + Math.floor(before.timeLeft - dt + 1e-8) * 5),
        label = `crossing ${level}, escort ${escort}`;
      assert.equal(after.rescued, 1, label);
      assert.equal(after.lives, 4, label);
      if (escort) {
        assert.equal(before.froglet.state, 'riding', label);
        assert.equal(after.froglet.state, 'home', label);
        assert.equal(after.froglet.home, after.homes[0], label);
        assert.ok(pads.includes(after.froglet.bonus), `${label}: bonus ${after.froglet.bonus}`);
        assert.equal(gained, 2 * after.froglet.bonus, label);
        assert.equal(after.escorts, 1, label);
        assert.equal(h.sounds.at(-1), 'escort', label);
        assert.ok(!h.sounds.includes('coin'), label);
        assert.match(after.status.en, new RegExp(`Froglet home: \\+${after.froglet.bonus}`));
        assert.match(after.status.zh, new RegExp(`护送奖励 \\+${after.froglet.bonus}`));
      } else {
        assert.equal(after.froglet.state, 'waiting', label);
        assert.equal(after.froglet.bonus, 0, label);
        assert.ok(pads.includes(gained), `${label}: gained ${gained}`);
        assert.equal(after.escorts, 0, label);
        assert.equal(h.sounds.at(-1), 'coin', label);
        assert.ok(!h.sounds.includes('escort') && !h.sounds.includes('peep'), label);
      }
    }
});

test('identity: the detour is a real cost: over thirty crossings the escort route is slower and earns a smaller pad', () => {
  let slower = 0,
    escortSeconds = 0,
    plainSeconds = 0,
    escortScore = 0,
    plainScore = 0;
  for (const level of LEVEL_NUMBERS) {
    const escort = escortRun(level),
      plain = escortRun(level, { escort: false });
    assert.equal(escort.state.froglet.state, 'home', `crossing ${level}`);
    assert.equal(plain.state.homes.length, 1, `crossing ${level}`);
    if (escort.seconds > plain.seconds) slower++;
    escortSeconds += escort.seconds;
    plainSeconds += plain.seconds;
    escortScore += escort.state.score;
    plainScore += plain.state.score;
  }
  assert.ok(slower >= 20, `the escort was slower on ${slower} crossings`);
  assert.ok(escortSeconds > plainSeconds + 30, `${escortSeconds}s against ${plainSeconds}s`);
  assert.ok(escortScore > plainScore * 1.6, `${escortScore} against ${plainScore}`);
});

test('identity: a frog lost while carrying loses the froglet for the crossing, whatever the cause', () => {
  const splash = open(1);
  play(splash.g, tapper(firstPickupTaps('ArrowUp'), 60), { until: carried });
  const drowned = play(
    splash.g,
    (state, frame) => (frame % 30 === 0 ? input(['ArrowLeft'], ['ArrowLeft']) : input()),
    { until: (s) => s.lives < 4, limit: 20 },
  ).state;
  assert.equal(drowned.lives, 3);
  assert.equal(drowned.lastCause, 'water');
  assert.equal(drowned.froglet.state, 'lost');
  assert.equal(drowned.froglet.bonus, 0);
  assert.equal(drowned.escorts, 0);
  assert.equal(splash.h.sounds.at(-1), 'forlorn');
  assert.ok(!splash.h.sounds.includes('splash'), 'one cue covers the frog and the froglet');
  assert.match(drowned.status.en, /Froglet lost for this crossing/);
  assert.match(drowned.status.zh, /小蛙已走丢/);
  const bot = escortBot({ hz: 60 });
  let before = splash.g.getState();
  play(splash.g, bot, {
    until: (state) => {
      if (state.rescued > 0) return true;
      before = state;
      return false;
    },
  });
  const home = splash.g.getState();
  assert.equal(home.froglet.state, 'lost', 'it does not come back for the next frog');
  assert.ok(home.score - before.score <= 10 + 250 + 45 * 5, 'the pad pays once');
  assert.equal(home.escorts, 0);
  assert.ok(!splash.h.sounds.includes('escort'));

  const timeout = open(1);
  play(timeout.g, tapper(firstPickupTaps('ArrowUp'), 60), { until: carried });
  const started = timeout.g.getState().totalTime;
  let stepped = false;
  play(
    timeout.g,
    () => {
      const keys = stepped ? input() : input(['ArrowDown'], ['ArrowDown']);
      stepped = true;
      return keys;
    },
    { until: (s) => s.lives < 4, limit: 60 },
  );
  const late = timeout.g.getState();
  assert.equal(late.lastCause, 'time');
  assert.equal(late.frog.row, 4);
  assert.ok(late.totalTime - started > 30);
  assert.equal(late.froglet.state, 'lost');
  assert.equal(timeout.h.sounds.at(-1), 'forlorn');

  const road = createRiverState(1);
  place(road, 6, 240);
  road.froglet.state = 'riding';
  const lane = road.lanes.find((l) => l.row === 6);
  lane.speed = 0;
  lane.objects = [{ id: 'car', x: 230, w: 40 }];
  stepRiver(road, 1 / 60, input());
  assert.equal(road.lastCause, 'traffic');
  assert.equal(road.froglet.state, 'lost');
  assert.deepEqual(road.events, ['stray']);
});

test('identity: a frog lost without the froglet leaves it waiting where it was', () => {
  const { g, h } = open(1),
    spot = g.getState().froglet;
  play(g, () => input(['ArrowUp'], ['ArrowUp']), { until: (s) => s.lives < 4, limit: 20 });
  const state = g.getState();
  assert.equal(state.lives, 3);
  assert.equal(state.froglet.state, 'waiting');
  assert.equal(state.froglet.deck, spot.deck);
  assert.equal(state.froglet.climb, 0);
  assert.ok(!h.sounds.includes('forlorn'));
});

test('identity: out of reach, too brief or already settled, nothing is picked up and nothing is paid', () => {
  for (const level of [1, 6, 12, 25]) {
    const { s, deck } = stillCrossing(level),
      q = s.froglet,
      far = q.offset > deck.w / 2 ? deck.x + 11 : deck.x + deck.w - 11;
    assert.ok(Math.abs(far - q.x) > FROGLET_REACH, `crossing ${level} has room to stand apart`);
    place(s, q.row, far);
    const score = s.score;
    simulate(s, 1.2);
    assert.equal(s.froglet.state, 'waiting', `crossing ${level}`);
    assert.equal(s.froglet.climb, 0, `crossing ${level}`);
    assert.equal(s.score, score);
    assert.equal(escortCue(s).tone, 'near');
    assert.match(escortCue(s).en, far < q.x ? /SIDESTEP RIGHT/ : /SIDESTEP LEFT/);
    assert.match(escortCue(s).zh, far < q.x ? /向右挪一步/ : /向左挪一步/);
  }
  for (const [gap, taken] of [
    [FROGLET_REACH - 0.01, true],
    [FROGLET_REACH + 0.01, false],
    [-FROGLET_REACH + 0.01, true],
    [-FROGLET_REACH - 0.01, false],
  ]) {
    const { s } = stillCrossing(1);
    place(s, 3, s.froglet.x + gap);
    simulate(s, FROGLET_CLIMB + 0.05);
    assert.equal(s.froglet.state, taken ? 'riding' : 'waiting', `gap ${gap}`);
  }
  const brief = stillCrossing(1).s;
  place(brief, 3, brief.froglet.x + 10);
  simulate(brief, FROGLET_CLIMB - 0.05);
  assert.ok(brief.froglet.climb > FROGLET_CLIMB - 0.1);
  stepRiver(brief, 1 / 120, input([], ['ArrowLeft']));
  assert.equal(brief.froglet.climb, 0, 'hopping away starts the climb over');
  simulate(brief, 0.3);
  assert.equal(brief.frog.grounded, true);
  assert.ok(Math.abs(brief.froglet.x - brief.frog.x) <= FROGLET_REACH);
  assert.equal(brief.froglet.state, 'waiting');
  assert.ok(brief.froglet.climb > 0 && brief.froglet.climb < 0.1);
  simulate(brief, FROGLET_CLIMB);
  assert.equal(brief.froglet.state, 'riding', 'the second stay is long enough');
  for (const state of ['home', 'lost']) {
    const { s } = stillCrossing(1);
    s.froglet.state = state;
    place(s, 3, s.froglet.x);
    simulate(s, 2);
    assert.equal(s.froglet.state, state);
    assert.equal(s.froglet.climb, 0);
    assert.equal(s.score, 0);
    assert.equal(s.escorts, 0);
  }
});

test('identity: one escort a crossing: the other three homes pay once and the bonus never repeats', () => {
  const run = escortRun(1, { whole: true }),
    last = run.last,
    state = run.state;
  assert.equal(state.level, 2);
  assert.equal(last.homes.length, 4);
  assert.equal(last.froglet.state, 'home');
  assert.equal(last.escorts, 1);
  assert.equal(run.h.sounds.filter((name) => name === 'escort').length, 1);
  assert.equal(run.h.sounds.filter((name) => name === 'peep').length, 1);
  assert.equal(run.h.sounds.filter((name) => name === 'coin').length, 3);
  assert.ok(last.score <= 4 * (90 + 475) + 475 + 500);
  const { g } = open(1);
  play(g, escortBot({ hz: 60 }), { until: settled });
  const paid = g.getState();
  assert.equal(paid.froglet.state, 'home');
  for (let i = 0; i < 60 * 8; i++)
    g.update(1 / 60, i % 40 === 0 ? input(['ArrowUp'], ['ArrowUp']) : input());
  const later = g.getState();
  assert.equal(later.froglet.state, 'home');
  assert.equal(later.froglet.bonus, paid.froglet.bonus);
  assert.equal(later.escorts, 1);
  assert.ok(later.score - paid.score <= 90, 'only row progress is scored afterwards');
});

test('identity: a new crossing, a crossing picked from the select and a new game each start with their own froglet', () => {
  const run = escortRun(1, { whole: true }),
    next = run.state;
  assert.equal(next.level, 2);
  assert.equal(next.froglet.state, 'waiting');
  assert.equal(next.froglet.row, frogletSpot(2).row);
  assert.equal(next.froglet.deck, frogletSpot(2).deck);
  assert.equal(next.froglet.offset, frogletSpot(2).offset);
  assert.equal(next.froglet.bonus, 0);
  assert.equal(next.froglet.home, null);
  assert.equal(next.escorts, 1, 'the run total carries over');
  assert.equal(next.escortLesson, false, 'the lesson is not repeated in the same run');
  for (const level of [1, 9, 24, 30]) {
    const fresh = open(level).g.getState(),
      spot = frogletSpot(level);
    assert.equal(fresh.froglet.state, 'waiting');
    assert.equal(fresh.froglet.deck, spot.deck);
    assert.equal(fresh.froglet.kind, spot.kind);
    assert.equal(fresh.froglet.x, spot.x);
    assert.equal(fresh.froglet.y, center(spot.row));
    assert.equal(fresh.escorts, 0);
    assert.equal(fresh.escortLesson, true);
    assert.deepEqual(fresh.events, []);
  }
  const lost = open(1);
  play(lost.g, tapper(firstPickupTaps('ArrowUp'), 60), { until: carried });
  play(lost.g, () => input(), { until: (s) => s.lives < 4, limit: 60 });
  assert.equal(lost.g.getState().froglet.state, 'lost');
  assert.equal(open(1).g.getState().froglet.state, 'waiting');
});

test('identity: every crossing places its froglet from the level table, on a deck with room beside it', () => {
  assert.equal(FROGLET_SPOTS.length, LEVEL_COUNT);
  const kinds = new Set();
  for (const level of LEVEL_NUMBERS) {
    const spot = frogletSpot(level),
      lane = riverLanes(level).find((l) => l.row === spot.row),
      deck = lane.objects.find((o) => o.id === spot.deck);
    assert.deepEqual(spot, frogletSpot(level), 'placement is a pure function of the level');
    assert.ok(lane.water && deck, `crossing ${level}`);
    assert.equal(spot.kind, lane.kind);
    assert.ok(spot.offset >= FROGLET_EDGE && spot.offset <= deck.w - FROGLET_EDGE, `${level}`);
    assert.equal(LEVELS[level - 1].lanes[FROGLET_SPOTS[level - 1][0]].kind !== 'car', true);
    kinds.add(spot.kind);
  }
  assert.deepEqual([...kinds].toSorted(), ['ferry', 'logs', 'stones', 'turtles']);
  for (const level of LEVEL_NUMBERS.slice(20))
    assert.ok(riverLanes(level).some((l) => l.kind === 'stones'));
  const onStones = LEVEL_NUMBERS.filter((level) => frogletSpot(level).kind === 'stones');
  assert.ok(onStones.length >= 5 && onStones.every((level) => level > 20));
});

test('identity: a planned route reaches and delivers the froglet on every crossing, then clears it, at 60 Hz', () => {
  for (const level of LEVEL_NUMBERS) {
    const run = escortRun(level, { whole: true }),
      label = `crossing ${level}`;
    assert.equal(run.last.froglet.state, 'home', label);
    assert.equal(run.last.homes.length, 4, label);
    assert.equal(run.lost, 0, `${label} lost frogs`);
    assert.ok(run.seconds < 150, `${label} took ${run.seconds}s`);
    assert.equal(run.state.phase, level === LEVEL_COUNT ? 'won' : 'playing', label);
    assert.equal(run.h.ends.length, level === LEVEL_COUNT ? 1 : 0, label);
  }
});

test('identity: a reaction-limited escort (0.25 s and 0.35 s) still delivers on every crossing at 30 and 120 Hz', () => {
  for (const [hz, delay] of [
    [30, 0.25],
    [120, 0.35],
  ])
    for (const level of LEVEL_NUMBERS) {
      const run = escortRun(level, { hz, delay }),
        label = `crossing ${level} at ${hz} Hz, ${delay}s`;
      assert.equal(run.state.froglet.state, 'home', label);
      assert.ok(run.lost <= 1, `${label}: lost ${run.lost}`);
    }
});

test('identity: a player who never stops beside the froglet plays the old game for the old score', () => {
  const { g, h } = open(1),
    bot = escortBot({ hz: 60, escort: false }),
    frames = [];
  let pads = 0,
    before = g.getState();
  play(
    g,
    (state) => {
      if (state.rescued > before.rescued) {
        const allowed = [0, 1 / 60].map((dt) => 250 + Math.floor(before.timeLeft - dt + 1e-8) * 5),
          gained = state.score - before.score - 10 - (state.homes.length === 4 ? 500 : 0);
        assert.ok(allowed.includes(gained), `home ${state.rescued} paid ${gained}`);
        pads += gained;
      }
      assert.equal(state.froglet.state, 'waiting');
      before = state;
      const keys = bot(state);
      frames.push(KEYS.map((k) => k.key).find((key) => keys.pressed(key)) ?? null);
      return keys;
    },
    { until: (state) => state.level !== 1 },
  );
  const done = g.getState();
  assert.equal(done.level, 2);
  assert.equal(done.lives, 4);
  assert.equal(done.escorts, 0);
  assert.equal(done.score, 4 * 90 + pads + 500, 'rows, four single pads and the clear bonus');
  assert.ok(!h.sounds.some((name) => ['peep', 'escort', 'forlorn'].includes(name)));
  const withFroglet = createRiverState(1),
    without = createRiverState(1);
  without.froglet.state = 'lost';
  for (const [n, key] of frames.entries()) {
    const keys = key ? input([key], [key]) : input();
    stepRiver(withFroglet, 1 / 60, keys);
    stepRiver(without, 1 / 60, keys);
    if (n % 30 && key === null) continue;
    for (const field of ['score', 'lives', 'level', 'rescued', 'time', 'timeLeft', 'minRow'])
      assert.equal(withFroglet[field], without[field], `${field} at frame ${n}`);
    assert.deepEqual(withFroglet.frog, without.frog);
    assert.deepEqual(withFroglet.homes, without.homes);
    assert.deepEqual(withFroglet.lanes, without.lanes);
    assert.deepEqual(withFroglet.lastImpulse, without.lastImpulse);
  }
  assert.equal(withFroglet.level, 2);
  assert.equal(withFroglet.score, done.score);
});

test('identity: carrying changes no hop: impulse, flight and landing are the same with a froglet aboard', () => {
  const plain = createRiverState(1),
    laden = createRiverState(1);
  laden.froglet.state = 'riding';
  for (const s of [plain, laden]) for (const lane of s.lanes) if (!lane.water) lane.objects = [];
  for (let n = 0; n < 200; n++) {
    const keys = n % 40 === 0 ? input([], [n % 80 ? 'ArrowLeft' : 'ArrowUp']) : input();
    stepRiver(plain, 1 / 120, keys);
    stepRiver(laden, 1 / 120, keys);
    assert.deepEqual(laden.frog, plain.frog);
    assert.deepEqual(laden.lastImpulse, plain.lastImpulse);
    assert.equal(laden.froglet.x, laden.frog.x);
    assert.equal(laden.froglet.y, laden.frog.y);
  }
  assert.ok(plain.lastImpulse.source);
  assert.equal(laden.score, plain.score);
});

test('identity: the same escort taps give the same result at 30, 60 and 120 Hz', () => {
  for (const level of [1, 16, 24]) {
    const recorded = [],
      { g: source } = open(level),
      bot = escortBot({ hz: 30, delay: 0.25 });
    for (let frame = 0; frame < 30 * 40; frame++) {
      const state = source.getState();
      if (state.level !== level || state.phase !== 'playing') break;
      const keys = bot(state),
        key = KEYS.map((k) => k.key).find((k) => keys.pressed(k));
      if (key) recorded.push({ frame, key });
      source.update(1 / 30, keys);
      if (source.getState().rescued >= 2) break;
    }
    assert.ok(recorded.length > 10, `crossing ${level} recorded ${recorded.length} hops`);
    const length = recorded.at(-1).frame + 30,
      snapshots = [30, 60, 120].map((hz) => {
        const { g, h } = open(level);
        for (let frame = 0; frame < (length * hz) / 30; frame++) {
          const hop = recorded.find((r) => r.frame * (hz / 30) === frame);
          g.update(1 / hz, hop ? input([hop.key], [hop.key]) : input());
        }
        return { state: g.getState(), sounds: h.sounds.filter((name) => name !== 'croak') };
      });
    assert.equal(snapshots[0].state.froglet.state, 'home', `crossing ${level}`);
    assert.equal(snapshots[0].state.rescued, 2, `crossing ${level}`);
    for (const other of snapshots.slice(1)) {
      assert.equal(other.state.froglet.state, 'home');
      assert.equal(other.state.froglet.bonus, snapshots[0].state.froglet.bonus);
      assert.equal(other.state.froglet.home, snapshots[0].state.froglet.home);
      assert.equal(other.state.score, snapshots[0].state.score);
      assert.equal(other.state.lives, snapshots[0].state.lives);
      assert.equal(other.state.rescued, snapshots[0].state.rescued);
      assert.equal(other.state.escorts, 1);
      assert.ok(Math.abs(other.state.time - snapshots[0].state.time) < 1e-6);
      assert.ok(Math.abs(other.state.frog.x - snapshots[0].state.frog.x) < 1e-3);
      assert.deepEqual(other.sounds, snapshots[0].sounds);
    }
  }
});

test('identity: one fixed list of taps escorts the first froglet home for 920 points at 30, 60 and 120 Hz', () => {
  const taps = [
    ...firstPickupTaps('ArrowUp'),
    ...[10.1, 10.5, 10.9].map((at) => ({ at, key: 'ArrowUp' })),
  ];
  for (const hz of [30, 60, 120]) {
    const { g, h } = open(1);
    play(g, tapper(taps, hz), { hz, until: () => false, limit: 12 });
    const state = g.getState();
    assert.equal(state.froglet.state, 'home', `${hz} Hz`);
    assert.equal(state.froglet.home, 2);
    assert.equal(state.froglet.bonus, 415);
    assert.equal(state.score, 90 + 2 * 415);
    assert.deepEqual(state.homes, [2]);
    assert.equal(state.lives, 4);
    assert.deepEqual(h.sounds, [
      'croak',
      'move',
      'move',
      'move',
      'move',
      'move',
      'plop',
      'peep',
      'croak',
      'plop',
      'plop',
      'escort',
    ]);
  }
});

test('identity: the climb ends at the same instant at 30, 60 and 120 Hz and at odd frame times', () => {
  const taken = [30, 60, 120, 47, 144].map((hz) => {
    const { s } = stillCrossing(6);
    place(s, s.froglet.row, s.froglet.x - 9);
    const start = s.totalTime;
    let frames = 0;
    while (s.froglet.state === 'waiting' && frames < hz * 2) {
      stepRiver(s, 1 / hz, input());
      frames++;
    }
    assert.equal(s.froglet.state, 'riding', `${hz} Hz`);
    assert.ok(s.totalTime - start < FROGLET_CLIMB + 1 / hz + 1e-6, `${hz} Hz`);
    return frames / hz;
  });
  for (const seconds of taken.slice(0, 3))
    assert.ok(Math.abs(seconds - taken[0]) <= 1 / 30 + 1e-9, `${taken}`);
  const exact = stillCrossing(1).s;
  place(exact, 3, exact.froglet.x + 4);
  simulate(exact, FROGLET_CLIMB - 1 / 240, 240);
  assert.equal(exact.froglet.state, 'waiting');
  assert.ok(Math.abs(exact.froglet.climb - (FROGLET_CLIMB - 1 / 240)) < 1e-6);
  simulate(exact, 2 / 240, 240);
  assert.equal(exact.froglet.state, 'riding');
});

test('identity: when the HUD says hold still the froglet is aboard half a second later, from every spot on its deck', () => {
  for (const level of LEVEL_NUMBERS)
    for (const hz of [30, 60, 120]) {
      const probe = stillCrossing(level),
        width = probe.deck.w;
      for (let offset = 11; offset <= width - 11; offset += 3.5) {
        const { s, deck } = stillCrossing(level),
          label = `crossing ${level}, ${hz} Hz, offset ${offset}`;
        place(s, s.froglet.row, deck.x + offset);
        let held = null,
          hops = 0,
          rest = 0;
        for (let frame = 0; frame < hz * 4.5 && s.froglet.state === 'waiting'; frame++) {
          const cue = escortCue(s);
          let keys = input();
          if (/HOLD STILL/.test(cue.en)) held ??= s.totalTime;
          else if (s.frog.grounded && rest <= 0 && /SIDESTEP/.test(cue.en)) {
            const key = /RIGHT/.test(cue.en) ? 'ArrowRight' : 'ArrowLeft';
            keys = input([], [key]);
            held = null;
            hops++;
            rest = 0.4;
          }
          rest -= 1 / hz;
          stepRiver(s, 1 / hz, keys);
          assert.equal(s.lives, 4, label);
        }
        assert.equal(s.froglet.state, 'riding', label);
        assert.ok(hops <= Math.ceil((width - 22) / 24), `${label}: ${hops} sidesteps`);
        assert.ok(held !== null, label);
        assert.ok(s.totalTime - held <= FROGLET_CLIMB + 2 / hz + 1e-6, label);
        assert.ok(s.totalTime - held >= FROGLET_CLIMB - 1e-6, label);
      }
    }
});

test('identity: stepping stones: the froglet weighs nothing, the climb runs on the stone clock, and a sunk stone takes both', () => {
  const idle = open(21);
  assert.equal(idle.g.getState().froglet.kind, 'stones');
  for (let i = 0; i < 60 * 12; i++) idle.g.update(1 / 60, input());
  const waiting = idle.g.getState(),
    stones = waiting.lanes.find((l) => l.kind === 'stones');
  assert.ok(stones.objects.every((o) => o.load === 0 && o.under === 0));
  assert.equal(waiting.froglet.state, 'waiting');
  assert.equal(waiting.froglet.afloat, true);

  const { s, deck } = stillCrossing(21);
  place(s, s.froglet.row, s.froglet.x + 6);
  simulate(s, FROGLET_CLIMB + 0.02);
  assert.equal(s.froglet.state, 'riding');
  assert.ok(Math.abs(deck.load - (FROGLET_CLIMB + 0.02)) < 0.02, `load ${deck.load}`);
  simulate(s, STONE_HOLD - FROGLET_CLIMB);
  assert.equal(s.lives, 3);
  assert.equal(s.lastCause, 'sunk');
  assert.equal(s.froglet.state, 'lost');
  assert.ok(deck.under > 0);

  const wide = stillCrossing(25),
    q = wide.s.froglet;
  assert.ok(wide.deck.w >= 90);
  place(wide.s, q.row, wide.deck.x + wide.deck.w - 11);
  simulate(wide.s, STONE_HOLD + 0.05);
  assert.equal(wide.s.lives, 3, 'standing apart on its stone still sinks it');
  assert.equal(q.state, 'waiting');
  assert.equal(q.afloat, false);
  assert.match(escortCue(wide.s).en, /SWIMMING/);
  assert.match(escortCue(wide.s).zh, /踩水/);
  assert.match(escortStatus(wide.s).en, /treading water/);
  place(wide.s, 4, q.x);
  simulate(wide.s, STONE_UNDER);
  assert.equal(q.afloat, true);
  place(wide.s, q.row, q.x);
  simulate(wide.s, FROGLET_CLIMB + 0.05);
  assert.equal(q.state, 'riding', 'it climbs on once its stone is back up');
});

test('identity: a planned escort crosses every stone crossing with the froglet aboard', () => {
  for (const level of LEVEL_NUMBERS.slice(20)) {
    const { g } = open(level),
      bot = escortBot({ hz: 60 });
    let crossed = 0;
    play(g, bot, {
      until: (state) => {
        const stones = state.lanes.find((l) => l.kind === 'stones');
        if (carried(state) && state.frog.grounded && state.frog.row === stones.row) crossed++;
        return settled(state);
      },
    });
    const state = g.getState(),
      spot = frogletSpot(level);
    assert.equal(state.froglet.state, 'home', `crossing ${level}`);
    assert.equal(state.lives, 4, `crossing ${level}`);
    const stoneRow = state.lanes.find((l) => l.kind === 'stones').row;
    if (spot.row >= stoneRow)
      assert.ok(crossed > 0, `crossing ${level}: the froglet rode over the stones`);
  }
});

test('identity: on diving turtles the froglet treads water and cannot be reached until they surface', () => {
  const { g } = open(5);
  assert.equal(g.getState().froglet.kind, 'turtles');
  const seen = { up: 0, down: 0 };
  for (let i = 0; i < 60 * TURTLE_CYCLE; i++) {
    g.update(1 / 60, input());
    const state = g.getState(),
      phase = state.time % TURTLE_CYCLE;
    if (Math.abs(phase - TURTLE_DIVE) < 0.05) continue;
    assert.equal(state.froglet.afloat, phase < TURTLE_DIVE, `at ${state.time}`);
    seen[state.froglet.afloat ? 'up' : 'down']++;
    if (!state.froglet.afloat) assert.match(state.status.en, /treading water/);
  }
  assert.ok(seen.up > 200 && seen.down > 60);
  const { s } = stillCrossing(5, TURTLE_DIVE - 0.3);
  place(s, s.froglet.row, s.froglet.x + 5);
  simulate(s, 0.35);
  assert.equal(s.lives, 3, 'the dive beats the climb');
  assert.equal(s.froglet.state, 'waiting');
  assert.equal(s.froglet.climb, 0);
  const calm = stillCrossing(5, 1).s;
  place(calm, calm.froglet.row, calm.froglet.x + 5);
  simulate(calm, FROGLET_CLIMB + 0.05);
  assert.equal(calm.froglet.state, 'riding');
});

test('identity: every cue of the voice is reached in play and nothing undeclared is emitted', () => {
  const heard = new Set(),
    known = voiceSounds(meta.audio);
  const listen = (h) => {
    for (const name of h.sounds) {
      assert.ok(known.includes(name), `sound ${name} is shared or declared`);
      heard.add(name);
    }
  };
  const escorted = escortRun(1, { whole: true });
  listen(escorted.h);
  const drowned = open(1);
  play(drowned.g, tapper(firstPickupTaps('ArrowUp'), 60), { until: carried });
  play(drowned.g, () => input(), { until: (s) => s.lives < 4, limit: 60 });
  listen(drowned.h);
  const sunk = open(1);
  play(sunk.g, () => input(['ArrowUp'], ['ArrowUp']), { until: (s) => s.phase !== 'playing' });
  listen(sunk.h);
  assert.ok(sunk.h.sounds.includes('splash') || sunk.h.sounds.includes('hit'));
  for (const cue of OWN_CUES) assert.ok(heard.has(cue), `${cue} is played by something`);
  for (const shared of ['coin', 'move', 'lose']) assert.ok(heard.has(shared), shared);
  const first = open(1);
  play(first.g, tapper(firstPickupTaps('ArrowUp'), 60), { until: carried });
  assert.deepEqual(first.h.sounds, [
    'croak',
    'move',
    'move',
    'move',
    'move',
    'move',
    'plop',
    'peep',
  ]);
});

test('identity: sound stays sparse: one cue an update and a sprint croaks once', () => {
  const { g, h } = open(1);
  let most = 0;
  for (let frame = 0; frame < 60 * 30; frame++) {
    const before = h.sounds.length,
      held = frame > 290 && frame < 420 ? ['ArrowUp'] : [];
    g.update(1 / 60, input(held, frame === 291 ? held : []));
    most = Math.max(most, h.sounds.length - before);
  }
  assert.equal(most, 1);
  const sprint = h.sounds.slice(0, 8);
  assert.equal(sprint[0], 'croak');
  assert.equal(sprint.filter((name) => name === 'croak').length, 1, `${sprint}`);
  const bot = escortRun(8, { whole: true });
  assert.ok(bot.h.sounds.length / bot.seconds < 4, `${bot.h.sounds.length} in ${bot.seconds}s`);
});

function drawnText(draw) {
  const calls = [],
    ctx = mockContext();
  ctx.fillText = (value, x, y) =>
    calls.push({
      value: String(value),
      x,
      y,
      size: parseFloat(ctx.font.match(/(\d+)px/)[1]),
      align: ctx.textAlign,
    });
  draw(ctx);
  return calls;
}
const glyph = (ch, size) => (/[　-〿一-鿿＀-￯]/.test(ch) ? size : size * 0.62);
const widthOf = (value, size) => [...value].reduce((sum, ch) => sum + glyph(ch, size), 0);
const span = ({ value, x, size, align }) => {
  const w = widthOf(value, size),
    left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  return [left, left + w];
};
function escortStates(level) {
  const base = () => stillCrossing(level).s,
    states = {};
  states.lesson = base();
  states.waiting = base();
  states.waiting.escortLesson = false;
  states.apart = base();
  const { deck } = perchOf(states.apart),
    q = states.apart.froglet;
  place(states.apart, q.row, q.offset > deck.w / 2 ? deck.x + 11 : deck.x + deck.w - 11);
  states.climbing = base();
  place(states.climbing, states.climbing.froglet.row, states.climbing.froglet.x);
  simulate(states.climbing, 0.2);
  states.riding = base();
  place(states.riding, states.riding.froglet.row, states.riding.froglet.x);
  simulate(states.riding, FROGLET_CLIMB + 0.05);
  states.airborne = structuredClone(states.riding);
  stepRiver(states.airborne, 1 / 60, input([], ['ArrowDown']));
  simulate(states.airborne, 0.1);
  states.home = structuredClone(states.riding);
  place(states.home, 0, 300);
  simulate(states.home, 0.1);
  states.lost = structuredClone(states.riding);
  place(states.lost, 2, 5000);
  states.lost.lanes.find((l) => l.row === 2).objects = [];
  simulate(states.lost, 0.1);
  states.swimming = base();
  const perch = perchOf(states.swimming);
  if (perch.lane.kind === 'stones') perch.deck.under = 1.5;
  else perch.lane.objects = perch.lane.objects.filter((o) => o !== perch.deck);
  simulate(states.swimming, 0.05);
  states.offscreen = base();
  const away = perchOf(states.offscreen);
  if (away.lane.kind !== 'ferry' && away.lane.kind !== 'stones') away.deck.x = 520;
  simulate(states.offscreen, 0.05);
  return states;
}

test('identity: every froglet state draws in all four themes, in both languages, with its HUD line clear of the rest', () => {
  const themes = new Set();
  for (const level of LEVEL_NUMBERS) {
    themes.add(LEVELS[level - 1].theme);
    const states = escortStates(level);
    assert.equal(states.riding.froglet.state, 'riding');
    if (states.offscreen.froglet.x > 476) {
      assert.match(escortCue(states.offscreen).en, /DRIFTED OFF/);
      assert.match(escortStatus(states.offscreen).zh, /漂出了画面/);
    }
    assert.equal(states.home.froglet.state, 'home');
    assert.equal(states.lost.froglet.state, 'lost');
    assert.ok(states.climbing.froglet.climb > 0);
    assert.equal(states.swimming.froglet.afloat, false);
    for (const lang of ['en', 'zh'])
      for (const [name, s] of Object.entries(states)) {
        const env = harness({ lang }).env,
          label = `crossing ${level} ${name} ${lang}`;
        let rects = 0;
        const calls = drawnText((ctx) => {
          ctx.fillRect = () => rects++;
          drawRiver(ctx, s, env, null);
        });
        assert.ok(rects > 400, `${label}: ${rects} rects`);
        const cue = escortCue(s),
          line = calls.find((c) => c.value === cue[lang]);
        assert.ok(line, `${label}: the escort line is drawn`);
        assert.equal(line.size, ESCORT_SIZE);
        assert.equal(line.x, ESCORT_RIGHT);
        assert.ok(line.y < 34 - ESCORT_SIZE, label);
        const [left, right] = span(line),
          title = calls.find((c) => c.value.startsWith(`${s.level}/${LEVEL_COUNT} `)),
          clock = calls.find((c) => /^(TIME|时间) /.test(c.value));
        assert.ok(left - 16 >= span(title)[1] + 4, `${label}: clear of the crossing name`);
        assert.ok(right + 4 <= span(clock)[0], `${label}: clear of the clock`);
        for (const call of calls) {
          const [a, b] = span(call);
          assert.ok(a >= 0 && b <= 480, `${label}: "${call.value}" fits`);
          if (!/^[1-4↓←→≈]$/.test(call.value))
            assert.ok(call.y < 34, `${label}: "${call.value}" stays in the HUD strip`);
        }
        assert.ok(CJK.test(cue.zh) && cue.zh !== cue.en, label);
      }
  }
  assert.equal(themes.size, THEMES.length);
  assert.equal(new Set(THEMES.map((stage) => stage.water)).size, 4);
  assert.equal(new Set(THEMES.map((stage) => stage.hud)).size, 4);
  for (const stage of THEMES) assert.doesNotMatch(stage.water, /^#(1|2|3)[0-9a-f](3|4|5|6)/);
});

test('identity: the opening frame already teaches the escort and shows the pond, and the lesson steps aside once learned', () => {
  for (const lang of ['en', 'zh']) {
    const { g } = open(1, { lang }),
      colors = new Set(),
      lesson = lang === 'en' ? /WAIT BY THE FROGLET · HOME ×2/ : /到小蛙身旁等它上背 · 到家×2/,
      calls = drawnText((ctx) => {
        const proxy = new Proxy(ctx, {
          set: (target, key, value) => {
            if (key === 'fillStyle') colors.add(value);
            target[key] = value;
            return true;
          },
        });
        g.draw(proxy);
      });
    assert.ok(calls.some((c) => lesson.test(c.value) && c.y < 34));
    for (const color of [THEMES[0].water, THEMES[0].bank, THEMES[0].road, '#ffcf33'])
      assert.ok(colors.has(color), `${color} is on the first frame`);
    assert.ok(!colors.has('#183c42') && !colors.has('#24586c'), 'the old navy and teal are gone');
    play(g, tapper(firstPickupTaps('ArrowUp'), 60), { until: carried });
    assert.equal(g.getState().escortLesson, false);
    const aboard = drawnText((ctx) => g.draw(ctx));
    assert.ok(!aboard.some((c) => lesson.test(c.value)));
    assert.ok(aboard.some((c) => /FROGLET ABOARD|小蛙在背上/.test(c.value)));
    play(g, escortBot({ hz: 60 }), { until: (s) => s.level === 2, limit: 120 });
    const next = drawnText((ctx) => g.draw(ctx));
    assert.ok(!next.some((c) => lesson.test(c.value)), 'crossing 2 names the deck instead');
    assert.ok(next.some((c) => /FROGLET ON THE LOG|小蛙在木头上/.test(c.value)));
  }
  const select = harness();
  select.env.progress = { unlocked: () => 12, unlock() {} };
  const menu = createGame(select.env);
  assert.doesNotThrow(() => menu.draw(mockContext()));
});

test('identity: a finished run draws without its splash or sparkle frozen in the air', () => {
  const h = harness(),
    s = createRiverState(1);
  s.lives = 1;
  s.froglet.state = 'riding';
  place(s, 2, 240);
  s.lanes.find((l) => l.row === 2).objects = [];
  stepRiver(s, 1 / 60, input());
  assert.equal(s.phase, 'lost');
  assert.equal(s.froglet.state, 'lost');
  assert.equal(s.feedback.type, 'water');
  const count = (state) => {
    let rects = 0;
    const ctx = mockContext();
    ctx.fillRect = () => rects++;
    drawRiver(ctx, state, h.env, null);
    return rects;
  };
  const live = structuredClone(s);
  live.phase = 'playing';
  live.spawnDelay = 0.3;
  assert.ok(count(live) > count(s), 'droplets and the drifting froglet belong to a live run');
  assert.equal(count(s), count({ ...s, feedback: null }));
});

test('identity: long seeded runs that mix escorts with random hops stay finite, bounded and end at most once', () => {
  for (const seed of [1, 2, 3, 4, 5, 6])
    for (const lang of ['en', 'zh']) {
      const level = [1, 9, 17, 22, 27, 30][seed - 1],
        h = harness({ seed, lang });
      h.env.progress = { unlocked: () => level, unlock() {} };
      const g = createGame(h.env),
        random = seeded(seed * 101),
        bot = escortBot({ hz: 60 }),
        ctx = mockContext(),
        keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'ArrowDown', null];
      g.update(1 / 60, input([], ['Space']));
      let held = null;
      for (let frame = 0; frame < 60 * 90; frame++) {
        const state = g.getState(),
          wild = Math.floor(frame / 600) % 3 === 2;
        if (frame % 14 === 0) held = keys[Math.floor(random() * keys.length)];
        const chaos = input(held ? [held] : [], frame % 14 === 0 && held ? [held] : []);
        g.update(1 / 60, wild && state.phase === 'playing' ? chaos : bot(state));
        if (frame % 97 === 0) {
          const now = g.getState();
          finiteDeep(now);
          assert.deepEqual(JSON.parse(JSON.stringify(now.froglet)), now.froglet);
          assert.deepEqual(JSON.parse(JSON.stringify(now.events)), now.events);
          assert.ok(now.ripples.length <= 12);
          assert.ok(now.events.length <= 8);
          assert.ok(now.escorts <= now.level - level + 1);
          assert.ok(['waiting', 'riding', 'home', 'lost'].includes(now.froglet.state));
          assert.ok(now.froglet.climb >= 0 && now.froglet.climb <= FROGLET_CLIMB);
          assert.ok(JSON.stringify(now).length < 20000);
          g.draw(ctx);
        }
      }
      assert.ok(h.ends.length <= 1, `seed ${seed}`);
      const known = voiceSounds(meta.audio);
      for (const name of new Set(h.sounds)) assert.ok(known.includes(name), name);
    }
});

test('identity: blind play gains nothing from the froglet: idle, mashing and random keys almost never escort it', () => {
  const policies = {
    idle: () => () => input(),
    mash: () => () => input([], ['Space', 'ArrowUp', 'Enter']),
    holdUp: () => () => input(['ArrowUp'], ['ArrowUp']),
    randomKeys: (rng) => {
      let held = [];
      return (state, frame) => {
        if (frame % 12 === 0)
          held = [['ArrowLeft'], ['ArrowRight'], [], ['ArrowUp'], ['ArrowUp'], ['ArrowDown']][
            Math.floor(rng() * 6)
          ];
        return input(held, frame % 12 === 0 ? held : []);
      };
    },
    slowUp: () => (state, frame) => (frame % 54 === 0 ? input(['ArrowUp'], ['ArrowUp']) : input()),
  };
  let runs = 0,
    escorts = 0,
    clears = 0;
  for (const [name, make] of Object.entries(policies))
    for (const level of [1, 3, 8, 14, 21, 27, 30])
      for (let seed = 1; seed <= 4; seed++) {
        const { g, h } = open(level, { seed }),
          end = play(g, make(seeded(seed * 31 + level)), {
            until: (s) => s.level !== level,
            limit: 70,
          }).state;
        runs++;
        escorts += end.level === level ? end.escorts : 1;
        if (end.level !== level || end.phase === 'won') clears++;
        assert.ok(end.escorts <= 1, `${name} on crossing ${level}`);
        assert.ok(h.ends.length <= 1);
      }
  assert.ok(escorts / runs <= 0.05, `${escorts} escorts in ${runs} blind runs`);
  assert.ok(clears / runs <= 0.25, `${clears} clears in ${runs} blind runs`);
});
