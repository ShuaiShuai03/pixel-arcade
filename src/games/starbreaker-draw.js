// Starbreaker rendering: the field, the select screen and the opening lesson.
import { drawPixelText, background } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT } from './starbreaker-levels.js';
import { MENU_COLUMNS, menuCell } from './starbreaker-menu.js';
import { CHART_BONUS, CHART_GLOW, dueStar } from './starbreaker-stars.js';

const COLORS = Object.freeze(['#f0708f', '#f5b95c', '#5fdcb4', '#8e8cf5', '#ffe08a']);
const NEBULA = Object.freeze(['#150d36', '#1f0f3c', '#0e1a3a']);
const NEBULA_CORE = Object.freeze(['#20134c', '#2e1449', '#122a4a']);
const FIELD_STARS = Object.freeze(['#9288d0', '#9288d0', '#7fb6d9', '#9288d0', '#d98fb6']);
const INK = '#150d2b';
const GOLD = '#ffe08a';
const IVORY = '#fff6d8';
const WIDE_GLYPH = /[　-〿一-鿿＀-￯]/;
const TEXT_WIDTH = 420;
const TIP_SIZE = 11;

const glyphWidth = (ch, size) => (WIDE_GLYPH.test(ch) ? size : size * 0.62);
/** Greedy line breaking by the monospace advance width; Latin text breaks at spaces. */
export function wrapText(text, size, maxWidth = TEXT_WIDTH) {
  const lines = [];
  let line = '',
    width = 0,
    lastSpace = -1;
  for (const ch of text) {
    const w = glyphWidth(ch, size);
    if (width + w > maxWidth && line) {
      if (lastSpace > 0) {
        lines.push(line.slice(0, lastSpace));
        line = line.slice(lastSpace + 1);
      } else {
        lines.push(line);
        line = '';
      }
      width = [...line].reduce((sum, c) => sum + glyphWidth(c, size), 0);
      lastSpace = -1;
    }
    if (ch === ' ') lastSpace = line.length;
    line += ch;
    width += w;
  }
  if (line) lines.push(line);
  return lines;
}

const wrap = (value) => ((value % 480) + 480) % 480;
function pixelStar(ctx, x, y, arm) {
  ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
  ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
  ctx.fillRect(x - 1, y - 1, 3, 3);
}
function dotLine(ctx, a, b, gap, size) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  for (let d = 0; d <= length; d += gap) {
    const t = length ? d / length : 0;
    ctx.fillRect(
      Math.round(a.x + (b.x - a.x) * t) - (size >> 1),
      Math.round(a.y + (b.y - a.y) * t) - (size >> 1),
      size,
      size,
    );
  }
}
function drawSky(ctx, clock, live) {
  background(ctx, '#080513');
  ctx.fillStyle = '#0b0820';
  ctx.fillRect(0, 110, 480, 110);
  ctx.fillStyle = '#100a2a';
  ctx.fillRect(0, 220, 480, 100);
  for (let i = 0; i < 9; i++) {
    const x = Math.round(((i * 137 + clock * 1.2) % 620) - 70),
      y = 50 + ((i * 89) % 210);
    ctx.fillStyle = NEBULA[i % 3];
    ctx.fillRect(x + 10, y, 44, 4);
    ctx.fillRect(x, y + 4, 70, 5);
    ctx.fillRect(x + 16, y + 9, 40, 3);
    ctx.fillStyle = NEBULA_CORE[i % 3];
    ctx.fillRect(x + 20, y + 4, 26, 3);
  }
  ctx.fillStyle = '#1d1645';
  for (let x = 30; x < 480; x += 60) for (let y = 36; y < 320; y += 6) ctx.fillRect(x, y, 1, 1);
  for (let y = 80; y < 320; y += 60) for (let x = 12; x < 470; x += 6) ctx.fillRect(x, y, 1, 1);
  ctx.fillStyle = '#3d3270';
  for (let i = 0; i < 90; i++)
    ctx.fillRect(Math.round(wrap(i * 97 - clock * 1.5)), (i * 61) % 320, 1, 1);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = FIELD_STARS[i % FIELD_STARS.length];
    ctx.fillRect(Math.round(wrap(i * 139 + 40 - clock * 4)), (i * 83 + 17) % 320, 1, 1);
  }
  for (let i = 0; i < 16; i++) {
    const x = Math.round(wrap(i * 211 + 90 - clock * 8)),
      y = (i * 127 + 31) % 300,
      bright = Math.sin(clock * 2.4 + i * 1.9) > 0.35;
    ctx.fillStyle = bright ? '#fff3c4' : '#bda86c';
    if (bright) pixelStar(ctx, x, y, 2);
    else ctx.fillRect(x, y, 2, 1);
  }
  const pass = Math.floor(clock / 9),
    t = clock - pass * 9;
  if (!live || pass < 1 || t > 0.7) return;
  for (let k = 0; k < 7; k++) {
    ctx.fillStyle = k < 2 ? '#fff3c4' : '#6f63a8';
    ctx.fillRect(
      Math.round(40 + ((pass * 173) % 380) + t * 260 - k * 5),
      Math.round(40 + ((pass * 67) % 120) + t * 110 - k * 2),
      2,
      1,
    );
  }
}
function drawFrame(ctx) {
  ctx.fillStyle = '#5a4322';
  ctx.fillRect(4, 32, 4, 288);
  ctx.fillRect(472, 32, 4, 288);
  ctx.fillRect(4, 29, 472, 3);
  ctx.fillStyle = '#d9b25f';
  ctx.fillRect(7, 32, 1, 288);
  ctx.fillRect(472, 32, 1, 288);
  ctx.fillRect(8, 31, 464, 1);
  ctx.fillStyle = '#f6e3a6';
  for (let y = 40; y < 320; y += 16) {
    ctx.fillRect(4, y, 2, 1);
    ctx.fillRect(474, y, 2, 1);
  }
  for (let x = 24; x < 472; x += 24) ctx.fillRect(x, 29, 1, 2);
}
function drawChart(ctx, s) {
  const { points, state, glow } = s.chart,
    fresh = glow > 0 && s.phase === 'playing';
  if (!points.length) return;
  ctx.fillStyle = state === 'dim' ? '#453d6b' : state === 'done' && !fresh ? '#8d7743' : GOLD;
  for (let i = 1; i < points.length; i++) dotLine(ctx, points[i - 1], points[i], 3, 2);
  const due = dueStar(s);
  if (due) {
    ctx.fillStyle = '#8d7743';
    dotLine(ctx, points.at(-1), { x: due.x + due.w / 2, y: due.y + due.h / 2 }, 9, 2);
  }
  ctx.fillStyle = state === 'dim' ? '#5d558a' : fresh ? IVORY : GOLD;
  for (const point of points) pixelStar(ctx, Math.round(point.x), Math.round(point.y), 4);
  if (!fresh) return;
  const last = points.at(-1),
    reach = 70 * (1 - glow / CHART_GLOW);
  ctx.fillStyle = IVORY;
  for (let ray = 0; ray < 12; ray++)
    ctx.fillRect(
      Math.round(last.x + Math.cos(ray * 0.5236) * reach) - 1,
      Math.round(last.y + Math.sin(ray * 0.5236) * reach) - 1,
      3,
      3,
    );
}
function drawSteel(ctx, b) {
  ctx.fillStyle = '#767c92';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#b6bcd0';
  ctx.fillRect(b.x, b.y, b.w, 2);
  ctx.fillRect(b.x, b.y, 2, b.h);
  ctx.fillStyle = '#434759';
  ctx.fillRect(b.x, b.y + b.h - 2, b.w, 2);
  ctx.fillRect(b.x + b.w - 2, b.y, 2, b.h);
  ctx.fillStyle = '#d8dcea';
  for (const rx of [5, b.w - 7]) ctx.fillRect(b.x + rx, b.y + 5, 2, 2);
  ctx.fillRect(b.x + 6, b.y + 9, b.w - 12, 1);
  if (b.drift) {
    ctx.fillStyle = '#262a3a';
    const tip = b.drift > 0 ? b.x + b.w - 4 : b.x + 4;
    ctx.fillRect(tip - 1, b.y + 4, 2, 6);
  }
}
function drawStarTag(ctx, b, s, clock) {
  if (s.chart.state === 'dim') {
    ctx.fillStyle = '#150d2b88';
    pixelStar(ctx, Math.round(b.x) + 7, b.y + 7, 3);
    return;
  }
  const due = b.star === s.chart.lit + 1,
    pulse = due && Math.sin(clock * 9) > 0,
    edge = due ? 2 : 1,
    digitX = b.x + b.w / 2 + 10;
  ctx.fillStyle = pulse ? '#ffffff' : due ? GOLD : '#d2a94f';
  ctx.fillRect(b.x, b.y, b.w, edge);
  ctx.fillRect(b.x, b.y + b.h - edge, b.w, edge);
  ctx.fillRect(b.x, b.y, edge, b.h);
  ctx.fillRect(b.x + b.w - edge, b.y, edge, b.h);
  ctx.fillStyle = INK;
  ctx.fillRect(b.x + 3, b.y + 2, 9, 10);
  ctx.fillRect(digitX - 5, b.y + 2, 10, 10);
  ctx.fillStyle = pulse ? '#ffffff' : GOLD;
  pixelStar(ctx, Math.round(b.x) + 7, b.y + 7, 3);
  drawPixelText(ctx, String(b.star), digitX, b.y + 2, pulse ? '#ffffff' : GOLD, 10, 'center');
  ctx.fillStyle = '#ffffff';
  if (due) {
    const [left, right] = pulse ? [b.x - 4, b.x + b.w + 2] : [b.x + b.w + 2, b.x - 4];
    ctx.fillRect(left, b.y - 4, 2, 2);
    ctx.fillRect(right, b.y + b.h + 2, 2, 2);
  } else if (Math.sin(clock * 3 + b.star * 2.1) > 0.8) pixelStar(ctx, Math.round(b.x) + 1, b.y, 2);
}
function drawBrick(ctx, b, s, clock) {
  if (b.kind === 'steel') return drawSteel(ctx, b);
  ctx.fillStyle = COLORS[b.color];
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#ffffff77';
  ctx.fillRect(b.x + 2, b.y + 1, b.w - 4, 2);
  ctx.fillRect(b.x + b.w - 9, b.y + 4, 4, 1);
  ctx.fillRect(b.x + b.w - 7, b.y + 5, 3, 1);
  ctx.fillStyle = '#12082a77';
  ctx.fillRect(b.x + 2, b.y + b.h - 3, b.w - 4, 3);
  ctx.fillStyle = IVORY;
  for (let bar = 1; bar < b.hp; bar++) ctx.fillRect(b.x + b.w / 2 - 4, b.y + 2 + bar * 4, 8, 2);
  if (b.drift) {
    ctx.fillStyle = INK;
    const tip = b.drift > 0 ? b.x + b.w - 3 : b.x + 3;
    ctx.fillRect(tip - 1, b.y + 5, 2, 4);
    ctx.fillRect(tip - b.drift * 2, b.y + 6, 2, 2);
  }
  if (b.kind === 'reactor') {
    ctx.fillStyle = Math.sin(clock * 6 + b.x) > 0 ? '#fff3c4' : '#ffd65a';
    ctx.fillRect(b.x + b.w / 2 - 2, b.y + 2, 4, 10);
    ctx.fillRect(b.x + b.w / 2 - 6, b.y + 5, 12, 4);
  }
  if (b.star > 0) drawStarTag(ctx, b, s, clock);
}
function drawPaddle(ctx, s) {
  ctx.fillStyle = '#5a4322';
  ctx.fillRect(s.paddle.x - s.paddle.w / 2, 296, s.paddle.w, 7);
  for (let x = -s.paddle.w / 2; x < s.paddle.w / 2; x += 2) {
    const top = 286 + 8 * (x / (s.paddle.w / 2)) ** 2;
    ctx.fillStyle = s.slow > 0 ? '#9db6ff' : '#e9c877';
    ctx.fillRect(s.paddle.x + x, top, 2, 300 - top);
    ctx.fillStyle = s.slow > 0 ? '#dfe8ff' : IVORY;
    ctx.fillRect(s.paddle.x + x, top, 2, 2);
  }
  if (s.catchReady > 0) {
    ctx.strokeStyle = '#c9a8ff';
    ctx.strokeRect(s.paddle.x - s.paddle.w / 2 - 3, 281, s.paddle.w + 6, 15);
  }
}
function drawBall(ctx, s) {
  const charged = s.starShot > 0;
  for (let i = 0; i < s.trail.length; i++) {
    ctx.fillStyle = charged ? (i < 4 ? '#7a5c1c' : '#d9ac3f') : i < 4 ? '#352a61' : '#7868b8';
    ctx.fillRect(s.trail[i].x - 2, s.trail[i].y - 2, 4, 4);
  }
  if (s.docked) {
    ctx.strokeStyle = '#cdbf9a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.paddle.x, 299);
    ctx.lineTo(s.ball.x, 299);
    ctx.lineTo(s.ball.x, s.ball.y + 6);
    ctx.stroke();
    ctx.strokeRect(s.ball.x - 6, s.ball.y - 5, 12, 11);
  }
  ctx.fillStyle = charged ? '#ffd65a' : IVORY;
  ctx.fillRect(Math.round(s.ball.x - 4), Math.round(s.ball.y - 4), 8, 8);
  ctx.fillStyle = charged ? IVORY : '#e0c27a';
  ctx.fillRect(s.ball.x - 2, s.ball.y + 4, 4, 2);
  if (charged) pixelStar(ctx, Math.round(s.ball.x), Math.round(s.ball.y), 7);
}
function drawUpgrades(ctx, s) {
  for (const p of s.powerups) {
    ctx.fillStyle = p.type === 'wide' ? '#7fe3b4' : p.type === 'life' ? '#ff8f7a' : '#9db6ff';
    ctx.fillRect(p.x - 7, p.y - 7, 14, 14);
    const glyph = p.type === 'wide' ? 'W' : p.type === 'life' ? '+' : 'D';
    drawPixelText(ctx, glyph, p.x, p.y - 5, INK, 10, 'center');
  }
  for (const p of s.shards) {
    ctx.fillStyle = COLORS[p.color] || '#fef4b6';
    ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
  }
  for (const b of s.blasts) {
    const r = 76 * (1 - b.life / 0.45);
    ctx.strokeStyle = '#ffea9c';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x - r, b.y - r * 0.6, r * 2, r * 1.2);
  }
  for (const p of s.particles) {
    ctx.strokeStyle = '#fef4b6';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 8 * (0.4 - p.life) * 8, p.y - 5, 16 * (0.4 - p.life) * 8, 10);
  }
}
function drawLesson(ctx, s, env) {
  const field = LEVELS[s.level - 1],
    lang = env.t('en', 'zh');
  drawPixelText(ctx, field.name[lang], 240, 188, '#f0d28a', 13, 'center');
  if (!s.intro) return;
  wrapText(field.tip[lang], TIP_SIZE).forEach((line, i) =>
    drawPixelText(ctx, line, 240, 206 + i * 14, '#d6d0ee', TIP_SIZE, 'center'),
  );
  if (s.chart.state !== 'open' || s.chart.total < 1) return;
  const order = Array.from({ length: s.chart.total }, (_, i) => i + 1).join('-');
  drawPixelText(
    ctx,
    env.t(
      `BREAK THE STARS IN ORDER ${order}: +${CHART_BONUS} AND A STAR SHOT`,
      `按 ${order} 的顺序击碎编号砖：+${CHART_BONUS} 分和星弹`,
    ),
    240,
    40,
    GOLD,
    10,
    'center',
  );
}
function drawPips(ctx, s, env, clock) {
  const { state, lit, total } = s.chart;
  if (state === 'done' && s.starShot > 0) {
    drawPixelText(ctx, env.t('SHOT', '星弹') + ' ×' + s.starShot, 114, 13, GOLD, 11);
    return;
  }
  for (let i = 0; i < total; i++) {
    const x = 117 + i * 12,
      next = state === 'open' && i === lit,
      filled = state === 'done' || (state === 'open' && i < lit);
    ctx.fillStyle =
      state === 'dim'
        ? '#453d6b'
        : filled
          ? GOLD
          : next
            ? Math.sin(clock * 9) > 0
              ? '#ffffff'
              : GOLD
            : '#6b5a8f';
    pixelStar(ctx, x, 18, 3);
    if (filled) continue;
    ctx.fillStyle = '#080513';
    ctx.fillRect(x, 18, 1, 1);
  }
}
function drawHud(ctx, s, env, clock) {
  drawPixelText(
    ctx,
    env.t('FIELD', '区域') + ' ' + s.level + '/' + LEVEL_COUNT,
    14,
    12,
    '#e8c77a',
    13,
  );
  drawPips(ctx, s, env, clock);
  drawPixelText(ctx, '● '.repeat(Math.max(0, s.lives)), 466, 12, '#ff9d7a', 13, 'right');
  drawPixelText(ctx, env.t('CATCH', '接球') + ' ' + s.catches, 240, 12, '#c9a8ff', 11, 'center');
  if (s.combo >= 3)
    drawPixelText(ctx, env.t('COMBO', '连击') + ' x' + s.combo, 330, 12, GOLD, 11, 'center');
}
function drawPopups(ctx, s, env) {
  for (const p of s.popups) {
    const text = typeof p.text === 'string' ? p.text : env.t(p.text.en, p.text.zh);
    drawPixelText(ctx, text, p.x, Math.round(p.y), p.color, 11, 'center');
  }
}
/** The launch ray for a still paddle: where a docked ball will fly, up to its first brick. */
export function launchGuide(s) {
  const points = [{ x: s.ball.x, y: s.ball.y }];
  let x = s.ball.x,
    y = s.ball.y,
    vx = 95;
  const vy = -195;
  for (let i = 0; i < 240; i++) {
    x += vx / 120;
    y += vy / 120;
    if (x < 12 || x > 468) {
      x = x < 12 ? 12 : 468;
      vx = -vx;
      points.push({ x, y });
    }
    const hit = s.bricks.some(
      (b) => x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4,
    );
    if (hit || y < 36) {
      points.push({ x, y: Math.max(36, y) });
      break;
    }
  }
  return points;
}
function drawGuide(ctx, s, lock) {
  const points = launchGuide(s);
  ctx.fillStyle = lock ? '#ffd65a' : '#f6e3a699';
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      length = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = 10; d < length; d += 9) {
      const px = a.x + ((b.x - a.x) * d) / length,
        py = a.y + ((b.y - a.y) * d) / length;
      ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 2, 2);
    }
  }
  const due = lock && dueStar(s);
  if (!due) return;
  ctx.fillStyle = '#ffffff';
  for (const [cx, sx] of [
    [due.x - 4, 1],
    [due.x + due.w + 3, -1],
  ])
    for (const [cy, sy] of [
      [due.y - 4, 1],
      [due.y + due.h + 3, -1],
    ]) {
      ctx.fillRect(Math.min(cx, cx + sx * 5), cy, 6, 1);
      ctx.fillRect(cx, Math.min(cy, cy + sy * 5), 1, 6);
    }
}
function drawSelect(ctx, env, menu, clock) {
  drawSky(ctx, clock, true);
  const lang = env.t('en', 'zh');
  drawPixelText(ctx, env.t('CHOOSE A FIELD', '选择区域'), 240, 8, '#e8c77a', 13, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const q = menuCell(n),
      locked = n > menu.unlocked,
      chosen = n === menu.cursor;
    ctx.fillStyle = locked ? '#130d28' : chosen ? '#4a3a86' : '#291f52';
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = locked ? '#221a40' : '#6d5a2c';
    ctx.fillRect(q.x, q.y + q.h - 2, q.w, 2);
    if (chosen) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.strokeRect(q.x + 1, q.y + 1, q.w - 2, q.h - 2);
    }
    const label = locked
      ? env.t('LOCKED', '未解锁')
      : n < menu.unlocked
        ? env.t('CLEARED', '已通关')
        : env.t('NEXT', '下一关');
    drawPixelText(ctx, String(n), q.x + q.w / 2, q.y + 4, locked ? '#5f5488' : IVORY, 14, 'center');
    drawPixelText(ctx, label, q.x + q.w / 2, q.y + 22, locked ? '#5f5488' : '#e8c77a', 9, 'center');
  }
  const field = LEVELS[menu.cursor - 1],
    rows = Math.ceil(LEVEL_COUNT / MENU_COLUMNS),
    top = menuCell(rows * MENU_COLUMNS).y + 44;
  drawPixelText(ctx, `${menu.cursor}. ${field.name[lang]}`, 240, top, '#f0d28a', 13, 'center');
  wrapText(field.tip[lang], TIP_SIZE).forEach((line, i) =>
    drawPixelText(ctx, line, 240, top + 18 + i * 13, '#d6d0ee', TIP_SIZE, 'center'),
  );
  drawPixelText(
    ctx,
    env.t('ARROWS MOVE · SPACE / TAP STARTS', '方向键移动 · 空格 / 点击开始'),
    240,
    304,
    '#f6e3a6',
    10,
    'center',
  );
}

export function drawBreaker(ctx, s, env, menu, view = {}) {
  const clock = view.clock ?? 0,
    live = s.phase === 'playing';
  if (menu) return drawSelect(ctx, env, menu, clock);
  const jolt = live && s.shake > 0 ? Math.round(Math.sin(s.time * 90) * 3 * s.shake) : 0;
  ctx.save();
  ctx.translate(jolt, 0);
  drawSky(ctx, clock, live);
  drawFrame(ctx);
  drawChart(ctx, s);
  for (const b of s.bricks) drawBrick(ctx, b, s, clock);
  if (s.net > 0) {
    ctx.fillStyle = '#7be0b0';
    ctx.fillRect(8, 312, 464, s.net * 2);
  }
  drawUpgrades(ctx, s);
  drawPaddle(ctx, s);
  drawBall(ctx, s);
  if (s.docked) drawGuide(ctx, s, view.lock);
  drawPopups(ctx, s, env);
  ctx.restore();
  if (live && s.flash > 0) {
    ctx.fillStyle = `rgba(255, 244, 214, ${Math.min(0.35, s.flash * 0.7).toFixed(3)})`;
    ctx.fillRect(0, 0, 480, 320);
  }
  drawHud(ctx, s, env, clock);
  if (s.intro || s.banner > 0) drawLesson(ctx, s, env);
  if (s.docked)
    drawPixelText(
      ctx,
      env.t('SPACE / TAP TO LAUNCH', '空格 / 点击发球'),
      240,
      252,
      '#f6e3a6',
      12,
      'center',
    );
}
