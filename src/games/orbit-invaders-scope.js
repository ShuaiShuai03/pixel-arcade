import { background, clamp } from '../shared/utils.js';
import { SCOPE_FLASH } from './orbit-invaders-plate.js';
import { LINE } from './orbit-invaders-sprites.js';

export const TONE = Object.freeze({
  void: '#020806',
  panel: '#04130b',
  grid: '#0a2616',
  ring: '#14472a',
  dim: '#1c6a36',
  mid: '#2fae58',
  phosphor: '#4fe37e',
  bright: '#9dffb4',
  hot: '#e6ffe9',
  amber: '#ffb347',
  gold: '#ffe08a',
  ember: '#ff8a48',
  alarm: '#ff5a3c',
  screen: '#7fe8ff',
});
export const SCOPE = Object.freeze({ x: 240, y: 300 });
const SWEEP_PERIOD = 4,
  SWEEP_LEAD = 0.3,
  SWEEP_TRAIL = 12,
  SWEEP_STEP = 0.036,
  FIELD_TOP = 34;

const inField = (x, y) => x >= 0 && x < 480 && y >= FIELD_TOP && y < 296;
const RING_DOTS = Object.freeze(
  [70, 130, 190, 250, 310].flatMap((radius) => {
    const steps = Math.floor((Math.PI * radius) / 6),
      dots = [];
    for (let i = 0; i <= steps; i++) {
      const angle = (Math.PI * i) / steps,
        x = Math.round(SCOPE.x + Math.cos(angle) * radius),
        y = Math.round(SCOPE.y - Math.sin(angle) * radius);
      if (inField(x, y)) dots.push(Object.freeze([x, y]));
    }
    return dots;
  }),
);
const SPOKE_DOTS = Object.freeze(
  [30, 60, 90, 120, 150].flatMap((degrees) => {
    const angle = (degrees * Math.PI) / 180,
      dots = [];
    for (let radius = 40; radius < 340; radius += 12) {
      const x = Math.round(SCOPE.x + Math.cos(angle) * radius),
        y = Math.round(SCOPE.y - Math.sin(angle) * radius);
      if (inField(x, y)) dots.push(Object.freeze([x, y]));
    }
    return dots;
  }),
);

const sweepTurn = (time) => (time / SWEEP_PERIOD + SWEEP_LEAD) % 1;
export function afterglow(time, x, y) {
  const bearing = Math.atan2(SCOPE.y - y, x - SCOPE.x),
    place = 1 - clamp(bearing / Math.PI, 0, 1),
    age = (sweepTurn(time) - place + 1) % 1;
  return (1 - age) ** 2;
}

function drawSweep(ctx, time) {
  const lead = Math.PI * (1 - sweepTurn(time)),
    edge = (angle) => [SCOPE.x + Math.cos(angle) * 420, SCOPE.y - Math.sin(angle) * 420];
  ctx.fillStyle = TONE.mid;
  for (let k = 0; k < SWEEP_TRAIL; k++) {
    const from = lead + k * SWEEP_STEP;
    if (from >= Math.PI) break;
    ctx.globalAlpha = 0.3 * (1 - k / SWEEP_TRAIL) ** 2;
    ctx.beginPath();
    ctx.moveTo(SCOPE.x, SCOPE.y);
    ctx.lineTo(...edge(from));
    ctx.lineTo(...edge(Math.min(Math.PI, from + SWEEP_STEP)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = TONE.bright;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SCOPE.x, SCOPE.y);
  ctx.lineTo(...edge(lead));
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
}

export function drawScope(ctx, s) {
  background(ctx, TONE.void);
  ctx.fillStyle = TONE.grid;
  for (let x = 0; x < 480; x += 48) ctx.fillRect(x, FIELD_TOP, 1, 262);
  for (let y = FIELD_TOP + 14; y < 296; y += 48) ctx.fillRect(0, y, 480, 1);
  ctx.fillStyle = TONE.ring;
  for (const [x, y] of SPOKE_DOTS) ctx.fillRect(x, y, 2, 2);
  ctx.fillStyle = TONE.dim;
  for (const [x, y] of RING_DOTS) ctx.fillRect(x, y, 2, 2);
  drawSweep(ctx, s.time);
  ctx.fillStyle = TONE.void;
  ctx.fillRect(0, 296, 480, 24);
  ctx.fillStyle = TONE.dim;
  ctx.fillRect(8, 297, 464, 2);
  ctx.fillStyle = TONE.mid;
  for (let x = 12; x < 472; x += 12) ctx.fillRect(x, 299, 1, x % 60 === 0 ? 5 : 3);
  ctx.fillStyle = TONE.bright;
  ctx.fillRect(8, 294, 3, 9);
  ctx.fillRect(469, 294, 3, 9);
  ctx.strokeStyle = TONE.alarm;
  ctx.globalAlpha = 0.7;
  ctx.setLineDash([5, 8]);
  ctx.beginPath();
  ctx.moveTo(9, LINE);
  ctx.lineTo(471, LINE);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

export function drawBunkers(ctx, s) {
  for (const bunker of s.shields)
    for (const b of bunker.blocks)
      if (b.hp > 0) {
        ctx.fillStyle = TONE.mid;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = TONE.bright;
        ctx.fillRect(b.x, b.y, b.w, 1);
        ctx.fillStyle = TONE.dim;
        ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1);
        ctx.fillRect(b.x + b.w - 1, b.y + 1, 1, b.h - 2);
      }
}

export function drawTube(ctx, s) {
  ctx.fillStyle = '#000000';
  ctx.globalAlpha = 0.16;
  for (let y = FIELD_TOP + 1; y < 320; y += 3) ctx.fillRect(0, y, 480, 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = TONE.dim;
  for (const [x, y, w, h] of [
    [2, 36, 10, 1],
    [2, 36, 1, 10],
    [468, 36, 10, 1],
    [477, 36, 1, 10],
  ])
    ctx.fillRect(x, y, w, h);
  if (s.phase !== 'playing' || !(s.scopeFlash > 0)) return;
  const fade = clamp(s.scopeFlash / SCOPE_FLASH, 0, 1),
    radius = 16 + (1 - fade) * 110;
  ctx.globalAlpha = 0.26 * fade;
  ctx.fillStyle = TONE.phosphor;
  ctx.fillRect(0, FIELD_TOP, 480, 286);
  ctx.globalAlpha = fade;
  ctx.fillStyle = TONE.hot;
  for (let i = 1; i < 24; i++) {
    const angle = (Math.PI * i) / 24;
    ctx.fillRect(
      Math.round(s.flashX + Math.cos(angle) * radius),
      Math.round(266 - Math.sin(angle) * radius),
      3,
      3,
    );
  }
  ctx.globalAlpha = 1;
}
