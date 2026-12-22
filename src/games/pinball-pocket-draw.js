import { background, drawPixelText as text } from '../shared/utils.js';
import {
  TILT_LIMIT,
  TILT_DANGER,
  JOLT_SECONDS,
  NUDGE_HINT_SECONDS,
  NUDGE_NOTES,
  nudgeWouldTilt,
  ballOnTable,
  tiltPercent,
} from './pinball-pocket-nudge.js';

const WOOD = '#24130b';
const WOOD_GRAIN = '#1c0e07';
const WOOD_SHINE = '#2e190f';
const BRASS = '#c99b3b';
const BRASS_LIGHT = '#f4d886';
const BRASS_DARK = '#7a561b';
const FELT = '#1d5b3b';
const FELT_LIGHT = '#27704a';
const FELT_DARK = '#154630';
const FELT_PRINT = '#3f9263';
const IVORY = '#f3e9cf';
const RUBBER = '#c8402f';
const RUBBER_DARK = '#7d241c';
const CHROME = '#c9d1d8';
const CHROME_DARK = '#7f8a94';
const AMBER = '#ffb53a';
const GOLD = '#ffd36b';
const JADE = '#63e0a0';
const ALARM = '#ff5a45';
const GAUGE = { x: 451, y: 134, w: 14, h: 80 };

function line(ctx, ax, ay, bx, by, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
}
function rail(ctx, ax, ay, bx, by, width) {
  line(ctx, ax, ay + 1, bx, by + 1, BRASS_DARK, width + 2);
  line(ctx, ax, ay, bx, by, BRASS, width);
  line(ctx, ax, ay - 1, bx, by - 1, BRASS_LIGHT, 1);
}
function disc(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  for (let row = -radius; row < radius; row += 2) {
    const half = Math.floor(Math.sqrt(Math.max(0, radius * radius - row * row)));
    ctx.fillRect(x - half, y + row, half * 2, 2);
  }
}
const label = (env, value) => (typeof value === 'string' ? value : env.t(value.en, value.zh));

function tableOffset(s) {
  if (s.phase !== 'playing') return [0, 0];
  const shake = s.shake > 0 ? Math.round(Math.sin(s.time * 80) * 3 * s.shake) : 0,
    left = s.jolt.life / JOLT_SECONDS,
    swing = left > 0 ? Math.cos((1 - left) * Math.PI * 3) * left : 0;
  return [Math.round(s.jolt.x * swing), shake + Math.round(s.jolt.y * swing)];
}

function cabinet(ctx) {
  background(ctx, WOOD);
  for (let x = 3; x < 480; x += 7) {
    if (x > 40 && x < 436) continue;
    ctx.fillStyle = x % 3 ? WOOD_GRAIN : WOOD_SHINE;
    ctx.fillRect(x, 24 + ((x * 13) % 30), 1, 250 - ((x * 7) % 40));
  }
  ctx.fillStyle = BRASS_DARK;
  for (const x of [5, 472])
    for (let y = 40; y < 320; y += 62) {
      ctx.fillRect(x, y, 3, 3);
    }
}

function feltBed(ctx, s, env) {
  ctx.fillStyle = BRASS_DARK;
  ctx.fillRect(44, 24, 392, 284);
  ctx.fillStyle = BRASS;
  ctx.fillRect(46, 26, 388, 282);
  ctx.fillStyle = FELT;
  ctx.fillRect(52, 32, 376, 276);
  for (let y = 44; y < 300; y += 11)
    for (let x = 62 + (y % 22 ? 6 : 0); x < 424; x += 12) {
      ctx.fillStyle = (x + y) % 3 ? FELT_LIGHT : FELT_DARK;
      ctx.fillRect(x, y, 2, 1);
    }
  ctx.fillStyle = FELT_DARK;
  ctx.fillRect(404, 117, 24, 191);
  rail(ctx, 51, 306, 51, 31, 5);
  rail(ctx, 429, 306, 429, 31, 5);
  rail(ctx, 51, 31, 429, 31, 5);
  rail(ctx, 57, 211, 139, 284, 7);
  rail(ctx, 391, 211, 341, 284, 7);
  line(ctx, 402, 117, 402, 318, BRASS, 3);
  line(ctx, 401, 117, 401, 318, BRASS_LIGHT, 1);
  rail(ctx, 392, 35, 427, 64, 6);
  text(ctx, 'STAR', 240, 56, FELT_PRINT, 22, 'center');
  text(ctx, env.t('POCKET', '弹球台'), 240, 82, FELT_PRINT, 10, 'center');
  text(ctx, `×${s.multiplier}`, 78, 175, BRASS_LIGHT, 16);
}

function bumpers(ctx, s) {
  for (const b of s.bumpers) {
    disc(ctx, b.x, b.y + 5, 17, FELT_DARK);
    disc(ctx, b.x, b.y, 17, b.cool > 0 ? '#fff3c4' : BRASS);
    disc(ctx, b.x, b.y, 12, b.cool > 0 ? IVORY : b.lit ? AMBER : RUBBER);
    ctx.fillStyle = b.lit || b.cool > 0 ? '#7a3a10' : RUBBER_DARK;
    ctx.fillRect(b.x - 7, b.y - 7, 14, 14);
    ctx.fillStyle = IVORY;
    ctx.fillRect(b.x - 3, b.y - 10, 6, 20);
    ctx.fillRect(b.x - 10, b.y - 3, 20, 6);
    ctx.fillStyle = BRASS_LIGHT;
    ctx.fillRect(b.x - 9, b.y - 15, 6, 2);
    if (b.cool > 0) {
      ctx.fillStyle = '#fff3c4';
      for (const [dx, dy] of [
        [-22, 0],
        [20, 0],
        [0, -22],
        [0, 20],
        [-16, -16],
        [14, -16],
        [-16, 14],
        [14, 14],
      ])
        ctx.fillRect(b.x + dx, b.y + dy, 2, 2);
    }
  }
}

function plunger(ctx) {
  ctx.fillStyle = CHROME_DARK;
  ctx.fillRect(411, 283, 10, 22);
  for (let y = 286; y < 306; y += 5) {
    ctx.fillStyle = CHROME;
    ctx.fillRect(408, y, 16, 2);
  }
  ctx.fillStyle = RUBBER;
  ctx.fillRect(408, 278, 16, 5);
  ctx.fillStyle = IVORY;
  ctx.fillRect(409, 278, 14, 1);
}

function missionInserts(ctx, s, missions) {
  const blink = Math.floor(s.time * 3) % 2 === 0;
  for (let k = 0; k < missions.length; k++) {
    const x = 201 + k * 26,
      current = k === s.mission && !s.jackpotLit,
      lit = s.jackpotLit ? Math.floor(s.time * 6) % missions.length !== k : current && blink;
    ctx.fillStyle = BRASS_DARK;
    ctx.fillRect(x - 7, 193, 14, 11);
    ctx.fillStyle = lit ? (s.jackpotLit ? GOLD : AMBER) : current ? '#7a5a1e' : FELT_DARK;
    ctx.fillRect(x - 6, 194, 12, 9);
    ctx.fillStyle = lit ? '#4a2508' : FELT_PRINT;
    const kind = missions[k].kind;
    if (kind === 'bumper') {
      ctx.fillRect(x - 2, 196, 4, 5);
      ctx.fillRect(x - 3, 197, 6, 3);
    } else if (kind === 'target') ctx.fillRect(x - 4, 197, 8, 3);
    else if (kind === 'rollover') {
      ctx.fillRect(x - 4, 196, 2, 5);
      ctx.fillRect(x + 2, 196, 2, 5);
    } else {
      ctx.fillRect(x - 1, 196, 2, 1);
      ctx.fillRect(x - 2, 197, 4, 2);
      ctx.fillRect(x - 4, 199, 8, 2);
    }
  }
  for (let k = 0; k < 3; k++) {
    const y = 162 - k * 12,
      lit = s.jackpotLit && Math.floor(s.time * 8) % 3 === k;
    ctx.fillStyle = lit ? GOLD : FELT_LIGHT;
    ctx.fillRect(379, y, 2, 2);
    ctx.fillRect(377, y + 2, 6, 2);
    ctx.fillRect(375, y + 4, 10, 2);
  }
}

function fixtures(ctx, s, env) {
  for (let k = 0; k < 2; k++) {
    const x = (k ? 365 : 115) - 8;
    ctx.fillStyle = BRASS_DARK;
    ctx.fillRect(x - 1, 48, 18, 10);
    ctx.fillStyle = s.rollovers[k] ? GOLD : FELT_DARK;
    ctx.fillRect(x, 49, 16, 8);
    if (s.rollovers[k]) {
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(x + 2, 50, 12, 2);
    }
  }
  for (let k = 0; k < 2; k++) {
    const ax = k === 0 ? 150 : 330,
      f = s.flippers[k];
    const bx = ax + 76 * Math.cos(f.angle),
      by = 250 + 76 * Math.sin(f.angle);
    line(ctx, ax, 250, bx, by, s.tilted ? '#3a332c' : RUBBER_DARK, 12);
    line(ctx, ax, 247, bx, by - 3, s.tilted ? '#8d8676' : IVORY, 9);
    line(ctx, ax, 248, bx, by - 2, s.tilted ? '#5c564b' : RUBBER, 2);
    ctx.fillStyle = BRASS_LIGHT;
    ctx.fillRect(ax - 3, 247, 6, 6);
  }
  for (let k = 0; k < 3; k++) {
    if (s.targets[k]) {
      ctx.fillStyle = BRASS_DARK;
      ctx.fillRect(202 + k * 30, 37, 16, 2);
    } else {
      ctx.fillStyle = IVORY;
      ctx.fillRect(202 + k * 30, 34, 16, 7);
      ctx.fillStyle = RUBBER;
      ctx.fillRect(202 + k * 30, 39, 16, 2);
    }
    text(ctx, String(k + 1), 210 + k * 30, 46, '#d9ecd0', 8, 'center');
  }
  line(ctx, 370, 117, 386, 70, CHROME_DARK, 5);
  line(ctx, 386, 70, 338, 42, CHROME_DARK, 5);
  line(ctx, 369, 116, 385, 69, CHROME, 3);
  line(ctx, 385, 69, 338, 41, CHROME, 3);
  ctx.fillStyle = s.rampCool > 0 ? '#fff3c4' : RUBBER;
  for (let x = 375; x < 395; x += 5) ctx.fillRect(x, 117, 3, 2);
  text(ctx, env.t('RAMP', '坡道'), 376, 128, '#f0d9a0', 9, 'center');
  if (s.jackpotLit) {
    ctx.fillStyle = Math.floor(s.time * 5) % 2 ? GOLD : RUBBER;
    for (let x = 372; x < 396; x += 6) ctx.fillRect(x, 108, 4, 4);
  }
  if (s.saveTimer > 0 && !s.ready) {
    ctx.fillStyle = FELT_DARK;
    ctx.fillRect(218, 298, 44, 8);
    ctx.fillStyle = Math.floor(s.time * 4) % 2 ? JADE : '#3fae78';
    ctx.fillRect(220, 300, 40, 4);
  }
}

function chromeBall(ctx, s) {
  const { x, y } = s.ball,
    roll = (x * 0.9 + y * 0.7) / 6;
  ctx.fillStyle = FELT_DARK;
  ctx.fillRect(x - 4, y - 1, 12, 8);
  ctx.fillStyle = CHROME_DARK;
  ctx.fillRect(x - 6, y - 4, 12, 8);
  ctx.fillRect(x - 4, y - 6, 8, 12);
  ctx.fillStyle = CHROME;
  ctx.fillRect(x - 6, y - 4, 11, 6);
  ctx.fillRect(x - 4, y - 6, 7, 9);
  ctx.fillStyle = '#eef3f6';
  ctx.fillRect(x - 3, y - 4, 5, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(
    Math.round(x + Math.cos(roll) * 3) - 1,
    Math.round(y + Math.sin(roll) * 2) - 2,
    2,
    2,
  );
}

function playfield(ctx, s, env, missions) {
  feltBed(ctx, s, env);
  missionInserts(ctx, s, missions);
  bumpers(ctx, s);
  plunger(ctx);
  fixtures(ctx, s, env);
  if (s.tilted) {
    ctx.fillStyle = 'rgba(20, 6, 2, 0.4)';
    ctx.fillRect(52, 32, 376, 276);
  }
  for (let k = 0; k < s.trail.length; k++) {
    ctx.fillStyle = k < 5 ? '#2f7f55' : '#9bd3b0';
    ctx.fillRect(s.trail[k].x - 2, s.trail[k].y - 2, 4, 4);
  }
  for (const p of s.sparks) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
  }
  chromeBall(ctx, s);
  for (const p of s.popups)
    text(ctx, label(env, p.text), p.x, Math.round(p.y), p.color, 10, 'center');
}

function tiltGauge(ctx, s, env) {
  const { x, y, w, h } = GAUGE,
    idle = s.tilted || !ballOnTable(s),
    danger = nudgeWouldTilt(s),
    blink = Math.floor(s.time * 6) % 2 === 0,
    dangerTop = Math.round(h * (1 - TILT_DANGER / TILT_LIMIT)),
    filled = Math.round((h * Math.min(TILT_LIMIT, s.tiltGauge)) / TILT_LIMIT);
  text(ctx, env.t('↑NUDGE', '↑晃台'), 458, 120, idle ? BRASS_DARK : BRASS_LIGHT, 9, 'center');
  ctx.fillStyle = BRASS_DARK;
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = BRASS;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#120a06';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#571812';
  ctx.fillRect(x, y, w, dangerTop);
  if (filled > 0) {
    ctx.fillStyle = s.tilted || danger ? (blink ? ALARM : RUBBER) : AMBER;
    ctx.fillRect(x, y + h - filled, w, filled);
  }
  ctx.fillStyle = '#120a06';
  for (let row = 8; row < h; row += 8) ctx.fillRect(x, y + row, w, 1);
  ctx.fillStyle = IVORY;
  ctx.fillRect(x - 5, y + dangerTop, 4, 1);
  ctx.fillRect(x + w + 1, y + dangerTop, 4, 1);
  const lampOn = s.tilted && s.phase === 'playing';
  ctx.fillStyle = BRASS_DARK;
  ctx.fillRect(438, 222, 40, 18);
  ctx.fillStyle = lampOn ? (blink ? ALARM : '#a82a1e') : '#3a1410';
  ctx.fillRect(439, 223, 38, 16);
  text(ctx, env.t('TILT', '倾斜'), 458, 226, lampOn ? '#fff3c4' : '#8a4a3c', 10, 'center');
  text(ctx, `${tiltPercent(s)}%`, 458, 244, danger || s.tilted ? ALARM : '#d9b56a', 9, 'center');
}

function topLine(s, env) {
  if (s.phase !== 'playing') return null;
  if (s.nudgeNote)
    return { words: label(env, NUDGE_NOTES[s.nudgeNote]), color: '#ff9a7c', size: 11 };
  if (s.tilted)
    return {
      words: env.t('TILT · WAIT FOR THE DRAIN', '倾斜 · 等待弹球落袋'),
      color: Math.floor(s.time * 4) % 2 ? ALARM : '#ff9a7c',
      size: 11,
    };
  if (s.ready) return null;
  if (s.bonus > 0) return { words: env.t('STAR BONUS!', '星星奖励！'), color: GOLD, size: 13 };
  if (ballOnTable(s) && s.nudges === 0 && s.nudgeHint < NUDGE_HINT_SECONDS)
    return {
      words: env.t('↑ / W NUDGE · 3 FAST = TILT', '↑ / W 晃台 · 连晃三次会倾斜'),
      color: '#e9dcc0',
      size: 11,
    };
  return null;
}

function hud(ctx, s, env, missions) {
  text(ctx, `${s.score.toString().padStart(5, '0')}`, 14, 7, BRASS_LIGHT, 13);
  text(ctx, `${s.balls} ${env.t('BALLS', '球')}`, 466, 7, IVORY, 12, 'right');
  const mission = missions[s.mission];
  text(ctx, env.t('MISSION', '任务'), 22, 100, '#d9b56a', 9, 'center');
  const goal = s.jackpotLit ? env.t('RAMP!', '坡道！') : `${s.missionCount}/${mission.need}`;
  text(ctx, goal, 22, 112, s.jackpotLit ? GOLD : BRASS_LIGHT, 10, 'center');
  text(
    ctx,
    env.t(mission.en.split(' ')[0].toUpperCase(), mission.zh.slice(0, 2)),
    22,
    124,
    '#b89a62',
    8,
    'center',
  );
  if (s.combo >= 2) text(ctx, `x${s.combo}`, 458, 100, GOLD, 12, 'center');
  tiltGauge(ctx, s, env);
  if (s.ready) {
    const teach = s.nudges === 0;
    ctx.fillStyle = BRASS;
    ctx.fillRect(113, 185, 254, teach ? 48 : 34);
    ctx.fillStyle = '#1a0d07';
    ctx.fillRect(115, 187, 250, teach ? 44 : 30);
    text(ctx, env.t('SPACE / TAP TO LAUNCH', '空格 / 点击发射'), 240, 197, IVORY, 12, 'center');
    if (teach)
      text(
        ctx,
        env.t('↑ / W NUDGES A BALL ON THE TABLE', '球上台后按 ↑ / W 晃台'),
        240,
        215,
        '#d9b56a',
        9,
        'center',
      );
  }
  const top = topLine(s, env);
  if (top) text(ctx, top.words, 240, 7, top.color, top.size, 'center');
}

export function drawPinball(ctx, s, env, missions) {
  cabinet(ctx);
  const [dx, dy] = tableOffset(s);
  ctx.save();
  ctx.translate(dx, dy);
  playfield(ctx, s, env, missions);
  ctx.restore();
  if (s.flash > 0 && s.phase === 'playing') {
    ctx.fillStyle = `rgba(255, 240, 200, ${Math.min(0.3, s.flash * 0.6).toFixed(3)})`;
    ctx.fillRect(0, 0, 480, 320);
  }
  hud(ctx, s, env, missions);
}
