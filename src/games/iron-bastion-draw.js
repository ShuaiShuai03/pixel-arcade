// Iron Bastion rendering: ground themes, cover, tanks, shells and the HUD.
import { background, clamp, drawPixelText as text } from '../shared/utils.js';
import {
  BASE,
  FIELD_COUNT,
  LANES,
  MAGAZINE,
  MAX_ARMOR,
  MAX_BEACON,
  MAX_KITS,
  MAX_SALVAGE,
  SHELL_R,
  THEMES,
  fieldOf,
} from './iron-bastion-data.js';
import { buildSite, siteProblem } from './iron-bastion-engineer.js';
import {
  DUST_LIFE,
  RAISE_TIME,
  TRACK_LIFE,
  fxOf,
  raisedAge,
  shakeOffset,
} from './iron-bastion-fx.js';
import { sweepCircleRect } from './iron-bastion-physics.js';
import { drawMenu } from './iron-bastion-menu.js';

const CHARGE_TIME = 0.7;
const HINT_SECONDS = 15;
const YARD = '#1e2015';
const INK = '#14150c';
const RUST = '#a04e2c';
const SANDBAG = '#77714a';
const SANDBAG_SEAM = '#4d4a30';
const HUD_BAND = '#1b1d12';
const TANK_COLOR = {
  player: '#a9bc5a',
  heavy: '#b3b5a6',
  gunner: '#dba640',
  scout: '#e3d8b2',
  raider: '#cf6a43',
};
const GLINT_SPOTS = [
  [5, 15],
  [14, 10],
  [17, 17],
];

function pixelDisc(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  for (let row = -r; row <= r; row++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - row * row)));
    ctx.fillRect(Math.round(x) - half, Math.round(y) + row, half * 2 + 1, 1);
  }
}

function tankPixel(ctx, a, x, y, w, h, color) {
  const co = Math.cos(a.angle + Math.PI / 2),
    si = Math.sin(a.angle + Math.PI / 2);
  ctx.fillStyle = color;
  for (let yy = y; yy < y + h; yy += 2)
    for (let xx = x; xx < x + w; xx += 2) {
      if (Math.hypot(xx + 1, yy + 1) > 11) continue;
      ctx.fillRect(Math.round(a.x + xx * co - yy * si), Math.round(a.y + xx * si + yy * co), 2, 2);
    }
}

function aimEnd(s, a, length) {
  const dx = Math.cos(a.turret) * length,
    dy = Math.sin(a.turret) * length;
  let limit = 1;
  for (const t of [BASE, ...s.tiles])
    limit = Math.min(limit, sweepCircleRect(a.x, a.y, dx, dy, SHELL_R, t));
  return { x: a.x + dx * limit, y: a.y + dy * limit };
}

function drawSandbags(ctx) {
  ctx.fillStyle = SANDBAG;
  ctx.fillRect(4, 40, 472, 4);
  ctx.fillRect(4, 312, 472, 4);
  ctx.fillRect(4, 44, 4, 268);
  ctx.fillRect(472, 44, 4, 268);
  ctx.fillStyle = SANDBAG_SEAM;
  for (let x = 10; x < 476; x += 12) {
    ctx.fillRect(x, 40, 1, 4);
    ctx.fillRect(x + 6, 312, 1, 4);
  }
  for (let y = 50; y < 312; y += 12) {
    ctx.fillRect(4, y, 4, 1);
    ctx.fillRect(472, y + 6, 4, 1);
  }
  ctx.fillStyle = RUST;
  for (const [x, y] of [
    [4, 40],
    [472, 40],
    [4, 312],
    [472, 312],
  ])
    ctx.fillRect(x, y, 4, 4);
}

// Painted road, floor panels and scorch marks are flat visual surfaces.
function drawGround(ctx, theme, time) {
  ctx.fillStyle = theme.floor[0];
  ctx.fillRect(8, 44, 464, 268);
  for (let y = 48; y < 308; y += 16)
    for (let x = 12; x < 466; x += 16) {
      const grain = (x * 7 + y * 13) % 11;
      if (grain < 4) {
        ctx.fillStyle = theme.floor[1];
        ctx.fillRect(x + (grain % 3) * 2, y + grain, 9 + grain * 2, 5 + (grain % 2) * 3);
      }
      if (grain === 6) {
        ctx.fillStyle = theme.accent + '66';
        ctx.fillRect(x + 5, y + 9, 2, 1);
        ctx.fillRect(x + 9, y + 4, 1, 1);
      }
      if (grain === 9) {
        ctx.fillStyle = INK + '55';
        ctx.fillRect(x + 3, y + 6, 3, 2);
      }
    }
  ctx.fillStyle = theme.road;
  ctx.fillRect(218, 44, 44, 211);
  ctx.fillStyle = INK + '44';
  for (let y = 46; y < 252; y += 6) {
    ctx.fillRect(225, y, 5, 3);
    ctx.fillRect(250, y + 3, 5, 3);
  }
  ctx.fillStyle = theme.accent + '88';
  for (let y = 60; y < 251; y += 28) ctx.fillRect(239, y, 2, 10);
  ctx.fillStyle = RUST;
  for (const x of LANES) {
    ctx.fillRect(x - 5, 46, 10, 2);
    ctx.fillRect(x - 3, 48, 6, 2);
    ctx.fillRect(x - 1, 50, 2, 2);
  }
  if (theme.name === 'courtyard')
    for (const [x, y] of [
      [40, 204],
      [418, 204],
      [112, 70],
      [346, 70],
    ]) {
      ctx.fillStyle = theme.accent + '55';
      ctx.fillRect(x, y, 22, 2);
      ctx.fillRect(x, y + 12, 22, 2);
      ctx.fillRect(x, y, 2, 14);
      ctx.fillRect(x + 20, y, 2, 14);
    }
  if (theme.name === 'foundry' || theme.name === 'night')
    for (const x of [18, 450])
      for (let y = 90; y < 286; y += 36) {
        ctx.fillStyle = '#7d4326';
        ctx.fillRect(x, y, 10, 20);
        ctx.fillStyle = theme.accent;
        ctx.fillRect(x, y + 3, 10, 2);
        ctx.fillRect(x, y + 14, 10, 2);
        ctx.fillStyle = INK + '66';
        ctx.fillRect(x + 8, y, 2, 20);
      }
  if (theme.name === 'siege' || theme.name === 'desert' || theme.name === 'frost')
    for (const [x, y] of [
      [42, 153],
      [432, 192],
      [177, 93],
      [278, 231],
    ]) {
      pixelDisc(ctx, x, y, 8, '#26251a');
      pixelDisc(ctx, x + 1, y + 1, 5, '#19180f');
      ctx.fillStyle = theme.accent;
      ctx.fillRect(x - 3, y + 6, 7, 1);
      const drift = Math.floor(time * 5 + x) % 10;
      ctx.fillStyle = '#b9b59a55';
      ctx.fillRect(x - 1 + (drift % 3), y - 5 - drift, 2, 2);
      ctx.fillRect(x + 2 - (drift % 2), y - 9 - drift, 1, 1);
    }
  drawSandbags(ctx);
}

function drawTracks(ctx, s) {
  for (const t of fxOf(s).tracks) {
    const age = s.time - t.at,
      si = Math.sin(t.angle) * 8,
      co = Math.cos(t.angle) * 8;
    ctx.fillStyle = INK + (age < TRACK_LIFE * 0.3 ? '99' : age < TRACK_LIFE * 0.65 ? '5c' : '2e');
    ctx.fillRect(Math.round(t.x - si) - 1, Math.round(t.y + co) - 1, 3, 2);
    ctx.fillRect(Math.round(t.x + si) - 1, Math.round(t.y - co) - 1, 3, 2);
  }
}

function drawRubble(ctx, s) {
  const salvageable = s.phase === 'playing' && s.salvage < MAX_SALVAGE;
  for (const r of s.rubble) {
    ctx.fillStyle = '#4f2a1c';
    ctx.fillRect(r.x + 1, r.y + 14, 7, 4);
    ctx.fillRect(r.x + 9, r.y + 9, 10, 5);
    ctx.fillRect(r.x + 14, r.y + 16, 6, 3);
    ctx.fillStyle = '#a85a38';
    ctx.fillRect(r.x + 2, r.y + 14, 5, 2);
    ctx.fillRect(r.x + 10, r.y + 9, 8, 2);
    ctx.fillRect(r.x + 15, r.y + 16, 4, 1);
    ctx.fillRect(r.x + 4, r.y + 6, 2, 2);
    if (!salvageable) continue;
    const beat = s.time * 1.3 + ((r.x * 7 + r.y * 3) % 10) / 10,
      phase = beat % 1,
      [gx, gy] = GLINT_SPOTS[Math.floor(beat) % GLINT_SPOTS.length];
    ctx.fillStyle = '#f0d9a0';
    ctx.fillRect(r.x + gx, r.y + gy, 1, 1);
    if (phase > 0.4) continue;
    const reach = phase > 0.12 && phase < 0.28 ? 3 : 1;
    ctx.fillStyle = '#fff6c8';
    ctx.fillRect(r.x + gx - reach, r.y + gy, reach * 2 + 1, 1);
    ctx.fillRect(r.x + gx, r.y + gy - reach, 1, reach * 2 + 1);
  }
}

// A ricochet plate: polished blue steel with bright bevelled faces and chevrons.
function drawPlate(ctx, t) {
  ctx.fillStyle = '#3d5f7a';
  ctx.fillRect(t.x, t.y, t.w, t.h);
  ctx.fillStyle = '#cfe8f2';
  ctx.fillRect(t.x, t.y, t.w, 2);
  ctx.fillRect(t.x, t.y, 2, t.h);
  ctx.fillStyle = '#1f3446';
  ctx.fillRect(t.x, t.y + t.h - 2, t.w, 2);
  ctx.fillRect(t.x + t.w - 2, t.y, 2, t.h);
  ctx.fillStyle = '#8fc4dc';
  for (let k = 0; k < 4; k++) {
    ctx.fillRect(t.x + 5 + k * 3, t.y + 5 + k * 3, 3, 3);
    ctx.fillRect(t.x + t.w - 8 - k * 3, t.y + 5 + k * 3, 3, 3);
  }
}

function drawSteel(ctx, t) {
  ctx.fillStyle = '#5d6455';
  ctx.fillRect(t.x, t.y, t.w, t.h);
  ctx.fillStyle = '#c2c8ae';
  ctx.fillRect(t.x + 1, t.y + 1, t.w - 2, 3);
  ctx.fillStyle = '#2c3024';
  ctx.fillRect(t.x, t.y + t.h - 3, t.w, 3);
  ctx.fillStyle = '#d3d8bf';
  for (const [x, y] of [
    [3, 6],
    [t.w - 5, 6],
    [3, t.h - 7],
    [t.w - 5, t.h - 7],
  ])
    ctx.fillRect(t.x + x, t.y + y, 2, 2);
  ctx.fillStyle = '#858c76';
  ctx.fillRect(t.x + 9, t.y + 6, 4, t.h - 13);
}

function drawBrick(ctx, t) {
  ctx.fillStyle = t.hp === 2 ? '#a8502f' : '#7f452f';
  ctx.fillRect(t.x, t.y, t.w, t.h);
  ctx.fillStyle = t.hp === 2 ? '#d98a5e' : '#b07050';
  ctx.fillRect(t.x + 1, t.y + 1, t.w - 2, 2);
  ctx.fillStyle = '#4f2a1c';
  ctx.fillRect(t.x, t.y + t.h - 3, t.w, 3);
  ctx.fillStyle = '#5c3020';
  ctx.fillRect(t.x, t.y + 7, t.w, 1);
  ctx.fillRect(t.x, t.y + 14, t.w, 1);
  ctx.fillRect(t.x + 10, t.y, 1, 7);
  ctx.fillRect(t.x + 5, t.y + 8, 1, 6);
  ctx.fillRect(t.x + 16, t.y + 8, 1, 6);
  ctx.fillRect(t.x + 10, t.y + 15, 1, t.h - 15);
  if (t.built) {
    ctx.fillStyle = '#e9dc9a';
    ctx.fillRect(t.x + 2, t.y + 3, 5, 1);
    ctx.fillRect(t.x + 2, t.y + 3, 1, 4);
  }
  if (t.hp === 1) {
    ctx.fillStyle = '#1f140d';
    ctx.fillRect(t.x + 15, t.y + 3, 2, 8);
    ctx.fillRect(t.x + 12, t.y + 9, 4, 2);
    ctx.fillRect(t.x + 12, t.y + 11, 2, 7);
  }
}

function drawRising(ctx, t, progress) {
  const height = Math.max(3, Math.round(t.h * progress)),
    top = t.y + t.h - height;
  ctx.fillStyle = '#e9dc9a';
  for (const [x, y] of [
    [t.x, t.y],
    [t.x + t.w - 2, t.y],
  ])
    ctx.fillRect(x, y, 2, t.h);
  ctx.fillRect(t.x, t.y, t.w, 1);
  ctx.save();
  ctx.beginPath();
  ctx.rect(t.x, top, t.w, height);
  ctx.clip();
  drawBrick(ctx, t);
  ctx.restore();
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(t.x, top, t.w, 1);
  ctx.fillRect(t.x + Math.floor(((progress * 3) % 1) * (t.w - 4)), top - 2, 4, 2);
}

function drawTile(ctx, s, t) {
  if (t.plate) return drawPlate(ctx, t);
  if (t.steel) return drawSteel(ctx, t);
  const age = t.built && s.phase === 'playing' ? raisedAge(s, t) : Infinity;
  if (age < RAISE_TIME) return drawRising(ctx, t, age / RAISE_TIME);
  drawBrick(ctx, t);
}

function drawBeacon(ctx, s) {
  ctx.fillStyle = '#8a8654';
  ctx.fillRect(BASE.x, BASE.y, BASE.w, BASE.h);
  ctx.fillStyle = '#c9be7e';
  ctx.fillRect(BASE.x + 2, BASE.y + 2, BASE.w - 4, 3);
  ctx.fillStyle = '#4d4a30';
  ctx.fillRect(BASE.x, BASE.y + BASE.h - 3, BASE.w, 3);
  ctx.fillStyle = '#33361f';
  ctx.fillRect(234, 287, 12, 16);
  const lamp = s.baseHealth < 2 ? '#ff8a5c' : '#ffe08a';
  ctx.fillStyle = lamp;
  ctx.fillRect(237, 285, 6, 18);
  ctx.fillStyle = '#fff6d6';
  ctx.fillRect(239, 286, 2, 9);
  if (Math.floor(s.time * 2) % 2 === 0) {
    ctx.fillStyle = lamp + '99';
    ctx.fillRect(233, 284, 2, 2);
    ctx.fillRect(245, 284, 2, 2);
    ctx.fillRect(239, 281, 2, 2);
  }
  for (let n = 0; n < MAX_BEACON; n++) {
    ctx.fillStyle = n < s.baseHealth ? '#f0d48a' : '#4d4a30';
    ctx.fillRect(226 + n * 6, 305, 4, 2);
  }
}

function dashedLine(ctx, fromX, fromY, toX, toY, color) {
  for (const [stroke, width] of [
    [INK, 3],
    [color, 1],
  ]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawTank(ctx, s, a) {
  if (a.charge > 0) {
    const end = aimEnd(s, a, 190),
      own = a.id === 'player';
    dashedLine(ctx, a.x, a.y, end.x, end.y, own ? '#f3efc8' : '#ffcf9a');
    if (!own) {
      text(ctx, '!', a.x, a.y - 26, '#ffdf9e', 13, 'center');
      ctx.fillStyle = INK;
      ctx.fillRect(a.x - 10, a.y - 18, 20, 4);
      ctx.fillStyle = '#ffb877';
      ctx.fillRect(a.x - 9, a.y - 17, 18 * clamp(1 - a.charge / CHARGE_TIME, 0, 1), 2);
    }
  }
  pixelDisc(ctx, a.x, a.y + 3, 12, '#12130b99');
  pixelDisc(ctx, a.x, a.y, 12, INK);
  const damaged = a.flash > 0 && Math.floor(a.flash * 16) % 2 === 0,
    color = damaged
      ? '#fff0c4'
      : a.id === 'player'
        ? TANK_COLOR.player
        : (TANK_COLOR[a.role] ?? TANK_COLOR.raider);
  pixelDisc(ctx, a.x, a.y, 10, color);
  tankPixel(ctx, a, -10, -7, 4, 14, '#23241a');
  tankPixel(ctx, a, 6, -7, 4, 14, '#23241a');
  const tread = Math.floor(s.time * (Math.hypot(a.vx, a.vy) > 5 ? 15 : 0)) % 2;
  for (let y = -6; y <= 6; y += 4) {
    tankPixel(ctx, a, -10, y + tread, 4, 2, '#868a5e');
    tankPixel(ctx, a, 6, y + tread, 4, 2, '#868a5e');
  }
  tankPixel(ctx, a, -5, -6, 10, 12, color);
  pixelDisc(ctx, a.x, a.y, 5, '#33361f');
  pixelDisc(ctx, a.x, a.y, 4, color);
  if (a.id === 'player') tankPixel(ctx, a, -2, 4, 4, 2, '#f3efc8');
  if (a.role === 'heavy') {
    tankPixel(ctx, a, -6, -2, 12, 4, '#e2e0c6');
    tankPixel(ctx, a, -2, -6, 4, 12, '#e2e0c6');
  }
  if (a.role === 'gunner') {
    tankPixel(ctx, a, -4, -6, 2, 4, '#5a3221');
    tankPixel(ctx, a, 2, -6, 2, 4, '#5a3221');
  }
  if (a.role === 'scout') tankPixel(ctx, a, -1, -8, 2, 8, '#8a4a2a');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(a.x + Math.cos(a.turret) * 9, a.y + Math.sin(a.turret) * 9);
  ctx.stroke();
  ctx.strokeStyle = damaged ? '#fff6d6' : '#eadba0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(a.x + Math.cos(a.turret) * 10, a.y + Math.sin(a.turret) * 10);
  ctx.stroke();
  if (a.muzzle > 0) {
    const x = a.x + Math.cos(a.turret) * 14,
      y = a.y + Math.sin(a.turret) * 14;
    ctx.fillStyle = '#ffe6a8';
    ctx.fillRect(x - 3, y - 1, 6, 2);
    ctx.fillRect(x - 1, y - 3, 2, 6);
    ctx.fillStyle = '#ff9a5c';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  }
  if (a.id !== 'player')
    for (let n = 0; n < a.hp; n++) {
      ctx.fillStyle = INK;
      ctx.fillRect(a.x - 5 + n * 5, a.y + 13, 5, 4);
      ctx.fillStyle = '#f0d48a';
      ctx.fillRect(a.x - 4 + n * 5, a.y + 14, 3, 2);
    }
}

const PARTICLE_COLOR = { intercept: '#fff1b2', steel: '#e6ead0', brick: '#e08a5a' };

function drawDust(ctx, s) {
  if (s.phase !== 'playing') return;
  for (const d of fxOf(s).dust) {
    const young = d.life > DUST_LIFE * 0.45,
      size = young ? 3 : 2;
    ctx.fillStyle = young ? '#d08a5ccc' : '#9a6a4a88';
    ctx.fillRect(Math.round(d.x) - 1, Math.round(d.y) - 1, size, size);
  }
}

function corners(ctx, box, color) {
  ctx.fillStyle = color;
  for (const [x, y, sx, sy] of [
    [box.x, box.y, 1, 1],
    [box.x + box.w, box.y, -1, 1],
    [box.x, box.y + box.h, 1, -1],
    [box.x + box.w, box.y + box.h, -1, -1],
  ]) {
    ctx.fillRect(sx > 0 ? x : x - 6, sy > 0 ? y : y - 2, 6, 2);
    ctx.fillRect(sx > 0 ? x : x - 2, sy > 0 ? y : y - 6, 2, 6);
  }
}

const labelWidth = (label, size) =>
  [...label].reduce((sum, ch) => sum + (ch.codePointAt(0) >= 0x2e80 ? size : size * 0.62), 0);

function drawBuildSite(ctx, s, env) {
  if (s.phase !== 'playing') return;
  const refusal = fxOf(s).refusal;
  if (refusal && Math.floor(refusal.time * 12) % 2 === 0) {
    corners(ctx, refusal, '#ff6a4a');
    ctx.fillStyle = '#ff6a4a';
    for (let k = 4; k < 18; k += 2) {
      ctx.fillRect(refusal.x + k, refusal.y + k, 2, 2);
      ctx.fillRect(refusal.x + refusal.w - k - 2, refusal.y + k, 2, 2);
    }
  }
  if (s.salvage <= 0 || s.transition > 0) return;
  const site = buildSite(s),
    problem = siteProblem(s, site);
  if (problem === 'bounds') return;
  corners(ctx, site, problem ? '#b0573a' : '#e9dc9a');
  if (problem || s.bricksLaid > 0 || s.time > HINT_SECONDS) return;
  const label = env.t('B / Build: brick here', 'B／砌砖键：在此砌砖'),
    half = labelWidth(label, 10) / 2 + 3,
    x = clamp(site.x + site.w / 2, 8 + half, 472 - half),
    y = site.y - 15;
  ctx.fillStyle = INK + 'd0';
  ctx.fillRect(Math.round(x - half), y - 2, Math.round(half * 2), 14);
  text(ctx, label, x, y, '#fff0b8', 10, 'center');
}

function drawField(ctx, s, theme, env) {
  drawGround(ctx, theme, s.time);
  drawTracks(ctx, s);
  drawRubble(ctx, s);
  for (const t of s.constructionSkipped) {
    ctx.fillStyle = '#e9dc9a';
    ctx.fillRect(t.x, t.y, 5, 2);
    ctx.fillRect(t.x, t.y, 2, 5);
    ctx.fillRect(t.x + t.w - 5, t.y + t.h - 2, 5, 2);
  }
  for (const t of s.tiles) drawTile(ctx, s, t);
  drawBeacon(ctx, s);
  drawBuildSite(ctx, s, env);
  if (s.pendingSpawn) {
    const a = s.pendingSpawn,
      blink = Math.floor(s.time * 6) % 2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.strokeRect(a.x - 15, a.y - 15, 30, 30);
    ctx.strokeStyle = blink ? '#ffd27a' : '#d0683a';
    ctx.lineWidth = 2;
    ctx.strokeRect(a.x - 15, a.y - 15, 30, 30);
    text(ctx, '!', a.x, a.y - 9, '#ffe6a8', 15, 'center');
    ctx.fillStyle = INK;
    ctx.fillRect(a.x - 13, a.y + 17, 26, 4);
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(a.x - 12, a.y + 18, 24 * Math.min(1, a.warning / 1.1), 2);
  }
  for (const a of [...s.enemies, s.player]) drawTank(ctx, s, a);
  for (const b of s.bullets) {
    ctx.fillStyle = INK + 'aa';
    ctx.fillRect(Math.round(b.x) - 3, Math.round(b.y) - 2, 6, 4);
    ctx.fillStyle = b.owner === 'player' ? '#fff3c4' : '#ff8f6a';
    ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 1, 4, 2);
    ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 2, 2, 4);
  }
  for (const k of s.pickups) {
    ctx.fillStyle = INK;
    ctx.fillRect(k.x - 8, k.y - 8, 16, 16);
    ctx.fillStyle = '#e9dc9a';
    ctx.fillRect(k.x - 7, k.y - 7, 14, 14);
    ctx.fillStyle = '#5f7a2e';
    ctx.fillRect(k.x - 1, k.y - 5, 2, 10);
    ctx.fillRect(k.x - 5, k.y - 1, 10, 2);
  }
  drawDust(ctx, s);
  for (const p of s.particles) {
    ctx.fillStyle = PARTICLE_COLOR[p.kind] ?? '#ff9a5c';
    ctx.fillRect(p.x - 1, p.y - 1, 3, 3);
    if (p.kind === 'intercept') {
      ctx.fillRect(p.x - 3, p.y, 7, 1);
      ctx.fillRect(p.x, p.y - 3, 1, 7);
    }
  }
}

function pips(ctx, x, y, count, full, on, off) {
  for (let n = 0; n < count; n++) {
    ctx.fillStyle = n < full ? on : off;
    ctx.fillRect(x + n * 11, y, 8, 6);
  }
}

// Separate quantities, shape gauges and a full-width notice row avoid overlaps.
function drawHud(ctx, s, env, field) {
  ctx.fillStyle = HUD_BAND;
  ctx.fillRect(0, 0, 480, 44);
  ctx.fillStyle = '#8a4a2a';
  ctx.fillRect(0, 42, 480, 2);
  ctx.fillStyle = '#d0834f';
  for (let x = 6; x < 480; x += 24) ctx.fillRect(x, 42, 2, 1);
  text(
    ctx,
    `${s.field}/${FIELD_COUNT} ${env.t(field.name.en, field.name.zh)}`,
    12,
    3,
    '#e6dfbe',
    11,
  );
  text(
    ctx,
    env.t(`ARMOR ${s.lives}/${MAX_ARMOR}`, `装甲 ${s.lives}/${MAX_ARMOR}`),
    174,
    3,
    '#c3d67c',
    11,
  );
  text(
    ctx,
    env.t(`BEACON ${s.baseHealth}/${MAX_BEACON}`, `信标 ${s.baseHealth}/${MAX_BEACON}`),
    285,
    3,
    '#f5d489',
    11,
  );
  text(ctx, env.t(`KITS ${s.kits}`, `维修包 ${s.kits}`), 465, 3, '#e9dc9a', 11, 'right');
  text(ctx, env.t(`AMMO ${s.player.rounds}`, `弹药 ${s.player.rounds}`), 12, 17, '#d3cdaa', 10);
  pips(ctx, 84, 18, MAGAZINE, Math.floor(s.player.charge), '#f0d48a', '#3d3f29');
  pips(ctx, 184, 18, MAX_ARMOR, s.lives, '#a9bc5a', '#3d3f29');
  for (let n = 0; n < MAX_BEACON; n++) {
    ctx.fillStyle = n < s.baseHealth ? '#f0d48a' : '#3d3f29';
    ctx.fillRect(291 + n * 10, 18, 7, 6);
  }
  text(ctx, env.t('BRICKS', '砖块'), 350, 17, '#f0a070', 10);
  for (let n = 0; n < MAX_SALVAGE; n++) {
    const held = n < s.salvage;
    ctx.fillStyle = held ? '#c8643c' : '#3d3f29';
    ctx.fillRect(392 + n * 12, 18, 9, 6);
    if (!held) continue;
    ctx.fillStyle = '#f0a77c';
    ctx.fillRect(392 + n * 12, 18, 9, 1);
    ctx.fillStyle = '#5c3020';
    ctx.fillRect(396 + n * 12, 19, 1, 2);
    ctx.fillRect(392 + n * 12, 21, 9, 1);
  }
  for (let n = 0; n < MAX_KITS; n++) {
    ctx.fillStyle = n < s.kits ? '#e9dc9a' : '#3d3f29';
    ctx.fillRect(431 + n * 12, 18, 8, 6);
    if (n < s.kits) {
      ctx.fillStyle = '#5f7a2e';
      ctx.fillRect(434 + n * 12, 19, 2, 4);
    }
  }
  const notice =
    s.transition > 0
      ? env.t('Engineers rearm and repair the line', '工程队补充弹药并维修防线')
      : s.clearing
        ? env.t('Cease fire — clearing live shells', '停火，等待实弹清除')
        : s.toast.time > 0
          ? env.t(s.toast.en, s.toast.zh)
          : s.salvage > 0
            ? env.t(
                'X hold: brake / aim · H: repair · B: lay brick · Touch field: aim / fire',
                '按住X刹车瞄准 · H维修 · B砌砖 · 触按场地瞄准射击',
              )
            : env.t(
                'X hold: brake / aim · H: repair · Touch field: aim / fire',
                '按住X刹车瞄准 · H维修 · 触按场地瞄准射击',
              );
  text(ctx, notice, 12, 31, '#c9caa6', 10);
}

function drawSecured(ctx, s, env) {
  const next = fieldOf(s.field + 1);
  ctx.fillStyle = '#1b1d12ef';
  ctx.fillRect(62, 126, 356, 78);
  ctx.strokeStyle = '#b9a75a';
  ctx.lineWidth = 2;
  ctx.strokeRect(62, 126, 356, 78);
  ctx.fillStyle = '#8a4a2a';
  ctx.fillRect(64, 128, 352, 3);
  text(ctx, env.t('BATTLEFIELD SECURED', '战场已守住'), 240, 136, '#f5d489', 16, 'center');
  text(
    ctx,
    env.t('Engineers: armor / beacon / kit +1', '工程队：装甲／信标／维修包各+1'),
    240,
    164,
    '#e6dfbe',
    10,
    'center',
  );
  text(
    ctx,
    env.t(`Next: ${next.name.en} · rearmed`, `下一战场：${next.name.zh} · 弹药补满`),
    240,
    181,
    '#c3d67c',
    10,
    'center',
  );
}

export function drawBastion(ctx, s, env) {
  if (s.menu) {
    drawMenu(ctx, s, env);
    return;
  }
  const field = fieldOf(s.field),
    shake = shakeOffset(s);
  background(ctx, YARD);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  drawField(ctx, s, THEMES[field.theme], env);
  ctx.restore();
  drawHud(ctx, s, env, field);
  if (s.transition > 0) drawSecured(ctx, s, env);
}
