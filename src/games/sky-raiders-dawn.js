import { drawPixelText as text } from '../shared/utils.js';
import { hullHeight } from './sky-raiders-sprites.js';
import {
  VENT,
  MUZZLE_OFFSET,
  flameReach,
  flameHalfWidth,
  fuelInSight,
} from './sky-raiders-vent.js';

export const INK = {
  panel: '#1f1230',
  panelSoft: '#1f1230dd',
  veil: '#1f1230a0',
  rule: '#ff9d5c',
  ivory: '#f5e6d8',
  mint: '#9ff0c8',
  gold: '#ffd27a',
  ember: '#ffb48a',
  ice: '#bcd4ff',
  haze: '#e8d4d0',
  dim: '#4a3358',
  hot: '#fff1b8',
  flame: '#ff9a3c',
  scorch: '#ff5a2a',
  alarm: '#ff5a4a',
};
const DAWN_TINT = ['#3d2052', '#a25677', '#ffb486'];
const DAWN_MIX = [0.72, 0.58, 0.5];
const SKY_BANDS = [
  [48, 12, '#ffb866', 0.4],
  [60, 16, '#ff9a66', 0.32],
  [76, 22, '#f2738a', 0.26],
  [98, 28, '#d05a96', 0.2],
  [126, 34, '#a04e9e', 0.14],
  [160, 40, '#7a4aa0', 0.08],
  [256, 24, '#140c2c', 0.14],
  [280, 24, '#140c2c', 0.26],
];
const channel = (hex, at) => parseInt(hex.slice(at, at + 2), 16);

export function blend(from, to, amount) {
  let mixed = '#';
  for (const at of [1, 3, 5])
    mixed += Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * amount)
      .toString(16)
      .padStart(2, '0');
  return mixed;
}
const palettes = new Map();
export function dawnPalette(palette) {
  const key = palette.join('');
  if (!palettes.has(key))
    palettes.set(
      key,
      palette.map((color, index) => blend(color, DAWN_TINT[index], DAWN_MIX[index])),
    );
  return palettes.get(key);
}
const wrap = (value, span, shift = 0) => (((value % span) + span) % span) - shift;

export function drawDawnSky(ctx, elapsed) {
  for (const [y, height, color, alpha] of SKY_BANDS) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(0, y, 480, height);
  }
  ctx.fillStyle = '#fff4dc';
  for (let n = 0; n < 14; n++) {
    ctx.globalAlpha =
      0.25 + 0.3 * (0.5 + 0.5 * Math.sin(elapsed * (1.3 + (n % 4) * 0.4) + n * 1.9));
    ctx.fillRect((n * 131 + 17) % 480, 206 + ((n * 53) % 92), n % 5 ? 1 : 2, n % 5 ? 1 : 2);
  }
  ctx.fillStyle = '#ffd9a8';
  for (let n = 0; n < 9; n++) {
    ctx.globalAlpha = 0.16 + (n % 3) * 0.05;
    ctx.fillRect(
      wrap(n * 173 + elapsed * (3 + (n % 3)), 640, 130),
      wrap(n * 67 + elapsed * 4, 300, -48),
      70 + (n % 4) * 26,
      n % 3 ? 1 : 2,
    );
  }
  ctx.globalAlpha = 1;
}

function trail(ctx, x, y, drift, direction, length, color) {
  ctx.fillStyle = color;
  for (let k = 0; k < length; k++) {
    const wide = k > length / 2;
    ctx.globalAlpha = 0.46 * (1 - k / length);
    ctx.fillRect(
      Math.round(x - drift * k * 0.03) - (wide ? 1 : 0),
      Math.round(y + direction * k * 5),
      wide ? 3 : 2,
      5,
    );
  }
  ctx.globalAlpha = 1;
}
export function drawContrails(ctx, s) {
  for (const e of s.enemies) {
    if (e.dead) continue;
    const top = e.y - hullHeight(e.shape) / 2 - 5,
      spread = e.boss ? 22 : 7;
    for (const side of [-1, 1])
      trail(ctx, e.x + side * spread - 1, top, e.vx, -1, e.boss ? 10 : 7, '#f3c6d4');
  }
  const p = s.player;
  for (const side of [-1, 1]) trail(ctx, p.x + side * 11 - 1, p.y + 15, p.vx, 1, 10, '#ffe2cf');
}

export const heatColor = (s) =>
  s.player.overheated
    ? INK.alarm
    : s.vent.ready
      ? Math.floor(s.elapsed * 10) % 2
        ? INK.hot
        : '#ffb347'
      : s.player.heat >= 50
        ? INK.flame
        : '#ffcf8a';

export function drawMuzzleHeat(ctx, s) {
  const p = s.player,
    heat = p.heat / 100,
    x = Math.round(p.x),
    nose = Math.round(p.y) - 14;
  if (heat >= 0.25) {
    ctx.fillStyle = heatColor(s);
    ctx.globalAlpha = 0.22 + 0.3 * heat;
    ctx.fillRect(x - 5, nose - 4, 10, 8);
    ctx.globalAlpha = 0.55 + 0.45 * heat;
    ctx.fillRect(x - 2, nose - 2, 4, 4);
    ctx.fillStyle = '#ffe6c2';
    for (let n = 0; n < Math.floor(heat * 6); n++) {
      ctx.globalAlpha = 0.34 - n * 0.04;
      ctx.fillRect(
        x - 3 + Math.round(Math.sin(s.elapsed * 9 + n * 2.1) * (2 + n)),
        nose - 8 - n * 4,
        6,
        1,
      );
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#3a2440';
  ctx.fillRect(x - 14, Math.round(p.y) + 24, 28, 2);
  ctx.fillStyle = heatColor(s);
  ctx.fillRect(x - 14, Math.round(p.y) + 24, (28 * p.heat) / 100, 2);
  ctx.fillStyle = INK.hot;
  ctx.fillRect(x - 14 + (28 * VENT.heat) / 100, Math.round(p.y) + 23, 1, 4);
  if (s.vent.recover > 0) {
    ctx.fillStyle = s.vent.stalled ? INK.alarm : INK.ice;
    ctx.fillRect(x - 14, Math.round(p.y) + 24, (28 * s.vent.recover) / s.vent.rest, 2);
  }
  if (!s.vent.ready) return;
  const aimed = s.vent.aimed,
    lift = aimed ? Math.floor(s.elapsed * 8) % 2 : 0,
    edge = aimed ? INK.hot : INK.rule,
    muzzle = Math.round(p.y) - MUZZLE_OFFSET;
  ctx.fillStyle = edge;
  ctx.globalAlpha = aimed ? 0.8 : 0.45;
  for (let d = 4; d <= VENT.reach; d += 8)
    for (const side of [-1, 1])
      ctx.fillRect(x + side * Math.round(flameHalfWidth(d)) - 1, muzzle - d, 2, 2);
  for (let across = -flameHalfWidth(VENT.reach); across <= flameHalfWidth(VENT.reach); across += 8)
    ctx.fillRect(x + Math.round(across) - 1, muzzle - VENT.reach, 2, 2);
  ctx.globalAlpha = 1;
  ctx.fillRect(x + 17, Math.round(p.y) - 30 - lift, 13, 13);
  ctx.fillStyle = aimed && Math.floor(s.elapsed * 8) % 2 ? '#ffb347' : INK.panel;
  ctx.fillRect(x + 18, Math.round(p.y) - 29 - lift, 11, 11);
  text(ctx, 'V', x + 23.5, Math.round(p.y) - 28 - lift, aimed ? INK.hot : INK.rule, 9, 'center');
}

const flicker = (elapsed, row) =>
  Math.abs(Math.sin(row * 12.9898 + Math.floor(elapsed * 30) * 78.233));
export function drawFlame(ctx, flame, elapsed) {
  const reach = flameReach(flame),
    fade = Math.min(1, flame.life / (flame.max * 0.6));
  for (let d = 0; d < reach; d += 4) {
    const jag = flicker(elapsed, d),
      tip = d / VENT.reach,
      half = flameHalfWidth(d) - 4 * jag,
      y = Math.round(flame.y - d - 4);
    ctx.globalAlpha = 0.6 * fade;
    ctx.fillStyle = INK.scorch;
    ctx.fillRect(Math.round(flame.x - half), y, Math.round(2 * half), 4);
    ctx.globalAlpha = 0.75 * fade;
    ctx.fillStyle = INK.flame;
    ctx.fillRect(Math.round(flame.x - half * 0.66), y, Math.round(half * 1.32), 4);
    if (tip < 0.72) {
      ctx.globalAlpha = 0.9 * fade;
      ctx.fillStyle = INK.hot;
      ctx.fillRect(
        Math.round(flame.x - half * (0.34 - 0.2 * tip)),
        y,
        Math.round(half * (0.68 - 0.4 * tip)),
        4,
      );
    }
  }
  ctx.globalAlpha = 1;
}

export function shakeOffset(s) {
  if (s.phase !== 'playing' || !(s.shake > 0)) return null;
  const strength = (3 * s.shake) / VENT.shake;
  return {
    x: Math.round(Math.sin(s.elapsed * 95) * strength),
    y: Math.round(Math.cos(s.elapsed * 71) * strength),
  };
}

function heatLabel(s, env) {
  const heat = `${env.t('HEAT', '热量')} ${Math.round(s.player.heat)}`;
  if (s.player.overheated) return heat + env.t(' COOLING', ' 冷却中');
  if (s.vent.stalled) return heat + env.t(' STALLED', ' 熄火');
  if (s.vent.recover > 0) return heat + env.t(' RESTING', ' 休整中');
  if (s.vent.aimed) return heat + env.t(' · V VENT READY', ' · V 可排热');
  if (s.vent.ready) return heat + env.t(' · VENT: NO TARGET', ' · 排热：无目标');
  return heat;
}
const GAUGE = { x: 153, y: 40, w: 180, h: 5 };
export function drawHeatGauge(ctx, s, env) {
  const ready = s.vent.ready,
    threshold = GAUGE.x + (GAUGE.w * VENT.heat) / 100;
  text(ctx, heatLabel(s, env), GAUGE.x, 28, ready ? INK.hot : INK.ember, 10);
  ctx.fillStyle = INK.dim;
  ctx.fillRect(GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h);
  ctx.fillStyle = ready ? INK.hot : INK.rule;
  ctx.fillRect(threshold, GAUGE.y - 1, GAUGE.x + GAUGE.w - threshold, 1);
  ctx.fillRect(threshold, GAUGE.y + GAUGE.h, GAUGE.x + GAUGE.w - threshold, 1);
  ctx.fillStyle = heatColor(s);
  ctx.fillRect(GAUGE.x, GAUGE.y, (GAUGE.w * s.player.heat) / 100, GAUGE.h);
  if (s.vent.recover > 0) {
    ctx.fillStyle = s.vent.stalled ? INK.alarm : INK.ice;
    ctx.fillRect(GAUGE.x, GAUGE.y, (GAUGE.w * s.vent.recover) / s.vent.rest, GAUGE.h);
  }
  ctx.fillStyle = INK.hot;
  ctx.fillRect(threshold - 1, GAUGE.y - 2, 2, GAUGE.h + 4);
}

const DENIALS = {
  cold: ['VENT NEEDS 80 HEAT', '热量不足80，无法排热'],
  overheated: ['OVERHEATED: TOO LATE TO VENT', '已过热：来不及排热'],
  recovering: ['CANNON RESTING', '火炮休整中'],
};
const STALL_NOTICE = 1.5;
const LESSON_TRIES = 3;
const STALL_LINE = ['FLAME BURNED NOTHING: CANNON STALLED', '火焰扑空：火炮熄火'];
function ventLine(s, env) {
  if (s.vent.denied) return [env.t(...DENIALS[s.vent.denied]), INK.alarm];
  if (s.vent.stalled && s.vent.recover > VENT.stall - STALL_NOTICE)
    return [env.t(...STALL_LINE), INK.alarm];
  if (
    s.vent.burns > 0 ||
    s.vent.used >= LESSON_TRIES ||
    s.player.overheated ||
    s.vent.recover > 0 ||
    !fuelInSight(s)
  )
    return null;
  if (s.vent.aimed) return [env.t('PRESS V: BURN IT NOW', '按 V：立即喷火'), INK.hot];
  if (s.vent.ready)
    return [env.t('VENT READY: FLY UNDER A TARGET', '可排热：飞到目标下方'), INK.gold];
  if (s.player.heat >= 65)
    return [
      env.t('HEAT 80+: GET CLOSE, V VENTS A FLAME', '热量80以上：贴近敌机按 V 喷火'),
      INK.gold,
    ];
  return null;
}
export function drawVentPrompt(ctx, s, env) {
  const line = ventLine(s, env);
  if (!line) return;
  ctx.fillStyle = INK.veil;
  ctx.fillRect(120, 63, 240, 16);
  ctx.fillStyle = line[1];
  ctx.fillRect(120, 63, 240, 1);
  ctx.fillRect(120, 78, 240, 1);
  text(ctx, line[0], 240, 66, line[1], 10, 'center');
}
