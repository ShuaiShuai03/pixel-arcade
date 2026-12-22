// Neon Snake board drawing: floor, terrain, fruit and the snake itself.
import { background, drawPixelText as text } from '../shared/utils.js';
import { COLS, ROWS } from './neon-snake-levels.js';
import { isGateOpen } from './neon-snake-rules.js';
import { MOLT, SHED_SECONDS, PUFF_SECONDS } from './neon-snake-molt.js';

export const CELL = 20;
export const TOP = 40;
export const INK = '#04050b';
export const THEMES = Object.freeze([
  Object.freeze({
    floor: '#03110c',
    grid: '#0a2a1e',
    node: '#1a5c42',
    wall: '#062a1e',
    edge: '#2be39a',
    fruit: '#ff5c93',
  }),
  Object.freeze({
    floor: '#040b1c',
    grid: '#0d2149',
    node: '#21489a',
    wall: '#0a1c44',
    edge: '#4da3ff',
    fruit: '#ffae3b',
  }),
  Object.freeze({
    floor: '#0c071b',
    grid: '#231449',
    node: '#4a2a94',
    wall: '#1b0e3d',
    edge: '#a877ff',
    fruit: '#ffe45c',
  }),
  Object.freeze({
    floor: '#170510',
    grid: '#3d0f2c',
    node: '#7f1f5c',
    wall: '#300b24',
    edge: '#ff5fb7',
    fruit: '#ffd83d',
  }),
]);
const SNAKE = Object.freeze({ tube: '#8dff3a', mid: '#c9ff7a', core: '#f6ffe0', eye: '#07140a' });
const HUSK = '#e6dcff';
const key = (p) => `${p.x},${p.y}`;
const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

export function arrow(ctx, x, y, d, color, size = 5) {
  const px = -d.y,
    py = d.x;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - d.x * size, y - d.y * size);
  ctx.lineTo(x + d.x * size, y + d.y * size);
  ctx.moveTo(x + d.x * size - px * 3 - d.x * 3, y + d.y * size - py * 3 - d.y * 3);
  ctx.lineTo(x + d.x * size, y + d.y * size);
  ctx.lineTo(x + d.x * size + px * 3 - d.x * 3, y + d.y * size + py * 3 - d.y * 3);
  ctx.stroke();
}

function tube(ctx, cells, inset, color) {
  const size = CELL - inset * 2;
  ctx.fillStyle = color;
  cells.forEach((p, n) => {
    const x = p.x * CELL + inset,
      y = p.y * CELL + TOP + inset,
      next = cells[n + 1];
    ctx.fillRect(x, y, size, size);
    if (!next || !adjacent(p, next)) return;
    ctx.fillRect(
      Math.min(p.x, next.x) * CELL + inset,
      Math.min(p.y, next.y) * CELL + TOP + inset,
      size + Math.abs(next.x - p.x) * CELL,
      size + Math.abs(next.y - p.y) * CELL,
    );
  });
}

function fruit(ctx, s, p, color) {
  const x = p.x * CELL,
    y = p.y * CELL + TOP,
    beat = Math.floor((s.time || 0) * 4) % 2;
  ctx.fillStyle = `${color}22`;
  ctx.fillRect(x - 3 - beat, y - 3 - beat, 26 + beat * 2, 26 + beat * 2);
  ctx.fillStyle = `${color}55`;
  ctx.fillRect(x + 1, y + 3, 18, 15);
  ctx.fillRect(x + 3, y + 1, 14, 18);
  ctx.fillStyle = color;
  ctx.fillRect(x + 3, y + 7, 14, 8);
  ctx.fillRect(x + 5, y + 5, 10, 12);
  ctx.fillStyle = '#fffbe8';
  ctx.fillRect(x + 7, y + 8, 6, 5);
  ctx.fillRect(x + 6, y + 6, 3, 3);
  ctx.fillStyle = SNAKE.tube;
  ctx.fillRect(x + 9, y + 1, 2, 4);
  ctx.fillRect(x + 11, y + 2, 4, 2);
}

function floor(ctx, s, theme) {
  const t = THEMES[theme];
  ctx.fillStyle = t.floor;
  ctx.fillRect(0, TOP, 480, 280);
  ctx.fillStyle = t.grid;
  for (let x = 1; x < COLS; x++) ctx.fillRect(x * CELL, TOP, 1, 280);
  for (let y = 1; y < ROWS; y++) ctx.fillRect(0, TOP + y * CELL, 480, 1);
  ctx.fillStyle = t.node;
  for (let y = 1; y < ROWS; y++)
    for (let x = 1; x < COLS; x++) {
      const lit = (x * 7 + y * 11 + theme * 3) % 13 === 0;
      ctx.fillRect(x * CELL - (lit ? 2 : 0), TOP + y * CELL, lit ? 5 : 1, 1);
      if (lit) ctx.fillRect(x * CELL, TOP + y * CELL - 2, 1, 5);
    }
  const sweep = TOP + (Math.floor((s.time || 0) * 36) % 300);
  if (sweep < 318) {
    ctx.fillStyle = `${t.edge}16`;
    ctx.fillRect(0, sweep, 480, 2);
  }
}

function scanlines(ctx) {
  ctx.fillStyle = '#00000040';
  for (let y = TOP + 1; y < 320; y += 4) ctx.fillRect(0, y, 480, 1);
}

function underpass(ctx, theme, p) {
  const x = p.x * CELL,
    y = p.y * CELL + TOP;
  ctx.fillStyle = '#0a1420';
  ctx.fillRect(x, y, CELL, CELL);
  ctx.fillStyle = `${THEMES[theme].edge}aa`;
  ctx.fillRect(x, y + 1, CELL, 2);
  ctx.fillRect(x, y + 17, CELL, 2);
  arrow(ctx, x + 5, y + 10, { x: -1, y: 0 }, '#8ff3ff', 3);
  arrow(ctx, x + 15, y + 10, { x: 1, y: 0 }, '#8ff3ff', 3);
}

const PORTAL_COLORS = Object.freeze(['#d07bff', '#4fe3ff', '#ffa04a']);
export const portalColor = (id) => PORTAL_COLORS[id % PORTAL_COLORS.length];
function portalPad(ctx, s, p, cell) {
  const x = cell.x * CELL,
    y = cell.y * CELL + TOP,
    color = portalColor(p.id),
    pulse = Math.floor((s.time || 0) * 6) % 3;
  ctx.fillStyle = `${color}26`;
  ctx.fillRect(x - 2, y - 2, 24, 24);
  ctx.fillStyle = INK;
  ctx.fillRect(x + 1, y + 1, 18, 18);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 3, y + 3, 14, 14);
  ctx.strokeRect(x + 7 - pulse, y + 7 - pulse, 6 + pulse * 2, 6 + pulse * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 9, y + 9, 2, 2);
}

const solidCache = new WeakMap();
function solidSet(rocks) {
  if (!solidCache.has(rocks)) solidCache.set(rocks, new Set(rocks.map(key)));
  return solidCache.get(rocks);
}
function rock(ctx, theme, r, solid) {
  const x = r.x * CELL,
    y = r.y * CELL + TOP,
    t = THEMES[theme],
    open = (dx, dy) => !solid.has(`${r.x + dx},${r.y + dy}`);
  ctx.fillStyle = t.wall;
  ctx.fillRect(x, y, CELL, CELL);
  ctx.fillStyle = `${t.edge}30`;
  if (theme === 0) {
    ctx.fillRect(x + 4, y + 5, 4, 4);
    ctx.fillRect(x + 12, y + 11, 4, 4);
  } else if (theme === 1) {
    ctx.fillRect(x + 2, y + 9, 16, 2);
    ctx.fillRect(x + 9, y + 2, 2, 7);
  } else if (theme === 2) {
    ctx.fillRect(x + 3, y + 3, 14, 2);
    ctx.fillRect(x + 3, y + 15, 14, 2);
  } else {
    ctx.fillRect(x + 4, y + 4, 12, 12);
    ctx.fillStyle = t.wall;
    ctx.fillRect(x + 7, y + 7, 6, 6);
  }
  for (const [dx, dy] of [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ]) {
    if (!open(dx, dy)) continue;
    const across = dx === 0,
      ex = x + (dx > 0 ? 18 : 0),
      ey = y + (dy > 0 ? 18 : 0);
    ctx.fillStyle = `${t.edge}38`;
    ctx.fillRect(
      ex - (dx < 0 ? 2 : 0),
      ey - (dy < 0 ? 2 : 0),
      across ? CELL : 4,
      across ? 4 : CELL,
    );
    ctx.fillStyle = t.edge;
    ctx.fillRect(ex, ey, across ? CELL : 2, across ? 2 : CELL);
  }
}

function gate(ctx, s, g) {
  const x = g.x * CELL,
    y = g.y * CELL + TOP,
    open = isGateOpen(s, g),
    scheduled = Math.floor(s.stageSteps / s.gatePeriod) % 2 === g.group,
    post = open ? '#35f0c4' : '#ff6a3d';
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, 20, 20);
  ctx.fillStyle = `${post}40`;
  ctx.fillRect(x - 1, y, 5, 20);
  ctx.fillRect(x + 16, y, 5, 20);
  ctx.fillStyle = post;
  ctx.fillRect(x, y, 3, 20);
  ctx.fillRect(x + 17, y, 3, 20);
  if (open) {
    ctx.fillStyle = '#1b6f5f';
    ctx.fillRect(x + 4, y + 2, 12, 2);
    ctx.fillRect(x + 4, y + 16, 12, 2);
  } else {
    ctx.fillStyle = '#ff6a3d66';
    ctx.fillRect(x + 3, y + 1, 14, 18);
    ctx.fillStyle = '#ff9a5c';
    for (let k = 5; k < 17; k += 5) ctx.fillRect(x + k, y + 2, 2, 16);
    ctx.fillStyle = '#fff1c9';
    ctx.fillRect(x + 6, y + 4, 8, 11);
  }
  text(ctx, g.label, x + 10, y + 4, open ? '#b8ffe9' : '#3a0d05', 10, 'center');
  if (open && !scheduled) {
    ctx.fillStyle = '#fff27a';
    ctx.fillRect(x + 1, y + 1, 4, 4);
    ctx.fillRect(x + 15, y + 15, 4, 4);
  }
}

function husk(ctx, s) {
  if (!s.husk) return;
  const cells = s.husk.cells,
    fade = Math.max(0.3, Math.min(1, (s.husk.left - (s.progress || 0) * 0.6) / MOLT.huskMoves));
  ctx.globalAlpha = fade;
  tube(ctx, cells, 2, `${HUSK}33`);
  tube(ctx, cells, 5, `${INK}99`);
  ctx.strokeStyle = HUSK;
  ctx.lineWidth = 1;
  for (const p of cells) {
    const x = p.x * CELL,
      y = p.y * CELL + TOP;
    ctx.strokeRect(x + 2.5, y + 2.5, 15, 15);
    ctx.fillStyle = HUSK;
    for (let n = 0; n < s.husk.left; n++) ctx.fillRect(x + 5 + n * 4, y + 9, 2, 2);
    ctx.fillRect(x + 2, y + 2, 3, 1);
    ctx.fillRect(x + 15, y + 17, 3, 1);
  }
  ctx.globalAlpha = 1;
  if (s.shedFlash > 0 && s.phase === 'playing') {
    const grow = (SHED_SECONDS - s.shedFlash) * 20;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (const p of cells)
      ctx.strokeRect(
        p.x * CELL + 2 - grow,
        p.y * CELL + TOP + 2 - grow,
        16 + grow * 2,
        16 + grow * 2,
      );
  }
}

function snakeBody(ctx, s) {
  const live = s.phase === 'playing',
    flash = live ? s.flash : 0,
    last = s.snake.length - 1,
    flicker = Math.floor((s.time || 0) * 9) % 2 ? '2e' : '24';
  if (last < 0) return;
  // Body links join adjacent cell centers; a link through a portal pair is broken, not drawn.
  tube(ctx, s.snake, 0, `${SNAKE.tube}${flicker}`);
  tube(ctx, s.snake, 2, `${SNAKE.tube}66`);
  tube(ctx, s.snake, 4, SNAKE.tube);
  tube(ctx, s.snake, 6, SNAKE.mid);
  tube(ctx, s.snake, 8, SNAKE.core);
  if (last > 0) {
    const p = s.snake[last];
    ctx.fillStyle = INK;
    ctx.fillRect(p.x * CELL + 8, p.y * CELL + TOP + 8, 4, 4);
  }
  if (flash > 0) {
    const p = s.snake[Math.min(last, Math.floor((1 - flash / 0.25) * (last + 1)))];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x * CELL + 3, p.y * CELL + TOP + 3, 14, 14);
  }
  const h = s.snake[0],
    x = h.x * CELL,
    y = h.y * CELL + TOP;
  ctx.fillStyle = `${SNAKE.tube}55`;
  ctx.fillRect(x - 1, y - 1, 22, 22);
  ctx.fillStyle = flash > 0 ? '#ffffff' : SNAKE.mid;
  ctx.fillRect(x + 2, y + 2, 16, 16);
  ctx.fillStyle = SNAKE.core;
  ctx.fillRect(x + 5, y + 5, 10, 10);
  head(ctx, s.direction, x + 10, y + 10);
}

function head(ctx, d, cx, cy) {
  const px = -d.y,
    py = d.x;
  ctx.fillStyle = SNAKE.eye;
  for (const side of [-1, 1])
    ctx.fillRect(
      Math.round(cx + d.x * 3 + px * side * 4) - 2,
      Math.round(cy + d.y * 3 + py * side * 4) - 2,
      4,
      4,
    );
  ctx.fillStyle = '#ff4f7b';
  ctx.fillRect(cx + d.x * 9 - 1, cy + d.y * 9 - 1, 2, 2);
}

function effects(ctx, s) {
  if (s.phase === 'playing') {
    if (s.warpFlash) {
      const grow = (0.3 - s.warpFlash.life) * 30;
      ctx.strokeStyle = '#f3e6ff';
      ctx.lineWidth = 2;
      for (const c of [s.warpFlash.from, s.warpFlash.to])
        ctx.strokeRect(
          c.x * CELL - grow + 1,
          c.y * CELL + TOP - grow + 1,
          18 + grow * 2,
          18 + grow * 2,
        );
    }
    for (const e of s.celebration) {
      const spread = (0.35 - e.life) * 40,
        cx = e.x * CELL + 9,
        cy = e.y * CELL + TOP + 9;
      ctx.strokeStyle = '#fff6b0';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        cx - 8 - spread + 0.5,
        cy - 8 - spread + 0.5,
        17 + spread * 2,
        17 + spread * 2,
      );
      ctx.fillStyle = '#ffffff';
      for (let n = 0; n < 8; n++)
        ctx.fillRect(
          cx + Math.round(Math.cos((n * Math.PI) / 4) * (8 + spread * 1.3)),
          cy + Math.round(Math.sin((n * Math.PI) / 4) * (8 + spread * 1.3)),
          2,
          2,
        );
    }
    for (const puff of s.puffs ?? []) {
      const drift = (PUFF_SECONDS - puff.life) * 26,
        cx = puff.x * CELL + 9,
        cy = puff.y * CELL + TOP + 9;
      ctx.fillStyle = `${HUSK}aa`;
      for (let n = 0; n < 4; n++)
        ctx.fillRect(
          cx + Math.round(Math.cos(n * 1.57 + 0.8) * (4 + drift)),
          cy + Math.round(Math.sin(n * 1.57 + 0.8) * (4 + drift) - drift * 0.4),
          2,
          2,
        );
    }
  }
  if (!s.crash) return;
  const x = Math.max(0, Math.min(COLS - 1, s.crash.x)) * CELL,
    y = Math.max(0, Math.min(ROWS - 1, s.crash.y)) * CELL + TOP;
  ctx.fillStyle = '#ff3b5c33';
  ctx.fillRect(x - 2, y - 2, 24, 24);
  ctx.strokeStyle = '#ff5c7a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, 18, 18);
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 5);
  ctx.lineTo(x + 15, y + 15);
  ctx.moveTo(x + 15, y + 5);
  ctx.lineTo(x + 5, y + 15);
  ctx.stroke();
}

function queuedTurn(ctx, s) {
  if (!s.queue.length || s.betweenGardens) return;
  const p = s.snake[0],
    d = s.queue[0],
    x = (p.x + d.x) * CELL,
    y = (p.y + d.y) * CELL + TOP;
  if (x < 0 || x >= 480 || y < TOP || y >= 320) return;
  ctx.strokeStyle = '#7deaff';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 1.5, y + 1.5, 17, 17);
  arrow(ctx, x + 10, y + 10, d, '#d6fbff', 4);
}

export function drawBoard(ctx, s, theme) {
  const solid = solidSet(s.rocks);
  background(ctx, INK);
  floor(ctx, s, theme);
  for (const p of s.underpasses) underpass(ctx, theme, p);
  for (const r of s.rocks) rock(ctx, theme, r, solid);
  for (const g of s.gates) gate(ctx, s, g);
  for (const p of s.portals ?? []) for (const c of [p.a, p.b]) portalPad(ctx, s, p, c);
  if (s.food) fruit(ctx, s, s.food, THEMES[theme].fruit);
  husk(ctx, s);
  queuedTurn(ctx, s);
  snakeBody(ctx, s);
  effects(ctx, s);
  scanlines(ctx);
  ctx.fillStyle = `${THEMES[theme].edge}44`;
  ctx.fillRect(0, TOP, 480, 4);
  ctx.fillRect(0, 316, 480, 4);
  ctx.fillRect(0, TOP, 4, 280);
  ctx.fillRect(476, TOP, 4, 280);
  ctx.strokeStyle = THEMES[theme].edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, TOP + 1, 478, 278);
}
