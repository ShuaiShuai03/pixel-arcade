import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta, LEVELS, LEVEL_COUNT, PHYSICS } from '../src/games/grapnel-gorge.js';
import {
  PITON,
  PITON_KEY,
  PITON_NOTICES,
  PITON_REASONS,
  PITON_RISKS,
  PITON_RISK_NOTICES,
  restAngle,
  sweepAngle,
} from '../src/games/grapnel-gorge-piton.js';
import { segmentHit } from '../src/games/grapnel-gorge-math.js';
import { wrapText } from '../src/games/grapnel-gorge-menu.js';
import { THEMES } from '../src/games/grapnel-gorge-scene.js';
import { InputState } from '../src/shared/input.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const RATES = [30, 60, 120];
const R = PHYSICS.radius;
const CEILING = 36;
const CJK = /[　-〿一-鿿＀-￯]/;
const CANVAS = { width: 480, height: 320 };
const OWN_CUES = ['piton', 'dull', 'crack', 'splash', 'ratchet'];
const HOUSE_COLORS = ['#27384a', '#343d4c', '#283e4f', '#192d38', '#182e37', '#101b2d'];
const FRESH_PITON = {
  stock: 1,
  id: null,
  x: 0,
  y: 0,
  nx: 0,
  ny: 0,
  note: 'ready',
  cueAt: -1,
  holding: false,
  hold: 0,
  rest: 90,
  rock: -1,
  risk: '',
};
const near = (a, b, tolerance = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);

const memoryStore = (start = 1) => {
  const store = { value: start, saved: [] };
  store.unlocked = () => store.value;
  store.unlock = (n) => {
    store.saved.push(n);
    store.value = Math.max(store.value, n);
  };
  return store;
};
function startAt(level, { lang = 'en', seed = 1, store = memoryStore(level) } = {}) {
  const h = harness({ lang, seed });
  h.env.progress = store;
  const g = createGame(h.env);
  if (level > 1) g.update(1 / 60, input([], ['Space']));
  return { g, h, store };
}
const finished = (s) => s.betweenRoutes || s.phase === 'won';
const step = (g, hz, held = [], pressed = [], pointer = {}) =>
  g.update(1 / hz, input(held, pressed, pointer));
function run(g, hz, seconds, held = []) {
  for (let k = 0; k < Math.round(hz * seconds); k++) step(g, hz, held);
}
const tapPiton = (g, hz = 60) => step(g, hz, [], [PITON_KEY]);
function holdUntil(g, wanted, hz = 60, limit = 6) {
  step(g, hz, [PITON_KEY], [PITON_KEY]);
  for (let k = 0; k < hz * limit; k++) {
    const s = g.getState();
    if (wanted(s.pitonAim, s)) break;
    step(g, hz, [PITON_KEY]);
  }
  return g.getState().pitonAim;
}
const slide = (g, ahead, hz = 60) =>
  holdUntil(g, (aim, s) => aim.valid && Math.abs(aim.x - s.player.x) >= ahead, hz);
const pitonOf = (s) => s.anchors.find((a) => a.piton) ?? null;
const padUnder = (s) =>
  s.platforms.find(
    (p) =>
      s.player.x >= p.x - 1 && s.player.x <= p.x + p.w + 1 && Math.abs(s.player.y + R - p.y) < 1.5,
  ) ?? null;
const safeDots = (s) => {
  const dots = s.landing.at(-1);
  return (
    !!dots?.landing &&
    s.platforms.some((p) => p.id > 0 && dots.x >= p.x + 4 && dots.x <= p.x + p.w - 4)
  );
};
function ride(g, { hz = 60, seconds = 14, hook = true } = {}) {
  const hooked = new Set();
  if (hook) step(g, hz, [], ['Space']);
  for (let k = 0; k < hz * seconds; k++) {
    const s = g.getState();
    if (s.rope) hooked.add(s.rope.id);
    if (finished(s) || s.phase !== 'playing') break;
    if (!s.rope && s.player.ground && k > 10) break;
    const release = s.rope && safeDots(s);
    step(g, hz, s.rope && !release ? ['ArrowUp'] : [], release ? ['Space'] : []);
  }
  return { s: g.getState(), hooked: [...hooked] };
}
function toCairn(level, cairn, lang = 'en') {
  const made = startAt(level, { lang }),
    { g } = made,
    held = new Set();
  let since = 0;
  for (let k = 0; cairn > 0 && k < 60 * 30; k++) {
    const s = g.getState(),
      pad = padUnder(s),
      pressed = [];
    if (finished(s) || s.lives < PHYSICS.lives) return null;
    if (pad?.id === cairn && Math.abs(s.player.vx) < 2 && !s.rope) break;
    if (s.rope) {
      if (safeDots(s)) pressed.push('Space');
    } else if (pad?.id === 0) {
      if (s.player.x < pad.x + pad.w - 30) held.add('ArrowRight');
      else {
        held.delete('ArrowRight');
        if (Math.abs(s.player.vx) < 5 && s.anchors.some((a) => a.eligible) && k - since > 20) {
          pressed.push('Space');
          since = k;
        }
      }
    }
    step(g, 60, s.rope ? ['ArrowUp'] : [...held], pressed);
  }
  return padUnder(g.getState())?.id === cairn ? made : null;
}
function standAt(g, share, facing) {
  const pad = padUnder(g.getState()),
    target = pad.x + 10 + (pad.w - 20) * share;
  for (let k = 0; k < 300; k++) {
    const s = g.getState(),
      off = target - s.player.x;
    if (!s.player.ground) return false;
    if (Math.abs(off) < 3 && Math.abs(s.player.vx) < 1) break;
    step(g, 60, Math.abs(off) < 3 ? [] : [off > 0 ? 'ArrowRight' : 'ArrowLeft']);
  }
  step(g, 60, [facing]);
  run(g, 60, 0.5);
  return g.getState().player.ground;
}
function plainReel(g, h, seconds = PITON.plainSeconds) {
  const from = h.sounds.length,
    lives = g.getState().lives;
  let cutAt = null;
  for (let k = 0; k < seconds * 60 && !cutAt; k++) {
    step(g, 60, ['ArrowUp'], k === 0 ? ['Space'] : []);
    if (h.sounds.slice(from).includes('hit')) cutAt = g.getState().flash;
  }
  const s = g.getState();
  return {
    cutAt,
    lifeLost: s.lives < lives,
    splash: h.sounds.slice(from).includes('splash'),
    harmed: !!cutAt || s.lives < lives || h.sounds.slice(from).includes('splash'),
    s,
  };
}
const within = (rect, point, margin = 1) =>
  point.x >= rect.x - margin &&
  point.x <= rect.x + rect.w + margin &&
  point.y >= rect.y - margin &&
  point.y <= rect.y + rect.h + margin;
const physical = (s) => ({
  player: s.player,
  rope: s.rope,
  time: s.time,
  lives: s.lives,
  charge: s.charge,
  score: s.score,
  ledger: s.ledger,
  target: s.target,
});
function finiteTree(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} must be finite`);
  else if (value && typeof value === 'object')
    for (const [key, child] of Object.entries(value)) finiteTree(child, `${path}.${key}`);
}

function recorder() {
  const calls = [];
  let origin = { x: 0, y: 0 },
    saved = [],
    font = 12,
    align = 'left';
  const target = {
    measureText: (t) => ({ width: String(t).length * 7 }),
    canvas: CANVAS,
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    save: () => saved.push(origin),
    restore: () => (origin = saved.pop() ?? { x: 0, y: 0 }),
    translate: (x, y) => (origin = { x: origin.x + x, y: origin.y + y }),
  };
  return {
    calls,
    ctx: new Proxy(target, {
      get: (t, p) =>
        p in t
          ? t[p]
          : (...args) => {
              calls.push({ name: p, args, origin, font, align, fill: t.fillStyle });
            },
      set: (t, p, v) => {
        if (p === 'font') font = Number(/(\d+)px/.exec(v)?.[1] ?? 12);
        if (p === 'textAlign') align = v;
        t[p] = v;
        return true;
      },
    }),
  };
}
const textWidth = (text, size) =>
  [...text].reduce((sum, ch) => sum + (CJK.test(ch) ? size : size * 0.62), 0);
function drawn(g, label) {
  const rec = recorder();
  g.draw(rec.ctx);
  const texts = rec.calls.filter((c) => c.name === 'fillText');
  for (const c of texts) {
    const [text, x, y] = c.args,
      w = textWidth(String(text), c.font),
      left = c.align === 'center' ? x - w / 2 : c.align === 'right' ? x - w : x;
    assert.ok(
      left >= 0 && left + w <= CANVAS.width,
      `${label}: "${text}" spans ${left}..${left + w}`,
    );
    assert.ok(y >= 0 && y + c.font <= CANVAS.height, `${label}: "${text}" at y=${y}`);
  }
  const body = rec.calls.findIndex((c) => c.name === 'arc' && c.args[2] === R && c.args[0] === 0);
  if (body >= 0) {
    const { x, y } = rec.calls[body].origin;
    for (const c of rec.calls.slice(body + 1)) {
      if (c.name !== 'fillRect' || c.origin.x || c.origin.y) continue;
      const [rx, ry, w, h] = c.args;
      assert.ok(
        !(rx < x + R && rx + w > x - R && ry < y + R && ry + h > y - R),
        `${label}: a panel is drawn over the climber`,
      );
    }
  }
  return { calls: rec.calls, body, text: texts.map((c) => c.args[0]).join(' | ') };
}

function climb(
  level,
  { delay = 0, hz = 60, seed = 1, maxT = 60, ignorePiton = false, policy } = {},
) {
  const { g, h } = startAt(level, { seed }),
    random = seeded(seed * 7919 + level),
    dt = 1 / hz,
    hist = [],
    lag = delay > 0 ? delay + (random() - 0.5) * 0.08 : 0,
    usable = (a) => a.eligible && !(ignorePiton && a.piton);
  let margin = 16 + random() * 45,
    t = 0,
    held = new Set(),
    nextAt = 0,
    ropeSince = null,
    lastPad = 0,
    latch = false,
    walkStart = null,
    walkX = 0,
    idleSince = 0;
  const at = (time) => {
    let i = 0;
    while (i + 1 < hist.length && hist[i + 1].t <= time) i++;
    return hist[i].s;
  };
  while (t < maxT) {
    const s = g.getState();
    hist.push({ t, s });
    while (hist.length > 2 && hist[1].t <= t - lag - 0.25) hist.shift();
    if (finished(s) || s.phase !== 'playing') break;
    const pressed = new Set(),
      o = at(t - lag);
    if (s.recovering <= 0 && o.recovering <= 0 && t >= nextAt) {
      const pl = o.player,
        pad = padUnder(o),
        wait = () => (nextAt = t + lag + 0.12);
      if (pad) lastPad = pad.id;
      if (o.rope) {
        if (ropeSince === null) ropeSince = t;
        held.add('ArrowUp');
        const dots = o.landing.at(-1);
        const safe =
          dots?.landing &&
          o.platforms.some((p) => dots.x >= p.x && dots.x <= p.x + p.w && p.id > lastPad);
        if (safe || t - ropeSince > 7) {
          pressed.add('Space');
          held.delete('ArrowUp');
          ropeSince = null;
          wait();
        }
      } else {
        held.delete('ArrowUp');
        if (pad) {
          let ex = pl.x + pl.vx * lag;
          if (held.has('ArrowRight')) {
            if (walkStart === null) {
              walkStart = t;
              walkX = pl.x;
            }
            const w = t - walkStart;
            ex = walkX + (w > 0.167 ? PHYSICS.walkSpeed * (w - 0.083) : 390 * w * w);
          } else walkStart = null;
          if (!latch && ex < pad.x + pad.w - margin) {
            held.add('ArrowRight');
            if (walkStart === null) {
              walkStart = t;
              walkX = pl.x;
            }
          } else {
            held.delete('ArrowRight');
            latch = true;
          }
          const clear = o.anchors.filter(usable);
          if (latch && Math.abs(pl.vx) < 20 && clear.length) {
            const pick = clear.sort(
              (a, b) => Math.abs(a.x - pl.x - 70) - Math.abs(b.x - pl.x - 70),
            )[0];
            pressed.add(o.target !== pick.id ? 'KeyX' : 'Space');
            if (o.target === pick.id) {
              ropeSince = t;
              latch = false;
            }
            wait();
          } else if (latch && !clear.length && Math.abs(pl.vx) < 20) {
            if (margin > 12) {
              margin = Math.max(12, margin - 15);
              latch = false;
              wait();
            } else if (t - idleSince > 6) {
              pressed.add('KeyZ');
              idleSince = t;
            }
          }
        } else {
          held.delete('ArrowRight');
          const clear = o.anchors.filter(usable),
            dots = o.landing.at(-1);
          if (clear.length && !dots?.landing && (pl.vy > -30 || o.lastEvent === 'snap')) {
            pressed.add(o.target !== clear[0].id ? 'KeyX' : 'Space');
            if (o.target === clear[0].id) ropeSince = t;
            wait();
          }
        }
      }
    }
    if (policy) policy({ s, held, pressed, t });
    g.update(dt, input([...held], [...pressed]));
    t += dt;
  }
  const s = g.getState();
  return { g, h, s, cleared: finished(s), time: t };
}

test('piton identity: the signature and the voice are declared, assigned and well formed', () => {
  assert.deepEqual(meta.signature.name, { en: 'Piton', zh: '岩钉' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.ok(CJK.test(zh) && !CJK.test(en) && en !== zh);
  assert.match(en, /C\b/);
  assert.match(en, /one per route/);
  assert.match(en, /nothing returns it/);
  assert.match(zh, /C/);
  assert.match(zh, /每条路线只有一枚/);
  assert.match(zh, /不会归还/);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sawtooth');
  assert.equal(meta.audio.pitch, 1.4);
  for (const cue of OWN_CUES) {
    assert.ok(Array.isArray(meta.audio.cues[cue]), `cue ${cue} is declared`);
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue), `cue ${cue} is the game's own`);
  }
  assert.ok(Array.isArray(meta.audio.cues.shoot), 'the hook is re-voiced as a rope twang');
  assert.match(meta.description.en, /C drives your one piton per route/);
  assert.match(meta.description.zh, /岩钉/);
});
test('piton identity: C is documented, free of reserved keys and has a touch button', () => {
  assert.equal(PITON_KEY, 'KeyC');
  const row = meta.keys.find((k) => /Piton/.test(k.label.en));
  assert.ok(row && /岩钉/.test(row.label.zh));
  assert.match(row.keys.en, /^C\b/);
  assert.match(row.keys.zh, /^C/);
  assert.equal(meta.keys.length, 8);
  const button = meta.touchControls.find((t) => t.code === PITON_KEY);
  assert.deepEqual(button, { code: 'KeyC', side: 'left', label: { en: 'Piton', zh: '岩钉' } });
  for (const t of meta.touchControls) {
    assert.match(t.code, /^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter)$/);
    assert.ok(!['KeyR', 'KeyP', 'Escape'].includes(t.code));
  }
  assert.equal(new Set(meta.touchControls.map((t) => t.code)).size, meta.touchControls.length);
});

test('piton identity: a tap of C on route 1 drives the piton at the steel mark overhead', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = startAt(1, { lang }),
      before = g.getState(),
      aim = before.pitonAim;
    assert.deepEqual(before.piton, FRESH_PITON);
    assert.equal(before.pitonsDriven, 0);
    assert.ok(aim.ready && aim.valid && !aim.sweeping);
    assert.equal(aim.reason, '');
    assert.equal(aim.angle, 90);
    near(aim.x, before.player.x);
    assert.equal(aim.y, CEILING + PITON.standoff);
    assert.match(before.status.en, /piton ready \(C\)/);
    assert.match(before.status.zh, /岩钉待用（C）/);
    tapPiton(g);
    const s = g.getState(),
      piton = pitonOf(s);
    assert.equal(s.piton.stock, 0);
    assert.equal(s.piton.note, 'driven');
    assert.equal(s.piton.id, before.anchors.length);
    assert.equal(s.pitonsDriven, 1);
    assert.equal(s.anchors.length, before.anchors.length + 1);
    assert.deepEqual([piton.x, piton.y, piton.id], [aim.x, aim.y, s.piton.id]);
    assert.ok(piton.eligible && !piton.brittle && !piton.broken && !piton.moving && !piton.blocked);
    assert.equal(s.target, piton.id);
    assert.equal(s.lastEvent, 'piton');
    assert.deepEqual(h.sounds, ['piton']);
    assert.deepEqual(s.notice, { en: PITON_NOTICES.driven[0], zh: PITON_NOTICES.driven[1] });
    assert.match(s.status.en, /piton driven/);
    assert.match(s.status.zh, /岩钉已打入/);
    assert.deepEqual(s.route.solids, before.route.solids, 'a piton adds nothing solid');
    assert.deepEqual(s.player, before.player);
    assert.deepEqual([s.score, s.lives, s.charge], [before.score, before.lives, before.charge]);
    assert.ok(!s.pitonAim.ready && !s.pitonAim.valid);
    assert.equal(s.pitonAim.reason, 'spent');
    JSON.parse(JSON.stringify(s));
  }
});
test('piton identity: holding C slides the mark ahead and releasing drives it there', () => {
  const span = PITON.topAngle - PITON.lowAngle,
    after = (degrees) => PITON.dwell + degrees / PITON.sweepRate;
  assert.equal(sweepAngle(0), 90);
  assert.equal(sweepAngle(PITON.dwell), 90);
  near(sweepAngle(after(10)), 80);
  near(sweepAngle(after(span)), PITON.lowAngle);
  near(sweepAngle(after(span + 10)), PITON.lowAngle + 10);
  near(sweepAngle(after(2 * span)), 90);
  near(sweepAngle(after(2 * span + 7)), 83);
  assert.equal(sweepAngle(0, PITON.airAngle), PITON.airAngle);
  near(sweepAngle(after(PITON.airAngle - PITON.lowAngle), PITON.airAngle), PITON.lowAngle);
  near(
    sweepAngle(after(PITON.airAngle - PITON.lowAngle + 12), PITON.airAngle),
    PITON.lowAngle + 12,
  );
  const { g, h } = startAt(1);
  step(g, 60, [PITON_KEY], [PITON_KEY]);
  let s = g.getState();
  assert.ok(s.piton.holding && s.pitonAim.sweeping);
  assert.match(s.status.en, /piton aiming/);
  assert.match(s.status.zh, /岩钉瞄准中/);
  run(g, 60, 0.2, [PITON_KEY]);
  assert.equal(g.getState().pitonAim.angle, 90, 'a short press stays on the overhead mark');
  let last = g.getState().pitonAim;
  for (let k = 0; k < 40; k++) {
    step(g, 60, [PITON_KEY]);
    s = g.getState();
    const aim = s.pitonAim;
    assert.ok(
      aim.angle < last.angle + 1e-12 && aim.x >= last.x - 1e-9,
      'the mark only moves ahead',
    );
    if (aim.valid && aim.ny === 1)
      near(
        aim.x - s.player.x,
        (s.player.y - CEILING) / Math.tan((aim.angle * Math.PI) / 180),
        1e-6,
      );
    last = aim;
  }
  assert.ok(last.valid && last.x - s.player.x > 60, `the mark slid to ${last.x}`);
  assert.equal(s.piton.stock, 1, 'nothing is driven while C is held');
  assert.deepEqual(h.sounds, []);
  step(g, 60);
  s = g.getState();
  assert.equal(s.piton.stock, 0);
  assert.deepEqual([s.piton.x, s.piton.y], [last.x, last.y]);
  assert.ok(!s.piton.holding && s.piton.hold === 0);
  assert.ok(pitonOf(s).eligible);
  assert.deepEqual(h.sounds, ['piton']);
});
test('piton identity: standing she hammers overhead; on the rope or in the air the mark leads ahead', () => {
  const { g } = startAt(1);
  let s = g.getState();
  assert.equal(restAngle(s), PITON.topAngle);
  assert.equal(s.pitonAim.angle, 90);
  step(g, 60, [], ['Space']);
  run(g, 60, 0.8, ['ArrowUp']);
  s = g.getState();
  assert.ok(s.rope && !s.player.ground);
  assert.equal(restAngle(s), PITON.airAngle);
  assert.equal(s.pitonAim.angle, PITON.airAngle);
  assert.equal(s.pitonAim.facing, 1);
  near(
    (s.pitonAim.faceX - s.player.x) * Math.tan((PITON.airAngle * Math.PI) / 180),
    s.player.y - s.pitonAim.faceY,
    1e-6,
  );
  const thrust = s.player.vx;
  step(g, 60, ['ArrowLeft', 'ArrowUp']);
  s = g.getState();
  assert.equal(s.facing, -1, 'Left turns her head in the air');
  assert.ok(s.pitonAim.faceX < s.player.x, 'and the mark follows');
  assert.ok(Math.abs(s.player.vx - thrust) < 12, 'without any sideways thrust');
  step(g, 60, ['ArrowRight', 'ArrowUp']);
  assert.ok(g.getState().pitonAim.faceX > g.getState().player.x);
  let swungBack = false;
  for (let k = 0; k < 600 && !swungBack; k++) {
    step(g, 60, ['ArrowUp']);
    s = g.getState();
    if (!s.rope) break;
    swungBack = s.player.vx < -60 && !s.player.ground;
  }
  assert.ok(swungBack, 'the swing comes back');
  assert.equal(s.facing, -1, 'on the back swing the mark leads the way she moves');
  assert.ok(s.pitonAim.faceX < s.player.x);
  const ledge = startAt(1);
  run(ledge.g, 60, 0.3, ['ArrowRight']);
  step(ledge.g, 60, ['ArrowRight', PITON_KEY], [PITON_KEY]);
  let last = ledge.g.getState().pitonAim.angle,
    airborne = 0;
  for (let k = 0; k < 90 && airborne < 12; k++) {
    step(ledge.g, 60, ['ArrowRight', PITON_KEY]);
    s = ledge.g.getState();
    if (!s.player.ground) airborne++;
    assert.ok(
      Math.abs(s.pitonAim.angle - last) <= PITON.sweepRate / 60 + 1e-9,
      'no jump at the edge',
    );
    last = s.pitonAim.angle;
  }
  const left = airborne === 12 && s.lives === PHYSICS.lives;
  assert.ok(left, 'she walked off the cairn while sliding the mark');
  assert.equal(s.piton.rest, PITON.topAngle);
});
test('piton identity: the mark and the shot agree for every stance, hold, frame rate and same-frame input', () => {
  const routes = [1, 2, 4, 9, 17, 21, 23, 30],
    stances = [
      ['ArrowRight', 0],
      ['ArrowRight', 0.12],
      ['ArrowRight', 0.22],
      ['ArrowLeft', 0.15],
    ],
    seen = { valid: 0 };
  let trial = 0;
  for (const level of routes)
    for (const [walkKey, walkFor] of stances)
      for (let hold = 0; hold <= 3.2; hold += 0.16) {
        const hz = RATES[trial % 3],
          { g, h } = startAt(level);
        run(g, hz, walkFor, [walkKey]);
        run(g, hz, 0.6);
        if (hold > 0) {
          step(g, hz, [PITON_KEY], [PITON_KEY]);
          run(g, hz, hold, [PITON_KEY]);
        }
        const before = g.getState(),
          aim = before.pitonAim,
          anchor = before.anchors[0],
          extras = [
            [[], []],
            [['ArrowRight'], []],
            [['ArrowLeft'], []],
            [[], ['KeyX']],
            [[], ['Space']],
            [[], [], { x: anchor.x, y: anchor.y, clicked: true }],
            [[], [], { x: 240, y: 200, clicked: true }],
            [
              ['ArrowUp', 'ArrowRight'],
              ['KeyX', 'Space'],
            ],
          ],
          variant = trial++ % extras.length,
          [held, pressed, pointer] = extras[variant];
        step(g, hz, held, hold > 0 ? pressed : [...pressed, PITON_KEY], pointer);
        const s = g.getState(),
          label = `route ${level} ${walkKey} ${walkFor}s hold ${hold.toFixed(2)}s ${hz} Hz variant ${variant}`;
        if (aim.valid) {
          seen.valid++;
          assert.equal(s.piton.stock, 0, `${label}: the shown mark was valid`);
          near(s.piton.x, aim.x);
          near(s.piton.y, aim.y);
          assert.equal(pitonOf(s).id, before.anchors.length);
          assert.ok(h.sounds.includes('piton'), label);
          assert.ok(
            Math.hypot(aim.x - before.player.x, aim.y - before.player.y) >= PHYSICS.minLength,
          );
          assert.ok(aim.distance <= PITON.range, label);
          if (variant === 0) assert.ok(pitonOf(s).eligible, `${label}: hookable at once`);
          if (variant === 4) assert.equal(s.rope?.id, s.piton.id, `${label}: C and Space hook it`);
        } else {
          seen[aim.reason] = (seen[aim.reason] ?? 0) + 1;
          assert.equal(s.piton.stock, 1, `${label}: ${aim.reason} keeps the piton`);
          assert.equal(s.piton.note, aim.reason, label);
          assert.equal(s.anchors.length, before.anchors.length, label);
          assert.ok(h.sounds.includes('dull') && !h.sounds.includes('piton'), label);
        }
      }
  assert.ok(seen.valid >= 150, `valid marks ${seen.valid}`);
  for (const reason of ['range', 'rail', 'close'])
    assert.ok(seen[reason] >= 10, `${reason} marks ${seen[reason]}`);
});
test('piton identity: in the air the mark and the shot agree, and C with Space catches the fall', () => {
  let caught = 0,
    refused = 0;
  for (const level of [1, 9, 23])
    for (let frame = 4; frame <= 150; frame += 7) {
      const swinging = startAt(level);
      step(swinging.g, 60, [], ['Space']);
      for (let k = 0; k < frame; k++) step(swinging.g, 60, ['ArrowUp']);
      const before = swinging.g.getState(),
        aim = before.pitonAim;
      if (before.phase !== 'playing' || before.recovering > 0) continue;
      tapPiton(swinging.g);
      const s = swinging.g.getState();
      assert.equal(s.piton.stock, aim.valid ? 0 : 1, `route ${level} frame ${frame} on the rope`);
      if (aim.valid) {
        near(s.piton.x, aim.x);
        near(s.piton.y, aim.y);
        if (before.rope && s.lastEvent === 'piton')
          assert.equal(s.rope?.id, before.rope.id, 'driving it does not let go of the rope');
      } else assert.equal(s.piton.note, aim.reason);
      const falling = startAt(level);
      step(falling.g, 60, [], ['Space']);
      for (let k = 0; k < 70; k++) step(falling.g, 60, ['ArrowUp']);
      step(falling.g, 60, [], ['Space']);
      for (let k = 0; k < frame % 40; k++) step(falling.g, 60);
      const loose = falling.g.getState(),
        mark = loose.pitonAim;
      if (loose.phase !== 'playing' || loose.rope || loose.player.ground || loose.recovering > 0)
        continue;
      step(falling.g, 60, [], [PITON_KEY, 'Space']);
      const after = falling.g.getState();
      if (mark.valid) {
        caught++;
        near(after.piton.x, mark.x);
        assert.equal(after.rope?.id, after.piton.id, `route ${level} frame ${frame}: caught`);
        assert.ok(after.rope.snapAt === undefined);
      } else {
        refused++;
        assert.equal(after.piton.stock, 1);
        assert.equal(after.piton.note, mark.reason);
      }
    }
  assert.ok(caught >= 10 && refused >= 3, `caught ${caught}, refused ${refused}`);
});
test('piton identity: the touch button taps and holds through the real InputState', () => {
  const tapped = startAt(1),
    pad = new InputState();
  pad.pulse(PITON_KEY);
  tapped.g.update(1 / 60, pad);
  pad.flush();
  assert.equal(tapped.g.getState().piton.stock, 1);
  const mark = tapped.g.getState().pitonAim;
  tapped.g.update(1 / 60, pad);
  let s = tapped.g.getState();
  assert.equal(s.piton.stock, 0, 'a touch tap drives it');
  assert.deepEqual([s.piton.x, s.piton.y], [mark.x, mark.y]);
  assert.equal(mark.angle, 90);
  const slid = startAt(1),
    finger = new InputState();
  finger.down(PITON_KEY, 'touch-piton');
  slid.g.update(1 / 60, finger);
  finger.flush();
  for (let k = 0; k < 66; k++) slid.g.update(1 / 60, finger);
  const aim = slid.g.getState().pitonAim;
  assert.ok(aim.sweeping && aim.valid && aim.angle < 80, `angle ${aim.angle}`);
  finger.up('touch-piton');
  slid.g.update(1 / 60, finger);
  s = slid.g.getState();
  assert.equal(s.piton.stock, 0, 'lifting the finger drives it');
  assert.deepEqual([s.piton.x, s.piton.y], [aim.x, aim.y]);
  assert.deepEqual(slid.h.sounds, ['piton']);
});
test('piton identity: the piton hooks like any anchor, with the same rope, winch and energy ledger', () => {
  const { g, h } = startAt(1);
  slide(g, 90);
  step(g, 60);
  step(g, 60, [], ['Space']);
  let s = g.getState();
  assert.equal(s.rope.id, s.piton.id);
  assert.equal(s.rope.snapAt, undefined, 'a piton never crumbles');
  assert.equal(s.lastEvent, 'hook');
  assert.match(s.notice.en, /Hooked to your piton/);
  assert.match(s.notice.zh, /已钩住你的岩钉/);
  assert.deepEqual(h.sounds, ['piton', 'shoot']);
  const length = s.rope.length;
  near(length, Math.hypot(s.player.x - s.piton.x, s.player.y - s.piton.y), 1);
  for (let k = 0; k < 90; k++) {
    step(g, 60, ['ArrowUp']);
    s = g.getState();
    assert.ok(Math.abs(s.energyBalance) < 1e-3, `ledger off by ${s.energyBalance}`);
    assert.ok(
      Math.hypot(s.player.x - s.piton.x, s.player.y - s.piton.y) <= s.rope.length + 1e-5,
      'the rope holds its length',
    );
  }
  near(s.rope.length, length - PHYSICS.reelSpeed * 1.5, 0.5);
  assert.ok(s.ledger.winch > 0 && s.charge < PHYSICS.battery);
  assert.ok(s.rope.taut && s.rope.tension > 0);
  assert.ok(h.sounds.includes('ratchet'));
  run(g, 60, 0.4, ['ArrowDown']);
  assert.ok(g.getState().rope.length > s.rope.length, 'Down pays rope out on a piton too');
  step(g, 60, [], ['Space']);
  s = g.getState();
  assert.equal(s.rope, null);
  assert.equal(s.lastEvent, 'release');
  assert.ok(pitonOf(s), 'the piton stays in the rock after a release');
  assert.ok(Math.abs(s.energyBalance) < 1e-3);
});
test('piton identity: tapping the piton on the canvas aims at it, X cycles through it', () => {
  const { g } = startAt(1);
  slide(g, 70);
  step(g, 60);
  let s = g.getState();
  const piton = pitonOf(s);
  assert.equal(s.target, piton.id);
  step(g, 60, [], ['KeyX']);
  assert.equal(g.getState().target, 0);
  step(g, 60, [], [], { x: piton.x + 3, y: piton.y + 6, clicked: true });
  assert.equal(g.getState().target, piton.id);
  step(g, 60, [], ['KeyX']);
  step(g, 60, [], ['KeyX']);
  assert.equal(g.getState().target, piton.id);
  step(g, 60, [], ['Space']);
  s = g.getState();
  assert.equal(s.rope.id, piton.id);
});

function badRelease(hz, reel, savedBy) {
  const { g, h } = startAt(1);
  step(g, hz, [], ['Space']);
  run(g, hz, reel, ['ArrowUp']);
  step(g, hz, [], ['Space']);
  const released = g.getState();
  let fired = false,
    caught = false;
  for (let k = 0; k < hz * 12; k++) {
    const s = g.getState();
    if (finished(s) || s.lives < PHYSICS.lives) break;
    const pressed = [],
      held = [];
    if (savedBy === 'piton' && !fired && !s.player.ground && s.pitonAim.valid) {
      pressed.push(PITON_KEY);
      fired = true;
    } else if (savedBy === 'refused' && !fired && !s.player.ground) {
      pressed.push(PITON_KEY);
      fired = true;
    } else if (savedBy === 'piton' && fired && !caught && !s.rope) {
      pressed.push('Space');
      caught = true;
    } else if (s.rope) {
      if (safeDots(s)) pressed.push('Space');
      else held.push('ArrowUp');
    }
    step(g, hz, held, pressed);
  }
  return { g, h, released, s: g.getState() };
}
test('piton identity: a piton driven while falling saves the life a bad release would cost', () => {
  for (const reel of [1.2, 1.35, 1.5])
    for (const hz of RATES) {
      const plain = badRelease(hz, reel, null),
        saved = badRelease(hz, reel, 'piton'),
        label = `reel ${reel}s at ${hz} Hz`;
      assert.ok(!plain.released.landing.at(-1).landing, `${label}: the dots end in a cross`);
      assert.equal(plain.s.lives, PHYSICS.lives - 1, `${label}: the fall costs a life`);
      assert.ok(plain.h.sounds.includes('splash'));
      assert.equal(saved.s.lives, PHYSICS.lives, `${label}: the piton catches the fall`);
      assert.equal(saved.s.piton.stock, 0, 'and it is spent');
      assert.equal(saved.s.piton.y, CEILING + PITON.standoff);
      assert.ok(!saved.h.sounds.includes('splash'));
      if (reel === 1.5) assert.ok(finished(saved.s), `${label}: the catch carries on to the flag`);
    }
});
test('piton identity: spent at the cairn, the piton cannot answer the fall that follows', () => {
  for (const hz of RATES) {
    const { g, h } = startAt(1);
    tapPiton(g, hz);
    step(g, hz, [], ['KeyX']);
    assert.equal(g.getState().target, 0);
    step(g, hz, [], ['Space']);
    assert.equal(g.getState().rope.id, 0);
    run(g, hz, 1.5, ['ArrowUp']);
    step(g, hz, [], ['Space']);
    let pressed = false;
    for (let k = 0; k < hz * 6 && g.getState().lives === PHYSICS.lives; k++) {
      const s = g.getState(),
        now = !pressed && !s.player.ground;
      pressed ||= now;
      step(g, hz, [], now ? [PITON_KEY] : []);
      if (now) assert.equal(g.getState().piton.note, 'spent');
    }
    const s = g.getState();
    assert.ok(pressed);
    assert.equal(s.lives, PHYSICS.lives - 1, `${hz} Hz: nothing left to catch the fall`);
    assert.equal(s.anchors.filter((a) => a.piton).length, 1);
    assert.ok(h.sounds.includes('dull') && h.sounds.includes('splash'));
  }
});
test('piton identity: a piton slid ahead is a new line across route 1; one tapped overhead is wasted', () => {
  for (const hz of RATES)
    for (const ahead of [80, 90, 100, 110]) {
      const { g } = startAt(1),
        aim = slide(g, ahead, hz);
      step(g, hz);
      assert.equal(g.getState().piton.stock, 0);
      const line = ride(g, { hz });
      assert.ok(finished(line.s), `${hz} Hz, ${ahead} px ahead (${aim.x}): ${line.s.status.en}`);
      assert.deepEqual(line.hooked, [1], 'only the piton was hooked, never the marked anchor');
      assert.equal(line.s.lives, PHYSICS.lives);
      assert.equal(line.s.score, 500);
      assert.ok(Math.abs(line.s.energyBalance) < 1e-3);
    }
  for (const hz of RATES) {
    const { g } = startAt(1);
    tapPiton(g, hz);
    const wasted = ride(g, { hz, seconds: 10 });
    assert.ok(!finished(wasted.s), `${hz} Hz: an overhead piton goes nowhere`);
    assert.ok(Math.abs(wasted.s.player.x - 62) < 2 && wasted.s.rope, 'she just climbs her rope');
    assert.equal(wasted.s.piton.stock, 0, 'and the one piton is gone');
  }
});

test('piton identity: over all 30 routes no steel mark hides a rope cut, and no piton is cut by its own rock', () => {
  const tally = { accepted: 0, safe: 0, warned: 0, warnedHarmed: 0 },
    risks = new Set();
  for (let level = 1; level <= LEVEL_COUNT; level++)
    for (const cairn of LEVELS[level - 1].pads.length === 3 ? [0, 1] : [0])
      for (const share of [0.2, 0.8])
        for (const facing of ['ArrowRight', 'ArrowLeft'])
          for (const hold of [0, 0.5, 0.75, 1, 1.25]) {
            const made = toCairn(level, cairn),
              label = `route ${level} cairn ${cairn} at ${share} ${facing} hold ${hold}s`;
            assert.ok(made, `${label}: the stance is reachable`);
            const { g, h } = made;
            assert.ok(standAt(g, share, facing), label);
            if (hold > 0) {
              step(g, 60, [PITON_KEY], [PITON_KEY]);
              run(g, 60, hold, [PITON_KEY]);
            }
            const aim = g.getState().pitonAim;
            if (!aim.valid) {
              assert.equal(aim.swing.risk, '', `${label}: a refused mark carries no verdict`);
              continue;
            }
            const risk = aim.swing.risk;
            step(g, 60, [], hold > 0 ? [] : [PITON_KEY]);
            const driven = g.getState(),
              own = driven.route.solids[driven.piton.rock];
            assert.equal(driven.piton.stock, 0, label);
            assert.equal(driven.piton.risk, risk, `${label}: the shot records the mark's verdict`);
            assert.deepEqual(
              driven.notice.en,
              (risk ? PITON_RISK_NOTICES[risk] : PITON_NOTICES.driven)[0],
              label,
            );
            assert.ok(
              within(own, { x: aim.faceX, y: aim.faceY }),
              `${label}: its own rock is known`,
            );
            const reel = plainReel(g, h);
            tally.accepted++;
            if (reel.cutAt)
              assert.ok(
                driven.route.solids.some(
                  (r, i) => i !== driven.piton.rock && within(r, reel.cutAt),
                ),
                `${label}: the rope was cut by another rock, never by the piton's own`,
              );
            if (risk) {
              risks.add(risk);
              tally.warned++;
              if (reel.harmed) tally.warnedHarmed++;
            } else {
              tally.safe++;
              assert.ok(!reel.cutAt, `${label}: a steel mark, yet the rope was cut`);
              assert.ok(
                !reel.lifeLost && !reel.splash,
                `${label}: a steel mark, yet a life was lost`,
              );
            }
            assert.ok(
              Math.abs(reel.s.energyBalance) < 1e-3,
              `${label}: ledger ${reel.s.energyBalance}`,
            );
          }
  assert.ok(tally.accepted >= 600 && tally.safe >= 500, JSON.stringify(tally));
  assert.ok(tally.warned >= 15, JSON.stringify(tally));
  assert.ok(risks.has('rail') && risks.has('overhang'), [...risks].join());
  for (const risk of risks) assert.ok(PITON_RISKS.includes(risk), risk);
  assert.ok(
    tally.warnedHarmed / tally.warned >= 0.6,
    `of ${tally.warned} slashed marks, ${tally.warnedHarmed} were cut on a plain reel`,
  );
});
test('piton identity: a piton in a hanging rock is usable from its face, and other rock still cuts', () => {
  for (const level of [9, 14]) {
    const { g, h } = startAt(level);
    run(g, 60, 0.3, ['ArrowRight']);
    run(g, 60, 0.5);
    const aim = holdUntil(
      g,
      (mark, s) => mark.valid && mark.nx === -1 && s.route.solids[mark.rock].kind === 'overhang',
    );
    assert.ok(aim.valid && aim.nx === -1, `route ${level}: the mark sits on a hanging rock's face`);
    assert.equal(aim.swing.risk, '', 'and it is a steel mark');
    step(g, 60);
    const driven = g.getState(),
      own = driven.route.solids[driven.piton.rock],
      spot = { x: driven.piton.x, y: driven.piton.y };
    assert.equal(own.kind, 'overhang');
    step(g, 60, ['ArrowUp'], ['Space']);
    assert.equal(g.getState().rope.id, driven.piton.id, 'hooked from the face it was driven into');
    let through = 0,
      s = g.getState();
    for (let k = 0; k < 60 * 6 && s.rope && through < 20; k++) {
      step(g, 60, ['ArrowUp']);
      s = g.getState();
      if (s.rope && segmentHit(spot, s.player, own, 0.75)) through++;
      assert.ok(Math.abs(s.energyBalance) < 1e-3);
    }
    assert.equal(through, 20, `route ${level}: the swing carries the rope across its own rock`);
    assert.ok(s.rope, 'which does not cut it');
    assert.equal(s.lives, PHYSICS.lives, 'or cost a life');
    assert.ok(!h.sounds.includes('hit'));
    step(g, 60, [], ['Space']);
    s = g.getState();
    assert.equal(s.rope, null);
    const piton = pitonOf(s);
    assert.ok(piton.blocked && !piton.eligible, 'but she cannot hook back through that rock');
    step(g, 60, [], ['Space']);
    assert.notEqual(g.getState().rope?.id, piton.id);
  }
  for (const lang of ['en', 'zh']) {
    const { g, h } = toCairn(2, 1, lang);
    assert.ok(standAt(g, 0.5, 'ArrowLeft'));
    const aim = holdUntil(g, (mark) => mark.valid && mark.x < 220 && !!mark.swing.risk);
    assert.ok(aim.valid && aim.ny === 1, 'the reviewed spot beside the hanging rock is still open');
    assert.ok(aim.x > 205 && aim.x < 220 && aim.y === CEILING + PITON.standoff);
    assert.equal(aim.swing.risk, 'overhang', 'but the mark warns of the rock next to it');
    assert.ok(aim.swing.at > 0 && aim.swing.at <= PITON.plainSeconds);
    const view = drawn(g, `risky ${lang}`);
    assert.ok(
      view.text.includes(
        lang === 'zh'
          ? '险标 · 直接摆荡会碰到悬岩 · 松开C仍会打入'
          : 'RISKY MARK · PLAIN SWING HITS HANGING ROCK · RELEASE C DRIVES IT',
      ),
      view.text,
    );
    step(g, 60);
    const driven = g.getState();
    assert.equal(driven.piton.risk, 'overhang');
    assert.deepEqual(driven.notice, {
      en: PITON_RISK_NOTICES.overhang[0],
      zh: PITON_RISK_NOTICES.overhang[1],
    });
    assert.deepEqual(h.sounds.slice(-1), ['piton']);
    const reel = plainReel(g, h);
    assert.ok(reel.cutAt && reel.lifeLost, 'a plain reel does what the mark said');
    assert.ok(
      driven.route.solids.some(
        (r, i) => r.kind === 'overhang' && i !== driven.piton.rock && within(r, reel.cutAt),
      ),
    );
  }
});
test('piton identity: a slashed mark is named before C is pressed, and a wedged winch jams instead of draining', () => {
  for (const lang of ['en', 'zh']) {
    const { g, h } = toCairn(17, 1, lang);
    assert.ok(standAt(g, 0.2, 'ArrowRight'));
    const idle = g.getState(),
      aim = idle.pitonAim;
    assert.ok(aim.valid && !aim.sweeping && aim.angle === 90);
    assert.equal(aim.swing.risk, 'overhang', 'the rope would run a hair from the hanging rock');
    const view = drawn(g, `risky idle ${lang}`);
    assert.ok(
      view.text.includes(lang === 'zh' ? ' · C岩钉（有风险）' : ' · C PITON (RISKY)'),
      view.text,
    );
    assert.ok(
      view.calls.some((c) => c.name === 'fillRect' && c.fill === '#ff7a5a'),
      'in warning red',
    );
    tapPiton(g);
    assert.equal(g.getState().piton.risk, 'overhang');
    step(g, 60, ['ArrowUp'], ['Space']);
    let s = g.getState();
    for (let k = 0; k < 60 * 6 && !s.rope?.jam; k++) {
      step(g, 60, ['ArrowUp']);
      s = g.getState();
    }
    assert.ok(s.rope?.jam, 'reeling straight into the rock corner jams the winch');
    assert.match(s.notice.en, /winch jammed against rock/);
    assert.match(s.notice.zh, /绞盘被岩石卡住了/);
    assert.ok(Math.hypot(s.player.vx, s.player.vy) === 0 && s.rope.rate === 0, 'she hangs still');
    const jammed = s;
    run(g, 60, 1.5, ['ArrowUp']);
    s = g.getState();
    assert.equal(s.charge, jammed.charge, 'a held Up key spends nothing while jammed');
    assert.ok(Math.abs(s.rope.length - jammed.rope.length) < 1e-9 && s.rope.jam);
    assert.ok(Math.abs(s.energyBalance) < 1e-3, `ledger ${s.energyBalance}`);
    assert.equal(s.lives, PHYSICS.lives);
    assert.ok(!h.sounds.includes('hit'));
    run(g, 60, 0.5, ['ArrowDown']);
    s = g.getState();
    assert.ok(!s.rope.jam && s.rope.length > jammed.rope.length + 10, 'Down frees it and pays out');
    assert.ok(Math.abs(s.energyBalance) < 1e-3);
  }
});
test('piton identity: reading the verdict changes nothing and it is the same at 30, 60 and 120 Hz', () => {
  const verdicts = RATES.map((hz) => {
    const { g } = toCairn(2, 1);
    standAt(g, 0.5, 'ArrowLeft');
    const seen = [];
    for (let tick = 0; tick < 45; tick++) {
      for (let k = 0; k < hz / 30; k++) step(g, hz, [PITON_KEY], tick + k ? [] : [PITON_KEY]);
      const before = g.getState(),
        aim = before.pitonAim;
      seen.push([aim.valid, aim.reason, aim.swing.risk, aim.swing.at]);
      const after = g.getState();
      assert.deepEqual(physical(after), physical(before));
      assert.deepEqual(after.piton, before.piton);
      assert.equal(after.anchors.length, before.anchors.length);
      JSON.parse(JSON.stringify(aim));
    }
    return seen;
  });
  assert.deepEqual(verdicts[1], verdicts[0]);
  assert.deepEqual(verdicts[2], verdicts[0]);
  assert.ok(verdicts[0].some((v) => v[0] && v[2]) && verdicts[0].some((v) => v[0] && !v[2]));
});

const REFUSALS = [
  ['range', 1, () => {}],
  ['rail', 4, () => {}],
  [
    'line',
    1,
    (g) => {
      run(g, 60, 0.2, ['ArrowLeft']);
      run(g, 60, 0.5);
    },
  ],
  ['crowded', 2, () => {}],
  [
    'close',
    1,
    (g) => {
      run(g, 60, 0.2, ['ArrowLeft']);
      run(g, 60, 0.6);
    },
  ],
];
test('piton identity: every refusal names its reason, plays one dull tick and keeps the piton', () => {
  const covered = new Set(['spent']);
  for (const [reason, level, prepare] of REFUSALS) {
    const { g, h } = startAt(level);
    prepare(g);
    const aim = holdUntil(g, (mark) => mark.reason === reason);
    assert.equal(aim.reason, reason, `route ${level} shows a ${reason} mark`);
    assert.ok(aim.ready && !aim.valid);
    const before = g.getState();
    step(g, 60);
    const s = g.getState();
    covered.add(reason);
    assert.deepEqual(s.piton, { ...FRESH_PITON, note: reason, cueAt: before.time }, reason);
    assert.deepEqual(s.notice, { en: PITON_NOTICES[reason][0], zh: PITON_NOTICES[reason][1] });
    assert.match(s.notice.en, /the piton is kept/);
    assert.match(s.notice.zh, /岩钉仍在手中/);
    assert.deepEqual(h.sounds, ['dull'], reason);
    assert.deepEqual(s.anchors.length, before.anchors.length);
    assert.deepEqual(s.route.anchors, before.route.anchors);
    assert.deepEqual(physical(s).player, physical(before).player);
    assert.deepEqual([s.lives, s.charge, s.score], [before.lives, before.charge, before.score]);
    assert.equal(s.lastEvent, before.lastEvent);
    assert.equal(s.target, before.target);
    assert.match(s.status.en, /piton ready \(C\)/);
  }
  const { g, h } = startAt(1);
  let s = g.getState();
  for (let k = 0; k < 240 && s.pitonAim.reason !== 'low'; k++) {
    step(g, 60, ['ArrowRight']);
    s = g.getState();
  }
  assert.equal(s.pitonAim.reason, 'low', 'below the cairns the mark is refused');
  assert.ok(!s.player.ground && s.lives === PHYSICS.lives);
  tapPiton(g);
  s = g.getState();
  covered.add('low');
  assert.equal(s.piton.stock, 1);
  assert.equal(s.piton.note, 'low');
  assert.match(s.notice.en, /Too low to drive a piton/);
  assert.match(s.notice.zh, /位置太低/);
  assert.deepEqual(h.sounds, ['dull']);
  assert.deepEqual([...covered].sort(), [...PITON_REASONS].sort());
  const again = startAt(1);
  holdUntil(again.g, (mark) => mark.reason === 'range');
  step(again.g, 60);
  tapPiton(again.g);
  assert.equal(again.g.getState().piton.stock, 0, 'a refused shot leaves the piton usable');
});
test('piton identity: one piton a route, and a burst of presses is answered once', () => {
  const { g, h } = startAt(1);
  tapPiton(g);
  const driven = g.getState();
  for (let k = 0; k < 10; k++) tapPiton(g);
  let s = g.getState();
  assert.equal(s.piton.stock, 0);
  assert.equal(s.piton.note, 'spent');
  assert.deepEqual(s.notice, { en: PITON_NOTICES.spent[0], zh: PITON_NOTICES.spent[1] });
  assert.equal(s.anchors.length, driven.anchors.length, 'no second piton');
  assert.deepEqual(
    [s.piton.x, s.piton.y, s.piton.id],
    [driven.piton.x, driven.piton.y, driven.piton.id],
  );
  assert.deepEqual(h.sounds, ['piton', 'dull'], 'ten presses in a sixth of a second tick once');
  run(g, 60, PITON.cueGap + 0.05);
  tapPiton(g);
  assert.deepEqual(h.sounds, ['piton', 'dull', 'dull']);
  step(g, 60, [PITON_KEY], [PITON_KEY]);
  run(g, 60, 2, [PITON_KEY]);
  s = g.getState();
  assert.ok(!s.piton.holding && s.piton.hold === 0, 'a spent piton has no mark to slide');
  assert.ok(!s.pitonAim.sweeping && !s.pitonAim.ready);
  assert.equal(s.pitonsDriven, 1);
  assert.equal(s.score, 0, 'driving and pressing score nothing');
  assert.equal(s.rope, null);
  assert.deepEqual(s.player, driven.player);
});
test('piton identity: holding C only slides the mark, whatever else is held', () => {
  const { g, h } = startAt(1),
    before = g.getState();
  step(g, 60, [PITON_KEY], [PITON_KEY]);
  run(g, 60, 4, [PITON_KEY]);
  let s = g.getState();
  assert.deepEqual(physical(s).player, physical(before).player);
  assert.deepEqual([s.rope, s.lives, s.score, s.target], [null, before.lives, 0, before.target]);
  assert.equal(s.piton.stock, 1);
  assert.deepEqual(h.sounds, []);
  near(s.piton.hold, 4 + 1 / 60, 1e-6);
  const walker = startAt(1);
  step(walker.g, 60, [PITON_KEY, 'ArrowRight'], [PITON_KEY]);
  run(walker.g, 60, 0.3, [PITON_KEY, 'ArrowRight']);
  const plain = startAt(1);
  step(plain.g, 60, ['ArrowRight']);
  run(plain.g, 60, 0.3, ['ArrowRight']);
  assert.deepEqual(physical(walker.g.getState()), physical(plain.g.getState()));
  const hooked = startAt(1);
  step(hooked.g, 60, [], ['Space']);
  step(hooked.g, 60, [PITON_KEY, 'ArrowUp'], [PITON_KEY]);
  run(hooked.g, 60, 0.5, [PITON_KEY, 'ArrowUp']);
  const reeled = startAt(1);
  step(reeled.g, 60, [], ['Space']);
  step(reeled.g, 60, ['ArrowUp']);
  run(reeled.g, 60, 0.5, ['ArrowUp']);
  assert.deepEqual(physical(hooked.g.getState()), physical(reeled.g.getState()));
});
test('piton identity: it stays through a rescue, resets on the next route and on a new game', () => {
  const kept = startAt(2);
  tapPiton(kept.g);
  const placed = kept.g.getState().piton;
  step(kept.g, 60, [], ['KeyZ']);
  run(kept.g, 60, 0.6);
  let s = kept.g.getState();
  assert.equal(s.lives, PHYSICS.lives - 1);
  assert.deepEqual(s.piton, placed, 'a rescue neither pulls the piton nor returns it');
  assert.ok(pitonOf(s).eligible, 'and it can be hooked from the cairn she is returned to');
  const aiming = startAt(1);
  step(aiming.g, 60, [PITON_KEY], [PITON_KEY]);
  run(aiming.g, 60, 0.5, [PITON_KEY]);
  assert.ok(aiming.g.getState().piton.hold > 0.4);
  step(aiming.g, 60, [PITON_KEY], ['KeyZ']);
  run(aiming.g, 60, 1, [PITON_KEY]);
  s = aiming.g.getState();
  assert.ok(!s.piton.holding && s.piton.hold === 0, 'a rescue cancels the slide');
  step(aiming.g, 60);
  run(aiming.g, 60, 0.2);
  s = aiming.g.getState();
  assert.deepEqual(s.piton, FRESH_PITON, 'letting go after the rescue drives nothing');
  assert.ok(!aiming.h.sounds.includes('piton') && !aiming.h.sounds.includes('dull'));
  const crossing = startAt(1);
  slide(crossing.g, 100);
  step(crossing.g, 60);
  const line = ride(crossing.g);
  assert.ok(line.s.betweenRoutes && line.s.piton.stock === 0);
  tapPiton(crossing.g);
  assert.deepEqual(crossing.g.getState(), line.s, 'C does nothing on the clear screen');
  step(crossing.g, 60, [], ['Enter']);
  s = crossing.g.getState();
  assert.equal(s.level, 2);
  assert.deepEqual(s.piton, FRESH_PITON);
  assert.equal(pitonOf(s), null);
  assert.equal(s.anchors.length, LEVELS[1].anchors.length);
  assert.ok(s.pitonAim.ready);
  assert.equal(s.pitonsDriven, 1);
  const fresh = createGame(crossing.h.env).getState();
  assert.deepEqual(fresh.piton, FRESH_PITON);
  assert.equal(fresh.pitonsDriven, 0);
  assert.equal(fresh.facing, 1);
});

const OLD_GAME = {
  1: [
    291.70399118979975, 245, 138.89288704142962, 0, 500, 5, 273003.7418347188, 2.477634655143892,
    -1, 0,
  ],
  7: [
    309.43212480582883, 191.46189073526466, -107.24047444639773, -15.94039706908982, 350, 5,
    273120.0254569035, 8.666666666666496, 112.68650129775843, 1,
  ],
  23: [
    204.33154476523222, 295.73746620103555, -59.034665766790575, 304.32585408192307, 0, 4,
    272231.5787438647, 8.66666666666662, -1, 1,
  ],
};
const OLD_SCRIPT = (tick) => ({
  held: [
    tick >= 2 && tick < 62 ? 'ArrowUp' : '',
    tick >= 150 && tick < 156 ? 'ArrowRight' : '',
    tick >= 175 && tick < 230 ? 'ArrowUp' : '',
  ].filter(Boolean),
  pressed: tick === 2 || tick === 62 || tick === 175 ? ['Space'] : tick === 170 ? ['KeyX'] : [],
});
test('piton identity: a climber who never drives the piton plays the game as it was', () => {
  for (const [level, expected] of Object.entries(OLD_GAME)) {
    const { g, h } = startAt(Number(level));
    for (let tick = 0; tick < 260; tick++) {
      const { held, pressed } = OLD_SCRIPT(tick);
      g.update(1 / 30, input(held, pressed));
    }
    const s = g.getState(),
      p = s.player,
      now = [
        p.x,
        p.y,
        p.vx,
        p.vy,
        s.score,
        s.lives,
        s.charge,
        s.time,
        s.rope?.length ?? -1,
        s.target,
      ];
    now.forEach((value, i) => near(value, expected[i], 1e-9));
    assert.deepEqual(s.piton, FRESH_PITON);
    assert.equal(s.anchors.length, LEVELS[level - 1].anchors.length);
    assert.ok(!h.sounds.includes('piton') && !h.sounds.includes('dull'));
  }
  const swing = (g) => {
    step(g, 60, [], ['Space']);
    run(g, 60, 1.1, ['ArrowUp']);
    step(g, 60, [], ['Space']);
    run(g, 60, 1.5);
    return physical(g.getState());
  };
  const plain = startAt(1),
    refused = startAt(1);
  run(plain.g, 60, 1.5 + 2 / 60);
  step(refused.g, 60, [PITON_KEY], [PITON_KEY]);
  run(refused.g, 60, 1.5, [PITON_KEY]);
  const mark = refused.g.getState().pitonAim;
  assert.ok(!mark.valid && mark.reason, 'held long enough, the mark has slid off the rock');
  step(refused.g, 60);
  assert.equal(refused.g.getState().piton.note, mark.reason);
  assert.equal(refused.g.getState().piton.stock, 1);
  assert.deepEqual(swing(refused.g), swing(plain.g), 'a refused shot changes nothing that follows');
});
test('piton identity: the same inputs give the same piton and swing at 30, 60 and 120 Hz', () => {
  const script = (tick) => ({
    held: [
      tick >= 3 && tick < 33 ? PITON_KEY : '',
      tick >= 36 && tick < 96 ? 'ArrowUp' : '',
      tick >= 120 && tick < 124 ? 'ArrowLeft' : '',
    ].filter(Boolean),
    pressed: [tick === 3 ? PITON_KEY : '', tick === 36 || tick === 96 ? 'Space' : ''].filter(
      Boolean,
    ),
  });
  for (const level of [1, 3, 4, 23, 30]) {
    const snaps = RATES.map((hz) => {
      const { g, h } = startAt(level),
        marks = [];
      for (let tick = 0; tick < 150; tick++) {
        const { held, pressed } = script(tick);
        for (let k = 0; k < hz / 30; k++) g.update(1 / hz, input(held, k === 0 ? pressed : []));
        if (tick === 20 || tick === 32) marks.push(g.getState().pitonAim);
      }
      const s = g.getState();
      return { ...physical(s), piton: s.piton, marks, facing: s.facing, sounds: h.sounds };
    });
    assert.deepEqual(snaps[1], snaps[0], `route ${level} at 60 Hz`);
    assert.deepEqual(snaps[2], snaps[0], `route ${level} at 120 Hz`);
    near(snaps[0].marks[1].angle, sweepAngle(1), 1e-9);
    if (level === 1) {
      assert.equal(snaps[0].piton.stock, 0);
      assert.ok(snaps[0].sounds.includes('piton') && snaps[0].sounds.includes('shoot'));
    }
  }
});

test('piton identity: on a cracked route the piton is the anchor that does not crumble', () => {
  const hold = LEVELS[22].anchors[0].brittle,
    cracked = startAt(23),
    sound = startAt(23);
  step(cracked.g, 60, [], ['Space']);
  assert.ok(cracked.g.getState().rope.snapAt > 0);
  tapPiton(sound.g);
  step(sound.g, 60, [], ['Space']);
  assert.equal(sound.g.getState().rope.id, sound.g.getState().piton.id);
  for (const { g } of [cracked, sound]) run(g, 60, hold + 0.8);
  const gone = cracked.g.getState(),
    held = sound.g.getState();
  assert.equal(gone.rope, null);
  assert.equal(gone.lastEvent, 'snap');
  assert.ok(gone.anchors[0].broken);
  assert.ok(held.rope && held.rope.id === held.piton.id, 'the piton still holds the rope');
  assert.ok(!pitonOf(held).broken && pitonOf(held).brittle === 0);
  assert.deepEqual(cracked.h.sounds, ['shoot', 'crack', 'hit']);
  assert.deepEqual(sound.h.sounds, ['piton', 'shoot']);
});
test('piton identity: when a cracked anchor crumbles the aim jumps to the piton and one press catches', () => {
  for (const hz of RATES) {
    const { g } = startAt(21),
      aim = slide(g, 60, hz);
    step(g, hz);
    assert.ok(aim.valid && g.getState().piton.stock === 0);
    step(g, hz, [], ['KeyX']);
    assert.equal(g.getState().target, 0);
    step(g, hz, [], ['Space']);
    assert.ok(g.getState().rope.snapAt > 0, 'hooked to the cracked anchor');
    let snap = null,
      caught = false;
    const hooked = new Set();
    for (let k = 0; k < hz * 14; k++) {
      const s = g.getState();
      if (s.rope) hooked.add(s.rope.id);
      if (finished(s) || s.lives < PHYSICS.lives) break;
      if (s.lastEvent === 'snap' && !snap) snap = s;
      if (!s.rope && s.player.ground && k > hz) break;
      const press = (snap && !caught && !s.rope) || (s.rope && snap && safeDots(s));
      if (snap && !caught && !s.rope) caught = true;
      step(g, hz, s.rope && !press ? ['ArrowUp'] : [], press ? ['Space'] : []);
    }
    const s = g.getState();
    assert.ok(snap, `${hz} Hz: the cracked anchor crumbled`);
    assert.equal(snap.target, snap.piton.id, 'the aim prefers the sound piton');
    assert.ok(
      snap.anchors.some((a) => a.brittle && a.eligible && !a.broken),
      'although another cracked anchor was in reach',
    );
    assert.deepEqual([...hooked], [0, snap.piton.id]);
    assert.equal(s.lives, PHYSICS.lives, `${hz} Hz: no life spent`);
    assert.equal(padUnder(s)?.id, 1, `${hz} Hz: she lands on the next cairn`);
  }
});
test('piton identity: a piton cannot be driven into a rail, cracked or sound', () => {
  for (const level of [4, 15, 28, 29]) {
    const { g, h } = startAt(level),
      aim = holdUntil(g, (mark) => mark.reason === 'rail');
    assert.equal(aim.reason, 'rail', `route ${level}`);
    step(g, 60);
    const s = g.getState();
    assert.ok(
      s.route.solids.some(
        (r) =>
          r.kind === 'rail' &&
          aim.faceX > r.x - PITON.railGap - 1 &&
          aim.faceX < r.x + r.w + PITON.railGap + 1,
      ),
      'the mark sits on a rail or right beside one',
    );
    assert.equal(s.piton.stock, 1);
    assert.deepEqual(s.notice, { en: PITON_NOTICES.rail[0], zh: PITON_NOTICES.rail[1] });
    assert.deepEqual(h.sounds, ['dull']);
  }
});

test('piton identity: every cue of the voice is played by an event, and sounds stay sparse', () => {
  const heard = new Set(),
    listen = (h) => h.sounds.forEach((name) => heard.add(name));
  const drive = startAt(1);
  tapPiton(drive.g);
  tapPiton(drive.g);
  listen(drive.h);
  const cracked = startAt(23);
  step(cracked.g, 60, [], ['Space']);
  run(cracked.g, 60, 3, ['ArrowUp']);
  listen(cracked.h);
  const wet = startAt(2);
  for (let k = 0; k < 400 && wet.g.getState().lives === PHYSICS.lives; k++)
    step(wet.g, 60, ['ArrowRight']);
  listen(wet.h);
  assert.deepEqual(wet.h.sounds, ['splash']);
  for (const cue of [...OWN_CUES, 'shoot', 'hit']) assert.ok(heard.has(cue), `${cue} is played`);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), `${name} is declared`);
  const busy = startAt(23),
    stamps = [];
  let count = 0;
  slide(busy.g, 70);
  for (let k = 0; k < 60 * 20 && busy.g.getState().phase === 'playing'; k++) {
    const s = busy.g.getState();
    step(
      busy.g,
      60,
      s.rope ? ['ArrowUp'] : [],
      k % 150 === 5 ? ['Space'] : k % 90 === 9 ? [PITON_KEY] : [],
    );
    while (count < busy.h.sounds.length) {
      stamps.push(k / 60);
      count++;
    }
  }
  assert.ok(stamps.length > 5);
  for (let i = 0; i < stamps.length; i++) {
    const inSecond = stamps.filter((t) => t >= stamps[i] && t < stamps[i] + 1).length;
    assert.ok(inSecond <= 5, `${inSecond} sounds within a second at ${stamps[i]}s`);
  }
});

function loseAllLives(g) {
  for (let k = 0; k < 5 && g.getState().phase === 'playing'; k++) {
    step(g, 60, [], ['KeyZ']);
    run(g, 60, 0.4);
  }
}
test('piton identity: the mark, the bite, the pip and the hint draw in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const zh = lang === 'zh',
      check = (g, label) => {
        const before = g.getState(),
          view = drawn(g, `${label} ${lang}`);
        assert.deepEqual(g.getState(), before, `${label}: drawing changes nothing`);
        assert.ok(view.body >= 0, `${label}: the climber is drawn`);
        assert.equal(CJK.test(view.text), zh, `${label} ${lang} localisation`);
        g.draw(mockContext());
        return view;
      };
    const fresh = startAt(1, { lang });
    let view = check(fresh.g, 'fresh');
    assert.ok(view.text.includes(zh ? '岩钉 1' : 'PITON 1'));
    assert.ok(view.text.includes(zh ? '长按C让标记向前滑动' : 'HOLD C TO SLIDE IT AHEAD'));
    assert.ok(
      view.text.includes(
        zh ? '红色斜线标记表示：从那里直接摆荡，绳索会被切断' : 'A RED SLASHED MARK WARNS',
      ),
      'the hint says what a slashed mark means',
    );
    assert.ok(view.text.includes(zh ? ' · C岩钉' : ' · C PITON'));
    step(fresh.g, 60, [PITON_KEY], [PITON_KEY]);
    run(fresh.g, 60, 0.9, [PITON_KEY]);
    view = check(fresh.g, 'sliding');
    assert.ok(fresh.g.getState().pitonAim.valid);
    assert.ok(view.text.includes(zh ? '松开C在标记处打入' : 'RELEASE C TO DRIVE IT AT THE MARK'));
    run(fresh.g, 60, 0.8, [PITON_KEY]);
    assert.equal(fresh.g.getState().pitonAim.reason, 'range');
    view = check(fresh.g, 'out of range');
    assert.ok(view.text.includes(zh ? '范围内没有岩壁' : 'NO ROCK IN RANGE'));
    assert.ok(
      view.text.includes(zh ? '松开保留岩钉，按住继续滑动' : 'RELEASE KEEPS IT, HOLD SLIDES ON'),
    );
    const driven = startAt(1, { lang });
    slide(driven.g, 80);
    step(driven.g, 60);
    run(driven.g, 60, 0.05);
    assert.equal(driven.g.getState().flash.type, 'piton');
    view = check(driven.g, 'bite');
    const settled = startAt(1, { lang });
    slide(settled.g, 80);
    step(settled.g, 60);
    run(settled.g, 60, 1);
    assert.equal(settled.g.getState().flash, null);
    assert.ok(
      view.calls.length > check(settled.g, 'settled').calls.length + 10,
      'sparks and rock chips fly where the piton bites',
    );
    assert.ok(view.text.includes(zh ? '岩钉 0' : 'PITON 0'));
    assert.ok(view.text.includes(zh ? '岩钉 · ' : 'PITON · '), 'the status line names the piton');
    assert.ok(
      !view.text.includes(zh ? '长按C' : 'HOLD C'),
      'the hint leaves once a piton is driven',
    );
    assert.ok(!view.text.includes(zh ? 'C岩钉' : 'C PITON'), 'and the prompt goes with the piton');
    step(driven.g, 60, [], ['Space']);
    run(driven.g, 60, 0.8, ['ArrowUp']);
    view = check(driven.g, 'on the piton');
    assert.ok(view.calls.some((c) => c.name === 'lineTo'));
    for (const level of [2, 3, 17, 21, 30]) {
      const other = startAt(level, { lang });
      check(other.g, `route ${level}`);
      step(other.g, 60, [PITON_KEY], [PITON_KEY]);
      run(other.g, 60, 0.7, [PITON_KEY]);
      check(other.g, `route ${level} sliding`);
      step(other.g, 60);
      step(other.g, 60, [], ['Space']);
      run(other.g, 60, 0.5, ['ArrowUp']);
      check(other.g, `route ${level} hooked`);
    }
    const lost = startAt(1, { lang });
    tapPiton(lost.g);
    loseAllLives(lost.g);
    const end = lost.g.getState();
    assert.equal(end.phase, 'lost');
    assert.ok(end.flash, 'a burst was still running when the route was lost');
    view = check(lost.g, 'lost');
    const afterClimber = view.calls.slice(view.body).filter((c) => c.name === 'stroke').length;
    assert.ok(afterClimber <= 2, 'no burst is frozen on the lost screen');
    assert.ok(!view.text.includes(zh ? '长按C' : 'HOLD C'));
    const menu = startAt(1, { lang, store: memoryStore(12) });
    assert.ok(menu.g.getState().menu);
    drawn(menu.g, `select ${lang}`);
  }
});
test('piton identity: the canyon is a sunset in three palettes, not the house template', () => {
  assert.equal(THEMES.length, 3);
  assert.equal(new Set(THEMES.map((t) => t.sky.join())).size, 3);
  assert.equal(new Set(THEMES.map((t) => t.cairn.fill)).size, 3);
  assert.equal(new Set(THEMES.map((t) => `${t.sun.x},${t.sun.y}`)).size, 3);
  const skies = [1, 2, 3].map((level) => {
    const { g } = startAt(level),
      view = drawn(g, `route ${level}`),
      fills = view.calls.filter((c) => c.name === 'fillRect').map((c) => c.fill);
    assert.equal(LEVELS[level - 1].theme, level - 1);
    for (const color of HOUSE_COLORS) assert.ok(!fills.includes(color), `${color} is gone`);
    for (const color of THEMES[level - 1].sky) assert.ok(fills.includes(color));
    assert.ok(fills.includes(THEMES[level - 1].sun.core), 'a low sun');
    assert.ok(
      fills.includes(THEMES[level - 1].cairn.cap) && fills.includes(THEMES[level - 1].dust),
    );
    return fills[0];
  });
  assert.equal(new Set(skies).size, 3, 'the opening fill differs by theme');
  const menu = startAt(1, { store: memoryStore(5) }),
    fills = drawn(menu.g, 'select')
      .calls.filter((c) => c.name === 'fillRect')
      .map((c) => c.fill);
  for (const color of HOUSE_COLORS) assert.ok(!fills.includes(color), `select: ${color} is gone`);
  const still = startAt(1),
    first = drawn(still.g, 'first').calls.length;
  run(still.g, 60, 1.3);
  const later = drawn(still.g, 'later').calls;
  assert.ok(Math.abs(later.length - first) < 60, 'ambient motion is bounded');
});

test('piton identity: random play with the piton stays finite, bounded and ends at most once', () => {
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', PITON_KEY];
  for (const level of [1, 9, 17, 23, 30])
    for (const seed of [1, 2, 3]) {
      const { g, h } = startAt(level, { seed }),
        random = seeded(seed * 31 + level);
      let held = [];
      for (let k = 0; k < 1500; k++) {
        if (k % 12 === 0) held = keys.filter(() => random() < 0.3);
        const pressed = [];
        if (random() < 0.05) pressed.push('Space');
        if (random() < 0.03) pressed.push('KeyX');
        if (random() < 0.05) pressed.push(PITON_KEY);
        if (random() < 0.002) pressed.push('KeyZ');
        if (random() < 0.02) pressed.push('Enter');
        const pointer =
          random() < 0.03 ? { x: random() * 480, y: random() * 320, clicked: true } : {};
        g.update([1 / 30, 1 / 60, 1 / 120][k % 3], input(held, pressed, pointer));
        const s = g.getState();
        if (k % 25 === 0) {
          finiteTree(s);
          JSON.parse(JSON.stringify(s));
        }
        const authored = LEVELS[s.level - 1].anchors.length;
        assert.ok(s.anchors.length <= authored + 1 && s.route.anchors.length === s.anchors.length);
        assert.equal(s.anchors.filter((a) => a.piton).length, 1 - s.piton.stock);
        assert.ok(s.piton.stock === 0 || s.piton.stock === 1);
        assert.ok(s.piton.hold >= 0 && (s.piton.holding || s.piton.hold === 0));
        assert.ok(s.lives >= 0 && s.lives <= PHYSICS.lives);
        assert.ok(Number.isFinite(s.energyBalance) && Number.isFinite(s.pitonAim.x));
        if (s.rope) {
          const a = s.anchors.find((x) => x.id === s.rope.id);
          assert.ok(Math.hypot(s.player.x - a.x, s.player.y - a.y) <= s.rope.length + 1e-5);
        }
        assert.ok(h.ends.length <= 1);
        if (k % 250 === 0) g.draw(mockContext());
      }
      const end = g.getState();
      if (end.phase !== 'playing') {
        assert.equal(h.ends.length, 1);
        for (let k = 0; k < 30; k++) step(g, 60, [PITON_KEY], [PITON_KEY, 'Space']);
        assert.deepEqual(g.getState(), end, 'a finished run ignores the piton key');
      }
    }
});
test('piton identity: a wasted piton blocks no route, and a greedy one cannot stall the game', () => {
  const waste = ({ s, pressed }) => {
    if (s.piton.stock > 0 && s.pitonAim.valid && s.recovering <= 0) pressed.add(PITON_KEY);
  };
  const greedy = ({ s, held, pressed }) => {
    if (s.piton.stock <= 0) return void held.delete(PITON_KEY);
    const ahead = s.pitonAim.valid && Math.abs(s.pitonAim.x - s.player.x) >= 60;
    if (held.has(PITON_KEY)) {
      if (ahead || s.piton.hold > 2.5) held.delete(PITON_KEY);
    } else if (s.player.ground && s.recovering <= 0) {
      held.add(PITON_KEY);
      pressed.add(PITON_KEY);
    }
  };
  let greedyClears = 0;
  for (let level = 1; level <= LEVEL_COUNT; level++) {
    const ignored = climb(level, { ignorePiton: true, policy: waste });
    assert.equal(ignored.s.pitonsDriven, 1, `route ${level}: the piton was thrown away at once`);
    assert.ok(ignored.cleared, `route ${level} still clears: ${ignored.s.status.en}`);
    assert.ok(ignored.s.lives >= 1);
    const used = climb(level, { delay: 0.25, policy: greedy, maxT: 45 });
    finiteTree(used.s);
    assert.ok(used.h.ends.length <= 1);
    assert.ok(used.s.lives >= 0 && used.s.lives <= PHYSICS.lives);
    assert.ok(
      used.cleared || used.s.phase === 'lost' || used.s.lives < PHYSICS.lives || used.time >= 45,
      `route ${level}: the run goes on`,
    );
    if (used.cleared) greedyClears++;
    const doomed = startAt(level);
    slide(doomed.g, 60);
    step(doomed.g, 60);
    loseAllLives(doomed.g);
    assert.equal(doomed.g.getState().phase, 'lost', `route ${level}: a route can still be lost`);
    assert.equal(doomed.h.ends.length, 1);
  }
  assert.ok(greedyClears >= LEVEL_COUNT / 2, `greedy clears ${greedyClears} routes`);
});

const BLIND_PERIODS = [0.6, 1, 1.5, 2.2];
const BLIND_FIRST = 0.5;
const BLIND_AGAIN = 2.5;
const BLIND_HOLD = 1;
const edge = (t, period, dt) => Math.floor((t + dt) / period) !== Math.floor(t / period);
function blindPiton(style, t) {
  if (t < BLIND_FIRST) return { held: [], pressed: [] };
  const phase = (t - BLIND_FIRST) % BLIND_AGAIN,
    pressed = phase < 1 / 30 ? [PITON_KEY] : [];
  if (style === 'tap') return { held: [], pressed };
  return phase < BLIND_HOLD ? { held: [PITON_KEY], pressed } : { held: [], pressed: [] };
}
function blindPolicy(name, seed, style) {
  const r = seeded(seed),
    add = (move, t) => {
      const c = blindPiton(style, t);
      return { held: [...move.held, ...c.held], pressed: [...move.pressed, ...c.pressed] };
    };
  if (name === 'idle') return (t) => add({ held: [], pressed: [] }, t);
  if (name === 'mash')
    return () => {
      const keys = [
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Space',
        'KeyX',
        'KeyZ',
        'Enter',
        PITON_KEY,
      ];
      return { held: keys.filter(() => r() < 0.5), pressed: keys.filter(() => r() < 0.5) };
    };
  if (name === 'sparse') {
    let held = [],
      tick = 0;
    return () => {
      if (tick++ % 15 === 0)
        held = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', PITON_KEY].filter(
          () => r() < 0.3,
        );
      const pressed = [];
      if (r() < 0.06) pressed.push('Space');
      if (r() < 0.03) pressed.push('KeyX');
      if (r() < 0.004) pressed.push('KeyZ');
      if (r() < 0.03) pressed.push(PITON_KEY);
      return { held, pressed };
    };
  }
  const [kind, period] = name.split(':'),
    P = Number(period),
    space = (t) => (t > 0.01 && edge(t, P, 1 / 30) ? ['Space'] : []);
  if (kind === 'alt')
    return (t) =>
      add(
        {
          held: [Math.floor(t / P) % 2 ? 'ArrowLeft' : 'ArrowRight', 'ArrowUp'],
          pressed: space(t),
        },
        t,
      );
  if (kind === 'walk')
    return (t) =>
      add({ held: [Math.floor(t / P) % 2 ? 'ArrowLeft' : 'ArrowRight'], pressed: space(t) }, t);
  return (t) => add({ held: ['ArrowUp'], pressed: edge(t, P, 1 / 30) ? ['Space'] : [] }, t);
}
const BLIND_FIXED = [
  'idle',
  ...BLIND_PERIODS.map((p) => `alt:${p}`),
  'walk:1',
  ...[1.3, 2, 3].map((p) => `hook:${p}`),
];
const BLIND_RANDOM = ['mash', 'sparse'];
function blindRun(level, name, seed, style) {
  const { g } = startAt(level, { seed }),
    policy = blindPolicy(name, seed, style);
  let drove = false;
  for (let t = 0; t < 40; t += 1 / 30) {
    const s = g.getState();
    drove ||= s.piton.stock === 0;
    if (finished(s)) return { won: true, drove };
    if (s.phase !== 'playing') return { won: false, drove };
    const move = policy(t);
    g.update(1 / 30, input(move.held, move.pressed));
  }
  return { won: finished(g.getState()), drove };
}
test('piton identity: blind play that also taps or holds C wins at most 25% of any route from route 3', () => {
  const players = BLIND_FIXED.length + BLIND_RANDOM.length;
  let drove = 0,
    runs = 0,
    wins = 0;
  for (let level = 3; level <= LEVEL_COUNT; level++)
    for (const style of ['tap', 'hold']) {
      const fixed = BLIND_FIXED.map((name) => blindRun(level, name, 1, style));
      for (const seed of [1, 2, 3]) {
        const random = BLIND_RANDOM.map((name) => blindRun(level, name, seed, style)),
          all = [...fixed, ...random],
          won = all.filter((r) => r.won).length;
        drove += all.filter((r) => r.drove).length;
        runs += all.length;
        wins += won;
        assert.ok(won / players <= 0.25, `route ${level} ${style} seed ${seed}: ${won}/${players}`);
      }
    }
  assert.ok(drove / runs >= 0.8, `the piton was really in use: ${drove}/${runs}`);
  assert.ok(wins / runs <= 0.08, `blind play wins ${wins}/${runs} overall`);
});

test('piton identity: every piton notice fits the HUD in both languages', () => {
  assert.deepEqual(Object.keys(PITON_NOTICES).sort(), ['driven', ...PITON_REASONS].sort());
  assert.deepEqual(Object.keys(PITON_RISK_NOTICES).sort(), [...PITON_RISKS].sort());
  for (const [name, [en, zh]] of Object.entries(PITON_RISK_NOTICES)) {
    assert.ok(wrapText(en, 11, 464).length <= 2, `${name}: ${en}`);
    assert.ok(wrapText(zh, 11, 464).length <= 2, `${name}: ${zh}`);
    assert.ok(CJK.test(zh) && !CJK.test(en) && /Piton driven/.test(en), name);
  }
  for (const [name, [en, zh]] of Object.entries(PITON_NOTICES)) {
    assert.ok(wrapText(en, 11, 464).length <= 2, `${name}: ${en}`);
    assert.ok(wrapText(zh, 11, 464).length <= 2, `${name}: ${zh}`);
    assert.ok(CJK.test(zh) && !CJK.test(en), name);
  }
});
