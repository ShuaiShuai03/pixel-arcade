import { clamp } from '../shared/utils.js';
import { createCampaign, nameList } from '../shared/campaign.js';
import { Sparks, TAU, disc, ease, glow, label, mix, rgba, roundRect } from '../shared/smooth.js';
import { LEVELS } from './foldway-levels.js';
import {
  SIDES,
  STEPS,
  canStep,
  canUnfold,
  cellKey,
  findBug,
  flapOf,
  fold,
  foldProblem,
  markAt,
  openSheet,
  route,
  starCount,
  topAt,
  unfold,
  within,
} from './foldway-rules.js';

export const meta = {
  id: 'foldway',
  art: 'smooth',
  name: { en: 'Foldway', zh: '折纸小径' },
  description: {
    en: 'A ladybird is crossing a printed sheet, and ink blots block the way. Fold the paper itself: what is printed on the back becomes the new path. Collect every star and bring the ladybird home.',
    zh: '一只瓢虫要穿过印花纸，墨渍挡住了去路。折叠纸张本身：背面印着的图案会变成新的道路。收集所有星星，把瓢虫送回家。',
  },
  genre: 'puzzle',
  players: '1',
  keys: [
    {
      label: { en: 'Walk', zh: '行走' },
      keys: { en: 'Arrows / WASD / tap a square', zh: '方向键 / WASD / 点按方格' },
    },
    {
      label: { en: 'Choose a crease', zh: '选择折痕' },
      keys: { en: 'Q / E, or tap a gold tab to fold', zh: 'Q / E，或点按金色标签直接折叠' },
    },
    { label: { en: 'Fold', zh: '折叠' }, keys: 'Space' },
    { label: { en: 'Unfold the last fold', zh: '展开上一次折叠' }, keys: 'Z' },
  ],
  touch: true,
  touchControls: [
    { code: 'KeyQ', label: { en: '‹ Crease', zh: '‹ 折痕' }, side: 'left' },
    { code: 'KeyE', label: { en: 'Crease ›', zh: '折痕 ›' }, side: 'left' },
    { code: 'Space', label: { en: 'Fold', zh: '折叠' }, side: 'right' },
    { code: 'KeyZ', label: { en: 'Unfold', zh: '展开' }, side: 'right' },
  ],
  audio: {
    wave: 'triangle',
    pitch: 1.2,
    cues: {
      crease: [
        [2200, 900, 0.07, 'sawtooth'],
        [1400, 700, 0.08, 'triangle', 0.06],
      ],
      open: [[700, 1500, 0.12, 'triangle']],
      star: [
        [1047, 1047, 0.08, 'sine'],
        [1568, 1568, 0.16, 'sine', 0.07],
      ],
    },
  },
  signature: {
    name: { en: 'The Other Side', zh: '纸的背面' },
    description: {
      en: 'Every fold hides part of the front and reveals part of the back. Stars, pins and even home can be printed on either side.',
      zh: '每次折叠都会盖住一部分正面，露出一部分背面。星星、图钉，甚至家，都可能印在任意一面。',
    },
  },
};
export const LEVEL_COUNT = LEVELS.length;
export const NAMES = nameList(
  'First Crease|第一道折痕;Valley Fold|谷折;Paper Boat|纸船;Hidden Star|藏起的星;Two Folds|两折;Teahouse|茶室;Blue Wave|青海波;Crane|纸鹤;Letter Home|家书;Fan|折扇;Brass Pins|黄铜图钉;Lantern|灯笼;Screen Door|屏风;Kite|风筝;Pleats|百褶;Wrapping Cloth|风吕敷;Moon Gate|月洞门;Maze Garden|迷园;Thousand Folds|千折;Unfolded Heart|展开的心',
);
const HINTS = {
  0: {
    en: 'Tap a gold tab to fold that edge over. The back of the paper covers the ink.',
    zh: '点按金色标签，把那一侧折过来，用纸的背面盖住墨渍。',
  },
  1: {
    en: 'A thin ring means the hidden side of that square has ink on it.',
    zh: '细圆环表示这一格看不见的那一面有墨渍。',
  },
  2: {
    en: 'Press Z or Unfold to open the last fold. You cannot stand on paper that moves.',
    zh: '按 Z 或“展开”打开上一次折叠。不能站在会移动的纸上。',
  },
  3: {
    en: 'Faint shapes show what is printed on the back.',
    zh: '淡淡的图形表示纸背面印着的内容。',
  },
  9: {
    en: 'A brass pin holds its square down. A flap with a pin on top cannot fold.',
    zh: '黄铜图钉会钉住所在的格子，表面有图钉的纸边不能折叠。',
  },
};
const FOLD_TIME = 0.42;
export function layout(level) {
  const w = level.front[0].length,
    h = level.front.length,
    cell = Math.min(46, Math.floor(372 / w), Math.floor(238 / h));
  return { cell, x: 240 - (w * cell) / 2, y: 154 - (h * cell) / 2 };
}
export function creases(sheet) {
  const list = [];
  for (const side of SIDES) {
    const span =
      side === 'L' || side === 'R' ? sheet.box.x1 - sheet.box.x0 : sheet.box.y1 - sheet.box.y0;
    for (let size = 1; size * 2 <= span; size++) list.push({ side, size });
  }
  return list;
}
export function tabAt(sheet, place, { side, size }) {
  const { x0, y0, x1, y1 } = sheet.box,
    c = place.cell,
    px = (n) => place.x + n * c,
    py = (n) => place.y + n * c;
  if (side === 'L') return { x: px(x0 + size), y: py(y0) - 13, dx: 1, dy: 0 };
  if (side === 'R') return { x: px(x1 - size), y: py(y1) + 13, dx: -1, dy: 0 };
  if (side === 'T') return { x: px(x0) - 13, y: py(y0 + size), dx: 0, dy: 1 };
  return { x: px(x1) + 13, y: py(y1 - size), dx: 0, dy: -1 };
}
export function createSheet(index, { random, sound }) {
  const level = LEVELS[index],
    place = layout(level),
    total = starCount(level),
    sparks = new Sparks(80),
    found = new Set();
  let sheet = openSheet(level),
    bug = findBug(level),
    shown = { ...bug },
    heading = 0,
    queue = '',
    walkIn = 0,
    cursor = 0,
    keyboard = false,
    motion = null,
    moves = 0,
    foldsMade = 0,
    refuse = null,
    time = 0,
    arrived = 0;
  const pickup = () => {
    const top = topAt(sheet, bug.x, bug.y),
      mark = markAt(sheet, bug.x, bug.y),
      px = place.x + (bug.x + 0.5) * place.cell,
      py = place.y + (bug.y + 0.5) * place.cell;
    if (mark === '*' && !found.has(cellKey(top))) {
      found.add(cellKey(top));
      sound('star');
      sparks.burst(random, px, py, '#f2b632', 14, 80, 0.7);
    }
    if (mark === 'H' && found.size === total && !arrived) {
      arrived = 0.01;
      queue = '';
      sparks.burst(random, px, py, '#e4572e', 26, 110, 0.9);
      sound('star');
    }
  };
  const walk = (key) => {
    heading = { r: 0, d: Math.PI / 2, l: Math.PI, u: -Math.PI / 2 }[key];
    if (!canStep(sheet, bug, key)) return false;
    bug = { x: bug.x + STEPS[key][0], y: bug.y + STEPS[key][1] };
    moves++;
    sound('move');
    pickup();
    return true;
  };
  const tryFold = ({ side, size }) => {
    const problem = foldProblem(sheet, side, size, bug);
    if (problem) {
      refuse = { problem, age: 0, side, size };
      sound('hit');
      return;
    }
    const before = sheet;
    sheet = fold(sheet, side, size);
    motion = { before, side, size, age: 0, open: false };
    foldsMade++;
    queue = '';
    cursor = 0;
    sound('crease');
  };
  const tryUnfold = () => {
    if (!sheet.folds.length) return;
    if (!canUnfold(sheet, bug)) {
      refuse = { problem: 'stand', age: 0 };
      sound('hit');
      return;
    }
    const { side, size, before } = sheet.folds.at(-1);
    sheet = unfold(sheet);
    motion = { before, side, size, age: 0, open: true };
    foldsMade++;
    queue = '';
    cursor = 0;
    sound('open');
  };
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    update(dt, input) {
      time += dt;
      sparks.update(dt, 40);
      if (refuse && (refuse.age += dt) > 1.8) refuse = null;
      shown.x += (bug.x - shown.x) * Math.min(1, dt * 16);
      shown.y += (bug.y - shown.y) * Math.min(1, dt * 16);
      const under = Math.max(0, foldsMade - level.par);
      stage.score = found.size * 40;
      stage.status = {
        en: `Stars ${found.size}/${total} · Folds in use ${sheet.folds.length}/${level.folds} · Moves of paper ${foldsMade}`,
        zh: `星星 ${found.size}/${total} · 当前折叠 ${sheet.folds.length}/${level.folds} · 折展次数 ${foldsMade}`,
      };
      if (arrived) {
        arrived += dt;
        if (arrived > 0.9) {
          stage.score += Math.max(60, 300 - under * 20);
          stage.outcome = 'clear';
        }
        return;
      }
      if (motion) {
        motion.age += dt;
        if (motion.age < FOLD_TIME) return;
        motion = null;
      }
      walkIn -= dt;
      if (queue && walkIn <= 0) {
        if (!walk(queue[0])) queue = '';
        else queue = queue.slice(1);
        walkIn = 0.11;
      }
      const list = creases(sheet);
      if (list.length) cursor = (cursor + list.length) % list.length;
      for (const [key, codes] of [
        ['l', ['ArrowLeft', 'KeyA']],
        ['r', ['ArrowRight', 'KeyD']],
        ['u', ['ArrowUp', 'KeyW']],
        ['d', ['ArrowDown', 'KeyS']],
      ])
        if (input.pressed(...codes)) {
          queue = '';
          walk(key);
          return;
        }
      if (list.length && input.pressed('KeyQ', 'KeyE')) {
        const step = input.pressed('KeyE') ? 1 : -1;
        if (keyboard) cursor = (cursor + step + list.length) % list.length;
        keyboard = true;
        sound('move');
      } else if (input.pressed('Space') && list.length) {
        keyboard = true;
        tryFold(list[cursor]);
      } else if (input.pressed('KeyZ')) tryUnfold();
      else if (input.pointer.clicked) tap(input.pointer, list);
    },
    draw,
    snapshot: () => ({
      time,
      bug: { ...bug },
      stars: found.size,
      total,
      folds: sheet.folds.map((f) => `${f.side}${f.size}`),
      foldLimit: level.folds,
      moves,
      foldsMade,
      par: level.par,
      box: { ...sheet.box },
      moving: !!motion,
      cursor: creases(sheet)[cursor] ?? null,
      refused: refuse?.problem ?? null,
    }),
  };
  function tap(p, list) {
    if (Math.hypot(p.x - 446, p.y - 288) < 30) return tryUnfold();
    let near = null,
      best = 19;
    for (const crease of list) {
      const t = tabAt(sheet, place, crease),
        d = Math.hypot(p.x - t.x, p.y - t.y);
      if (d < best) {
        best = d;
        near = crease;
      }
    }
    const goal = {
      x: Math.floor((p.x - place.x) / place.cell),
      y: Math.floor((p.y - place.y) / place.cell),
    };
    if (near && (best < 13 || !within(sheet.box, goal))) {
      cursor = list.indexOf(near);
      return tryFold(near);
    }
    if (within(sheet.box, goal)) {
      const path = route(sheet, bug, goal);
      if (path) queue = path;
      else sound('hit');
    }
  }
  function drawCells(ctx, source, region, map = (p) => p) {
    for (let y = region.y0; y < region.y1; y++)
      for (let x = region.x0; x < region.x1; x++) {
        const top = topAt(source, x, y);
        if (!top) continue;
        const at = map({ x, y });
        drawCell(ctx, level, top, place, at, found, total, time);
      }
  }
  function draw(ctx) {
    drawTable(ctx);
    const c = place.cell,
      rect = (r) => [place.x + r.x0 * c, place.y + r.y0 * c, (r.x1 - r.x0) * c, (r.y1 - r.y0) * c],
      base = motion ? motion.before : sheet;
    const paper = (box, depth) => {
      const [x, y, w, h] = rect(box);
      ctx.fillStyle = rgba('#3a2417', 0.22);
      roundRect(ctx, x + 2 + depth, y + 4 + depth, w, h, 3);
      ctx.fill();
    };
    if (!motion) {
      paper(sheet.box, sheet.folds.length * 1.5);
      drawCells(ctx, sheet, sheet.box);
      sheet.folds.forEach((f) => {
        const [x, y, w, h] = rect(f.onto);
        ctx.strokeStyle = rgba('#3a2417', 0.3);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
      });
    } else {
      const { from, onto } = flapOf(base, motion.side, motion.size),
        raw = clamp(motion.age / FOLD_TIME, 0, 1),
        t = ease(motion.open ? 1 - raw : raw),
        rest = { ...base.box };
      if (motion.side === 'L') rest.x0 = from.x1;
      if (motion.side === 'R') rest.x1 = from.x0;
      if (motion.side === 'T') rest.y0 = from.y1;
      if (motion.side === 'B') rest.y1 = from.y0;
      paper(rest, 2);
      drawCells(ctx, base, rest);
      const flat = motion.side === 'L' || motion.side === 'R',
        line =
          motion.side === 'L'
            ? place.x + from.x1 * c
            : motion.side === 'R'
              ? place.x + from.x0 * c
              : motion.side === 'T'
                ? place.y + from.y1 * c
                : place.y + from.y0 * c,
        k = Math.abs(Math.cos(t * Math.PI)),
        over = t > 0.5;
      ctx.save();
      ctx.translate(flat ? line : 0, flat ? 0 : line);
      ctx.scale(flat ? Math.max(0.01, k) : 1, flat ? 1 : Math.max(0.01, k));
      ctx.translate(flat ? -line : 0, flat ? 0 : -line);
      if (over) {
        const folded = fold(base, motion.side, motion.size);
        drawCells(ctx, folded, onto);
      } else drawCells(ctx, base, from);
      const [x, y, w, h] = rect(over ? onto : from);
      ctx.fillStyle = rgba(over ? '#ffffff' : '#3a2417', (1 - k) * 0.28);
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }
    if (!motion && !arrived) drawTabs(ctx);
    const bx = place.x + (shown.x + 0.5) * c,
      by = place.y + (shown.y + 0.5) * c;
    drawBug(ctx, bx, by, heading, c / 46, time, arrived);
    sparks.draw(ctx);
    const usable = canUnfold(sheet, bug);
    disc(ctx, 447, 290, 22, rgba('#3a2417', 0.25));
    disc(ctx, 446, 288, 22, sheet.folds.length ? (usable ? '#e4572e' : '#b79a86') : '#dccbb2');
    ctx.strokeStyle = '#fff7e8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(446, 289, 8.5, -2.5, 1.7);
    ctx.moveTo(434, 283);
    ctx.lineTo(439.5, 284);
    ctx.lineTo(441, 278);
    ctx.stroke();
    for (let i = 0; i < level.folds; i++) {
      ctx.fillStyle = i < sheet.folds.length ? '#2f4b7c' : rgba('#2f4b7c', 0.2);
      ctx.beginPath();
      ctx.moveTo(24 + i * 24, 296);
      ctx.lineTo(42 + i * 24, 296);
      ctx.lineTo(24 + i * 24, 278);
      ctx.closePath();
      ctx.fill();
    }
    if (refuse) {
      const words = {
        size: ['Too wide to fold', '太宽，折不过来'],
        limit: ['The paper is too thick to fold again', '纸太厚，不能再折了'],
        bug: ['The ladybird is in the way', '瓢虫挡住了'],
        pin: ['A pin holds that flap down', '图钉钉住了这一边'],
        stand: ['Step off the flap first', '先离开这片折纸'],
      }[refuse.problem];
      const words2 = stage.say(words[0], words[1]);
      ctx.globalAlpha = clamp((1.8 - refuse.age) * 2, 0, 1);
      ctx.font = '600 13px Georgia';
      const w = Math.max(150, ctx.measureText(words2).width + 34);
      ctx.fillStyle = '#3a2417';
      roundRect(ctx, 240 - w / 2, 288, w, 25, 12);
      ctx.fill();
      label(ctx, words2, 240, 301, { size: 13, align: 'center', color: '#fff7e8' });
      ctx.globalAlpha = 1;
    }
  }
  function drawTabs(ctx) {
    creases(sheet).forEach((crease, i) => {
      const t = tabAt(sheet, place, crease),
        blocked = foldProblem(sheet, crease.side, crease.size, bug),
        chosen = keyboard && i === cursor;
      if (chosen) {
        const { from } = flapOf(sheet, crease.side, crease.size),
          c = place.cell;
        ctx.fillStyle = rgba('#f2b632', 0.25 + 0.1 * Math.sin(time * 5));
        ctx.fillRect(
          place.x + from.x0 * c,
          place.y + from.y0 * c,
          (from.x1 - from.x0) * c,
          (from.y1 - from.y0) * c,
        );
      }
      ctx.save();
      ctx.translate(t.x, t.y);
      disc(ctx, 0, 1.5, chosen ? 12 : 10, rgba('#3a2417', 0.25));
      disc(ctx, 0, 0, chosen ? 12 : 10, blocked ? '#d9c7ac' : chosen ? '#e4572e' : '#f2b632');
      ctx.rotate(Math.atan2(t.dy, t.dx));
      ctx.fillStyle = blocked ? '#b7a286' : '#3a2417';
      ctx.beginPath();
      ctx.moveTo(5.5, 0);
      ctx.lineTo(-3, 4.6);
      ctx.lineTo(-3, -4.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }
  stage.say = (en) => en;
  return stage;
}
function drawTable(ctx) {
  const g = ctx.createRadialGradient(240, 130, 40, 240, 160, 330);
  g.addColorStop(0, '#f3e3c8');
  g.addColorStop(1, '#d6b48c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 320);
  ctx.strokeStyle = rgba('#a87a50', 0.16);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 14 + i * 38);
    ctx.bezierCurveTo(140, 2 + i * 39, 320, 34 + i * 36, 480, 12 + i * 38);
    ctx.stroke();
  }
}
function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2,
      q = i % 2 ? r * 0.48 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}
function drawMark(ctx, mark, x, y, c, options) {
  const { seed, taken, ready, time } = options;
  if (mark === '#') {
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU,
        r = c * (0.38 + 0.07 * Math.sin(i * 2.4 + seed) * (i % 12 ? 1 : 0));
      const px = x + Math.cos(a) * r,
        py = y + Math.sin(a) * r;
      if (i)
        ctx.quadraticCurveTo(
          x + Math.cos(a - 0.26) * r * 1.14,
          y + Math.sin(a - 0.26) * r * 1.14,
          px,
          py,
        );
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    disc(ctx, x + c * 0.4, y - c * 0.34, c * 0.05, ctx.fillStyle);
  } else if (mark === '*') {
    if (taken) return;
    starPath(ctx, x, y, c * (0.29 + 0.02 * Math.sin(time * 3 + seed)));
    ctx.fill();
  } else if (mark === '^') {
    disc(ctx, x, y, c * 0.19, ctx.fillStyle);
    if (!options.ghost) disc(ctx, x - c * 0.05, y - c * 0.06, c * 0.07, '#fff3cf');
  } else if (mark === 'H') {
    if (ready && !options.ghost)
      glow(ctx, x, y, c * 0.75, '#e4572e', 0.4 + 0.15 * Math.sin(time * 4));
    if (!options.ghost) ctx.fillStyle = ready ? '#e4572e' : '#c98a76';
    ctx.beginPath();
    ctx.moveTo(x - c * 0.33, y - c * 0.02);
    ctx.lineTo(x, y - c * 0.36);
    ctx.lineTo(x + c * 0.33, y - c * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - c * 0.23, y - c * 0.03, c * 0.46, c * 0.33);
    if (!options.ghost) {
      ctx.fillStyle = '#fff7e8';
      ctx.beginPath();
      ctx.arc(x, y + c * 0.13, c * 0.09, Math.PI, 0);
      ctx.lineTo(x + c * 0.09, y + c * 0.3);
      ctx.lineTo(x - c * 0.09, y + c * 0.3);
      ctx.fill();
    }
  }
}
function drawCell(ctx, level, top, place, at, found, total, time) {
  const c = place.cell,
    x = place.x + at.x * c,
    y = place.y + at.y * c,
    cx = x + c / 2,
    cy = y + c / 2,
    front = top.up,
    mark = (front ? level.front : level.back)[top.y][top.x],
    under = (front ? level.back : level.front)[top.y][top.x],
    seed = top.x * 3.1 + top.y * 5.7;
  ctx.fillStyle = front
    ? (top.x + top.y) % 2
      ? '#fffaf0'
      : '#fbf1df'
    : (top.x + top.y) % 2
      ? '#3b5d92'
      : '#365688';
  ctx.fillRect(x - 0.3, y - 0.3, c + 0.6, c + 0.6);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, c, c);
  ctx.clip();
  ctx.lineWidth = 1;
  if (!front) {
    ctx.strokeStyle = rgba('#dbe8f7', 0.22);
    for (const [ox, oy] of [
      [0, 0.5],
      [1, 0.5],
      [0.5, 1],
    ])
      for (const r of [0.48, 0.32, 0.16]) {
        ctx.beginPath();
        ctx.arc(x + ox * c, y + oy * c, r * c, Math.PI, TAU);
        ctx.stroke();
      }
  } else {
    ctx.strokeStyle = rgba('#d8b98c', 0.35);
    ctx.beginPath();
    ctx.moveTo(x, y + c);
    ctx.lineTo(x + c, y);
    ctx.stroke();
  }
  ctx.restore();
  const hidden = '*^H'.includes(under),
    ghost = (color) => {
      ctx.fillStyle = color;
      const id = `${front ? 'b' : 'f'}${top.x},${top.y}`;
      drawMark(ctx, under, cx, cy, c * 0.9, { seed, taken: found.has(id), ghost: true, time });
    };
  if (hidden && mark !== '#') {
    ghost(rgba(front ? '#3b5d92' : '#fff7e8', 0.2));
  } else if (under === '#' && mark === '.') {
    ctx.strokeStyle = rgba(front ? '#3b5d92' : '#fff7e8', 0.24);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, c * 0.2, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle =
    mark === '#' ? (front ? '#2a2233' : '#0f1c36') : mark === '^' ? '#c8872b' : '#f2b632';
  drawMark(ctx, mark, cx, cy, c, {
    seed,
    taken: found.has(cellKey(top)),
    ready: found.size === total,
    time,
  });
  if (hidden && mark === '#') ghost(rgba('#fff7e8', 0.38));
  if (under === '#' && mark === '#') {
    ctx.strokeStyle = rgba('#fff7e8', 0.4);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, c * 0.2, 0, TAU);
    ctx.stroke();
  }
}
function drawBug(ctx, x, y, heading, scale, time, arrived) {
  ctx.save();
  ctx.translate(x, y - (arrived ? Math.sin(Math.min(1, arrived * 1.4) * Math.PI) * 14 : 0));
  ctx.rotate(heading + (arrived ? arrived * 7 : 0));
  ctx.scale(scale * 1.12, scale * 1.12);
  ctx.fillStyle = rgba('#3a2417', 0.25);
  ctx.beginPath();
  ctx.ellipse(0, 3, 13, 10, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#241a22';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (const s of [-1, 1])
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(i * 5, s * 6);
      ctx.lineTo(i * 6.5 + Math.sin(time * 9 + i * 2) * 1.2, s * 12.5);
    }
  ctx.moveTo(13, -2);
  ctx.quadraticCurveTo(17, -4, 17.5, -8);
  ctx.moveTo(13, 2);
  ctx.quadraticCurveTo(17, 4, 17.5, 8);
  ctx.stroke();
  disc(ctx, 10, 0, 5.6, '#241a22');
  ctx.fillStyle = '#e2392f';
  ctx.beginPath();
  ctx.ellipse(-1, 0, 11.5, 9.6, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#241a22';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-12, 0);
  ctx.stroke();
  for (const [dx, dy] of [
    [3, -4.6],
    [3, 4.6],
    [-5, -4.4],
    [-5, 4.4],
  ])
    disc(ctx, dx, dy, 2, '#241a22');
  ctx.fillStyle = rgba('#ffffff', 0.4);
  ctx.beginPath();
  ctx.ellipse(1, -5.4, 4, 1.5, -0.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    dismissIntro: true,
    theme: {
      panel: '#3a2417',
      ink: '#fff7e8',
      accent: '#f2b632',
      font: 'Georgia, "Songti SC", serif',
    },
    clearText: { en: 'Home, neatly folded', zh: '折好了，到家了' },
    winText: {
      en: 'Every sheet solved. The ladybird is home for good.',
      zh: '所有纸张都已解开，瓢虫终于安家。',
    },
    backdrop: (ctx) => {
      drawTable(ctx);
      ctx.fillStyle = mix('#3b5d92', '#ffffff', 0.1);
      ctx.beginPath();
      ctx.moveTo(0, 320);
      ctx.lineTo(190, 320);
      ctx.lineTo(0, 130);
      ctx.fill();
      drawBug(ctx, 452, 40, 2.4, 1.2, 0, 0);
    },
    start: (index) => {
      const stage = createSheet(index, { random: env.random, sound: env.sound });
      stage.say = env.t;
      return stage;
    },
  });
}
