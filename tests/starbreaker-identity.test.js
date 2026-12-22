import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta, makeBricks, stepBreaker } from '../src/games/starbreaker.js';
import { LEVELS, LEVEL_COUNT, DRIFT_RATE } from '../src/games/starbreaker-levels.js';
import { CHARTS, CHART_BONUS, STAR_SHOT_BRICKS } from '../src/games/starbreaker-stars.js';
import { chartLock, launchPreview, DROUGHT_SECONDS } from '../src/games/starbreaker-step.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const FIELDS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const CJK = /[一-鿿]/;
const STEEL = '#[]';
const OWN_CUES = ['star1', 'star2', 'star3', 'constellation', 'dimmed', 'launch', 'paddle', 'wall'];
const TOUCH_CODES = meta.touchControls.map((control) => control.code);

function open(level, { seed = 1, lang = 'en' } = {}) {
  const h = harness({ seed, lang });
  h.env.progress = { unlocked: () => level, unlock() {} };
  const g = createGame(h.env);
  if (level > 1) g.update(1 / 60, input([], ['Space']));
  return { g, h };
}
function landingX(ball, y = 283) {
  if (ball.vy <= 0) return ball.x;
  let x = ball.x + ((y - ball.y) / ball.vy) * ball.vx;
  while (x < 12 || x > 468) x = x < 12 ? 24 - x : 936 - x;
  return x;
}
const drag = (x, extra = {}) => input([], [], { x, y: 290, down: true, clicked: false, ...extra });
const hpTotal = (state) =>
  state.bricks.reduce((sum, b) => sum + (b.kind === 'steel' ? 0 : b.hp), 0);
const starBrick = (state, order) => state.bricks.find((b) => b.star === order);
function finiteDeep(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) finiteDeep(v, `${path}.${k}`);
}

function planInput(plan, now) {
  if (plan.kind === 'catch') {
    const pressed = !plan.armed && now.catchReady === 0 && !now.docked ? ['ArrowDown'] : [];
    plan.armed = true;
    return input([], pressed, { x: landingX(now.ball), y: 290, down: true, clicked: false });
  }
  if (plan.kind === 'bounce') return drag(plan.rose ? now.ball.x : plan.x);
  if (!now.docked) return drag(now.ball.x);
  return now.paddle.x === plan.x && now.paddle.vx === 0 ? input([], ['Space']) : drag(plan.x);
}
function windowOver(plan, start, now) {
  if (now.phase !== 'playing' || now.level !== start.level || now.lives < start.lives) return true;
  if (plan.kind === 'catch') return now.docked;
  if (now.docked) return plan.kind !== 'launch' || Boolean(plan.rose);
  if (now.ball.vy < 0) plan.rose = true;
  return Boolean(plan.rose) && now.ball.vy > 0 && now.ball.y > 190;
}
function foresee(now, plan, hz) {
  const s = structuredClone(now),
    rng = seeded(7),
    trial = { ...plan };
  for (let n = 0; n < hz * 8; n++) {
    stepBreaker(s, 1 / hz, planInput(trial, s), rng);
    if (windowOver(trial, now, s)) break;
  }
  const next = now.chart.lit + 1,
    dueHp = (state) => state.bricks.find((b) => b.star === next)?.hp ?? 0,
    cracked = s.bricks.filter((b) => b.star > next && b.hp < b.maxHp).length;
  return {
    plan,
    lit: s.level > now.level || s.phase === 'won' ? 99 : s.chart.lit,
    dim: s.level === now.level && s.chart.state === 'dim',
    lost: s.lives < now.lives,
    progress: s.destroyed - now.destroyed + (dueHp(now) - dueHp(s)) * 40 - cracked * 2,
    end: s,
  };
}
function choose(now, plans, hz) {
  const rank = (o) => (o.dim ? -1000 : 0) + (o.lost ? -500 : 0) + o.lit * 100 + o.progress;
  let best = null;
  for (const plan of plans) {
    const outcome = foresee(now, plan, hz);
    if (!best || rank(outcome) > rank(best)) best = outcome;
    if (!outcome.dim && !outcome.lost && outcome.lit > now.chart.lit) break;
  }
  return best;
}
function launchPlans(now) {
  const half = now.paddle.w / 2,
    left = Math.max(half + 8, 12 - now.dockOffset),
    right = Math.min(472 - half, 468 - now.dockOffset),
    plans = [{ kind: 'launch', x: now.paddle.x }];
  for (let d = 5; d < 440; d += 5)
    for (const x of [now.paddle.x - d, now.paddle.x + d])
      if (x >= left && x <= right) plans.push({ kind: 'launch', x });
  return plans;
}
function bouncePlans(now) {
  const land = landingX(now.ball),
    plans = [];
  for (let off = -36; off <= 36; off += 6) plans.push({ kind: 'bounce', x: land + off });
  return plans;
}
function chartist({ g, h }, { hz = 60, limit = 150, tape = null, until = null } = {}) {
  const level = g.getState().level;
  let plan = null,
    start = null,
    frames = 0;
  for (; frames < limit * hz; frames++) {
    const now = g.getState();
    if (now.phase !== 'playing' || now.level !== level || now.chart.state !== 'open') break;
    if (until?.(now)) break;
    if (!plan || windowOver(plan, start, now)) {
      start = now;
      if (now.docked) plan = { ...choose(now, launchPlans(now), hz).plan };
      else {
        const best = choose(now, bouncePlans(now), hz),
          lights = !best.dim && !best.lost && best.lit > now.chart.lit;
        plan = lights || now.catches < 1 ? { ...best.plan } : { kind: 'catch' };
      }
    }
    const frame = planInput(plan, now);
    tape?.push(frame);
    g.update(1 / hz, frame);
  }
  return { g, h, end: g.getState(), seconds: frames / hz };
}
function wander(now, rng, memory) {
  if (now.docked) {
    memory.spot ??= 60 + rng() * 360;
    if (Math.abs(now.paddle.x - memory.spot) < 0.01 || memory.stuck === now.paddle.x) {
      memory.spot = undefined;
      memory.stuck = undefined;
      return input([], ['Space']);
    }
    memory.stuck = now.paddle.x;
    return drag(memory.spot);
  }
  if (now.ball.vy <= 0) {
    memory.offset = undefined;
    return drag(now.ball.x);
  }
  memory.offset ??= (rng() - 0.5) * now.paddle.w * 0.8;
  return drag(landingX(now.ball) + memory.offset);
}
const BLIND = {
  idle: () => input(),
  mash: () => input([], ['Space', 'ArrowUp', 'Enter']),
  randomKeys: (now, rng, memory) => {
    if (memory.frame % 12 === 0)
      memory.held = [['ArrowLeft'], ['ArrowRight'], [], ['ArrowLeft'], ['ArrowRight']][
        Math.floor(rng() * 5)
      ];
    return input(memory.held, rng() < 0.2 ? ['Space'] : rng() < 0.1 ? ['ArrowDown'] : []);
  },
  wander,
};
function playUntilChartSettles(policy, level, seed, seconds = 100) {
  const { g, h } = open(level, { seed }),
    rng = seeded(seed * 31 + level),
    memory = { frame: 0, held: [] };
  for (; memory.frame < seconds * 60; memory.frame++) {
    const now = g.getState();
    if (now.level !== level || now.phase !== 'playing' || now.chart.state !== 'open') break;
    g.update(1 / 60, BLIND[policy](now, rng, memory));
  }
  return { g, h, end: g.getState() };
}
function aimByKeys(now, memory) {
  if (chartLock(now)) return input([], ['Space']);
  if (now.paddle.vx !== 0) return input();
  if (memory.from === now.paddle.x) memory.dir = -memory.dir;
  memory.from = now.paddle.x;
  return input([memory.dir < 0 ? 'ArrowLeft' : 'ArrowRight']);
}
function rallyByKeys(now) {
  const arm = now.ball.vy > 0 && now.catches > 0 && now.catchReady === 0,
    gap = landingX(now.ball) - now.paddle.x;
  return input(gap > 3 ? ['ArrowRight'] : gap < -3 ? ['ArrowLeft'] : [], arm ? ['ArrowDown'] : []);
}
function chartByKeys({ g, h }, hz = 60, seconds = 90) {
  const memory = { dir: -1 },
    used = new Set();
  for (let n = 0; n < seconds * hz; n++) {
    const now = g.getState();
    if (now.phase !== 'playing' || now.chart.state !== 'open') break;
    const frame = now.docked ? aimByKeys(now, memory) : rallyByKeys(now);
    for (const code of TOUCH_CODES) if (frame.held(code) || frame.pressed(code)) used.add(code);
    g.update(1 / hz, frame);
  }
  return { g, h, end: g.getState(), used };
}
function strikeFrom(now, x) {
  const s = structuredClone(now),
    rng = seeded(7),
    before = s.bricks.map((b) => ({ ...b }));
  for (let n = 0; n < 200 && (s.paddle.x !== x || s.paddle.vx !== 0); n++)
    stepBreaker(s, 1 / 60, drag(x), rng);
  stepBreaker(s, 1 / 60, input([], ['Space']), rng);
  for (let n = 0; n < 240 && !s.docked && s.lives === now.lives; n++) {
    if (s.bricks.length < before.length)
      return before.find((b) => !s.bricks.some((c) => c.baseX === b.baseX && c.y === b.y));
    if (s.ball.vy > 0 && s.ball.y > 240) return null;
    stepBreaker(s, 1 / 60, input(), rng);
  }
  return null;
}
function lockSpot(now) {
  const spots = [];
  for (let x = 50; x <= 430; x += 2)
    if (chartLock({ ...now, paddle: { ...now.paddle, x, vx: 0 } })) spots.push(x);
  const run = spots.filter((x, i) => x - spots[0] === i * 2);
  return run.length ? run[run.length >> 1] : null;
}
function launchAt(g, x) {
  for (let n = 0; n < 200; n++) {
    const now = g.getState();
    if (now.paddle.x === x && now.paddle.vx === 0) break;
    g.update(1 / 60, drag(x));
  }
  g.update(1 / 60, input([], ['Space']));
}
function breakStarOutOfOrder(g) {
  const now = g.getState();
  for (let x = 52; x <= 428; x += 4) {
    const struck = strikeFrom(now, x);
    if (struck && struck.star > 1) {
      launchAt(g, x);
      for (let n = 0; n < 240 && g.getState().chart.state === 'open'; n++)
        g.update(1 / 60, input());
      return struck;
    }
  }
  return null;
}
function textCanvas() {
  const ctx = mockContext(),
    drawn = [],
    fills = [],
    shifts = [];
  ctx.fillText = (text, x, y) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 12);
    drawn.push({ text: String(text), x, y, size, align: ctx.textAlign });
  };
  ctx.fillRect = (x, y, w, h) => fills.push({ style: ctx.fillStyle, x, y, w, h });
  ctx.translate = (x, y) => shifts.push([x, y]);
  return { ctx, drawn, fills, shifts };
}
const widthOf = (text, size) =>
  [...text].reduce((sum, ch) => sum + (/[^\x00-\x7f]/.test(ch) ? size : size * 0.62), 0);
function assertReadable(drawn, lang, label) {
  for (const { text, x, y, size, align } of drawn) {
    assert.ok(!/undefined|NaN|\[object/.test(text), `${label}: "${text}"`);
    if (lang === 'en') assert.doesNotMatch(text, CJK, `${label}: English shows "${text}"`);
    else assert.doesNotMatch(text, /[A-Za-z]{3,}/, `${label}: Chinese shows "${text}"`);
    if (text.length === 1) continue;
    const w = widthOf(text, size),
      left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    assert.ok(left >= 0 && left + w <= 480, `${label}: "${text}" spans ${left}..${left + w}`);
    assert.ok(y >= 0 && y + size <= 320, `${label}: "${text}" at y ${y}`);
  }
}

test('the signature and the voice are declared, valid and in both languages', () => {
  const { name, description } = meta.signature;
  assert.equal(name.en, 'Constellations');
  assert.match(name.zh, CJK);
  assert.ok(description.en.length >= 60 && description.en.length <= 140, description.en);
  assert.match(description.zh, CJK);
  assert.notEqual(description.en, description.zh);
  assert.match(description.en, /in order/);
  assert.match(description.en, /out of order or to a reactor dims the chart/);
  assert.match(description.zh, /反应堆/);
  assert.ok(
    description.en.includes(`+${CHART_BONUS}`) && description.zh.includes(`${CHART_BONUS}`),
  );
  assert.ok(description.en.includes(`piercing ${STAR_SHOT_BRICKS} of its bricks`));
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sine');
  assert.equal(meta.audio.pitch, 1.4);
  for (const cue of OWN_CUES) {
    assert.ok(Object.hasOwn(meta.audio.cues, cue), `cue ${cue}`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
  }
  const pitch = (cue) => meta.audio.cues[cue][0][0];
  assert.ok(pitch('star1') < pitch('star2') && pitch('star2') < pitch('star3'), 'pings rise');
  assert.ok(pitch('dimmed') < pitch('star1') / 4, 'the dull note sits far below the pings');
  assert.ok(meta.audio.cues.constellation.length >= 4, 'the completion cue is a chord');
  for (const code of ['ArrowLeft', 'ArrowRight', 'Space', 'ArrowDown'])
    assert.ok(TOUCH_CODES.includes(code));
});

test('every field charts four numbered stars on plain or armoured bricks without moving a brick', () => {
  assert.equal(CHARTS.length, LEVEL_COUNT);
  assert.ok(Object.isFrozen(CHARTS) && CHARTS.every((chart) => Object.isFrozen(chart)));
  const shapes = new Set();
  for (const n of FIELDS) {
    const bricks = makeBricks(n),
      stars = bricks.filter((b) => b.star > 0).sort((a, b) => a.star - b.star),
      rows = LEVELS[n - 1].rows;
    assert.deepEqual(
      stars.map((b) => b.star),
      [1, 2, 3, 4],
      `field ${n}`,
    );
    assert.equal(bricks.length, rows.join('').replaceAll('.', '').length, `field ${n} bricks`);
    for (const b of stars) {
      assert.equal(b.kind, 'normal', `field ${n}: steel and reactors are never stars`);
      assert.ok(b.maxHp <= 2, `field ${n}: triple-hit bricks are never stars`);
    }
    CHARTS[n - 1].forEach(({ row, col }) => assert.match(rows[row][col], /[ab<>{}]/));
    assert.deepEqual(makeBricks(n), bricks, 'the chart is the same every time');
    shapes.add(CHARTS[n - 1].map((cell) => `${cell.row}${cell.col}`).join(' '));
    const fresh = open(n).g.getState();
    assert.deepEqual(fresh.chart, { total: 4, lit: 0, state: 'open', points: [], glow: 0 });
    assert.equal(fresh.starShot, 0);
    assert.equal(fresh.charted, 0);
  }
  assert.ok(shapes.size >= 20, 'the shelf of constellations is varied');
  assert.ok(
    FIELDS.some((n) => makeBricks(n).some((b) => b.star > 0 && b.maxHp === 2)),
    'some charts use armoured stars',
  );
  assert.ok(
    FIELDS.some((n) => makeBricks(n).some((b) => b.star > 0 && b.drift)),
    'some stars drift',
  );
});

test('each next star can be reached when it is due, and the first is open to a straight shot', () => {
  for (const n of FIELDS) {
    const rows = LEVELS[n - 1].rows,
      H = rows.length,
      chart = CHARTS[n - 1];
    const first = chart[0];
    for (let r = first.row + 1; r < H; r++)
      assert.equal(rows[r][first.col], '.', `field ${n}: star 1 has a brick below it`);
    chart.forEach((star, k) => {
      const later = chart.slice(k + 1),
        wall = (r, c) =>
          STEEL.includes(rows[r][c]) || later.some((cell) => cell.row === r && cell.col === c),
        seen = new Set(),
        queue = [];
      for (let r = 0; r < H; r++)
        for (let c = 0; c < 8; c++)
          if (!wall(r, c) && (r === 0 || r === H - 1 || c === 0 || c === 7)) {
            seen.add(r * 8 + c);
            queue.push([r, c]);
          }
      while (queue.length) {
        const [r, c] = queue.shift();
        for (const [dr, dc] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nr = r + dr,
            nc = c + dc;
          if (nr < 0 || nc < 0 || nr >= H || nc >= 8 || wall(nr, nc) || seen.has(nr * 8 + nc))
            continue;
          seen.add(nr * 8 + nc);
          queue.push([nr, nc]);
        }
      }
      assert.ok(
        seen.has(star.row * 8 + star.col),
        `field ${n}: star ${k + 1} is sealed behind later stars or steel`,
      );
    });
  }
});

test('with the earlier stars broken, the launch guide can lock on every next star', () => {
  const period = (2 * Math.PI) / DRIFT_RATE;
  for (const n of FIELDS) {
    const fresh = open(n).g.getState(),
      drifting = fresh.bricks.some((b) => b.drift);
    for (let k = 0; k < 4; k++) {
      const due = {
        ...fresh,
        bricks: fresh.bricks.filter((b) => !(b.star > 0 && b.star <= k)),
        chart: { ...fresh.chart, lit: k },
      };
      let spots = 0;
      for (let step = 0; step < (drifting ? 8 : 1) && spots < 5; step++)
        for (let x = 48; x <= 432 && spots < 5; x += 2)
          if (chartLock({ ...due, time: (step * period) / 8, paddle: { ...due.paddle, x, vx: 0 } }))
            spots++;
      assert.ok(spots >= 5, `field ${n}: star ${k + 1} offers ${spots} locked paddle spots`);
    }
  }
});

test('a planning player charts the constellation of every field through the public input', () => {
  for (const n of FIELDS) {
    const run = chartist(open(n));
    assert.equal(run.end.level, n, `field ${n}`);
    assert.equal(run.end.chart.state, 'done', `field ${n} after ${run.seconds}s`);
    assert.equal(run.end.chart.lit, 4);
    assert.equal(run.end.chart.points.length, 4);
    assert.equal(run.end.charted, 1);
    assert.equal(run.end.phase, 'playing');
    assert.ok(run.h.sounds.includes('constellation'), `field ${n} chord`);
  }
});

test('the chart is aimed with the touch codes: steer until the guide locks, launch, catch, repeat', () => {
  for (const hz of [60, 120]) {
    const run = chartByKeys(open(1), hz),
      s = run.end;
    assert.equal(s.chart.state, 'done', `${hz} Hz ended ${s.chart.state} ${s.chart.lit}/4`);
    assert.deepEqual([...run.used].sort(), ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
    assert.ok(s.catches < 3, 'aiming spent emergency catches');
    assert.equal(s.starShot, STAR_SHOT_BRICKS);
    assert.equal(s.status.en, `Field 1/${LEVEL_COUNT} · ${s.lives} balls · Star shot ×4`);
    assert.equal(s.status.zh, `区域 1/${LEVEL_COUNT} · ${s.lives} 个球 · 星弹 ×4`);
    for (const cue of ['launch', 'star1', 'star2', 'star3', 'constellation'])
      assert.ok(run.h.sounds.includes(cue), `${hz} Hz ${cue}`);
    assert.ok(run.h.sounds.indexOf('star1') < run.h.sounds.indexOf('star2'));
    assert.ok(run.h.sounds.indexOf('star3') < run.h.sounds.indexOf('constellation'));
  }
});

test('a canvas drag and tap aims and launches at the first star', () => {
  const { g, h } = open(1),
    aim = lockSpot(g.getState());
  assert.ok(Number.isFinite(aim), 'some paddle spot sends the launch into star 1');
  for (let n = 0; n < 200 && g.getState().paddle.x !== aim - 150; n++)
    g.update(1 / 60, drag(aim - 150));
  g.update(1 / 60, drag(aim));
  assert.notEqual(g.getState().paddle.vx, 0);
  assert.ok(!chartLock(g.getState()), 'no promise while the paddle is still moving');
  for (let n = 0; n < 200 && g.getState().paddle.x !== aim; n++) g.update(1 / 60, drag(aim));
  g.update(1 / 60, input());
  assert.ok(chartLock(g.getState()), 'the guide is locked on star 1');
  g.update(1 / 60, drag(aim, { clicked: true }));
  assert.ok(!g.getState().docked, 'the tap launched');
  for (let n = 0; n < 240 && g.getState().chart.lit === 0; n++) g.update(1 / 60, input());
  const s = g.getState();
  assert.equal(s.chart.lit, 1);
  assert.equal(s.chart.state, 'open');
  assert.equal(s.chart.points.length, 1);
  assert.equal(s.status.en, `Field 1/${LEVEL_COUNT} · 3 balls · Chart 1/4`);
  assert.equal(s.status.zh, `区域 1/${LEVEL_COUNT} · 3 个球 · 星图 1/4`);
  assert.ok(h.sounds.includes('star1'));
  assert.ok(s.popups.some((p) => p.text === '★ 1/4'));
});

test('charting pays a bonus and a star shot; a star out of order forfeits both for the field', () => {
  const charted = chartist(open(1)),
    a = charted.end;
  assert.equal(a.chart.state, 'done');
  assert.equal(a.starShot, STAR_SHOT_BRICKS);
  const before = a.score;
  const { g, h } = open(1),
    struck = breakStarOutOfOrder(g);
  assert.ok(struck, 'some launch breaks a later star first');
  let b = g.getState();
  assert.equal(b.chart.state, 'dim');
  assert.equal(b.dimmed, 1);
  assert.equal(b.chart.lit, 0);
  assert.equal(b.score, 75, 'the brick itself still scores, with no penalty');
  assert.equal(b.status.en, `Field 1/${LEVEL_COUNT} · 3 balls · Chart dimmed`);
  assert.equal(b.status.zh, `区域 1/${LEVEL_COUNT} · 3 个球 · 星图已暗`);
  assert.ok(h.sounds.includes('dimmed'));
  assert.ok(b.popups.some((p) => p.text?.en === 'CHART DIMMED' && CJK.test(p.text.zh)));
  const rng = seeded(11),
    memory = {};
  let bricksBroken = 0;
  for (let n = 0; n < 60 * 240 && b.level === 1 && b.phase === 'playing'; n++) {
    g.update(1 / 60, wander(b, rng, memory));
    const next = g.getState();
    if (next.level === 1) {
      assert.equal(next.chart.state, 'dim', 'a dimmed chart never comes back on its field');
      assert.equal(next.chart.lit, 0);
      assert.equal(next.starShot, 0);
      bricksBroken = next.destroyed;
    }
    b = next;
  }
  assert.equal(b.level, 2, 'the field was cleared the ordinary way');
  assert.equal(bricksBroken >= 23, true);
  assert.equal(b.charted, 0);
  assert.ok(!h.sounds.includes('constellation'));
  assert.ok(before >= CHART_BONUS, 'the charting run banked the bonus');
  assert.deepEqual(b.chart, { total: 4, lit: 0, state: 'open', points: [], glow: 0 });
});

test('the bonus is paid once a field and the star shot pierces exactly four bricks there', () => {
  const run = chartist(open(1)),
    { g, h } = run;
  let s = run.end;
  const paid = h.sounds.filter((name) => name === 'constellation').length;
  assert.equal(paid, 1);
  const rng = seeded(5),
    memory = {};
  let pierced = 0,
    straight = 0,
    bounced = 0;
  for (let n = 0; n < 120 * 200 && s.level === 1 && s.phase === 'playing'; n++) {
    g.update(1 / 120, wander(s, rng, memory));
    const next = g.getState();
    if (next.level !== 1) break;
    assert.equal(next.chart.state, 'done');
    assert.equal(next.charted, 1);
    assert.ok(next.starShot <= s.starShot && next.starShot >= 0);
    const used = s.starShot - next.starShot,
      broken = next.destroyed - s.destroyed;
    if (used > 0) {
      pierced += used;
      assert.ok(broken >= used, 'every charge breaks a brick outright');
      if (next.ball.vx === s.ball.vx && next.ball.vy === s.ball.vy) straight++;
    } else if (broken > 0 && next.starShot === 0 && next.ball.vy !== s.ball.vy) bounced++;
    s = next;
  }
  assert.equal(pierced, STAR_SHOT_BRICKS);
  assert.ok(straight >= 1, 'a piercing ball keeps its heading');
  assert.ok(bounced >= 1, 'once spent, the ball bounces off bricks again');
  assert.equal(h.sounds.filter((name) => name === 'constellation').length, 1);
  assert.ok(s.status.en.endsWith('Chart complete') || s.level !== 1);
});

test('a new field, a lost ball, a retry and a fresh instance each treat the chart correctly', () => {
  const run = chartist(open(1)),
    { g } = run,
    rng = seeded(3),
    memory = {};
  let s = run.end;
  for (let n = 0; n < 60 * 300 && s.level === 1 && s.phase === 'playing'; n++) {
    g.update(1 / 60, wander(s, rng, memory));
    s = g.getState();
  }
  assert.equal(s.level, 2);
  assert.deepEqual(s.chart, { total: 4, lit: 0, state: 'open', points: [], glow: 0 });
  assert.equal(s.starShot, 0, 'unspent star shot charges stay on their field');
  assert.equal(s.charted, 1);
  assert.deepEqual(
    s.bricks
      .filter((b) => b.star > 0)
      .map((b) => b.star)
      .sort(),
    [1, 2, 3, 4],
  );

  const second = open(3),
    aim = lockSpot(second.g.getState());
  launchAt(second.g, aim);
  for (let n = 0; n < 60 * 30 && second.g.getState().lives === 3; n++)
    second.g.update(1 / 60, drag(aim < 240 ? 430 : 50));
  const afterMiss = second.g.getState();
  assert.equal(afterMiss.lives, 2);
  assert.equal(afterMiss.chart.lit, 1, 'a lost ball keeps the stars already charted');
  assert.equal(afterMiss.chart.state, 'open');

  const retry = open(3).g.getState();
  assert.deepEqual(retry.chart, { total: 4, lit: 0, state: 'open', points: [], glow: 0 });
  assert.equal(retry.charted, 0);
  assert.equal(retry.dimmed, 0);
  assert.equal(retry.starShot, 0);
  assert.deepEqual(retry.bounces, { paddle: 0, wall: 0 });
});

function scriptedIgnoringStars(level) {
  const { g } = open(level, { seed: 3 });
  for (let n = 0; n < 60 * 40; n++) {
    const phase = Math.floor((n / 60) * 2) % 4,
      keys = [['ArrowRight'], [], ['ArrowLeft'], ['ArrowLeft']][phase],
      press = n % 300 === 0 ? ['Space'] : n % 420 === 180 ? ['ArrowDown'] : [];
    g.update(1 / 60, input(keys, press));
  }
  return g.getState();
}
test('a player who never charts gets the game as it was before constellations', () => {
  const recorded = {
    1: { score: 1230, lives: 2, bricks: 9, destroyed: 15, catches: 0, x: 48, y: 277 },
    6: { score: 675, lives: 0, bricks: 16, destroyed: 8, catches: 3, x: 340.007579, y: 328.505105 },
    20: {
      score: 4075,
      lives: 0,
      bricks: 1,
      destroyed: 39,
      catches: 0,
      x: 131.980585,
      y: 327.739879,
    },
    24: {
      score: 575,
      lives: 0,
      bricks: 13,
      destroyed: 7,
      catches: 2,
      x: 142.914721,
      y: 327.758789,
    },
    30: {
      score: 1525,
      lives: 0,
      bricks: 18,
      destroyed: 18,
      catches: 1,
      x: 448.274341,
      y: 327.201946,
    },
  };
  for (const [level, old] of Object.entries(recorded)) {
    const s = scriptedIgnoringStars(Number(level));
    assert.equal(s.charted, 0, `field ${level}: the script never completes a chart`);
    assert.equal(s.starShot, 0);
    assert.equal(s.score, old.score, `field ${level} score`);
    assert.equal(s.lives, old.lives);
    assert.equal(s.bricks.length, old.bricks);
    assert.equal(s.destroyed, old.destroyed);
    assert.equal(s.catches, old.catches);
    assert.ok(Math.abs(s.ball.x - old.x) < 1e-5 && Math.abs(s.ball.y - old.y) < 1e-5);
  }
});

test('a charting run plays out the same at 30, 60 and 120 Hz', () => {
  for (const level of [1, 6, 24]) {
    const tape = [],
      slow = chartist(open(level), { hz: 30, tape }).end;
    assert.equal(slow.chart.state, 'done', `field ${level} at 30 Hz`);
    for (const hz of [60, 120]) {
      const { g } = open(level),
        hold = hz / 30;
      for (const frame of tape)
        for (let k = 0; k < hold; k++)
          g.update(1 / hz, k === 0 ? frame : { ...frame, pressed: () => false });
      const fast = g.getState();
      assert.deepEqual(fast.chart, slow.chart, `field ${level} at ${hz} Hz`);
      assert.equal(fast.score, slow.score);
      assert.equal(fast.starShot, slow.starShot);
      assert.equal(fast.lives, slow.lives);
      assert.equal(fast.bricks.length, slow.bricks.length);
      assert.ok(Math.abs(fast.ball.x - slow.ball.x) < 1e-6);
      assert.ok(Math.abs(fast.ball.y - slow.ball.y) < 1e-6);
    }
  }
});

test('when the guide locks on the due star, launching on that tick strikes it first', () => {
  const cases = [
    [1, 60],
    [6, 60],
    [13, 60],
    [22, 60],
    [24, 60],
    [30, 60],
    [1, 30],
    [24, 120],
    [6, 0],
    [28, 0],
  ];
  for (const [level, hz] of cases) {
    const rng = seeded(level * 7 + 3),
      dt = hz ? () => 1 / hz : () => 0.008 + rng() * 0.026,
      rate = hz ? `${hz} Hz` : 'uneven frames';
    let locks = 0,
      probes = 0;
    for (const wait of [0, 37, 111, 290, 419])
      for (let x = 52; x <= 428; x += 4) {
        const { g } = open(level);
        for (let n = 0; n < 400 && g.getState().paddle.x !== x; n++) g.update(dt(), drag(x));
        for (let n = 0; n <= (wait * (hz || 60)) / 60; n++) g.update(dt(), input());
        const now = g.getState();
        probes++;
        if (!chartLock(now)) continue;
        locks++;
        const due = starBrick(now, 1),
          before = hpTotal(now),
          label = `field ${level} at ${rate}, x ${x}, wait ${wait}`;
        g.update(dt(), input([], ['Space']));
        let s = g.getState();
        for (let n = 0; n < 600 && hpTotal(s) === before && !s.docked; n++) {
          g.update(dt(), input());
          s = g.getState();
        }
        const after = starBrick(s, 1);
        assert.ok(hpTotal(s) < before, `${label}: nothing was struck`);
        assert.ok(!after || after.hp < due.hp, `${label}: the launch struck another brick first`);
        assert.equal(before - hpTotal(s), 1, `${label}: and only that brick`);
        if (due.hp === 1) assert.equal(s.chart.lit, 1, label);
      }
    assert.ok(locks >= 5, `field ${level}: the lock showed ${locks} times in ${probes}`);
    assert.ok(locks < probes, `field ${level}: the lock is not always on`);
  }
});

const tap = (x, y, clicked = true) => input([], [], { x, y, down: true, clicked });
const LAUNCH_ROUTES = [
  ...['Space', 'ArrowUp', 'KeyW'].map((code) => [code, () => input([], [code]), () => input()]),
  ...[-60, -5, -1, 1, 5, 60].map((offset) => [
    `tap ${offset} px from the paddle centre`,
    (now) => tap(now.paddle.x + offset, 200),
    (now) => tap(now.paddle.x + offset, 200, false),
  ]),
  ...[
    [0, 0],
    [479, 0],
    [0, 319],
    [479, 319],
  ].map(([x, y]) => [`tap corner ${x},${y}`, () => tap(x, y), () => tap(x, y, false)]),
];
function flyToFirstContact(g, hz, rest, route) {
  const [, launch, finger] = route;
  g.update(1 / hz, launch(rest));
  let s = g.getState();
  for (let n = 1; n < 6 * hz; n++) {
    if (
      s.clangs > rest.clangs ||
      hpTotal(s) < hpTotal(rest) ||
      s.bricks.length < rest.bricks.length
    )
      break;
    if (s.docked || s.lives < rest.lives || (s.ball.vy > 0 && s.ball.y > 250)) break;
    g.update(1 / hz, n < hz / 5 ? finger(rest) : input());
    s = g.getState();
  }
  return s;
}
test('every launch route leaves from rest, so a tap anywhere flies exactly as the guide shows', () => {
  for (const level of [1, 6, 21, 24, 30]) {
    let locked = 0,
      steelFirst = 0,
      brickFirst = 0;
    for (const hz of [30, 60, 120]) {
      const spots = new Set([lockSpot(open(level).g.getState()) ?? 200, 70, 150, 240, 330, 410]);
      for (const spot of spots)
        for (const route of LAUNCH_ROUTES) {
          const { g } = open(level);
          for (let n = 0; n < 400 && g.getState().paddle.x !== spot; n++)
            g.update(1 / hz, drag(spot));
          g.update(1 / hz, input());
          const rest = g.getState(),
            label = `field ${level} at ${hz} Hz, paddle ${spot}, ${route[0]}`;
          assert.equal(rest.paddle.vx, 0, label);
          const preview = launchPreview(rest),
            lock = chartLock(rest),
            due = starBrick(rest, 1),
            s = flyToFirstContact(g, hz, rest, route),
            same = (b) => (b.baseX ?? b.x) === preview.first?.x && b.y === preview.first?.y,
            aimed = rest.bricks.find(same),
            after = s.bricks.find(same);
          assert.ok(preview.points.length >= 2, `${label}: the guide draws a path`);
          if (!preview.first) {
            assert.equal(s.clangs, rest.clangs, `${label}: the guide showed no brick`);
            assert.equal(hpTotal(s), hpTotal(rest), `${label}: the guide showed no brick`);
          } else if (preview.first.kind === 'steel') {
            steelFirst++;
            assert.ok(s.clangs > rest.clangs, `${label}: the guide ended on steel`);
          } else {
            brickFirst++;
            assert.ok(aimed, label);
            assert.ok(!after || after.hp < aimed.hp, `${label}: the guide ended on another brick`);
          }
          if (!lock) continue;
          locked++;
          const star = starBrick(s, 1);
          assert.equal(preview.strike.star, 1, label);
          assert.ok(!star || star.hp < due.hp, `${label}: a locked launch missed the due star`);
          assert.equal(hpTotal(rest) - hpTotal(s), 1, `${label}: and struck only that star`);
        }
    }
    assert.ok(locked >= LAUNCH_ROUTES.length, `field ${level}: ${locked} locked launches`);
    assert.ok(brickFirst > 0, `field ${level}: guides ending on a brick`);
    if (level === 21 || level === 24)
      assert.ok(steelFirst > 0, `field ${level}: guides ending on steel`);
  }
});

test('a tap launches from rest, a held key still throws the ball, and frame rate does not matter', () => {
  for (const hz of [30, 60, 120]) {
    const { g } = open(1);
    g.update(1 / hz, tap(0, 319));
    const tapped = g.getState();
    assert.ok(!tapped.docked);
    assert.ok(Math.abs(tapped.ball.vx - 95) < 1e-9, `${hz} Hz tap launch vx ${tapped.ball.vx}`);
    assert.ok(Math.abs(tapped.ball.vy + 195) < 1e-9);
    assert.ok(tapped.paddle.x < 240, 'the paddle then follows the finger');
    for (const launch of [
      input(['ArrowRight'], ['Space']),
      input(['ArrowRight'], [], tap(0, 0).pointer),
    ]) {
      const thrown = open(1).g;
      thrown.update(1 / hz, launch);
      const s = thrown.getState();
      assert.ok(Math.abs(s.ball.vx - 405) < 1e-6, `${hz} Hz steering launch vx ${s.ball.vx}`);
    }
  }
  const runs = [30, 60, 120].map((hz) => {
    const { g } = open(6),
      hold = hz / 30;
    for (let n = 0; n < 45 * hold; n++)
      g.update(1 / hz, n === 0 ? tap(120, 300) : n < 6 * hold ? tap(120, 300, false) : input());
    return g.getState();
  });
  for (const fast of runs.slice(1)) {
    assert.equal(fast.score, runs[0].score);
    assert.equal(fast.bricks.length, runs[0].bricks.length);
    assert.ok(Math.abs(fast.ball.x - runs[0].ball.x) < 1e-6);
    assert.ok(Math.abs(fast.ball.y - runs[0].ball.y) < 1e-6);
    assert.ok(Math.abs(fast.paddle.x - runs[0].paddle.x) < 1e-6);
  }
});

test('the lock never shows for a moving paddle, a flying ball, a dimmed or a finished chart', () => {
  const { g } = open(1),
    aim = lockSpot(g.getState());
  for (let n = 0; n < 200 && g.getState().paddle.x !== aim - 150; n++)
    g.update(1 / 60, drag(aim - 150));
  assert.ok(!chartLock(g.getState()), 'the guide does not lock on other bricks');
  for (let n = 0; n < 200 && g.getState().paddle.x !== aim; n++) {
    g.update(1 / 60, drag(aim));
    assert.ok(!chartLock(g.getState()) || g.getState().paddle.vx === 0);
  }
  g.update(1 / 60, input());
  assert.ok(chartLock(g.getState()));
  g.update(1 / 60, input([], ['Space']));
  assert.ok(!chartLock(g.getState()), 'no lock once the ball flies');
  const dim = open(1).g;
  breakStarOutOfOrder(dim);
  for (let n = 0; n < 60 * 30 && !dim.getState().docked; n++)
    dim.update(1 / 60, drag(landingX(dim.getState().ball)));
  const done = chartist(open(1)).end;
  for (const state of [dim.getState(), done])
    for (let x = 52; x <= 428; x += 8)
      assert.ok(!chartLock({ ...state, docked: true, paddle: { ...state.paddle, x, vx: 0 } }));
});

test('steel, shutters, reactors and the dry-spell catch each have a rule with the chart', () => {
  for (const n of FIELDS.filter((n) => n >= 21)) {
    const bricks = makeBricks(n);
    assert.ok(bricks.some((b) => b.kind === 'steel'));
    assert.ok(bricks.filter((b) => b.star > 0).every((b) => b.kind !== 'steel'));
  }
  const shutters = chartist(open(24));
  assert.equal(shutters.end.chart.state, 'done', 'charted behind drifting steel shutters');

  const beams = chartist(open(21)),
    isSteel = (b) => b.kind === 'steel';
  assert.equal(beams.end.starShot, STAR_SHOT_BRICKS);
  let flying = beams.end;
  for (let n = 0; n < 60 * 20 && !beams.g.getState().docked; n++) {
    flying = beams.g.getState();
    beams.g.update(1 / 60, drag(landingX(flying.ball) < 240 ? 430 : 50));
  }
  const charged = beams.g.getState();
  assert.ok(charged.docked && charged.lives === flying.lives - 1, 'the ball was let go');
  assert.ok(charged.starShot > 0, 'charges are left');
  assert.equal(charged.starShot, flying.starShot, 'a lost ball keeps its star shot');
  let under = null;
  for (let x = 60; x <= 420 && under === null; x += 4) {
    const trial = structuredClone(charged),
      rng = seeded(7);
    for (let k = 0; k < 200 && trial.paddle.x !== x; k++) stepBreaker(trial, 1 / 60, drag(x), rng);
    stepBreaker(trial, 1 / 60, input([], ['Space']), rng);
    for (let k = 0; k < 120 && trial.clangs === charged.clangs && !trial.docked; k++) {
      if (trial.destroyed > charged.destroyed) break;
      stepBreaker(trial, 1 / 60, input(), rng);
    }
    if (trial.clangs > charged.clangs && trial.destroyed === charged.destroyed) under = x;
  }
  assert.notEqual(under, null, 'some launch meets a steel beam first');
  launchAt(beams.g, under);
  let clanged = beams.g.getState();
  for (let n = 0; n < 120 && clanged.clangs === charged.clangs; n++) {
    beams.g.update(1 / 60, input());
    clanged = beams.g.getState();
  }
  assert.ok(clanged.clangs > charged.clangs);
  assert.equal(clanged.starShot, charged.starShot, 'steel is never pierced and costs no charge');
  assert.ok(clanged.ball.vy > 0, 'the charged ball bounces off steel');
  assert.equal(clanged.bricks.filter(isSteel).length, charged.bricks.filter(isSteel).length);
  assert.equal(clanged.destroyed, charged.destroyed);

  const { g, h } = open(5),
    now = g.getState(),
    reactor = now.bricks.find((b) => b.kind === 'reactor');
  let fuse = null;
  for (let x = 52; x <= 428 && fuse === null; x += 2) {
    const trial = structuredClone(now),
      rng2 = seeded(7);
    for (let k = 0; k < 200 && trial.paddle.x !== x; k++) stepBreaker(trial, 1 / 60, drag(x), rng2);
    stepBreaker(trial, 1 / 60, input([], ['Space']), rng2);
    for (let k = 0; k < 60 * 60 && trial.lives === 3 && trial.blasts.length === 0; k++)
      stepBreaker(trial, 1 / 60, drag(landingX(trial.ball)), rng2);
    if (trial.blasts.length && trial.chart.lit === 0 && trial.chart.state === 'dim') fuse = x;
  }
  assert.ok(reactor && fuse !== null, 'some rally sets the reactor off before any star is lit');
  launchAt(g, fuse);
  for (let k = 0; k < 60 * 60 && g.getState().blasts.length === 0; k++)
    g.update(1 / 60, drag(landingX(g.getState().ball)));
  const blasted = g.getState();
  assert.equal(blasted.chart.state, 'dim', 'a star lost to a reactor blast dims the chart');
  assert.equal(blasted.chart.lit, 0);
  assert.ok(h.sounds.includes('dimmed'));

  const dry = open(21);
  dry.g.update(1 / 60, input([], ['Space']));
  for (let n = 0; n < 60 * 10 && !dry.g.getState().docked; n++)
    dry.g.update(1 / 60, rallyByKeys(dry.g.getState()));
  let d = dry.g.getState();
  assert.ok(d.docked && d.catches === 2, 'a catch was spent to aim');
  const chartBefore = d.chart,
    harmless = (now) => (plan) => {
      const outcome = foresee(now, plan, 60);
      return !outcome.lost && hpTotal(outcome.end) === hpTotal(now);
    };
  let plan = null,
    start = null;
  for (let n = 0; n < 60 * 60 && d.catches === 2; n++) {
    if (!plan || windowOver(plan, start, d)) {
      start = d;
      const plans = d.docked ? launchPlans(d) : bouncePlans(d);
      plan = { ...(plans.find(harmless(d)) ?? plans[0]) };
    }
    dry.g.update(1 / 60, planInput(plan, d));
    d = dry.g.getState();
  }
  assert.equal(d.catches, 3, `a ${DROUGHT_SECONDS} s dry spell hands the catch back`);
  assert.ok(d.popups.some((p) => p.text?.en === 'CATCH +1 · DOWN TO AIM'));
  assert.deepEqual(d.chart, chartBefore, 'a refill never lights, dims or pays a chart');
  assert.equal(d.charted, 0);
  assert.equal(d.starShot, 0);
});

test('idle, mashing and random keys almost never chart a field; careless rallies rarely do', () => {
  const seeds = [1, 2, 3, 4, 5];
  for (const policy of ['idle', 'mash', 'randomKeys']) {
    let done = 0;
    for (const n of FIELDS)
      for (const seed of seeds)
        if (playUntilChartSettles(policy, n, seed, policy === 'idle' ? 10 : 100).end.charted > 0)
          done++;
    assert.ok(done <= 1, `${policy} charted ${done} of ${FIELDS.length * seeds.length} fields`);
  }
  let lucky = 0,
    worst = 0;
  for (const n of FIELDS) {
    let here = 0;
    for (let seed = 1; seed <= 10; seed++)
      if (playUntilChartSettles('wander', n, seed).end.charted > 0) here++;
    lucky += here;
    worst = Math.max(worst, here);
  }
  assert.ok(lucky <= 30, `a careless rally charted ${lucky} of 300 fields`);
  assert.ok(worst <= 4, `a careless rally charted one field ${worst} times in 10`);
});

test('every cue of the voice is reached by play and the bounce cues stay sparse', () => {
  const heard = new Set(),
    known = voiceSounds(meta.audio);
  const charted = chartist(open(1));
  charted.h.sounds.forEach((name) => heard.add(name));
  const dimmed = open(1);
  breakStarOutOfOrder(dimmed.g);
  dimmed.h.sounds.forEach((name) => heard.add(name));
  for (const level of [1, 21, 24]) {
    const { g, h } = open(level, { seed: 4 }),
      rng = seeded(9),
      memory = {},
      bounceTimes = [];
    let s = g.getState();
    for (let n = 0; n < 60 * 60 && s.phase === 'playing'; n++) {
      const mark = h.sounds.length;
      g.update(1 / 60, wander(s, rng, memory));
      s = g.getState();
      const fresh = h.sounds.slice(mark);
      assert.ok(fresh.length <= 2, `field ${level}: ${fresh.join(',')} in one frame`);
      if (fresh.some((name) => name === 'paddle' || name === 'wall')) {
        assert.equal(fresh.length, 1, 'a bounce cue never doubles another sound');
        bounceTimes.push(s.time);
      }
    }
    h.sounds.forEach((name) => heard.add(name));
    for (let i = 1; i < bounceTimes.length; i++)
      assert.ok(bounceTimes[i] - bounceTimes[i - 1] >= 0.15 - 1e-9, 'bounce cues are spaced out');
    assert.ok(h.sounds.length / Math.max(1, s.time) < 6, `field ${level} sounds per second`);
  }
  for (const cue of [...OWN_CUES, 'coin'])
    assert.ok(heard.has(cue), `cue ${cue} was never emitted`);
  for (const name of heard) assert.ok(known.includes(name), `sound ${name} is not declared`);
});

test('the observatory draws the chart in every state, in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const intro = open(1, { lang }),
      first = textCanvas();
    intro.g.draw(first.ctx);
    assertReadable(first.drawn, lang, `${lang} intro`);
    const hint =
      lang === 'en'
        ? `BREAK THE STARS IN ORDER 1-2-3-4: +${CHART_BONUS} AND A STAR SHOT`
        : `按 1-2-3-4 的顺序击碎编号砖：+${CHART_BONUS} 分和星弹`;
    assert.ok(first.drawn.some((d) => d.text === hint));
    for (const digit of ['1', '2', '3', '4'])
      assert.ok(
        first.drawn.some((d) => d.text === digit && d.y < 200),
        `star ${digit} is numbered`,
      );
    assert.ok(!first.fills.some((f) => f.style === '#0c162b'), 'the navy template is gone');
    assert.ok(first.fills.filter((f) => f.w <= 2 && f.h <= 1).length >= 100, 'a dense starfield');

    const aim = lockSpot(intro.g.getState());
    for (let n = 0; n < 200 && intro.g.getState().paddle.x !== aim - 150; n++)
      intro.g.update(1 / 60, drag(aim - 150));
    intro.g.update(1 / 60, drag(aim));
    const moving = textCanvas();
    intro.g.draw(moving.ctx);
    assert.ok(!moving.fills.some((f) => f.style === '#ffd65a'), 'no lock while the paddle moves');
    for (let n = 0; n < 200 && intro.g.getState().paddle.x !== aim; n++)
      intro.g.update(1 / 60, drag(aim));
    intro.g.update(1 / 60, input());
    const locked = textCanvas();
    intro.g.draw(locked.ctx);
    assert.ok(
      locked.fills.some((f) => f.style === '#ffd65a'),
      'a locked guide turns gold',
    );
    assert.ok(locked.fills.filter((f) => f.style === '#ffffff' && f.w * f.h === 6).length >= 8);
    for (let n = 0; n < 200 && intro.g.getState().paddle.x !== 60; n++)
      intro.g.update(1 / 60, drag(60));
    intro.g.update(1 / 60, input());
    const astray = textCanvas();
    intro.g.draw(astray.ctx);
    assert.ok(!chartLock(intro.g.getState()));
    assert.ok(!astray.fills.some((f) => f.style === '#ffd65a'), 'an unlocked guide stays pale');
    assertReadable(locked.drawn, lang, `${lang} locked`);

    const partial = open(1, { lang });
    chartist(partial, { until: (s) => s.chart.lit >= 2 });
    const mid = textCanvas();
    partial.g.draw(mid.ctx);
    assert.equal(partial.g.getState().chart.lit, 2);
    assertReadable(mid.drawn, lang, `${lang} partial`);
    assert.ok(
      !mid.drawn.some((d) => d.text === '1' && d.y > 50 && d.y < 200),
      'lit stars are gone',
    );
    assert.ok(mid.drawn.some((d) => d.text === '3' && d.y > 50 && d.y < 200));

    const dim = open(1, { lang });
    breakStarOutOfOrder(dim.g);
    const dimmed = textCanvas();
    dim.g.draw(dimmed.ctx);
    assertReadable(dimmed.drawn, lang, `${lang} dimmed`);
    assert.ok(dimmed.drawn.some((d) => d.text === (lang === 'en' ? 'CHART DIMMED' : '星图暗了')));
    assert.ok(!dimmed.drawn.some((d) => /^[1-4]$/.test(d.text) && d.y > 50 && d.y < 200));

    const done = chartist(open(1, { lang })),
      bright = textCanvas();
    done.g.draw(bright.ctx);
    assertReadable(bright.drawn, lang, `${lang} done`);
    assert.ok(bright.drawn.some((d) => d.text === (lang === 'en' ? 'SHOT ×4' : '星弹 ×4')));
    assert.ok(
      bright.drawn.some((d) =>
        d.text.startsWith(
          lang === 'en' ? `CONSTELLATION +${CHART_BONUS}` : `星座连成 +${CHART_BONUS}`,
        ),
      ),
    );
    for (let n = 0; n < 150; n++) done.g.update(1 / 60, drag(landingX(done.g.getState().ball)));
    const faded = textCanvas();
    done.g.draw(faded.ctx);
    assert.ok(done.g.getState().chart.glow === 0 || done.g.getState().level !== 1);
    assertReadable(faded.drawn, lang, `${lang} outline`);

    const select = textCanvas(),
      menu = harness({ lang });
    menu.env.progress = { unlocked: () => 12, unlock() {} };
    const picker = createGame(menu.env);
    picker.update(1 / 60, input());
    picker.draw(select.ctx);
    assertReadable(select.drawn, lang, `${lang} select`);
    assert.ok(!select.fills.some((f) => f.style === '#0c162b'));
  }
});
test('shake and flashes are not left frozen on screen when the run ends', () => {
  const { g, h } = open(3, { seed: 2 });
  for (let n = 0; n < 60 * 200 && g.getState().phase === 'playing'; n++)
    g.update(1 / 60, input([], ['Space', 'ArrowUp', 'Enter']));
  const s = g.getState();
  assert.equal(s.phase, 'lost');
  assert.equal(h.ends.length, 1);
  assert.ok(s.shake > 0 && s.flash > 0, 'the last miss shook the screen');
  const canvas = textCanvas();
  g.draw(canvas.ctx);
  assert.deepEqual(canvas.shifts, [[0, 0]]);
  assert.ok(!canvas.fills.some((f) => String(f.style).startsWith('rgba(255, 244, 214')));
});

test('a long seeded campaign of charting and rallying stays finite, bounded and ends once', () => {
  for (const seed of [1, 2, 3]) {
    const game = open(seed === 1 ? 1 : seed === 2 ? 12 : 26, { seed }),
      { g, h } = game,
      rng = seeded(seed + 40),
      memory = {};
    let charted = 0;
    for (let round = 0; round < 6 && g.getState().phase === 'playing'; round++) {
      chartist(game, { limit: 60 });
      const level = g.getState().level;
      for (let n = 0; n < 60 * 90; n++) {
        const now = g.getState();
        if (now.phase !== 'playing' || now.level !== level) break;
        g.update(1 / 60, wander(now, rng, memory));
        if (n % 20) continue;
        const s = g.getState();
        finiteDeep(s);
        assert.ok(s.chart.points.length <= 4 && s.chart.lit <= s.chart.total);
        assert.ok(s.popups.length <= 8 && s.shards.length <= 48 && s.blasts.length <= 6);
        assert.ok(s.trail.length <= 9 && s.particles.length <= 30 && s.powerups.length <= 40);
        assert.ok(s.starShot >= 0 && s.starShot <= STAR_SHOT_BRICKS);
        assert.ok(s.charted >= charted && s.charted <= round + 1);
        assert.ok(['open', 'dim', 'done'].includes(s.chart.state));
        charted = s.charted;
        if (n % 600 === 0) g.draw(mockContext());
      }
    }
    const end = g.getState();
    assert.doesNotThrow(() => JSON.stringify(end));
    assert.ok(h.ends.length <= 1);
    assert.equal(h.ends.length, end.phase === 'playing' ? 0 : 1);
    assert.ok(end.score <= 100000);
    assert.ok(charted >= 1, `seed ${seed} charted ${charted} fields`);
  }
});
