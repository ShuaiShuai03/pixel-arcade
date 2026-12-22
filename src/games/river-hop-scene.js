import { TOP, ROW } from './river-hop-levels.js';

export const THEMES = Object.freeze(
  [
    {
      name: 'morning',
      hud: '#fff1bd',
      hudEdge: '#e8c66a',
      ink: '#27583a',
      soft: '#4d7f43',
      cue: '#b4521f',
      warn: '#d13a25',
      timer: '#58b04a',
      water: '#7fd8cf',
      waterLight: '#c4f4e6',
      waterDeep: '#5cc2c2',
      glint: '#fff7c2',
      glintX: 372,
      bank: '#a5dd6c',
      bankLight: '#d6f29a',
      bankDark: '#5fa646',
      tuft: '#77c04f',
      flower: '#ff8fb0',
      road: '#dcc79a',
      roadEdge: '#b99d68',
      roadLine: '#fff3cf',
      pebble: '#c9b283',
      reed: '#4c9a3f',
      reedHead: '#9a5a2c',
      pad: '#58b85a',
      padLight: '#9be27a',
      padDark: '#2f7d48',
      flyers: ['#2f7fe0', '#e0503a', '#12a59a'],
      glow: false,
    },
    {
      name: 'noon',
      hud: '#e2f6ff',
      hudEdge: '#8fd0ee',
      ink: '#14506e',
      soft: '#2f7a8f',
      cue: '#b0471c',
      warn: '#d13a25',
      timer: '#2f9fd4',
      water: '#4dbfe8',
      waterLight: '#a9e8fa',
      waterDeep: '#2ea2d6',
      glint: '#ffffff',
      glintX: 240,
      bank: '#84d455',
      bankLight: '#c2f08a',
      bankDark: '#4a9a36',
      tuft: '#5fb840',
      flower: '#ffe14a',
      road: '#d2ccba',
      roadEdge: '#a8a08a',
      roadLine: '#ffffff',
      pebble: '#bdb6a2',
      reed: '#3f8f36',
      reedHead: '#8a4f26',
      pad: '#4fb04f',
      padLight: '#92dd6e',
      padDark: '#2a7340',
      flyers: ['#e0503a', '#7a4fd8', '#f08a1a'],
      glow: false,
    },
    {
      name: 'dusk',
      hud: '#ffd7a3',
      hudEdge: '#e89a5a',
      ink: '#6a2c3c',
      soft: '#8f4a3f',
      cue: '#9c2f4f',
      warn: '#c4201f',
      timer: '#d9633a',
      water: '#f29a78',
      waterLight: '#ffd29a',
      waterDeep: '#d0708a',
      glint: '#fff0a8',
      glintX: 104,
      bank: '#a9b552',
      bankLight: '#dcd67a',
      bankDark: '#6c7f35',
      tuft: '#869c3f',
      flower: '#fff2c9',
      road: '#b58f77',
      roadEdge: '#8a6652',
      roadLine: '#ffe2b8',
      pebble: '#a07c66',
      reed: '#5d7a2f',
      reedHead: '#6e3a22',
      pad: '#6aa84a',
      padLight: '#b5d86a',
      padDark: '#3f6f38',
      flyers: ['#7a2fa8', '#2f5fd0', '#c02a4a'],
      glow: false,
    },
    {
      name: 'moonlit',
      hud: '#2b2466',
      hudEdge: '#6a63c8',
      ink: '#eef0ff',
      soft: '#b9c2ff',
      cue: '#ffe68a',
      warn: '#ff9a7a',
      timer: '#9fb4ff',
      water: '#4a5cc4',
      waterLight: '#93a8ff',
      waterDeep: '#2f3c93',
      glint: '#f4f6ff',
      glintX: 344,
      bank: '#4f9a6f',
      bankLight: '#8fd0a0',
      bankDark: '#2f6a52',
      tuft: '#3f8560',
      flower: '#e6e0ff',
      road: '#666388',
      roadEdge: '#454266',
      roadLine: '#d9d6ff',
      pebble: '#565378',
      reed: '#2f7050',
      reedHead: '#c9b98a',
      pad: '#3f9a62',
      padLight: '#86d69a',
      padDark: '#245c46',
      flyers: ['#fff59a', '#d9ff8a', '#ffe07a'],
      glow: true,
    },
  ].map(Object.freeze),
);

const wrap = (value, size) => ((value % size) + size) % size;

export function drawWaterRow(ctx, y, stage, time, drift, seed) {
  ctx.fillStyle = stage.water;
  ctx.fillRect(0, y, 480, ROW);
  ctx.fillStyle = stage.waterDeep;
  ctx.fillRect(0, y + ROW - 2, 480, 2);
  ctx.fillStyle = stage.waterLight;
  for (let n = 0; n < 12; n++) {
    const x = wrap(n * 47 + seed * 19 + drift, 540) - 30;
    ctx.fillRect(Math.round(x), y + 6 + (n % 3) * 7, 9 + (n % 2) * 5, 1);
  }
  ctx.fillStyle = stage.glint;
  for (let n = 0; n < 4; n++) {
    const sway = Math.round(Math.sin(time * 2.2 + n * 1.7 + seed) * 5),
      width = 10 + ((n + seed) % 3) * 8;
    ctx.fillRect(stage.glintX - width / 2 + sway, y + 3 + n * 7, width, 2);
  }
  for (let n = 0; n < 6; n++) {
    const twinkle = Math.sin(time * 3.1 + n * 2.3 + seed * 1.3);
    if (twinkle < 0.55) continue;
    const x = wrap(n * 83 + seed * 57, 470) + 5,
      py = y + 5 + ((n * 11 + seed * 5) % 17);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, py, 1, 1);
    if (twinkle > 0.82) {
      ctx.fillRect(x - 1, py, 3, 1);
      ctx.fillRect(x, py - 1, 1, 3);
    }
  }
}
export function drawLily(ctx, x, y, stage, bloom) {
  ctx.fillStyle = stage.padDark;
  ctx.fillRect(x, y + 1, 11, 5);
  ctx.fillRect(x + 1, y, 9, 7);
  ctx.fillStyle = stage.padLight;
  ctx.fillRect(x + 1, y + 1, 9, 5);
  ctx.fillStyle = stage.pad;
  ctx.fillRect(x + 2, y + 4, 7, 2);
  ctx.fillStyle = stage.water;
  ctx.fillRect(x + 5, y + 4, 1, 3);
  if (!bloom) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 3, y, 5, 3);
  ctx.fillRect(x + 4, y - 1, 3, 5);
  ctx.fillStyle = stage.flower;
  ctx.fillRect(x + 4, y, 3, 3);
  ctx.fillStyle = '#ffe36a';
  ctx.fillRect(x + 5, y + 1, 1, 1);
}
function drawReed(ctx, x, base, height, stage, time, seed) {
  const sway = Math.round(Math.sin(time * 1.4 + seed) * 1.2);
  ctx.fillStyle = stage.reed;
  ctx.fillRect(x, base - height + 4, 1, height - 4);
  ctx.fillRect(x + sway, base - height, 1, 5);
  ctx.fillRect(x - 2, base - 5, 1, 5);
  ctx.fillRect(x + 2, base - 7, 1, 7);
  ctx.fillStyle = stage.reedHead;
  ctx.fillRect(x + sway - 1, base - height - 1, 3, 5);
}
export function drawBank(ctx, y, stage, time, median = false) {
  ctx.fillStyle = stage.bankDark;
  ctx.fillRect(0, y, 480, ROW);
  ctx.fillStyle = stage.bank;
  ctx.fillRect(0, y + 2, 480, ROW - 4);
  ctx.fillStyle = stage.bankLight;
  ctx.fillRect(0, y + 2, 480, 2);
  for (let n = 0; n < 26; n++) {
    const x = (n * 37 + (median ? 11 : 0)) % 480,
      py = y + 8 + (n % 3) * 6;
    ctx.fillStyle = stage.tuft;
    ctx.fillRect(x, py, 2, 2);
    ctx.fillRect(x + 3, py - 2, 1, 4);
    ctx.fillRect(x - 2, py - 1, 1, 3);
    if (n % 4 === 1) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 9, py, 3, 1);
      ctx.fillRect(x + 10, py - 1, 1, 3);
      ctx.fillStyle = stage.flower;
      ctx.fillRect(x + 10, py, 1, 1);
    }
  }
  const reeds = median ? [5, 14, 27, 452, 466, 475] : [4, 12, 20, 31, 449, 460, 468, 476];
  reeds.forEach((x, n) => drawReed(ctx, x, y + 24, 16 + (n % 3) * 3, stage, time, n + y));
}
export function drawHomeReeds(ctx, stage, time) {
  for (const [from, to] of [
    [0, 16],
    [104, 136],
    [224, 256],
    [344, 376],
    [464, 480],
  ])
    for (let x = from + 3, n = 0; x < to - 1; x += 6, n++)
      drawReed(ctx, x, TOP + 27, 17 + ((n + from) % 3) * 4, stage, time, x);
}
export function drawRoadRow(ctx, y, stage) {
  ctx.fillStyle = stage.road;
  ctx.fillRect(0, y, 480, ROW);
  ctx.fillStyle = stage.roadEdge;
  ctx.fillRect(0, y, 480, 2);
  ctx.fillStyle = stage.pebble;
  for (let n = 0; n < 14; n++) ctx.fillRect((n * 71 + y * 3) % 478, y + 6 + ((n * 5) % 17), 2, 1);
  ctx.fillStyle = stage.roadLine;
  for (let x = 8; x < 480; x += 44) ctx.fillRect(x, y + 26, 21, 1);
}
function drawDragonfly(ctx, x, y, time, color, heading) {
  ctx.fillStyle = '#1b2a3a44';
  ctx.fillRect(x - 3, y + 8, 7, 1);
  ctx.fillStyle = '#ffffffcc';
  if (Math.floor(time * 16) % 2) {
    ctx.fillRect(x - 2, y - 4, 2, 4);
    ctx.fillRect(x + 1, y - 4, 2, 4);
    ctx.fillRect(x - 2, y + 2, 2, 4);
    ctx.fillRect(x + 1, y + 2, 2, 4);
  } else {
    ctx.fillRect(x - 3, y - 2, 7, 2);
    ctx.fillRect(x - 3, y + 2, 7, 2);
  }
  ctx.fillStyle = color;
  ctx.fillRect(x - 5, y, 10, 2);
  ctx.fillStyle = '#1b2a3a';
  ctx.fillRect(heading > 0 ? x + 4 : x - 6, y, 2, 2);
}
function drawFirefly(ctx, x, y, time, color, seed) {
  const pulse = Math.sin(time * 2.6 + seed * 2.1);
  if (pulse < -0.4) return;
  ctx.fillStyle = `${color}44`;
  ctx.fillRect(x - 3, y - 3, 8, 8);
  ctx.fillStyle = `${color}88`;
  ctx.fillRect(x - 1, y - 2, 4, 6);
  ctx.fillRect(x - 2, y - 1, 6, 4);
  ctx.fillStyle = pulse > 0.3 ? '#ffffff' : color;
  ctx.fillRect(x, y, 2, 2);
}
const FLIGHTS = Object.freeze([
  [14, 20, 60],
  [-11, 62, 230],
  [9, 96, 400],
]);
export function drawFlyers(ctx, stage, time) {
  FLIGHTS.forEach(([speed, lane, start], n) => {
    const x = Math.round(wrap(start + time * speed, 540) - 30),
      y = Math.round(TOP + lane + Math.sin(time * 1.1 + n * 2) * 8);
    if (stage.glow) {
      drawFirefly(ctx, x, y, time, stage.flyers[n], n);
      drawFirefly(ctx, wrap(x + 173, 480), y + 9, time, stage.flyers[n], n + 3);
    } else drawDragonfly(ctx, x, y, time, stage.flyers[n], speed);
  });
}
