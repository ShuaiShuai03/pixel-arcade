// Rendering: cavern, bubbles with symbol cues, aim guide, HUD and the level select.
import { drawPixelText as text } from '../shared/utils.js';
import {
  CREATURE,
  PUFFER,
  ROWS,
  R,
  SHOT_Y,
  TAU,
  bubblePoint as point,
  cellsLeft,
  creaturesLeft,
  drainBusy,
  isBusy,
  slots,
} from './bubble-pop-rules.js';
import { trace } from './bubble-pop-aim.js';
import { LEVELS, deepFreeze } from './bubble-pop-levels.js';
import { menuCell } from './bubble-pop-menu.js';
import {
  BRASS,
  MATERIALS,
  drawMenuBackdrop,
  drawRack,
  drawSpray,
  drawTank,
  drawWalls,
  drawWater,
  materialOf,
  plaque,
} from './bubble-pop-scene.js';
import { tankNoteText, tankPrompt } from './bubble-pop-tank.js';
/** Colour-blind cue: every symbol is a distinct shape, as [x, y, w, h] pixels around the centre. */
export const SYMBOLS = deepFreeze([
  [[-1.5, -0.5, 3, 1]],
  [
    [-0.5, -1.5, 1, 3],
    [-1.5, -0.5, 3, 1],
  ],
  [
    [-2, -2, 1, 4],
    [1, -2, 1, 4],
  ],
  [
    [-1, -2, 2, 1],
    [-2, -1, 1, 2],
    [1, -1, 1, 2],
    [-1, 1, 2, 1],
  ],
]);
function bubble(ctx, x, y, color, r = R, outline = true) {
  const shade = [
    ['#b76061', '#e89581', '#f3bea3'],
    ['#b89748', '#e6c66d', '#f2e0a0'],
    ['#458d85', '#76bfa8', '#b3dbbd'],
    ['#527b9d', '#79a8c9', '#bdd3db'],
    null,
    ['#9a6a9c', '#c79bc4', '#ead2e4'],
  ][color] || ['#667c83', '#a1b5b6', '#e2e8da'];
  const unit = r >= 9 ? 2 : 1;
  for (let py = -r; py < r; py += unit)
    for (let px = -r; px < r; px += unit) {
      if ((px + unit / 2) ** 2 + (py + unit / 2) ** 2 > (r - 0.5) ** 2) continue;
      ctx.fillStyle = px + py > r * 0.35 ? shade[0] : px + py < -r * 0.45 ? shade[2] : shade[1];
      ctx.fillRect(Math.round(x + px), Math.round(y + py), unit, unit);
    }
  if (outline) {
    ctx.strokeStyle = '#0c2430';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r - 0.5, 0, TAU);
    ctx.stroke();
  }
  if (color === CREATURE && r >= 6) crab(ctx, x, y, r >= 10 ? 2 : 1);
  else if (color === PUFFER && r >= 6) puffer(ctx, x, y, r >= 10 ? 2 : 1);
  else if (r >= 6) {
    ctx.fillStyle = '#fcf0cc';
    ctx.fillRect(x - r * 0.45, y - r * 0.5, Math.max(2, r * 0.35), 2);
    ctx.fillStyle = '#274b59';
    const u = r >= 10 ? 2 : 1;
    for (const [dx, dy, w, h] of SYMBOLS[color] ?? [])
      ctx.fillRect(x + dx * u, y + dy * u, w * u, h * u);
  }
}
/** A spiny puffer: it bursts when a match touches it and pops every bubble around it. */
function puffer(ctx, x, y, u) {
  ctx.fillStyle = '#f0c56a';
  ctx.fillRect(x - 3 * u, y - 2 * u, 6 * u, 5 * u);
  ctx.fillRect(x - 2 * u, y - 3 * u, 4 * u, 7 * u);
  ctx.fillStyle = '#fbe7b0';
  ctx.fillRect(x - 2 * u, y + u, 4 * u, 2 * u);
  ctx.fillStyle = '#5b3a52';
  for (const [dx, dy] of [
    [-4, 0],
    [3, 0],
    [0, -4],
    [-3, -3],
    [2, -3],
    [-3, 3],
    [2, 3],
  ])
    ctx.fillRect(x + dx * u, y + dy * u, u, u);
  ctx.fillStyle = '#10222c';
  ctx.fillRect(x - 2 * u, y - u, u, u);
  ctx.fillRect(x + u, y - u, u, u);
}
/** A small crab with raised claws: the creature a rescue level asks you to free. */
function crab(ctx, x, y, u) {
  ctx.fillStyle = '#e0765f';
  ctx.fillRect(x - 3 * u, y - u, 6 * u, 3 * u);
  ctx.fillRect(x - 5 * u, y - 4 * u, 2 * u, 3 * u);
  ctx.fillRect(x + 3 * u, y - 4 * u, 2 * u, 3 * u);
  ctx.fillStyle = '#f3b49b';
  ctx.fillRect(x - 3 * u, y - 2 * u, 2 * u, u);
  ctx.fillRect(x + u, y - 2 * u, 2 * u, u);
  ctx.fillStyle = '#10222c';
  ctx.fillRect(x - 2 * u, y - u, u, u);
  ctx.fillRect(x + u, y - u, u, u);
  ctx.fillStyle = '#b4503f';
  for (const dx of [-4, -2, 1, 3]) ctx.fillRect(x + dx * u, y + 2 * u, u, u);
}
function dotted(ctx, from, to, color = '#759c9c', spacing = 10) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = Math.hypot(dx, dy);
  for (let d = 5; d < length; d += spacing) {
    ctx.fillStyle = 'rgba(4,16,22,0.5)';
    ctx.fillRect(from.x + (dx * d) / length - 2, from.y + (dy * d) / length - 2, 4, 4);
    ctx.fillStyle = color;
    ctx.fillRect(from.x + (dx * d) / length - 1, from.y + (dy * d) / length - 1, 2, 2);
  }
}
function guidePath(ctx, segments, color) {
  for (const p of segments) {
    if (p.kind === 'arc') {
      const n = Math.max(2, Math.ceil(p.length / 6));
      for (let j = 0; j <= n; j++) {
        const a = p.from + (p.span * j) / n;
        ctx.fillStyle = color;
        ctx.fillRect(p.cx + 24 * Math.cos(a) - 1, p.cy + 24 * Math.sin(a) - 1, 2, 2);
      }
    } else dotted(ctx, p.from, p.to, color, 6);
  }
}
function fallingCapsule(ctx, s, p) {
  const wobble =
    p.kind === 'detach' && p.z < 8
      ? Math.round(Math.sin(s.time * 46 + p.x * 0.7) * 2.4 * (1 - p.z / 8))
      : 0;
  ctx.fillStyle = '#06181f';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 12.5, 0, TAU);
  ctx.fill();
  const scale = Math.max(1.5, R / (1 + p.z / 22));
  bubble(ctx, p.x + wobble, p.y, p.color, scale);
  ctx.strokeStyle = 'rgba(200,240,235,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 13, 0, TAU);
  ctx.stroke();
  const age = Math.max(0, 0.75 - p.life);
  if (p.kind === 'blast') {
    const spread = 14 + age * 40;
    ctx.fillStyle = '#f0c56a';
    for (let n = 0; n < 8; n++)
      ctx.fillRect(
        p.x + Math.cos((n * TAU) / 8) * spread - 1,
        p.y + Math.sin((n * TAU) / 8) * spread - 1,
        3,
        3,
      );
  } else if (p.kind === 'match' && age < 0.3) {
    const spread = 9 + age * 34;
    ctx.fillStyle = '#eafffb';
    for (let n = 0; n < 6; n++)
      ctx.fillRect(
        Math.round(p.x + Math.cos((n * TAU) / 6 + 0.5) * spread) - 1,
        Math.round(p.y + Math.sin((n * TAU) / 6 + 0.5) * spread) - 1,
        2,
        2,
      );
  } else if (p.kind === 'detach' && p.z >= 8 && age < 0.5) {
    ctx.fillStyle = 'rgba(214,245,240,0.6)';
    ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 15 - age * 26), 2, 2);
    ctx.fillRect(Math.round(p.x + 4), Math.round(p.y - 12 - age * 34), 2, 2);
  }
}
function drawCavern(ctx, s, env) {
  const materials = MATERIALS[materialOf(s.level)],
    shaking = s.phase === 'playing' && s.shake > 0;
  if (shaking) {
    ctx.save();
    ctx.translate(Math.round(Math.sin(s.time * 91) * 2), Math.round(Math.cos(s.time * 77) * 2));
  }
  drawWalls(ctx, s);
  drawWater(ctx, s);
  drawRack(ctx, s);
  for (const o of s.obstacles) {
    const p = point(o.row, o.col, s.ceiling);
    ctx.fillStyle = '#1b1612';
    ctx.beginPath();
    ctx.arc(p.x, p.y, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#c9a35e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, R - 1, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(p.x - 6, p.y - 2, 12, 4);
    ctx.fillRect(p.x - 2, p.y - 6, 4, 12);
    ctx.fillStyle = '#f2e2b0';
    ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
  }
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < slots(r); c++)
      if (s.board[r][c] >= 0) {
        const p = point(r, c, s.ceiling);
        bubble(ctx, p.x, p.y, s.board[r][c]);
      }
  for (const p of s.popped) fallingCapsule(ctx, s, p);
  drawSpray(ctx, s);
  const busy = isBusy(s);
  if (!busy) {
    const preview = trace(s, s.angle);
    for (const segment of preview.segments)
      dotted(ctx, segment.from, segment.to, preview.plan ? '#8eb8aa' : '#ba8c80');
    if (preview.plan) {
      guidePath(ctx, preview.plan.segments, '#b9e6d6');
      const p = preview.plan.target;
      ctx.strokeStyle = '#e4ffd6';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, R, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e4ffd6';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (preview.contact) {
      ctx.strokeStyle = '#ffb48c';
      ctx.beginPath();
      ctx.moveTo(preview.contact.x - 4, preview.contact.y - 4);
      ctx.lineTo(preview.contact.x + 4, preview.contact.y + 4);
      ctx.moveTo(preview.contact.x + 4, preview.contact.y - 4);
      ctx.lineTo(preview.contact.x - 4, preview.contact.y + 4);
      ctx.stroke();
    }
  }
  if (s.capture) {
    guidePath(ctx, s.capture.segments, '#f0f2b4');
    const p = s.capture.target;
    ctx.strokeStyle = '#e6f0b0';
    ctx.strokeRect(p.x - 14, p.y - 14, 28, 28);
    bubble(ctx, s.capture.x, s.capture.y, s.capture.color);
  }
  if (s.shot) bubble(ctx, s.shot.x, s.shot.y, s.shot.color);
  ctx.fillStyle = 'rgba(8,13,18,0.6)';
  ctx.fillRect(98, 276, 284, 14);
  // The launch cup is open above the air-table plane; its aim vane is a projected sight.
  ctx.fillStyle = BRASS.dark;
  ctx.fillRect(220, 311, 40, 5);
  ctx.fillRect(227, 308, 6, 6);
  ctx.fillRect(247, 308, 6, 6);
  ctx.fillStyle = BRASS.mid;
  ctx.fillRect(227, 311, 26, 2);
  const aim = { x: 240 + Math.cos(s.angle) * 21, y: SHOT_Y + Math.sin(s.angle) * 21 };
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(aim.x - 2, aim.y - 2, 4, 4);
  ctx.fillStyle = BRASS.lite;
  ctx.fillRect(238, 312, 4, 3);
  if (!s.shot && !s.capture) bubble(ctx, 240, SHOT_Y, s.current);
  plaque(ctx, 8, 58, 74, 80);
  drawTank(ctx, s, env);
  plaque(ctx, 14, 224, 60, 50);
  plaque(ctx, 404, 224, 62, 66);
  text(ctx, env.t('CURRENT', '当前'), 44, 229, '#e6d7ab', 10, 'center');
  bubble(ctx, 44, 256, s.current, 9);
  text(ctx, env.t('NEXT', '下个'), 435, 229, '#e6d7ab', 10, 'center');
  bubble(ctx, 435, 256, s.next, 9);
  text(ctx, env.t('SWAP X', 'X 交换'), 435, 276, '#bfe0da', 10, 'center');
  text(ctx, env.t('PRESSURE', '推板压力'), 44, 64, '#f0c9a0', 10, 'center');
  for (let n = 0; n < s.maxMisses; n++) {
    ctx.fillStyle = n < s.misses ? '#ff9a5c' : '#40545a';
    ctx.fillRect(17 + n * 11, 84, 8, 7);
  }
  text(ctx, String(s.maxMisses - s.misses), 44, 104, '#ffe08a', 16, 'center');
  text(ctx, env.t('MISSES LEFT', '还可失误'), 44, 125, '#bfe0da', 9, 'center');
  if (s.obstacles.length || s.goal === 'free')
    plaque(ctx, 398, 64, 76, s.goal === 'free' ? 92 : 40);
  if (s.obstacles.length) {
    text(ctx, env.t('BOLTS', '固定栓'), 435, 72, '#e6d7ab', 10, 'center');
    text(ctx, env.t('DO NOT MATCH', '不可消除'), 435, 88, '#bfe0da', 9, 'center');
  }
  if (s.goal === 'free') {
    bubble(ctx, 435, 124, CREATURE, 9);
    text(ctx, env.t('FREE ALL', '全部放出'), 435, 140, '#e6d7ab', 10, 'center');
  }
  if (shaking) ctx.restore();
  ctx.fillStyle = '#0c1216';
  ctx.fillRect(0, 0, 480, 25);
  ctx.fillStyle = BRASS.dark;
  ctx.fillRect(0, 24, 480, 1);
  const spec = LEVELS[s.level - 1];
  text(
    ctx,
    env.t(
      `${spec.name.en.toUpperCase()} ${s.level}/${s.totalLevels}`,
      `${spec.name.zh} ${s.level}/${s.totalLevels}`,
    ),
    12,
    2,
    '#f0dfb0',
    11,
  );
  if (s.shotBudget)
    text(
      ctx,
      env.t(`CAPSULES ${s.shotsLeft}`, `泡泡 ${s.shotsLeft}`),
      240,
      2,
      s.shotsLeft <= 3 ? '#ff9d6e' : '#ffd98a',
      11,
      'center',
    );
  const left = s.goal === 'free' ? creaturesLeft(s) : cellsLeft(s);
  text(
    ctx,
    s.goal === 'free'
      ? env.t(`CRABS ${left}`, `螃蟹 ${left}`)
      : env.t(`DRAIN ${left}`, `待排空 ${left}`),
    468,
    2,
    '#bfe9e2',
    11,
    'right',
  );
  text(ctx, env.t(spec.tip.en, spec.tip.zh), 12, 15, '#a9c9c4', 9);
  const note = tankNoteText(s),
    prompt = tankPrompt(s);
  let state = env.t(
      'MATCH THREE · DROPPED CAPSULES FILL THE TANK',
      '三个同符号配对 · 掉落的泡泡为气罐充气',
    ),
    tint = '#bfe0da';
  if (s.pressureWarning > 0) {
    state = prompt ? env.t(prompt.en, prompt.zh) : env.t('PUSHER WARNING', '推板即将移动');
    tint = '#ffb07a';
  } else if (note) {
    state = env.t(note.en, note.zh);
    tint = '#ffe08a';
  } else if (s.shot) state = env.t('CAPSULE IN FLIGHT', '泡泡飞行中');
  else if (s.capture) state = env.t('SOCKET GUIDE ACTIVE', '卡槽导引中');
  else if (s.ceilingMotion) state = env.t('PUSHER MOVING', '推板移动中');
  else if (s.blow) state = env.t('BLOWING THE PUSHER BACK', '正在顶回推板');
  else if (drainBusy(s) || isBusy(s)) state = env.t('DRAINS CLEARING', '排放槽清理中');
  else if (s.queuedFire) state = env.t('AIMING · SHOT QUEUED', '瞄准中 · 已排队发射');
  else if (s.messageTime > 0)
    state = env.t('NO CLEAR SOCKET · ADJUST AIM', '无可达卡槽 · 调整瞄准');
  else if (prompt) {
    state = env.t(prompt.en, prompt.zh);
    tint = '#ffe08a';
  }
  text(ctx, state, 240, 278, tint, 10, 'center');
  if (s.transition > 0) {
    ctx.fillStyle = '#0b1218e8';
    ctx.fillRect(107, 174, 266, 39);
    ctx.fillStyle = BRASS.mid;
    ctx.fillRect(107, 174, 266, 1);
    ctx.fillRect(107, 212, 266, 1);
    text(ctx, env.t('TABLE DRAINED', '气垫台已排空'), 240, 180, '#ffe08a', 14, 'center');
    text(ctx, env.t('NEXT CAVERN LOADING', '下一座洞穴准备中'), 240, 198, '#bfe9e2', 10, 'center');
  }
  if (s.combo >= 6)
    text(
      ctx,
      env.t(`${s.combo} DRAINED!`, `${s.combo} 个排空！`),
      240,
      256,
      '#ffe9a8',
      11,
      'center',
    );
  ctx.fillStyle = materials.light;
  ctx.fillRect(0, 25, 480, 1);
}
const TIER_COLOR = { teach: '#6fa890', combo: '#c9a35e', master: '#c9705e', puffer: '#b884b4' };
const TIER_NAME = {
  teach: { en: 'Teaching', zh: '教学' },
  combo: { en: 'Combination', zh: '组合' },
  master: { en: 'Mastery', zh: '精通' },
  puffer: { en: 'Puffer Reef', zh: '河豚礁' },
};
function cellLabel(n, unlocked, env) {
  if (n > unlocked) return env.t('LOCKED', '未解锁');
  if (n < unlocked) return env.t('CLEARED', '已通关');
  return n === LEVELS.length ? env.t('FINAL', '最终') : env.t('NEXT', '下一关');
}
function drawMenu(ctx, menu, env) {
  drawMenuBackdrop(ctx);
  text(ctx, env.t('CHOOSE A CAVERN', '选择洞穴'), 240, 8, '#f0dfb0', 14, 'center');
  for (let n = 1; n <= LEVELS.length; n++) {
    const q = menuCell(n),
      open = n <= menu.unlocked;
    ctx.fillStyle = open ? TIER_COLOR[LEVELS[n - 1].tier] : '#2a3a3c';
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = open ? '#0c1d22' : '#14232a';
    ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, q.h - 4);
    text(ctx, String(n), q.x + q.w / 2, q.y + 5, open ? '#f2f0dc' : '#58697c', 16, 'center');
    text(
      ctx,
      cellLabel(n, menu.unlocked, env),
      q.x + q.w / 2,
      q.y + 23,
      open ? '#bfe3d6' : '#58697c',
      9,
      'center',
    );
    if (n === menu.cursor) {
      ctx.strokeStyle = '#ffe0a0';
      ctx.lineWidth = 2;
      ctx.strokeRect(q.x - 1, q.y - 1, q.w + 2, q.h + 2);
    }
  }
  const chosen = LEVELS[menu.cursor - 1],
    tier = TIER_NAME[chosen.tier],
    top = menuCell(LEVELS.length).y + 52;
  text(
    ctx,
    `${menu.cursor}. ${env.t(chosen.name.en, chosen.name.zh)} · ${env.t(tier.en, tier.zh)}`,
    240,
    top,
    '#ffe0a0',
    12,
    'center',
  );
  text(ctx, env.t(chosen.tip.en, chosen.tip.zh), 240, top + 20, '#bed4d2', 9, 'center');
  text(
    ctx,
    env.t('Arrows or tap to choose · Fire to launch', '方向键或点按选择 · 射击键出发'),
    240,
    top + 40,
    '#8fa6b4',
    9,
    'center',
  );
}
/** One frame: the level select when `menu` is set, otherwise the cavern. */
export function drawBubble(ctx, s, env, menu = null) {
  if (menu) drawMenu(ctx, menu, env);
  else drawCavern(ctx, s, env);
}
