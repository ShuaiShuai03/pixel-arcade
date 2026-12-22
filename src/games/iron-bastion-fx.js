const MAX_TRACKS = 96;
const MAX_DUST = 72;
const MAX_RAISED = 12;
const TRACK_SPACING = 5;
const TRACK_MIN_SPEED = 6;
const DUST_DRAG = 3.2;
const MAX_SHAKE = 0.4;
export const TRACK_LIFE = 7;
export const DUST_LIFE = 0.7;
export const RAISE_TIME = 0.45;
export const REFUSAL_TIME = 0.5;

const store = new WeakMap();

export function fxOf(s) {
  let fx = store.get(s);
  if (!fx) {
    fx = { tracks: [], last: new Map(), dust: [], raised: [], shake: 0, refusal: null };
    store.set(s, fx);
  }
  return fx;
}

export function clearFieldFx(s) {
  const fx = fxOf(s);
  fx.tracks = [];
  fx.last = new Map();
  fx.dust = [];
  fx.raised = [];
  fx.shake = 0;
  fx.refusal = null;
}

export function jolt(s, seconds) {
  const fx = fxOf(s);
  fx.shake = Math.min(MAX_SHAKE, Math.max(fx.shake, seconds));
}

export function dustBurst(s, x, y, count, speed = 46) {
  const fx = fxOf(s);
  for (let n = 0; n < count; n++) {
    const angle = (n / count) * Math.PI * 2 + x * 0.37 + y * 0.11,
      pace = speed * (0.45 + 0.55 * ((n * 7) % 5) * 0.25);
    fx.dust.push({
      x,
      y,
      vx: Math.cos(angle) * pace,
      vy: Math.sin(angle) * pace - 12,
      life: DUST_LIFE * (0.6 + 0.4 * ((n * 3) % 4) * 0.33),
    });
  }
  if (fx.dust.length > MAX_DUST) fx.dust.splice(0, fx.dust.length - MAX_DUST);
}

export function markRaised(s, tile) {
  const fx = fxOf(s);
  fx.raised.push({ id: tile.id, at: s.time });
  if (fx.raised.length > MAX_RAISED) fx.raised.splice(0, fx.raised.length - MAX_RAISED);
}

export function raisedAge(s, tile) {
  const mark = fxOf(s).raised.find((r) => r.id === tile.id);
  return mark ? s.time - mark.at : Infinity;
}

export function markRefusal(s, site) {
  fxOf(s).refusal = site
    ? { x: site.x, y: site.y, w: site.w, h: site.h, time: REFUSAL_TIME }
    : null;
}

function layTracks(s, fx) {
  const tanks = [s.player, ...s.enemies];
  for (const a of tanks) {
    const last = fx.last.get(a.id);
    if (!last) {
      fx.last.set(a.id, { x: a.x, y: a.y });
      continue;
    }
    if (Math.hypot(a.x - last.x, a.y - last.y) < TRACK_SPACING) continue;
    last.x = a.x;
    last.y = a.y;
    if (Math.hypot(a.vx, a.vy) < TRACK_MIN_SPEED) continue;
    fx.tracks.push({ x: a.x, y: a.y, angle: a.angle, at: s.time });
  }
  if (fx.tracks.length > MAX_TRACKS) fx.tracks.splice(0, fx.tracks.length - MAX_TRACKS);
  if (fx.last.size > tanks.length + 8) {
    const alive = new Set(tanks.map((a) => a.id));
    for (const id of fx.last.keys()) if (!alive.has(id)) fx.last.delete(id);
  }
}

export function stepFx(s, h) {
  const fx = fxOf(s);
  fx.shake = Math.max(0, fx.shake - h);
  if (fx.refusal && (fx.refusal.time -= h) <= 0) fx.refusal = null;
  if (fx.dust.length) {
    const keep = 1 - DUST_DRAG * h;
    fx.dust = fx.dust.filter((d) => (d.life -= h) > 0);
    for (const d of fx.dust) {
      d.x += d.vx * h;
      d.y += d.vy * h;
      d.vx *= keep;
      d.vy *= keep;
    }
  }
  while (fx.tracks.length && s.time - fx.tracks[0].at > TRACK_LIFE) fx.tracks.shift();
  layTracks(s, fx);
}

export function shakeOffset(s) {
  const fx = fxOf(s);
  if (s.phase !== 'playing' || fx.shake <= 0) return { x: 0, y: 0 };
  const reach = Math.min(2, fx.shake * 9);
  return {
    x: Math.round(Math.sin(s.time * 83) * reach),
    y: Math.round(Math.cos(s.time * 67) * reach),
  };
}
