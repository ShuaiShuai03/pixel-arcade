import { drawPixelText as text } from '../shared/utils.js';
import {
  LIMIT,
  ROWS,
  ROW_H,
  TAU,
  bubblePoint as point,
  deepest,
  slots,
} from './bubble-pop-rules.js';
import { TANK_AT, TANK_FULL, TANK_NOTE_TIME, tankRefusal } from './bubble-pop-tank.js';

export const MATERIALS = [
  {
    back: '#241713',
    rock: '#7c513d',
    dark: '#4f3125',
    edge: '#dba373',
    glint: '#ffe9c4',
    accent: '#e8787a',
    water: ['#16525a', '#0c2f3e'],
    floor: '#3b2c25',
    grain: '#5a4435',
    light: '#ffd9a0',
  },
  {
    back: '#12111c',
    rock: '#3f3b5c',
    dark: '#27243d',
    edge: '#938dc8',
    glint: '#e3e0ff',
    accent: '#6fd8e4',
    water: ['#173f66', '#0b1f3d'],
    floor: '#23223a',
    grain: '#37355a',
    light: '#b9c4ff',
  },
  {
    back: '#141e15',
    rock: '#566a3a',
    dark: '#35452a',
    edge: '#c3cf7c',
    glint: '#f3ffc4',
    accent: '#39b36f',
    water: ['#17604a', '#0a322f'],
    floor: '#2a3524',
    grain: '#40502f',
    light: '#d8f0a0',
  },
];
export const BRASS = { dark: '#5a431c', mid: '#b08a3e', lite: '#f0d58a', plate: '#0b1218' };
const WATER_BANDS = 18;
const FOAM = 'rgba(214,245,240,0.4)';

const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const channel = (hex, at) => parseInt(hex.slice(at, at + 2), 16);
function blend(a, b, t) {
  const mix = (at) => Math.round(channel(a, at) + (channel(b, at) - channel(a, at)) * t);
  return `rgb(${mix(1)},${mix(3)},${mix(5)})`;
}
const bands = MATERIALS.map((m) =>
  Array.from({ length: WATER_BANDS }, (_, n) =>
    blend(m.water[0], m.water[1], n / (WATER_BANDS - 1)),
  ),
);

export const materialOf = (level) => (level - 1) % MATERIALS.length;

export function plaque(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,13,18,0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = BRASS.dark;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = BRASS.mid;
  for (const [dx, dy] of [
    [2, 2],
    [w - 4, 2],
    [2, h - 4],
    [w - 4, h - 4],
  ])
    ctx.fillRect(x + dx, y + dy, 2, 2);
}

function stalactite(ctx, m, x, length) {
  for (let i = 0; i < length; i += 3) {
    const width = Math.max(2, Math.round((1 - i / length) * 12));
    ctx.fillStyle = m.rock;
    ctx.fillRect(Math.round(x - width / 2), 25 + i, width, 3);
    ctx.fillStyle = m.edge;
    ctx.fillRect(Math.round(x - width / 2), 25 + i, 1, 3);
  }
}

function sparkle(ctx, m, x, y, phase) {
  ctx.fillStyle = m.glint;
  if (phase < 0.35) {
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillRect(x, y - 2, 1, 5);
  } else if (phase < 0.8) ctx.fillRect(x, y, 2, 1);
}

function strata(ctx, m, x0) {
  ctx.fillStyle = m.dark;
  for (let y = 36; y < 298; y += 11) ctx.fillRect(x0, y, 92, 1);
  for (let n = 0; n < 7; n++) {
    const x = x0 + 6 + Math.floor(hash(n + x0) * 76),
      y = 34 + Math.floor(hash(n * 3 + x0 + 5) * 250);
    ctx.fillStyle = m.accent;
    ctx.fillRect(x, y - 3, 2, 8);
    ctx.fillRect(x - 3, y, 8, 2);
    ctx.fillRect(x - 2, y - 2, 2, 2);
    ctx.fillRect(x + 3, y + 3, 2, 2);
  }
}

function columns(ctx, m, x0) {
  ctx.fillStyle = m.dark;
  for (let x = x0 + 5; x < x0 + 92; x += 13) ctx.fillRect(x, 25, 2, 275);
  for (let n = 0; n < 6; n++) {
    const x = x0 + 8 + Math.floor(hash(n + x0 + 2) * 72),
      y = 40 + Math.floor(hash(n * 5 + x0 + 9) * 240);
    ctx.fillStyle = m.accent;
    ctx.fillRect(x, y - 6, 2, 12);
    ctx.fillRect(x - 1, y - 3, 4, 6);
    ctx.fillStyle = m.glint;
    ctx.fillRect(x, y - 4, 1, 4);
  }
}

function kelp(ctx, m, x0, time) {
  for (let n = 0; n < 5; n++) {
    const base = x0 + 6 + n * 19 + Math.floor(hash(n + x0) * 6),
      top = 70 + Math.floor(hash(n * 7 + x0) * 110);
    for (let y = 298; y > top; y -= 4) {
      const sway = Math.round(Math.sin(y * 0.07 + time * 1.4 + n) * 3);
      ctx.fillStyle = m.accent;
      ctx.fillRect(base + sway, y, 3, 4);
      if ((y + n * 8) % 24 === 2) ctx.fillRect(base + sway + (n % 2 ? 3 : -4), y, 4, 2);
    }
  }
}

function drip(ctx, x, time, pool) {
  const period = 2.8,
    t = (((time + x * 0.031) % period) + period) % period,
    fall = Math.sqrt((pool - 50) / 380);
  ctx.fillStyle = '#d6f5f0';
  if (t < 0.4) ctx.fillRect(x, 48, 2, 2 + Math.floor(t * 5));
  else if (t < 0.4 + fall) ctx.fillRect(x, Math.round(50 + 380 * (t - 0.4) ** 2), 2, 3);
  else if (t < 1 + fall) {
    const spread = Math.round((t - 0.4 - fall) * 26);
    ctx.fillStyle = FOAM;
    ctx.fillRect(x - spread - 3, pool + 2, 3, 1);
    ctx.fillRect(x + spread + 2, pool + 2, 3, 1);
    ctx.fillRect(x - 1, pool + 1 - Math.round(spread / 5), 1, 1);
  }
}

function wall(ctx, m, kind, side, time) {
  const x0 = side ? 388 : 0;
  ctx.fillStyle = m.dark;
  ctx.fillRect(x0, 25, 92, 295);
  for (let row = 0; row < 9; row++) {
    const y = 25 + row * 31,
      lean = Math.floor(hash(row * 3 + side * 17) * 16),
      width = 54 + Math.floor(hash(row * 5 + side * 29) * 30);
    ctx.fillStyle = m.rock;
    ctx.fillRect(x0 + (side ? 92 - width - lean : lean), y + 2, width, 27);
    ctx.fillRect(x0 + (side ? lean : 92 - width + lean - 16), y + 8, width - 20, 16);
    ctx.fillStyle = m.edge;
    ctx.fillRect(x0 + (side ? 92 - width - lean : lean) + 4, y + 2, width - 22, 2);
  }
  if (kind === 0) strata(ctx, m, x0);
  else if (kind === 1) columns(ctx, m, x0);
  else kelp(ctx, m, x0, time);
  for (let n = 0; n < 8; n++) {
    const x = x0 + 4 + Math.floor(hash(n * 11 + side * 3) * 84),
      y = 32 + Math.floor(hash(n * 13 + side * 7) * 258),
      phase = (((time * 0.9 + hash(n + side * 41) * 3) % 3) + 3) % 3;
    sparkle(ctx, m, x, y, phase);
  }
  for (let n = 0; n < 3; n++)
    stalactite(
      ctx,
      m,
      x0 + 12 + n * 31 + Math.floor(hash(n + side * 5) * 8),
      12 + hash(n * 2 + side) * 16,
    );
  const tip = side ? 393 : 86;
  stalactite(ctx, m, tip + 1, 24);
  ctx.fillStyle = m.water[1];
  ctx.fillRect(x0, 300, 92, 20);
  ctx.fillStyle = m.water[0];
  ctx.fillRect(x0, 300, 92, 2);
  ctx.fillStyle = FOAM;
  for (let n = 0; n < 5; n++) {
    const x = x0 + ((n * 23 + Math.floor(time * 9)) % 86);
    ctx.fillRect(x, 304 + (n % 3) * 5, 6, 1);
  }
  drip(ctx, tip, time, 300);
}

export function drawWalls(ctx, s) {
  const kind = materialOf(s.level),
    m = MATERIALS[kind];
  ctx.fillStyle = m.back;
  ctx.fillRect(0, 0, 480, 320);
  wall(ctx, m, kind, 0, s.time);
  wall(ctx, m, kind, 1, s.time);
}

function ringBubble(ctx, x, y, size) {
  if (size < 3) {
    ctx.fillRect(x, y, 2, 2);
    return;
  }
  ctx.fillRect(x + 1, y, size - 2, 1);
  ctx.fillRect(x + 1, y + size - 1, size - 2, 1);
  ctx.fillRect(x, y + 1, 1, size - 2);
  ctx.fillRect(x + size - 1, y + 1, 1, size - 2);
}

export function drawWater(ctx, s) {
  const kind = materialOf(s.level),
    m = MATERIALS[kind],
    roof = 36 + s.ceiling;
  ctx.fillStyle = '#081318';
  ctx.fillRect(92, 28, 296, 288);
  for (let n = 0; n < WATER_BANDS; n++) {
    ctx.fillStyle = bands[kind][n];
    ctx.fillRect(96, 36 + n * 13, 288, 13);
  }
  ctx.fillStyle = m.floor;
  ctx.fillRect(96, 270, 288, 44);
  ctx.fillStyle = m.grain;
  for (let n = 0; n < 26; n++)
    ctx.fillRect(
      100 + Math.floor(hash(n + 60) * 276),
      274 + Math.floor(hash(n + 90) * 36),
      3 + (n % 3) * 3,
      1,
    );
  for (let k = 0; k < 3; k++) {
    const x0 = 118 + k * 88 + Math.sin(s.time * 0.3 + k * 2.1) * 9,
      width = 26 - k * 5;
    for (let y = 36; y < 268; y += 6) {
      ctx.fillStyle = 'rgba(255,240,196,0.055)';
      ctx.fillRect(Math.round(x0 + (y - 36) * 0.34), y, width, 6);
      ctx.fillStyle = 'rgba(255,252,226,0.05)';
      ctx.fillRect(Math.round(x0 + (y - 36) * 0.34) + 5, y, Math.max(3, width - 14), 6);
    }
  }
  ctx.fillStyle = 'rgba(214,245,240,0.12)';
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < slots(r); c++) {
      const p = point(r, c, s.ceiling);
      if (p.y > 264 || p.y < roof) continue;
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  ctx.fillStyle = FOAM;
  for (let n = 0; n < 14; n++) {
    const speed = 12 + hash(n + 20) * 24,
      y = 264 - ((s.time * speed + hash(n + 9) * 228) % 228),
      x = 102 + hash(n) * 274 + Math.sin(s.time * 1.8 + n) * 2;
    if (y < roof + 3) continue;
    ringBubble(ctx, Math.round(x), Math.round(y), n % 3 ? 2 : n % 2 ? 4 : 3);
  }
}

export function drawRack(ctx, s) {
  const m = MATERIALS[materialOf(s.level)],
    roof = 36 + s.ceiling,
    gap = LIMIT - deepest(s),
    blink = Math.floor(s.time * 6) % 2 === 0;
  for (const [x, flip] of [
    [92, 1],
    [384, -1],
  ]) {
    ctx.fillStyle = BRASS.mid;
    ctx.fillRect(x, 28, 4, 288);
    ctx.fillStyle = BRASS.lite;
    ctx.fillRect(x + (flip > 0 ? 2 : 0), 28, 1, 288);
    ctx.fillStyle = BRASS.dark;
    for (let y = 37; y < 314; y += 12) ctx.fillRect(x + (flip > 0 ? 0 : 2), y, 2, 5);
  }
  ctx.fillStyle = '#262a35';
  ctx.fillRect(96, 28, 288, roof - 28);
  ctx.fillStyle = '#3a4050';
  for (let y = 30; y < roof - 6; y += 7) ctx.fillRect(96, y, 288, 1);
  for (const x of [138, 334]) {
    ctx.fillStyle = BRASS.dark;
    ctx.fillRect(x, 28, 8, Math.max(0, roof - 34));
    ctx.fillStyle = BRASS.mid;
    ctx.fillRect(x + 1, 28, 5, Math.max(0, roof - 34));
    ctx.fillStyle = BRASS.lite;
    ctx.fillRect(x + 2, 28, 1, Math.max(0, roof - 34));
  }
  ctx.fillStyle = BRASS.dark;
  for (let x = 104; x < 380; x += 12) ctx.fillRect(x, roof - 6, 5, 3);
  ctx.fillStyle = s.blow ? '#ffffff' : s.pressureWarning > 0 && blink ? '#ff9a5c' : m.light;
  ctx.fillRect(96, roof - 3, 288, 3);
  ctx.fillStyle = gap < ROW_H ? (blink ? '#ff6a4c' : '#ffd3a8') : '#e9a56b';
  for (let x = 98; x < 383; x += 10) ctx.fillRect(x, 269, 5, 2);
}

export function drawSpray(ctx, s) {
  if (s.phase !== 'playing') return;
  const roof = 36 + s.ceiling;
  if (s.blow) {
    ctx.fillStyle = 'rgba(235,255,250,0.5)';
    for (let n = 0; n < 20; n++) {
      const x = 100 + n * 14 + Math.floor(hash(n + Math.floor(s.time * 20)) * 8);
      ctx.fillRect(x, roof, 2, 6 + Math.floor(hash(n * 3 + Math.floor(s.time * 20)) * 18));
    }
  }
  ctx.fillStyle = '#e9fffb';
  for (const p of s.spray) ringBubble(ctx, Math.round(p.x), Math.round(p.y), p.size + 1);
}

function needle(ctx, cx, cy, angle, length) {
  for (let d = 0; d <= length; d++)
    ctx.fillRect(Math.round(cx + Math.cos(angle) * d), Math.round(cy + Math.sin(angle) * d), 1, 1);
}

export function drawTank(ctx, s, env) {
  const refusal = tankRefusal(s),
    full = s.air >= TANK_FULL,
    ready = !refusal,
    pulse = Math.floor(s.time * 5) % 2 === 0,
    fresh =
      s.phase === 'playing' &&
      (s.tankNote === 'gain' || s.tankNote === 'full') &&
      s.tankNoteTime > TANK_NOTE_TIME - 0.45
        ? s.tankGain
        : 0;
  plaque(ctx, TANK_AT.x, TANK_AT.y + 1, TANK_AT.w, TANK_AT.h - 2);
  ctx.fillStyle = BRASS.mid;
  ctx.fillRect(26, 144, 3, 6);
  ctx.fillRect(26, 144, 66, 3);
  ctx.fillStyle = BRASS.lite;
  ctx.fillRect(26, 144, 66, 1);
  ctx.fillStyle = BRASS.dark;
  ctx.fillRect(83, 142, 3, 7);
  ctx.fillRect(58, 147, 3, 5);
  ctx.fillStyle = BRASS.mid;
  ctx.fillRect(19, 149, 17, 3);
  ctx.fillRect(15, 152, 25, 60);
  ctx.fillStyle = BRASS.dark;
  ctx.fillRect(13, 212, 29, 3);
  ctx.fillStyle = BRASS.lite;
  ctx.fillRect(16, 153, 1, 58);
  ctx.fillStyle = '#131c20';
  ctx.fillRect(18, 154, 19, 56);
  for (let n = 0; n < TANK_FULL; n++) {
    const y = 203 - n * 7,
      on = n < s.air;
    ctx.fillStyle = !on
      ? '#1f2d31'
      : n >= s.air - fresh
        ? '#ffffff'
        : full
          ? pulse
            ? '#ffe08a'
            : '#fff6cf'
          : '#8fdcd3';
    ctx.fillRect(19, y, 17, 6);
    if (on) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(20, y + 1, 2, 4);
    }
  }
  if (s.air > 0) {
    ctx.fillStyle = '#ffffff';
    const level = 209 - s.air * 7;
    for (let n = 0; n < 2; n++)
      ctx.fillRect(
        24 + n * 7,
        Math.round(208 - ((s.time * (14 + n * 9) + n * 13) % (209 - level))),
        1,
        1,
      );
  }
  ctx.fillStyle = BRASS.dark;
  ctx.beginPath();
  ctx.arc(60, 163, 12.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = BRASS.mid;
  ctx.beginPath();
  ctx.arc(60, 163, 11, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f3e7c3';
  ctx.beginPath();
  ctx.arc(60, 163, 9, 0, TAU);
  ctx.fill();
  const sweep = (fraction) => Math.PI * (-7 / 6) + fraction * Math.PI * (4 / 3);
  for (let n = 0; n <= TANK_FULL; n++) {
    const a = sweep(n / TANK_FULL);
    ctx.fillStyle = n === TANK_FULL ? '#c8382c' : '#5a431c';
    ctx.fillRect(Math.round(60 + Math.cos(a) * 7), Math.round(163 + Math.sin(a) * 7), 2, 2);
  }
  ctx.fillStyle = '#a3241c';
  needle(ctx, 60, 163, sweep(s.air / TANK_FULL) + (full ? Math.sin(s.time * 31) * 0.05 : 0), 7);
  ctx.fillStyle = '#2a2018';
  ctx.fillRect(59, 162, 3, 3);
  text(ctx, env.t('AIR', '气罐'), 61, 178, '#d9c9a0', 9, 'center');
  text(ctx, `${s.air}/${TANK_FULL}`, 61, 189, full ? '#ffe08a' : '#bfe9e2', 12, 'center');
  if (ready) {
    ctx.fillStyle = pulse ? BRASS.lite : BRASS.mid;
    ctx.fillRect(52, 204, 18, 14);
    ctx.fillStyle = '#1a1410';
    ctx.fillRect(53, 205, 16, 12);
    text(ctx, 'B', 61, 206, pulse ? '#fff6cf' : '#ffe08a', 10, 'center');
  } else if (full) text(ctx, env.t('FULL', '已满'), 61, 206, '#c9a35e', 9, 'center');
  if (s.blow) {
    ctx.fillStyle = 'rgba(235,255,250,0.7)';
    for (let n = 0; n < 4; n++)
      ringBubble(ctx, 86 + n * 2, 138 - n * 5 - Math.floor((s.time * 30) % 5), 3 + (n % 2));
  }
}

export function drawMenuBackdrop(ctx) {
  for (let n = 0; n < 16; n++) {
    ctx.fillStyle = blend('#123c40', '#07161d', n / 15);
    ctx.fillRect(0, n * 20, 480, 20);
  }
  for (let k = 0; k < 3; k++)
    for (let y = 0; y < 320; y += 8) {
      ctx.fillStyle = 'rgba(255,240,196,0.04)';
      ctx.fillRect(60 + k * 150 + Math.round(y * 0.3), y, 34 - k * 6, 8);
    }
  ctx.fillStyle = 'rgba(214,245,240,0.3)';
  for (let n = 0; n < 22; n++)
    ringBubble(ctx, Math.floor(hash(n + 3) * 470), Math.floor(hash(n + 70) * 310), 2 + (n % 3));
  ctx.fillStyle = BRASS.dark;
  ctx.fillRect(0, 25, 480, 1);
}
