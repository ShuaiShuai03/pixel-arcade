// Blockfall drawing: the well, side panels, level tip and the level select.
import { drawPixelText as text, clamp, pixelSprite } from '../shared/utils.js';
import { SHAPES } from './blockfall-board.js';
import { LEVELS, LEVEL_COUNT } from './blockfall-levels.js';
import { menuCell } from './blockfall-menu.js';
import {
  CONTACT_LIMIT,
  LOCK,
  HOIST_CHARGES,
  HOIST_TIME,
  grounded,
  landingY,
  piecesLeft,
  riseLeft,
  hoistRefusal,
  hoistHint,
} from './blockfall-rules.js';
import { goalLabel, progressLabel, wrapText, hoistNote, HOIST_PROMPT } from './blockfall-text.js';
import { WELL, drawFx } from './blockfall-fx.js';
import {
  INK,
  drawSky,
  drawPlate,
  drawHazardFrame,
  drawCrane,
  drawCable,
} from './blockfall-site.js';

const STEEL = Object.freeze([
  null,
  ['#f2c230', '#ffe78a', '#b08412'],
  ['#ee8434', '#ffb878', '#ad5218'],
  ['#cf5c84', '#f29cb6', '#8f3355'],
  ['#7fc06a', '#b9e89c', '#4a843c'],
  ['#e0503e', '#ff9078', '#9c2c22'],
  ['#5fa3dc', '#a4d2f5', '#346ba3'],
  ['#b58ee0', '#dcc4f7', '#7953aa'],
  ['#a4492f', '#d57e58', '#6a2a1b'],
  ['#7b7080', '#a59aa9', '#4d4452'],
]);
const X = WELL.x,
  Y = WELL.y,
  CELL = WELL.cell,
  NOTE_INK = Object.freeze({
    ready: INK.cream,
    reeling: INK.amber,
    earned: INK.good,
    empty: INK.rust,
    top: INK.rust,
    blocked: INK.rust,
  }),
  HOOK = Object.freeze([
    '..###....',
    '..#.#....',
    '..###....',
    '...#.....',
    '...#.....',
    '...####..',
    '......#..',
    '#.....#..',
    '#.....#..',
    '##...##..',
    '.#####...',
  ]),
  STILL = Object.freeze({ time: 0, particles: Object.freeze([]), pip: 0, jolt: 0 });
export const TIP_BOX = Object.freeze({ x: 333, y: 162, width: 132, size: 12, step: 14, lines: 8 });

function tile(ctx, value, x, y, size = CELL, active = false) {
  const [base, light, dark] = STEEL[value];
  ctx.fillStyle = active ? '#fff5d6' : '#140b13';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = base;
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
  ctx.fillStyle = light;
  ctx.fillRect(x + 1, y + 1, size - 2, 2);
  ctx.fillStyle = dark;
  ctx.fillRect(x + 1, y + size - 3, size - 2, 2);
  if (value === 8) {
    ctx.fillStyle = '#fbe6b4';
    for (let n = 0; n < 4; n++) {
      ctx.fillRect(x + 3 + n * 2, y + 3 + n * 2, 2, 2);
      ctx.fillRect(x + size - 5 - n * 2, y + 3 + n * 2, 2, 2);
    }
  } else if (value === 9) {
    ctx.fillRect(x + 3, y + 5, 3, 1);
    ctx.fillRect(x + 5, y + 6, 1, 3);
    ctx.fillRect(x + 6, y + 8, size - 10, 1);
    ctx.fillStyle = light;
    ctx.fillRect(x + size - 5, y + 5, 2, 1);
  } else {
    ctx.fillRect(x + 1, y + 6, size - 2, 1);
    ctx.fillRect(x + 3, y + 4, 2, 2);
    ctx.fillRect(x + size - 5, y + 4, 2, 2);
    ctx.fillRect(x + 3, y + 8, 2, 2);
    ctx.fillRect(x + size - 5, y + 8, 2, 2);
    ctx.fillStyle = light;
    ctx.fillRect(x + 3, y + 4, 1, 1);
    ctx.fillRect(x + size - 5, y + 4, 1, 1);
  }
}
function preview(ctx, name, x, y, size) {
  if (!name) return;
  const cells = SHAPES[name].flatMap((r, py) => r.flatMap((v, px) => (v ? [{ v, px, py }] : []))),
    minX = Math.min(...cells.map((c) => c.px)),
    minY = Math.min(...cells.map((c) => c.py));
  for (const c of cells) tile(ctx, c.v, x + (c.px - minX) * size, y + (c.py - minY) * size, size);
}
function drawHoist(ctx, s, env, fx) {
  const ready = hoistRefusal(s) === null,
    jolt = fx.jolt > 0 ? (Math.floor(fx.jolt * 40) % 2 ? 1 : -1) : 0;
  ctx.fillStyle = INK.plateEdge;
  for (let x = 18; x < 138; x += 8) ctx.fillRect(x, 220, 4, 1);
  text(ctx, env.t('HOIST V', '吊车 V'), 18, 226, ready ? INK.amber : INK.muted, 12);
  for (let n = 0; n < HOIST_CHARGES; n++) {
    const full = n < s.hoists,
      fresh = full && n === s.hoists - 1 && fx.pip > 0 && Math.floor(fx.pip * 12) % 2 === 0;
    pixelSprite(ctx, HOOK, 86 + n * 16 + jolt, 226, 1, {
      '#': fresh ? '#fff6c8' : full ? INK.hazard : '#6a4c5c',
    });
  }
  const note = hoistNote(s);
  if (note) text(ctx, env.t(note.text[0], note.text[1]), 18, 243, NOTE_INK[note.key], 12);
}
function drawLeftPanel(ctx, s, env, fx) {
  const level = LEVELS[s.level - 1],
    goal = goalLabel(level),
    progress = progressLabel(s),
    left = piecesLeft(s);
  drawPlate(ctx, 10, 17, 137, 270);
  text(ctx, env.t('BLOCKFALL', '方块降临'), 18, 24, INK.amber, 14);
  text(ctx, `${s.level}/${LEVEL_COUNT}`, 18, 42, INK.cream, 24);
  text(ctx, env.t(level.name.en, level.name.zh), 18, 70, INK.muted, 12);
  text(ctx, env.t(goal[0], goal[1]), 18, 87, INK.amber, 12);
  text(ctx, env.t(progress[0], progress[1]), 18, 104, INK.cream, 14);
  if (left !== null) text(ctx, env.t(`PIECES ${left}`, `方块 ${left}`), 18, 123, INK.cream, 12);
  const rise = riseLeft(s);
  if (rise !== null)
    text(
      ctx,
      env.t(`▲ RISE IN ${rise}`, `▲ ${rise}块后抬升`),
      18,
      left === null ? 123 : 137,
      rise <= 1 ? INK.rust : INK.muted,
      left === null ? 12 : 10,
    );
  text(ctx, env.t('HOLD', '暂存'), 18, 151, INK.label, 12);
  preview(ctx, s.hold, 26, 167, 16);
  if (!s.hold) text(ctx, '—', 34, 170, INK.plateEdge, 22);
  const note =
    s.ready > 0
      ? env.t('GET READY', '准备')
      : s.rearm
        ? env.t('RELEASE TO READY', '松开操作键以继续')
        : s.holdUsed
          ? env.t('LOCK TO REFILL', '锁定后可再用')
          : env.t('ONCE PER LOCK', '每次锁定前一次');
  text(ctx, note, 18, 203, INK.muted, 12);
  drawHoist(ctx, s, env, fx);
  text(ctx, env.t('X ↺ RETRY', 'X ↺ 重试城区'), 18, 268, INK.label, 12);
}
function drawRightPanel(ctx, s, env) {
  drawPlate(ctx, 325, 17, 145, 270);
  text(ctx, env.t('NEXT', '接下来'), 335, 25, INK.label, 12);
  s.preview.forEach((name, n) => {
    text(ctx, String(n + 1), 335, 48 + n * 36, INK.muted, 12);
    preview(ctx, name, 358, 46 + n * 36, n ? 14 : 16);
  });
  text(ctx, env.t('TIP', '提示'), 335, TIP_BOX.y - 18, INK.label, 12);
  const tip = LEVELS[s.level - 1].tip;
  wrapText(env.t(tip.en, tip.zh), TIP_BOX.width, TIP_BOX.size).forEach((line, i) =>
    text(ctx, line, TIP_BOX.x, TIP_BOX.y + i * TIP_BOX.step, INK.cream, TIP_BOX.size),
  );
}
function span(matrix) {
  const cells = matrix.flatMap((r, y) => r.flatMap((v, x) => (v ? [{ x, y }] : [])));
  return {
    left: Math.min(...cells.map((c) => c.x)),
    right: Math.max(...cells.map((c) => c.x)),
    top: Math.min(...cells.map((c) => c.y)),
  };
}
function pieceDrop(s) {
  if (s.hoistTimer > 0) {
    const k = clamp(s.hoistTimer / HOIST_TIME, 0, 1);
    return s.hoistFrom * CELL * k * k;
  }
  return grounded(s) ? 0 : clamp(s.fall, 0, 1) * CELL;
}
function drawHook(ctx, s) {
  if (!s.piece) {
    drawCable(ctx, X + 5 * CELL, Y + 2, false);
    return;
  }
  const box = span(s.piece.matrix),
    centre = X + (s.piece.x + (box.left + box.right + 1) / 2) * CELL,
    top = Y + (s.piece.y + box.top) * CELL + pieceDrop(s);
  drawCable(ctx, centre, top - 4, s.hoistTimer > 0);
}
function drawWell(ctx, s, playing) {
  drawHazardFrame(ctx, X - 4, Y - 4, 148, 288);
  ctx.fillStyle = INK.pit;
  ctx.fillRect(X, Y, 140, 280);
  ctx.fillStyle = INK.grid;
  for (let x = 1; x < 10; x++) ctx.fillRect(X + x * CELL, Y, 1, 280);
  for (let y = 1; y < 20; y++) ctx.fillRect(X, Y + y * CELL, 140, 1);
  const quake = playing && s.heaveFx > 0.08 ? (Math.floor(s.heaveFx * 40) % 2 ? 1 : -1) : 0;
  ctx.save();
  ctx.translate(0, quake);
  s.board.forEach((r, y) =>
    r.forEach((v, x) => {
      if (v) tile(ctx, v, X + x * CELL, Y + y * CELL);
    }),
  );
  if (s.piece) drawPiece(ctx, s);
  ctx.restore();
  for (const row of s.clearing) {
    ctx.fillStyle = Math.floor(s.clearTimer * 45) % 2 ? '#fff3c4e6' : '#ffb347b0';
    ctx.fillRect(X, Y + row * CELL, 140, CELL);
  }
  // A rising row shoves up from the floor: a dust band lights the bottom of the well.
  if (playing && s.heaveFx > 0) {
    ctx.fillStyle = '#e8c48e';
    const h = Math.ceil((s.heaveFx / 0.35) * CELL);
    ctx.fillRect(X, Y + 280 - h, 140, 2);
    for (let x = 6; x < 140; x += 17) ctx.fillRect(X + x, Y + 278 - h, 3, 3);
  }
  const warn = riseLeft(s);
  if (warn !== null && warn <= 1) {
    ctx.fillStyle = INK.rust;
    for (let x = 4; x < 140; x += 14) ctx.fillRect(X + x, Y + 281, 6, 2);
  }
  ctx.fillStyle = '#2c1a26';
  ctx.fillRect(X, 309, 140, 4);
  ctx.fillStyle = s.contactAge >= CONTACT_LIMIT ? '#ff7a52' : INK.amber;
  ctx.fillRect(
    X,
    309,
    140 *
      clamp(s.touched ? Math.max(s.groundedTime / LOCK, s.contactAge / CONTACT_LIMIT) : 0, 0, 1),
    4,
  );
}
function drawPiece(ctx, s) {
  const ghost = landingY(s),
    offset = pieceDrop(s);
  s.piece.matrix.forEach((r, y) =>
    r.forEach((v, x) => {
      if (!v) return;
      if (ghost + y >= 0) {
        ctx.strokeStyle = '#fbe6b4';
        ctx.lineWidth = 1;
        ctx.strokeRect(
          X + (s.piece.x + x) * CELL + 2,
          Y + (ghost + y) * CELL + 2,
          CELL - 4,
          CELL - 4,
        );
        ctx.fillStyle = STEEL[v][0];
        ctx.fillRect(X + (s.piece.x + x) * CELL + 5, Y + (ghost + y) * CELL + 6, 4, 2);
      }
      if (s.piece.y + y >= 0)
        tile(ctx, v, X + (s.piece.x + x) * CELL, Y + (s.piece.y + y) * CELL + offset, CELL, true);
    }),
  );
}
function drawBanner(ctx, y, h) {
  ctx.fillStyle = '#190f1ff0';
  ctx.fillRect(X, y, 140, h);
  ctx.fillStyle = INK.hazard;
  ctx.fillRect(X, y, 140, 1);
  ctx.fillRect(X, y + h - 1, 140, 1);
}
export function drawGame(ctx, s, env, fx = STILL) {
  const playing = s.phase === 'playing';
  drawSky(ctx, s.level, fx.time);
  drawCrane(ctx, fx.time);
  drawLeftPanel(ctx, s, env, fx);
  drawWell(ctx, s, playing);
  drawRightPanel(ctx, s, env);
  drawHook(ctx, s);
  if (playing) drawFx(ctx, fx);
  if (hoistHint(s)) {
    drawBanner(ctx, Y + 1, 16);
    text(ctx, env.t(HOIST_PROMPT[0], HOIST_PROMPT[1]), X + 70, Y + 3, INK.amber, 12, 'center');
  }
  if (s.litTimer > 0) {
    drawBanner(ctx, Y + 108, 58);
    text(ctx, env.t('DISTRICT LIT', '城区已点亮'), X + 70, Y + 122, INK.amber, 12, 'center');
    text(ctx, env.t('NEXT →', '下一区→'), X + 70, Y + 143, INK.cream, 12, 'center');
  }
}
export function drawMenu(ctx, menu, env, fx = STILL) {
  drawSky(ctx, menu.cursor, fx.time);
  ctx.fillStyle = '#190f1fb8';
  ctx.fillRect(0, 0, 480, 320);
  text(ctx, env.t('CHOOSE A DISTRICT', '选择城区'), 240, 10, INK.amber, 14, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const c = menuCell(n),
      open = n <= menu.unlocked;
    ctx.fillStyle = n === menu.cursor ? INK.hazard : open ? '#8a5560' : '#3a2532';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = open ? '#2c1a2c' : '#1c1220';
    ctx.fillRect(c.x + 2, c.y + 2, c.w - 4, c.h - 4);
    text(ctx, String(n), c.x + c.w / 2, c.y + 4, open ? INK.cream : '#7a5f6c', 16, 'center');
    text(
      ctx,
      open ? (n < menu.unlocked ? '✓' : '▶') : '—',
      c.x + c.w / 2,
      c.y + 20,
      open ? INK.amber : '#7a5f6c',
      10,
      'center',
    );
  }
  const level = LEVELS[menu.cursor - 1],
    goal = goalLabel(level);
  text(ctx, `${menu.cursor}. ${env.t(level.name.en, level.name.zh)}`, 18, 232, INK.amber, 14);
  text(ctx, env.t(goal[0], goal[1]), 18, 252, INK.label, 12);
  const tip = wrapText(env.t(level.tip.en, level.tip.zh), 444, 12);
  tip.forEach((line, i) => text(ctx, line, 18, 270 + i * 14, INK.cream, 12));
  text(
    ctx,
    env.t('ARROWS · SPACE / TAP', '方向键 · 空格 / 点按'),
    462,
    301,
    INK.muted,
    12,
    'right',
  );
}
