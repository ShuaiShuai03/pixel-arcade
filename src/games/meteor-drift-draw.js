// Meteor Drift rendering: the field, the pilot, the HUD and the opening lesson.
import { drawPixelText } from '../shared/utils.js';
import { WIDTH, HEIGHT } from './meteor-drift-math.js';
import { LEVELS, LEVEL_COUNT } from './meteor-drift-levels.js';
import { rockRadius } from './meteor-drift-physics.js';
import { HULL_RADIUS, MAX_HULL } from './meteor-drift-step.js';
import { drawSelect, wrapText } from './meteor-drift-menu.js';
import { BELT, drawBelt } from './meteor-drift-scene.js';
import {
  MINE_TRIGGER,
  BLAST_SECONDS,
  minePower,
  mineReach,
  mineState,
} from './meteor-drift-mine.js';

const TIP_SIZE = 11;
const TIP_TOP = 277;
const TIP_LINE = 12;
const BURST_COOLDOWN = 7;
const NOTE_TOP = 44;
const ROCK_COLORS = Object.freeze({
  stone: ['#c58f6b', '#3b2c2e', '#84594a'],
  ice: ['#e6f7fb', '#44708f', '#93c3d8'],
  iron: ['#d3dade', '#37414d', '#7c8894'],
  volatile: ['#efc163', '#47262c', '#9c4c37'],
});
const DUST_COLORS = Object.freeze({
  stone: ['#e0a878', '#8a5a44'],
  ice: ['#dff3f7', '#7fb0c8'],
  iron: ['#c9d2d8', '#6f7c88'],
  volatile: ['#ffe14d', '#d9763a'],
  mine: ['#fff1c9', '#ff9a4a'],
});
const NOTES = Object.freeze({
  out: { en: 'ONE MINE AT A TIME', zh: '一次只能放一枚水雷' },
  reload: { en: 'RELOADING: NO MAGAZINE TO JETTISON', zh: '装填中：没有弹匣可抛' },
  empty: { en: 'MAGAZINE EMPTY: NOTHING TO JETTISON', zh: '弹匣已空：没有可抛的弹药' },
  arming: {
    en: 'MINE ARMING: MOVE YOUR HULL RING OUT OF ITS RING',
    zh: '水雷待发：把船体圈移出爆炸圈',
  },
  live: {
    en: 'LIVE: BURSTS WHEN A ROCK TOUCHES THE INNER RING',
    zh: '已激活：陨石碰到内圈就引爆',
  },
  ready: {
    en: 'E: JETTISON THE MAGAZINE AS A PROXIMITY MINE',
    zh: 'E：把弹匣抛出去当感应水雷',
  },
});

function drawVein(ctx, r, rad, color, offset, from, to, wobble) {
  const steps = Math.max(3, Math.round(rad / 3));
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const reach = rad * (from + ((to - from) * i) / steps),
      a = (r.angle ?? 0) + offset + Math.sin(i * 1.9 + offset * 3) * wobble;
    ctx.fillRect(
      Math.round(r.x + Math.cos(a) * reach) - 1,
      Math.round(r.y + Math.sin(a) * reach) - 1,
      2,
      2,
    );
  }
}
function drawRock(ctx, r) {
  const rad = rockRadius(r),
    unit = rad > 20 ? 3 : 2;
  const colors = ROCK_COLORS[r.kind] ?? ROCK_COLORS.stone;
  for (let y = -rad; y < rad; y += unit)
    for (let x = -rad; x < rad; x += unit) {
      if ((x + unit / 2) ** 2 + (y + unit / 2) ** 2 > (rad - unit / 2) ** 2) continue;
      ctx.fillStyle =
        r.flash > 0
          ? '#fff6da'
          : x + y < -rad * 0.25
            ? colors[0]
            : x + y > rad * 0.4
              ? colors[1]
              : colors[2];
      ctx.fillRect(Math.round(r.x + x), Math.round(r.y + y), unit, unit);
    }
  ctx.fillStyle = '#565f5b';
  const crater = rad > 20 ? 5 : rad > 12 ? 4 : 3;
  ctx.fillRect(Math.round(r.x - rad * 0.35), Math.round(r.y - rad * 0.2), crater * 2, crater);
  if (r.kind === 'iron') {
    drawVein(ctx, r, rad, '#b9552e', 0.4, -0.7, 0.7, 0.12);
    if (r.hp > 1) {
      ctx.fillStyle = '#f3e3bd';
      ctx.fillRect(r.x - 5, r.y - 3, 3, 3);
      ctx.fillRect(r.x + 2, r.y - 3, 3, 3);
    }
  } else if (r.kind === 'ice') {
    drawVein(ctx, r, rad, '#f2ffff', 0, -0.65, 0.65, 0);
    drawVein(ctx, r, rad, '#f2ffff', Math.PI / 2, -0.4, 0.4, 0);
  } else if (r.kind === 'volatile') {
    for (let i = 0; i < 3; i++)
      drawVein(ctx, r, rad, '#ffe14d', 0.5 + (i * Math.PI * 2) / 3, 0.3, 0.68, 0.3);
    const flash = r.fuse !== undefined && Math.floor(r.fuse * 16) % 2 === 0;
    ctx.fillStyle = flash ? '#fff4c0' : '#ff865e';
    ctx.fillRect(r.x - 4, r.y - 4, 8, 8);
    ctx.fillStyle = '#56333d';
    ctx.fillRect(r.x - 2, r.y - 2, 4, 4);
    if (r.fuse !== undefined) {
      ctx.strokeStyle = '#ffc98a';
      ctx.lineWidth = 1;
      ctx.strokeRect(r.x - rad - 3, r.y - rad - 3, rad * 2 + 6, rad * 2 + 6);
    }
  } else {
    drawVein(ctx, r, rad, '#e9a65c', 2.2, 0.15, 0.72, 0.35);
    drawVein(ctx, r, rad, '#a9683f', 5, 0.25, 0.68, 0.3);
  }
}
function drawShip(ctx, ship, thrust, time) {
  const cos = Math.cos(ship.angle),
    sin = Math.sin(ship.angle);
  const local = (x, y) => ({ x: ship.x + x * cos - y * sin, y: ship.y + x * sin + y * cos });
  for (let y = -8; y <= 8; y += 3)
    for (let x = -8; x <= 13; x += 3) {
      if (x > 12 - Math.abs(y) * 1.7 || x < -6 + Math.abs(y) * 0.1) continue;
      const p = local(x, y);
      ctx.fillStyle =
        Math.abs(y) >= 3 ? '#d9763a' : x > 6 ? '#8fe0ef' : x < -5 ? '#5f7482' : '#e8eef0';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
    }
  if (thrust) {
    const flicker = Math.floor(time * 24) % 2 ? 1 : -1;
    [
      [-11, -2, '#fff3c4'],
      [-11, 2, '#fff3c4'],
      [-14, 0, '#ffc35a'],
      [-17, flicker, '#f08a3c'],
      [-20, -flicker, '#b9552e'],
    ].forEach(([x, y, color]) => {
      const p = local(x, y);
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
    });
  }
}
function wrappedPositions(entity, extent) {
  const xs = [entity.x],
    ys = [entity.y];
  if (entity.x < extent) xs.push(entity.x + WIDTH);
  if (entity.x > WIDTH - extent) xs.push(entity.x - WIDTH);
  if (entity.y < extent) ys.push(entity.y + HEIGHT);
  if (entity.y > HEIGHT - extent) ys.push(entity.y - HEIGHT);
  return xs.flatMap((x) => ys.map((y) => ({ ...entity, x, y })));
}
export function drawWrappedRock(ctx, rock) {
  for (const copy of wrappedPositions(rock, rockRadius(rock))) drawRock(ctx, copy);
}
export function drawWrappedShip(ctx, ship, thrust, time) {
  for (const copy of wrappedPositions(ship, 23)) drawShip(ctx, copy, thrust, time);
}
/** A gravity well: faint orbit rings that spiral in, a glowing rim and a solid dark core. */
function drawWells(ctx, wells, time) {
  for (const w of wells) {
    const reach = 34 + 14 * Math.sqrt(w.mu / 230000);
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      // Rings slide inward over time so the pull reads even while nothing moves.
      const phase = (time * 0.5 + i / 3) % 1,
        r = w.core + 4 + (reach - w.core) * (1 - phase);
      ctx.strokeStyle = phase > 0.66 ? '#6b5fa0' : phase > 0.33 ? '#4b4682' : '#2f3561';
      ctx.beginPath();
      ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#c69df2';
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.core + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#05060d';
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.core, 0, Math.PI * 2);
    ctx.fill();
    const spark = time * 2.4;
    ctx.fillStyle = '#efe0ff';
    ctx.fillRect(
      Math.round(w.x + Math.cos(spark) * (w.core + 1)) - 1,
      Math.round(w.y + Math.sin(spark) * (w.core + 1)) - 1,
      2,
      2,
    );
  }
}
function drawRocks(ctx, rocks) {
  for (const r of rocks)
    for (const copy of wrappedPositions(r, rockRadius(r) + 5)) {
      drawRock(ctx, copy);
      if ((r.birth ?? 0) > 0) {
        ctx.strokeStyle = '#8ad3cd';
        ctx.lineWidth = 1;
        const box = rockRadius(r) + 4;
        ctx.strokeRect(copy.x - box, copy.y - box, box * 2, box * 2);
      }
    }
}
function drawShots(ctx, shots) {
  for (const b of shots)
    for (const copy of wrappedPositions(b, (b.radius ?? 2) + 2)) {
      ctx.fillStyle = b.charged ? '#ffd695' : '#d5fbff';
      const r = b.radius ?? 2;
      ctx.fillRect(Math.round(copy.x - r), Math.round(copy.y - r), r * 2, r * 2);
    }
}
function ring(ctx, x, y, radius, color, dash, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}
function drawMine(ctx, mine, time) {
  const reach = mineReach(mine.rounds),
    armed = mine.arm <= 0,
    beat = armed && mine.pace > 0 ? Math.min(1, Math.max(0, 1 - mine.tick / mine.pace)) : 0,
    lit = armed ? beat < 0.5 : Math.floor(time * 4) % 2 === 0;
  for (const copy of wrappedPositions(mine, reach + 2)) {
    const x = Math.round(copy.x),
      y = Math.round(copy.y);
    ring(ctx, x, y, reach, armed ? '#c2503c' : '#6d5647', armed ? [] : [3, 4]);
    if (armed) ring(ctx, x, y, MINE_TRIGGER + (reach - MINE_TRIGGER) * beat, '#7a3a30', [2, 4]);
    ring(ctx, x, y, MINE_TRIGGER, armed ? '#ff8a5c' : '#b08a5a', armed ? [] : [2, 3]);
    ctx.fillStyle = '#26333b';
    ctx.fillRect(x - 5, y - 4, 10, 8);
    ctx.fillStyle = '#8c9aa2';
    ctx.fillRect(x - 4, y - 3, 8, 6);
    ctx.fillStyle = BELT.rust;
    ctx.fillRect(x - 4, y, 8, 2);
    ctx.fillStyle = armed ? (lit ? '#ff4a3a' : '#5a1f1c') : lit ? BELT.amber : '#5d3b26';
    ctx.fillRect(x - 1, y - 7, 3, 3);
  }
}
function drawBlast(ctx, blast) {
  const progress = 1 - blast.life / BLAST_SECONDS;
  for (const copy of wrappedPositions(blast, blast.reach + 6)) {
    if (progress < 0.3) {
      ctx.fillStyle = '#fff1c966';
      ctx.beginPath();
      ctx.arc(copy.x, copy.y, blast.reach * (0.35 + progress * 2), 0, Math.PI * 2);
      ctx.fill();
    }
    const front = blast.reach * Math.min(1, progress * 1.8);
    ring(ctx, copy.x, copy.y, front, '#ffe9b0', [], 3);
    ring(ctx, copy.x, copy.y, blast.reach * Math.min(1, progress * 1.25), '#ff9a4a', [], 2);
    ring(ctx, copy.x, copy.y, blast.reach, '#b9552e', [4, 3]);
    ctx.fillStyle = '#fff6da';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.3;
      ctx.fillRect(
        Math.round(copy.x + Math.cos(a) * front) - 1,
        Math.round(copy.y + Math.sin(a) * front) - 1,
        3,
        3,
      );
    }
  }
}
function drawExhaust(ctx, exhaust) {
  for (const p of exhaust) {
    ctx.fillStyle = p.life > 0.26 ? '#ffd27a' : p.life > 0.13 ? '#d9763a' : '#5d4a44';
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
  }
}
function drawParticles(ctx, particles) {
  for (const p of particles) {
    const colors = DUST_COLORS[p.kind] ?? DUST_COLORS.stone,
      size = p.kind === 'mine' ? 3 : 2;
    ctx.fillStyle = p.life > 0.3 ? colors[0] : colors[1];
    ctx.fillRect(Math.round(p.x), Math.round(p.y), size, size);
  }
}
function drawHullRing(ctx, s) {
  for (const copy of wrappedPositions(s.ship, HULL_RADIUS + 3)) {
    ctx.strokeStyle = s.impactFlash > 0 ? '#ffd59b' : s.invulnerable > 0 ? '#99e9db' : '#5f8ea6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(copy.x, copy.y, HULL_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    if (s.turning) {
      ctx.fillStyle = '#92d8eb';
      ctx.fillRect(copy.x - 12, copy.y - 9 * s.turning, 3, 3);
      ctx.fillRect(copy.x + 10, copy.y + 9 * s.turning, 3, 3);
    }
    if (s.braking) {
      ctx.fillStyle = '#82e0ef';
      for (const [dx, dy] of [
        [-17, 0],
        [15, 0],
        [0, -17],
        [0, 15],
      ])
        ctx.fillRect(copy.x + dx, copy.y + dy, 3, 3);
    }
  }
}
function mineReadout(s, env) {
  const state = mineState(s);
  if (state === 'ready')
    return {
      text: 'E ' + env.t('MINE', '水雷') + ' ×' + minePower(s.ammo),
      color: s.reserve > 0 ? BELT.amber : BELT.warn,
    };
  if (state === 'arming') return { text: env.t('MINE ARMING', '水雷待发'), color: '#f2c46a' };
  if (state === 'live')
    return {
      text: env.t('MINE LIVE ', '水雷激活 ') + Math.max(0, s.mine.fuse).toFixed(1) + 's',
      color: BELT.warn,
    };
  return { text: env.t('MINE --', '水雷 --'), color: BELT.dim };
}
function mineNote(s) {
  if (s.phase !== 'playing') return null;
  if (s.mineNote) return { ...NOTES[s.mineNote.reason], color: BELT.warn };
  if (s.mine && s.minesDropped === 1)
    return { ...NOTES[s.mine.arm > 0 ? 'arming' : 'live'], color: '#f2c46a' };
  if (!s.minesDropped && s.banner > 0 && mineState(s) === 'ready')
    return { ...NOTES.ready, color: BELT.amber };
  return null;
}
function drawHud(ctx, s, env) {
  ctx.fillStyle = BELT.panel + 'cc';
  ctx.fillRect(0, 0, WIDTH, 42);
  ctx.fillStyle = BELT.rule;
  ctx.fillRect(0, 41, WIDTH, 1);
  drawPixelText(
    ctx,
    env.t('SECTOR', '星区') + ' ' + s.level + '/' + LEVEL_COUNT,
    10,
    7,
    BELT.steel,
    11,
  );
  drawPixelText(ctx, env.t('SHIPS', '飞船') + ' ' + s.lives, 470, 7, '#f1b77a', 11, 'right');
  drawPixelText(
    ctx,
    env.t('HULL', '船体') + ' ' + '▮'.repeat(Math.max(0, Math.min(MAX_HULL, s.hull))),
    240,
    7,
    '#a9e2b0',
    10,
    'center',
  );
  const ammo =
    s.reload > 0
      ? env.t('RELOAD ', '装填 ') + s.reload.toFixed(1) + 's'
      : env.t('AMMO ', '弹药 ') + s.ammo;
  drawPixelText(
    ctx,
    ammo + ' · ' + env.t('RES ', '储备 ') + s.reserve,
    10,
    25,
    s.ammo < 5 ? '#ffb37c' : '#9fc3d1',
    10,
  );
  const readout = mineReadout(s, env);
  drawPixelText(ctx, readout.text, 240, 25, readout.color, 10, 'center');
  const charge =
    s.pulseCooldown > 0
      ? Math.ceil((1 - s.pulseCooldown / BURST_COOLDOWN) * 100) + '%'
      : env.t('READY', '就绪');
  drawPixelText(ctx, env.t('BURST ', '蓄能弹 ') + charge, 470, 25, '#e5c595', 10, 'right');
  const note = mineNote(s);
  if (!note) return;
  ctx.fillStyle = BELT.panel + 'aa';
  ctx.fillRect(0, 42, WIDTH, 15);
  drawPixelText(ctx, env.t(note.en, note.zh), 240, NOTE_TOP, note.color, 10, 'center');
}
function drawLesson(ctx, s, env) {
  const lang = env.t('en', 'zh'),
    sector = LEVELS[s.level - 1];
  drawPixelText(ctx, sector.name[lang], 240, 262, '#f0c99a', 12, 'center');
  wrapText(sector.tip[lang], TIP_SIZE).forEach((line, i) =>
    drawPixelText(ctx, line, 240, TIP_TOP + i * TIP_LINE, '#cfdde3', TIP_SIZE, 'center'),
  );
}
export function drawMeteors(ctx, s, env, menu) {
  if (menu) return drawSelect(ctx, env, menu);
  const live = s.phase === 'playing',
    shake = live && s.blast ? (3 * s.blast.life) / BLAST_SECONDS : 0;
  drawBelt(ctx, s.time);
  ctx.save();
  if (shake)
    ctx.translate(
      Math.round(Math.sin(s.time * 130) * shake),
      Math.round(Math.cos(s.time * 170) * shake),
    );
  drawWells(ctx, s.wells ?? [], s.time);
  drawRocks(ctx, s.rocks);
  if (s.mine) drawMine(ctx, s.mine, s.time);
  drawShots(ctx, s.shots);
  drawParticles(ctx, s.particles);
  if (live) drawExhaust(ctx, s.exhaust ?? []);
  if (live && s.blast) drawBlast(ctx, s.blast);
  drawWrappedShip(ctx, s.ship, s.thrusting, s.time);
  drawHullRing(ctx, s);
  ctx.restore();
  drawHud(ctx, s, env);
  if (s.banner > 0) drawLesson(ctx, s, env);
}
