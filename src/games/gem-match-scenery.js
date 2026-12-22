import { LEVEL_COUNT } from './gem-match-levels.js';

export const INK = '#3b2a1a',
  LABEL = '#8a5f33',
  GOOD = '#2f7d4a',
  WARN = '#c4452f',
  PAPER = '#fbf1d8',
  WOOD = '#8c5a33',
  WOOD_DARK = '#5e3a1f',
  WOOD_LIGHT = '#c9925a',
  CREAM = '#fff7e3';
const MORNINGS = [
  {
    sky: ['#f3a98c', '#f7c69c', '#fbdfb6', '#fdefd0'],
    hills: ['#e6cfa2', '#cdc790'],
    sun: [104, 25],
    glow: '#ffe2a4',
  },
  {
    sky: ['#f4c47c', '#f9d99a', '#fcebbd', '#fef5db'],
    hills: ['#dcd79c', '#bccf8c'],
    sun: [110, 21],
    glow: '#fff0b8',
  },
  {
    sky: ['#bfe1e4', '#d8eddc', '#eef4d0', '#fdf3d2'],
    hills: ['#cfe0a8', '#aecb88'],
    sun: [116, 17],
    glow: '#fffbe0',
  },
];
const BANDS = [0, 70, 150, 235, 320];
const FERN = ['#4f8548', '#6fa35c', '#8fc274'];
const morningOf = (level) =>
  MORNINGS[
    Math.min(MORNINGS.length - 1, Math.floor(((level - 1) / LEVEL_COUNT) * MORNINGS.length))
  ];

function disc(ctx, cx, cy, radius) {
  for (let dy = -radius; dy < radius; dy += 2) {
    const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 2);
  }
}
function fern(ctx, cx, time) {
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(cx - 6, 4, 2, 9);
  ctx.fillRect(cx + 4, 4, 2, 9);
  for (let frond = -3; frond <= 3; frond++)
    for (let k = 0; k < 7; k++) {
      const sway = Math.sin(time * 1.1 + frond) * k * 0.35;
      ctx.fillStyle = FERN[(k + frond + 6) % FERN.length];
      ctx.fillRect(
        Math.round(cx - 1 + frond * (1.5 + k * 1.3) + sway),
        Math.round(17 + k * 3 - Math.abs(frond) * (3 - k * 0.5)),
        3,
        3,
      );
    }
  ctx.fillStyle = '#9c4a2a';
  ctx.fillRect(cx - 8, 12, 16, 9);
  ctx.fillStyle = '#c8693e';
  ctx.fillRect(cx - 9, 12, 18, 3);
  ctx.fillRect(cx - 7, 15, 4, 5);
}
function beams(ctx, time, strength) {
  ctx.fillStyle = '#fff3c4';
  for (let i = 0; i < 3; i++) {
    const left = -60 + i * 170 + Math.sin(time * 0.23 + i) * 6,
      width = 46 + i * 12;
    ctx.globalAlpha = strength * (0.75 + 0.25 * Math.sin(time * 0.7 + i * 2.1));
    ctx.beginPath();
    ctx.moveTo(left, 0);
    ctx.lineTo(left + width, 0);
    ctx.lineTo(left + width + 170, 320);
    ctx.lineTo(left + 170, 320);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawGreenhouse(ctx, level, time, flare = 0) {
  const morning = morningOf(level),
    [sunX, sunY] = morning.sun;
  morning.sky.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, BANDS[i], 480, BANDS[i + 1] - BANDS[i]);
  });
  ctx.fillStyle = morning.glow;
  ctx.globalAlpha = 0.45;
  disc(ctx, sunX, sunY, 19 + Math.round(Math.sin(time * 1.5) * 1.5 + flare * 5));
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fffdf0';
  disc(ctx, sunX, sunY, 11);
  morning.hills.forEach((color, layer) => {
    ctx.fillStyle = color;
    for (let x = 0; x < 480; x += 16) {
      const rise =
        22 + 12 * Math.sin(x * 0.021 + layer * 2) + 7 * Math.sin(x * 0.05 + 1 + layer) - layer * 18;
      ctx.fillRect(x, Math.round(250 - rise), 16, 80);
    }
  });
  for (let pane = 0; pane < 10; pane++) {
    const x = pane * 48;
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = pane % 2 ? 0.1 : 0.04;
    ctx.fillRect(x + 6, 0, 44, 320);
    ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(time * 0.6 + pane * 1.3));
    for (let step = 0; step < 3; step++) ctx.fillRect(x + 14 + step * 5, 9 + step * 5, 9, 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = CREAM;
    ctx.fillRect(x + 2, 0, 3, 320);
    ctx.fillStyle = '#d7c093';
    ctx.fillRect(x + 5, 0, 1, 320);
  }
  for (let drop = 0; drop < 12; drop++) {
    const x = (drop * 53 + 21) % 480,
      y = (drop * 37 + time * (5 + (drop % 4) * 2)) % 300;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, Math.round(y), 2, 3);
    ctx.fillStyle = '#9fd0ee';
    ctx.fillRect(x, Math.round(y) + 3, 2, 1);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x, Math.round(y) - 6, 1, 6);
    ctx.globalAlpha = 1;
  }
  beams(ctx, time, 0.16 + flare * 0.06);
  ctx.fillStyle = WOOD;
  ctx.fillRect(0, 0, 480, 4);
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(0, 4, 480, 1);
  fern(ctx, 24, time);
  fern(ctx, 456, time + 2);
}

export function drawMorningLight(ctx, time) {
  beams(ctx, time, 0.05);
}

export function paperPanel(ctx, x, y, w, h) {
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = WOOD_LIGHT;
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y, 2, h);
  ctx.fillStyle = WOOD;
  ctx.fillRect(x, y + h - 2, w, 2);
  ctx.fillRect(x + w - 2, y, 2, h);
  ctx.fillStyle = '#e0b86a';
  ctx.fillRect(x + w / 2 - 2, y + 3, 4, 3);
}

export function woodPlank(ctx, x, y, w, h) {
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = WOOD;
  ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = '#4a2c14';
  for (let knot = x + 30; knot < x + w; knot += 97) ctx.fillRect(knot, y + h - 5, 14, 2);
}
