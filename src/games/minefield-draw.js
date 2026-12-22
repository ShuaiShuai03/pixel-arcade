// Rendering for the field, its HUD, the notice bar, and the field-select menu.
import { background, drawPixelText as text } from '../shared/utils.js';
import { clueCells } from './minefield-field.js';
import { cellName } from './minefield-solver.js';
import { LEVEL_COUNT, LEVELS, levelOf } from './minefield-levels.js';
import { MENU_COLUMNS, menuCell } from './minefield-menu.js';
import { MODE_BUTTON, TAP_MODES, placedFlags } from './minefield-actions.js';
import { CORE_BONUS, coreReady } from './minefield-core.js';
import { CORE_LIFT_TIME, DRILL_TIME, RING_TIME, STAMP_TIME, createFx } from './minefield-fx.js';

const INK = '#33261a';
const INK_SOFT = '#6f5a3b';
const PAPER_OPEN = '#f5ecd2';
const PAPER_BAND = '#d8c391';
const PAPER_CARD = '#efe3c2';
const COVER = '#cbb580';
const COVER_LIGHT = '#e6d6a6';
const COVER_DARK = '#876c41';
const HATCH = '#9a8052';
const RUBBLE = '#9d988b';
const RUBBLE_DARK = '#59544a';
const RUST = '#a8321f';
const TEAL = '#1c7568';
const BLUE = '#1f5a94';
const DUST = '#a88d5c';
const NUMBER_INKS = Object.freeze([
  '#7d6d50',
  '#1f5a94',
  '#2a7338',
  '#a8321f',
  '#5a3d94',
  '#85560f',
  '#12757a',
  '#8a2c66',
  '#262019',
]);
const PAPERS = Object.freeze(['#e6d6ab', '#dcd7ad', '#d9d8c2', '#e5cf9c', '#dfd3bf', '#e9d0b0']);
const CONTOURS = Object.freeze(['#c6ad76', '#b7b582', '#b1b49a', '#c8a866', '#bdac90', '#cda67e']);
const CONTOURS_FAINT = '#e2d3ab';
const SECTOR_INKS = Object.freeze(['#6b4a12', '#1c6558', '#2d4f8f', '#8f2d4a']);
const CORE_STRATA = Object.freeze([
  ['#c9a56a', 0, 24],
  ['#8f5a32', 5, 4],
  ['#6d7078', 13, 3],
  ['#e9d6a2', 19, 3],
]);
const LINE_WIDTH = 460;
const NOTICE_LINES = 2;
const COMPASS = Object.freeze({ x: 438, y: 259, r: 17 });
const IDLE_FX = createFx();
const glyphWidth = (ch) => (ch.charCodeAt(0) > 255 ? 10 : 6);
const textWidth = (str) => [...str].reduce((sum, ch) => sum + glyphWidth(ch), 0);

/** Wraps 10px notice text to the 480px canvas: at spaces in English, anywhere in Chinese. */
export function noticeLines(message, lang) {
  const tokens = lang === 'zh' ? [...message] : message.split(/(?<= )/),
    lines = [];
  let line = '';
  for (const token of tokens) {
    if (line && textWidth((line + token).trimEnd()) > LINE_WIDTH) {
      lines.push(line.trim());
      line = '';
    }
    line += token;
  }
  lines.push(line.trim());
  return lines;
}

export const noticeFits = (message, lang) => {
  const lines = noticeLines(message, lang);
  return lines.length <= NOTICE_LINES && lines.every((v) => textWidth(v) <= LINE_WIDTH);
};

const contourCache = new Map();
function contoursOf(level) {
  if (contourCache.has(level)) return contourCache.get(level);
  let seed = Math.imul(level, 0x9e3779b1) >>> 0;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rings = [];
  for (let hill = 0; hill < 3; hill++) {
    const cx = 40 + next() * 400,
      cy = 50 + next() * 220,
      lobes = next() * Math.PI * 2,
      ripple = next() * Math.PI * 2,
      squash = 0.7 + next() * 0.5;
    for (let n = 1; n <= 6; n++) {
      const radius = n * 19 + next() * 5,
        points = [];
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2,
          wobble = 1 + 0.13 * Math.sin(3 * a + lobes) + 0.07 * Math.sin(5 * a + ripple + n);
        points.push([
          Math.round(cx + Math.cos(a) * radius * wobble),
          Math.round(cy + Math.sin(a) * radius * wobble * squash),
        ]);
      }
      rings.push({ points, bold: n % 3 === 0 });
    }
  }
  contourCache.set(level, rings);
  return rings;
}

function drawContours(ctx, level, color) {
  ctx.strokeStyle = color;
  for (const ring of contoursOf(level)) {
    ctx.lineWidth = ring.bold ? 2 : 1;
    ctx.beginPath();
    ring.points.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}

function polygon(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function drawCompass(ctx, cx, cy, r, time) {
  ctx.strokeStyle = INK_SOFT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = INK_SOFT;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(cy + Math.sin(a) * r) - 1, 2, 2);
  }
  polygon(ctx, [
    [cx - r + 4, cy],
    [cx, cy - 3],
    [cx + r - 4, cy],
    [cx, cy + 3],
  ]);
  ctx.fillStyle = INK;
  polygon(ctx, [
    [cx, cy - r + 2],
    [cx + 4, cy],
    [cx, cy + r - 2],
    [cx - 4, cy],
  ]);
  ctx.fillStyle = PAPER_OPEN;
  polygon(ctx, [
    [cx, cy + r - 5],
    [cx + 2, cy + 1],
    [cx - 2, cy + 1],
  ]);
  const sway = 0.2 * Math.sin(time * 1.3) + 0.06 * Math.sin(time * 4.1);
  ctx.strokeStyle = RUST;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(sway) * (r - 4), cy - Math.cos(sway) * (r - 4));
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = PAPER_OPEN;
  ctx.fillRect(cx - 1, cy - 1, 2, 2);
  text(ctx, 'N', cx, cy - r - 11, INK, 9, 'center');
}

/** A cross sensor wears a plus: centred while covered or blank, in the corner beside its number. */
function crossMark(ctx, x, y, c, corner, open) {
  const cx = corner ? x + 4 : x + c / 2,
    cy = corner ? y + 4 : y + c / 2,
    arm = corner ? 2 : 5;
  if (!open) {
    ctx.fillStyle = COVER_LIGHT;
    ctx.fillRect(cx - arm - 2, cy - arm - 2, arm * 2 + 4, arm * 2 + 4);
  }
  ctx.fillStyle = open ? RUST : '#6a3410';
  ctx.fillRect(cx - arm, cy - 1, arm * 2, 2);
  ctx.fillRect(cx - 1, cy - arm, 2, arm * 2);
}

function tileOrigin(s, i) {
  const l = s.layout;
  return [l.x + (i % s.width) * l.cell, l.y + Math.floor(i / s.width) * l.cell, l.cell];
}

function drawGround(ctx, s, i) {
  const [x, y, c] = tileOrigin(s, i);
  if (!s.mask[i]) {
    ctx.fillStyle = RUBBLE;
    ctx.fillRect(x + 1, y + 1, c - 2, c - 2);
    ctx.fillStyle = '#7f7a6d';
    ctx.fillRect(x + 4, y + c - 7, 4, 3);
    ctx.fillRect(x + c - 8, y + 4, 3, 3);
    ctx.fillRect(x + c - 7, y + c - 6, 3, 2);
    ctx.strokeStyle = RUBBLE_DARK;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + c - 7);
    ctx.lineTo(x + c / 2, y + 6);
    ctx.lineTo(x + c - 6, y + c - 7);
    ctx.closePath();
    ctx.stroke();
    return;
  }
  if (s.revealed[i]) {
    ctx.fillStyle = PAPER_OPEN;
    ctx.fillRect(x + 1, y + 1, c - 2, c - 2);
    return;
  }
  ctx.fillStyle = COVER;
  ctx.fillRect(x + 1, y + 1, c - 2, c - 2);
  ctx.strokeStyle = HATCH;
  ctx.beginPath();
  const low = 3,
    high = c - 4;
  for (let d = low * 2 + 2; d <= high * 2 - 2; d += 5) {
    const near = Math.max(low, d - high);
    ctx.moveTo(x + near, y + d - near);
    ctx.lineTo(x + d - near, y + near);
  }
  ctx.stroke();
  ctx.fillStyle = COVER_LIGHT;
  ctx.fillRect(x + 1, y + 1, c - 2, 2);
  ctx.fillRect(x + 1, y + 1, 2, c - 2);
  ctx.fillStyle = COVER_DARK;
  ctx.fillRect(x + 1, y + c - 3, c - 2, 2);
  ctx.fillRect(x + c - 3, y + 1, 2, c - 2);
}

function drawSplit(ctx, s, i, x, y, c) {
  const [first, second] = s.samples[i];
  if (s.cross[i]) {
    const top = y + Math.floor(c / 2) - 4,
      left = x + Math.round(c * 0.31),
      right = x + Math.round(c * 0.66);
    text(ctx, String(first), left, top, NUMBER_INKS[first] ?? INK, 12, 'center');
    text(ctx, String(second), right, top, NUMBER_INKS[second] ?? INK, 12, 'center');
    ctx.fillStyle = INK;
    ctx.fillRect(left - 4, y + c - 4, 9, 2);
    ctx.fillRect(x + c - 4, top, 2, 11);
    return;
  }
  const half = Math.floor(c * 0.32),
    dx = x + c - half - 1,
    dy = y + c - half - 1;
  text(
    ctx,
    String(first),
    x + Math.round(c * 0.3),
    y + 2,
    NUMBER_INKS[first] ?? INK,
    c >= 26 ? 14 : 12,
    'center',
  );
  ctx.fillStyle = NUMBER_INKS[second] ?? INK;
  polygon(ctx, [
    [dx, dy - half],
    [dx + half, dy],
    [dx, dy + half],
    [dx - half, dy],
  ]);
  text(ctx, String(second), dx, dy - Math.floor((half + 3) / 2), PAPER_OPEN, half + 2, 'center');
}

function drawDrill(ctx, x, y, c, time, age) {
  const cx = x + Math.floor(c / 2),
    cy = y + Math.floor(c / 2),
    bob = Math.floor(age / 0.08) % 2,
    spin = Math.floor(time / 0.05) % 3;
  ctx.fillStyle = INK;
  ctx.fillRect(cx - 6, cy + 2, 12, 5);
  ctx.fillRect(cx - 4, cy + 1, 8, 7);
  ctx.fillStyle = '#6c6a66';
  ctx.fillRect(cx - 3, y + 2 + bob, 6, cy - y);
  ctx.fillStyle = '#d9d5c9';
  for (let k = 0; k < 4; k++)
    ctx.fillRect(cx - 3 + ((k + spin) % 3) * 2, y + 3 + bob + k * 3, 2, 2);
  ctx.fillStyle = '#3f3d3a';
  ctx.fillRect(cx - 5, y + 1 + bob, 10, 2);
}

function drawCoreTube(ctx, x, y, full) {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, 10, 26);
  if (!full) {
    ctx.fillStyle = PAPER_BAND;
    ctx.fillRect(x + 1, y + 1, 8, 24);
    ctx.fillStyle = INK_SOFT;
    ctx.fillRect(x + 4, y + 12, 2, 2);
    return;
  }
  for (const [color, top, height] of CORE_STRATA) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1 + top, 8, height);
  }
  ctx.fillStyle = '#f6e8bd';
  ctx.fillRect(x + 2, y + 1, 1, 24);
}

function drawFlag(ctx, x, y, c, verified) {
  ctx.fillStyle = COVER_LIGHT;
  ctx.fillRect(x + Math.floor(c / 2) - 8, y + 4, 16, c - 8);
  ctx.fillStyle = INK;
  ctx.fillRect(x + Math.floor(c / 2) - 4, y + 6, 2, c - 11);
  ctx.fillRect(x + Math.floor(c / 2) - 7, y + c - 7, 10, 2);
  ctx.fillStyle = verified ? TEAL : RUST;
  ctx.beginPath();
  ctx.moveTo(x + c / 2 - 2, y + 6);
  ctx.lineTo(x + c / 2 + 6, y + 9);
  ctx.lineTo(x + c / 2 - 2, y + 13);
  ctx.fill();
  if (!verified) return;
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 3, y + 3, c - 6, c - 6);
  ctx.lineWidth = 1;
}

function drawTile(ctx, s, i, drilling) {
  if (!s.mask[i]) return;
  const [x, y, c] = tileOrigin(s, i),
    open = s.revealed[i],
    clue = open ? s.field.numbers[i] : 0;
  if (open && clue && drilling) drawDrill(ctx, x, y, c, drilling.time, drilling.age);
  else if (open && clue && s.samples[i]) drawSplit(ctx, s, i, x, y, c);
  else if (open && clue)
    text(ctx, String(clue), x + c / 2, y + (c - 20) / 2, NUMBER_INKS[clue], 18, 'center');
  else if (open && !s.cross[i]) {
    ctx.fillStyle = '#cdbb8e';
    ctx.fillRect(x + c / 2 - 1, y + c / 2 - 1, 2, 2);
  }
  if (s.cross[i]) crossMark(ctx, x, y, c, open && clue > 0, open);
  if (s.flags[i]) drawFlag(ctx, x, y, c, s.verified[i]);
  else if (s.questions[i]) {
    ctx.fillStyle = COVER_LIGHT;
    ctx.fillRect(x + Math.floor(c / 2) - 6, y + Math.floor((c - 20) / 2), 12, 20);
    text(ctx, '?', x + c / 2, y + (c - 20) / 2, INK, 18, 'center');
  }
}

function drawStain(ctx, s, i) {
  const [x, y, c] = tileOrigin(s, i),
    cx = x + c / 2,
    cy = y + c / 2;
  let seed = Math.imul(i + 7, 0x85ebca6b) >>> 0;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const blot = [];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2,
      reach = c * (0.62 + next() * 0.34);
    blot.push([Math.round(cx + Math.cos(a) * reach), Math.round(cy + Math.sin(a) * reach)]);
  }
  ctx.fillStyle = '#8f2a1cb8';
  polygon(ctx, blot);
  ctx.fillStyle = '#6f1c12d8';
  polygon(
    ctx,
    blot.map(([px, py]) => [Math.round(cx + (px - cx) * 0.6), Math.round(cy + (py - cy) * 0.6)]),
  );
  ctx.fillStyle = '#8f2a1c';
  for (let k = 0; k < 7; k++) {
    const a = next() * Math.PI * 2,
      reach = c * (1.05 + next() * 0.45),
      size = 2 + Math.floor(next() * 2);
    ctx.fillRect(
      Math.round(cx + Math.cos(a) * reach),
      Math.round(cy + Math.sin(a) * reach),
      size,
      size,
    );
  }
}

function drawMine(ctx, s, i) {
  const [x, y, c] = tileOrigin(s, i),
    hit = s.triggered.includes(i);
  ctx.fillStyle = hit ? '#1b1410' : INK;
  ctx.beginPath();
  ctx.arc(x + c / 2, y + c / 2, c * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x + c / 2 - 1, y + 5, 2, c - 10);
  ctx.fillRect(x + 5, y + c / 2 - 1, c - 10, 2);
  ctx.fillStyle = hit ? '#f3c9a0' : PAPER_OPEN;
  ctx.fillRect(x + c / 2 - 2, y + c / 2 - 2, 2, 2);
}

function drawFrame(ctx, s) {
  const l = s.layout,
    w = s.width * l.cell,
    h = s.height * l.cell;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(l.x - 3.5, l.y - 3.5, w + 7, h + 7);
  ctx.fillStyle = INK;
  for (let n = 0; n <= s.width; n++) {
    const long = n % 5 === 0 ? 3 : 2;
    ctx.fillRect(l.x + n * l.cell - (n === s.width ? 1 : 0), l.y - 3 - long, 1, long);
    ctx.fillRect(l.x + n * l.cell - (n === s.width ? 1 : 0), l.y + h + 3, 1, long);
  }
  for (let n = 0; n <= s.height; n++) {
    const long = n % 5 === 0 ? 3 : 2;
    ctx.fillRect(l.x - 3 - long, l.y + n * l.cell - (n === s.height ? 1 : 0), long, 1);
    ctx.fillRect(l.x + w + 3, l.y + n * l.cell - (n === s.height ? 1 : 0), long, 1);
  }
}

function drawSectors(ctx, s, env) {
  const l = s.layout;
  s.regions.forEach((r, n) => {
    const cols = r.cells.map((i) => i % s.width),
      first = Math.min(...cols),
      last = Math.max(...cols),
      total = s.field ? r.total : '?';
    text(
      ctx,
      env.t(`S${n + 1}: ${total} ${total === 1 ? 'mine' : 'mines'}`, `${n + 1}区：${total}雷`),
      l.x + ((first + last + 1) / 2) * l.cell,
      l.y - 15,
      SECTOR_INKS[n % SECTOR_INKS.length],
      10,
      'center',
    );
    if (n === s.regions.length - 1) return;
    ctx.fillStyle = INK;
    for (let y = l.y; y < l.y + s.height * l.cell; y += 7)
      ctx.fillRect(l.x + (last + 1) * l.cell - 1, y, 2, 4);
  });
}

function drawCorePrompt(ctx, s, env) {
  if (s.phase !== 'playing' || s.betweenStages || !s.field || s.cores <= 0) return;
  const name = cellName(s.cursor, s.width);
  if (coreReady(s))
    text(
      ctx,
      s.cross[s.cursor]
        ? env.t(`B: core sample ${name} splits row / column`, `B：在${name}取岩芯，拆分横向/纵向`)
        : env.t(
            `B: core sample ${name} splits sides / corners`,
            `B：在${name}取岩芯，拆分正向/斜角`,
          ),
      226,
      32,
      RUST,
      10,
      'center',
    );
  else if (!s.samples.some(Boolean))
    text(
      ctx,
      env.t('B on a number takes a core sample', '选中数字按B可取岩芯'),
      226,
      32,
      INK_SOFT,
      10,
      'center',
    );
}

function drawPanels(ctx, s, env, time) {
  const safe = s.mask.filter(Boolean).length - s.mineCount,
    flags = s.flagLimit
      ? `${placedFlags(s)}/${s.flagLimit}`
      : String(s.flags.filter(Boolean).length);
  text(
    ctx,
    env.t(
      `SAFE ${s.revealed.filter(Boolean).length}/${safe}`,
      `安全 ${s.revealed.filter(Boolean).length}/${safe}`,
    ),
    8,
    35,
    TEAL,
    10,
  );
  text(ctx, env.t('PROBES', '探针'), 8, 58, INK_SOFT, 9);
  text(ctx, String(s.probes), 28, 70, INK, 21, 'center');
  text(ctx, env.t('FLAGS', '旗帜'), 8, 104, INK_SOFT, 9);
  text(ctx, flags, 28, 117, RUST, s.flagLimit ? 13 : 19, 'center');
  text(ctx, env.t('CURSOR', '光标'), 8, 150, INK_SOFT, 9);
  text(ctx, cellName(s.cursor, s.width), 28, 163, INK, 13, 'center');
  text(ctx, env.t('CORES', '岩芯'), 8, 196, INK_SOFT, 9);
  for (let n = 0; n < s.coreMax; n++) drawCoreTube(ctx, 8 + n * 14, 209, n < s.cores);
  text(ctx, env.t(`+${CORE_BONUS} each`, `每剩+${CORE_BONUS}`), 8, 240, INK_SOFT, 9);
  text(ctx, env.t('unspent', '过关结算'), 8, 252, INK_SOFT, 9);
  for (let m = 0; m < TAP_MODES; m++) {
    const top = MODE_BUTTON.y + m * MODE_BUTTON.step,
      active = m === s.tapMode;
    ctx.fillStyle = active ? INK : PAPER_CARD;
    ctx.fillRect(MODE_BUTTON.x, top, MODE_BUTTON.w, MODE_BUTTON.h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(MODE_BUTTON.x + 0.5, top + 0.5, MODE_BUTTON.w - 1, MODE_BUTTON.h - 1);
    if (active) {
      ctx.fillStyle = RUST;
      ctx.fillRect(MODE_BUTTON.x + 3, top + 3, 3, MODE_BUTTON.h - 6);
    }
    text(
      ctx,
      env.t(['REVEAL', 'MARK', 'SELECT'][m], ['揭开', '标记', '选择'][m]),
      MODE_BUTTON.x + MODE_BUTTON.w / 2,
      top + 10,
      active ? PAPER_OPEN : INK,
      10,
      'center',
    );
  }
  text(ctx, env.t('H: proof', 'H：推理'), 435, 172, INK, 10, 'center');
  text(ctx, env.t('I: inspect', 'I：检查'), 435, 186, INK, 10, 'center');
  text(ctx, env.t('X: probe', 'X：探针'), 435, 200, INK, 10, 'center');
  text(ctx, env.t('B: core', 'B：岩芯'), 435, 214, s.cores > 0 ? RUST : '#a3936f', 10, 'center');
  drawCompass(ctx, COMPASS.x, COMPASS.y, COMPASS.r, time);
}

function drawNotice(ctx, s, env) {
  ctx.fillStyle = PAPER_BAND;
  ctx.fillRect(0, 287, 480, 33);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 287, 480, 1);
  noticeLines(env.t(s.notice.en, s.notice.zh), env.lang)
    .slice(0, NOTICE_LINES)
    .forEach((v, n) => text(ctx, v, 240, 291 + n * 13, INK, 10, 'center'));
}

function drawTitleBand(ctx) {
  ctx.fillStyle = PAPER_BAND;
  ctx.fillRect(0, 0, 480, 29);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 26, 480, 1);
  ctx.fillRect(0, 28, 480, 1);
}

function drawEffects(ctx, s, fx) {
  const c = s.layout.cell;
  for (const ring of fx.rings) {
    const [x, y] = tileOrigin(s, ring.index),
      grow = ring.age / RING_TIME;
    ctx.strokeStyle = grow < 0.5 ? BLUE : '#1f5a9480';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + c / 2, y + c / 2, 4 + grow * c * 0.9, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const stamp of fx.stamps) {
    const [x, y] = tileOrigin(s, stamp.index),
      inset = Math.round((1 - stamp.age / STAMP_TIME) * 5);
    ctx.strokeStyle = RUST;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - inset, y - inset, c + inset * 2, c + inset * 2);
  }
  ctx.lineWidth = 1;
  for (const p of fx.dust) {
    ctx.fillStyle = p.age / p.life < 0.6 ? DUST : '#a88d5c80';
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
  }
  if (!fx.drill || fx.drill.age < DRILL_TIME) return;
  const [x, y] = tileOrigin(s, fx.drill.index),
    lift = (fx.drill.age - DRILL_TIME) / CORE_LIFT_TIME;
  drawCoreTube(ctx, x + Math.floor(c / 2) - 5, Math.round(y - 6 - lift * 16), true);
  ctx.strokeStyle = RUST;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, c - 2, c - 2);
  ctx.lineWidth = 1;
}

function drawCursor(ctx, s, time, live) {
  const [x, y, c] = tileOrigin(s, s.cursor),
    pulse = live ? Math.floor(time / 0.35) % 2 : 0,
    arm = 6;
  ctx.strokeStyle = s.hint ? TEAL : RUST;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, c - 2, c - 2);
  ctx.fillStyle = s.hint ? TEAL : RUST;
  for (const [sx, sy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const px = sx ? x + c + pulse : x - 2 - pulse,
      py = sy ? y + c + pulse : y - 2 - pulse;
    ctx.fillRect(sx ? px - arm + 2 : px, py, arm, 2);
    ctx.fillRect(px, sy ? py - arm + 2 : py, 2, arm);
  }
  ctx.lineWidth = 1;
}

function drawClearCard(ctx, s, env) {
  ctx.fillStyle = PAPER_CARD;
  ctx.fillRect(72, 122, 336, 90);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(72.5, 122.5, 335, 89);
  ctx.strokeRect(75.5, 125.5, 329, 83);
  ctx.strokeStyle = RUST;
  ctx.lineWidth = 2;
  ctx.strokeRect(150, 130, 180, 28);
  ctx.lineWidth = 1;
  text(ctx, env.t('SITE MAPPED', '本处已探明'), 240, 135, RUST, 17, 'center');
  text(
    ctx,
    s.coreBonus
      ? env.t(
          `${s.cores} unspent core ${s.cores === 1 ? 'sample' : 'samples'}: +${s.coreBonus}`,
          `剩余取样${s.cores}次：+${s.coreBonus}分`,
        )
      : env.t('Every core sample spent: no bonus', '取样全部用完：没有加分'),
    240,
    166,
    INK,
    11,
    'center',
  );
  text(ctx, env.t('ENTER: next field', '回车前往下一处'), 240, 187, TEAL, 11, 'center');
}

export function drawField(ctx, s, env, fx = IDLE_FX) {
  const group = Math.floor((s.level - 1) / 5),
    live = s.phase === 'playing',
    l = s.layout,
    adjacent =
      s.inspect >= 0 ? new Set(clueCells(s.inspect, s.width, s.height, s.cross)) : new Set(),
    proof = new Set(s.hint?.cells ?? []),
    drilling =
      live && fx.drill && fx.drill.age < DRILL_TIME
        ? { index: fx.drill.index, age: fx.drill.age, time: fx.time }
        : null;
  background(ctx, PAPERS[group]);
  drawContours(ctx, s.level, CONTOURS[group]);
  drawFrame(ctx, s);
  for (let i = 0; i < s.mask.length; i++) drawGround(ctx, s, i);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < s.mask.length; i++) {
    if (!s.mask[i] || !s.revealed[i]) continue;
    const [x, y, c] = tileOrigin(s, i);
    ctx.rect(x + 1, y + 1, c - 2, c - 2);
  }
  ctx.clip();
  if (s.revealed.some(Boolean)) drawContours(ctx, s.level, CONTOURS_FAINT);
  ctx.restore();
  for (let i = 0; i < s.mask.length; i++) {
    drawTile(ctx, s, i, drilling && drilling.index === i ? drilling : null);
    if (!s.mask[i] || !(adjacent.has(i) || proof.has(i))) continue;
    ctx.strokeStyle = proof.has(i) ? BLUE : TEAL;
    ctx.lineWidth = 2;
    ctx.strokeRect(
      l.x + (i % s.width) * l.cell + 4,
      l.y + Math.floor(i / s.width) * l.cell + 4,
      l.cell - 8,
      l.cell - 8,
    );
    ctx.lineWidth = 1;
  }
  if (s.phase === 'lost') {
    for (const i of s.triggered) drawStain(ctx, s, i);
    for (let i = 0; i < s.mask.length; i++) if (s.field.mines[i]) drawMine(ctx, s, i);
  }
  drawCursor(ctx, s, fx.time, live);
  if (live) drawEffects(ctx, s, fx);
  drawTitleBand(ctx);
  const name = levelOf(s.level).name;
  text(ctx, `${s.level}/${LEVEL_COUNT} ${env.t(name.en, name.zh)}`, 12, 6, INK, 13);
  text(ctx, env.t(`MINES ${s.mineCount}`, `地雷 ${s.mineCount}`), 466, 6, RUST, 12, 'right');
  drawSectors(ctx, s, env);
  drawCorePrompt(ctx, s, env);
  drawPanels(ctx, s, env, live ? fx.time : 0);
  drawNotice(ctx, s, env);
  if (s.betweenStages) drawClearCard(ctx, s, env);
}

export function drawMenu(ctx, env, menu, fx = IDLE_FX) {
  const group = Math.floor((menu.cursor - 1) / 5);
  background(ctx, PAPERS[group]);
  drawContours(ctx, menu.cursor, CONTOURS[group]);
  drawTitleBand(ctx);
  text(ctx, env.t('CHOOSE A FIELD', '选择勘探地'), 240, 6, INK, 13, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const q = menuCell(n),
      locked = n > menu.unlocked,
      here = n === menu.cursor;
    ctx.fillStyle = locked ? COVER : here ? INK : PAPER_OPEN;
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.strokeStyle = locked ? HATCH : INK;
    ctx.lineWidth = 1;
    if (locked) {
      ctx.beginPath();
      for (let d = 8; d < q.w + q.h - 4; d += 8) {
        const near = Math.max(2, d - q.h + 2);
        ctx.moveTo(q.x + near, q.y + d - near);
        ctx.lineTo(q.x + Math.min(d - 2, q.w - 2), q.y + Math.max(2, d - q.w + 2));
      }
      ctx.stroke();
    }
    ctx.strokeRect(q.x + 0.5, q.y + 0.5, q.w - 1, q.h - 1);
    text(
      ctx,
      String(n),
      q.x + q.w / 2,
      q.y + 9,
      locked ? COVER_DARK : here ? PAPER_OPEN : INK,
      16,
      'center',
    );
    if (here) {
      ctx.strokeStyle = RUST;
      ctx.lineWidth = 2;
      ctx.strokeRect(q.x + 1, q.y + 1, q.w - 2, q.h - 2);
      ctx.lineWidth = 1;
    }
  }
  const level = LEVELS[menu.cursor - 1];
  text(ctx, env.t(level.name.en, level.name.zh), 240, 233, INK, 14, 'center');
  text(
    ctx,
    env.t(
      `${level.w}x${level.h} · ${level.mines} mines · ${level.cores} cores`,
      `${level.w}x${level.h} · ${level.mines}雷 · 岩芯${level.cores}`,
    ),
    240,
    252,
    TEAL,
    11,
    'center',
  );
  const tip = env.t(level.teach.en, level.teach.zh);
  noticeLines(tip, env.lang)
    .slice(0, NOTICE_LINES)
    .forEach((v, n) => text(ctx, v, 240, 271 + n * 13, INK, 10, 'center'));
  if (menu.unlocked < LEVEL_COUNT)
    text(
      ctx,
      env.t('Locked fields open as you clear them', '通关后解锁更多勘探地'),
      240,
      220,
      INK_SOFT,
      9,
      'center',
    );
  drawCompass(ctx, 446, 244, 12, fx.time);
}
