// Neon Snake header, level select and banners. All text fits the 480 x 320 canvas in EN and ZH.
import { drawPixelText as text } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT, ROWS } from './neon-snake-levels.js';
import { focusLabel, moltLabel, noticeText } from './neon-snake-text.js';
import { CELL, TOP, INK, THEMES, arrow, drawBoard } from './neon-snake-draw.js';
import { menuCell } from './neon-snake-menu.js';
import { moltState } from './neon-snake-molt.js';

const CJK = /[　-鿿＀-￯]/;
const glyphWidth = (ch, size) => (CJK.test(ch) ? size : size * 0.62);
const textWidth = (line, size) => [...line].reduce((sum, ch) => sum + glyphWidth(ch, size), 0);
const PINK = '#ff5fb7';
const CYAN = '#7deaff';
const LIME = '#c9ff7a';
const GOLD = '#ffe45c';
const DIM = '#6f7fa8';

/** Break a line into rows no wider than maxWidth: at spaces for English, anywhere for Chinese. */
export function wrapText(line, maxWidth, size) {
  const rows = [];
  let row = '',
    width = 0;
  for (const word of line.split(/(?<=[ ])|(?=[　-鿿＀-￯])/)) {
    const w = textWidth(word, size);
    if (row && width + w > maxWidth) {
      rows.push(row.trimEnd());
      row = '';
      width = 0;
    }
    row += word;
    width += w;
  }
  rows.push(row.trimEnd());
  return rows;
}

function drawHeader(ctx, s, env) {
  const level = LEVELS[s.level - 1],
    edge = THEMES[level.theme].edge;
  ctx.fillStyle = '#080a16';
  ctx.fillRect(0, 0, 480, 40);
  ctx.fillStyle = `${edge}55`;
  ctx.fillRect(0, 38, 480, 2);
  text(ctx, `${s.level}/${LEVEL_COUNT} ${env.t(level.name.en, level.name.zh)}`, 12, 4, edge, 11);
  text(
    ctx,
    env.t(`FRUIT ${s.stageFruit}/${s.target}`, `果实 ${s.stageFruit}/${s.target}`),
    468,
    4,
    GOLD,
    12,
    'right',
  );
  text(
    ctx,
    env.t(s.calm ? 'C: CALM' : 'C: NORMAL', s.calm ? 'C：舒缓' : 'C：标准'),
    304,
    4,
    s.calm ? CYAN : '#9fb0d6',
    10,
  );
  text(ctx, env.t(`LEN ${s.snake.length}`, `长度 ${s.snake.length}`), 12, 24, LIME, 10);
  if (s.gates.length) {
    text(ctx, Math.floor(s.stageSteps / s.gatePeriod) % 2 === 0 ? 'A' : 'B', 70, 24, '#ffb37a', 10);
    for (let k = 0; k < s.gatePeriod; k++) {
      ctx.fillStyle = k < s.gatePeriod - (s.stageSteps % s.gatePeriod) ? '#ffb37a' : '#2a2f4d';
      ctx.fillRect(82 + k * 7, 26, 5, 5);
    }
  }
  if (s.underpasses.length)
    text(
      ctx,
      s.crossingFrom
        ? env.t('PASS 1/2', '通过 1/2')
        : env.t(`PASS ${s.crossings}`, `通过 ${s.crossings}`),
      125,
      24,
      '#8ff3ff',
      10,
    );
  text(ctx, env.t('FOCUS', '专注'), 235, 2, '#d6dcff', 10, 'center');
  for (let n = 0; n < 10; n++) {
    ctx.fillStyle = '#1b2140';
    ctx.fillRect(185 + n * 10, 16, 9, 6);
    ctx.fillStyle = s.braking ? GOLD : s.brake < 0.1 || s.focusLocked ? '#7a6f8f' : CYAN;
    ctx.fillRect(185 + n * 10, 16, Math.max(0, Math.min(9, s.brake * 100 - n * 10)), 6);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(194, 14, 1, 10);
  text(ctx, env.t(...focusLabel(s)), 235, 27, '#b9c4ec', 10, 'center');
  text(ctx, env.t('NEXT', '下步'), 306, 25, '#8ea0d0', 10);
  for (let n = 0; n < s.queue.length; n++) arrow(ctx, 346 + n * 20, 29, s.queue[n], '#d6fbff', 5);
  drawMolt(ctx, s, env);
}

function drawMolt(ctx, s, env) {
  const ready = moltState(s) === 'ready',
    label = env.t(...moltLabel(s)),
    width = textWidth(label, 10),
    blink = ready && Math.floor((s.time || 0) * 3) % 2 === 0;
  if (ready || s.husk) {
    ctx.fillStyle = s.husk ? '#e6dcff22' : blink ? `${PINK}44` : `${PINK}22`;
    ctx.fillRect(468 - width - 4, 22, width + 8, 15);
  }
  text(ctx, label, 468, 24, s.husk ? '#e6dcff' : ready ? '#ffd1ec' : DIM, 10, 'right');
}

export function noticeBox(s, width) {
  const ready = s.ready > 0 ? readyPanel(LEVELS[s.level - 1]) : null,
    head = s.snake[0],
    edges = [
      { y: 42, row: 0 },
      { y: 300, row: ROWS - 1 },
    ],
    order = head.y < ROWS / 2 ? edges.reverse() : edges,
    open = order.filter((e) => !ready || e.y + 18 <= ready.y || e.y >= ready.y + ready.h),
    clear = open.filter((e) => e.row !== head.y),
    best = clear.find((e) => e.row !== s.food?.y) ?? clear[0] ?? open[0] ?? order[0];
  return { x: Math.round(240 - width / 2), y: best.y, w: Math.round(width), h: 18 };
}

function drawNotice(ctx, s, env) {
  if (!s.notice || s.phase !== 'playing' || s.betweenGardens) return;
  const line = env.t(...noticeText(s.notice.kind)),
    box = noticeBox(s, textWidth(line, 11) + 18),
    good = s.notice.kind === 'hint' || s.notice.kind === 'molt';
  ctx.fillStyle = `${INK}e6`;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = good ? PINK : '#ff8a5c';
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  text(ctx, line, 240, box.y + 3, good ? '#ffe3f4' : '#ffd0b8', 11, 'center');
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = `${PINK}33`;
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#06070fee';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PINK;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = CYAN;
  ctx.fillRect(x + 6, y - 1, 26, 2);
  ctx.fillRect(x + w - 32, y + h - 1, 26, 2);
}

const READY_PANEL = { x: 30, w: 420, h: 76 };
const READY_TOPS = [236, 44, 140];

/** Countdown panel rectangle: the first position that leaves the head, the cells ahead and the fruit visible. */
export function readyPanel(level) {
  const head = level.snake[0],
    cells = [
      ...Array.from({ length: 4 }, (_, i) => ({
        x: head.x + level.direction.x * i,
        y: head.y + level.direction.y * i,
      })),
      ...level.beds[0],
    ];
  const clear = (y) =>
    cells.every((p) => {
      const top = TOP + p.y * CELL;
      return (
        top + CELL <= y ||
        top >= y + READY_PANEL.h ||
        (p.x + 1) * CELL <= READY_PANEL.x ||
        p.x * CELL >= READY_PANEL.x + READY_PANEL.w
      );
    });
  const y = READY_TOPS.find(clear) ?? READY_TOPS[0];
  return { x: READY_PANEL.x, y, w: READY_PANEL.w, h: READY_PANEL.h };
}

function drawReady(ctx, s, env) {
  const level = LEVELS[s.level - 1],
    box = readyPanel(level);
  panel(ctx, box.x, box.y, box.w, box.h);
  text(
    ctx,
    env.t(`LEVEL ${s.level} · ${level.name.en}`, `第${s.level}关 · ${level.name.zh}`),
    240,
    box.y + 7,
    GOLD,
    13,
    'center',
  );
  wrapText(env.t(level.tip.en, level.tip.zh), 390, 11).forEach((row, i) =>
    text(ctx, row, 240, box.y + 28 + i * 14, '#dfe6ff', 11, 'center'),
  );
  text(
    ctx,
    env.t(`Starting in ${Math.ceil(s.ready)}`, `${Math.ceil(s.ready)}秒后开始`),
    240,
    box.y + 61,
    '#8ea0d0',
    10,
    'center',
  );
}

function drawCleared(ctx, s, env) {
  const next = LEVELS[s.level];
  panel(ctx, 58, 128, 364, 106);
  text(ctx, env.t('LEVEL CLEARED', '本关通过'), 240, 141, GOLD, 16, 'center');
  text(
    ctx,
    env.t(`ENTER: ${next.name.en}`, `回车前往：${next.name.zh}`),
    240,
    170,
    '#dfe6ff',
    12,
    'center',
  );
  text(
    ctx,
    env.t('Focus and Molt renew on the next level', '下一关开始时专注补满，蜕皮重置'),
    240,
    192,
    CYAN,
    11,
    'center',
  );
  text(
    ctx,
    env.t('The next level waits for your command', '准备好后再进入下一关'),
    240,
    212,
    '#8ea0d0',
    10,
    'center',
  );
}

function cellLabel(n, unlocked, env) {
  if (n > unlocked) return env.t('LOCKED', '未解锁');
  if (n < unlocked) return env.t('CLEARED', '已通关');
  return n === LEVEL_COUNT ? env.t('FINAL', '最终') : env.t('NEXT', '下一关');
}

export function drawMenu(ctx, menu, env) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, 480, 320);
  ctx.fillStyle = '#00000040';
  for (let y = 1; y < 320; y += 4) ctx.fillRect(0, y, 480, 1);
  text(ctx, env.t('CHOOSE A LEVEL', '选择关卡'), 240, 8, GOLD, 14, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const q = menuCell(n),
      open = n <= menu.unlocked;
    const edge = THEMES[LEVELS[n - 1].theme].edge;
    ctx.fillStyle = open ? `${edge}30` : '#0d0f1c';
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = open ? edge : '#232842';
    ctx.fillRect(q.x, q.y + q.h - 2, q.w, 2);
    text(ctx, String(n), q.x + q.w / 2, q.y + 5, open ? GOLD : '#5a628a', 14, 'center');
    text(
      ctx,
      cellLabel(n, menu.unlocked, env),
      q.x + q.w / 2,
      q.y + 23,
      open ? '#d6fbff' : '#5a628a',
      9,
      'center',
    );
    if (n === menu.cursor) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(q.x - 1, q.y - 1, q.w + 2, q.h + 2);
    }
  }
  const chosen = LEVELS[menu.cursor - 1],
    top = menuCell(LEVEL_COUNT).y + 48;
  text(
    ctx,
    `${menu.cursor}. ${env.t(chosen.name.en, chosen.name.zh)}`,
    240,
    top,
    GOLD,
    13,
    'center',
  );
  wrapText(env.t(chosen.tip.en, chosen.tip.zh), 440, 11).forEach((row, i) =>
    text(ctx, row, 240, top + 20 + i * 14, '#dfe6ff', 11, 'center'),
  );
  text(
    ctx,
    env.t('Arrows move · Enter or tap starts', '方向键移动 · 回车或点按开始'),
    240,
    300,
    '#8ea0d0',
    10,
    'center',
  );
}

export function drawGame(ctx, s, env, menu) {
  if (menu) {
    drawMenu(ctx, menu, env);
    return;
  }
  drawBoard(ctx, s, LEVELS[s.level - 1].theme);
  drawHeader(ctx, s, env);
  if (s.ready > 0) drawReady(ctx, s, env);
  if (s.betweenGardens) drawCleared(ctx, s, env);
  drawNotice(ctx, s, env);
}
