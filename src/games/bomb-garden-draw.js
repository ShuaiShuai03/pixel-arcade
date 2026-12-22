// Bomb Garden drawing. Reads the live view that createGame passes in; owns no game state.
import { drawPixelText, pixelSprite, background, clamp } from '../shared/utils.js';
import { GARDENS, GARDEN_COUNT, ROLES } from './bomb-garden-gardens.js';
import { PETALS } from './bomb-garden-fx.js';
import {
  COLS,
  ROWS,
  CELL,
  OX,
  OY,
  FUSE,
  WET_FUSE,
  WET_REGROW,
  FRONT_STEP,
  WALL,
  CRATE,
  BARREL,
  HEDGE,
  SPROUT,
  key,
  blastPlan,
  menuCell,
} from './bomb-garden-rules.js';

const BODY = [
  '..aaaa..',
  '.aaaaaa.',
  '.abbbba.',
  '.abccba.',
  '..dddd..',
  '.dddddd.',
  '..d..d..',
  '.ee..ee.',
];
const ROLE_ORDER = ['bomber', 'scout', 'warden'];
const STRIP = { x: 15, y: 284, w: 450, h: 26 };
const INK = '#4a2a18',
  CREAM = '#fff3d6',
  TRIM = '#e2a45a',
  LAWN = '#6cbf4f',
  LAWN_STRIPE = '#7bcc5a',
  LEAF = '#3f6b2a',
  RUST = '#9a4a1c',
  WATER = '#2f9fd8',
  WATER_PALE = '#c9f1ff',
  PLUM = '#2b1a30';
const TEAM = [
  { hat: '#3fd6c4', coat: '#1f8f93', pip: '#9ce7dc' },
  { hat: '#ffcf4a', coat: '#c9791f', pip: '#f1cf81' },
];
const RIVAL = { hat: '#e8504a', coat: '#8f2f3f', pip: '#eeb099' };
const HEDGE_EDGE = '#123a2c',
  HEDGE_BODY = '#1f6a48',
  HEDGE_TOP = '#3f9c6c',
  HEDGE_LEAF = '#57b884',
  HEDGE_HIP = '#ff5d7a';
const SOIL = {
  '#295548': '#8a5d3b',
  '#284e59': '#96623a',
  '#59444c': '#8f5a44',
  '#485936': '#7d6238',
  '#3d4563': '#9a6a46',
  '#4e4b36': '#96703f',
  '#2f5a3a': '#a3714a',
  '#3a5a2f': '#9c764a',
  '#2f5a44': '#a66f52',
  '#2f4f5a': '#98704e',
  '#4a5a2f': '#a87c4c',
  '#3d4a2f': '#9c6a48',
  '#2f5a33': '#a3714a',
  '#3a5a3a': '#9c764a',
  '#4a4a2f': '#a66f52',
  '#2f4a3a': '#98704e',
};
const soilOf = (garden) => SOIL[garden.ground] ?? '#8a5d3b';

const rect = (ctx, color, x, y, w, h) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};
const speck = (x, y, n = 0) =>
  Math.imul((x * 73856093) ^ (y * 19349663) ^ (n * 83492791), 2654435761) >>> 8;
const textWidth = (text, size) =>
  [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e80 ? size : size * 0.6), 0);

/** Distinct rival roles in a garden, in teaching order. */
export const rolesIn = (garden) =>
  ROLE_ORDER.filter((role) => garden.foes.some((foe) => foe[2] === role));

function drawLawn(ctx) {
  background(ctx, LAWN);
  for (let y = 4; y < 320; y += 16) rect(ctx, LAWN_STRIPE, 0, y, 480, 8);
}

function drawBloom(ctx, cx, cy, kind, petal) {
  const heart = petal === '#ffd84a' ? '#ff9d3c' : '#ffd84a';
  if (kind === 0) {
    rect(ctx, petal, cx - 1, cy - 3, 3, 7);
    rect(ctx, petal, cx - 3, cy - 1, 7, 3);
    rect(ctx, heart, cx - 1, cy - 1, 3, 3);
  } else if (kind === 1) {
    rect(ctx, '#2f8a3e', cx, cy + 1, 1, 4);
    rect(ctx, petal, cx - 2, cy - 3, 5, 4);
    rect(ctx, petal, cx - 2, cy - 4, 1, 1);
    rect(ctx, petal, cx + 2, cy - 4, 1, 1);
  } else {
    rect(ctx, petal, cx - 2, cy - 2, 5, 5);
    rect(ctx, '#ffffff88', cx - 1, cy - 1, 2, 2);
    rect(ctx, heart, cx, cy, 1, 1);
  }
}

function drawDroplet(ctx, x, y, full) {
  const body = full ? WATER : '#d8c8a4';
  rect(ctx, body, x + 2, y, 2, 2);
  rect(ctx, body, x + 1, y + 2, 4, 2);
  rect(ctx, body, x, y + 4, 6, 4);
  rect(ctx, body, x + 1, y + 8, 4, 1);
  rect(ctx, full ? '#e4f8ff' : CREAM, x + 1, y + 5, full ? 2 : 4, 2);
}

function drawCanPips(ctx, v, player, x, y) {
  for (let n = 0; n < v.canMax; n++) drawDroplet(ctx, x + n * 9, y, n < player.water);
}

function drawCanIcon(ctx, x, y, color) {
  rect(ctx, color, x + 3, y + 3, 7, 6);
  rect(ctx, color, x, y + 2, 3, 2);
  rect(ctx, color, x + 2, y + 4, 1, 2);
  rect(ctx, color, x + 10, y + 3, 2, 1);
  rect(ctx, color, x + 11, y + 4, 1, 3);
  rect(ctx, color, x + 10, y + 7, 2, 1);
  rect(ctx, '#8fd0ee', x + 3, y + 3, 7, 1);
}

function drawHud(ctx, v) {
  const { env } = v;
  drawLawn(ctx);
  rect(ctx, CREAM, 0, 0, 480, 38);
  rect(ctx, TRIM, 0, 38, 480, 2);
  drawPixelText(
    ctx,
    v.duel ? env.t('DUEL', '对决') : `${env.t('GARDEN', '花园')} ${v.level}/${GARDEN_COUNT}`,
    16,
    11,
    LEAF,
    12,
  );
  if (v.duel) {
    for (const p of v.players) {
      const x = p.id === 0 ? 84 : 270;
      drawPixelText(
        ctx,
        env.t(
          `P${p.id + 1} RANGE ${p.range} BOMBS ${p.capacity}`,
          `玩家${p.id + 1} 火力${p.range} 炸弹${p.capacity}`,
        ),
        x,
        12,
        p.id === 0 ? '#13717a' : '#a35a10',
        10,
      );
      drawCanPips(ctx, v, p, x + 114, 12);
    }
  } else {
    const me = v.players[0];
    drawPixelText(
      ctx,
      `${env.t('RANGE', '火力')} ${me.range}  ${env.t('BOMBS', '炸弹')} ${me.capacity}`,
      170,
      12,
      RUST,
      10,
    );
    drawCanIcon(ctx, 281, 12, WATER);
    drawPixelText(ctx, env.t('CAN', '水壶'), 297, 12, '#1d6f9c', 10);
    drawCanPips(ctx, v, me, 321, 12);
  }
  drawPixelText(
    ctx,
    `${Math.max(0, Math.ceil(v.time))}s`,
    462,
    11,
    v.time < 20 ? '#d2371f' : INK,
    12,
    'right',
  );
  if (v.duel)
    drawPixelText(
      ctx,
      env.t('DUEL · LAST GARDENER STANDING', '对决 · 最后幸存者获胜'),
      16,
      27,
      RUST,
      10,
    );
  else {
    drawPixelText(ctx, env.t('HEARTS ', '生命 ') + v.lives, 16, 27, '#c2334d', 10);
    drawPixelText(
      ctx,
      env.t(`DEFEAT ALL RIVALS (${v.rivalsLeft} LEFT)`, `击败所有对手（剩${v.rivalsLeft}个）`),
      84,
      27,
      INK,
      10,
    );
  }
  drawPixelText(
    ctx,
    v.garden.hedges
      ? env.t('HEDGES STOP JETS, THEN REGROW', '树篱可挡喷焰，烧掉后会重长')
      : env.t('WALLS / CRATES / BARRELS STOP JETS', '墙壁 / 木箱 / 堆肥桶可挡喷焰'),
    462,
    27,
    '#4f7a2c',
    10,
    'right',
  );
}

function drawPuddle(ctx, v, x, y, px, py) {
  const drift = Math.floor(v.elapsed * 5 + (speck(x, y) & 7)) % 8,
    since = v.soaked.get(key(x, y));
  rect(ctx, '#1f6f9a', px + 3, py + 2, 24, 26);
  rect(ctx, '#1f6f9a', px + 1, py + 5, 28, 20);
  rect(ctx, '#4fb3dc', px + 4, py + 4, 22, 22);
  rect(ctx, '#4fb3dc', px + 2, py + 7, 26, 16);
  rect(ctx, WATER_PALE, px + 5 + drift, py + 9, 9, 2);
  rect(ctx, WATER_PALE, px + 16 - drift, py + 19, 8, 2);
  rect(ctx, '#ffffff', px + 7 + drift, py + 9, 3, 1);
  if (since === undefined) return;
  const age = v.elapsed - since;
  if (age < 0.9) {
    const grow = Math.round(3 + age * 12);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 15 - grow, py + 15 - grow, grow * 2, grow * 2);
  }
  rect(ctx, '#ffffff', px + 21, py + 3, 4, 5);
  rect(ctx, '#ffffff', px + 22, py + 2, 2, 1);
  rect(ctx, WATER, px + 22, py + 4, 2, 3);
}

function drawBorder(ctx, v, x, y, px, py) {
  const h = speck(x, y, v.level);
  rect(ctx, '#2f8a3e', px, py, CELL, CELL);
  rect(ctx, '#49b454', px + 1, py + 1, 28, 25);
  rect(ctx, '#216a31', px, py + 26, CELL, 4);
  rect(ctx, '#74d868', px + 3 + (h & 7), py + 4, 5, 3);
  rect(ctx, '#74d868', px + 15 + ((h >> 3) & 7), py + 15, 5, 3);
  rect(ctx, '#2f8a3e', px + 4 + ((h >> 6) & 15), py + 20, 4, 2);
  const sway = Math.round(Math.sin(v.elapsed * 1.6 + (h & 15)));
  drawBloom(
    ctx,
    px + 8 + ((h >> 4) & 3) + sway,
    py + 11 + ((h >> 9) & 3),
    h % 3,
    PETALS[(h >> 2) % PETALS.length],
  );
  if (h & 1)
    drawBloom(
      ctx,
      px + 20 + ((h >> 7) & 3) - sway,
      py + 7 + ((h >> 11) & 7),
      (h >> 5) % 3,
      PETALS[(h >> 12) % PETALS.length],
    );
}

function drawStone(ctx, v, x, y, px, py) {
  rect(ctx, '#6f675a', px + 1, py + 2, 28, 28);
  rect(ctx, '#d8d0bc', px + 1, py + 1, 28, 24);
  rect(ctx, '#f4eedd', px + 2, py + 2, 26, 4);
  rect(ctx, '#a99f8b', px + 1, py + 12, 28, 1);
  rect(ctx, '#a99f8b', px + 14, py + 6, 1, 6);
  rect(ctx, '#a99f8b', px + 8, py + 13, 1, 9);
  rect(ctx, '#a99f8b', px + 21, py + 13, 1, 9);
  if (x % 2 || y % 2) return;
  const h = speck(x, y, v.level + 7);
  rect(ctx, '#3f9a46', px + 9, py + 10, 12, 5);
  rect(ctx, '#74d868', px + 11, py + 9, 8, 2);
  drawBloom(ctx, px + 15, py + 8, h % 3, PETALS[(h >> 3) % PETALS.length]);
}

function drawCrate(ctx, v, x, y, px, py) {
  const h = speck(x, y, 3);
  rect(ctx, '#5c3a20', px + 2, py + 5, 26, 24);
  rect(ctx, '#e0ad66', px + 3, py + 8, 24, 19);
  rect(ctx, '#f6d79a', px + 3, py + 8, 24, 2);
  rect(ctx, '#b9813f', px + 3, py + 14, 24, 2);
  rect(ctx, '#b9813f', px + 3, py + 21, 24, 2);
  rect(ctx, '#3d2616', px + 4, py + 5, 22, 3);
  rect(ctx, '#62c94f', px + 7 + (h & 3), py + 1, 2, 5);
  rect(ctx, '#8fe06a', px + 9 + (h & 3), py + 2, 3, 2);
  rect(ctx, '#62c94f', px + 19 - ((h >> 2) & 3), py + 2, 2, 4);
  if (h & 16) drawBloom(ctx, px + 15, py + 3, 2, PETALS[(h >> 5) % PETALS.length]);
  const upgrade = v.drops.get(key(x, y));
  if (upgrade) {
    rect(ctx, '#3c2a1a', px + 9, py + 9, 13, 14);
    drawPixelText(ctx, upgrade === 'range' ? '+' : 'B', px + 15, py + 10, '#ffe58a', 12, 'center');
  }
}

function drawBarrel(ctx, px, py) {
  rect(ctx, '#3d2216', px + 5, py + 4, 20, 24);
  rect(ctx, '#8a5230', px + 6, py + 5, 18, 22);
  rect(ctx, '#a96a3c', px + 8, py + 5, 4, 22);
  rect(ctx, '#f0b94f', px + 5, py + 8, 20, 2);
  rect(ctx, '#f0b94f', px + 5, py + 23, 20, 2);
  rect(ctx, '#fff0a8', px + 13, py + 11, 4, 10);
  rect(ctx, '#fff0a8', px + 10, py + 14, 10, 4);
}

function drawHedge(ctx, x, y, px, py) {
  const h = speck(x, y, 5);
  rect(ctx, '#2b150a55', px + 4, py + 26, 22, 3);
  rect(ctx, HEDGE_EDGE, px + 4, py + 1, 22, 27);
  rect(ctx, HEDGE_EDGE, px + 2, py + 3, 26, 22);
  rect(ctx, HEDGE_BODY, px + 5, py + 2, 20, 23);
  rect(ctx, HEDGE_BODY, px + 3, py + 4, 24, 19);
  rect(ctx, HEDGE_TOP, px + 5, py + 2, 20, 3);
  rect(ctx, HEDGE_TOP, px + 3, py + 4, 2, 3);
  rect(ctx, HEDGE_TOP, px + 25, py + 4, 2, 3);
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++)
      rect(ctx, HEDGE_LEAF, px + 5 + col * 6 + (row % 2) * 3, py + 8 + row * 5, 2, 2);
  rect(ctx, '#5c3a20', px + 7, py + 24, 16, 4);
  rect(ctx, '#b9813f', px + 9, py + 25, 3, 2);
  rect(ctx, '#b9813f', px + 14, py + 25, 3, 2);
  rect(ctx, '#b9813f', px + 19, py + 25, 3, 2);
  rect(ctx, HEDGE_HIP, px + 8 + (h & 3), py + 12, 2, 2);
  rect(ctx, HEDGE_HIP, px + 19 - ((h >> 2) & 3), py + 17, 2, 2);
}

function drawTile(ctx, v, x, y) {
  const px = OX + x * CELL,
    py = OY + y * CELL,
    cell = v.board[y][x];
  if (cell === WALL) {
    const border = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
    if (border) drawBorder(ctx, v, x, y, px, py);
    else {
      rect(ctx, soilOf(v.garden), px, py, CELL, CELL);
      drawStone(ctx, v, x, y, px, py);
    }
    return;
  }
  rect(ctx, soilOf(v.garden), px, py, CELL, CELL);
  if ((x + y) % 2) rect(ctx, '#2b150a2e', px, py, CELL, CELL);
  rect(ctx, '#2b150a26', px + 3, py + 8, 24, 1);
  rect(ctx, '#2b150a26', px + 3, py + 21, 24, 1);
  rect(ctx, '#ffe9c240', px + 5 + (speck(x, y, 1) & 15), py + 14, 2, 1);
  if (v.wet.has(key(x, y))) drawPuddle(ctx, v, x, y, px, py);
  if (cell === BARREL) drawBarrel(ctx, px, py);
  if (cell === CRATE) drawCrate(ctx, v, x, y, px, py);
  if (cell === HEDGE) {
    drawHedge(ctx, x, y, px, py);
    if (v.wet.has(key(x, y))) {
      rect(ctx, HEDGE_EDGE, px + 20, py + 2, 8, 11);
      drawDroplet(ctx, px + 21, py + 3, true);
    }
  }
}

// A burnt hedge leaves a root; in its last SPROUT s it visibly grows back, and the count shows.
function drawSprouts(ctx, v) {
  for (const s of v.sprouts) {
    const left = s.at - v.elapsed,
      px = OX + s.x * CELL,
      py = OY + s.y * CELL;
    rect(ctx, '#3d2616', px + 9, py + 21, 12, 5);
    rect(ctx, '#5c3a20', px + 10, py + 21, 10, 3);
    rect(ctx, '#b9813f', px + 13, py + 22, 4, 1);
    if (left > SPROUT) continue;
    const grown = Math.max(0, Math.min(1, 1 - left / SPROUT)),
      h = 4 + Math.round(grown * 14);
    rect(ctx, HEDGE_BODY, px + 14, py + 24 - h, 2, h);
    rect(ctx, HEDGE_LEAF, px + 9, py + 24 - h, 5, 3);
    rect(ctx, HEDGE_LEAF, px + 16, py + 26 - h, 5, 3);
    if (left > 0) {
      rect(ctx, PLUM, px + 10, py + 1, 10, 11);
      drawPixelText(ctx, String(Math.ceil(left)), px + 15, py + 2, '#d9ffc4', 9, 'center');
    }
  }
}

function drawBomb(ctx, v, b) {
  const x = OX + b.x * CELL,
    y = OY + b.y * CELL,
    left = Math.max(0, b.at - v.elapsed),
    damp = !b.barrel && v.wet.has(key(b.x, b.y)),
    body = left < 0.65 && Math.floor(v.elapsed * 12) % 2 ? '#ff6a4a' : PLUM,
    team = b.owner === 0 ? TEAM[0] : b.owner === 1 ? TEAM[1] : RIVAL;
  rect(ctx, CREAM, x + 6, y + 8, 19, 18);
  rect(ctx, CREAM, x + 9, y + 5, 13, 24);
  rect(ctx, body, x + 7, y + 9, 17, 16);
  rect(ctx, body, x + 10, y + 6, 11, 22);
  rect(ctx, '#7a5a86', x + 10, y + 10, 3, 2);
  rect(ctx, '#62c94f', x + 15, y + 3, 3, 5);
  rect(ctx, damp ? WATER_PALE : '#ff8054', x + 18, y + 1 + (Math.floor(v.elapsed * 9) % 2), 4, 4);
  for (const [dx, dy, w, h] of [
    [3, 14, 7, 4],
    [20, 14, 7, 4],
    [13, 5, 4, 7],
    [13, 21, 4, 7],
  ])
    rect(ctx, '#d9dccb', x + dx, y + dy, w, h);
  rect(ctx, damp ? '#1f6f9a' : PLUM, x + 3, y - 6, 24, 12);
  if (damp) drawDroplet(ctx, x - 5, y - 5, true);
  drawPixelText(ctx, left.toFixed(1), x + 15, y - 5, damp ? '#e4f8ff' : '#fff2c8', 10, 'center');
  rect(ctx, team.pip, x + 12, y + 13, 6, 5);
}

function drawFlame(ctx, f, elapsed) {
  const px = OX + f.x * CELL,
    py = OY + f.y * CELL;
  if (f.until <= elapsed) {
    rect(ctx, '#4a2a18', px + 7, py + 23, 3, 2);
    rect(ctx, '#4a2a18', px + 19, py + 19, 3, 2);
    rect(ctx, PETALS[(f.x + f.y) % PETALS.length], px + 13, py + 12, 3, 2);
    return;
  }
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 1, py + 1, 28, 28);
  rect(ctx, '#ff7a2e', px + 1, py + 6, 28, 18);
  rect(ctx, '#ff7a2e', px + 6, py + 1, 18, 28);
  rect(ctx, '#ffd65a', px + 9, py + 3, 12, 24);
  rect(ctx, '#ffd65a', px + 3, py + 9, 24, 12);
  rect(ctx, '#fffbe0', px + 10, py + 10, 10, 10);
}

function drawActor(ctx, v, a) {
  const { env } = v,
    ax = OX + a.px * CELL + 7,
    ay = OY + a.py * CELL + 7,
    team = a.ai ? RIVAL : TEAM[a.id];
  rect(ctx, '#2b150a55', ax + 1, ay + 15, 14, 3);
  pixelSprite(ctx, BODY, ax, ay, 2, {
    a: team.hat,
    b: '#fff0d1',
    c: '#293d43',
    d: team.coat,
    e: '#3a2418',
  });
  if (!a.ai) {
    drawCanIcon(ctx, ax + 12, ay + 5, a.water > 0 ? WATER : '#b9b3a6');
    if (v.duel) {
      rect(ctx, PLUM, ax + 3, ay - 10, 10, 10);
      drawPixelText(ctx, String(a.id + 1), ax + 8, ay - 9, '#f7e7b7', 9, 'center');
    }
    return;
  }
  const role = ROLES[a.role];
  rect(ctx, PLUM, ax + 2, ay - 12, 12, 12);
  drawPixelText(
    ctx,
    env.t(role.letter.en, role.letter.zh),
    ax + 8,
    ay - 11,
    role.color,
    10,
    'center',
  );
  if (a.restUntil <= v.elapsed && a.arming <= v.elapsed) return;
  rect(ctx, PLUM, ax + 17, ay + 1, 10, 12);
  if (a.restUntil > v.elapsed) drawPixelText(ctx, 'Z', ax + 22, ay + 2, '#c0dcb6', 10, 'center');
  else drawPixelText(ctx, '!', ax + 22, ay + 2, '#fff0ad', 10, 'center');
}

function drawBubble(ctx, text, cx, top, edge, ink) {
  const w = textWidth(text, 10) + 10,
    x = Math.round(clamp(cx - w / 2, 4, 476 - w)),
    y = Math.round(Math.max(44, top));
  rect(ctx, edge, x - 1, y - 1, w + 2, 16);
  rect(ctx, CREAM, x, y, w, 14);
  drawPixelText(ctx, text, x + w / 2, y + 2, ink, 10, 'center');
}

function drawCanTalk(ctx, v) {
  const { env } = v,
    spot = (id) => {
      const p = v.players.find((q) => q.id === id);
      return p?.alive ? [OX + p.px * CELL + 15, OY + p.py * CELL - 22] : null;
    };
  if (v.canNote) {
    const at = spot(v.canNote.id);
    if (at)
      drawBubble(
        ctx,
        v.canNote.kind === 'wet'
          ? env.t('ALREADY WET', '这里已经湿了')
          : env.t('CAN IS EMPTY', '水壶空了'),
        ...at,
        '#d2371f',
        '#8f2414',
      );
    return;
  }
  if (!v.canPrompt) return;
  const at = spot(v.canPrompt.id),
    code = v.canPrompt.id === 1 ? '.' : 'E';
  if (at && Math.floor(v.elapsed * 3) % 4 !== 3)
    drawBubble(
      ctx,
      env.t(
        `WATER (${code}): SOAK THIS CELL, SLOW ITS FUSE`,
        `浇水（${code}）：浇湿这一格，引信变慢`,
      ),
      ...at,
      WATER,
      '#14577d',
    );
}

function drawBanner(ctx, v) {
  const { env, garden } = v;
  rect(ctx, TRIM, STRIP.x, STRIP.y - 1, STRIP.w, STRIP.h + 2);
  rect(ctx, CREAM, STRIP.x, STRIP.y, STRIP.w, STRIP.h);
  const solo = !v.duel;
  if (v.banner > 0 && v.transition <= 0 && v.respawn <= 0) {
    drawPixelText(
      ctx,
      solo
        ? `${v.level}. ${env.t(garden.name.en, garden.name.zh)}`
        : env.t('SYMMETRIC DUEL ARENA', '对称决斗场'),
      240,
      285,
      INK,
      12,
      'center',
    );
    drawPixelText(
      ctx,
      solo
        ? env.t(garden.tip.en, garden.tip.zh)
        : env.t(`${FUSE}s FUSE · LEAVE A SIDE EXIT`, `${FUSE}秒引信 · 留好侧向退路`),
      240,
      299,
      LEAF,
      10,
      'center',
    );
    return;
  }
  const legend = solo
    ? rolesIn(garden)
        .map((name) => {
          const role = ROLES[name];
          return env.t(
            `${role.letter.en} ${role.name.en}: ${role.note.en}`,
            `${role.letter.zh} ${role.name.zh}：${role.note.zh}`,
          );
        })
        .join(' · ')
    : env.t('P1 WASD + Space · P2 Arrows + Enter', '玩家1 WASD+空格 · 玩家2 方向键+回车');
  drawPixelText(ctx, legend, 240, 286, RUST, 10, 'center');
  drawPixelText(
    ctx,
    solo && garden.hedges
      ? env.t(
          `E / K: WATERING CAN · BOMBS BURN ${WET_FUSE}s · ROOTS REGROW IN ${WET_REGROW}s`,
          `E / K：浇水壶 · 炸弹烧${WET_FUSE}秒 · 树根${WET_REGROW}秒重长`,
        )
      : solo
        ? env.t(
            `E / K: WATERING CAN SOAKS YOUR CELL · BOMBS THERE BURN ${WET_FUSE}s`,
            `E / K：浇水壶浇湿脚下的格子 · 那里的炸弹烧${WET_FUSE}秒`,
          )
        : env.t(
            `WATERING CAN: P1 E · P2 PERIOD (.) · SOAKED CELLS BURN ${WET_FUSE}s`,
            `浇水壶：玩家1 E · 玩家2 句号键 · 湿地炸弹烧${WET_FUSE}秒`,
          ),
    240,
    298,
    '#1d6f9c',
    10,
    'center',
  );
}

function drawOverlay(ctx, v) {
  const { env } = v;
  rect(ctx, TRIM, 58, 142, 364, 46);
  rect(ctx, CREAM, 60, 144, 360, 42);
  drawPixelText(
    ctx,
    v.respawn > 0
      ? env.t(`TRY AGAIN — ${v.lives} HEARTS`, `再试一次 — ${v.lives} 生命`)
      : env.t('GARDEN CLEARED!', '花园已清空！'),
    240,
    157,
    v.respawn > 0 ? '#c2334d' : LEAF,
    18,
    'center',
  );
}

function drawButterflies(ctx, v) {
  for (let n = 0; n < 3; n++) {
    const turn = v.elapsed * (0.31 + n * 0.09) + n * 2.1,
      x = Math.round(240 + Math.cos(turn) * (205 - n * 12)),
      y = Math.round(162 + Math.sin(turn * 1.7 + n) * (104 - n * 9)),
      flap = Math.floor(v.elapsed * 9 + n) % 2,
      wing = PETALS[(n * 2 + 3) % PETALS.length];
    rect(ctx, wing, x - 3, y - 2 + flap, 3, 4 - flap * 2);
    rect(ctx, wing, x + 1, y - 2 + flap, 3, 4 - flap * 2);
    rect(ctx, INK, x, y - 1, 1, 3);
  }
}

function drawMotes(ctx, v) {
  for (const r of v.fx.rings) {
    const t = 1 - r.life / r.span,
      grow = Math.round(4 + t * 16);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(
      OX + r.x * CELL + 15 - grow,
      OY + r.y * CELL + 15 - grow * 0.6,
      grow * 2,
      grow * 1.2,
    );
  }
  for (const m of v.fx.motes) {
    const small = m.life < m.span * 0.3 ? 1 : 0;
    rect(ctx, m.color, Math.round(m.x), Math.round(m.y), m.size - small, m.size - small);
  }
}

export function drawGame(ctx, v) {
  drawHud(ctx, v);
  const quake =
    v.phase === 'playing' && v.fx.shake > 0
      ? Math.round(Math.sin(v.fx.clock * 95) * v.fx.shake * 9)
      : 0;
  ctx.save();
  ctx.translate(quake, quake ? Math.round(Math.cos(v.fx.clock * 71) * 1) : 0);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, v, x, y);
  for (const p of v.pickups) {
    const x = OX + p.x * CELL,
      y = OY + p.y * CELL + Math.round(Math.sin(v.elapsed * 5 + p.x) * 1);
    rect(ctx, INK, x + 6, y + 6, 18, 18);
    rect(ctx, '#fff3c4', x + 7, y + 7, 16, 16);
    rect(ctx, '#ff7fb0', x + 7, y + 7, 16, 2);
    drawPixelText(ctx, p.type === 'range' ? '+' : 'B', x + 15, y + 9, '#b0392a', 13, 'center');
  }
  // Preview: white-gold dots where the jets will pass, orange where compost barrels add more.
  for (const b of v.bombs) {
    const plan = blastPlan(v.board, b.x, b.y, b.range),
      soon = b.at - v.elapsed < 0.75;
    for (const [list, soonColor, farColor] of [
      [plan.cells, '#ffc677cc', '#f3c87880'],
      [plan.chained, '#ff7a4fee', '#ff7a4fb0'],
    ])
      for (const [x, y] of list) {
        rect(ctx, '#2b150a', OX + x * CELL + 11, OY + y * CELL + 11, 8, 8);
        rect(ctx, CREAM, OX + x * CELL + 12, OY + y * CELL + 12, 6, 6);
        rect(ctx, soon ? soonColor : farColor, OX + x * CELL + 12, OY + y * CELL + 12, 6, 6);
      }
  }
  drawSprouts(ctx, v);
  for (const b of v.bombs) drawBomb(ctx, v, b);
  for (const f of v.flames) drawFlame(ctx, f, v.elapsed);
  for (const f of v.fronts) {
    if (v.board[f.y]?.[f.x] === WALL || v.board[f.y]?.[f.x] === undefined) continue;
    const t = Math.max(0, Math.min(1, 1 - (f.at - v.elapsed) / FRONT_STEP)),
      x = OX + (f.x - f.dx * (1 - t)) * CELL + 15,
      y = OY + (f.y - f.dy * (1 - t)) * CELL + 15;
    rect(ctx, '#fff0b4', x - 3, y - 3, 6, 6);
    rect(ctx, '#fff0b4', x - f.dx * 6 - 2, y - f.dy * 6 - 2, 4, 4);
  }
  for (const a of [...v.players, ...v.enemies]) if (a.alive) drawActor(ctx, v, a);
  v.particles.forEach((p, n) =>
    rect(ctx, p.leaf ? '#2f8a4a' : n % 2 ? '#e0ad66' : '#62c94f', p.x, p.y, 3, 3),
  );
  drawMotes(ctx, v);
  drawButterflies(ctx, v);
  ctx.restore();
  drawCanTalk(ctx, v);
  drawBanner(ctx, v);
  if (v.transition > 0 || v.respawn > 0) drawOverlay(ctx, v);
}

export function drawMenu(ctx, v) {
  const { env, menu } = v;
  drawLawn(ctx);
  rect(ctx, CREAM, 0, 0, 480, 28);
  rect(ctx, TRIM, 0, 28, 480, 2);
  drawPixelText(
    ctx,
    env.t('BOMB GARDEN · CHOOSE A GARDEN', '炸弹花园 · 选择花园'),
    16,
    9,
    LEAF,
    12,
  );
  if (v.menuNote)
    drawPixelText(ctx, env.t(v.menuNote.en, v.menuNote.zh), 464, 10, '#d2371f', 10, 'right');
  GARDENS.forEach((g, i) => {
    const n = i + 1,
      q = menuCell(n),
      open = n <= menu.unlocked;
    if (n === menu.cursor) rect(ctx, '#ffffff', q.x - 2, q.y - 2, q.w + 4, q.h + 4);
    rect(ctx, n === menu.cursor ? '#ff4f93' : '#3d2616', q.x, q.y, q.w, q.h);
    rect(ctx, open ? soilOf(g) : '#4f6a45', q.x + 2, q.y + 2, q.w - 4, q.h - 4);
    if (open) {
      rect(ctx, n < menu.unlocked ? '#49b454' : '#ffd84a', q.x + 2, q.y + 2, q.w - 4, 5);
      if (n < menu.unlocked)
        for (let k = 0; k < 3; k++)
          drawBloom(ctx, q.x + 9 + k * 17, q.y + 5, k % 3, PETALS[(n + k * 2) % PETALS.length]);
    }
    drawPixelText(
      ctx,
      String(n),
      q.x + q.w / 2,
      q.y + 11,
      open ? '#ffffff' : '#9db58f',
      16,
      'center',
    );
    if (!open) {
      rect(ctx, '#2f4429', q.x + q.w / 2 - 6, q.y + 31, 12, 8);
      rect(ctx, '#2f4429', q.x + q.w / 2 - 4, q.y + 28, 8, 3);
      return;
    }
    const roles = g.foes.map((foe) => ROLES[foe[2]]);
    roles.forEach((role, k) => {
      const x = q.x + q.w / 2 + (k - (roles.length - 1) / 2) * 12;
      drawPixelText(
        ctx,
        env.t(role.letter.en, role.letter.zh),
        x,
        q.y + 30,
        role.color,
        10,
        'center',
      );
    });
  });
  const garden = GARDENS[menu.cursor - 1];
  rect(ctx, TRIM, 8, 236, 464, 78);
  rect(ctx, CREAM, 10, 238, 460, 74);
  drawPixelText(ctx, `${menu.cursor}. ${env.t(garden.name.en, garden.name.zh)}`, 20, 243, INK, 14);
  drawPixelText(ctx, env.t(garden.tip.en, garden.tip.zh), 20, 262, LEAF, 10);
  const rivals = rolesIn(garden)
    .map((name) => env.t(ROLES[name].name.en, ROLES[name].name.zh))
    .join(', ');
  drawPixelText(
    ctx,
    env.t(
      `RIVALS ${garden.foes.length}: ${rivals} · TIME ${garden.time}s`,
      `对手 ${garden.foes.length}：${rivals} · 时间 ${garden.time}秒`,
    ),
    20,
    277,
    RUST,
    10,
  );
  drawPixelText(
    ctx,
    env.t(
      'ARROWS / WASD: PICK · SPACE OR 2ND TAP: START',
      '方向键 / WASD：选择 · 空格或再点一次：开始',
    ),
    20,
    294,
    '#1d6f9c',
    10,
  );
}
