import { background } from '../shared/utils.js';
import { WIDTH, HEIGHT, wrap } from './meteor-drift-math.js';

export const BELT = Object.freeze({
  void: '#0b1116',
  panel: '#0a1218',
  rule: '#6b4030',
  steel: '#bcd6df',
  amber: '#f2a54a',
  rust: '#b9552e',
  warn: '#ff7a5c',
  dim: '#5f7482',
});
const HAZE = Object.freeze([
  [78, 26, '#0e171d'],
  [104, 40, '#111d25'],
  [144, 44, '#14232d'],
  [188, 36, '#111d25'],
  [224, 24, '#0e171d'],
]);
const CLAIM = Object.freeze({ left: 18, right: 461, top: 60, bottom: 242 });
const SILHOUETTE = '#152129';
const EDGE = '#1e313d';
const OXIDE = '#4b2d24';
const WINDOWS = Object.freeze([
  [340, 284],
  [348, 290],
  [360, 284],
  [372, 292],
  [382, 286],
  [349, 262],
]);

function drawHaze(ctx) {
  for (const [y, h, color] of HAZE) {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, WIDTH, h);
    for (let x = (y * 5) % 12; x < WIDTH; x += 12) ctx.fillRect(x, y - 2, 6, 2);
  }
}
function drawStars(ctx, time) {
  for (let i = 0; i < 64; i++) {
    const bright = i % 9 === 0;
    if (bright && Math.floor(time * 2 + i) % 7 === 0) continue;
    ctx.fillStyle = bright ? '#a9c3d0' : '#33485a';
    ctx.fillRect((i * 127) % WIDTH, (i * 61 + 13) % HEIGHT, bright ? 2 : 1, 1);
  }
}
function drawDust(ctx, time) {
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = i % 3 ? '#4f3228' : '#8a5236';
    ctx.fillRect(
      Math.floor(wrap(((i * 173) % WIDTH) - time * (4 + (i % 5) * 3), WIDTH)),
      62 + ((i * 97) % 196),
      2,
      i % 4 ? 1 : 2,
    );
  }
}
function drawRefinery(ctx, time) {
  ctx.fillStyle = SILHOUETTE;
  ctx.fillRect(318, 300, 162, 20);
  ctx.fillRect(336, 280, 56, 20);
  ctx.fillRect(346, 252, 12, 28);
  ctx.fillRect(343, 248, 18, 4);
  ctx.fillRect(351, 232, 2, 16);
  ctx.fillRect(372, 262, 8, 18);
  ctx.fillRect(384, 268, 6, 12);
  ctx.fillRect(456, 250, 4, 50);
  ctx.fillRect(418, 250, 42, 3);
  ctx.fillRect(424, 253, 1, 14);
  ctx.fillRect(422, 267, 5, 4);
  for (let y = -16; y < 16; y += 4)
    for (let x = -16; x < 16; x += 4)
      if ((x + 2) ** 2 + (y + 2) ** 2 < 16 * 16) ctx.fillRect(424 + x, 286 + y, 4, 4);
  for (let i = 0; i < 5; i++) ctx.fillRect(392 + i * 4, 281 + i * 3, 5, 3);
  ctx.fillStyle = EDGE;
  ctx.fillRect(336, 280, 2, 20);
  ctx.fillRect(346, 252, 2, 28);
  ctx.fillRect(372, 262, 2, 18);
  ctx.fillRect(318, 300, 162, 2);
  ctx.fillRect(412, 276, 6, 3);
  ctx.fillStyle = OXIDE;
  ctx.fillRect(410, 286, 28, 3);
  ctx.fillRect(338, 296, 54, 2);
  ctx.fillRect(418, 253, 42, 1);
  WINDOWS.forEach(([x, y], i) => {
    ctx.fillStyle = Math.floor(time * 0.7 + i * 1.3) % 4 ? '#c9783c' : '#3b2a25';
    ctx.fillRect(x, y, 2, 2);
  });
  ctx.fillStyle = Math.floor(time * 6) % 3 ? '#d98a4a' : '#8a5236';
  ctx.fillRect(373, 259, 6, 3);
  ctx.fillStyle = Math.floor(time * 1.25) % 2 ? '#e0483a' : '#4a1d1c';
  ctx.fillRect(350, 229, 4, 3);
}
function drawClaim(ctx, time) {
  ctx.fillStyle = '#182832';
  for (let x = CLAIM.left + 12; x < CLAIM.right; x += 12) {
    ctx.fillRect(x, CLAIM.top + 2, 3, 1);
    ctx.fillRect(x, CLAIM.bottom + 2, 3, 1);
  }
  for (let y = CLAIM.top + 12; y < CLAIM.bottom; y += 12) {
    ctx.fillRect(CLAIM.left + 2, y, 1, 3);
    ctx.fillRect(CLAIM.right + 2, y, 1, 3);
  }
  const lit = Math.floor(time * 1.5) % 4;
  [
    [CLAIM.left, CLAIM.top],
    [CLAIM.right, CLAIM.top],
    [CLAIM.right, CLAIM.bottom],
    [CLAIM.left, CLAIM.bottom],
  ].forEach(([x, y], i) => {
    ctx.fillStyle = '#2a4656';
    ctx.fillRect(x, y, 5, 5);
    ctx.fillRect(x + 2, y - 3, 1, 11);
    ctx.fillRect(x - 3, y + 2, 11, 1);
    ctx.fillStyle = i === lit ? BELT.amber : '#5d3b26';
    ctx.fillRect(x + 1, y + 1, 3, 3);
  });
}
export function drawBelt(ctx, time) {
  background(ctx, BELT.void);
  drawHaze(ctx);
  drawStars(ctx, time);
  drawRefinery(ctx, time);
  drawClaim(ctx, time);
  drawDust(ctx, time);
}
