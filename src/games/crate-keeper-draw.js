// Crate Keeper drawing: the warehouse board, crates, worker and heads-up display.
import { background, drawPixelText as text, clamp, pixelSprite } from '../shared/utils.js';
import { DIRECTIONS, adjacent, cellPoint } from './crate-keeper-solver.js';
import { LEVEL_COUNT, TITLES, LESSONS } from './crate-keeper-levels.js';
import { BLANK } from './crate-keeper-manifest.js';

const TONES = [
  {
    style: 'timber',
    floor: ['#625a4e', '#585146'],
    joint: '#3d3831',
    speck: '#7d7564',
    wall: '#6b4526',
    wallDark: '#38230f',
    wallLight: '#9d6f3d',
  },
  {
    style: 'brick',
    floor: ['#5d442a', '#543c23'],
    joint: '#372511',
    speck: '#775a3c',
    wall: '#8a483b',
    wallDark: '#4b2620',
    wallLight: '#bd735b',
  },
  {
    style: 'steel',
    floor: ['#494e57', '#40454d'],
    joint: '#2a2e35',
    speck: '#656d78',
    wall: '#54737f',
    wallDark: '#33474f',
    wallLight: '#97b7c0',
  },
];
export const STAMP_INK = {
  ring: { paint: '#a3261b', bay: '#f0694c' },
  peak: { paint: '#1b4c88', bay: '#63bde6' },
  bars: { paint: '#2a1f16', bay: '#f3dc7c' },
};
const ARROWS = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
const WORKER = [
  '..YYYY..',
  'YYYYYYYY',
  '.SSSSSS.',
  '.SKSSKS.',
  '..SSSS..',
  '.BBBBBB.',
  'BBYBBYBB',
  '.BBBBBB.',
  '..KKKK..',
  '.KK..KK.',
];
const TICK = [
  [1, 4],
  [2, 5],
  [3, 6],
  [4, 5],
  [5, 4],
  [6, 3],
  [7, 2],
];
const LAMPS = [38, 442];
const FX_SECONDS = 0.4;
const CLIP = { x: 411, y: 74, w: 63 };
const TALLY = { x: 8, y: 96 };
const INK = '#3a2a1a';
const PAPER = '#f2e6c6';

export function crateLayout(w, h) {
  const size = Math.min(46, Math.floor(420 / w), Math.floor(242 / h));
  return { size, ox: Math.floor((480 - w * size) / 2), oy: 42 + Math.floor((242 - h * size) / 2) };
}

export function drawStamp(ctx, stamp, cx, cy, g, color) {
  const half = Math.floor(g / 2),
    x = Math.round(cx) - half,
    y = Math.round(cy) - half,
    t = Math.max(2, Math.round(g / 5));
  ctx.fillStyle = color;
  if (stamp === 'ring') {
    ctx.fillRect(x + t, y, g - 2 * t, t);
    ctx.fillRect(x + t, y + g - t, g - 2 * t, t);
    ctx.fillRect(x, y + t, t, g - 2 * t);
    ctx.fillRect(x + g - t, y + t, t, g - 2 * t);
  } else if (stamp === 'peak') {
    const rows = Math.max(3, Math.floor(g / 2)),
      rowHeight = g / rows;
    for (let k = 0; k < rows; k++) {
      const width = Math.max(2, Math.round(((k + 1) / rows) * g));
      ctx.fillRect(
        Math.round(cx - width / 2),
        Math.round(y + k * rowHeight),
        width,
        Math.ceil(rowHeight),
      );
    }
  } else if (stamp === 'bars') {
    for (let k = 0; k < 3; k++) ctx.fillRect(x, y + Math.round((k * (g - t)) / 2), g, t);
  }
}

function drawTick(ctx, x, y, color) {
  ctx.fillStyle = color;
  for (const [dx, dy] of TICK) ctx.fillRect(x + dx, y + dy, 1, 2);
}

function drawLamp(ctx, x, time) {
  const dim = Math.floor(time * 8) % 13 === 0 ? 0.7 : 1;
  ctx.fillStyle = `rgba(255, 190, 96, ${0.07 * dim})`;
  for (let k = 0; k < 10; k++) {
    ctx.fillRect(x - 12 - k * 6, 60 + k * 22, 24 + k * 12, 22);
    ctx.fillRect(x - 6 - k * 3, 60 + k * 22, 12 + k * 6, 22);
  }
  ctx.fillRect(x - 9, 60, 19, 9);
  ctx.fillStyle = '#0c0704';
  ctx.fillRect(x, 45, 1, 6);
  ctx.fillStyle = '#4a3a26';
  ctx.fillRect(x - 5, 51, 11, 3);
  ctx.fillStyle = '#62502f';
  ctx.fillRect(x - 8, 54, 17, 3);
  ctx.fillStyle = dim < 1 ? '#f0c878' : '#ffe6a8';
  ctx.fillRect(x - 3, 57, 7, 3);
}

function drawBackdrop(ctx, time) {
  background(ctx, '#1a110a');
  for (let n = 0; n < 20; n++) {
    ctx.fillStyle = n % 2 ? '#21160d' : '#1d130b';
    ctx.fillRect(n * 24, 40, 23, 247);
    ctx.fillStyle = '#120b06';
    ctx.fillRect(n * 24 + 23, 40, 1, 247);
  }
  ctx.fillStyle = '#2e1d10';
  ctx.fillRect(0, 40, 480, 5);
  ctx.fillRect(0, 281, 480, 6);
  ctx.fillStyle = '#4a3119';
  ctx.fillRect(0, 44, 480, 1);
  ctx.fillRect(0, 281, 480, 1);
  for (const [x, y, w] of [
    [10, 246, 30],
    [36, 256, 26],
    [16, 222, 24],
    [424, 250, 28],
    [446, 232, 24],
  ]) {
    ctx.fillStyle = '#2b1c10';
    ctx.fillRect(x, y, w, 281 - y);
    ctx.fillStyle = '#44301c';
    ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = '#1c1109';
    ctx.fillRect(x + Math.floor(w / 2), y + 2, 1, 279 - y);
  }
  for (const x of LAMPS) drawLamp(ctx, x, time);
  ctx.fillStyle = 'rgba(255, 226, 170, 0.5)';
  for (let n = 0; n < 12; n++) {
    const y = 62 + ((n * 41 + time * 9) % 210),
      x = LAMPS[n % 2] + Math.sin(time * 1.5 + n * 2.3) * (8 + (y - 60) * 0.25);
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}

function drawWall(ctx, tone, x, y, px, py, size) {
  ctx.fillStyle = tone.wallDark;
  ctx.fillRect(px, py, size, size);
  ctx.fillStyle = tone.wall;
  ctx.fillRect(px + 1, py + 1, size - 2, size - 5);
  ctx.fillStyle = tone.wallLight;
  ctx.fillRect(px + 1, py + 1, size - 2, 2);
  ctx.fillStyle = tone.wallDark;
  if (tone.style === 'timber') {
    const third = Math.floor(size / 3);
    ctx.fillRect(px + third, py + 3, 1, size - 7);
    ctx.fillRect(px + 2 * third, py + 3, 1, size - 7);
    if ((x + y) % 2) {
      ctx.fillStyle = '#d8b27a';
      ctx.fillRect(px + 4, py + 6, 1, 1);
      ctx.fillRect(px + size - 6, py + size - 9, 1, 1);
    }
  } else if (tone.style === 'brick') {
    const course = Math.floor((size - 5) / 3);
    for (let k = 0; k < 3; k++) {
      if (k) ctx.fillRect(px + 1, py + 2 + k * course, size - 2, 1);
      ctx.fillRect(
        px + Math.floor(size * ((k + y) % 2 ? 0.3 : 0.66)),
        py + 3 + k * course,
        1,
        course - 1,
      );
    }
  } else {
    for (let rib = 4; rib < size - 4; rib += 7) {
      ctx.fillStyle = tone.wallDark;
      ctx.fillRect(px + rib, py + 3, 2, size - 8);
      ctx.fillStyle = tone.wallLight;
      ctx.fillRect(px + rib + 2, py + 3, 1, size - 8);
    }
  }
}

function drawFloor(ctx, tone, x, y, px, py, size) {
  ctx.fillStyle = tone.floor[(x + y) % 2];
  ctx.fillRect(px, py, size, size);
  ctx.fillStyle = tone.joint;
  ctx.fillRect(px + size - 1, py, 1, size);
  ctx.fillRect(px, py + size - 1, size, 1);
  if (tone.style === 'brick') ctx.fillRect(px, py + Math.floor(size / 2), size - 1, 1);
  ctx.fillStyle = tone.speck;
  ctx.fillRect(px + 6, py + 7, 2, 1);
  if ((x + 2 * y) % 3 === 0) ctx.fillRect(px + size - 11, py + size - 9, 3, 1);
  ctx.fillStyle = 'rgba(238, 232, 210, 0.34)';
  if ((x * 3 + y * 5) % 7 === 0) {
    ctx.fillRect(px + 5, py + size - 9, 7, 1);
    ctx.fillRect(px + 8, py + size - 12, 1, 7);
  } else if ((x * 5 + y * 3) % 11 === 0) {
    for (let k = 0; k < 3; k++) ctx.fillRect(px + 5 + k * 8, py + 5 + k, 5, 1);
  }
}

function drawBay(ctx, s, i, px, py, size) {
  const { state } = s,
    stamp = s.docks[i],
    occupied = state.crates.includes(i) && s.motion?.crate?.toIndex !== i,
    sorted = occupied && s.cargo.on[i] === stamp,
    arm = Math.floor(size * 0.26);
  ctx.fillStyle = 'rgba(18, 10, 4, 0.3)';
  ctx.fillRect(px + 3, py + 3, size - 7, size - 7);
  ctx.fillStyle = !occupied ? '#f2c84b' : sorted ? '#8fd67a' : '#f0963a';
  for (const [cx, cy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const bx = cx ? px + size - 3 - arm : px + 1,
      by = cy ? py + size - 4 : py + 1;
    ctx.fillRect(bx, by, arm, 2);
    ctx.fillRect(cx ? px + size - 4 : px + 1, cy ? py + size - 3 - arm : py + 1, 2, arm);
  }
  if (!occupied)
    drawStamp(
      ctx,
      stamp,
      px + size / 2 - 0.5,
      py + size / 2 - 0.5,
      2 * Math.floor(size * 0.22),
      STAMP_INK[stamp].bay,
    );
}

/** An open pit: a dark shaft with a lit rim. A filled pit shows the crate lid set into the floor. */
function drawPit(ctx, px, py, size, filled) {
  const m = Math.max(3, Math.floor(size * 0.1));
  if (filled) {
    ctx.fillStyle = '#5a4026';
    ctx.fillRect(px + m, py + m, size - 2 * m, size - 2 * m);
    ctx.fillStyle = '#8f6c43';
    for (let k = 0; k < 3; k++)
      ctx.fillRect(
        px + m + 1,
        py + m + 2 + k * Math.floor((size - 2 * m) / 3),
        size - 2 * m - 2,
        2,
      );
    return;
  }
  ctx.fillStyle = '#e0b83a';
  ctx.fillRect(px + m - 2, py + m - 2, size - 2 * m + 4, size - 2 * m + 4);
  ctx.fillStyle = '#1c1206';
  for (let k = m; k < size - m; k += 8) {
    ctx.fillRect(px + k, py + m - 2, 4, 2);
    ctx.fillRect(px + k, py + size - m, 4, 2);
    ctx.fillRect(px + m - 2, py + k, 2, 4);
    ctx.fillRect(px + size - m, py + k, 2, 4);
  }
  ctx.fillStyle = '#080503';
  ctx.fillRect(px + m, py + m, size - 2 * m, size - 2 * m);
  ctx.fillStyle = '#2a1b0e';
  ctx.fillRect(px + m, py + m, size - 2 * m, Math.max(3, Math.floor(size * 0.14)));
}

function drawBoard(ctx, s, { size, ox, oy }) {
  const { state } = s,
    tone = TONES[Math.floor((s.level - 1) / 7) % TONES.length],
    pits = state.pits ?? [],
    filled = state.filled ?? [],
    sinking = s.motion?.crate && !state.crates.includes(s.motion.crate.toIndex);
  ctx.fillStyle = '#0e0804';
  ctx.fillRect(ox - 4, oy - 4, state.w * size + 8, state.h * size + 8);
  ctx.fillStyle = '#5a3c20';
  ctx.fillRect(ox - 4, oy - 4, state.w * size + 8, 1);
  for (let y = 0; y < state.h; y++)
    for (let x = 0; x < state.w; x++) {
      const i = y * state.w + x,
        px = ox + x * size,
        py = oy + y * size;
      if (state.walls.includes(i)) {
        drawWall(ctx, tone, x, y, px, py, size);
        continue;
      }
      drawFloor(ctx, tone, x, y, px, py, size);
      if (state.goals.includes(i)) drawBay(ctx, s, i, px, py, size);
      if (pits.includes(i) || (sinking && s.motion.crate.toIndex === i))
        drawPit(ctx, px, py, size, false);
      else if (filled.includes(i)) drawPit(ctx, px, py, size, true);
    }
  ctx.fillStyle = 'rgba(255, 196, 110, 0.05)';
  for (let k = 1; k <= 2; k++) {
    const inset = Math.floor(k * size * 0.7);
    if (state.w * size > 2 * inset && state.h * size > 2 * inset)
      ctx.fillRect(ox + inset, oy + inset, state.w * size - 2 * inset, state.h * size - 2 * inset);
  }
}

function drawHint(ctx, s, { size, ox, oy }) {
  if (!s.hint?.code) return;
  const { state } = s,
    [, dx, dy] = DIRECTIONS.find((d) => d[0] === s.hint.code),
    n = adjacent(state, state.player, dx, dy);
  if (n < 0) return;
  const px = ox + (n % state.w) * size,
    py = oy + Math.floor(n / state.w) * size;
  ctx.strokeStyle = '#c9f6ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 2, py + 2, size - 4, size - 4);
  text(ctx, ARROWS[s.hint.code], px + size - 8, py + 3, '#e8fbff', 12, 'center');
}

function drawDockTag(ctx, stamp, px, py, size, edge) {
  ctx.fillStyle = edge;
  ctx.fillRect(px + size - 14, py + 1, 13, 13);
  ctx.fillStyle = '#24160c';
  ctx.fillRect(px + size - 13, py + 2, 11, 11);
  drawStamp(ctx, stamp, px + size - 8, py + 7, 8, STAMP_INK[stamp].bay);
}

function drawCrate(ctx, s, crate, { size, ox, oy }) {
  const { state } = s,
    pos = s.visual.crate?.to === crate ? s.visual.crate.at : cellPoint(state, crate),
    px = Math.round(ox + pos.x * size),
    py = Math.round(oy + pos.y * size),
    moving = s.motion?.crate?.toIndex === crate,
    afloat = state.crates.includes(crate),
    stamp = afloat ? s.cargo.on[crate] : s.cargo.sunk[crate],
    blank = stamp === BLANK,
    docked = afloat && state.goals.includes(crate) && !moving,
    sorted = docked && stamp === s.docks[crate],
    margin = Math.max(4, Math.floor(size * 0.13)),
    w = size - margin * 2;
  ctx.fillStyle = 'rgba(14, 8, 3, 0.6)';
  ctx.fillRect(px + margin + 2, py + size - margin - 1, w, 3);
  ctx.fillStyle = '#3b2513';
  ctx.fillRect(px + margin, py + margin, w, w);
  ctx.fillStyle = blank ? '#8d775a' : '#c39258';
  ctx.fillRect(px + margin + 2, py + margin + 2, w - 4, w - 4);
  ctx.fillStyle = blank ? '#ab9675' : '#e6be80';
  ctx.fillRect(px + margin + 2, py + margin + 2, w - 4, 3);
  ctx.fillStyle = blank ? '#6f5c44' : '#a57642';
  ctx.fillRect(px + margin + 2, py + margin + 2 + Math.floor((w - 4) / 3), w - 4, 1);
  ctx.fillRect(px + margin + 2, py + margin + 2 + Math.floor((2 * (w - 4)) / 3), w - 4, 1);
  if (blank) {
    ctx.strokeStyle = '#5f4d38';
    ctx.lineWidth = Math.max(2, Math.floor(size / 15));
    ctx.beginPath();
    ctx.moveTo(px + margin + 5, py + margin + 5);
    ctx.lineTo(px + size - margin - 5, py + size - margin - 5);
    ctx.moveTo(px + size - margin - 5, py + margin + 5);
    ctx.lineTo(px + margin + 5, py + size - margin - 5);
    ctx.stroke();
  } else
    drawStamp(
      ctx,
      stamp,
      px + size / 2 - 0.5,
      py + size / 2 - 0.5,
      2 * Math.floor(w * 0.26),
      STAMP_INK[stamp].paint,
    );
  ctx.fillStyle = '#54432f';
  for (const [dx, dy] of [
    [margin + 2, margin + 2],
    [size - margin - 5, margin + 2],
    [margin + 2, size - margin - 5],
    [size - margin - 5, size - margin - 5],
  ])
    ctx.fillRect(px + dx, py + dy, 3, 3);
  if (sorted) {
    ctx.fillStyle = '#2f8a3e';
    ctx.fillRect(px + size - margin - 11, py + size - margin - 11, 10, 10);
    drawTick(ctx, px + size - margin - 11, py + size - margin - 11, '#f1ffe2');
  } else if (docked) drawDockTag(ctx, s.docks[crate], px, py, size, '#f0963a');
  if (s.trapped.includes(crate)) {
    ctx.strokeStyle = '#ff9a7a';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + margin - 2, py + margin - 2, w + 4, w + 4);
    text(ctx, '!', px + size / 2, py + size / 2 - 6, '#fff0bc', 14, 'center');
  } else if (!docked && !s.manifest.spoiled && s.manifest.stranded.includes(crate)) {
    ctx.fillStyle = '#24160c';
    ctx.fillRect(px + 1, py + 1, 11, 13);
    text(ctx, '?', px + 6, py + 1, '#f0b060', 12, 'center');
  }
}

function drawWorker(ctx, s, { size, ox, oy }) {
  const scale = size >= 40 ? 3 : 2,
    player = s.visual.player,
    walk = Boolean(s.motion),
    bob = walk ? Math.sin(clamp(s.motion.elapsed / s.motion.duration, 0, 1) * Math.PI) : 0,
    px = ox + player.x * size + (size - 8 * scale) / 2,
    py = oy + player.y * size + (size - 10 * scale) / 2 - bob,
    blink = !walk && Math.floor(s.time * 2) % 9 === 8,
    rows = WORKER.slice();
  ctx.fillStyle = 'rgba(14, 8, 3, 0.6)';
  ctx.beginPath();
  ctx.ellipse(
    ox + (player.x + 0.5) * size,
    oy + (player.y + 0.78) * size,
    size * 0.25,
    3,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  if (blink) rows[3] = '.SKKKKS.';
  if (walk && Math.floor(s.motion.elapsed * 25) % 2) rows[9] = '.KK...K.';
  pixelSprite(ctx, rows, px, py, scale, {
    Y: '#f5c531',
    S: '#eac7a0',
    K: '#20130a',
    B: '#e4672a',
  });
  ctx.fillStyle = '#fff3b8';
  ctx.fillRect(px + 3 * scale, py + scale, 2 * scale, scale);
  const cx = ox + (player.x + 0.5) * size,
    cy = oy + (player.y + 0.5) * size;
  ctx.fillRect(cx + s.facing.dx * size * 0.29 - 1, cy + s.facing.dy * size * 0.31 - 1, 3, 3);
  const at = s.state.player;
  if (!walk && s.state.goals.includes(at))
    drawDockTag(
      ctx,
      s.docks[at],
      ox + (at % s.state.w) * size,
      oy + Math.floor(at / s.state.w) * size,
      size,
      '#f2c84b',
    );
}

function drawEffects(ctx, s, { size, ox, oy }) {
  if (s.phase !== 'playing') return;
  for (const mote of s.dust) {
    ctx.fillStyle = `rgba(222, 198, 158, ${clamp(mote.life * 2, 0, 0.8)})`;
    ctx.fillRect(Math.round(ox + mote.x * size), Math.round(oy + mote.y * size), 3, 3);
  }
  const { notice } = s;
  if (!notice || notice.cell === null || notice.age >= FX_SECONDS) return;
  const k = notice.age / FX_SECONDS,
    cx = ox + ((notice.cell % s.state.w) + 0.5) * size,
    cy = oy + (Math.floor(notice.cell / s.state.w) + 0.5) * size;
  if (notice.type === 'misfile' || notice.type === 'astray') {
    if (Math.floor(notice.age * 12) % 2) return;
    ctx.strokeStyle = '#f0963a';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - size / 2 + 1, cy - size / 2 + 1, size - 2, size - 2);
    return;
  }
  const inked = notice.type === 'stamp' || notice.type === 'seal',
    reach = (inked ? 0.32 : 0.2) + k * 0.4;
  if (inked) {
    const half = size * (0.75 - 0.3 * Math.min(1, k * 2.5));
    ctx.strokeStyle = notice.type === 'seal' ? '#f2c84b' : '#e2583e';
    ctx.lineWidth = 3;
    ctx.strokeRect(Math.round(cx - half), Math.round(cy - half), 2 * half, 2 * half);
  }
  ctx.fillStyle = inked ? '#e2583e' : notice.type === 'spoil' ? '#d98a6a' : '#cdb48a';
  for (let n = 0; n < 8; n++) {
    const angle = (n / 8) * Math.PI * 2 + 0.4;
    ctx.fillRect(
      Math.round(cx + Math.cos(angle) * size * reach) - 1,
      Math.round(cy + Math.sin(angle) * size * reach) - 1,
      inked ? 2 : 3,
      inked ? 2 : 3,
    );
  }
}

function drawFrame(ctx, s, { size, ox, oy }) {
  const { state } = s;
  if (s.feedback?.type === 'blocked' && s.feedback.life > 0) {
    ctx.strokeStyle = '#ff9c6b';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      ox + (state.player % state.w) * size + 2,
      oy + Math.floor(state.player / state.w) * size + 2,
      size - 4,
      size - 4,
    );
  }
  if (!s.solved) return;
  ctx.strokeStyle = s.manifest.complete ? '#f2c84b' : '#b5d59a';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox - 3, oy - 3, state.w * size + 6, state.h * size + 6);
}

function drawSealMark(ctx, cx, cy, kind) {
  if (kind === 'inked') {
    ctx.fillStyle = '#c8321f';
    ctx.fillRect(cx - 6, cy - 11, 12, 22);
    ctx.fillRect(cx - 11, cy - 6, 22, 12);
    ctx.fillRect(cx - 9, cy - 9, 18, 18);
    ctx.fillStyle = PAPER;
    ctx.fillRect(cx - 5, cy - 8, 10, 1);
    ctx.fillRect(cx - 5, cy + 7, 10, 1);
    drawTick(ctx, cx - 4, cy - 5, PAPER);
    return;
  }
  ctx.fillStyle = kind === 'closed' ? '#9a8f7c' : '#b39c6c';
  ctx.fillRect(cx - 5, cy - 11, 10, 2);
  ctx.fillRect(cx - 5, cy + 9, 10, 2);
  ctx.fillRect(cx - 11, cy - 5, 2, 10);
  ctx.fillRect(cx + 9, cy - 5, 2, 10);
  for (const [dx, dy] of [
    [-9, -9],
    [7, -9],
    [-9, 7],
    [7, 7],
  ])
    ctx.fillRect(cx + dx, cy + dy, 2, 2);
  if (kind !== 'closed') return;
  for (let k = -6; k <= 6; k += 2) ctx.fillRect(cx + k - 1, cy - k - 1, 2, 2);
}

function drawManifestRow(ctx, x, y, mark) {
  ctx.fillStyle = INK;
  ctx.fillRect(x + 27, y + 4, 5, 1);
  ctx.fillRect(x + 30, y + 3, 1, 3);
  ctx.fillRect(x + 37, y - 1, 11, 11);
  ctx.fillStyle =
    mark === 'sorted'
      ? '#4f9d52'
      : mark === 'wrong'
        ? '#f0963a'
        : mark === 'lost'
          ? '#c8321f'
          : mark === 'pit'
            ? '#120b06'
            : PAPER;
  ctx.fillRect(x + 38, y, 9, 9);
  if (mark === 'sorted') drawTick(ctx, x + 38, y, '#f5ffe8');
  else if (mark === 'wrong') {
    ctx.fillStyle = INK;
    ctx.fillRect(x + 40, y + 4, 5, 2);
  } else if (mark === 'lost') {
    ctx.fillStyle = PAPER;
    for (let k = 0; k < 5; k++) {
      ctx.fillRect(x + 40 + k, y + 2 + k, 1, 1);
      ctx.fillRect(x + 44 - k, y + 2 + k, 1, 1);
    }
  }
}

function drawClipboard(ctx, s, env) {
  const { state, manifest } = s,
    { x, y, w } = CLIP,
    pits = [...(state.pits ?? []), ...(state.filled ?? [])].sort((a, b) => a - b),
    rows = state.goals.length + pits.length,
    rowsEnd = y + 28 + rows * 14,
    height = rowsEnd - y + (s.sealWorth ? 62 : 50),
    mid = x + Math.floor(w / 2);
  ctx.fillStyle = '#3f2a17';
  ctx.fillRect(x, y, w, height);
  ctx.fillStyle = '#7d5b36';
  ctx.fillRect(x + 1, y + 1, w - 2, height - 2);
  ctx.fillStyle = PAPER;
  ctx.fillRect(x + 4, y + 7, w - 8, height - 11);
  ctx.fillStyle = '#dccca3';
  for (let line = y + 24; line < y + height - 6; line += 14) ctx.fillRect(x + 6, line, w - 12, 1);
  ctx.fillStyle = '#6d7175';
  ctx.fillRect(mid - 12, y - 4, 24, 9);
  ctx.fillStyle = '#c0c5c8';
  ctx.fillRect(mid - 11, y - 3, 22, 3);
  text(ctx, env.t('MANIFEST', '货单'), mid, y + 10, INK, 11, 'center');
  let rowY = y + 28;
  for (const dock of state.goals) {
    const stamp = s.docks[dock],
      held = state.crates.includes(dock);
    drawStamp(ctx, stamp, x + 15, rowY + 4, 8, STAMP_INK[stamp].paint);
    drawManifestRow(
      ctx,
      x,
      rowY,
      !held ? 'empty' : s.cargo.on[dock] === stamp ? 'sorted' : 'wrong',
    );
    rowY += 14;
  }
  for (const pit of pits) {
    const sunk = s.cargo.sunk[pit];
    ctx.fillStyle = '#3b2513';
    ctx.fillRect(x + 11, rowY, 9, 9);
    ctx.fillStyle = '#9c8667';
    ctx.fillRect(x + 12, rowY + 1, 7, 7);
    drawManifestRow(ctx, x, rowY, sunk === undefined ? 'pit' : sunk === BLANK ? 'sorted' : 'lost');
    rowY += 14;
  }
  const sealed = s.solved && manifest.complete;
  text(
    ctx,
    `${manifest.sorted}/${manifest.total}`,
    mid,
    rowsEnd + 1,
    manifest.complete ? '#2f7a3a' : INK,
    14,
    'center',
  );
  if (sealed && s.notice?.type === 'seal' && s.notice.age < FX_SECONDS && s.phase === 'playing') {
    ctx.fillStyle = '#e2583e';
    const spread = 14 + Math.round((s.notice.age / FX_SECONDS) * 8);
    for (let n = 0; n < 8; n++) {
      const angle = (n / 8) * Math.PI * 2;
      ctx.fillRect(
        mid + Math.round(Math.cos(angle) * spread) - 1,
        rowsEnd + 31 + Math.round(Math.sin(angle) * spread) - 1,
        2,
        2,
      );
    }
  }
  drawSealMark(ctx, mid, rowsEnd + 31, sealed ? 'inked' : manifest.open ? 'open' : 'closed');
  if (s.sealWorth && (sealed || manifest.open))
    text(ctx, `+${s.sealWorth}`, mid, rowsEnd + 46, sealed ? '#a3261b' : '#6b5a3c', 11, 'center');
}

function drawTally(ctx, s, env) {
  const { x, y } = TALLY;
  ctx.fillStyle = '#6b4a2c';
  ctx.fillRect(x, y, 58, 46);
  ctx.fillStyle = '#1c2a24';
  ctx.fillRect(x + 3, y + 3, 52, 40);
  ctx.fillStyle = 'rgba(230, 226, 207, 0.25)';
  ctx.fillRect(x + 7, y + 20, 44, 1);
  text(ctx, env.t('SEALS', '盖章'), x + 29, y + 6, '#e6e2cf', 11, 'center');
  text(ctx, String(s.sealedRooms.length), x + 29, y + 24, '#f6c8a0', 14, 'center');
}

function manifestPrompt(s, env) {
  const { state } = s,
    hasPits = (state.pits?.length ?? 0) + (state.filled?.length ?? 0) > 0,
    worth = s.sealWorth ? ` +${s.sealWorth}` : '',
    extra = s.sealPushes > s.parPushes;
  if (hasPits && !s.choice)
    return env.t(
      'Blank crates fill pits; stamped crates go to matching docks',
      '无印箱填坑，有印记的箱子送到同印记货位',
    );
  if (hasPits && extra)
    return env.t(
      `Blank crates fill pits. Sorted takes ${s.sealPushes} pushes, not ${s.parPushes}:${worth || ' seal'}`,
      `无印箱填坑。对号需 ${s.sealPushes} 推而非 ${s.parPushes} 推：盖章${worth}`,
    );
  if (hasPits)
    return env.t(
      `Blank crates fill pits. The shortest way mis-sorts: seal${worth}`,
      `无印箱填坑。最短解法对不上号：盖章${worth}`,
    );
  if (!s.choice)
    return env.t(
      'Match crate stamps to dock stamps to seal the manifest',
      '箱子印记对上货位印记，全部对号即可给货单盖章',
    );
  if (extra)
    return env.t(
      `Sorted takes ${s.sealPushes} pushes, not ${s.parPushes}: a full manifest seals${worth}`,
      `对号需 ${s.sealPushes} 推而非 ${s.parPushes} 推：全部对号可盖章${worth}`,
    );
  return env.t(
    `The shortest way mis-sorts: match every stamp to seal${worth}`,
    `最短解法对不上号：印记全部对上才能盖章${worth}`,
  );
}

function footerMessage(s, env) {
  const { manifest } = s,
    count = `${manifest.sorted}/${manifest.total}`;
  if (s.solved && manifest.complete)
    return s.sealWorth
      ? env.t(
          `COMPLETE · MANIFEST SEALED +${s.sealWorth} · ENTER / NEXT`,
          `已完成 · 货单盖章 +${s.sealWorth} · 按回车或下一关`,
        )
      : env.t(
          'COMPLETE · MANIFEST SEALED · ENTER / NEXT TO CONFIRM',
          '已完成 · 货单已盖章 · 按回车或下一关确认',
        );
  if (s.solved)
    return env.t(
      `COMPLETE · ${count} SORTED, NO SEAL · Z UNDO OR ENTER`,
      `已完成 · 对号 ${count}，未盖章 · Z撤销或回车`,
    );
  if (s.hint) return s.hint.text;
  if (s.trapped.length) return env.t('CRATE STUCK · Z UNDO / X RESET', '箱子卡死 · Z撤销 / X重置');
  if (s.notice?.type === 'spoil')
    return env.t(
      'STAMPED CRATE IN A PIT · NO SEAL NOW · Z UNDO',
      '有印记的箱子掉进地坑 · 盖不了章 · Z撤销',
    );
  if (s.notice?.type === 'astray')
    return env.t(
      'A CRATE CANNOT REACH ITS STAMP · NO SEAL · Z UNDO',
      '有箱子到不了同印记货位 · 盖不了章 · Z撤销',
    );
  if (s.notice?.type === 'stamp')
    return env.t(`STAMP MATCHES · SORTED ${count}`, `印记对上 · 对号 ${count}`);
  if (s.notice?.type === 'misfile')
    return env.t('WRONG STAMP · DOCK FILLED, NOT SORTED', '印记不符 · 货位已占，但未对号');
  if (s.notice?.type === 'rubble')
    return env.t('BLANK CRATE FILLS THE PIT · MANIFEST INTACT', '无印箱填平地坑 · 货单不受影响');
  if (s.moves === 0) return manifestPrompt(s, env);
  return env.t('Z undo · H hint · X reset · M rooms', 'Z撤销 · H提示 · X重置 · M选关');
}

function drawHud(ctx, s, env) {
  const { state, level, manifest } = s,
    docked = state.goals.filter((g) => state.crates.includes(g)).length;
  ctx.fillStyle = '#24160c';
  ctx.fillRect(0, 0, 480, 39);
  ctx.fillRect(0, 287, 480, 33);
  text(ctx, `${env.t('ROOM', '仓库')} ${level}/${LEVEL_COUNT}`, 12, 7, '#d8c49a', 12);
  text(ctx, env.t(...TITLES[level - 1]), 240, 6, '#f6e7bd', 14, 'center');
  text(
    ctx,
    `${docked}/${state.goals.length} ${env.t('DOCKED', '入位')}`,
    470,
    7,
    '#e3cf8f',
    12,
    'right',
  );
  text(ctx, env.t(...LESSONS[level - 1]), 240, 24, '#cdb98f', 12, 'center');
  const pip = 456 / LEVEL_COUNT;
  for (let n = 0; n < LEVEL_COUNT; n++) {
    ctx.fillStyle = s.sealedRooms.includes(n + 1)
      ? '#e2583e'
      : n < level - 1
        ? '#e8b84a'
        : n === level - 1
          ? '#fff3c8'
          : '#4a3424';
    ctx.fillRect(12 + n * pip, 37, pip - 3, 1);
  }
  text(ctx, `${env.t('MOVES', '步数')} ${s.moves}`, 12, 291, '#e9d6ab', 12);
  text(ctx, `${env.t('PUSHES', '推动')} ${s.pushes}`, 112, 291, '#e9d6ab', 12);
  text(
    ctx,
    `${env.t('PAR', '标准推数')} ${s.parPushes} = ${env.t('best pushes', '最少推数')}`,
    216,
    291,
    '#cdb98f',
    12,
  );
  text(
    ctx,
    `${env.t('SORTED', '对号')} ${manifest.sorted}/${manifest.total}`,
    470,
    291,
    manifest.complete ? '#a8e08c' : manifest.missorted.length ? '#f0b060' : '#e9d6ab',
    12,
    'right',
  );
  const sealed = s.solved && manifest.complete,
    warned = s.trapped.length || ['spoil', 'astray', 'misfile'].includes(s.notice?.type),
    color = sealed ? '#f2c84b' : s.solved ? '#cee1a8' : warned ? '#f0b48c' : '#cbb994';
  text(ctx, footerMessage(s, env), 240, 306, color, 12, 'center');
}

export function drawWarehouse(ctx, s, env) {
  const layout = crateLayout(s.state.w, s.state.h);
  drawBackdrop(ctx, s.time);
  drawBoard(ctx, s, layout);
  drawHint(ctx, s, layout);
  for (const crate of s.state.crates) drawCrate(ctx, s, crate, layout);
  // A crate dropping into a pit is no longer in the state until its push finishes animating.
  const sinking = s.motion?.crate?.toIndex;
  if (sinking !== undefined && !s.state.crates.includes(sinking))
    drawCrate(ctx, s, sinking, layout);
  drawEffects(ctx, s, layout);
  drawWorker(ctx, s, layout);
  drawFrame(ctx, s, layout);
  drawTally(ctx, s, env);
  drawClipboard(ctx, s, env);
  drawHud(ctx, s, env);
}
