// Gem Match drawing: garden board, goal panel, garden select. All text fits 480 x 320 in EN and ZH.
import { drawPixelText as text, clamp } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT, GEM_NAMES } from './gem-match-levels.js';
import { SIZE, POD } from './gem-match-rules.js';
import { X, Y, CELL, RAKE, center, gemObjective, rakeOffer } from './gem-match-step.js';
import { menuCell } from './gem-match-menu.js';
import {
  INK,
  LABEL,
  GOOD,
  WARN,
  PAPER,
  WOOD,
  WOOD_DARK,
  WOOD_LIGHT,
  drawGreenhouse,
  drawMorningLight,
  paperPanel,
  woodPlank,
} from './gem-match-scenery.js';

// The seventh colour and sprite are the seed pod, which never matches.
const COLORS = ['#e2607c', '#58b96b', '#f2c23e', '#5aaee6', '#a985dc', '#e58a48', '#b98a46'];
const LIGHT = ['#ffc4cf', '#c8f2b8', '#fff3b0', '#d4f0ff', '#e6d6ff', '#ffd9a8', '#ecd29a'];
const DARK = ['#8c2c48', '#256b3c', '#a9761a', '#235f9c', '#5d3c94', '#8f4a1c', '#6a4a22'];
const DEW_SPOT = [
  [-6, -6],
  [1, -8],
  [-4, -6],
  [-5, -3],
  [-10, -11],
  [-7, -9],
  [-3, -8],
];
const OUTLINE = '#221712',
  LOAM = ['#40302a', '#392a25'],
  BED = '#96602f',
  BED_RIDGE = '#6f4420',
  BED_CREST = '#c08a4e',
  GOLD = '#ffd766',
  BOARD = SIZE * CELL,
  FURROW_ROWS = [5, 13, 21, 29],
  PETALS = 18;
const CJK = /[　-鿿＀-￯]/;
const glyphWidth = (ch, size) => (CJK.test(ch) ? size : size * 0.62);
// One distinct silhouette per gem kind, so shape alone identifies a gem (and a bed's wanted gem).
const SPRITES = [
  ['..####..', '.######.', '########', '########', '########', '########', '.######.', '..####..'],
  ['.....##.', '...####.', '..#####.', '.######.', '.#####..', '.####...', '..##....', '..#.....'],
  ['#..##..#', '.#.##.#.', '..####..', '########', '########', '..####..', '.#.##.#.', '#..##..#'],
  ['...##...', '...##...', '..####..', '.######.', '########', '########', '.######.', '..####..'],
  ['##....##', '###..###', '.######.', '..####..', '..####..', '.######.', '###..###', '##....##'],
  ['########', '########', '.######.', '.######.', '..####..', '..####..', '...##...', '...##...'],
  ['...##...', '..####..', '.######.', '.######.', '########', '.######.', '.######.', '..####..'],
];
const smooth = (t) => t * t * (3 - 2 * t);
const speck = (x, y, n) => ((x * 73 + y * 151 + n * 199) % 97) / 97;
const dewShine = (time, x, y) => Math.max(0, Math.sin(time * 1.7 + x * 2.3 + y * 1.1)) ** 6;

/** Break a line into rows no wider than maxWidth: at spaces for English, anywhere for Chinese. */
export function wrapText(line, maxWidth, size) {
  const rows = [];
  let row = '',
    width = 0;
  for (const word of line.split(/(?<=[ ])|(?=[　-鿿＀-￯])/)) {
    const w = [...word].reduce((sum, ch) => sum + glyphWidth(ch, size), 0);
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
export function gemSwapPose(sw) {
  const t = clamp(sw.time / sw.duration, 0, 1),
    travel = smooth(clamp((t - 0.25) / 0.5, 0, 1)),
    v = sw.returning ? 1 - travel : travel,
    lift = 24 * Math.min(smooth(clamp(t / 0.25, 0, 1)), smooth(clamp((1 - t) / 0.25, 0, 1))),
    a = center(sw.a.x, sw.a.y),
    b = center(sw.b.x, sw.b.y);
  return {
    a: { x: a.x + (b.x - a.x) * v, y: a.y + (b.y - a.y) * v, z: lift },
    b: { x: b.x + (a.x - b.x) * v, y: b.y + (a.y - b.y) * v, z: -lift },
  };
}
function gem(ctx, type, x, y, z = 0, alpha = 1, shine = 0) {
  ctx.globalAlpha = alpha;
  if (z) {
    ctx.fillStyle = '#140d0a';
    ctx.globalAlpha = alpha * 0.45;
    ctx.fillRect(Math.round(x - 11), Math.round(y + 6), 22, 7);
    ctx.globalAlpha = alpha;
    y -= z * 0.5;
  }
  const top = Math.round(y - 12),
    left = Math.round(x - 12),
    sprite = SPRITES[type];
  ctx.fillStyle = OUTLINE;
  sprite.forEach((row, r) =>
    [...row].forEach((cell, c) => {
      if (cell === '#') ctx.fillRect(left + c * 3 - 1, top + r * 3 - 1, 5, 5);
    }),
  );
  sprite.forEach((row, r) =>
    [...row].forEach((cell, c) => {
      if (cell !== '#') return;
      ctx.fillStyle = r + c < 5 ? LIGHT[type] : r + c > 10 ? DARK[type] : COLORS[type];
      ctx.fillRect(left + c * 3, top + r * 3, 3, 3);
    }),
  );
  x = Math.round(x);
  y = Math.round(y);
  ctx.fillStyle = '#fff3d0';
  if (type === 0) {
    ctx.fillRect(x - 1, y - 6, 2, 12);
    ctx.fillRect(x - 6, y - 1, 12, 2);
  } else if (type === 1) {
    ctx.fillStyle = '#194d2c';
    ctx.fillRect(x - 1, y - 5, 2, 11);
    ctx.fillRect(x - 4, y + 1, 3, 2);
  } else if (type === 2) {
    ctx.fillStyle = '#7a4d1c';
    ctx.fillRect(x - 3, y - 3, 6, 6);
  } else if (type === 3) {
    ctx.fillStyle = '#1d4f86';
    ctx.fillRect(x - 2, y - 1, 4, 6);
  } else if (type === 4) ctx.fillRect(x - 2, y - 2, 4, 4);
  else if (type === POD) {
    ctx.fillStyle = '#6a4a22';
    ctx.fillRect(x - 1, y - 6, 2, 14);
    ctx.fillStyle = '#8fd07a';
    ctx.fillRect(x - 1, y - 15, 2, 5);
    ctx.fillRect(x - 5, y - 15, 4, 2);
    ctx.fillRect(x + 1, y - 13, 4, 2);
  }
  const [dewX, dewY] = DEW_SPOT[type];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + dewX, y + dewY, 2, 2);
  ctx.fillStyle = '#9fd0ee';
  ctx.fillRect(x + dewX, y + dewY + 2, 2, 1);
  if (shine > 0.05) {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = alpha * Math.min(1, shine * 1.4);
    ctx.fillRect(x + dewX - 3, y + dewY, 8, 2);
    ctx.fillRect(x + dewX, y + dewY - 3, 2, 8);
  }
  ctx.globalAlpha = 1;
}
const rowLabel = (row, env) => env.t(`ROW ${row}`, `第${row}行`);
export function instruction(s, env) {
  if (s.mode === 'garden-clear')
    return env.t('GARDEN RESTORED · SPACE / TAP FOR NEXT', '花园已修复 · 空格 / 点按进入下一关');
  if (s.mode === 'mix-lift')
    return env.t('NO MATCHING SWAP LEFT · FREE REMIX', '没有可行交换 · 免费重排');
  if (s.mode === 'rake')
    return env.t(
      `Raking row ${s.rake.y + 1} · the end gem wraps round · ${RAKE.cost} move`,
      `正在耙第${s.rake.y + 1}行 · 末端宝石绕回另一侧 · 花${RAKE.cost}步`,
    );
  if (s.mode === 'fall' && s.feedback === 'harvest' && s.feedbackTime > 0)
    return env.t('SEED POD HARVESTED', '种荚收获了');
  if (s.mode === 'fall')
    return env.t('Gravity rails · wait for every gem to settle', '重力轨道 · 等待宝石全部落稳');
  if (s.mode === 'clear')
    return s.combo > 1
      ? env.t(`CASCADE ×${s.combo}`, `连锁 ×${s.combo}`)
      : env.t('Match found · clearing together', '连线成功 · 同时消除');
  if (s.mode === 'swap')
    return env.t('Powered lift lanes · swap in progress', '升降轨道 · 正在交换');
  if (s.phase === 'won') return env.t('ALL GARDENS RESTORED', '所有花园修复完成');
  if (s.phase === 'lost') return env.t('OUT OF MOVES · RESTART TO REPLANT', '步数用完 · 重新种植');
  if (s.feedbackTime > 0 && s.feedback === 'invalid')
    return env.t('No match · both gems returned · no move cost', '没有连线 · 宝石归位 · 不扣步数');
  if (s.feedbackTime > 0 && s.feedback === 'rake-wasted')
    return env.t(
      `Rake made no match · ${RAKE.cost} move spent`,
      `耙地没有连线 · 花掉${RAKE.cost}步`,
    );
  if (s.feedbackTime > 0 && s.feedback === 'rake-refused')
    return env.t('This row cannot be raked · no move cost', '这一行不能耙 · 不扣步数');
  return s.selected
    ? env.t('Choose an adjacent gem · same gem cancels', '选择相邻宝石 · 再选同一颗取消')
    : env.t('Select a gem, then its neighbor · H for hint', '选择宝石，再选相邻宝石 · H提示');
}
export function rakeLine(s, env) {
  const offer = rakeOffer(s);
  if (offer.state === 'ready')
    return env.t(
      `Rake Q / E: row ${offer.row}, ${offer.cost} move`,
      `耙地 Q / E：第${offer.row}行，花${offer.cost}步`,
    );
  if (offer.state === 'busy') return env.t('Rake: wait for the board', '耙地：等棋盘落稳');
  if (offer.state === 'blocked') return env.t('Rake: not on this row', '耙地：这一行不能耙');
  return '';
}
/** The bottom bar teaches the garden's goal until the first swap, then shows the live instruction. */
export function barLines(s, env) {
  const data = LEVELS[s.level - 1];
  const refused = s.feedbackTime > 0 && s.feedback === 'rake-refused';
  if (s.mode === 'ready' && s.moves === data.moves && !s.selected && !refused)
    return wrapText(env.t(data.tip.en, data.tip.zh), 460, 10);
  return [instruction(s, env)];
}
function drawGoals(ctx, s, env) {
  paperPanel(ctx, 370, 42, 102, 244);
  text(ctx, env.t('GOAL', '目标'), 380, 52, LABEL, 10);
  gemObjective(s).goals.forEach((g, i) => {
    const top = 68 + i * 70,
      shown = Math.min(g.progress, g.target),
      label =
        g.kind === 'score'
          ? env.t('BLOOM', '积分')
          : g.kind === 'soil'
            ? env.t('SOIL BEDS', '土壤')
            : g.kind === 'pods'
              ? env.t('PODS', '种荚')
              : env.t(GEM_NAMES[g.color].en.toUpperCase(), GEM_NAMES[g.color].zh),
      icon = g.kind === 'collect' ? g.color : g.kind === 'pods' ? POD : -1;
    if (icon >= 0) gem(ctx, icon, 394, top + 14);
    text(ctx, label, icon >= 0 ? 414 : 380, top + (icon >= 0 ? 4 : 0), INK, 11);
    text(ctx, `${shown}/${g.target}`, 380, top + 36, shown >= g.target ? GOOD : INK, 13);
    ctx.fillStyle = '#d6c298';
    ctx.fillRect(381, top + 54, 78, 4);
    ctx.fillStyle = icon >= 0 ? DARK[icon] : g.kind === 'soil' ? BED_RIDGE : '#c4506a';
    ctx.fillRect(381, top + 54, 78 * (shown / g.target), 4);
  });
}
function rakeIcon(ctx, x, y) {
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(x + 4, y, 2, 7);
  ctx.fillRect(x, y + 6, 10, 2);
  for (let tine = 0; tine < 4; tine++) ctx.fillRect(x + tine * 3, y + 8, 1, 3);
}
function chevron(ctx, x, y, direction, color) {
  ctx.fillStyle = color;
  for (let step = 0; step < 3; step++)
    ctx.fillRect(x + (direction > 0 ? 2 - step : step) * 2, y - 1 - step * 2, 2, 2 + step * 4);
}
function drawRakeHud(ctx, s, env) {
  const offer = rakeOffer(s);
  ctx.fillStyle = '#d6c298';
  ctx.fillRect(16, 224, 86, 1);
  rakeIcon(ctx, 18, 230);
  text(ctx, env.t('RAKE', '耙地'), 32, 230, LABEL, 10);
  if (offer.state === 'ready') {
    text(ctx, 'Q', 18, 244, INK, 10);
    chevron(ctx, 27, 249, -1, WARN);
    text(ctx, rowLabel(offer.row, env), 60, 244, INK, 10, 'center');
    chevron(ctx, 87, 249, 1, WARN);
    text(ctx, 'E', 96, 244, INK, 10);
    text(ctx, env.t(`${offer.cost} MOVE EACH`, `每次花${offer.cost}步`), 18, 258, LABEL, 10);
  } else if (offer.state === 'busy') text(ctx, env.t('WAIT...', '稍候...'), 18, 244, LABEL, 10);
  else if (offer.state === 'blocked')
    text(ctx, env.t('NOT THIS ROW', '这行不能耙'), 18, 244, LABEL, 10);
  text(ctx, env.t(`USED ${offer.used}`, `已耙${offer.used}次`), 18, 272, LABEL, 10);
}
function drawSide(ctx, s, env) {
  paperPanel(ctx, 8, 42, 102, 244);
  text(ctx, env.t('GARDEN', '花园'), 18, 53, LABEL, 10);
  text(ctx, `${s.level} / ${LEVEL_COUNT}`, 18, 67, INK, 19);
  text(ctx, env.t('MOVES', '剩余步数'), 18, 99, LABEL, 10);
  text(ctx, String(s.moves), 18, 112, s.moves <= 4 ? WARN : INK, 28);
  text(ctx, env.t('SCORE', '总分'), 18, 153, LABEL, 10);
  text(ctx, String(s.score), 18, 167, INK, 16);
  text(ctx, env.t('H  HINT', 'H  提示'), 18, 202, LABEL, 10);
  drawRakeHud(ctx, s, env);
}
function drawTitle(ctx, s, env) {
  const untaught = !s.rakeTaught && rakeOffer(s).state === 'ready';
  woodPlank(ctx, 140, 6, 200, 20);
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(160, 4, 2, 3);
  ctx.fillRect(318, 4, 2, 3);
  text(
    ctx,
    env.t(LEVELS[s.level - 1].name.en, LEVELS[s.level - 1].name.zh).toUpperCase(),
    240,
    10,
    '#fff1cf',
    13,
    'center',
  );
  if (!untaught) return;
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = PAPER;
  ctx.fillRect(40, 27, 400, 13);
  ctx.globalAlpha = 1;
  text(
    ctx,
    env.t(
      `Q / E: RAKE THE CURSOR ROW SIDEWAYS · ALWAYS COSTS ${RAKE.cost} MOVE`,
      `Q / E：把光标所在的整行横耙一格 · 无论是否连线都花${RAKE.cost}步`,
    ),
    240,
    29,
    INK,
    10,
    'center',
  );
}
function furrowLines(ctx, row, from, to, alpha) {
  const left = Math.round(Math.min(from, to)),
    width = Math.round(Math.abs(to - from));
  if (width < 2 || alpha <= 0) return;
  ctx.globalAlpha = alpha;
  for (const offset of FURROW_ROWS) {
    ctx.fillStyle = '#e6c48c';
    ctx.fillRect(left, Y + row * CELL + offset, width, 1);
    ctx.fillStyle = '#1e1410';
    ctx.fillRect(left, Y + row * CELL + offset + 1, width, 2);
  }
  ctx.globalAlpha = 1;
}
function rakeHeadX(rake) {
  const t = clamp(rake.time / rake.duration, 0, 1);
  return rake.direction > 0 ? X + BOARD * t : X + BOARD * (1 - t);
}
function drawFurrows(ctx, s) {
  if (s.phase !== 'playing') return;
  for (let y = 0; y < SIZE; y++)
    furrowLines(ctx, y, X, X + BOARD, clamp(s.furrows[y] / 2, 0, 1) * 0.85);
  if (s.rake)
    furrowLines(ctx, s.rake.y, s.rake.direction > 0 ? X : X + BOARD, rakeHeadX(s.rake), 0.85);
}
function drawBed(ctx, p, x, y) {
  ctx.fillStyle = BED;
  ctx.fillRect(p.x - 17, p.y - 17, 33, 33);
  for (const ridge of [-11, -2, 7])
    for (let clod = 0; clod < 4; clod++) {
      const left = p.x - 16 + clod * 8,
        top = p.y + ridge + ((clod + x + y) % 2);
      ctx.fillStyle = BED_CREST;
      ctx.fillRect(left, top, 7, 2);
      ctx.fillStyle = BED_RIDGE;
      ctx.fillRect(left, top + 2, 8, 3);
    }
  for (let n = 0; n < 6; n++) {
    ctx.fillStyle = n % 2 ? '#4f2f14' : '#e0b47a';
    ctx.fillRect(
      p.x - 15 + Math.floor(speck(x, y, n) * 28),
      p.y - 15 + Math.floor(speck(y, x, n + 5) * 28),
      2,
      2,
    );
  }
  ctx.fillStyle = '#4f2f14';
  ctx.fillRect(p.x - 17, p.y + 14, 33, 2);
  ctx.fillRect(p.x + 14, p.y - 17, 2, 33);
}
function drawLoam(ctx, p, x, y, turned) {
  ctx.fillStyle = LOAM[(x + y) % 2];
  ctx.fillRect(p.x - 17, p.y - 17, 33, 33);
  for (let n = 0; n < 3; n++) {
    ctx.fillStyle = n % 2 ? '#56423a' : '#2c201c';
    ctx.fillRect(
      p.x - 15 + Math.floor(speck(x, y, n) * 28),
      p.y - 15 + Math.floor(speck(y, x, n + 3) * 28),
      3,
      2,
    );
  }
  if (!turned) return;
  ctx.fillStyle = '#7fc86a';
  ctx.fillRect(p.x + 10, p.y + 9, 2, 6);
  ctx.fillRect(p.x + 6, p.y + 8, 4, 2);
  ctx.fillRect(p.x + 12, p.y + 10, 4, 2);
}
function drawCells(ctx, s) {
  const data = LEVELS[s.level - 1];
  ctx.fillStyle = '#4a2c14';
  ctx.fillRect(X - 7, Y - 7, BOARD + 14, BOARD + 14);
  ctx.fillStyle = WOOD;
  ctx.fillRect(X - 6, Y - 6, BOARD + 12, BOARD + 11);
  ctx.fillStyle = WOOD_LIGHT;
  ctx.fillRect(X - 6, Y - 6, BOARD + 12, 2);
  ctx.fillStyle = '#e0b86a';
  for (const [bx, by] of [
    [X - 5, Y - 4],
    [X + BOARD + 2, Y - 4],
    [X - 5, Y + BOARD + 1],
    [X + BOARD + 2, Y + BOARD + 1],
  ])
    ctx.fillRect(bx, by, 3, 3);
  ctx.fillStyle = '#2a1c16';
  ctx.fillRect(X - 1, Y - 1, BOARD + 2, BOARD + 2);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const p = center(x, y);
      if (s.soil[y][x] >= 0) drawBed(ctx, p, x, y);
      else drawLoam(ctx, p, x, y, data.beds[y][x] !== '.');
    }
  drawFurrows(ctx, s);
  if (!data.pods.length) return;
  // Pod gardens mark the harvest row: a pod that reaches the bottom row is picked.
  for (let x = 0; x < SIZE; x++) {
    const p = center(x, SIZE - 1);
    ctx.fillStyle = '#c9953f';
    ctx.fillRect(p.x - 16, p.y + 12, 32, 4);
    ctx.fillStyle = '#fbe08a';
    ctx.fillRect(p.x - 3, p.y + 13, 6, 2);
  }
}
function drawRakedRow(ctx, s) {
  const rake = s.rake,
    t = smooth(clamp(rake.time / rake.duration, 0, 1)),
    shift = rake.direction * CELL * t,
    wrapped = rake.direction > 0 ? SIZE - 1 : 0;
  for (let x = 0; x < SIZE; x++) {
    const type = s.board[rake.y][x],
      p = center(x, rake.y);
    if (type < 0) continue;
    ctx.globalAlpha = 0.4 * (1 - t);
    ctx.fillStyle = LIGHT[type];
    ctx.fillRect(Math.round(Math.min(p.x, p.x + shift)), p.y - 5, Math.round(Math.abs(shift)), 10);
    gem(ctx, type, p.x + shift, p.y, 0, 1, 1 - t);
    if (x === wrapped) gem(ctx, type, p.x + shift - rake.direction * BOARD, p.y, 0, 1, 1 - t);
  }
}
function drawGems(ctx, s) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, BOARD, BOARD);
  ctx.clip();
  if (s.fall) for (const p of s.fall.particles) gem(ctx, p.color, center(p.col, 0).x, p.y);
  else {
    const lift = s.mixer ? smooth(s.mixer.time / s.mixer.duration) * (SIZE + 1) * CELL : 0;
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        if (s.board[y][x] < 0 || (s.rake && s.rake.y === y)) continue;
        if (s.swap && [s.swap.a, s.swap.b].some((p) => p.x === x && p.y === y)) continue;
        const p = center(x, y),
          flash = s.pending.includes(`${y},${x}`) ? 0.5 + 0.45 * Math.sin(s.clearTime * 38) : 1;
        gem(ctx, s.board[y][x], p.x, p.y - lift, 0, flash, dewShine(s.time, x, y));
      }
    if (s.rake) drawRakedRow(ctx, s);
    if (s.swap) {
      const sw = s.swap,
        pose = gemSwapPose(sw),
        a = center(sw.a.x, sw.a.y),
        b = center(sw.b.x, sw.b.y);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      gem(ctx, s.board[sw.b.y][sw.b.x], pose.b.x, pose.b.y, pose.b.z);
      gem(ctx, s.board[sw.a.y][sw.a.x], pose.a.x, pose.a.y, pose.a.z);
    }
  }
  ctx.restore();
}
/** A mini gem glyph: the same silhouette as the gem, drawn at one pixel per cell. */
function glyph(ctx, kind, left, top) {
  SPRITES[kind].forEach((row, r) =>
    [...row].forEach((cell, c) => {
      if (cell === '#') ctx.fillRect(left + c, top + r, 1, 1);
    }),
  );
}
/** Each bed wears a badge showing the wanted gem's shape and colour, plus colour brackets. */
function drawSoilFrames(ctx, s) {
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const kind = s.soil[y][x];
      if (kind < 0) continue;
      const px = X + x * CELL,
        py = Y + y * CELL;
      for (const [dx, dy] of [
        [25, 0],
        [0, 25],
        [25, 25],
      ]) {
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(px + dx, py + dy, 9, 9);
        ctx.fillStyle = COLORS[kind];
        ctx.fillRect(px + dx + 1, py + dy + 1, 7, 7);
      }
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(px, py, 11, 11);
      ctx.fillStyle = '#fff3d0';
      ctx.fillRect(px + 1, py + 1, 9, 9);
      ctx.fillStyle = DARK[kind];
      glyph(ctx, kind, px + 1, py + 1);
    }
}
function drawBurst(ctx, p) {
  const age = 0.35 - p.life,
    reach = age * 70;
  ctx.globalAlpha = clamp(p.life / 0.2, 0, 1);
  for (let ray = 0; ray < 8; ray++) {
    const angle = (ray * Math.PI) / 4,
      size = ray % 2 ? 3 : 4;
    ctx.fillStyle = ray % 2 ? COLORS[p.color] : LIGHT[p.color];
    ctx.fillRect(
      Math.round(p.x + Math.cos(angle) * reach - size / 2),
      Math.round(p.y + Math.sin(angle) * reach - size / 2),
      size,
      size,
    );
  }
  ctx.fillStyle = '#d4f0ff';
  for (const side of [-1, 1])
    ctx.fillRect(
      Math.round(p.x + side * (4 + age * 30)),
      Math.round(p.y - 6 + age * age * 260),
      2,
      3,
    );
  if (age < 0.12) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
  }
  ctx.globalAlpha = 1;
}
function drawRakeTool(ctx, s) {
  const rake = s.rake,
    headX = Math.round(rakeHeadX(rake)),
    top = Y + rake.y * CELL,
    exit = rake.direction > 0 ? X + BOARD : X - 6,
    enter = rake.direction > 0 ? X - 6 : X + BOARD,
    blink = Math.sin(rake.time * 40) > 0 ? '#ffffff' : GOLD;
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(headX - 3, top + 1, 7, CELL - 2);
  ctx.fillStyle = WOOD_LIGHT;
  ctx.fillRect(headX - 2, top + 2, 5, CELL - 4);
  for (const offset of FURROW_ROWS) {
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(headX - (rake.direction > 0 ? 9 : -3), top + offset - 1, 7, 4);
    ctx.fillStyle = '#d8dde0';
    ctx.fillRect(headX - (rake.direction > 0 ? 8 : -3), top + offset, 6, 2);
  }
  chevron(ctx, exit, top + CELL / 2, rake.direction, blink);
  chevron(ctx, enter, top + CELL / 2, rake.direction, blink);
}
function drawCrumbs(ctx, s) {
  for (let y = 0; y < SIZE; y++) {
    const age = RAKE.furrowSeconds - s.furrows[y];
    if (s.furrows[y] <= 0 || age > 0.45) continue;
    ctx.globalAlpha = 1 - age / 0.45;
    for (let n = 0; n < 12; n++) {
      ctx.fillStyle = n % 3 ? '#a06c3a' : '#e6c48c';
      ctx.fillRect(
        Math.round(X + speck(n, y, 1) * (BOARD - 4)),
        Math.round(Y + y * CELL + 17 - age * (50 + speck(y, n, 2) * 50) + age * age * 220),
        2,
        2,
      );
    }
    ctx.globalAlpha = 1;
  }
}
function drawComboPop(ctx, s) {
  if (s.mode !== 'clear' || s.combo < 2 || !s.pending.length) return;
  const cells = s.pending.map((key) => key.split(',').map(Number)),
    mid = center(
      cells.reduce((sum, [, x]) => sum + x, 0) / cells.length,
      cells.reduce((sum, [y]) => sum + y, 0) / cells.length,
    ),
    px = clamp(Math.round(mid.x), X + 20, X + BOARD - 20),
    py = clamp(Math.round(mid.y) - 30, Y + 2, Y + BOARD - 22);
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(px - 17, py - 2, 34, 20);
  text(ctx, `×${s.combo}`, px, py, GOLD, 15, 'center');
}
function drawPetals(ctx, s) {
  if (s.mode !== 'garden-clear' || s.phase !== 'playing') return;
  for (let n = 0; n < PETALS; n++) {
    const fall = (s.time * (38 + (n % 5) * 9) + n * 61) % (BOARD + 20),
      px = X + ((n * 47) % BOARD) + Math.sin(s.time * 2 + n) * 8;
    ctx.fillStyle = n % 2 ? LIGHT[n % 6] : COLORS[n % 6];
    ctx.fillRect(Math.round(px), Math.round(Y - 10 + fall), 4, 3);
  }
}
function drawMarkers(ctx, s) {
  if (s.phase === 'playing') {
    for (const p of s.sparkles) drawBurst(ctx, p);
    drawCrumbs(ctx, s);
    drawComboPop(ctx, s);
    drawPetals(ctx, s);
    if (s.rake) drawRakeTool(ctx, s);
  }
  if (s.mode !== 'ready') return;
  const ring = (p, color, width, inset = 2) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(
      X + p.x * CELL + inset,
      Y + p.y * CELL + inset,
      CELL - 2 * inset,
      CELL - 2 * inset,
    );
  };
  if (rakeOffer(s).state === 'ready') {
    const middle = Y + s.cursor.y * CELL + CELL / 2;
    chevron(ctx, X - 6, middle, -1, GOLD);
    chevron(ctx, X + BOARD, middle, 1, GOLD);
  }
  ring(s.cursor, OUTLINE, 4, 1);
  ring(s.cursor, GOLD, 2);
  if (s.selected) ring(s.selected, '#ffffff', 3, 5);
  if (s.hint) {
    ring(s.hint.a, '#8dffc6', 3, 3);
    ring(s.hint.b, '#8dffc6', 3, 3);
  }
}
export function drawGame(ctx, s, env) {
  ctx.save();
  const flare = s.phase === 'playing' && s.mode === 'clear' ? Math.min(s.combo, 4) / 4 : 0;
  drawGreenhouse(ctx, s.level, s.time, flare);
  drawTitle(ctx, s, env);
  drawSide(ctx, s, env);
  drawGoals(ctx, s, env);
  drawCells(ctx, s);
  drawGems(ctx, s);
  drawSoilFrames(ctx, s);
  drawMorningLight(ctx, s.time);
  drawMarkers(ctx, s);
  woodPlank(ctx, 0, 294, 480, 26);
  const lines = barLines(s, env);
  lines.forEach((line, i) =>
    text(ctx, line, 240, lines.length > 1 ? 296 + i * 11 : 303, '#fff1cf', 10, 'center'),
  );
  ctx.restore();
}
export function drawMenu(ctx, env, menu) {
  ctx.save();
  drawGreenhouse(ctx, menu.cursor, menu.time ?? 0);
  woodPlank(ctx, 140, 5, 200, 19);
  text(ctx, env.t('CHOOSE A GARDEN', '选择花园'), 240, 8, '#fff1cf', 13, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const c = menuCell(n),
      locked = n > menu.unlocked,
      here = n === menu.cursor;
    ctx.fillStyle = here ? WARN : WOOD_DARK;
    ctx.fillRect(c.x - 2, c.y - 2, c.w + 4, c.h + 4);
    ctx.fillStyle = locked ? '#d9cdb0' : n < menu.unlocked ? '#a9d68c' : '#f6c66a';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    text(ctx, String(n), c.x + c.w / 2, c.y + 4, locked ? '#978868' : INK, 16, 'center');
    text(
      ctx,
      locked
        ? env.t('LOCKED', '未解锁')
        : n < menu.unlocked
          ? env.t('CLEARED', '已通关')
          : env.t('OPEN', '可玩'),
      c.x + c.w / 2,
      c.y + 23,
      locked ? '#978868' : INK,
      9,
      'center',
    );
  }
  const chosen = LEVELS[menu.cursor - 1];
  paperPanel(ctx, 12, 224, 456, 50);
  text(ctx, env.t(chosen.name.en, chosen.name.zh).toUpperCase(), 240, 229, INK, 12, 'center');
  wrapText(env.t(chosen.tip.en, chosen.tip.zh), 440, 10).forEach((row, i) =>
    text(ctx, row, 240, 245 + i * 13, LABEL, 10, 'center'),
  );
  woodPlank(ctx, 0, 294, 480, 26);
  text(
    ctx,
    env.t('ARROWS + SPACE, OR TAP A GARDEN', '方向键 + 空格，或点按花园'),
    240,
    302,
    '#fff1cf',
    10,
    'center',
  );
  ctx.restore();
}
