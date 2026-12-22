import { pixelSprite } from '../shared/utils.js';
import { LEAF, MOONLIGHT, NIGHT } from './memory-grove-art.js';

export const MOON = Object.freeze({ x: 374, y: 24, r: 13 });
const STARS = Object.freeze(
  Array.from({ length: 30 }, (_, n) =>
    Object.freeze({ x: (n * 97 + 31) % 480, y: (n * 53 + 7) % 58, beat: (n * 7) % 11 }),
  ),
);
const FAR_TREES = Object.freeze(Array.from({ length: 13 }, (_, n) => n * 40 - 12 + ((n * 17) % 9)));
const CANOPY = Object.freeze([
  [
    [0, 12, 96, 52],
    [78, 0, 104, 44],
    [160, -8, 84, 30],
    [250, -12, 96, 30],
    [324, -8, 56, 26],
    [432, -2, 60, 40],
    [476, 26, 44, 56],
  ],
  [
    [22, 26, 72, 34],
    [108, 10, 72, 30],
    [200, -4, 64, 22],
    [296, -4, 60, 22],
    [458, 16, 52, 32],
  ],
  [
    [8, 40, 40, 18],
    [64, 26, 44, 16],
    [136, 16, 36, 12],
    [444, 30, 36, 14],
  ],
]);
const FLIES = Object.freeze(
  Array.from({ length: 14 }, (_, n) =>
    Object.freeze({
      x: 20 + ((n * 149) % 440),
      y: 58 + ((n * 83) % 214),
      drift: 10 + ((n * 5) % 14),
      pace: 0.25 + ((n * 3) % 7) * 0.05,
    }),
  ),
);

function disc(ctx, cx, cy, r) {
  for (let dy = -r; dy < r; dy += 2) {
    const half = Math.round(Math.sqrt(r * r - (dy + 1) * (dy + 1)));
    ctx.fillRect(cx - half, cy + dy, half * 2, 2);
  }
}
function sky(ctx, night) {
  ctx.fillStyle = night.sky[0];
  ctx.fillRect(0, 0, 480, 320);
  ctx.fillStyle = night.sky[1];
  ctx.fillRect(0, 62, 480, 40);
  ctx.fillStyle = night.sky[2];
  ctx.fillRect(0, 102, 480, 48);
}
function stars(ctx, night, time) {
  ctx.fillStyle = night.star;
  for (const star of STARS) {
    const glow = Math.sin(time * 1.7 + star.beat);
    ctx.globalAlpha = 0.35 + 0.3 * (glow + 1);
    ctx.fillRect(star.x, star.y, glow > 0.6 ? 2 : 1, glow > 0.6 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
}
function moon(ctx, night, band, shine) {
  ctx.fillStyle = shine ? '#ffffff' : night.moon;
  disc(ctx, MOON.x, MOON.y, MOON.r);
  ctx.fillStyle = night.shade;
  ctx.fillRect(MOON.x + 3, MOON.y - 6, 4, 2);
  ctx.fillRect(MOON.x - 2, MOON.y + 4, 6, 2);
  ctx.fillRect(MOON.x + 5, MOON.y + 2, 2, 2);
  if (band < 2) {
    ctx.fillStyle = night.sky[0];
    disc(ctx, MOON.x - (band ? 15 : 8), MOON.y - (band ? 5 : 3), MOON.r);
  }
  ctx.fillStyle = night.moon;
  ctx.globalAlpha = shine ? 0.22 : 0.1;
  disc(ctx, MOON.x, MOON.y, MOON.r + 9);
  ctx.globalAlpha = shine ? 0.3 : 0.14;
  disc(ctx, MOON.x, MOON.y, MOON.r + 4);
  ctx.globalAlpha = 1;
}
function farTrees(ctx, night) {
  ctx.fillStyle = night.far;
  FAR_TREES.forEach((x, n) => {
    const top = 78 + ((n * 23) % 26);
    ctx.fillRect(x + 12, top + 14, 5, 150 - top);
    ctx.fillRect(x, top + 8, 29, 16);
    ctx.fillRect(x + 5, top, 19, 30);
  });
  ctx.fillStyle = night.star;
  ctx.globalAlpha = 0.07;
  ctx.fillRect(0, 132, 480, 8);
  ctx.fillRect(0, 144, 480, 4);
  ctx.globalAlpha = 1;
}
function floor(ctx, night) {
  ctx.fillStyle = night.ground;
  ctx.fillRect(0, 150, 480, 170);
  ctx.fillStyle = night.glade;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(96, 170, 288, 96);
  ctx.fillRect(128, 158, 224, 120);
  ctx.globalAlpha = 1;
  ctx.fillStyle = night.leaf[1];
  for (let n = 0; n < 24; n++) {
    const x = (n * 67 + 13) % 476,
      y = 272 + ((n * 5) % 9);
    ctx.fillRect(x, y, 2, 6);
    ctx.fillRect(x + 3, y + 2, 2, 4);
    ctx.fillRect(x - 3, y + 3, 2, 3);
  }
}
function trunk(ctx, night, x, w) {
  ctx.fillStyle = night.trunk;
  ctx.fillRect(x, 0, w, 320);
  ctx.fillRect(x - 8, 262, w + 16, 14);
  ctx.fillStyle = night.bark;
  for (let n = 0; n < 4; n++) ctx.fillRect(x + 4 + n * Math.floor(w / 4), 20 + n * 31, 2, 210);
  ctx.fillRect(x + w - 3, 0, 3, 320);
}
function blob(ctx, cx, cy, w, h) {
  const wide = Math.round(w * 0.42),
    tall = Math.round(h * 0.38),
    third = Math.round(w / 3);
  ctx.fillRect(cx - Math.round(w / 2), cy - Math.round(h / 4), w, Math.round(h / 2));
  ctx.fillRect(cx - third, cy - Math.round(h / 2), third * 2, h);
  ctx.fillRect(cx - wide, cy - tall, wide * 2, tall * 2);
}
function canopy(ctx, night, time, lean) {
  CANOPY.forEach((layer, depth) => {
    ctx.fillStyle = night.leaf[depth];
    layer.forEach(([cx, cy, w, h], n) => {
      const sway = Math.round(
        Math.sin(time * 0.6 + n * 1.3 + depth) * (1 + depth) + lean * (depth + 1),
      );
      blob(ctx, cx + sway, cy, w, h);
    });
  });
  const tint = { g: night.leaf[2], t: night.leaf[1] };
  for (let n = 0; n < 12; n++) {
    const sway = Math.round(Math.sin(time * 0.6 + n) * 3 + lean * 4),
      x = n < 7 ? 6 + n * 27 : 300 + (n - 7) * 44,
      y = n < 7 ? 44 - ((n * 11) % 30) : 6 + ((n * 13) % 22);
    if (x > MOON.x - 34 && x < MOON.x + 26) continue;
    pixelSprite(ctx, LEAF, x + sway, y, 1, tint);
  }
}
export function fireflies(ctx, night, time, from = 0, to = FLIES.length) {
  for (let n = from; n < to; n++) {
    const fly = FLIES[n],
      x = Math.round(fly.x + Math.sin(time * fly.pace + n * 1.7) * fly.drift),
      y = Math.round(fly.y + Math.cos(time * fly.pace * 1.3 + n * 2.3) * fly.drift * 0.6),
      blink = Math.sin(time * 2.1 + n * 1.9);
    if (blink < -0.35) continue;
    ctx.fillStyle = night.fly;
    ctx.globalAlpha = 0.2;
    ctx.fillRect(x - 2, y - 2, 6, 6);
    ctx.globalAlpha = blink > 0.3 ? 1 : 0.6;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}
export function groveScene(ctx, band, time, { lean = 0, shine = false } = {}) {
  const night = NIGHT[band];
  sky(ctx, night);
  stars(ctx, night, time);
  moon(ctx, night, band, shine);
  farTrees(ctx, night);
  floor(ctx, night);
  trunk(ctx, night, 30, 34);
  trunk(ctx, night, 418, 30);
  canopy(ctx, night, time, lean);
  return night;
}
export function panel(ctx, night, x, y, w, h, alpha = 0.72) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = night.panel;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = night.edge;
  ctx.fillRect(x, y, w, 2);
}
export function moonShaft(ctx, top, bottom, k) {
  const reach = Math.min(1, k / 0.25),
    fade = Math.min(1, (1 - k) / 0.2),
    left = Math.round(368 - 256 * reach);
  ctx.fillStyle = MOONLIGHT;
  ctx.globalAlpha = 0.07 * fade;
  ctx.beginPath();
  ctx.moveTo(MOON.x - 5, MOON.y + 10);
  ctx.lineTo(MOON.x + 7, MOON.y + 10);
  ctx.lineTo(368, bottom);
  ctx.lineTo(left, bottom);
  ctx.lineTo(left, top);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.2 * fade;
  ctx.fillRect(left, top, 368 - left, bottom - top);
  ctx.globalAlpha = 0.6 * fade;
  ctx.fillRect(left, top, 368 - left, 2);
  ctx.fillRect(left, bottom - 2, 368 - left, 2);
  ctx.globalAlpha = 0.8 * fade;
  for (let n = 0; n < 10; n++) {
    const x = 116 + ((n * 59 + Math.floor(k * 90)) % 248),
      y = top + 4 + ((n * 23 + Math.floor(k * 40)) % Math.max(1, bottom - top - 8));
    if (x >= left) ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}
