import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, meta } from '../src/games/lantern-climber.js';
import {
  EMBER_LIGHT,
  HINTS,
  LIFE_BONUS,
  MEDALS,
  RAIL_STEPS,
  SHRINES,
} from '../src/games/lantern-climber-layout.js';
import {
  HANG_FLOOR,
  HANG_KEY,
  HANG_REASONS,
  HANG_SHARE,
  REFUSE_GAP,
  sectionOf,
} from '../src/games/lantern-climber-hang.js';
import { hungLamp, revealed } from '../src/games/lantern-climber-draw.js';
import { STORM, stormAt } from '../src/games/lantern-climber-storm.js';
import { SHARED_SOUNDS, voiceProblems, voiceSounds } from '../src/shared/audio.js';
import { harness, input, mockContext, seeded } from './harness.js';

const OWN_CUES = ['clink', 'refuse', 'relight', 'thud', 'creak', 'sputter', 'wind', 'gale'];
const STILL_LEDGES = [1, 2, 5, 10, 12, 14, 17];
const DECKS = [4, 7, 8, 11, 15, 16];
const HUNG_ABOVE = [
  [1, 0],
  [2, 0],
  [5, 3],
  [10, 9],
  [12, 9],
  [14, 13],
  [17, 13],
];
const SEEDS = [1, 2, 3, 5, 8, 13];
const CJK = /\p{Script=Han}/u;
const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function routePilot({ hunt = false, restTo = 98, racer = false, hangAt = [], stopAt = -1 } = {}) {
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
      if (hangAt.includes(last) && s.hook === 'ready') {
        if (s.canHang) return input([], [...pressed, HANG_KEY]);
        if (s.hangBlock === 'moving') return input([], pressed);
      }
      if (last === stopAt) return input([], pressed);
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
function start({ seed = 1, lang = 'en', hz = 60, ...style } = {}) {
  const h = harness({ seed, lang }),
    g = createGame(h.env),
    pilot = routePilot(style),
    run = {
      h,
      g,
      hz,
      lowestLight: 100,
      state: () => g.getState(),
      step(controls = input()) {
        g.update(1 / hz, controls);
        return g.getState();
      },
      fly(until, seconds = 240) {
        for (let n = 0; n < hz * seconds; n++) {
          const s = g.getState();
          if (s.phase !== 'playing' || until(s)) return s;
          run.lowestLight = Math.min(run.lowestLight, s.light);
          g.update(1 / hz, pilot(s));
        }
        return g.getState();
      },
      hold(held, until, seconds = 60) {
        for (let n = 0; n < hz * seconds; n++) {
          const s = g.getState();
          if (s.phase !== 'playing' || until(s)) return s;
          g.update(1 / hz, input(held));
        }
        return g.getState();
      },
      press(code, held = []) {
        g.update(1 / hz, input(held, [code]));
        return g.getState();
      },
      drive(steer, until, seconds = 60) {
        for (let n = 0; n < hz * seconds; n++) {
          const s = g.getState();
          if (s.phase !== 'playing' || until(s)) return s;
          g.update(1 / hz, steer(s));
        }
        return g.getState();
      },
    };
  return run;
}
function descentPilot(useRails) {
  let last = -1,
    committed = false;
  return (s) => {
    const p = s.player,
      cx = p.x + p.w / 2;
    if (p.ground !== null && p.ground !== last) {
      last = p.ground;
      committed = false;
    }
    if (last <= s.checkpoint) {
      const home = s.ledges[last],
        off = home.x + home.w / 2 - cx;
      return input(
        p.ground !== null && Math.abs(off) > 12 ? [off > 0 ? 'ArrowRight' : 'ArrowLeft'] : [],
      );
    }
    const from = s.ledges[last],
      lower = s.ledges[last - 1],
      railStep = RAIL_STEPS.includes(last - 1),
      onRail = railStep && useRails && p.y + p.h < lower.y - 24;
    if (p.grip !== null) return input(onRail ? ['KeyZ', 'ArrowDown'] : ['KeyZ', 'ArrowRight']);
    if (p.ground === null) {
      if (onRail) return input(cx > s.rails[0].x + 4 ? ['KeyZ', 'ArrowLeft'] : ['KeyZ']);
      const centre = lower.x + lower.w / 2;
      return input(cx < centre - 6 ? ['ArrowRight'] : cx > centre + 6 ? ['ArrowLeft'] : []);
    }
    const dir = lower.x + lower.w / 2 > from.x + from.w / 2 ? 1 : -1,
      toEdge = dir > 0 ? from.x + from.w - (p.x + p.w) : p.x - from.x;
    if (railStep && useRails)
      return input(toEdge > 12 || p.vx < 40 ? ['ArrowRight', 'KeyZ'] : ['KeyZ']);
    const gap = dir > 0 ? lower.x - p.w - (from.x + from.w) : from.x - p.w - (lower.x + lower.w),
      opening = dir > 0 ? lower.vx - from.vx : from.vx - lower.vx;
    if (!committed && toEdge <= 40 && gap + Math.max(0, opening) * 0.8 <= 42) committed = true;
    return input(committed || toEdge > 40 ? [dir > 0 ? 'ArrowRight' : 'ArrowLeft'] : []);
  };
}
function restOn(ledge, options = {}) {
  const run = start({ ...options, stopAt: ledge }),
    s = run.fly((t) => t.player.ground === ledge && t.resting);
  assert.equal(s.player.ground, ledge, `reached ledge ${ledge}`);
  assert.ok(s.resting);
  return run;
}
const core = (s) => ({
  light: s.light,
  hookReady: s.hookReady,
  hookSection: s.hookSection,
  hung: s.hung,
  hangs: s.hangs,
  score: s.score,
  lives: s.lives,
  checkpoint: s.checkpoint,
  anchor: s.anchor,
  chain: s.chain,
});
function drawnTexts(g) {
  const ctx = mockContext(),
    texts = [];
  ctx.fillText = (text, x, y) =>
    texts.push({ text: String(text), x, y, size: Number(/(\d+)px/.exec(ctx.font)[1]) });
  g.draw(ctx);
  return texts;
}
function assertTextFits(texts) {
  for (const t of texts) {
    const wide = /\p{Script=Han}|[↑↓↕＋：（）]/u.test(t.text),
      width = [...t.text].length * t.size * (wide ? 1 : 0.62);
    assert.ok(width <= 470, `${t.text} is ${width}px wide`);
    assert.ok(t.size >= 12, `${t.text} is drawn at ${t.size}px`);
  }
}

test('lantern identity: the signature and the voice are declared, assigned and well formed', () => {
  assert.deepEqual(meta.signature.name, { en: 'Hang the lantern', zh: '挂灯' });
  const { en, zh } = meta.signature.description;
  assert.ok(en.length >= 60 && en.length <= 140, `description is ${en.length} characters`);
  assert.match(en, /press C/);
  assert.match(en, /half your oil/);
  assert.match(en, /One hook a section/);
  assert.match(en, /next section's brazier returns it/);
  assert.match(zh, CJK);
  assert.match(zh, /按C挂灯/);
  assert.match(zh, /一半灯油/);
  assert.match(zh, /下一段的火盆/);
  assert.notEqual(en, zh);
  assert.deepEqual(voiceProblems(meta.audio), []);
  assert.equal(meta.audio.wave, 'sine');
  assert.equal(meta.audio.pitch, 0.8);
  assert.deepEqual(Object.keys(meta.audio.cues).sort(), [...OWN_CUES].sort());
  for (const cue of OWN_CUES) {
    assert.ok(!Object.hasOwn(SHARED_SOUNDS, cue));
    assert.ok(meta.audio.cues[cue].length >= 1 && meta.audio.cues[cue].length <= 6);
  }
  assert.match(meta.description.en, /C hangs the lamp on the still ledge where you rest/);
  assert.match(meta.description.zh, /按C挂灯/);
});
test('lantern identity: the hang key is documented, free of reserved keys and has a touch button', () => {
  assert.equal(HANG_KEY, 'KeyC');
  const key = meta.keys.find((k) => k.keys === 'C');
  assert.match(key.label.en, /Hang the lantern/);
  assert.match(key.label.zh, /挂灯/);
  const button = meta.touchControls.find((c) => c.code === HANG_KEY);
  assert.deepEqual(button.label, { en: 'Hang lamp', zh: '挂灯' });
  assert.equal(button.side, 'right');
  assert.equal(meta.touchControls.filter((c) => c.code === HANG_KEY).length, 1);
  for (const c of meta.touchControls) assert.ok(!['Escape', 'KeyP', 'KeyR'].includes(c.code));
  assert.equal(new Set(meta.touchControls.map((c) => c.code)).size, meta.touchControls.length);
});
test('lantern identity: C on a resting still ledge hooks the lamp there for half the oil', () => {
  for (const lang of ['en', 'zh']) {
    const run = restOn(1, { lang }),
      before = run.state();
    assert.equal(before.hook, 'ready');
    assert.equal(before.canHang, true);
    assert.equal(before.hangBlock, null);
    assert.equal(before.anchor, 0);
    assert.match(before.status.en, /Hook: C hangs the lamp here/);
    assert.match(before.status.zh, /挂钩：按C在此挂灯/);
    assert.ok(before.status.en.includes(HINTS.hang.en));
    assert.ok(before.status.zh.includes(HINTS.hang.zh));
    const sounds = run.h.sounds.length,
      after = run.press(meta.touchControls.find((c) => c.label.en === 'Hang lamp').code);
    assert.equal(after.hangs, 1);
    assert.equal(after.hook, 'hung');
    assert.equal(after.hookReady, false);
    assert.equal(after.hookSection, 1);
    assert.equal(after.hung.ledge, 1);
    assert.ok(Math.abs(after.hung.fuel - before.light * HANG_SHARE) < 1e-9);
    assert.ok(Math.abs(after.light + after.hung.fuel - before.light) < 0.05);
    assert.ok(after.light < before.light * HANG_SHARE + 1e-9);
    const ledge = after.ledges[1];
    assert.ok(after.hung.x >= ledge.x + 8 && after.hung.x <= ledge.x + ledge.w - 8);
    assert.ok(Math.abs(after.hung.x - (before.player.x + before.player.w / 2)) < 1e-9);
    assert.equal(after.anchor, 1);
    assert.equal(after.checkpoint, 0);
    assert.equal(after.canHang, false);
    assert.equal(after.hangBlock, 'hung');
    assert.equal(after.score, before.score);
    assert.equal(after.lives, before.lives);
    assert.deepEqual(run.h.sounds.slice(sounds), ['clink']);
    assert.match(after.status.en, /Lantern hung \(\d+ oil\)/);
    assert.match(after.status.zh, /已挂灯（存油\d+）/);
    assert.ok(!after.status.en.includes(HINTS.hang.en));
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(after)));
  }
});
test('lantern identity: the hook is taught on the first ledges, then left to the badge and the prompt', () => {
  const first = restOn(1).state();
  assert.ok(first.status.en.includes(HINTS.hang.en));
  const hunter = start({ hunt: true });
  hunter.fly((s) => s.embersTaken === 1 && s.player.ground === 2);
  const second = hunter.hold([], (s) => s.resting, 2);
  assert.equal(second.embersTaken, 1);
  assert.equal(second.canHang, true);
  assert.ok(second.status.zh.includes(HINTS.hang.zh));
  const walking = restOn(1);
  walking.hold(['ArrowRight'], (s) => !s.resting, 1);
  assert.equal(walking.state().hangBlock, 'moving');
  assert.ok(walking.state().status.en.includes(HINTS.hang.en), 'the hint says to stop first');
  for (const ledge of [10, 12, 14]) {
    const later = restOn(ledge).state();
    assert.equal(later.canHang, true);
    assert.ok(!later.status.en.includes(HINTS.hang.en), `ledge ${ledge}`);
    assert.match(later.status.en, /Hook: C hangs the lamp here/);
  }
  const used = start({ hangAt: [1], stopAt: 2 }),
    after = used.fly((s) => s.player.ground === 2 && s.resting);
  assert.equal(after.hangs, 1);
  assert.ok(!after.status.en.includes(HINTS.hang.en));
  for (const brazier of [0, 3])
    assert.ok(!restOn(brazier).state().status.en.includes(HINTS.hang.en));
});
test('lantern identity: the prompt and the key agree on every still ledge, seed and frame rate', () => {
  for (const hz of [30, 60, 120])
    for (const seed of hz === 60 ? SEEDS : [1, 2])
      for (const ledge of STILL_LEDGES) {
        const run = start({ seed, hz, stopAt: ledge });
        let s = run.fly((t) => t.player.ground === ledge && t.canHang);
        assert.equal(s.canHang, true, `ledge ${ledge} seed ${seed} ${hz}Hz offers the hook`);
        const light = s.light;
        s = run.press(HANG_KEY);
        assert.equal(s.hangs, 1, `ledge ${ledge} seed ${seed} ${hz}Hz`);
        assert.equal(s.hung.ledge, ledge);
        assert.equal(s.anchor, ledge);
        assert.equal(s.hookSection, sectionOf(s.checkpoint));
        assert.ok(Math.abs(s.hung.fuel - light * HANG_SHARE) < 1e-9);
      }
});
test('lantern identity: wherever the climber stops on a ledge, the offered hook works on that tick', () => {
  for (const hz of [30, 60, 120])
    for (let walk = 0; walk < 24; walk++) {
      const run = restOn(1, { hz });
      run.hold([walk % 2 ? 'ArrowLeft' : 'ArrowRight'], () => false, (walk * 2.5) / 60);
      let s = run.state(),
        waited = 0;
      while (!s.canHang && waited < hz * 2) {
        assert.equal(run.press(HANG_KEY).hangs, 0, 'no hook while the prompt is hidden');
        s = run.state();
        waited++;
      }
      if (s.player.ground !== 1) continue;
      assert.equal(s.canHang, true, `walk ${walk} ${hz}Hz`);
      s = run.press(HANG_KEY);
      assert.equal(s.hangs, 1, `walk ${walk} ${hz}Hz`);
      const ledge = s.ledges[1];
      assert.ok(s.hung.x >= ledge.x + 8 - 1e-9 && s.hung.x <= ledge.x + ledge.w - 8 + 1e-9);
    }
});
test('lantern identity: a fall or a burn-out returns to the hung lantern with the oil left in it', () => {
  for (const hz of [30, 60, 120])
    for (const seed of hz === 60 ? SEEDS : [1, 2])
      for (const ledge of STILL_LEDGES) {
        const label = `ledge ${ledge} seed ${seed} ${hz}Hz`,
          run = start({ seed, hz, hangAt: [ledge], stopAt: ledge });
        let s = run.fly((t) => t.hangs === 1);
        assert.equal(s.hung?.ledge, ledge, label);
        const fuel = s.hung.fuel,
          spot = s.hung.x,
          brazier = s.checkpoint,
          burn = (ledge + seed) % 2 === 0;
        s = burn
          ? run.hold([], (t) => t.lives < 4, 90)
          : run.hold([ledge % 2 ? 'ArrowRight' : 'ArrowLeft'], (t) => t.lives < 4, 30);
        if (s.lives === 4) s = run.hold([], (t) => t.lives < 4, 90);
        assert.equal(s.lives, 3, label);
        assert.equal(s.chain, 0);
        assert.ok(s.respawn > 0);
        assert.equal(s.hung.ledge, ledge);
        assert.equal(s.anchor, ledge);
        s = run.hold([], (t) => t.respawn === 0, 2);
        assert.equal(s.player.ground, ledge, label);
        assert.equal(s.at, ledge);
        assert.equal(s.checkpoint, brazier);
        assert.ok(Math.abs(s.light - fuel) < 0.2, `${label}: lamp ${s.light} from ${fuel}`);
        assert.ok(s.light >= HANG_FLOOR * HANG_SHARE - 0.2);
        assert.equal(s.stamina, 100);
        assert.equal(s.level, sectionOf(ledge), 'the lamp burns at the rate of the hung ledge');
        const l = s.ledges[ledge];
        assert.ok(s.player.x >= l.x - 1e-9 && s.player.x + s.player.w <= l.x + l.w + 1e-9, label);
        assert.ok(Math.abs(s.player.x + s.player.w / 2 - spot) <= 8 + 1e-9);
        assert.equal(l.moving, false);
        s = run.hold([], () => false, 2);
        assert.equal(s.lives, 3, `${label}: the respawn spot is safe`);
        assert.equal(s.player.ground, ledge);
        assert.equal(s.resting, true);
        assert.equal(s.hung.fuel, fuel, 'the hung lamp keeps its oil');
      }
});
test('lantern identity: without a hung lantern a lost life still returns to the brazier with a full lamp', () => {
  const run = restOn(5);
  let s = run.hold(['ArrowRight'], (t) => t.lives < 4, 30);
  if (s.lives === 4) s = run.hold([], (t) => t.lives < 4, 90);
  assert.equal(s.lives, 3);
  s = run.hold([], (t) => t.respawn === 0, 2);
  assert.equal(s.player.ground, 3);
  assert.equal(s.anchor, 3);
  assert.ok(s.light > 99.5);
  assert.equal(s.hook, 'ready');
  assert.equal(s.hung, null);
});
test('lantern identity: with the lamp hung above, the way down to the brazier stays safe by ledge and by rail', () => {
  for (const hz of [30, 60, 120])
    for (const seed of hz === 60 ? SEEDS : [1, 2])
      for (const [ledge, brazier] of HUNG_ABOVE)
        for (const useRails of RAIL_STEPS.includes(brazier) ? [false, true] : [false]) {
          const label = `lamp on ${ledge}, brazier ${brazier}, rail ${useRails}, seed ${seed}, ${hz}Hz`,
            run = start({ seed, hz, hunt: true, hangAt: [ledge] });
          let s = run.fly((t) => t.hangs === 1);
          assert.equal(s.hung?.ledge, ledge, label);
          assert.equal(s.checkpoint, brazier, label);
          const hung = s.hung,
            relights = s.relights,
            line = s.ledges[brazier].y + 180,
            oldLine = s.ledges[ledge].y + 180,
            home = s.ledges[brazier];
          assert.equal(s.fallLine, line, 'hanging the lamp leaves the fall line at the brazier');
          let deepest = -Infinity,
            gripped = false;
          s = run.drive(descentPilot(useRails), (t) => {
            deepest = Math.max(deepest, t.player.y + t.player.h);
            gripped ||= t.player.grip !== null;
            return (
              t.lives < 4 ||
              (t.canRelight && Math.abs(t.player.x + t.player.w / 2 - home.x - home.w / 2) <= 12)
            );
          });
          assert.equal(s.lives, 4, `${label}: ${s.lastCause}`);
          assert.equal(s.player.ground, brazier, label);
          assert.equal(s.canRelight, true);
          assert.equal(gripped, useRails, label);
          assert.ok(Math.abs(deepest - home.y) < 1e-6, label);
          if (home.y - 22 > oldLine) assert.ok(deepest > oldLine + 22, label);
          assert.deepEqual(s.hung, hung, 'the hung lamp is untouched by the trip down');
          assert.equal(s.hook, 'hung');
          assert.equal(s.anchor, ledge);
          assert.equal(s.fallLine, line);
          s = run.press('KeyX');
          assert.ok(s.light > 99.5, `${label}: refilled to ${s.light}`);
          assert.equal(s.relights, relights + 1);
          assert.deepEqual(s.hung, hung, 'a refill below does not take the hung lamp down');
          assert.equal(s.anchor, ledge);
          assert.equal(s.checkpoint, brazier);
          s = run.fly((t) => t.lives < 4 || t.player.ground === ledge, 120);
          assert.equal(s.lives, 4, `${label}: ${s.lastCause} on the way back`);
          assert.equal(s.player.ground, ledge, label);
          assert.deepEqual(s.hung, hung);
          assert.equal(s.hangs, 1);
          assert.equal(s.hangBlock, 'hung');
        }
  assert.deepEqual(
    HUNG_ABOVE.map(([ledge]) => ledge),
    STILL_LEDGES,
  );
});
test('lantern identity: the reviewed case, lamp on ledge 12 and down the rail to brazier 9, costs nothing', () => {
  for (const hz of [30, 60, 120]) {
    const run = start({ hz, hunt: true, hangAt: [12] });
    let s = run.fly((t) => t.hangs === 1);
    const lamp = s.ledges[12],
      brazier = s.ledges[9],
      half = s.light;
    assert.equal(s.checkpoint, 9);
    assert.ok(brazier.y - lamp.y > 180 + 22, 'brazier 9 lies below the reach of the old line');
    let onRailBelow = false;
    s = run.drive(descentPilot(true), (t) => {
      onRailBelow ||= t.player.grip !== null && t.player.y > lamp.y + 180;
      assert.equal(t.lives, 4, `${hz}Hz at y ${t.player.y}`);
      return t.canRelight;
    });
    assert.ok(onRailBelow, 'the climber held the rail below the hung lamp line');
    assert.equal(s.player.ground, 9);
    assert.ok(s.light < half);
    assert.ok(run.press('KeyX').light > 99.5);
    assert.equal(run.state().hung.ledge, 12);
    assert.equal(run.state().lives, 4);
  }
});
test('lantern identity: a real fall past the brazier line still costs a life and returns to the hung lamp', () => {
  for (const hz of [30, 60, 120])
    for (const seed of hz === 60 ? SEEDS : [1, 2]) {
      const trip = (hang) => {
        const run = start({ seed, hz, hangAt: hang ? [17] : [] });
        let s = run.fly((t) => t.player.ground === 17 && (hang ? t.hangs === 1 : t.resting));
        assert.equal(s.player.ground, 17);
        assert.equal(s.checkpoint, 13);
        const line = s.ledges[13].y + 180;
        assert.equal(s.fallLine, line);
        let alive = s;
        s = run.hold(
          ['ArrowRight'],
          (t) => {
            if (t.lives === 4) alive = t;
            return t.lives < 4;
          },
          20,
        );
        assert.equal(s.lives, 3, `seed ${seed} ${hz}Hz hang ${hang}`);
        assert.equal(s.lastCause, 'fall');
        assert.ok(Math.abs(s.player.y - line) < 1e-6, `lost at ${s.player.y}, line ${line}`);
        assert.ok(alive.player.y > s.ledges[17].y + 180, 'alive well below the hung ledge');
        s = run.hold([], (t) => t.respawn === 0, 2);
        const back = s.player.ground,
          lamp = s.light;
        s = run.fly(() => false);
        return { s, back, lamp };
      };
      const hung = trip(true),
        plain = trip(false);
      assert.equal(hung.back, 17);
      assert.equal(plain.back, 13);
      assert.ok(
        hung.lamp < 50 && plain.lamp > 99,
        'the brazier gives a full lamp, the hook only its half',
      );
      if (hz !== 60) continue;
      assert.equal(hung.s.phase, 'won', `seed ${seed}`);
      assert.equal(plain.s.phase, 'won', `seed ${seed}`);
      assert.ok(hung.s.time < plain.s.time - 8, `${hung.s.time} against ${plain.s.time}`);
      assert.equal(hung.s.lives, 3);
      assert.equal(hung.s.medal.id, 'silver', 'the hook keeps a silver pace after the fall');
      assert.equal(plain.s.medal.id, 'bronze');
    }
});
test('lantern identity: half the oil is a real price this far above the last brazier', () => {
  for (const seed of SEEDS) {
    const hung = start({ seed, hangAt: [14] }),
      plain = start({ seed }),
      a = hung.fly(() => false),
      b = plain.fly(() => false);
    assert.equal(a.phase, 'won');
    assert.equal(b.phase, 'won');
    assert.equal(a.hangs, 1);
    assert.ok(plain.lowestLight > 45, `plain route keeps ${plain.lowestLight}`);
    assert.ok(hung.lowestLight < 20, `hanging at 14 leaves ${hung.lowestLight}`);
  }
  const burn = (hang) => {
    const run = restOn(14);
    if (hang) assert.equal(run.press(HANG_KEY).hangs, 1);
    const from = run.state().time;
    return run.hold([], (t) => t.lives < 4, 90).time - from;
  };
  const kept = burn(false),
    halved = burn(true);
  assert.ok(halved < kept * 0.55 && halved > kept * 0.45, `${halved} against ${kept}`);
});
test('lantern identity: refusals name the reason, cost nothing and are not repeated in a burst', () => {
  const refused = (run, reason, held = []) => {
    const before = run.state(),
      sounds = run.h.sounds.length,
      after = run.press(HANG_KEY, held);
    assert.equal(before.hangBlock, reason);
    assert.equal(before.canHang, false);
    assert.equal(after.hangs, before.hangs, reason);
    assert.equal(after.refusals, before.refusals + 1, reason);
    assert.equal(after.hookReady, before.hookReady);
    assert.deepEqual(after.hung, before.hung);
    assert.equal(after.score, before.score);
    assert.equal(after.lives, before.lives);
    assert.ok(before.light - after.light < 0.1, `${reason} costs no oil`);
    assert.equal(after.feedback.type, 'refuse');
    assert.equal(after.feedback.reason, reason);
    assert.ok(run.h.sounds.slice(sounds).includes('refuse'), reason);
    for (const lang of ['en', 'zh'])
      assert.ok(HANG_REASONS[reason][lang].length > 0 && HANG_REASONS[reason].short[lang]);
    return after;
  };
  refused(start(), 'brazier');
  const air = start();
  air.press('Space');
  air.hold([], (s) => s.player.ground === null, 1);
  refused(air, 'air');
  const rail = start();
  rail.fly((s) => s.player.grip !== null);
  refused(rail, 'rail', ['KeyZ']);
  for (const [i, deck] of DECKS.entries()) {
    const run = restOn(deck, { seed: SEEDS[i] });
    assert.equal(run.state().ledges[deck].moving, true);
    refused(run, 'deck');
  }
  for (const brazier of SHRINES.filter((id) => id < 18)) refused(restOn(brazier), 'brazier');
  const walking = restOn(1);
  walking.hold(['ArrowRight'], (s) => !s.resting, 1);
  assert.equal(walking.state().player.ground, 1);
  refused(walking, 'moving', ['ArrowRight']);
  const low = restOn(1);
  low.hold([], (s) => s.light < HANG_FLOOR, 90);
  assert.ok(low.state().light > HANG_FLOOR - 1);
  refused(low, 'low');
  assert.match(low.state().status.en, new RegExp(`Hook ready \\(needs ${HANG_FLOOR} oil\\)`));
  assert.match(low.state().status.zh, new RegExp(`挂钩可用（需灯油${HANG_FLOOR}）`));
  const dropped = start({ stopAt: 3 });
  dropped.fly((s) => s.checkpoint === 3 && s.resting);
  dropped.hold(['ArrowLeft'], (s) => s.player.ground === 2, 10);
  assert.equal(dropped.state().player.ground, 2);
  dropped.hold([], (s) => s.resting, 2);
  refused(dropped, 'brazier');
  const mash = restOn(4);
  let s = mash.state();
  const count = s.refusals,
    sounds = mash.h.sounds.length;
  for (let n = 0; n < 60; n++) s = mash.press(HANG_KEY);
  assert.ok(s.refusals - count >= 2 && s.refusals - count <= Math.ceil(1 / REFUSE_GAP) + 1);
  assert.ok(mash.h.sounds.slice(sounds).filter((name) => name === 'refuse').length <= 4);
  assert.equal(s.hangs, 0);
  assert.equal(s.hook, 'ready');
});
test('lantern identity: one hook a section, spent until the next section brings it back', () => {
  const run = start({ hangAt: [1] });
  let s = run.fly((t) => t.hangs === 1);
  assert.equal(s.hung.ledge, 1);
  const again = run.press(HANG_KEY);
  assert.equal(again.hangs, 1);
  assert.equal(again.feedback.reason, 'hung');
  s = run.fly((t) => t.player.ground === 2);
  assert.equal(s.hangBlock, 'hung');
  assert.equal(run.press(HANG_KEY).hangs, 1);
  s = run.fly((t) => t.checkpoint === 3);
  assert.equal(s.hung, null, 'a brazier above takes over from the hung lantern');
  assert.equal(s.hook, 'spent');
  assert.equal(s.anchor, 3);
  assert.match(s.status.en, /Hook spent/);
  assert.match(s.status.zh, /挂钩已用/);
  const spent = start({ hangAt: [1], stopAt: 5 });
  s = spent.fly((t) => t.player.ground === 5 && t.resting);
  assert.equal(s.hangBlock, 'spent');
  const light = s.light;
  s = spent.press(HANG_KEY);
  assert.equal(s.hangs, 1);
  assert.equal(s.feedback.reason, 'spent');
  assert.ok(light - s.light < 0.1);
  s = run.fly((t) => t.checkpoint === 6);
  assert.equal(s.hook, 'ready', 'the next section restores the hook');
  assert.equal(s.hookReady, true);
  const all = start({ hangAt: STILL_LEDGES }),
    end = all.fly(() => false);
  assert.equal(end.phase, 'won');
  assert.equal(end.hangs, 3, 'three sections, three hooks');
  assert.equal(end.hung, null);
  const fresh = createGame(harness().env).getState();
  assert.equal(fresh.hook, 'ready');
  assert.equal(fresh.hookReady, true);
  assert.equal(fresh.hookSection, 0);
  assert.equal(fresh.hung, null);
  assert.equal(fresh.hangs, 0);
  assert.equal(fresh.refusals, 0);
  assert.equal(fresh.anchor, 0);
  assert.equal(fresh.canHang, false);
});
test('lantern identity: reaching the next brazier takes over as the checkpoint and frees the hook', () => {
  for (const [ledge, brazier, restored] of [
    [2, 3, false],
    [5, 6, true],
    [10, 13, true],
    [12, 13, true],
    [14, 18, false],
  ]) {
    const run = start({ hangAt: [ledge] });
    let s = run.fly((t) => t.hangs === 1);
    assert.equal(s.hung.ledge, ledge);
    assert.equal(s.anchor, ledge);
    s = run.fly((t) => t.checkpoint === brazier);
    assert.equal(s.checkpoint, brazier, `hung at ${ledge}`);
    assert.equal(s.hung, null);
    assert.equal(s.anchor, brazier);
    assert.equal(s.hookReady, restored, `hung at ${ledge}, brazier ${brazier}`);
  }
});
test('lantern identity: a climber who never hangs the lantern plays the game as it was', () => {
  for (const [seed, score, time] of [
    [1, 6700, 42.51],
    [2, 7000, 41.615],
    [3, 7000, 41.18],
  ]) {
    const run = start({ seed });
    let anchored = true;
    const s = run.fly((t) => {
      anchored &&= t.anchor === t.checkpoint && t.hook === 'ready' && t.hung === null;
      return false;
    });
    assert.equal(s.phase, 'won');
    assert.equal(s.score, score);
    assert.ok(Math.abs(s.time - time) < 0.01, `seed ${seed} took ${s.time}`);
    assert.equal(s.lives, 4);
    assert.equal(s.medal.id, 'silver');
    assert.equal(s.hangs, 0);
    assert.equal(s.refusals, 0);
    assert.ok(anchored);
    assert.ok(!run.h.sounds.includes('clink') && !run.h.sounds.includes('refuse'));
  }
});
test('lantern identity: hanging at every chance still reaches the summit at 30, 60 and 120 Hz', () => {
  for (const hz of [30, 60, 120])
    for (const seed of SEEDS)
      for (const hangAt of [STILL_LEDGES, [5, 10, 17]]) {
        const run = start({ seed, hz, hangAt }),
          s = run.fly(() => false);
        assert.equal(s.phase, 'won', `seed ${seed} ${hz}Hz ${hangAt.length}`);
        assert.equal(s.hangs, 3);
        assert.equal(s.beacons, 3);
        assert.equal(s.bonus, (s.medal?.bonus ?? 0) + s.lives * LIFE_BONUS);
        assert.equal(run.h.ends.length, 1);
        assert.equal(run.h.sounds.filter((name) => name === 'clink').length, 3);
      }
});
test('lantern identity: the ascent chain ignores the hook and breaks on a return to it, as at a brazier', () => {
  const run = start({ racer: true, restTo: 70, stopAt: 5 });
  let s = run.fly((t) => t.player.ground === 5 && t.canHang);
  assert.ok(s.chain >= 2 && s.chainTimer > 0, `chain ${s.chain}`);
  const { chain, chainTimer, bestChain, score } = s;
  s = run.press(HANG_KEY);
  assert.equal(s.hangs, 1);
  assert.equal(s.chain, chain);
  assert.equal(s.bestChain, bestChain);
  assert.equal(s.score, score, 'a hung lantern scores nothing');
  assert.ok(chainTimer - s.chainTimer < 0.05);
  s = run.hold(['ArrowRight'], (t) => t.lives < 4, 30);
  if (s.lives === 4) s = run.hold([], (t) => t.lives < 4, 90);
  assert.equal(s.lives, 3);
  assert.equal(s.chain, 0);
  assert.equal(s.chainTimer, 0);
  const climber = start({ hangAt: [5] });
  s = climber.fly((t) => t.hangs === 1);
  s = climber.hold(['ArrowRight'], (t) => t.lives < 4, 30);
  if (s.lives === 4) s = climber.hold([], (t) => t.lives < 4, 90);
  s = climber.hold([], (t) => t.respawn === 0, 2);
  assert.equal(s.player.ground, 5);
  const before = s.score;
  s = climber.fly((t) => t.ledges[6].lit);
  assert.equal(s.score - before, 100, 'the first ledge after the return pays the base value');
});
test('lantern identity: embers top up the carried lamp only, and hooks keep a gold pace', () => {
  for (const seed of [1, 2, 3, 8]) {
    const racer = start({ seed, racer: true, restTo: 70, hangAt: [5, 10, 17] }),
      s = racer.fly(() => false);
    assert.equal(s.phase, 'won');
    assert.equal(s.hangs, 3);
    assert.equal(s.medal.id, 'gold', `seed ${seed} took ${s.time}`);
    assert.equal(s.bonus, MEDALS[0].bonus + s.lives * LIFE_BONUS);
  }
  for (const seed of SEEDS) {
    const hunter = start({ seed, hunt: true, hangAt: [14] });
    let s = hunter.fly((t) => t.hangs === 1);
    const banked = s.hung.fuel,
      taken = s.embersTaken;
    s = hunter.fly((t) => t.embersTaken > taken);
    assert.equal(s.embersTaken, taken + 1);
    assert.equal(s.hung.fuel, banked, 'an ember never refills the hung lamp');
    const plain = start({ seed, hangAt: [14] });
    plain.fly(() => false);
    s = hunter.fly(() => false);
    assert.equal(s.phase, 'won');
    assert.ok(hunter.lowestLight > plain.lowestLight + EMBER_LIGHT / 4);
  }
});
test('lantern identity: every cue of the voice is played by an event, and sounds stay sparse', () => {
  const heard = new Set(),
    listen = (run) => run.h.sounds.forEach((name) => heard.add(name));
  const careful = start({ hangAt: [14] });
  let frames = 0,
    worst = 0;
  const stamps = [];
  careful.fly((s) => {
    while (stamps.length < careful.h.sounds.length) stamps.push(frames);
    frames++;
    return false;
  });
  for (let i = 0; i < stamps.length; i++)
    worst = Math.max(worst, stamps.filter((f) => f >= stamps[i] && f < stamps[i] + 60).length);
  assert.ok(worst <= 5, `${worst} sounds within one second`);
  listen(careful);
  const racer = start({ racer: true, restTo: 70 });
  racer.fly(() => false);
  listen(racer);
  const refuser = start();
  refuser.press(HANG_KEY);
  listen(refuser);
  const idle = restOn(1);
  idle.hold([], (s) => s.lives < 4, 90);
  listen(idle);
  const hopper = start();
  for (let n = 0; n < 4; n++) {
    hopper.press('Space');
    hopper.hold([], (s) => s.player.ground === null, 1);
    hopper.hold([], (s) => s.player.ground !== null, 2);
    hopper.step();
  }
  listen(hopper);
  for (const cue of OWN_CUES) assert.ok(heard.has(cue), `${cue} is never played`);
  const known = voiceSounds(meta.audio);
  for (const name of heard) assert.ok(known.includes(name), name);
  assert.ok(careful.h.sounds.filter((name) => name === 'gale').length >= 2);
  const quiet = start();
  quiet.hold([], () => false, 30);
  const winds = quiet.h.sounds.filter((name) => name === 'wind').length;
  assert.ok(winds >= 3 && winds <= 6, `${winds} gusts in thirty seconds`);
});
test('lantern identity: the storm is deterministic, opens on a lightning strike and stops with the run', () => {
  assert.ok(stormAt(0).power > 0, 'the opening frame is lit by lightning');
  assert.equal(stormAt(0, false).power, 0, 'no flash is left on screen after the run ends');
  let flashes = 0,
    lit = 0;
  for (let n = 0; n < 60 * 120; n++) {
    const storm = stormAt(n / 60);
    assert.ok(storm.power >= 0 && storm.power <= 1);
    assert.ok(Number.isFinite(storm.wind) && storm.wind < 0 && storm.wind > -0.7);
    assert.deepEqual(stormAt(n / 60), storm);
    if (storm.power > 0) lit++;
    if (storm.power > 0 && stormAt((n - 1) / 60).power === 0 && n > 0) flashes++;
  }
  assert.ok(lit < 60 * 120 * 0.06, 'lightning is brief');
  assert.ok(flashes >= 120 / STORM.period, `${flashes} strikes`);
  assert.equal(STORM.streaks.length, 3);
  assert.ok(STORM.streaks.every((count, i) => i === 0 || count > STORM.streaks[i - 1]));
});
test('lantern identity: the hung lantern, the hook badge and the storm draw in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const pick = (en, zh) => (lang === 'zh' ? zh : en),
      fresh = start({ lang }),
      opening = drawnTexts(fresh.g);
    assertTextFits(opening);
    assert.ok(opening.some((t) => t.text === pick('HOOK ×1', '挂钩×1') && t.y < 43));
    assert.ok(!opening.some((t) => t.text === pick('C: HANG', 'C：挂灯')));
    const run = restOn(1, { lang });
    let texts = drawnTexts(run.g);
    assertTextFits(texts);
    assert.ok(texts.some((t) => t.text === pick('C: HANG', 'C：挂灯') && t.y < 43));
    assert.ok(texts.some((t) => t.y === 45 && t.text === HINTS.hang[lang]));
    assert.ok(
      texts.some(
        (t) =>
          t.y === 303 &&
          t.text ===
            pick(
              'RESTING · C HANGS THE LAMP HERE (HALF YOUR OIL)',
              '休息中 · 按C在此挂灯（留下一半灯油）',
            ),
      ),
    );
    const before = structuredClone(run.state());
    run.g.draw(mockContext());
    assert.deepEqual(run.state(), before, 'drawing does not change the game');
    const hungState = run.press(HANG_KEY),
      oil = Math.ceil(hungState.hung.fuel);
    texts = drawnTexts(run.g);
    assertTextFits(texts);
    assert.ok(texts.some((t) => t.text === pick(`HUNG ${oil}`, `已挂 ${oil}`) && t.y < 43));
    assert.ok(texts.some((t) => t.text === pick('CHECKPOINT', '重生点')));
    assert.ok(texts.some((t) => t.text.startsWith(pick('LAMP HUNG · OIL -', '已挂灯 · 灯油-'))));
    assert.ok(!texts.some((t) => t.y === 45 && t.text === HINTS.hang[lang]));
    const rects = [],
      ctx = mockContext();
    ctx.fillRect = (x, y, w, h) => rects.push({ x, y, w, h, color: ctx.fillStyle });
    run.g.draw(ctx);
    const ledge = hungState.ledges[1],
      pole = rects.find(
        (r) => r.w === 2 && r.h === 36 && Math.abs(r.x + 1 - Math.round(hungState.hung.x)) < 1e-9,
      );
    assert.ok(pole, 'the hook pole stands where the lamp was hung');
    assert.ok(Math.abs(pole.y + 36 - (ledge.y - hungState.camera)) < 1e-9);
    run.press(HANG_KEY);
    texts = drawnTexts(run.g);
    assertTextFits(texts);
    assert.ok(texts.some((t) => t.y === 303 && t.text === HANG_REASONS.hung[lang]));
    run.hold(['ArrowLeft'], (s) => s.lives < 4, 30);
    assert.ok(run.state().respawn > 0);
    texts = drawnTexts(run.g);
    assertTextFits(texts);
    assert.ok(
      texts.some((t) => t.y === 303 && /BACK TO YOUR HUNG LANTERN|返回你的挂灯处/.test(t.text)),
      texts.map((t) => t.text).join(' | '),
    );
    const spent = start({ lang, hangAt: [1], stopAt: 3 });
    spent.fly((s) => s.checkpoint === 3 && s.resting);
    texts = drawnTexts(spent.g);
    assertTextFits(texts);
    assert.ok(texts.some((t) => t.text === pick('HOOK ×0', '挂钩×0')));
    const top = start({ lang, hangAt: [5, 10, 14] });
    let frames = 0;
    const end = top.fly(() => {
      if (frames++ % 20 === 0) assertTextFits(drawnTexts(top.g));
      return false;
    });
    assert.equal(end.phase, 'won');
    texts = drawnTexts(top.g);
    assertTextFits(texts);
    assert.ok(texts.some((t) => t.y === 303 && /THREE BEACONS LIT|三座信标已点亮/.test(t.text)));
    const lost = start({ lang, hangAt: [1] });
    lost.fly((s) => s.hangs === 1);
    lost.hold(['ArrowLeft'], (s) => s.phase !== 'playing', 120);
    assert.equal(lost.state().phase, 'lost');
    texts = drawnTexts(lost.g);
    assertTextFits(texts);
    assert.ok(texts.some((t) => t.y === 303 && /THE WATCH ENDS|守灯之旅结束/.test(t.text)));
  }
  for (const reason of Object.values(HANG_REASONS)) {
    assert.ok(reason.en.length * 14 * 0.62 <= 470, reason.en);
    assert.ok([...reason.zh].length * 14 <= 470, reason.zh);
    assert.match(reason.zh, CJK);
    assert.match(reason.short.zh, CJK);
    assert.notEqual(reason.en, reason.zh);
  }
});
test('lantern identity: the hung lantern lights the ledges around it when the climber is away', () => {
  const run = restOn(2);
  const s = run.press(HANG_KEY);
  assert.equal(s.hung.ledge, 2);
  const away = structuredClone(s);
  Object.assign(away.player, { x: 40, y: away.ledges[0].y + 200 });
  away.light = 0;
  const lamp = hungLamp(away),
    near = away.ledges.filter((l) => !l.lit && revealed(away, l)).map((l) => l.id);
  assert.ok(lamp.r >= 34 + 20 * 0.6 && lamp.r <= 34 + 50 * 0.6);
  assert.ok(Math.abs(lamp.x - s.hung.x) < 1e-9 && lamp.y < away.ledges[2].y);
  assert.ok(revealed(away, away.ledges[2]));
  away.ledges[2].lit = false;
  assert.ok(revealed(away, away.ledges[2]), 'the hung ledge is lit by its own lamp');
  away.hung = null;
  assert.equal(hungLamp(away), null);
  assert.ok(!revealed(away, away.ledges[2]));
  for (const id of near) assert.ok(!revealed(away, away.ledges[id]));
  assert.ok(near.every((id) => Math.abs(id - 2) <= 2));
});
test('lantern identity: random play with the hook stays finite, bounded and ends at most once', () => {
  let hangs = 0,
    wins = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const h = harness({ seed, lang: seed % 2 ? 'en' : 'zh' }),
      g = createGame(h.env),
      random = seeded(seed * 31 + 5);
    let held = [];
    for (let n = 0; n < 60 * 90; n++) {
      if (n % 17 === 0) {
        held = [];
        if (random() < 0.7) held.push(random() < 0.5 ? 'ArrowLeft' : 'ArrowRight');
        if (random() < 0.35) held.push('KeyZ');
        if (random() < 0.4) held.push(random() < 0.6 ? 'ArrowUp' : 'ArrowDown');
      }
      const pressed = [];
      if (random() < 0.04) pressed.push('Space');
      if (random() < 0.03) pressed.push('KeyX');
      if (random() < 0.2) pressed.push(HANG_KEY);
      const before = g.getState();
      g.update(1 / 60, input(held, pressed));
      const s = g.getState();
      if (before.phase === 'playing' && pressed.includes(HANG_KEY))
        assert.equal(s.hangs - before.hangs, before.canHang ? 1 : 0, `seed ${seed} frame ${n}`);
      else assert.equal(s.hangs, before.hangs);
      if (n % 37 === 0) {
        for (const v of [s.light, s.stamina, s.time, s.camera, s.player.x, s.player.y, s.score])
          assert.ok(Number.isFinite(v));
        assert.ok(s.light >= 0 && s.light <= 100);
        assert.ok(s.hangs <= 3 && s.hangs >= 0);
        assert.ok(s.hung === null || (STILL_LEDGES.includes(s.hung.ledge) && s.hung.fuel >= 20));
        assert.ok(s.hung === null || s.hung.ledge > s.checkpoint);
        assert.ok(s.anchor >= s.checkpoint);
        assert.equal(s.ledges.length, 19);
        assert.equal(s.embers.length, 8);
        assert.ok(JSON.stringify(s).length < 12000);
        if (n % 370 === 0) g.draw(mockContext());
      }
    }
    const end = g.getState();
    hangs += end.hangs;
    wins += end.phase === 'won' ? 1 : 0;
    assert.ok(h.ends.length <= 1);
    assert.equal(h.ends.length, end.phase === 'playing' ? 0 : 1);
    const known = voiceSounds(meta.audio);
    for (const name of new Set(h.sounds)) assert.ok(known.includes(name), name);
  }
  assert.ok(hangs >= 10, `random play hung ${hangs} lanterns`);
  assert.equal(wins, 0, 'blind play does not reach the summit');
});
test('lantern identity: idling and mashing the hook win nothing and a finished run ignores the key', () => {
  for (const seed of SEEDS) {
    const masher = start({ seed });
    for (let n = 0; n < 60 * 120 && masher.state().phase === 'playing'; n++)
      masher.step(input(n % 40 < 20 ? ['ArrowRight'] : [], n % 3 === 0 ? [HANG_KEY, 'Space'] : []));
    assert.notEqual(masher.state().phase, 'won');
    assert.ok(masher.h.ends.length <= 1);
  }
  const run = start({ hangAt: [5] }),
    end = run.fly(() => false);
  assert.equal(end.phase, 'won');
  const final = structuredClone(run.state()),
    sounds = run.h.sounds.length;
  for (const dt of [1 / 60, 0, NaN, Infinity]) run.g.update(dt, input([], [HANG_KEY]));
  assert.deepEqual(run.state(), final);
  assert.equal(run.h.sounds.length, sounds);
  const tapped = restOn(1),
    ready = tapped.state();
  assert.equal(ready.canHang, true);
  for (const x of [20, ready.player.x + 7, 460])
    tapped.step(input([], [], { x, y: ready.player.y - ready.camera, down: true, clicked: true }));
  assert.equal(tapped.state().hangs, 0, 'the hook has a key and a button, no canvas tap');
  assert.equal(tapped.state().canHang, true);
  const live = restOn(1),
    before = structuredClone(live.state());
  for (const dt of [0, -1, NaN, Infinity]) live.g.update(dt, input([], [HANG_KEY]));
  assert.deepEqual(live.state(), before);
});
