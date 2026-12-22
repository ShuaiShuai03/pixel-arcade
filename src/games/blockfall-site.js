import { WELL } from './blockfall-fx.js';

export const INK = Object.freeze({
  plate: '#190f1fcc',
  plateEdge: '#7a4d55',
  pit: '#120a16e4',
  grid: '#4a304466',
  black: '#1a1118',
  hazard: '#f2c230',
  steel: '#e9b530',
  steelDark: '#a8761a',
  cream: '#f6e7c4',
  amber: '#ffcf52',
  rust: '#ff8f6b',
  muted: '#d3b49c',
  label: '#f0a468',
  good: '#b9e89c',
});
const SKY = Object.freeze([
  [0, '#241a3d'],
  [24, '#3a2152'],
  [54, '#5c2a5e'],
  [90, '#8c385d'],
  [128, '#bf4d50'],
  [168, '#e37642'],
  [210, '#f3a54a'],
  [252, '#fbd27a'],
]);
const HORIZON = 312,
  FAR = Object.freeze([46, 72, 54, 90, 62, 42, 78, 58, 96, 50, 68, 84, 52, 74]),
  NEAR = Object.freeze([34, 56, 40, 66, 46, 60, 36, 72, 44, 58]),
  SUN = Object.freeze({ x: 84, y: 296, r: 30 }),
  CLOUDS = Object.freeze([
    [30, 40, 70, 7],
    [210, 76, 96, 5],
    [380, 112, 60, 6],
  ]);

function sun(ctx) {
  for (let dy = -SUN.r; dy < SUN.r; dy += 2) {
    if (dy > 2 && Math.floor(dy / 2) % 4 === 3) continue;
    const half = Math.floor(Math.sqrt(SUN.r * SUN.r - dy * dy));
    ctx.fillStyle = dy < -12 ? '#fff3c2' : dy < 6 ? '#ffe08a' : '#ffbe5c';
    ctx.fillRect(SUN.x - half, SUN.y + dy, half * 2, 2);
  }
}
function clouds(ctx, time) {
  CLOUDS.forEach(([x, y, w, speed], n) => {
    const at = ((x + time * speed) % (480 + w)) - w;
    ctx.fillStyle = n % 2 ? '#f6a36088' : '#e0688088';
    ctx.fillRect(Math.round(at), y, w, 3);
    ctx.fillRect(Math.round(at) + 10, y - 3, w - 26, 3);
    ctx.fillRect(Math.round(at) + 18, y + 3, w - 30, 2);
  });
}
function scaffold(ctx, x, top, w) {
  for (let px = x; px <= x + w - 2; px += 9) ctx.fillRect(px, top, 2, HORIZON - top);
  for (let py = top; py < HORIZON; py += 11) ctx.fillRect(x, py, w, 2);
}
function skyline(ctx, level, time) {
  ctx.fillStyle = '#6f3159';
  FAR.forEach((h, n) => ctx.fillRect(n * 36 - 8, HORIZON - h, 29, h));
  const lit = Math.floor(level / 5);
  NEAR.forEach((h, n) => {
    const x = n * 50 + 3,
      top = HORIZON - h;
    ctx.fillStyle = '#2a1526';
    if (n % 3 === 1) {
      scaffold(ctx, x, top, 38);
      if (Math.floor(time * 6 + n) % 9 === 0) {
        ctx.fillStyle = '#fff6c8';
        ctx.fillRect(x + 18, top + 9, 2, 2);
      }
      return;
    }
    ctx.fillRect(x, top, 38, h);
    for (let column = 0; column < 4; column++)
      for (let row = 0; row * 11 + 12 < h; row++) {
        ctx.fillStyle = row < lit ? '#ffd772' : '#4a2a40';
        ctx.fillRect(x + 4 + column * 9, top + 5 + row * 11, 4, 6);
      }
  });
}
export function drawSky(ctx, level, time) {
  SKY.forEach(([y, color], n) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, 480, (SKY[n + 1]?.[0] ?? HORIZON) - y);
    if (!n) return;
    ctx.fillRect(0, y - 5, 480, 1);
    ctx.fillRect(0, y - 2, 480, 1);
    ctx.fillStyle = SKY[n - 1][1];
    ctx.fillRect(0, y + 2, 480, 1);
  });
  clouds(ctx, time);
  sun(ctx);
  skyline(ctx, level, time);
  ctx.fillStyle = '#1d1118';
  ctx.fillRect(0, HORIZON, 480, 320 - HORIZON);
  ctx.fillStyle = '#3a222a';
  for (let x = 0; x < 480; x += 16) ctx.fillRect(x + 3, HORIZON + 3, 7, 1);
}
export function drawPlate(ctx, x, y, w, h) {
  ctx.fillStyle = INK.plate;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = INK.plateEdge;
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = INK.black;
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = INK.hazard;
  for (let px = x; px < x + w - 5; px += 12) {
    ctx.fillRect(px, y, 6, 1);
    ctx.fillRect(px + 1, y + 1, 6, 1);
    ctx.fillRect(px + 2, y + 2, 6, 1);
  }
}
export function drawHazardFrame(ctx, x, y, w, h) {
  ctx.fillStyle = INK.black;
  ctx.fillRect(x, y, w, 4);
  ctx.fillRect(x, y + h - 4, w, 4);
  ctx.fillRect(x, y, 4, h);
  ctx.fillRect(x + w - 4, y, 4, h);
  ctx.fillStyle = INK.hazard;
  for (let px = x; px < x + w - 7; px += 12)
    for (const py of [y, y + h - 4]) {
      ctx.fillRect(px, py, 6, 2);
      ctx.fillRect(px + 2, py + 2, 6, 2);
    }
  for (let py = y + 6; py < y + h - 10; py += 12)
    for (const px of [x, x + w - 4]) {
      ctx.fillRect(px, py, 2, 6);
      ctx.fillRect(px + 2, py + 2, 2, 6);
    }
}
export function drawCrane(ctx, time) {
  ctx.fillStyle = INK.steelDark;
  ctx.fillRect(314, 12, 2, 308);
  ctx.fillRect(321, 12, 2, 308);
  ctx.fillStyle = INK.steel;
  for (let y = 22; y < 320; y += 8) {
    ctx.fillRect(316, y, 5, 1);
    ctx.fillRect(Math.floor(y / 8) % 2 ? 316 : 319, y + 3, 2, 2);
  }
  ctx.fillStyle = INK.steelDark;
  ctx.fillRect(150, 4, 2, 8);
  ctx.fillRect(152, 10, 176, 2);
  ctx.fillRect(326, 7, 30, 3);
  ctx.fillRect(317, 0, 3, 4);
  ctx.fillStyle = INK.steel;
  ctx.fillRect(152, 4, 176, 2);
  for (let x = 154; x < 326; x += 6) ctx.fillRect(x, Math.floor(x / 6) % 2 ? 6 : 8, 2, 2);
  ctx.fillRect(310, 12, 16, 8);
  ctx.fillStyle = '#fff0b8';
  ctx.fillRect(312, 14, 6, 3);
  ctx.fillStyle = '#3a2836';
  ctx.fillRect(342, 6, 14, 9);
  ctx.fillStyle = '#6a5064';
  ctx.fillRect(342, 6, 14, 2);
  if (Math.floor(time * 1.6) % 2 === 0) {
    ctx.fillStyle = '#ff5a48';
    ctx.fillRect(317, 0, 3, 2);
  }
}
export function drawCable(ctx, x, hookY, reeling) {
  const tx = Math.max(WELL.x + 3, Math.min(WELL.x + 10 * WELL.cell - 4, Math.round(x))),
    bottom = Math.max(16, Math.round(hookY));
  ctx.fillStyle = '#3a2836';
  ctx.fillRect(tx - 5, 12, 11, 3);
  ctx.fillStyle = INK.steel;
  ctx.fillRect(tx - 4, 11, 2, 1);
  ctx.fillRect(tx + 3, 11, 2, 1);
  ctx.fillStyle = reeling ? INK.amber : '#f0e2c0';
  ctx.fillRect(tx, 15, 1, bottom - 15);
  if (reeling) ctx.fillRect(tx + 1, 15, 1, bottom - 15);
  ctx.fillStyle = INK.black;
  ctx.fillRect(tx - 4, bottom - 2, 9, 5);
  ctx.fillStyle = INK.steel;
  ctx.fillRect(tx - 3, bottom - 1, 7, 3);
  ctx.fillStyle = INK.steelDark;
  ctx.fillRect(tx - 1, bottom, 3, 1);
  ctx.fillRect(tx - 3, bottom + 2, 1, 2);
  ctx.fillRect(tx + 3, bottom + 2, 1, 2);
}
