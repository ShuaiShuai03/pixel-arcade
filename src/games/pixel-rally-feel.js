// Pixel Rally race feel: slipstream, clean-pass combos, medal pace, and the code-drawn
// feedback (pace ghost, sparks, popups, speed lines, shake) that rides on top of the drive.
import { drawPixelText as text } from '../shared/utils.js';

// Medal times for the 3.2 km route. Gold is a clean, committed drive; bronze leaves room.
export const MEDALS = Object.freeze([
  Object.freeze({ id: 'gold', time: 90, bonus: 600, name: { en: 'GOLD', zh: '金牌' } }),
  Object.freeze({ id: 'silver', time: 98, bonus: 300, name: { en: 'SILVER', zh: '银牌' } }),
  Object.freeze({ id: 'bronze', time: 108, bonus: 150, name: { en: 'BRONZE', zh: '铜牌' } }),
]);
const MEDAL_COLORS = { gold: '#f3cf6b', silver: '#d3dde2', bronze: '#d79a6a' };
export const medalFor = (elapsed) => MEDALS.find((m) => elapsed <= m.time) ?? null;
/** Where a gold-pace run would be after `elapsed` seconds. */
export const goldPace = (elapsed, target) => (target * elapsed) / MEDALS[0].time;

// Slipstream: close behind a car in the same lane, aerodynamic drag falls by up to `cut`.
// Only drag changes, so the car simply gains top speed while tucked in.
export const SLIPSTREAM = Object.freeze({ near: 2.5, far: 16, lateral: 1.5, cut: 0.6 });
export function draftFactor(player, traffic) {
  let best = 0;
  for (const car of traffic) {
    const gap = car.z - player.z - (car.length + player.length) / 2;
    if (gap < 0 || gap > SLIPSTREAM.far) continue;
    if (Math.abs(car.x - player.x) > SLIPSTREAM.lateral) continue;
    // Full tow from `near` inward; closer still is the collision rules' business.
    best = Math.max(
      best,
      Math.min(1, 1 - (gap - SLIPSTREAM.near) / (SLIPSTREAM.far - SLIPSTREAM.near)),
    );
  }
  return best;
}

// Clean passes in quick succession chain a combo: the n-th pass in a chain pays n × 100,
// up to × 5. Any contact with traffic, damage or a trip onto the grass breaks the chain.
export const COMBO = Object.freeze({ window: 5, max: 5, base: 100 });
export function chainPass(s) {
  s.combo = s.comboClock > 0 ? Math.min(COMBO.max, s.combo + 1) : 1;
  s.comboClock = COMBO.window;
  s.bestCombo = Math.max(s.bestCombo, s.combo);
  const award = COMBO.base * s.combo;
  s.passBonus += award;
  return award;
}
export function breakCombo(s) {
  s.combo = 0;
  s.comboClock = 0;
}

const MAX_POPUPS = 5,
  MAX_SPARKS = 40;
export function popup(s, en, zh, color = '#f6e3a6') {
  s.popups.push({ en, zh, life: 1.1, color });
  if (s.popups.length > MAX_POPUPS) s.popups.shift();
}
/** A fixed fan of sparks in world space (metres), so feedback never uses the game's dice. */
export function sparks(s, x, z, side, count = 6) {
  for (let n = 0; n < count; n++) {
    const a = (n / Math.max(1, count - 1) - 0.5) * 2.4;
    s.sparks.push({
      x,
      z,
      vx: side * (3 + (n % 3)) + Math.sin(a) * 2,
      vz: Math.cos(a) * 4,
      life: 0.4,
    });
  }
  if (s.sparks.length > MAX_SPARKS) s.sparks.splice(0, s.sparks.length - MAX_SPARKS);
}
export function stepFeel(s, h) {
  s.shake = Math.max(0, s.shake - h);
  s.splitClock = Math.max(0, s.splitClock - h);
  if (s.comboClock > 0) {
    s.comboClock = Math.max(0, s.comboClock - h);
    if (s.comboClock === 0) s.combo = 0;
  }
  for (const p of s.sparks) {
    p.x += p.vx * h;
    p.z += p.vz * h;
    p.life -= h;
  }
  s.sparks = s.sparks.filter((p) => p.life > 0);
  for (const p of s.popups) p.life -= h;
  s.popups = s.popups.filter((p) => p.life > 0);
}

/** World-space feedback drawn on the road: the gold pace ghost, sparks and speed lines. */
export function drawWorldFeel(ctx, s, project) {
  const ghostZ = goldPace(s.elapsed, s.target);
  if (s.elapsed > 0 && ghostZ < s.target) {
    const at = project(ghostZ);
    if (at.y > 34 && at.y < 286) {
      ctx.strokeStyle = '#f3cf6b';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(at.x) - 16, Math.round(at.y) - 18, 32, 36);
      ctx.fillStyle = '#f3cf6b40';
      ctx.fillRect(Math.round(at.x) - 15, Math.round(at.y) - 17, 30, 34);
    }
  }
  for (const p of s.sparks) {
    const at = project(p.z, p.x);
    ctx.fillStyle = p.life > 0.2 ? '#ffe7a6' : '#e88a5a';
    ctx.fillRect(Math.round(at.x), Math.round(at.y), 2, 2);
  }
  if (s.speed > 34 || s.draft > 0.2) {
    // Streaks along the screen edges grow with speed; tucked in, they turn blue.
    const n = Math.min(8, Math.floor((s.speed - 28) / 2) + (s.draft > 0.2 ? 3 : 0));
    ctx.fillStyle = s.draft > 0.2 ? '#9fd8ff80' : '#e8e4c955';
    for (let i = 0; i < n; i++) {
      const y = 40 + ((i * 53 + Math.floor(s.elapsed * 90) * 7) % 240);
      ctx.fillRect(i % 2 ? 466 : 6, y, 2, 14);
    }
  }
}

/** HUD overlays: combo, slipstream, medal split and popups, in both languages. */
export function drawHudFeel(ctx, s, env) {
  if (s.combo >= 2)
    text(
      ctx,
      env.t(`COMBO ×${s.combo}`, `连击 ×${s.combo}`),
      10,
      276,
      s.combo >= COMBO.max ? '#ffe08a' : '#bfebd4',
      10,
    );
  if (s.draft > 0.2) text(ctx, env.t('SLIPSTREAM', '尾流'), 470, 276, '#9fd8ff', 10, 'right');
  if (s.splitClock > 0 && s.splitDelta !== null) {
    const ahead = s.splitDelta <= 0,
      delta = `${ahead ? '-' : '+'}${Math.abs(s.splitDelta).toFixed(1)}s`;
    text(
      ctx,
      env.t(`GOLD PACE ${delta}`, `金牌配速 ${delta}`),
      240,
      64,
      ahead ? '#f3cf6b' : '#c7cfd3',
      10,
      'center',
    );
  }
  s.popups.forEach((p, i) =>
    text(
      ctx,
      env.t(p.en, p.zh),
      240,
      84 + i * 13,
      p.life > 0.3 ? p.color : '#8c9a9a',
      10,
      'center',
    ),
  );
}
export const medalColor = (medal) => (medal ? MEDAL_COLORS[medal.id] : '#c7cfd3');
