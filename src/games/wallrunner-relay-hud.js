import { drawPixelText as text } from '../shared/utils.js';
import { COURSES, LEVEL_COUNT, PADS } from './wallrunner-relay-levels.js';
import { LIMITS, ZOOM } from './wallrunner-relay-step.js';
import { BATON, batonView } from './wallrunner-relay-baton.js';
import { glow } from './wallrunner-relay-city.js';

export const TEAM = Object.freeze({ pink: '#ff3d8a', volt: '#e9ff4a', ink: '#08060f' });
export const HEAT = Object.freeze({
  ready: Object.freeze({ core: '#ffe27a', edge: '#c98a1e', halo: 0.2 }),
  hot: Object.freeze({ core: '#fff6d8', edge: '#ff8a2a', halo: 0.4 }),
  cold: Object.freeze({ core: '#b9cde6', edge: '#5f7fa8', halo: 0 }),
});
const BOARD = Object.freeze({ x: 198, y: 2, w: 148, h: 17 });
const RIBBON_Y = 40;
const STRIP_Y = 47;
const HINT_SECONDS = 6;
const NOTES = Object.freeze({
  clean: [
    `CLEAN HAND-OFF +${BATON.cleanPoints}! Baton HOT: +${BATON.hotReserve} spare energy`,
    `漂亮交接 +${BATON.cleanPoints}！接力棒变热：备用能量+${BATON.hotReserve}`,
  ],
  cold: ['COLD HAND-OFF: split missed, no bonus', '冷交接：超过分段时间，没有奖励'],
  drop: ['BATON DROPPED! Touch it to pick it up', '接力棒掉了！碰到它就能捡回'],
  pickup: ['Baton recovered: cold until a clean hand-off', '捡回接力棒：漂亮交接后才会变热'],
  nobaton: [
    'No baton, no hand-off: go back for it or run on',
    '没有接力棒，无法交接：回去捡，或继续跑',
  ],
});
const HINT = [
  'BATON: beat the SPLIT to the next pad for a HOT hand-off',
  '接力棒：在分段时间内跑到下一个接力台，完成热交接',
];
const DROPPED = ['Baton dropped: touch it to pick it up', '接力棒掉落：碰到它即可捡回'];
const LED = Object.freeze({
  0: '111101101101111',
  1: '010110010010111',
  2: '111001111100111',
  3: '111001111001111',
  4: '101101111001001',
  5: '111100111001111',
  6: '111100111101111',
  7: '111001010010010',
  8: '111101111101111',
  9: '111101111001111',
  '-': '000000111000000',
});

function led(ctx, label, x, y, colour) {
  let at = x;
  ctx.fillStyle = colour;
  for (const ch of label) {
    if (ch === '.') {
      ctx.fillRect(at, y + 8, 2, 2);
      at += 4;
      continue;
    }
    const bits = LED[ch];
    for (let i = 0; i < 15; i++)
      if (bits[i] === '1') ctx.fillRect(at + (i % 3) * 2, y + Math.floor(i / 3) * 2, 2, 2);
    at += 8;
  }
}

export function drawStick(ctx, x, y, heat, upright, pulse) {
  const tone = HEAT[heat],
    w = upright ? 2 : 6,
    h = upright ? 6 : 2;
  if (tone.halo > 0) {
    ctx.fillStyle = glow(tone.edge, tone.halo * (0.7 + 0.3 * pulse));
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  }
  ctx.fillStyle = tone.edge;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = tone.core;
  if (upright) ctx.fillRect(x, y + 1, w, h - 2);
  else ctx.fillRect(x + 1, y, w - 2, h);
}

function drawBoard(ctx, s, env, view) {
  const { x, y, w, h } = BOARD,
    b = s.baton,
    flash =
      s.phase === 'playing' &&
      b.noteTime > BATON.noteSeconds - 0.5 &&
      Math.floor(s.time * 12) % 2 === 0,
    dropped = view.state === 'dropped',
    frame = dropped ? '#ff5a4a' : flash ? '#ffffff' : HEAT[view.heat].edge;
  ctx.fillStyle = frame;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#120f1c';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#1d1930';
  for (let k = 3; k < w - 2; k += 4) ctx.fillRect(x + k, y + 2, 1, h - 4);
  if (dropped) {
    if (Math.floor(s.time * 4) % 2) drawStick(ctx, x + 5, y + 8, 'cold', false, 0);
  } else drawStick(ctx, x + 5, y + 8, view.heat, false, Math.abs(Math.sin(s.time * 6)));
  text(ctx, env.t('SPLIT', '分段'), x + 17, y + 2, dropped ? '#8d86a6' : '#f3ecff', 12);
  const urgent = view.running && !view.late && view.left <= 1,
    digits = dropped ? '--.-' : view.left.toFixed(1),
    lamp = dropped
      ? '#6a6480'
      : view.late
        ? '#ff5a4a'
        : urgent
          ? Math.floor(s.time * 8) % 2
            ? '#ff5a4a'
            : '#ffd23d'
          : '#ffd23d';
  led(ctx, digits, x + env.t(60, 48), y + 4, lamp);
  const legs = view.legs,
    done = b.marks.length;
  for (let i = 0; i < legs; i++) {
    const px = x + w - 6 - (legs - i) * 9,
      current = i === done;
    ctx.fillStyle = '#2a2540';
    ctx.fillRect(px, y + 5, 7, 7);
    if (i < done) {
      ctx.fillStyle = HEAT[b.marks[i]].edge;
      ctx.fillRect(px + 1, y + 6, 5, 5);
    } else if (current && Math.floor(s.time * 3) % 2) {
      ctx.fillStyle = dropped ? '#6a6480' : TEAM.volt;
      ctx.fillRect(px + 2, y + 7, 3, 3);
    }
  }
}

function drawRibbon(ctx, s, view) {
  const cells = 60,
    share = view.late ? 0 : view.limit > 0 ? view.left / view.limit : 0,
    lit = view.state === 'dropped' ? 0 : Math.ceil(share * cells - 1e-9),
    urgent = view.running && view.left <= 1,
    colour =
      urgent && Math.floor(s.time * 8) % 2
        ? '#ff5a4a'
        : share > 0.5
          ? '#58f0b4'
          : share > 0.25
            ? '#ffd23d'
            : '#ff8a2a';
  ctx.fillStyle = TEAM.ink;
  ctx.fillRect(0, RIBBON_Y, 480, 5);
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle =
      i < lit ? colour : view.late && Math.floor(s.time * 4) % 2 ? '#5a1f24' : '#221d33';
    ctx.fillRect(i * 8 + 1, RIBBON_Y + 1, 6, 3);
  }
}

function stripLine(s, env) {
  const b = s.baton,
    live = s.phase === 'playing';
  if (live && b.noteTime > 0 && NOTES[b.note])
    return { words: env.t(...NOTES[b.note]), colour: b.note === 'clean' ? '#fff1b8' : '#ffb8c9' };
  if (live && !b.carried) return { words: env.t(...DROPPED), colour: '#ffb8c9' };
  if (live && b.marks.length === 0 && (b.armed || s.courseClock < HINT_SECONDS))
    return { words: env.t(...HINT), colour: '#f3ecff' };
  return null;
}

function relaySummary(last, env) {
  if (last.perfect) return env.t(`PERFECT RELAY +${last.points}`, `完美接力 +${last.points}`);
  if (!last.carried)
    return env.t(`NO BATON AT THE BEACON +${last.points}`, `没带接力棒冲线 +${last.points}`);
  return env.t(
    `RELAY ${last.clean}/${last.legs} CLEAN +${last.points}`,
    `漂亮交接 ${last.clean}/${last.legs} · +${last.points}`,
  );
}

function drawStrip(ctx, s, env) {
  if (s.banner > 0) {
    const clear = env.t('COURSE CLEAR!', '赛道完成！'),
      last = s.relay.last;
    ctx.fillStyle = 'rgba(8,6,15,0.62)';
    ctx.fillRect(0, RIBBON_Y + 5, 480, 16);
    text(ctx, clear, last ? 121 : 241, STRIP_Y - 1, '#0b1018', 14, 'center');
    text(ctx, clear, last ? 120 : 240, STRIP_Y - 2, '#6fe0b8', 14, 'center');
    if (last)
      text(
        ctx,
        relaySummary(last, env),
        350,
        STRIP_Y - 2,
        last.perfect ? '#fff1b8' : '#f3ecff',
        14,
        'center',
      );
    return;
  }
  const line = stripLine(s, env);
  if (!line) return;
  ctx.fillStyle = 'rgba(8,6,15,0.62)';
  ctx.fillRect(0, RIBBON_Y + 5, 480, 16);
  text(ctx, line.words, 240, STRIP_Y, line.colour, 12, 'center');
}

function drawPointer(ctx, s, env, view) {
  if (view.state !== 'dropped' || s.phase !== 'playing') return;
  const sx = (s.baton.x - s.camera.x) * ZOOM,
    sy = (s.baton.y - s.camera.y) * ZOOM;
  if (sx >= 8 && sx <= 472 && sy >= 66 && sy <= 292) return;
  const x = Math.round(Math.max(26, Math.min(454, sx))),
    y = Math.round(Math.max(80, Math.min(262, sy))),
    flat = sx < 8 || sx > 472,
    sign = flat ? (sx < 8 ? -1 : 1) : sy < 66 ? -1 : 1,
    bob = Math.round(Math.sin(s.time * 8) * 2) * sign;
  ctx.fillStyle = glow(TEAM.pink, 0.25);
  ctx.fillRect(x - 14, y - 12, 28, 24);
  ctx.fillStyle = TEAM.pink;
  for (let k = 0; k < 6; k++) {
    if (flat) ctx.fillRect(x + bob + sign * (6 - k * 2), y - k, 2, k * 2 + 1);
    else ctx.fillRect(x - k, y + bob + sign * (6 - k * 2), k * 2 + 1, 2);
  }
  drawStick(ctx, x - 3, y + (flat ? 9 : sign * -10), 'cold', false, 0);
  const metres = Math.max(1, Math.round(Math.hypot(view.dx, view.dy) / 10));
  text(ctx, env.t(`${metres}m`, `${metres}米`), x, y + 13, '#ffd9e6', 12, 'center');
}

export function drawHud(ctx, s, env) {
  const c = COURSES[s.course - 1],
    view = batonView(s);
  ctx.fillStyle = TEAM.ink;
  ctx.fillRect(0, 0, 480, 40);
  ctx.fillStyle = '#16122a';
  for (let k = 0; k < 480; k += 4) ctx.fillRect(k, 0, 1, 40);
  text(ctx, `${s.course}/${LEVEL_COUNT} ${env.t(c.name.en, c.name.zh)}`, 8, 3, '#f3ecff', 14);
  text(
    ctx,
    `${env.t('LIVES', '生命')} ${'♥'.repeat(Math.max(0, s.lives))}`,
    472,
    3,
    '#ff7aa8',
    14,
    'right',
  );
  drawBoard(ctx, s, env, view);
  const low = s.energy < 25;
  text(ctx, env.t('ENERGY', '能量'), 8, 21, low ? '#ff8a7a' : '#ffe08a', 14);
  const bx = env.t(80, 56);
  ctx.fillStyle = '#1d1930';
  ctx.fillRect(bx, 23, 204, 12);
  ctx.fillStyle = low ? '#e0584a' : '#f4c24a';
  ctx.fillRect(bx + 2, 25, Math.round((s.energy / LIMITS.maxEnergy) * 200), 8);
  ctx.fillStyle = '#fff6d0';
  for (let k = 1; k < 4; k++) ctx.fillRect(bx + 2 + k * 50, 25, 1, 8);
  const spare = Math.round((view.reserve / LIMITS.maxEnergy) * 200),
    cell = Math.round((BATON.hotReserve / LIMITS.maxEnergy) * 200);
  ctx.fillStyle = view.heat === 'hot' && view.state === 'carried' ? HEAT.hot.edge : '#3a3352';
  ctx.fillRect(bx + 205, 23, cell + 4, 12);
  ctx.fillStyle = TEAM.ink;
  ctx.fillRect(bx + 206, 24, cell + 2, 10);
  ctx.fillStyle = HEAT.hot.core;
  ctx.fillRect(bx + 207, 25, spare, 8);
  text(ctx, String(Math.ceil(s.energy)), bx + 264, 21, low ? '#ff8a7a' : '#ffe08a', 14);
  text(
    ctx,
    `${env.t('PADS', '接力台')} ${s.padsSeen.length}/${PADS[s.course - 1].length}`,
    472,
    21,
    '#ffc247',
    14,
    'right',
  );
  drawRibbon(ctx, s, view);
  drawStrip(ctx, s, env);
  drawPointer(ctx, s, env, view);
}
