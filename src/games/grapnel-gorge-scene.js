import { PHYSICS } from './grapnel-gorge-math.js';

const TOP = 36;
const SHORE = 300;
const LEFT = 12;
const RIGHT = 468;

export const THEMES = Object.freeze([
  {
    sky: ['#2e1a47', '#5b2456', '#99324f', '#d2543e', '#ee7f3a', '#f8aa4d', '#fdd685'],
    sun: { x: 306, y: 172, r: 30, core: '#fff6cf', rim: '#ffdc7a', halo: '#fff0b03a' },
    mesas: [
      { fill: '#e8a15c', band: '#de9453', lit: '#f6bf74' },
      { fill: '#c97740', band: '#bd6c3a', lit: '#df8f4c' },
      { fill: '#7a3524', band: '#6b2d20', lit: '#96452b' },
    ],
    haze: '#fdd68530',
    water: '#33182f',
    glint: '#ffb85c',
    rock: { fill: '#2f1422', band: '#3d1b2c', rim: '#ff7a3c', dark: '#1c0b16' },
    cairn: { fill: '#4a1f1c', band: '#5c2822', cap: '#ffe0a0', lit: '#c9683a', dark: '#2e1214' },
    shadow: '#2a0d2038',
    hawk: '#3a1830',
    dust: '#fff0c0',
  },
  {
    sky: ['#1b1433', '#3f1d4c', '#74234f', '#b03049', '#dc4b3f', '#f0763f', '#f7a55f'],
    sun: { x: 150, y: 180, r: 26, core: '#ffe6bc', rim: '#ff9f66', halo: '#ffc0903a' },
    mesas: [
      { fill: '#e07e55', band: '#d5724e', lit: '#f09a66' },
      { fill: '#b9503f', band: '#ab4639', lit: '#cf6647' },
      { fill: '#6a2430', band: '#5b1e2a', lit: '#84303a' },
    ],
    haze: '#f7a55f2c',
    water: '#261230',
    glint: '#ff8f5a',
    rock: { fill: '#261024', band: '#33172f', rim: '#ff6a4a', dark: '#160818' },
    cairn: { fill: '#441a26', band: '#55222e', cap: '#ffcfa6', lit: '#c85a48', dark: '#290f1a' },
    shadow: '#1a082038',
    hawk: '#2c122c',
    dust: '#ffd9b8',
  },
  {
    sky: ['#131f3d', '#283264', '#56427f', '#8f518c', '#cb6a80', '#ee9877', '#f8c792'],
    sun: { x: 240, y: 206, r: 34, core: '#ffe9cc', rim: '#ffb692', halo: '#ffd0b03a' },
    mesas: [
      { fill: '#d98f8a', band: '#cd827f', lit: '#eaa695' },
      { fill: '#a8607e', band: '#9a5574', lit: '#bf7588' },
      { fill: '#4a2a55', band: '#3f2349', lit: '#603868' },
    ],
    haze: '#f8c79228',
    water: '#1c1a3a',
    glint: '#ffa98c',
    rock: { fill: '#1c1430', band: '#281c40', rim: '#ff8a7c', dark: '#100b20' },
    cairn: { fill: '#33203f', band: '#42294f', cap: '#ffd9be', lit: '#b06a78', dark: '#20132b' },
    shadow: '#120a2838',
    hawk: '#22183a',
    dust: '#ffe4d4',
  },
]);
export const themeOf = (route) => THEMES[route?.theme] ?? THEMES[0];

const BUTTES = [
  [
    [-10, 198, 74],
    [92, 188, 46],
    [168, 206, 88],
    [286, 192, 40],
    [352, 202, 96],
    [452, 190, 50],
  ],
  [
    [24, 226, 62],
    [120, 234, 104],
    [250, 218, 54],
    [330, 238, 70],
    [414, 224, 80],
  ],
  [
    [-20, 268, 90],
    [96, 276, 70],
    [190, 264, 60],
    [272, 280, 96],
    [392, 270, 110],
  ],
];
const STARS = [
  [40, 44],
  [98, 58],
  [151, 41],
  [204, 66],
  [263, 47],
  [317, 60],
  [372, 43],
  [431, 55],
  [455, 72],
  [70, 78],
];

function drawSky(ctx, theme) {
  const bands = theme.sky,
    height = 28;
  bands.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, TOP + i * height, 480, i === bands.length - 1 ? SHORE - TOP : height);
    if (!i) return;
    ctx.fillRect(0, TOP + i * height - 6, 480, 2);
    ctx.fillRect(0, TOP + i * height - 12, 480, 1);
  });
}
function drawSun(ctx, theme, time) {
  const sun = theme.sun;
  ctx.fillStyle = sun.halo;
  for (const [grow, thick] of [
    [26, 10],
    [44, 6],
    [70, 3],
  ])
    ctx.fillRect(sun.x - sun.r - grow, sun.y - thick, 2 * (sun.r + grow), 2 * thick);
  const shimmer = Math.floor(time * 2) % 2;
  for (let dy = -sun.r; dy < sun.r; dy += 2) {
    if (dy > 4 && (dy + shimmer * 2) % 8 >= 6) continue;
    const half = Math.round(Math.sqrt(sun.r * sun.r - dy * dy));
    ctx.fillStyle = dy < -sun.r * 0.35 ? sun.core : sun.rim;
    ctx.fillRect(sun.x - half, sun.y + dy, 2 * half, 2);
  }
}
function drawHawks(ctx, theme, time) {
  ctx.fillStyle = theme.hawk;
  for (const [offset, height, speed, turn] of [
    [60, 78, 9, 0.31],
    [300, 96, -6, 0.23],
  ]) {
    const span = 540,
      travelled = (((offset + time * speed) % span) + span) % span,
      x = Math.round(travelled - 30),
      y = Math.round(height + Math.sin(time * turn + offset) * 9),
      flap = Math.round(Math.sin(time * 3.1 + offset) * 2);
    ctx.fillRect(x - 6, y - flap, 3, 1);
    ctx.fillRect(x - 3, y - Math.sign(flap), 3, 1);
    ctx.fillRect(x - 1, y, 2, 2);
    ctx.fillRect(x + 1, y - Math.sign(flap), 3, 1);
    ctx.fillRect(x + 4, y - flap, 3, 1);
  }
}
function drawButtes(ctx, theme, layer) {
  const tone = theme.mesas[layer],
    sunny = theme.sun.x > 240 ? 1 : -1;
  for (const [x, top, w] of BUTTES[layer]) {
    ctx.fillStyle = tone.fill;
    ctx.fillRect(x, top, w, SHORE - top);
    ctx.fillRect(x - 7, top + 12 + layer * 2, w + 14, SHORE - top);
    ctx.fillRect(x - 16, top + 30 + layer * 3, w + 32, SHORE - top);
    ctx.fillRect(x + 8, top - 5, Math.max(6, w - 26), 5);
    ctx.fillStyle = tone.band;
    for (let y = top + 7; y < SHORE - 4; y += 11 + layer * 3) ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = tone.lit;
    const edge = sunny > 0 ? x + w - 3 : x;
    ctx.fillRect(edge, top, 3, 12 + layer * 2);
    ctx.fillRect(sunny > 0 ? x + w + 4 : x - 7, top + 12 + layer * 2, 3, 18 + layer);
    ctx.fillRect(x + 8, top - 5, Math.max(6, w - 26), 1);
  }
}
function drawWater(ctx, theme, time) {
  ctx.fillStyle = theme.water;
  ctx.fillRect(0, SHORE, 480, 320 - SHORE);
  ctx.fillStyle = theme.glint;
  for (let i = 0; i < 26; i++) {
    const phase = time * (0.7 + (i % 5) * 0.13) + i * 1.9,
      x = LEFT + ((i * 73 + Math.floor(time * 6 + i * 3) * 2) % (RIGHT - LEFT - 8)),
      lit = Math.sin(phase) > 0.2;
    if (lit) ctx.fillRect(x, SHORE + 1 + (i % 3), 3 + (i % 4), 1);
  }
  ctx.fillStyle = theme.sun.core;
  for (let row = 0; row < 3; row++) {
    const sway = Math.round(Math.sin(time * 2.3 + row * 1.7) * 3),
      half = 12 - row * 3;
    ctx.fillRect(theme.sun.x - half + sway, SHORE + row, half * 2, 1);
  }
}
export function drawBackdrop(ctx, theme, time) {
  drawSky(ctx, theme);
  if (theme === THEMES[2]) {
    ctx.fillStyle = '#ffe9d0';
    STARS.forEach(([x, y], i) => {
      if (Math.sin(time * 1.3 + i * 2.2) > -0.6) ctx.fillRect(x, y, 1, 1);
    });
  }
  drawSun(ctx, theme, time);
  drawButtes(ctx, theme, 0);
  drawHawks(ctx, theme, time);
  drawButtes(ctx, theme, 1);
  ctx.fillStyle = theme.haze;
  ctx.fillRect(0, 244, 480, SHORE - 244);
  drawButtes(ctx, theme, 2);
  drawWater(ctx, theme, time);
}
export function drawShadows(ctx, theme, solids) {
  const away = theme.sun.x > 240 ? -1 : 1;
  ctx.fillStyle = theme.shadow;
  for (const r of solids) {
    if (r.kind !== 'cairn' && r.kind !== 'overhang') continue;
    const edge = away < 0 ? r.x : r.x + r.w,
      reach = away * (r.kind === 'cairn' ? 54 : 40);
    ctx.beginPath();
    if (r.kind === 'cairn') {
      ctx.moveTo(edge, r.y);
      ctx.lineTo(edge + reach, r.y + 26);
      ctx.lineTo(edge + reach, SHORE);
      ctx.lineTo(edge, SHORE);
    } else {
      const bottom = r.y + r.h;
      ctx.moveTo(r.x, bottom);
      ctx.lineTo(r.x + r.w, bottom);
      ctx.lineTo(r.x + r.w + reach, bottom + 58);
      ctx.lineTo(r.x + reach, bottom + 58);
    }
    ctx.closePath();
    ctx.fill();
  }
}
export function drawSolid(ctx, theme, r) {
  const sunny = theme.sun.x > 240 ? 1 : -1,
    bottom = Math.min(320, r.y + r.h);
  if (r.kind === 'rail') {
    ctx.fillStyle = '#26323f';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#b9cbd6';
    ctx.fillRect(r.x, r.y, r.w, 2);
    ctx.fillStyle = '#131b24';
    ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
    ctx.fillStyle = '#ffc56b';
    for (let x = r.x + 4; x < r.x + r.w - 2; x += 10) ctx.fillRect(x, r.y + 4, 3, 2);
    return;
  }
  if (r.kind === 'cairn') {
    const tone = theme.cairn;
    ctx.fillStyle = tone.fill;
    ctx.fillRect(r.x, r.y, r.w, bottom - r.y);
    ctx.fillStyle = tone.band;
    for (let y = r.y + 12; y < bottom; y += 13) {
      ctx.fillRect(r.x, y, r.w, 3);
      for (let x = r.x + 6 + ((y - r.y) % 26 ? 11 : 0); x < r.x + r.w - 3; x += 23)
        ctx.fillRect(x, y + 3, 2, 10);
    }
    ctx.fillStyle = tone.lit;
    ctx.fillRect(sunny > 0 ? r.x + r.w - 4 : r.x, r.y + 3, 4, bottom - r.y - 3);
    ctx.fillStyle = tone.dark;
    ctx.fillRect(sunny > 0 ? r.x : r.x + r.w - 5, r.y + 3, 5, bottom - r.y - 3);
    ctx.fillRect(r.x, r.y + 3, r.w, 1);
    ctx.fillStyle = tone.cap;
    ctx.fillRect(r.x, r.y, r.w, 3);
    return;
  }
  const tone = theme.rock;
  ctx.fillStyle = tone.fill;
  ctx.fillRect(r.x, r.y, r.w, bottom - r.y);
  ctx.fillStyle = tone.band;
  for (let y = r.y + 9; y < bottom - 3; y += 12) ctx.fillRect(r.x, y, r.w, 3);
  ctx.fillStyle = tone.dark;
  for (let y = r.y + 15; y < bottom - 3; y += 24)
    ctx.fillRect(r.x + ((y / 3) % Math.max(1, r.w - 4)), y, 3, 5);
  if (r.kind !== 'overhang') return;
  ctx.fillStyle = tone.rim;
  ctx.fillRect(r.x, bottom - 2, r.w, 2);
  ctx.fillRect(sunny > 0 ? r.x + r.w - 2 : r.x, TOP, 2, bottom - TOP);
  ctx.fillStyle = tone.dark;
  ctx.fillRect(sunny > 0 ? r.x : r.x + r.w - 2, TOP, 2, bottom - TOP - 2);
}
export function drawDust(ctx, theme, time) {
  ctx.fillStyle = theme.dust;
  for (let i = 0; i < 18; i++) {
    const drift = time * (5 + (i % 4) * 3),
      x = LEFT + ((i * 97 + drift) % (RIGHT - LEFT - 4)),
      y = 62 + ((i * 53) % 210) + Math.sin(time * 0.8 + i * 1.3) * 7,
      twinkle = Math.sin(time * 1.9 + i * 2.7);
    if (twinkle < -0.5 || y > PHYSICS.water - 12) continue;
    ctx.globalAlpha = 0.35 + 0.3 * Math.max(0, twinkle);
    ctx.fillRect(Math.round(x), Math.round(y), i % 3 ? 1 : 2, 1);
  }
  ctx.globalAlpha = 1;
}
