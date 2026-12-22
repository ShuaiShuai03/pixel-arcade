import { clamp } from '../shared/utils.js';
import { TONE } from './gravity-courier-look.js';

const FLOOR = 276,
  CEILING = 52,
  SPAN = FLOOR - CEILING;
const LIFE = { confetti: 1.6, ink: 0.6, crack: 0.55, dent: 0.4, puff: 0.35, whoosh: 0.35 };
const CONFETTI = [TONE.paper, TONE.wax, TONE.brassLight, TONE.sage, TONE.sky];
const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const wrap = (v, span) => ((v % span) + span) % span;
const dot = (ctx, x, y, w = 2, h = 2) => ctx.fillRect(Math.round(x), Math.round(y), w, h);

export function drawMotes(ctx, s, zones) {
  for (const z of zones) {
    const width = z.to - z.from,
      count = Math.max(2, Math.floor(width / 26));
    for (let n = 0; n < count; n++) {
      const seed = z.from * 3 + n * 17,
        base = hash(seed) * SPAN;
      if (z.g === 0) {
        ctx.fillStyle = TONE.glassDark;
        dot(
          ctx,
          z.from + 6 + wrap(hash(seed + 5) * width + s.time * 5, Math.max(1, width - 12)),
          CEILING + 14 + ((base * 0.86) % (SPAN - 28)),
        );
        continue;
      }
      const rate = (16 + 26 * hash(seed + 9)) * (z.g / 180),
        y = CEILING + 2 + wrap(base + s.fx.drift * rate, SPAN - 6),
        x = z.from + 4 + hash(seed + 3) * Math.max(1, width - 8);
      ctx.fillStyle = n % 3 ? TONE.dust : TONE.paperShade;
      dot(ctx, x, y, n % 3 ? 1 : 2, z.g >= 200 ? 4 : z.g < 120 ? 2 : 3);
    }
  }
}
export function drawTubes(ctx, s) {
  for (const [y, dir] of [
    [60, 1],
    [268, -1],
  ]) {
    ctx.fillStyle = TONE.brassDark;
    ctx.fillRect(30, y - 1, 420, 5);
    ctx.fillStyle = TONE.brass;
    ctx.fillRect(30, y - 1, 420, 1);
    ctx.fillStyle = TONE.shadow;
    ctx.fillRect(30, y + 1, 420, 1);
    const capsule = 30 + wrap(dir * s.time * 64 + (dir > 0 ? 0 : 210), 408);
    ctx.fillStyle = TONE.paper;
    ctx.fillRect(Math.round(capsule), y, 10, 3);
    ctx.fillStyle = TONE.wax;
    ctx.fillRect(Math.round(capsule) + (dir > 0 ? 8 : 0), y, 2, 3);
    for (let x = 44; x < 450; x += 52) {
      ctx.fillStyle = TONE.frame;
      ctx.fillRect(x, y - 2, 5, 7);
      ctx.fillStyle = TONE.brassLight;
      ctx.fillRect(x + 1, y - 2, 2, 7);
    }
  }
}
export function shakeOf(s) {
  const dent = s.fx.events.findLast((e) => e.kind === 'dent'),
    age = dent ? s.time - dent.time : 1;
  if (age < 0 || age >= 0.18) return { x: 0, y: 0 };
  const fade = 1 - age / 0.18;
  return {
    x: Math.round(Math.sin(age * 95) * 2 * fade),
    y: Math.round(Math.cos(age * 70) * 2 * fade),
  };
}
function burst(ctx, e, age) {
  const side = e.side ?? 1,
    count = e.kind === 'confetti' ? 28 : 9;
  for (let i = 0; i < count; i++) {
    const seed = i * 7.3 + e.x,
      launch =
        (e.kind === 'confetti' ? 70 : 30) + hash(seed + 1) * (e.kind === 'confetti' ? 120 : 40),
      spread = (hash(seed + 2) - 0.5) * (e.kind === 'confetti' ? 170 : 70),
      x = e.x + spread * age + Math.sin(age * 9 + i) * 3,
      y = e.y - side * (launch * age - 85 * age * age);
    ctx.fillStyle = e.kind === 'confetti' ? CONFETTI[i % CONFETTI.length] : TONE.ink;
    dot(
      ctx,
      clamp(x, 26, 452),
      clamp(y, CEILING + 2, FLOOR - 4),
      Math.floor(age * 8 + i) % 2 ? 3 : 2,
      2,
    );
  }
}
function shards(ctx, e, age) {
  const colors =
    e.kind === 'crack' ? [TONE.wax, TONE.waxLight, TONE.waxDark] : [TONE.kraft, TONE.paper];
  for (let i = 0; i < 8; i++) {
    const angle = hash(i * 3.7 + e.time) * Math.PI * 2,
      reach = (26 + hash(i + 11) * 44) * age;
    ctx.fillStyle = colors[i % colors.length];
    dot(ctx, e.x + Math.cos(angle) * reach, e.y + Math.sin(angle) * reach + 30 * age * age);
  }
  if (e.kind === 'crack' && age < 0.2) {
    ctx.fillStyle = TONE.waxLight;
    ctx.fillRect(Math.round(e.x) - 9, Math.round(e.y) - 1, 18, 1);
    ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 9, 1, 18);
  }
}
function puff(ctx, e, age) {
  ctx.fillStyle = TONE.paperShade;
  for (let i = 0; i < 6; i++) {
    const along = (i < 3 ? -1 : 1) * (5 + (i % 3) * 4 + 34 * age),
      lift = (2 + (i % 3) * 2) * age * 8;
    if (e.ny) dot(ctx, e.x + along, e.y - e.ny * (12 - lift) - 1);
    else dot(ctx, e.x - e.nx * (10 - lift) - 1, e.y + along * 0.7);
  }
}
function whoosh(ctx, e, age) {
  const travel = (age / LIFE.whoosh) * (SPAN - 16),
    y = e.dir > 0 ? CEILING + travel : FLOOR - 16 - travel;
  ctx.fillStyle = TONE.shine;
  ctx.fillRect(18, Math.round(y), 4, 16);
  ctx.fillRect(458, Math.round(y), 4, 16);
  ctx.fillStyle = TONE.brassLight;
  ctx.fillRect(18, Math.round(y - e.dir * 10), 4, 6);
  ctx.fillRect(458, Math.round(y - e.dir * 10), 4, 6);
}
const PAINTERS = { confetti: burst, ink: burst, crack: shards, dent: shards, puff, whoosh };
export function drawEvents(ctx, s) {
  for (const e of s.fx.events) {
    const age = s.time - e.time;
    if (age >= 0 && age < LIFE[e.kind]) PAINTERS[e.kind](ctx, e, age);
  }
}
