// Canvas drawing for River Hop: frog, banks, decks, traffic, HUD and the crossing select.
import { drawPixelText as text, background } from '../shared/utils.js';
import {
  TOP,
  ROW,
  LEVELS,
  LEVEL_COUNT,
  STONE_HOLD,
  STONE_UNDER,
  ferryX,
  ferryV,
} from './river-hop-levels.js';
import {
  FROG_TIME,
  turtleState,
  laneVelocity,
  frogRects,
  homeRect,
  carRects,
  frogletDeck,
} from './river-hop-step.js';
import { riverCue, escortCue, wrapText } from './river-hop-text.js';
import { menuCell } from './river-hop-menu.js';
import { FROGLET_CLIMB, frogletAway } from './river-hop-froglet.js';
import {
  THEMES,
  drawWaterRow,
  drawLily,
  drawBank,
  drawHomeReeds,
  drawRoadRow,
  drawFlyers,
} from './river-hop-scene.js';

const GOLD = '#ffcf33',
  GOLD_LIGHT = '#fff2a6',
  GOLD_DARK = '#8a4a08',
  FEEDBACK_LIFE = 0.65;

function drawFroglet(ctx, x, y, blink = false, colors = [GOLD, GOLD_LIGHT, GOLD_DARK]) {
  const [body, belly, line] = colors,
    px = Math.round(x),
    py = Math.round(y);
  ctx.fillStyle = line;
  ctx.fillRect(px - 5, py - 3, 10, 7);
  ctx.fillRect(px - 5, py - 5, 4, 3);
  ctx.fillRect(px + 1, py - 5, 4, 3);
  ctx.fillRect(px - 6, py + 2, 3, 3);
  ctx.fillRect(px + 3, py + 2, 3, 3);
  ctx.fillStyle = body;
  ctx.fillRect(px - 4, py - 2, 8, 5);
  ctx.fillRect(px - 4, py - 4, 2, 2);
  ctx.fillRect(px + 2, py - 4, 2, 2);
  ctx.fillRect(px - 5, py + 3, 1, 1);
  ctx.fillRect(px + 4, py + 3, 1, 1);
  ctx.fillStyle = belly;
  ctx.fillRect(px - 2, py, 4, 2);
  ctx.fillStyle = '#20140a';
  ctx.fillRect(px - 4, py - 4, 1, blink ? 1 : 2);
  ctx.fillRect(px + 3, py - 4, 1, blink ? 1 : 2);
}
function drawFrog(ctx, f, s) {
  const lift = Math.max(0, f.z),
    shadow = 10 - lift * 0.22;
  ctx.fillStyle = '#1c3a2a66';
  ctx.beginPath();
  ctx.ellipse(f.x, f.y + 6, shadow, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const r of frogRects(f)) {
    ctx.fillStyle = '#17402a';
    ctx.fillRect(Math.round(r.x), Math.round(r.y - lift), r.w, r.h);
    ctx.fillStyle = f.pose === 'takeoff' ? '#8fe85a' : '#4cc247';
    ctx.fillRect(
      Math.round(r.x + 1),
      Math.round(r.y - lift + 1),
      Math.max(1, r.w - 2),
      Math.max(1, r.h - 2),
    );
  }
  ctx.fillStyle = '#e6f7a0';
  ctx.fillRect(f.x - 4, f.y - 4 - lift, 8, 7);
  ctx.fillStyle = '#2f8f3a';
  ctx.fillRect(f.x - 6, f.y - 1 - lift, 2, 3);
  ctx.fillRect(f.x + 4, f.y - 1 - lift, 2, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(f.x - 7, f.y - 9 - lift, 4, 3);
  ctx.fillRect(f.x + 3, f.y - 9 - lift, 4, 3);
  ctx.fillStyle = '#10261a';
  const blink = f.grounded && Math.floor(s.totalTime * 2) % 9 === 8;
  ctx.fillRect(f.x - 6, f.y - 8 - lift, 2, blink ? 1 : 2);
  ctx.fillRect(f.x + 4, f.y - 8 - lift, 2, blink ? 1 : 2);
  ctx.fillRect(f.x - 2, f.y + 2 - lift, 4, 1);
  if (f.pose === 'landed') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(f.x - 10, f.y + 6, 4, 1);
    ctx.fillRect(f.x + 6, f.y + 6, 4, 1);
  }
  if (s.froglet?.state === 'riding') {
    const bob = f.grounded ? Math.floor(s.totalTime * 3) % 2 : 1;
    drawFroglet(ctx, f.x, f.y + 2 - lift - bob, Math.floor(s.totalTime * 2) % 7 === 6);
  }
}
function drawHome(ctx, s, n, stage) {
  const r = homeRect(n),
    occupied = s.homes.includes(n),
    escorted = s.froglet?.state === 'home' && s.froglet.home === n,
    cx = n * 120 + 60;
  // The entire outlined landing dock is solid; the lily and reeds are surface decoration.
  ctx.fillStyle = stage.padDark;
  ctx.fillRect(r.x - 2, r.y - 1, r.w + 4, r.h + 1);
  ctx.fillStyle = occupied ? stage.pad : stage.padLight;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = occupied ? stage.padLight : '#ffffff';
  ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 2);
  ctx.fillStyle = stage.pad;
  ctx.fillRect(cx - 22, r.y + 6, 44, 17);
  ctx.fillRect(cx - 16, r.y + 4, 32, 21);
  ctx.fillStyle = stage.padDark;
  ctx.fillRect(cx - 1, r.y + 15, 2, 10);
  ctx.fillRect(cx - 14, r.y + 14, 28, 1);
  for (const x of [r.x + 6, r.x + r.w - 14]) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, r.y + 15, 8, 6);
    ctx.fillRect(x + 2, r.y + 13, 4, 10);
    ctx.fillStyle = escorted ? GOLD : '#ff9ec0';
    ctx.fillRect(x + 2, r.y + 16, 4, 4);
    ctx.fillStyle = escorted ? GOLD_DARK : '#ffe36a';
    ctx.fillRect(x + 3, r.y + 17, 2, 2);
  }
  if (occupied) {
    const fx = escorted ? cx - 7 : cx;
    ctx.fillStyle = '#17402a';
    ctx.fillRect(fx - 8, r.y + 7, 16, 13);
    ctx.fillRect(fx - 10, r.y + 17, 7, 5);
    ctx.fillRect(fx + 3, r.y + 17, 7, 5);
    ctx.fillStyle = '#4cc247';
    ctx.fillRect(fx - 7, r.y + 8, 14, 11);
    ctx.fillRect(fx - 9, r.y + 18, 5, 3);
    ctx.fillRect(fx + 4, r.y + 18, 5, 3);
    ctx.fillStyle = '#e6f7a0';
    ctx.fillRect(fx - 4, r.y + 12, 8, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx - 7, r.y + 6, 4, 4);
    ctx.fillRect(fx + 3, r.y + 6, 4, 4);
    ctx.fillStyle = '#10261a';
    ctx.fillRect(fx - 6, r.y + 7, 2, 2);
    ctx.fillRect(fx + 4, r.y + 7, 2, 2);
    if (escorted) drawFroglet(ctx, cx + 11, r.y + 15, Math.floor(s.totalTime * 2) % 5 === 4);
  } else {
    text(ctx, String(n + 1), cx, r.y + 4, '#ffffff', 12, 'center');
  }
}
function drawLog(ctx, lane, o) {
  const y = TOP + lane.row * ROW;
  ctx.fillStyle = '#5b3317';
  ctx.fillRect(o.x, y + 4, o.w, 20);
  ctx.fillStyle = '#b06d32';
  ctx.fillRect(o.x + 1, y + 5, o.w - 2, 17);
  ctx.fillStyle = '#e0a45c';
  ctx.fillRect(o.x + 2, y + 5, o.w - 4, 3);
  ctx.fillStyle = '#7d4620';
  ctx.fillRect(o.x + 2, y + 20, o.w - 4, 3);
  for (const x of [o.x + 3, o.x + o.w - 12]) {
    ctx.fillStyle = '#edc387';
    ctx.fillRect(x, y + 7, 9, 13);
    ctx.fillStyle = '#9a5a2a';
    ctx.fillRect(x + 2, y + 9, 5, 1);
    ctx.fillRect(x + 2, y + 17, 5, 1);
    ctx.fillRect(x + 1, y + 11, 1, 5);
    ctx.fillRect(x + 7, y + 11, 1, 5);
    ctx.fillStyle = '#fbe2b0';
    ctx.fillRect(x + 4, y + 12, 1, 3);
  }
  for (let x = o.x + 21; x < o.x + o.w - 17; x += 23) {
    ctx.fillStyle = '#7d4620';
    ctx.fillRect(x, y + 11, 9, 1);
    ctx.fillRect(x + 5, y + 15, 12, 1);
    ctx.fillStyle = '#d0904c';
    ctx.fillRect(x - 3, y + 18, 11, 1);
  }
}
function drawTurtles(ctx, lane, o, s, stage) {
  const y = TOP + lane.row * ROW,
    phase = turtleState(lane, s.time);
  if (phase === 'down') {
    ctx.fillStyle = stage.waterDeep;
    ctx.fillRect(o.x + 3, y + 8, o.w - 6, 12);
    ctx.fillStyle = stage.waterLight;
    for (let x = o.x + 2; x < o.x + o.w - 6; x += 12) {
      ctx.fillRect(x, y + 8, 6, 1);
      ctx.fillRect(x + 4, y + 20, 6, 1);
    }
    text(ctx, '≈', o.x + o.w / 2, y + 6, '#ffffff', 14, 'center');
    return;
  }
  // A rope mat bridges the turtles, so every visible part of this deck can carry a foot.
  const warning = phase === 'warning',
    flash = warning && Math.floor(s.time * 6) % 2 === 0;
  ctx.fillStyle = warning ? '#8a3a12' : '#1f5a3c';
  ctx.fillRect(o.x, y + 4, o.w, 20);
  ctx.fillStyle = warning ? '#ffe9a0' : '#e8dc9a';
  ctx.fillRect(o.x, y + 4, o.w, 2);
  ctx.fillRect(o.x, y + 22, o.w, 2);
  for (let x = o.x; x < o.x + o.w; x += 24) {
    const w = Math.min(24, o.x + o.w - x);
    ctx.fillStyle = warning ? (flash ? '#ffb02e' : '#f08a1e') : '#3fa862';
    ctx.fillRect(x + 1, y + 6, Math.max(1, w - 2), 15);
    ctx.fillStyle = warning ? '#b5521a' : '#237a48';
    ctx.fillRect(x + 4, y + 8, Math.max(1, w - 8), 11);
    ctx.fillStyle = warning ? '#ffe9a0' : '#8fe08a';
    ctx.fillRect(x + 6, y + 9, Math.max(1, w - 12), 2);
    ctx.fillRect(x + 6, y + 16, Math.max(1, w - 12), 2);
    ctx.fillStyle = '#123a28';
    ctx.fillRect(x + Math.max(1, w - 6), y + 7, 2, 2);
    if (warning) {
      ctx.fillStyle = '#fff6cf';
      ctx.fillRect(x + 7, y + 9, 2, 10);
      ctx.fillRect(x + 13, y + 9, 2, 10);
    }
  }
  if (warning) {
    const cx = o.x + o.w / 2;
    ctx.fillStyle = '#5a1408';
    ctx.fillRect(cx - 8, y + 5, 16, 18);
    text(ctx, '↓', cx, y + 6, '#fff6cf', 14, 'center');
  }
}
/** A mossy stone settles into the water as it loads; a sunken one shows its shadow and rings. */
function drawStone(ctx, lane, o, s, stage) {
  const y = TOP + lane.row * ROW;
  if (o.under > 0) {
    const rise = 1 - o.under / STONE_UNDER;
    ctx.fillStyle = stage.waterDeep;
    ctx.fillRect(o.x + 4, y + 9, o.w - 8, 10);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, y + 14, o.w / 2 - 2 + rise * 4, 6 + rise * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (let n = 0; n < 3; n++)
      ctx.fillRect(
        o.x + 8 + ((n * 17 + Math.floor(s.time * 9)) % (o.w - 14)),
        y + 10 + n * 3,
        2,
        2,
      );
    return;
  }
  const load = o.load / STONE_HOLD,
    sink = Math.round(load * 6),
    shake = load > 0.6 ? (Math.floor(s.time * 30) % 2) * 2 - 1 : 0,
    x = o.x + shake;
  ctx.fillStyle = '#414a5c';
  ctx.fillRect(x + 2, y + 4 + sink, o.w - 4, 20 - sink);
  ctx.fillRect(x, y + 7 + sink, o.w, 14 - sink);
  ctx.fillStyle = load > 0.6 ? '#8a8f9c' : load > 0.3 ? '#a3a9b5' : '#bcc2cc';
  ctx.fillRect(x + 3, y + 5 + sink, o.w - 6, 15 - sink);
  ctx.fillStyle = load > 0.6 ? '#5f9a44' : '#7fd05a';
  ctx.fillRect(x + 5, y + 5 + sink, o.w - 10, 3);
  ctx.fillRect(x + 7, y + 9 + sink, 6, 2);
  ctx.fillRect(x + o.w - 15, y + 11 + sink, 7, 2);
  ctx.fillStyle = '#6f7686';
  ctx.fillRect(x + o.w / 2 - 4, y + 13 + sink, 9, 1);
  // The waterline climbs the stone as weight pushes it down.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(o.x - 2, y + 21, o.w + 4, 1);
  if (load > 0) {
    ctx.fillStyle = load > 0.6 ? '#ff6a3a' : '#ffffff';
    ctx.fillRect(o.x - 3, y + 20 - sink, 3, 1);
    ctx.fillRect(o.x + o.w, y + 20 - sink, 3, 1);
  }
}
function drawFerry(ctx, lane, o, s) {
  const y = TOP + lane.row * ROW;
  ctx.fillStyle = '#6a2418';
  ctx.fillRect(o.x, y + 4, o.w, 20);
  ctx.fillStyle = '#f0d49a';
  ctx.fillRect(o.x + 1, y + 5, o.w - 2, 18);
  ctx.fillStyle = '#d1503a';
  ctx.fillRect(o.x + 3, y + 5, o.w - 6, 2);
  ctx.fillRect(o.x + 3, y + 21, o.w - 6, 2);
  for (let x = o.x + 11; x < o.x + o.w - 8; x += 14) {
    ctx.fillStyle = '#c9a868';
    ctx.fillRect(x, y + 8, 1, 12);
  }
  ctx.fillStyle = '#fffbe8';
  ctx.fillRect(o.x + 2, y + 4, 3, 20);
  ctx.fillRect(o.x + o.w - 5, y + 4, 3, 20);
  for (const x of [o.x + 11, o.x + o.w - 23]) {
    ctx.fillStyle = '#3d4a66';
    ctx.fillRect(x, y + 8, 12, 12);
    ctx.fillStyle = '#e3e8f2';
    const turn = Math.floor(s.time * 8) % 3;
    ctx.fillRect(x + 2 + turn * 2, y + 10, 2, 8);
    ctx.fillRect(x + 2, y + 13, 8, 2);
  }
  text(ctx, ferryV(lane, s.time) > 0 ? '→' : '←', o.x + o.w / 2, y + 6, '#6a2418', 14, 'center');
}
const CAR_PAINT = Object.freeze(['#e8503a', '#3f82dc', '#9a62d6', '#f39a1f']);
function drawCar(ctx, lane, o) {
  const y = TOP + lane.row * ROW,
    forward = lane.speed > 0,
    pal = CAR_PAINT[lane.row - 5];
  for (const r of carRects(lane, o)) {
    ctx.fillStyle = '#2a2233';
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }
  ctx.fillStyle = '#b9bcc9';
  for (const x of [o.x + 6, o.x + o.w - 12]) {
    ctx.fillRect(x, y + 3, 5, 1);
    ctx.fillRect(x, y + 24, 5, 1);
  }
  ctx.fillStyle = pal;
  ctx.fillRect(o.x + 1, y + 6, o.w - 2, 16);
  ctx.fillStyle = '#ffffffaa';
  ctx.fillRect(o.x + 3, y + 6, o.w - 6, 1);
  const cab = forward ? o.x + o.w - 22 : o.x + 5;
  ctx.fillStyle = '#2f3f5c';
  ctx.fillRect(cab, y + 8, 17, 12);
  ctx.fillStyle = '#c9ecff';
  ctx.fillRect(cab + 2, y + 9, 13, 4);
  ctx.fillRect(cab + 2, y + 15, 13, 4);
  ctx.fillStyle = pal;
  ctx.fillRect(cab + 7, y + 8, 3, 12);
  if (o.w > 65) {
    for (let x = o.x + 9; x < o.x + o.w - 8; x += 11)
      if (x < cab - 1 || x > cab + 16) {
        ctx.fillStyle = '#2f3f5c';
        ctx.fillRect(x, y + 9, 7, 10);
        ctx.fillStyle = '#c9ecff';
        ctx.fillRect(x + 1, y + 10, 5, 3);
      }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(o.x + o.w / 2 - 7, y + 12, 14, 4);
  } else if (o.w > 48) {
    const bx = forward ? o.x + 5 : o.x + 27;
    ctx.fillStyle = '#5f5a6e';
    ctx.fillRect(bx, y + 9, o.w - 33, 10);
    ctx.fillStyle = '#e8dcae';
    ctx.fillRect(bx + 2, y + 11, Math.max(2, o.w - 38), 2);
    ctx.fillRect(bx + 2, y + 15, Math.max(2, o.w - 38), 2);
  }
  ctx.fillStyle = '#fff6b8';
  const front = forward ? o.x + o.w - 2 : o.x + 1;
  ctx.fillRect(front, y + 7, 1, 3);
  ctx.fillRect(front, y + 18, 1, 3);
  ctx.fillStyle = '#7a1414';
  const back = forward ? o.x + 1 : o.x + o.w - 2;
  ctx.fillRect(back, y + 8, 1, 2);
  ctx.fillRect(back, y + 18, 1, 2);
}
const BADGE_GLYPHS = Object.freeze({
  x: ['...', 'x.x', '.x.', 'x.x', '...'],
  2: ['xx.', '..x', '.x.', 'x..', 'xxx'],
});
function drawDoubleBadge(ctx, x, y) {
  ctx.fillStyle = GOLD_DARK;
  ctx.fillRect(x, y, 13, 9);
  ctx.fillStyle = GOLD_LIGHT;
  ['x', '2'].forEach((glyph, n) =>
    BADGE_GLYPHS[glyph].forEach((row, ry) =>
      [...row].forEach((cell, rx) => {
        if (cell === 'x') ctx.fillRect(x + 2 + n * 5 + rx, y + 2 + ry, 1, 1);
      }),
    ),
  );
}
function drawPointer(ctx, x, y) {
  ctx.fillStyle = GOLD_DARK;
  ctx.fillRect(x - 5, y - 1, 11, 4);
  ctx.fillRect(x - 3, y + 3, 7, 3);
  ctx.fillRect(x - 1, y + 6, 3, 2);
  ctx.fillStyle = GOLD;
  ctx.fillRect(x - 4, y, 9, 2);
  ctx.fillRect(x - 2, y + 2, 5, 2);
  ctx.fillRect(x, y + 4, 1, 3);
}
function drawWaitingFroglet(ctx, s) {
  const q = s.froglet,
    t = s.totalTime,
    found = frogletDeck(s),
    y = TOP + q.row * ROW,
    pulse = Math.floor(t * 4) % 2 === 0;
  if (!found) return;
  const { o } = found;
  if (frogletAway(q)) {
    const fromLeft = found.lane.speed > 0,
      x = fromLeft ? 3 : 466,
      nudge = pulse ? 0 : 2;
    ctx.fillStyle = GOLD_DARK;
    ctx.fillRect(x, y + 6, 11, 16);
    ctx.fillStyle = GOLD;
    for (let n = 0; n < 5; n++)
      ctx.fillRect(fromLeft ? x + 2 + n + nudge : x + 8 - n - nudge, y + 9 + n, 1, 10 - n * 2);
    drawFroglet(ctx, fromLeft ? x + 20 : x - 9, y + 15, !pulse);
    return;
  }
  if (!q.afloat) {
    ctx.fillStyle = '#ffffff';
    const spread = 6 + (Math.floor(t * 5) % 4) * 2;
    ctx.fillRect(Math.round(q.x) - spread, y + 16, 3, 1);
    ctx.fillRect(Math.round(q.x) + spread - 2, y + 16, 3, 1);
    ctx.fillRect(Math.round(q.x) - 5, y + 18, 11, 1);
    ctx.fillStyle = GOLD_DARK;
    ctx.fillRect(Math.round(q.x) - 5, y + 10, 10, 6);
    ctx.fillStyle = GOLD;
    ctx.fillRect(Math.round(q.x) - 4, y + 11, 8, 4);
    ctx.fillStyle = '#20140a';
    ctx.fillRect(Math.round(q.x) - 3, y + 12, 1, 2);
    ctx.fillRect(Math.round(q.x) + 2, y + 12, 1, 2);
    return;
  }
  ctx.fillStyle = pulse ? GOLD : GOLD_LIGHT;
  for (const [cx, cy] of [
    [o.x, y + 2],
    [o.x + o.w - 6, y + 2],
    [o.x, y + 24],
    [o.x + o.w - 6, y + 24],
  ])
    ctx.fillRect(cx, cy, 6, 2);
  ctx.fillRect(o.x - 2, y + 2, 2, 7);
  ctx.fillRect(o.x - 2, y + 19, 2, 7);
  ctx.fillRect(o.x + o.w, y + 2, 2, 7);
  ctx.fillRect(o.x + o.w, y + 19, 2, 7);
  for (let x = o.x + 10; x < o.x + o.w - 12; x += 12) {
    ctx.fillRect(x, y + 2, 5, 1);
    ctx.fillRect(x, y + 25, 5, 1);
  }
  const hop = Math.floor(t * 2) % 4 === 0 ? 2 : 0,
    px = Math.round(q.x);
  ctx.fillStyle = '#1f6a3a';
  ctx.fillRect(px - 9, y + 11, 18, 9);
  ctx.fillRect(px - 7, y + 9, 14, 13);
  ctx.fillStyle = '#9be27a';
  ctx.fillRect(px - 8, y + 12, 16, 7);
  ctx.fillRect(px - 6, y + 10, 12, 11);
  if (q.climb > 0) return;
  drawFroglet(ctx, q.x, y + 13 - hop, Math.floor(t * 2) % 7 === 6);
  const bounce = Math.round(Math.abs(Math.sin(t * 5)) * 3);
  drawPointer(ctx, Math.round(q.x), y - 6 - bounce);
  if (s.escortLesson) drawDoubleBadge(ctx, Math.round(q.x) + 8, y - 8 - bounce);
}
function drawClimbingFroglet(ctx, s) {
  const q = s.froglet,
    f = s.frog,
    k = Math.min(1, q.climb / FROGLET_CLIMB),
    x = q.x + (f.x - q.x) * k,
    y = q.y - 1 - Math.sin(k * Math.PI) * 7 - k * 2,
    bar = Math.round(f.x) - 9;
  drawFroglet(ctx, x, y, false);
  ctx.fillStyle = GOLD_DARK;
  ctx.fillRect(bar, Math.round(f.y) - 20, 18, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bar + 1, Math.round(f.y) - 19, 16, 3);
  ctx.fillStyle = GOLD;
  ctx.fillRect(bar + 1, Math.round(f.y) - 19, Math.round(16 * k), 3);
}
function drawEffects(ctx, s, stage) {
  if (s.phase !== 'playing') return;
  for (const r of s.ripples) {
    const age = 1 - r.life / 0.55;
    ctx.strokeStyle = r.type === 'water' ? '#ffffff' : stage.waterLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y + 5, 8 + age * 18, 3 + age * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (r.type !== 'land') {
      ctx.beginPath();
      ctx.ellipse(r.x, r.y + 5, 4 + age * 10, 2 + age * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const p = s.feedback;
  if (!p) return;
  const age = 1 - p.life / FEEDBACK_LIFE;
  if (p.type === 'traffic') {
    ctx.fillStyle = '#fff2a6';
    for (let n = 0; n < 8; n++) {
      const a = (n * Math.PI) / 4,
        d = 8 + age * 14;
      ctx.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 3, 3);
    }
  }
  if (p.type === 'water' || p.type === 'sunk') {
    for (let n = 0; n < 9; n++) {
      const reach = (n - 4) * 5 * age,
        rise = (26 + (n % 3) * 9) * age - (40 + (n % 2) * 10) * age * age;
      ctx.fillStyle = n % 2 ? '#ffffff' : stage.waterLight;
      ctx.fillRect(Math.round(p.x + reach), Math.round(p.y - rise), 2, 3);
    }
    if (s.froglet?.state === 'lost' && s.spawnDelay > 0)
      drawFroglet(ctx, s.froglet.x + age * 14, s.froglet.y - 6 + age * 10, true, [
        '#c9b98a',
        '#e8dfc0',
        '#6a5a3a',
      ]);
  }
  if (p.type === 'pickup' || (p.type === 'home' && s.froglet?.state === 'home' && s.spawnDelay > 0))
    for (let n = 0; n < 6; n++) {
      const a = (n * Math.PI) / 3 + age * 2,
        d = 7 + age * 13,
        x = Math.round(p.x + Math.cos(a) * d),
        y = Math.round(p.y - 6 + Math.sin(a) * d * 0.6 - age * 8);
      ctx.fillStyle = n % 2 ? GOLD : '#ffffff';
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
}
const ESCORT_ICON = Object.freeze({
  waiting: [GOLD, GOLD_LIGHT, GOLD_DARK],
  riding: [GOLD, '#ffffff', GOLD_DARK],
  home: ['#5fd04a', '#eaffb0', '#1f6a2a'],
  lost: ['#a9a9a9', '#d0d0d0', '#555555'],
});
function drawHud(ctx, s, env, level, stage) {
  ctx.fillStyle = stage.hud;
  ctx.fillRect(0, 0, 480, 34);
  ctx.fillStyle = stage.hudEdge;
  ctx.fillRect(0, 32, 480, 2);
  text(
    ctx,
    `${s.level}/${LEVEL_COUNT} ${env.t(level.name.en, level.name.zh)}`,
    10,
    4,
    stage.ink,
    12,
  );
  const low = s.timeLeft < 10;
  text(
    ctx,
    `${env.t('TIME', '时间')} ${Math.ceil(Math.max(0, s.timeLeft))}`,
    470,
    4,
    low ? stage.warn : stage.ink,
    12,
    'right',
  );
  text(ctx, `${env.t('HOMES', '家园')} ${s.homes.length}/4`, 10, 19, stage.soft, 12);
  const cue = riverCue(s);
  text(ctx, env.t(cue.en, cue.zh), 240, 19, stage.cue, 12, 'center');
  text(ctx, `${env.t('FROGS', '青蛙')} ${s.lives}`, 470, 19, stage.soft, 12, 'right');
  const escort = escortCue(s);
  if (escort) {
    const label = env.t(escort.en, escort.zh),
      width = escortWidth(label),
      attention = escort.tone === 'lesson' || escort.tone === 'near' || escort.tone === 'riding',
      color = escort.tone === 'lost' ? stage.warn : attention ? stage.cue : stage.soft;
    text(ctx, label, ESCORT_RIGHT, 5, color, ESCORT_SIZE, 'right');
    drawFroglet(
      ctx,
      ESCORT_RIGHT - width - 9,
      11,
      false,
      ESCORT_ICON[s.froglet.state] ?? ESCORT_ICON.waiting,
    );
    if (s.froglet.state === 'lost') {
      ctx.fillStyle = stage.warn;
      for (let n = 0; n < 9; n++) {
        ctx.fillRect(ESCORT_RIGHT - width - 13 + n, 7 + n, 2, 1);
        ctx.fillRect(ESCORT_RIGHT - width - 5 - n, 7 + n, 2, 1);
      }
    }
  }
  ctx.fillStyle = low ? stage.warn : stage.timer;
  ctx.fillRect(0, 32, (480 * Math.max(0, s.timeLeft)) / FROG_TIME, 2);
}
export const ESCORT_RIGHT = 408,
  ESCORT_SIZE = 11;
const WIDE = /[　-〿一-鿿＀-￯]/;
function escortWidth(label) {
  let width = 0;
  for (const ch of label) width += WIDE.test(ch) ? ESCORT_SIZE : ESCORT_SIZE * 0.62;
  return width;
}
function drawCrossing(ctx, s, env) {
  const level = LEVELS[s.level - 1],
    stage = THEMES[level.theme],
    t = s.totalTime;
  background(ctx, stage.bankDark);
  drawWaterRow(ctx, TOP, stage, t, t * 4, 0);
  drawHomeReeds(ctx, stage, t);
  drawBank(ctx, TOP + 4 * ROW, stage, t, true);
  drawBank(ctx, TOP + 9 * ROW, stage, t);
  for (let n = 0; n < 4; n++) drawHome(ctx, s, n, stage);
  for (const lane of s.lanes) {
    const y = TOP + lane.row * ROW;
    if (lane.water) {
      const drift =
        lane.kind === 'ferry'
          ? (ferryX(lane, s.time) - lane.ferry.center) * 0.3
          : s.time * lane.speed * 0.4;
      drawWaterRow(ctx, y, stage, t, drift, lane.row);
      if (lane.kind !== 'ferry')
        lane.objects.forEach((o, n) =>
          drawLily(ctx, Math.round(o.x) - 17, y + 6 + (n % 2) * 9, stage, (n + lane.row) % 2 === 0),
        );
      ctx.fillStyle = '#ffffff99';
      for (let n = 0; n < 5; n++) {
        const x = n * 105 + 16;
        ctx.fillRect(x, y + 1, 6, 1);
        ctx.fillRect(x + (laneVelocity(lane, s.time) > 0 ? 5 : 0), y, 1, 3);
      }
    } else drawRoadRow(ctx, y, stage);
    if (lane.kind === 'ferry') {
      ctx.fillStyle = '#7a6a4a';
      ctx.fillRect(0, y + 2, 480, 1);
      ctx.fillRect(0, y + 25, 480, 1);
      for (const x of [3, 469]) {
        ctx.fillStyle = '#5b3317';
        ctx.fillRect(x, y + 1, 8, 26);
        ctx.fillStyle = '#edc387';
        ctx.fillRect(x + 2, y + 5, 4, 18);
        ctx.fillStyle = '#d1503a';
        ctx.fillRect(x + 3, y + 9, 2, 10);
      }
    }
    for (const o of lane.objects) {
      if (lane.kind === 'turtles') drawTurtles(ctx, lane, o, s, stage);
      else if (lane.kind === 'ferry') drawFerry(ctx, lane, o, s);
      else if (lane.kind === 'stones') drawStone(ctx, lane, o, s, stage);
      else if (lane.water) drawLog(ctx, lane, o);
      else drawCar(ctx, lane, o);
    }
  }
  if (s.froglet?.state === 'waiting') drawWaitingFroglet(ctx, s);
  drawEffects(ctx, s, stage);
  if (s.spawnDelay === 0 && s.transition === 0 && s.phase !== 'lost') {
    drawFrog(ctx, s.frog, s);
    if (s.froglet?.state === 'waiting' && s.froglet.climb > 0) drawClimbingFroglet(ctx, s);
  }
  drawFlyers(ctx, stage, t);
  drawHud(ctx, s, env, level, stage);
}

const TIP_SIZE = 10,
  TIP_WIDTH = 440;
function drawSelect(ctx, env, menu) {
  const stage = THEMES[0],
    lang = env.t('en', 'zh');
  background(ctx, stage.water);
  for (let row = 0; row < 12; row++) drawWaterRow(ctx, row * ROW - 8, stage, 0, row * 31, row);
  ctx.fillStyle = stage.hud;
  ctx.fillRect(0, 0, 480, 24);
  ctx.fillStyle = stage.hudEdge;
  ctx.fillRect(0, 24, 480, 2);
  text(ctx, env.t('CHOOSE A CROSSING', '选择渡口'), 240, 6, stage.ink, 13, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const q = menuCell(n),
      locked = n > menu.unlocked,
      chosen = n === menu.cursor;
    ctx.fillStyle = locked ? '#3f8f9a' : '#1f6a3a';
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = locked ? '#8fc9c9' : chosen ? '#8fe85a' : '#58b85a';
    ctx.fillRect(q.x + 1, q.y + 1, q.w - 2, q.h - 2);
    if (!locked) {
      ctx.fillStyle = chosen ? '#d9ffa0' : '#9be27a';
      ctx.fillRect(q.x + 3, q.y + 3, q.w - 6, 2);
    }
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
    text(ctx, String(n), q.x + q.w / 2, q.y + 5, locked ? '#2f6f7a' : '#0f3a1f', 14, 'center');
    text(ctx, label, q.x + q.w / 2, q.y + 21, locked ? '#2f6f7a' : '#134a26', 9, 'center');
  }
  const level = LEVELS[menu.cursor - 1],
    top = menuCell(LEVEL_COUNT).y + 44;
  ctx.fillStyle = stage.hud;
  ctx.fillRect(12, top - 6, 456, 68);
  ctx.fillStyle = stage.hudEdge;
  ctx.fillRect(12, top + 62, 456, 2);
  text(ctx, `${menu.cursor}. ${level.name[lang]}`, 240, top, stage.cue, 13, 'center');
  wrapText(level.tip[lang], TIP_SIZE, TIP_WIDTH).forEach((line, i) =>
    text(ctx, line, 240, top + 20 + i * 13, stage.ink, TIP_SIZE, 'center'),
  );
  text(
    ctx,
    env.t('ARROWS MOVE · SPACE / TAP STARTS', '方向键移动 · 空格 / 点击开始'),
    240,
    304,
    '#0f3a1f',
    10,
    'center',
  );
}

export function drawRiver(ctx, s, env, menu) {
  if (menu) drawSelect(ctx, env, menu);
  else drawCrossing(ctx, s, env);
}
