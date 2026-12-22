import { LOOKS } from './wallrunner-relay-levels.js';

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function mix(a, b, t) {
  const from = channels(a),
    to = channels(b);
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * t)).join(',')})`;
}
export function glow(hex, alpha) {
  return `rgba(${channels(hex).join(',')},${alpha})`;
}
const wrap = (n, size) => ((n % size) + size) % size;
const hash = (a, b = 0, c = 0) => wrap(a * 73 + b * 151 + c * 283 + ((a * b) % 97) * 7, 1009);

const SKY_BANDS = 8;
const SKIES = LOOKS.map((look) =>
  Array.from({ length: SKY_BANDS }, (_, i) => {
    const t = (i / (SKY_BANDS - 1)) * 2;
    return t <= 1 ? mix(look.sky[0], look.sky[1], t) : mix(look.sky[1], look.sky[2], t - 1);
  }),
);
const STORM_PERIOD = 11;

function drawFloodlights(ctx, cam, look) {
  for (let i = 0; i < 2; i++) {
    const x = Math.round(wrap(150 + i * 290 - cam.x * 0.12, 620) - 70),
      y = Math.round(52 + i * 14 - cam.y * 0.05);
    ctx.fillStyle = look.far[0];
    ctx.fillRect(x + 9, y + 10, 2, 300);
    ctx.fillRect(x, y, 20, 11);
    ctx.fillStyle = glow('#fff6d8', 0.1);
    ctx.fillRect(x - 10, y - 6, 40, 23);
    ctx.fillStyle = '#fff6d8';
    for (let lamp = 0; lamp < 6; lamp++)
      ctx.fillRect(x + 2 + (lamp % 3) * 6, y + 2 + Math.floor(lamp / 3) * 5, 4, 3);
  }
}

function drawSign(ctx, x, y, tall, i, look, time) {
  const lit = hash(i, Math.floor(time * 7)) % 19 !== 0,
    main = look.neon[i % 2],
    second = look.neon[(i + 1) % 2];
  ctx.fillStyle = glow(main, lit ? 0.16 : 0.05);
  ctx.fillRect(x - 3, y - 3, 16, tall + 6);
  ctx.fillStyle = '#0a0812';
  ctx.fillRect(x, y, 10, tall);
  ctx.fillStyle = lit ? main : mix(main, '#0a0812', 0.7);
  ctx.fillRect(x, y, 10, 1);
  ctx.fillRect(x, y + tall - 1, 10, 1);
  ctx.fillRect(x, y, 1, tall);
  ctx.fillRect(x + 9, y, 1, tall);
  ctx.fillStyle = lit ? second : mix(second, '#0a0812', 0.7);
  for (let row = 0; row * 9 + 11 <= tall; row++) {
    const shape = hash(i, row, 5) % 4,
      gy = y + 3 + row * 9;
    if (shape === 0) {
      ctx.fillRect(x + 3, gy, 4, 2);
      ctx.fillRect(x + 4, gy + 2, 2, 4);
    } else if (shape === 1) {
      ctx.fillRect(x + 3, gy, 1, 6);
      ctx.fillRect(x + 6, gy, 1, 6);
      ctx.fillRect(x + 3, gy + 2, 4, 2);
    } else if (shape === 2) {
      ctx.fillRect(x + 3, gy, 4, 1);
      ctx.fillRect(x + 3, gy + 5, 4, 1);
      ctx.fillRect(x + 4, gy + 2, 2, 2);
    } else {
      ctx.fillRect(x + 3, gy, 4, 6);
      ctx.fillStyle = '#0a0812';
      ctx.fillRect(x + 4, gy + 2, 2, 2);
      ctx.fillStyle = lit ? second : mix(second, '#0a0812', 0.7);
    }
  }
}

function drawBillboard(ctx, x, y, w, i, look, time) {
  const lit = hash(i, Math.floor(time * 5), 2) % 29 !== 0,
    main = look.neon[(i + 1) % 2];
  ctx.fillStyle = look.far[1];
  ctx.fillRect(x + 3, y + 9, 1, 4);
  ctx.fillRect(x + w - 4, y + 9, 1, 4);
  ctx.fillStyle = glow(main, lit ? 0.18 : 0.05);
  ctx.fillRect(x - 3, y - 3, w + 6, 15);
  ctx.fillStyle = '#0a0812';
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = lit ? main : mix(main, '#0a0812', 0.7);
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + 8, w, 1);
  for (let k = 0; k * 5 + 7 < w; k++)
    if (hash(i, k, 9) % 3) ctx.fillRect(x + 3 + k * 5, y + 3, 3, 3);
}

function drawSkyline(ctx, s, look) {
  const cam = s.camera;
  for (let layer = 0; layer < 2; layer++) {
    const drift = layer ? 0.45 : 0.2,
      body = look.far[layer],
      panes = layer ? [look.neon[0], look.neon[1], look.window] : [look.dim, look.dim, look.window];
    for (let i = 0; i < 12; i++) {
      const w = 34 + ((i * 29 + layer * 13) % 30),
        tall = 70 + ((i * 53 + layer * 31) % 90),
        x = Math.round(wrap(i * 83 + layer * 41 - cam.x * drift, 1000) - 60),
        y = Math.round(330 - tall - cam.y * drift * 0.4);
      if (x > 480 || x + w < 0) continue;
      ctx.fillStyle = body;
      ctx.fillRect(x, y, w, 420);
      ctx.fillStyle = mix(body, '#ffffff', 0.08);
      ctx.fillRect(x, y, w, 1);
      for (let wy = y + 8, row = 0; wy < 320; wy += 14, row++)
        for (let wx = x + 5, col = 0; wx < x + w - 6; wx += 9, col++) {
          const pick = hash(i + layer * 20, col, row);
          if (pick % 5 >= 2) continue;
          ctx.fillStyle = layer ? panes[pick % 3] : mix(panes[pick % 3], body, 0.45);
          ctx.fillRect(wx, wy, 3, 4);
        }
      if (layer && i % 2 === 0)
        drawSign(ctx, x + w - 14, y + 10, 30 + (i % 3) * 9, i, look, s.time);
      if (layer && i % 4 === 1) drawBillboard(ctx, x + 4, y - 13, w - 8, i, look, s.time);
      if (!layer && i % 4 === 1) {
        ctx.fillStyle = body;
        ctx.fillRect(x + 6, y - 18, 1, 18);
        ctx.fillStyle = Math.floor(s.time * 2 + i) % 2 ? '#ff4b4b' : '#5a1a1a';
        ctx.fillRect(x + 5, y - 20, 3, 2);
      }
    }
    if (!layer) drawFloodlights(ctx, cam, look);
  }
}

export function drawSky(ctx, s, look, index, live) {
  SKIES[index].forEach((colour, i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, i * 40, 480, 40);
  });
  const storm = wrap(s.time + index * 3.7, STORM_PERIOD);
  if (live && (storm < 0.07 || (storm > 0.15 && storm < 0.2))) {
    ctx.fillStyle = 'rgba(214,226,255,0.2)';
    ctx.fillRect(0, 0, 480, 320);
  }
  ctx.fillStyle = glow(look.neon[0], 0.12);
  ctx.fillRect(0, 200, 480, 120);
  ctx.fillStyle = glow(look.neon[0], 0.14);
  ctx.fillRect(0, 248, 480, 72);
  ctx.fillStyle = glow(look.neon[1], 0.12);
  ctx.fillRect(0, 284, 480, 36);
  drawSkyline(ctx, s, look);
}

export function drawRain(ctx, s, look, near) {
  const count = near ? 46 : 36,
    speed = near ? 330 : 210,
    long = near ? 6 : 3;
  ctx.fillStyle = near ? look.rain : glow('#9fb4e6', 0.35);
  for (let i = 0; i < count; i++) {
    const x = (i * (near ? 97 : 61) + s.time * (near ? 60 : 38)) % 500,
      y = (i * (near ? 61 : 89) + s.time * speed + (i % 5) * 40) % 340;
    ctx.fillRect(x - long, y - long, 1, long);
    if (near) ctx.fillRect(x - 3, y - 3, 1, 3);
  }
}
