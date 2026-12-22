// Memory Grove rendering: scenery, the cards, rule panels, the timing strip and the select screen.
import { drawPixelText, pixelSprite } from '../shared/utils.js';
import { CRESCENT, ICONS, LEAF, MOONLIGHT, PALETTE } from './memory-grove-art.js';
import { LEVELS, LEVEL_COUNT, RULE_NAMES, levelBand } from './memory-grove-levels.js';
import { menuCell } from './memory-grove-menu.js';
import {
  BEAM_BUTTON,
  LEAF_DROP,
  beamCost,
  beamRefusal,
  beamRow,
  rowCells,
} from './memory-grove-moon.js';
import { NEXT_BUTTON, memoryCardOpen } from './memory-grove-rules.js';
import { fireflies, groveScene, moonShaft, panel } from './memory-grove-scene.js';
import { promptLines, wrapText } from './memory-grove-text.js';

const GOLD = '#f0d18a';
const INK = '#a9c0b4';
const CREAM = '#efdeb3';
const WARN = '#f0a48c';
const SHADOW = '#050d14';
const BARK = Object.freeze({ base: '#4d3c30', lit: '#84705c', groove: '#32261f', rim: '#7c6248' });
const BIRCH = '#e7d6a7';
const MOSS = '#3a6a55';
const TIP_WIDTH = 440;

function strokeMark(ctx, kind, x, y, size) {
  ctx.beginPath();
  if (kind === 'check') {
    ctx.moveTo(x - size, y);
    ctx.lineTo(x - size / 3, y + size * 0.7);
    ctx.lineTo(x + size, y - size * 0.7);
  } else {
    ctx.moveTo(x - size, y - size);
    ctx.lineTo(x + size, y + size);
    ctx.moveTo(x + size, y - size);
    ctx.lineTo(x - size, y + size);
  }
  ctx.stroke();
}
function mark(ctx, kind, x, y, size) {
  ctx.strokeStyle = SHADOW;
  ctx.lineWidth = 5;
  strokeMark(ctx, kind, x, y, size);
  ctx.strokeStyle = kind === 'check' ? '#f5e3a7' : WARN;
  ctx.lineWidth = 3;
  strokeMark(ctx, kind, x, y, size);
}
function cardBack(ctx, rect, scale) {
  const half = rect.w / 2;
  ctx.fillStyle = BARK.base;
  ctx.fillRect(-half, -half, rect.w, rect.h);
  ctx.fillStyle = BARK.lit;
  ctx.fillRect(-half + 2, -half + 2, rect.w - 4, 2);
  ctx.fillStyle = BARK.groove;
  ctx.fillRect(-half + Math.round(rect.w * 0.22), -half + 6, 1, rect.h - 10);
  ctx.fillRect(-half + Math.round(rect.w * 0.78), -half + 5, 1, rect.h - 12);
  ctx.fillRect(-half, half - 3, rect.w, 3);
  pixelSprite(ctx, LEAF, -3.5 * scale, -3.5 * scale, scale, PALETTE);
}
function cardFace(ctx, s, i, rect, open) {
  const half = rect.w / 2,
    cell = LEVELS[s.level - 1].layout.cell,
    scale = cell >= 56 ? 4 : 3;
  if (open < 0.5) {
    cardBack(ctx, rect, scale - 1);
    return;
  }
  ctx.fillStyle = s.matched[i] ? '#234636' : BARK.rim;
  ctx.fillRect(-half, -half, rect.w, rect.h);
  ctx.fillStyle = s.matched[i] ? MOSS : BIRCH;
  ctx.fillRect(-half + 2, -half + 2, rect.w - 4, rect.h - 4);
  ctx.fillStyle = s.matched[i] ? '#5d9478' : '#f6e9bf';
  ctx.fillRect(-half + 2, -half + 2, rect.w - 4, 2);
  pixelSprite(ctx, ICONS[s.deck[i]], -4 * scale, -4 * scale, scale, PALETTE);
}
/** Where card i is drawn: its own slot, or gliding toward its partner's slot during a gust. */
function cardRect(s, i) {
  const cards = LEVELS[s.level - 1].layout.cards,
    rect = cards[i],
    g = s.gust;
  if (!g || (i !== g.a && i !== g.b)) return rect;
  const to = cards[i === g.a ? g.b : g.a],
    k = Math.min(1, s.t / s.dur),
    e = k * k * (3 - 2 * k),
    lift = Math.sin(k * Math.PI) * 12 * (i === g.a ? -1 : 1);
  return {
    x: rect.x + (to.x - rect.x) * e,
    y: rect.y + (to.y - rect.y) * e + lift,
    w: rect.w,
    h: rect.h,
  };
}
/** Leaves blown across the board while two cards trade places. */
function gustLeaves(ctx, s) {
  if (!s.gust) return;
  const k = Math.min(1, s.t / s.dur);
  ctx.fillStyle = MOONLIGHT;
  for (let n = 0; n < 7; n++) {
    const length = 26 + ((n * 13) % 30),
      x = 84 + Math.round((n * 83 + k * 520) % 300),
      left = Math.max(112, x),
      right = Math.min(368, x + length);
    ctx.globalAlpha = 0.16 + 0.2 * Math.sin(k * Math.PI);
    if (right > left) ctx.fillRect(left, 62 + ((n * 43) % 200), right - left, 1);
  }
  ctx.globalAlpha = 1;
  for (let n = 0; n < 9; n++) {
    const x = 112 + ((n * 61 + k * 300) % 256),
      y = 66 + ((n * 37) % 190) + Math.sin(k * 6 + n) * 6;
    ctx.fillStyle = n % 2 ? '#9db18d' : '#d9b65f';
    ctx.fillRect(x, y, 4, 2);
  }
}
function rowBand(s, row) {
  const cells = rowCells(s, row).map((i) => LEVELS[s.level - 1].layout.cards[i]);
  return { top: cells[0].y - 3, bottom: cells[0].y + cells[0].h + 3 };
}
function beamLight(ctx, s) {
  if (s.mode !== 'beam' || !s.beam) return;
  const { top, bottom } = rowBand(s, s.beam.row);
  moonShaft(ctx, top, bottom, Math.min(1, s.t / s.dur));
}
function beamReady(ctx, s) {
  if (beamRefusal(s)) return;
  const { top, bottom } = rowBand(s, beamRow(s)),
    mid = Math.round((top + bottom) / 2);
  ctx.fillStyle = MOONLIGHT;
  ctx.fillRect(113, mid - 5, 2, 10);
  ctx.fillRect(365, mid - 5, 2, 10);
}
function beamTag(ctx, s, i, rect) {
  if (s.mode !== 'beam' || !s.beam) return;
  const at = s.beam.cards.indexOf(i);
  if (at < 0 || memoryCardOpen(s, i) < 0.5) return;
  const tag = s.rule === 'echo' ? s.beam.steps[at] : s.route.indexOf(s.deck[i]) + 1;
  ctx.strokeStyle = MOONLIGHT;
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4);
  if (tag <= 0) return;
  ctx.fillStyle = SHADOW;
  ctx.fillRect(rect.x, rect.y, 12, 14);
  drawPixelText(ctx, String(tag), rect.x + 3, rect.y + 2, MOONLIGHT, 11);
}
function leafFall(ctx, s) {
  if (s.phase !== 'playing' || !(s.leafDrop > 0) || s.lives === null) return;
  const k = 1 - s.leafDrop / LEAF_DROP,
    x0 = 13 + (s.lives % 7) * 13,
    y0 = 110 + Math.floor(s.lives / 7) * 12;
  ctx.globalAlpha = Math.min(1, (1 - k) * 3);
  for (let n = 0; n < 3; n++)
    pixelSprite(
      ctx,
      LEAF,
      x0 + n * 9 + Math.sin(k * 7 + n * 2) * 7,
      y0 + k * (120 + n * 18) - n * 6,
      n ? 1 : 2,
      PALETTE,
    );
  ctx.globalAlpha = 1;
}
function card(ctx, s, i) {
  const rect = cardRect(s, i),
    open = memoryCardOpen(s, i),
    cx = rect.x + rect.w / 2,
    cy = rect.y + rect.h / 2,
    lit = s.echo?.lit === i;
  ctx.fillStyle = SHADOW;
  ctx.fillRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(Math.max(0.045, Math.abs(Math.cos(open * Math.PI))), 1);
  cardFace(ctx, s, i, rect, open);
  ctx.restore();
  const shown = s.flipped.includes(i) && s.mode === 'reveal' && open >= 1;
  if (s.matched[i] || (shown && s.correct)) mark(ctx, 'check', cx + rect.w / 4, cy + rect.h / 4, 5);
  else if (shown) mark(ctx, 'cross', cx, cy, rect.w / 4);
  beamTag(ctx, s, i, rect);
  if (lit) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.strokeRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4);
    drawPixelText(ctx, String(s.echo.step + 1), rect.x + 4, rect.y + 3, '#10231f', 11);
  }
  if (s.cursor === i && s.mode === 'ready') {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6);
    ctx.fillStyle = GOLD;
    ctx.fillRect(cx - 4, rect.y + rect.h + 3, 8, 3);
  }
}

/** What the timing strip says and how full it is: the player always sees how long a phase lasts. */
export function timingStrip(s, t) {
  const left = Math.max(0, s.dur - s.t),
    secs = `${left.toFixed(1)}s`;
  switch (s.mode) {
    case 'preview':
      return { label: t(`STUDY ${secs}`, `记忆 ${secs}`), fill: left / s.dur };
    case 'listen':
      return { label: t(`GET READY ${secs}`, `准备 ${secs}`), fill: left / s.dur };
    case 'cue-on':
    case 'cue-gap':
      return {
        label: t(
          `CUE ${s.echo.step + 1}/${s.echo.length}`,
          `提示 ${s.echo.step + 1}/${s.echo.length}`,
        ),
        fill: left / s.dur,
      };
    case 'reveal':
    case 'opening':
    case 'closing':
      return {
        label: t(`LOOK ${secs}`, `观察 ${secs}`),
        fill: s.mode === 'reveal' ? left / s.dur : 1,
      };
    case 'beam':
      return { label: t(`MOONBEAM ${secs}`, `月光 ${secs}`), fill: left / s.dur };
    case 'gust':
      return { label: t(`WIND ${secs}`, `起风 ${secs}`), fill: left / s.dur };
    case 'ready':
      if (s.timed && s.clock > 0 && s.started)
        return {
          label: t(`CLOCK ${Math.ceil(s.remaining)}s`, `计时 ${Math.ceil(s.remaining)}秒`),
          fill: s.remaining / s.clock,
        };
      return { label: t('YOUR TURN', '轮到你'), fill: 1 };
    default:
      return { label: '', fill: 0 };
  }
}
function strip(ctx, s, t, night) {
  const { label, fill } = timingStrip(s, t);
  panel(ctx, night, 112, 37, 256, 16, 0.86);
  drawPixelText(ctx, label, 114, 40, CREAM, 10);
  ctx.fillStyle = SHADOW;
  ctx.fillRect(214, 41, 154, 10);
  ctx.fillStyle =
    fill < 0.2 && s.mode === 'ready' && s.timed && s.clock > 0
      ? WARN
      : s.mode === 'beam'
        ? MOONLIGHT
        : GOLD;
  ctx.fillRect(216, 43, Math.round(150 * fill), 6);
}
function leftPanel(ctx, s, t, night) {
  const def = LEVELS[s.level - 1];
  panel(ctx, night, 9, 47, 97, 224);
  drawPixelText(ctx, t('CLEARING', '林间空地'), 14, 52, INK, 10);
  drawPixelText(ctx, `${s.level}/${LEVEL_COUNT}`, 14, 66, GOLD, 20);
  drawPixelText(ctx, t('LEAVES', '叶子'), 14, 96, INK, 10);
  if (s.lives === null) drawPixelText(ctx, t('NO LIMIT', '不限'), 14, 110, CREAM, 11);
  else {
    drawPixelText(ctx, `x${s.lives}`, 62, 96, CREAM, 11);
    for (let k = 0; k < s.lives; k++)
      pixelSprite(ctx, LEAF, 13 + (k % 7) * 13, 110 + Math.floor(k / 7) * 12, 2, PALETTE);
    leafFall(ctx, s);
  }
  drawPixelText(ctx, t('CLOCK', '思考时间'), 14, 160, INK, 10);
  const running = def.clock > 0 && s.timed;
  drawPixelText(
    ctx,
    running ? String(Math.ceil(s.remaining)) : '--',
    14,
    173,
    running && s.remaining < 15 ? WARN : CREAM,
    24,
  );
  drawPixelText(
    ctx,
    def.clock === 0
      ? t('NO CLOCK', '无计时')
      : s.timed
        ? t('TIMED', '计时模式')
        : t('RELAXED', '休闲模式'),
    14,
    202,
    '#b9c9ab',
    11,
  );
  if (def.clock > 0) drawPixelText(ctx, t('T: RELAX', 'T 转休闲'), 14, 218, INK, 10);
  drawPixelText(ctx, t('SCORE', '得分'), 14, 238, INK, 10);
  drawPixelText(ctx, String(s.score), 14, 252, GOLD, 16);
}
function routePanel(ctx, s, t) {
  drawPixelText(ctx, t('ORDER', '顺序'), 387, 106, INK, 10);
  s.route.forEach((symbol, n) => {
    const x = 385 + (n % 3) * 29,
      y = 124 + Math.floor(n / 3) * 40,
      done = n < s.routeIndex;
    ctx.fillStyle = done ? MOSS : BARK.base;
    ctx.fillRect(x, y, 26, 36);
    pixelSprite(ctx, ICONS[symbol], x + 5, y + 2, 2, PALETTE);
    drawPixelText(ctx, String(n + 1), x + 13, y + 22, CREAM, 10, 'center');
    if (done) mark(ctx, 'check', x + 19, y + 28, 3);
    if (n === s.routeIndex) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 1, y - 1, 28, 38);
      ctx.fillStyle = GOLD;
      ctx.fillRect(x + 9, y - 6, 8, 3);
    }
  });
}
function slotsPanel(ctx, s, t, total, filled, label) {
  drawPixelText(ctx, label, 387, 106, INK, 10);
  for (let k = 0; k < total; k++) {
    const x = 387 + (k % 4) * 21,
      y = 124 + Math.floor(k / 4) * 28;
    ctx.fillStyle = k < filled ? '#e6cf96' : BARK.base;
    ctx.fillRect(x, y, 17, 23);
    ctx.fillStyle = k < filled ? '#203c34' : BARK.groove;
    ctx.fillRect(x + 5, y + 7, 7, 9);
    if (k < filled) mark(ctx, 'check', x + 9, y + 12, 3);
  }
  if (s.rule !== 'echo') {
    drawPixelText(ctx, t('TURNS', '翻牌次数'), 387, 190, INK, 10);
    drawPixelText(ctx, String(s.levelTurns), 387, 204, CREAM, 15);
  }
}
function moonBadge(ctx, s, t) {
  const b = BEAM_BUTTON,
    live = s.phase === 'playing' && s.mode !== 'level-clear',
    lit = live && s.mode === 'beam',
    why = live ? beamRefusal(s) : 'rest',
    bright = lit || !why,
    state = lit
      ? t('ROW LIT', '照亮中')
      : !why
        ? beamCost(s)
          ? t('M: -1 LEAF', 'M：花 1 叶')
          : t('M: FREE', 'M：免费')
        : {
            rest: t('RESTING', '歇息'),
            wait: t('NOT NOW', '稍候'),
            leaf: t('LAST LEAF', '仅剩一叶'),
            row: t('ROW CLEAR', '此行无暗牌'),
          }[why];
  ctx.fillStyle = lit ? '#3a517c' : bright ? '#22365c' : '#141d30';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  if (bright) {
    ctx.strokeStyle = MOONLIGHT;
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
  }
  pixelSprite(ctx, CRESCENT, b.x + 4, b.y + 4, 1, { m: bright ? MOONLIGHT : '#6f7c96' });
  drawPixelText(ctx, t('MOONBEAM', '月光'), b.x + 14, b.y + 2, bright ? MOONLIGHT : '#8e9ab3', 10);
  drawPixelText(
    ctx,
    state,
    b.x + 5,
    b.y + 13,
    why === 'leaf' || (s.beamNote.startsWith('deny') && s.beamNoteTime > 0)
      ? WARN
      : bright
        ? CREAM
        : '#8e9ab3',
    10,
  );
}
function rightPanel(ctx, s, t, night) {
  const def = LEVELS[s.level - 1];
  panel(ctx, night, 378, 47, 93, 224);
  moonBadge(ctx, s, t);
  drawPixelText(ctx, t(RULE_NAMES[s.rule].en, RULE_NAMES[s.rule].zh), 387, 52, INK, 10);
  const total = s.rule === 'echo' ? s.echo.length : s.matched.length / def.group,
    done = s.rule === 'echo' ? s.echo.input : s.matched.filter(Boolean).length / def.group;
  drawPixelText(ctx, `${done}/${total}`, 387, 66, GOLD, 20);
  if (s.rule === 'route') routePanel(ctx, s, t);
  else if (s.rule === 'echo') slotsPanel(ctx, s, t, total, done, t('REPEAT', '重复'));
  else
    slotsPanel(
      ctx,
      s,
      t,
      def.group,
      s.flipped.length,
      def.group === 3 ? t('THREE CARDS', '翻开三张') : t('TWO CARDS', '翻开两张'),
    );
}
function bottomBar(ctx, s, t, night) {
  panel(ctx, night, 0, 283, 480, 37, 0.9);
  if (s.mode === 'level-clear') {
    const b = NEXT_BUTTON;
    ctx.fillStyle = BARK.rim;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = BARK.base;
    ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
    drawPixelText(ctx, t('NEXT CLEARING', '下一空地'), 240, b.y + 7, '#f5e4b6', 12, 'center');
    return;
  }
  const [main, hint] = promptLines(s, t),
    lines = wrapText(main, 10, TIP_WIDTH).map((line) => ({ line, color: '#d6dcc0' }));
  if (hint) lines.push({ line: wrapText(hint, 10, TIP_WIDTH)[0], color: MOONLIGHT });
  lines
    .slice(0, 2)
    .forEach(({ line, color }, n) =>
      drawPixelText(ctx, line, 240, (lines.length > 1 ? 287 : 295) + n * 13, color, 10, 'center'),
    );
}
export function drawMemory(ctx, s, env) {
  const t = env.t,
    time = Number.isFinite(s.time) ? s.time : 0,
    live = s.phase === 'playing',
    night = groveScene(ctx, levelBand(s.level), time, {
      lean: live && s.gust ? Math.sin(Math.min(1, s.t / s.dur) * Math.PI) * 1.5 : 0,
      shine: live && s.mode === 'beam',
    });
  ctx.save();
  drawPixelText(
    ctx,
    `${s.level}. ${t(LEVELS[s.level - 1].name.en, LEVELS[s.level - 1].name.zh)}`.toUpperCase(),
    240,
    11,
    '#eddbad',
    13,
    'center',
  );
  leftPanel(ctx, s, t, night);
  rightPanel(ctx, s, t, night);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = night.panel;
  ctx.fillRect(112, 54, 256, 218);
  ctx.globalAlpha = 1;
  fireflies(ctx, night, time);
  strip(ctx, s, t, night);
  beamReady(ctx, s);
  // Gusting cards draw last so they glide over their neighbours.
  const moving = s.gust ? [s.gust.a, s.gust.b] : [];
  for (let i = 0; i < s.deck.length; i++) if (!moving.includes(i)) card(ctx, s, i);
  for (const i of moving) card(ctx, s, i);
  gustLeaves(ctx, s);
  beamLight(ctx, s);
  bottomBar(ctx, s, t, night);
  ctx.restore();
}

function selectCell(ctx, n, menu) {
  const q = menuCell(n),
    locked = n > menu.unlocked,
    def = LEVELS[n - 1];
  ctx.fillStyle = SHADOW;
  ctx.fillRect(q.x - 1, q.y - 1, q.w + 2, q.h + 2);
  ctx.fillStyle = locked ? '#1a1d2a' : n < menu.unlocked ? MOSS : BARK.base;
  ctx.fillRect(q.x, q.y, q.w, q.h);
  ctx.fillStyle = locked ? '#262a3b' : n < menu.unlocked ? '#5d9478' : BARK.lit;
  ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, 2);
  drawPixelText(ctx, String(n), q.x + 18, q.y + 8, locked ? '#5d6f69' : CREAM, 16, 'center');
  if (locked) {
    ctx.fillStyle = '#5d6f69';
    ctx.fillRect(q.x + 48, q.y + 15, 14, 11);
    ctx.fillRect(q.x + 51, q.y + 8, 2, 8);
    ctx.fillRect(q.x + 57, q.y + 8, 2, 8);
    ctx.fillRect(q.x + 51, q.y + 7, 8, 2);
  } else {
    pixelSprite(
      ctx,
      ICONS[{ pairs: 0, route: 1, triples: 4, echo: 5 }[def.rule]],
      q.x + 42,
      q.y + 4,
      3,
      PALETTE,
    );
    if (n < menu.unlocked) mark(ctx, 'check', q.x + 30, q.y + 24, 4);
  }
  if (n === menu.cursor) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.strokeRect(q.x - 2, q.y - 2, q.w + 4, q.h + 4);
  }
}
export function drawSelect(ctx, env, menu) {
  const t = env.t,
    time = Number.isFinite(menu.time) ? menu.time : 0,
    night = groveScene(ctx, levelBand(menu.cursor), time);
  ctx.save();
  panel(ctx, night, 9, 26, 462, 196, 0.4);
  fireflies(ctx, night, time);
  drawPixelText(ctx, t('CHOOSE A CLEARING', '选择空地'), 240, 10, '#eddbad', 13, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) selectCell(ctx, n, menu);
  panel(ctx, night, 0, 228, 480, 92, 0.82);
  const def = LEVELS[menu.cursor - 1],
    top = menuCell(LEVEL_COUNT).y + 46;
  drawPixelText(
    ctx,
    `${menu.cursor}. ${t(def.name.en, def.name.zh)}`,
    240,
    top,
    '#aee1e5',
    13,
    'center',
  );
  wrapText(t(def.tip.en, def.tip.zh), 10, TIP_WIDTH)
    .slice(0, 2)
    .forEach((line, n) =>
      drawPixelText(ctx, line, 240, top + 20 + n * 13, '#d0d7b4', 10, 'center'),
    );
  drawPixelText(
    ctx,
    t('Arrows + Space, or tap a clearing', '方向键 + 空格，或点按空地'),
    240,
    300,
    INK,
    10,
    'center',
  );
  ctx.restore();
}
