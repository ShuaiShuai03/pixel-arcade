import { input, seeded } from './harness.js';
import { castShadow } from '../src/games/shadow-stage-world.js';
import { reflections } from '../src/games/kaleido-heart.js';
import { gateCentre, LIMITS } from '../src/games/carrier-wave.js';
import { createRival } from '../src/games/tautline.js';
import { TOWER } from '../src/games/beacon-bay.js';
import { arc } from '../src/games/last-daylight.js';

const TAU = Math.PI * 2;
export function playStage(stage, bot, limit = 240, dt = 1 / 60) {
  let time = 0;
  stage.update(0, input());
  while (!stage.outcome && time < limit) {
    stage.update(dt, bot(stage.snapshot(), dt));
    time += dt;
  }
  return { outcome: stage.outcome, time, state: stage.snapshot(), score: stage.score };
}
const arrows = (dx, dy, extra = []) => {
  const keys = [...extra];
  if (dx > 0.35) keys.push('ArrowRight');
  if (dx < -0.35) keys.push('ArrowLeft');
  if (dy > 0.35) keys.push('ArrowDown');
  if (dy < -0.35) keys.push('ArrowUp');
  return keys;
};
const nearest = (list, from) =>
  list.reduce(
    (best, item) => {
      const d = Math.hypot(item.x - from.x, item.y - from.y);
      return d < best.d ? { d, item } : best;
    },
    { d: Infinity, item: null },
  );

export function flockBot() {
  return (s) => {
    const danger = s.hawks.some((h) => h.state === 'dive' || (h.state === 'warn' && h.wait < 0.45));
    const goal = nearest(s.swarms, s.flock).item ?? s.flock,
      dx = goal.x - s.flock.x,
      dy = goal.y - s.flock.y,
      d = Math.hypot(dx, dy) || 1,
      wobble = d < 14 ? 0 : 1;
    return input(arrows((dx / d) * wobble, (dy / d) * wobble, danger ? ['Space'] : []));
  };
}
export function kaleidoBot() {
  const choices = Array.from({ length: 9 }, (_, i) =>
    i === 8 ? [0, 0] : [Math.round(Math.cos((i * TAU) / 8)), Math.round(Math.sin((i * TAU) / 8))],
  );
  let wait = 0,
    last = input();
  return (s, dt) => {
    wait -= dt;
    if (wait > 0) return last;
    wait = 0.05;
    let best = null;
    for (const [dx, dy] of choices)
      for (const fold of [false, true]) {
        let cost = fold ? 6 : 0;
        const n = Math.hypot(dx, dy) || 1;
        for (let t = 0.08; t <= 0.75; t += 0.08) {
          const move = Math.min(t, 0.4) * 138,
            x = s.x + (dx / n) * move,
            y = s.y + (dy / n) * move,
            all = fold ? [{ x, y }] : reflections(x, y, s.mirrors);
          for (const shard of s.shards) {
            const travel = Math.max(0, t - Math.max(0, shard.wait)) * shard.speed,
              sx = shard.x + shard.dx * travel,
              sy = shard.y + shard.dy * travel;
            for (const b of all) {
              const d = Math.hypot(b.x - sx, b.y - sy);
              if (d < shard.size + 11) cost += 120 / (0.4 + t);
            }
          }
        }
        const ex = s.x + (dx / n) * 28,
          ey = s.y + (dy / n) * 28,
          ends = reflections(ex, ey, s.mirrors);
        let reach = Infinity;
        for (const p of s.petals)
          for (const b of ends) reach = Math.min(reach, Math.hypot(b.x - p.x, b.y - p.y));
        cost += Math.min(reach, 200) * 0.6;
        if (Math.hypot(ex, ey) > 138) cost += 20;
        if (!best || cost < best.cost) best = { cost, dx, dy, fold };
      }
    last = input(arrows(best.dx, best.dy, best.fold ? ['Space'] : []));
    return last;
  };
}
export function waveBot() {
  let wait = 0,
    held = [];
  const clamp = (v, [a, b]) => Math.max(a, Math.min(b, v));
  return (s, dt) => {
    wait -= dt;
    if (wait > 0) return input(held);
    wait = 0.05;
    const ahead = s.gates.filter((g) => g.x + g.length > s.travelled + 2).slice(0, 2);
    let best = null;
    for (const da of [-1, 0, 1])
      for (const df of [-1, 0, 1])
        for (const hold of da || df ? [0.1, 0.35, 0.8, 1.6] : [0])
          for (const flip of s.cooldown <= 0 ? [1, -1] : [1]) {
            let cost = flip < 0 ? 0.35 : 0;
            ahead.forEach((g, order) => {
              const stops = g.length > 20 ? [0, 0.25, 0.5, 0.75, 1] : [0.5];
              let worst = 0;
              for (const f of stops) {
                const at = g.x + g.length * f,
                  t = Math.max(0, (at - s.travelled) / s.speed),
                  h = Math.min(hold, t),
                  amp = clamp(s.amp + da * LIMITS.ampRate * h, LIMITS.amp),
                  end = clamp(s.freq + df * LIMITS.freqRate * h, LIMITS.freq),
                  phase = s.phase + TAU * (((s.freq + end) / 2) * h + end * (t - h)),
                  y = 160 + s.sign * flip * amp * Math.sin(phase);
                worst = Math.max(worst, Math.abs(y - gateCentre(g, at, s.speed)) / g.gap);
              }
              cost += worst ** 2 * (order ? 0.35 : 1.6) + (worst > 0.85 ? (order ? 0.6 : 4) : 0);
            });
            if (!best || cost < best.cost) best = { cost, da, df, flip };
          }
    held = [];
    if (best.da) held.push(best.da > 0 ? 'ArrowUp' : 'ArrowDown');
    if (best.df) held.push(best.df > 0 ? 'ArrowRight' : 'ArrowLeft');
    return input(held, best.flip < 0 ? ['Space'] : []);
  };
}
export function stringBot(skill = 1.05, seed = 5) {
  const think = createRival(skill, seeded(seed));
  return (s, dt) => {
    const c = think(dt, s.view);
    return input([...(c.up ? ['KeyW'] : []), ...(c.down ? ['KeyS'] : [])]);
  };
}
export function keeperBot() {
  const gap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  return (s) => {
    let best = null;
    const consider = (x, y, urgency) => {
      if (!best || urgency < best.urgency) best = { x, y, urgency };
    };
    for (const ship of s.ships)
      for (const r of s.rocks) {
        const dx = r.x - ship.x,
          dy = r.y - ship.y,
          d = Math.hypot(dx, dy),
          off = Math.abs(gap(Math.atan2(dy, dx), ship.heading));
        if (off > 1.1 || d > 190) continue;
        const arrival = (d - r.r) / ship.speed,
          left = r.glow * s.glowTime;
        if (left > Math.min(arrival + 0.6, s.glowTime * 0.55)) continue;
        consider(r.x, r.y, arrival + left * 0.8 + off * 2);
      }
    for (const p of s.phantoms) {
      const d = nearest(s.ships, p).d;
      if (d < 90) consider(p.x, p.y, Math.max(0.5, d / 30 - 0.5));
    }
    if (!best) return input();
    const turn = gap(Math.atan2(best.y - TOWER.y, best.x - TOWER.x), s.angle),
      far = Math.hypot(best.x - TOWER.x, best.y - TOWER.y) > 140,
      keys = far ? ['Space'] : [];
    if (turn > 0.05) keys.push('ArrowRight');
    if (turn < -0.05) keys.push('ArrowLeft');
    return input(keys);
  };
}
export function glassBot() {
  let spot = 5,
    until = 0,
    clock = 0;
  return (s, dt) => {
    clock += dt;
    const gap = (i) => s.target[i] - s.glass[i];
    if (clock > until) {
      let worst = 0;
      for (let i = 0; i < s.glass.length; i++) {
        let sum = 0;
        for (let k = -1; k <= 1; k++)
          sum += Math.abs(gap(Math.max(0, Math.min(s.glass.length - 1, i + k))));
        sum -= Math.abs(i - s.flame) * 0.25;
        if (sum > worst) {
          worst = sum;
          spot = i;
        }
      }
      until = clock + 1.1;
    }
    const keys = [],
      off = spot - s.flame;
    if (off > 0.6) keys.push('ArrowRight');
    if (off < -0.6) keys.push('ArrowLeft');
    let gain = 0;
    for (let i = 0; i < s.glass.length; i++)
      if (s.heat[i] > 0.38) gain += Math.max(-14, Math.min(14, gap(i))) * (s.heat[i] - 0.3);
    if (gain > 0.7) keys.push('Space');
    if (Math.abs(off) < 2.5 && gap(Math.round(s.flame)) < -1.2) keys.push('ArrowDown');
    return input(
      keys,
      s.match > Math.max(s.pass + 0.02, 0.86) || (s.match > s.pass && s.time > s.limit - 6)
        ? ['Enter']
        : [],
    );
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function sunBot() {
  return (s) => {
    const open = s.lamps.filter((l) => !l.lit),
      lit = s.lamps.filter((l) => l.lit),
      near = (list) => list.reduce((a, b) => (arc(a, s.here) < arc(b, s.here) ? a : b)).p;
    let goal = null,
      best = Infinity;
    if (s.warmth < 42 && s.dark && !s.sheltered)
      goal = lit.length && arc(near(lit), s.here) < 0.9 ? near(lit) : s.sun;
    else if (s.warmth < 88 && (!s.dark || s.sheltered) && s.carried > 1) goal = null;
    else if (s.carried > 0 && open.length) {
      const wanted = s.drops.length && s.carried < 2 && open[0].need > 1 ? s.drops : null;
      goal = wanted ? near(wanted) : near(open);
    } else if (s.drops.length)
      for (const d of s.drops) {
        const cost = arc(d.p, s.here) - dot(d.p, s.sun) * 0.6;
        if (cost < best) {
          best = cost;
          goal = d.p;
        }
      }
    const threat = s.shades.some((q) => q.fade > 0.4 && arc(q.p, s.here) < 0.24),
      burst = s.carried > 0 && ((threat && s.dark) || (s.warmth < 18 && s.dark));
    if (!goal) return input([], burst ? ['Space'] : []);
    let x = dot(goal, s.right),
      y = -dot(goal, s.up);
    for (const q of s.shades) {
      const d = arc(q.p, s.here);
      if (q.fade > 0.3 && d < 0.4) {
        x -= (dot(q.p, s.right) / d) * 0.5;
        y += (dot(q.p, s.up) / d) * 0.5;
      }
    }
    const l = Math.hypot(x, y) || 1;
    return input(arrows(x / l, y / l), burst ? ['Space'] : []);
  };
}
export { castShadow };
