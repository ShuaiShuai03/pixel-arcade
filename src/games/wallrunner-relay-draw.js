import { background, drawPixelText as text, pixelSprite } from '../shared/utils.js';
import { COURSES, LOOKS, PADS, SPRINGS } from './wallrunner-relay-levels.js';
import {
  LIMITS,
  VIEW_H,
  VIEW_W,
  ZOOM,
  movementMode,
  padUnder,
  springUnder,
  wallContact,
} from './wallrunner-relay-step.js';
import { BATON, batonHand } from './wallrunner-relay-baton.js';
import { drawRain, drawSky, glow, mix } from './wallrunner-relay-city.js';
import { HEAT, TEAM, drawHud, drawStick } from './wallrunner-relay-hud.js';

const TIP_SECONDS = 6; // how long a course's tip stays in the bottom bar after it starts
const SHAKE_SECONDS = 0.3;

function prompt(s) {
  const p = s.player,
    course = COURSES[s.course - 1],
    wall = wallContact(p, course.solids),
    t = (en, zh) => ({ en, zh });
  if (s.energy < 25 && !padUnder(s))
    return t('Low energy! Find a RELAY pad.', '能量不足！去找接力台。');
  if (s.courseClock < TIP_SECONDS) return course.tip;
  if (springUnder(s))
    return t('SPRING: jump from here to leap high.', '弹板：在这里起跳会跳得更高。');
  if (padUnder(s)) return t('RELAY pad: energy refills here.', '接力台：在此恢复能量。');
  if (!p.ground && wall?.slick)
    return t('Slick wall: no run, no kick.', '湿滑墙：不能跑也不能蹬。');
  if (!p.ground && wall?.chalk) return t('Hold X to run up the chalk.', '按住X沿粉笔墙奔跑。');
  if (!p.ground && wall) {
    const ready = p.kickCooldown <= 0 && p.kickFace !== wall.face && s.energy > LIMITS.kickCost;
    return ready
      ? t('Space: kick across, then kick the opposite wall.', '空格：蹬向对面，再蹬对面墙。')
      : t('Kick spent here. Land or change wall.', '此墙已蹬过。落地或换一面墙。');
  }
  return course.tip;
}

const RUNNER = {
  idle: ['..hh...', '.kkkk..', '.hsss..', '..cc...', '.ctccc.', '.c.c...', '.b.b...', '.ww.ww.'],
  run1: ['..hh...', '.kkkk..', '.hsss..', '.cccc..', 'cc.tc..', '..bb...', '.b..b..', 'ww..ww.'],
  run2: ['..hh...', '.kkkk..', '.hsss..', '..ccc..', '.ct.cc.', '.bb.b..', '..bb...', '..w.ww.'],
  air: ['..hh...', '.kkkk..', '.hsss.c', 'cctccc.', '.cc.c..', '.bb.bb.', 'w....w.', '.......'],
  wall: ['.hh....', 'kkkk.c.', 'hsss.c.', '.ctccc.', '.ccc...', '.bb....', '.bbw...', '.w.w...'],
  kick: ['...hh..', '..kkkk.', '..hsss.', 'cctccc.', '.cc.c..', 'bb..bb.', 'w.....w', '.......'],
};
const RUNNER_COLORS = {
  h: '#1b1230',
  k: TEAM.pink,
  s: '#ffd2a8',
  c: TEAM.volt,
  t: TEAM.pink,
  b: '#3a5bff',
  w: '#ffffff',
};
const RUNNER_OUTLINE = Object.fromEntries(Object.keys(RUNNER_COLORS).map((k) => [k, '#fff3c4']));
const PAINT = LOOKS.map((look) => ({
  edge: mix(look.neon[0], '#ffffff', 0.55),
  pane: mix(look.window, look.brick[1], 0.3),
  paneNeon: look.neon.map((colour) => mix(colour, look.brick[1], 0.35)),
  paneOff: mix(look.brick[0], '#000000', 0.25),
}));
const wrap = (n, size) => ((n % size) + size) % size;
const hash = (a, b = 0, c = 0) => wrap(a * 73 + b * 151 + c * 283 + ((a * b) % 97) * 7, 1009);
function flipRows(rows) {
  return rows.map((r) => [...r].reverse().join(''));
}

function drawRoofSign(ctx, o, i, x, y, look, time) {
  const sx = o.springs.length ? x + 8 : x + o.w - 34,
    main = look.neon[i % 2],
    second = look.neon[(i + 1) % 2],
    lit = hash(i, Math.floor(time * 6)) % 23 !== 0;
  ctx.fillStyle = glow(main, 0.12);
  ctx.fillRect(sx + 2, y + 7, 20, 26);
  ctx.fillRect(sx + 7, y + 7, 10, 46);
  ctx.fillStyle = '#3a3352';
  ctx.fillRect(sx + 3, y - 14, 1, 14);
  ctx.fillRect(sx + 20, y - 14, 1, 14);
  ctx.fillStyle = glow(main, lit ? 0.2 : 0.06);
  ctx.fillRect(sx - 3, y - 28, 30, 17);
  ctx.fillStyle = '#0a0812';
  ctx.fillRect(sx, y - 25, 24, 11);
  ctx.fillStyle = lit ? main : mix(main, '#0a0812', 0.7);
  ctx.fillRect(sx, y - 25, 24, 1);
  ctx.fillRect(sx, y - 15, 24, 1);
  ctx.fillRect(sx, y - 25, 1, 11);
  ctx.fillRect(sx + 23, y - 25, 1, 11);
  ctx.fillStyle = lit ? second : mix(second, '#0a0812', 0.7);
  for (let k = 0; k < 3; k++) {
    const gx = sx + 4 + k * 6,
      shape = hash(i, k, 3) % 3;
    if (shape === 0) {
      ctx.fillRect(gx, y - 22, 4, 1);
      ctx.fillRect(gx + 1, y - 21, 2, 4);
    } else if (shape === 1) {
      ctx.fillRect(gx, y - 22, 1, 5);
      ctx.fillRect(gx + 3, y - 22, 1, 5);
      ctx.fillRect(gx, y - 20, 4, 1);
    } else {
      ctx.fillRect(gx, y - 22, 4, 1);
      ctx.fillRect(gx, y - 18, 4, 1);
      ctx.fillRect(gx + 1, y - 20, 2, 1);
    }
  }
  ctx.fillStyle = glow(main, lit ? 0.55 : 0.2);
  ctx.fillRect(sx, y + 1, 24, 3);
}
function drawRoofDecor(ctx, o, i, x, y, look, time) {
  if (i % 3 === 1) drawRoofSign(ctx, o, i, x, y, look, time);
  else if (i % 3 === 2) {
    ctx.fillStyle = '#8d86a6';
    ctx.fillRect(x + 8, y - 22, 1, 22);
    ctx.fillRect(x + 4, y - 18, 9, 1);
    ctx.fillRect(x + 5, y - 13, 7, 1);
    ctx.fillStyle = Math.floor(time * 2 + i) % 2 ? '#ff4b4b' : '#5a1a1a';
    ctx.fillRect(x + 7, y - 24, 3, 2);
  } else {
    ctx.fillStyle = '#231d36';
    ctx.fillRect(x + o.w - 20, y - 10, 12, 8);
    ctx.fillStyle = '#3a3352';
    ctx.fillRect(x + o.w - 21, y - 11, 14, 2);
    ctx.fillRect(x + o.w - 19, y - 2, 1, 2);
    ctx.fillRect(x + o.w - 10, y - 2, 1, 2);
    ctx.fillStyle = Math.floor(time * 3 + i) % 3 ? '#58f0b4' : '#1c4a3a';
    ctx.fillRect(x + o.w - 17, y - 7, 2, 2);
  }
}
function drawBuilding(ctx, o, i, look, paint, cam, time, plain) {
  const x = Math.round(o.x - cam.x),
    y = Math.round(o.y - cam.y),
    h = Math.min(o.h, VIEW_H + 40 - Math.min(y, VIEW_H + 40));
  if (x > VIEW_W || x + o.w < 0 || y > VIEW_H + 10) return;
  ctx.fillStyle = look.brick[1];
  ctx.fillRect(x, y, o.w, h);
  ctx.fillStyle = look.brick[0];
  for (let px = x + 7; px < x + o.w - 2; px += 14) ctx.fillRect(px, y + 7, 1, h - 7);
  const firstRow = Math.max(0, Math.ceil((-20 - y) / 16));
  if (o.w >= 44)
    for (let row = firstRow, py = y + 12 + row * 16; py < y + h; py += 16, row++)
      for (let col = 0, px = x + 10; px < x + o.w - 11; px += 10, col++) {
        const pick = hash(i, col, row);
        ctx.fillStyle =
          pick % 7 >= 2 ? paint.paneOff : pick % 3 ? paint.pane : paint.paneNeon[row % 2];
        ctx.fillRect(px, py, 3, 5);
      }
  if (!o.boundary && !plain && o.w > 50) drawRoofDecor(ctx, o, i, x, y, look, time);
  ctx.fillStyle = look.brick[2];
  ctx.fillRect(x - 2, y, o.w + 4, 5);
  ctx.fillStyle = paint.edge;
  ctx.fillRect(x - 2, y, o.w + 4, 1);
  ctx.fillStyle = '#07060d';
  ctx.fillRect(x - 2, y + 5, o.w + 4, 2);
  if (o.boundary) return;
  for (let k = 0, px = x + 5; px < x + o.w - 8; px += 17, k++) {
    ctx.fillStyle = glow(look.neon[(k + i) % 2], 0.5);
    ctx.fillRect(px, y + 2, 3 + (Math.floor(time * 4 + k * 1.3 + i) % 3) * 2, 1);
  }
  ctx.fillStyle = 'rgba(214,230,255,0.75)';
  for (let k = 0; k < Math.floor(o.w / 26); k++) {
    const beat = time * 5 + k * 0.37 + i,
      px = x + 3 + (hash(i, k, Math.floor(beat)) % Math.max(1, o.w - 6));
    if (beat % 1 < 0.5) ctx.fillRect(px, y - 1, 1, 1);
    else {
      ctx.fillRect(px - 1, y - 2, 1, 1);
      ctx.fillRect(px + 1, y - 2, 1, 1);
    }
  }
}
function drawFaces(ctx, o, cam, time) {
  const draw = (side, ranges, kind) =>
    ranges.forEach(([y0, y1]) => {
      const fx = Math.round((side === 'L' ? o.x : o.x + o.w) - cam.x),
        ex = side === 'L' ? fx - 4 : fx,
        top = Math.round(y0 - cam.y),
        len = y1 - y0;
      if (kind === 'chalk') {
        const cx = side === 'L' ? fx - 4 : fx + 3;
        ctx.fillStyle = 'rgba(8,6,15,0.66)';
        ctx.fillRect(cx - 3, top, 7, len);
        ctx.fillStyle = '#fffdf0';
        ctx.fillRect(side === 'L' ? fx - 2 : fx, top, 2, len);
        for (let k = 8; k < len + 6; k += 12) {
          const cy = top + len - k;
          ctx.fillRect(cx - 3, cy + 3, 2, 2);
          ctx.fillRect(cx - 2, cy + 2, 2, 2);
          ctx.fillRect(cx - 1, cy + 1, 3, 2);
          ctx.fillRect(cx + 1, cy + 2, 2, 2);
          ctx.fillRect(cx + 2, cy + 3, 2, 2);
        }
        ctx.fillStyle = '#ffe9a8';
        ctx.fillRect(cx - 3, top - 2, 7, 2);
      } else {
        ctx.fillStyle = '#2f9fb4';
        ctx.fillRect(ex, top, 4, len);
        ctx.fillStyle = '#0e3a48';
        ctx.fillRect(side === 'L' ? ex : ex + 3, top, 1, len);
        ctx.fillStyle = '#d2fbff';
        for (let k = 0; k < len; k += 16)
          ctx.fillRect(ex + (side === 'L' ? 1 : 2), top + ((k + time * 40) % len), 2, 4);
      }
    });
  draw('L', o.chalk.L, 'chalk');
  draw('R', o.chalk.R, 'chalk');
  draw('L', o.slick.L, 'slick');
  draw('R', o.slick.R, 'slick');
}
function drawChevron(ctx, cx, top, colour) {
  ctx.fillStyle = colour;
  for (let k = 0; k < 4; k++) ctx.fillRect(cx - 3 + k, top + k, 7 - k * 2, 1);
}
function drawPads(ctx, s, cam, active) {
  const target = s.baton.carried ? s.baton.pad + 1 : -1;
  PADS[s.course - 1].forEach((pad) => {
    const x = Math.round(pad.x0 - cam.x),
      y = Math.round(pad.y - cam.y),
      w = pad.x1 - pad.x0,
      on = active && active.id === pad.id,
      seen = s.padsSeen.includes(pad.id),
      lamps = Math.max(1, Math.floor((w - 2) / 6));
    ctx.fillStyle = '#120f1c';
    ctx.fillRect(x, y - 4, w, 4);
    ctx.fillStyle = on ? '#fff1b8' : seen ? '#ffc247' : '#b8862e';
    for (let k = 0; k < lamps; k++) ctx.fillRect(x + 1 + k * 6, y - 3, 4, 2);
    if (pad.id === target) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 1 + (Math.floor(s.time * 14) % lamps) * 6, y - 3, 4, 2);
      drawChevron(
        ctx,
        x + Math.floor(w / 2),
        y - 15 + Math.round(Math.sin(s.time * 6) * 2),
        TEAM.pink,
      );
    }
    if (on) {
      const lift = 3 + Math.floor(Math.abs(Math.sin(s.time * 6)) * 4);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(x, y - 4 - lift, w, 1);
      ctx.fillRect(x + 2, y - 6 - lift, w - 4, 1);
    }
  });
}
function drawSprings(ctx, s, cam) {
  const under = springUnder(s),
    launched = s.event === 'spring' || (!s.player.ground && s.player.vy < -380);
  SPRINGS[s.course - 1].forEach((q) => {
    const x = Math.round(q.x0 - cam.x),
      y = Math.round(q.y - cam.y),
      w = q.x1 - q.x0,
      on = under && under.x0 === q.x0 && under.y === q.y,
      lift = on ? 1 : launched ? 4 : 3;
    // A coiled plate: the coil squashes under a runner and stretches as one launches.
    ctx.fillStyle = '#1d3b3a';
    ctx.fillRect(x, y - lift - 1, w, lift + 1);
    ctx.fillStyle = '#5fe3c7';
    for (let k = 2; k < w - 1; k += 4) ctx.fillRect(x + k, y - lift, 2, lift);
    ctx.fillStyle = on ? '#d9fff4' : '#8ff5dc';
    ctx.fillRect(x, y - lift - 2, w, 2);
    // Chevrons above the plate say "up", so the cue does not rely on colour alone.
    const bob = Math.round(Math.sin(s.time * 5) * 1.5);
    ctx.fillStyle = 'rgba(143,245,220,0.75)';
    for (let k = Math.floor(w / 2) - 2; k <= Math.floor(w / 2) + 2; k += 4) {
      const cx = x + k,
        cy = y - 10 + bob;
      ctx.fillRect(cx, cy, 1, 1);
      ctx.fillRect(cx - 1, cy + 1, 3, 1);
      ctx.fillRect(cx - 2, cy + 2, 2, 1);
      ctx.fillRect(cx + 1, cy + 2, 2, 1);
    }
  });
}
function drawPadLabels(ctx, s, active, env) {
  const cam = s.camera;
  PADS[s.course - 1].forEach((pad) => {
    const cx = ((pad.x0 + pad.x1) / 2 - cam.x) * ZOOM,
      sy = (pad.y - cam.y) * ZOOM + 6,
      on = active && active.id === pad.id;
    if (cx < 24 || cx > 456 || sy < 44 || sy > 290) return;
    text(ctx, env.t('RELAY', '接力'), cx, sy, on ? '#fff1b8' : '#ffc247', 14, 'center');
  });
}
function drawGoal(ctx, g, cam, time, anchor) {
  const x = Math.round(g.x - cam.x),
    y = Math.round(g.y - cam.y),
    wave = Math.round(Math.sin(time * 5) * 2),
    blink = Math.floor(time * 4) % 2;
  ctx.fillStyle = 'rgba(88,240,180,0.16)';
  ctx.fillRect(x - 3, y - 6, 28, g.h + 6);
  ctx.fillStyle = '#9aa7c7';
  ctx.fillRect(x + 7, y + 3, 2, g.h - 3);
  ctx.fillStyle = blink ? '#eafff6' : '#58f0b4';
  ctx.fillRect(x + 5, y - 2, 6, 5);
  ctx.fillStyle = 'rgba(234,255,246,0.5)';
  ctx.fillRect(blink ? x + 11 : x - 5, y, 10, 1);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#0e2a22' : '#6fe0b8';
      ctx.fillRect(x + 9 + col * 3, y + 5 + row * 2 + (col > 2 ? wave : 0), 3, 2);
    }
  if (anchor) drawChevron(ctx, x + 8, y - 16 + Math.round(Math.sin(time * 6) * 2), TEAM.pink);
}
function drawRunner(ctx, s, cam) {
  const p = s.player,
    mode = movementMode(s),
    onWall = mode === 'run' || mode === 'cling',
    frame = Math.floor(s.time * 10) % 2;
  let rows = RUNNER.idle;
  if (onWall) rows = RUNNER.wall;
  else if (!p.ground) rows = s.event === 'kick' || p.kickCooldown > 0.05 ? RUNNER.kick : RUNNER.air;
  else if (Math.abs(p.vx) > 20) rows = frame ? RUNNER.run1 : RUNNER.run2;
  const face = onWall ? p.wall : p.facing;
  const x = Math.round(p.x - cam.x - 2),
    y = Math.round(p.y - cam.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x + 2, y + 18, 10, 2);
  const shown = face < 0 ? flipRows(rows) : rows;
  [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ].forEach(([dx, dy]) => pixelSprite(ctx, shown, x + dx, y + dy + 2, 2, RUNNER_OUTLINE));
  pixelSprite(ctx, shown, x, y + 2, 2, RUNNER_COLORS);
  if (mode === 'run') {
    ctx.fillStyle = '#d6e6ff';
    ctx.fillRect(Math.round(p.x - cam.x + (p.wall > 0 ? 10 : -2)), y + 18 + (frame ? 2 : 0), 2, 3);
  }
  if (!s.baton.carried) return;
  const hand = batonHand(p),
    tone = HEAT[s.baton.heat],
    hx = Math.round(hand.x - cam.x),
    hy = Math.round(hand.y - cam.y),
    side = hand.x < p.x + p.w / 2 ? -1 : 1,
    lean = onWall ? 0 : side,
    pulse = 0.7 + 0.3 * Math.abs(Math.sin(s.time * 7));
  if (tone.halo > 0) {
    const left = hx - 2 + Math.min(0, lean * 6),
      wide = 4 + Math.abs(lean) * 6,
      top = hy - (onWall ? 6 : 3);
    ctx.fillStyle = glow(tone.edge, tone.halo * 0.55 * pulse);
    ctx.fillRect(left - 1, top + 1, wide + 2, onWall ? 7 : 4);
    ctx.fillRect(left + 1, top - 1, wide - 2, onWall ? 11 : 8);
  }
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = k === 0 || k === 3 ? tone.edge : tone.core;
    ctx.fillRect(hx - 1 + lean * k * 2, hy + 1 - (onWall ? k * 2 : k), 2, 2);
  }
}
function drawTrail(ctx, s, cam) {
  s.trail.forEach((t) => {
    ctx.fillStyle = t.life > 0.6 ? '#eef4ff' : t.life > 0.3 ? '#a9bfe6' : '#5f6f9a';
    const x = Math.round(t.x - cam.x),
      y = Math.round(t.y - cam.y);
    if (t.wall) {
      ctx.fillRect(x - 1, y - 2, 3, 4);
      ctx.fillRect(x + (t.wall > 0 ? 2 : -3), y - 1, 1, 2);
    } else {
      ctx.fillRect(x - 2, y - 2, 4, 2);
      ctx.fillRect(x - 1, y, 2, 1);
    }
  });
}
function drawStreak(ctx, s, cam) {
  s.streak.forEach((dot) => {
    const tone = HEAT[dot.heat],
      hot = dot.heat === 'hot',
      size = hot ? (dot.life > 0.5 ? 3 : 2) : dot.life > 0.6 ? 2 : 1;
    ctx.fillStyle = dot.life > 0.66 ? tone.core : hot && dot.life < 0.33 ? '#c2451f' : tone.edge;
    ctx.fillRect(Math.round(dot.x - cam.x) - 1, Math.round(dot.y - cam.y) - 1, size, size);
  });
}
function drawSparks(ctx, s, cam) {
  s.sparks.forEach((spark) => {
    const tone = HEAT[spark.kind];
    ctx.fillStyle = spark.life > 0.5 ? tone.core : tone.edge;
    ctx.fillRect(Math.round(spark.x - cam.x), Math.round(spark.y - cam.y), 2, 2);
  });
}
function drawDropped(ctx, s, cam) {
  const b = s.baton;
  if (b.carried) return;
  const x = Math.round(b.x - cam.x),
    y = Math.round(b.y - cam.y),
    pulse = (s.time * 1.6) % 1,
    r = 4 + Math.floor(pulse * 8);
  ctx.fillStyle = glow(TEAM.pink, 0.7 * (1 - pulse));
  ctx.fillRect(x - r, y - 3 - r, r * 2, 1);
  ctx.fillRect(x - r, y - 3 - r, 1, r + 3);
  ctx.fillRect(x + r - 1, y - 3 - r, 1, r + 3);
  drawStick(ctx, x - 3, y - 3, 'ready', false, 1 - pulse);
  drawChevron(ctx, x, y - 22 + Math.round(Math.sin(s.time * 6) * 2), TEAM.pink);
  const p = s.player,
    away = b.x - (p.x + p.w / 2);
  if (Math.abs(away) < 30) return;
  const side = Math.sign(away),
    ax = Math.round(p.x + p.w / 2 - cam.x) + side * (12 + (Math.floor(s.time * 4) % 2)),
    ay = Math.round(p.y - cam.y) + 7;
  ctx.fillStyle = TEAM.pink;
  for (let k = 0; k < 3; k++)
    ctx.fillRect(ax + side * (2 - k) - (side < 0 ? 0 : 1), ay - k, 2, k * 2 + 1);
}

export function drawRun(ctx, s, env) {
  const c = COURSES[s.course - 1],
    look = LOOKS[c.look],
    paint = PAINT[c.look],
    cam = s.camera,
    pad = padUnder(s),
    live = s.phase === 'playing',
    b = s.baton,
    shaking = live && b.note === 'drop' && b.noteTime > BATON.noteSeconds - SHAKE_SECONDS,
    anchor = b.carried && b.pad + 1 >= PADS[s.course - 1].length;
  background(ctx, look.sky[0]);
  drawSky(ctx, s, look, c.look, live);
  drawRain(ctx, s, look, false);
  ctx.save();
  if (shaking)
    ctx.translate(Math.round(Math.sin(s.time * 90) * 2), Math.round(Math.cos(s.time * 70) * 2));
  ctx.scale(ZOOM, ZOOM);
  c.solids.forEach((o, i) =>
    drawBuilding(ctx, o, i, look, paint, cam, s.time, c.goal.x >= o.x && c.goal.x < o.x + o.w),
  );
  c.solids.forEach((o) => drawFaces(ctx, o, cam, s.time));
  drawPads(ctx, s, cam, pad);
  drawSprings(ctx, s, cam);
  drawGoal(ctx, c.goal, cam, s.time, anchor);
  drawTrail(ctx, s, cam);
  drawStreak(ctx, s, cam);
  drawDropped(ctx, s, cam);
  drawRunner(ctx, s, cam);
  if (live) drawSparks(ctx, s, cam);
  ctx.restore();
  drawPadLabels(ctx, s, pad, env);
  drawRain(ctx, s, look, true);
  if (s.flash > 0 && live) {
    ctx.fillStyle = `rgba(255,120,100,${(s.flash * 0.5).toFixed(2)})`;
    ctx.fillRect(0, 0, 480, 320);
  }
  drawHud(ctx, s, env);
  const msg = prompt(s);
  ctx.fillStyle = 'rgba(8,6,15,0.82)';
  ctx.fillRect(0, 296, 480, 24);
  ctx.fillStyle = look.neon[0];
  ctx.fillRect(0, 296, 480, 1);
  text(ctx, env.t(msg.en, msg.zh), 240, 300, '#f3ecff', 14, 'center');
}
