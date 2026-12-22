// Actors, strike zones, the HUD and the sector select, drawn into the 480 x 320 canvas.
import { drawPixelText as text } from '../shared/utils.js';
import { ATLAS, bounds, turretOffset, hullHeight } from './sky-raiders-sprites.js';
import { openCore } from './sky-raiders-step.js';
import { warningRays } from './sky-raiders-ai.js';
import { SECTORS, SECTOR_COUNT } from './sky-raiders-sectors.js';
import { drawScenery } from './sky-raiders-scenery.js';
import { menuCell, MENU_COLUMNS } from './sky-raiders-menu.js';
import { MINE } from './sky-raiders-mines.js';
import {
  INK,
  dawnPalette,
  drawContrails,
  drawMuzzleHeat,
  drawFlame,
  drawHeatGauge,
  drawVentPrompt,
  shakeOffset,
} from './sky-raiders-dawn.js';

const PLAYER_PALETTE = { a: '#f1e9f5', b: '#7fe3ff', c: '#9a78c8' };
const RAIDER_HULL = { gunship: '#dba8ee', sniper: '#ff7ab8', bomber: '#ffc861' };
const RAY_LENGTH_SECONDS = 4;

function palette(actor) {
  if (actor.id === 0) return PLAYER_PALETTE;
  return {
    a: RAIDER_HULL[actor.shape] ?? '#ff8f66',
    b: '#fff0c2',
    h: '#b48cc0',
    l: '#ffb47a',
    r: '#ffb47a',
    c: openCore(actor) ? '#fff0a8' : '#6d6488',
  };
}
function drawTell(ctx, actor) {
  text(ctx, '!', actor.x, actor.y - hullHeight(actor.shape) / 2 - 12, '#ffe0a0', 13, 'center');
  // The ray brightens as the lock completes, so the last moments are the clearest.
  const last = actor.tell < 0.2;
  ctx.strokeStyle = last ? '#fff0c4' : '#ffb868';
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const ray of warningRays(actor)) {
    ctx.moveTo(ray.origin.x, ray.origin.y);
    ctx.lineTo(
      ray.origin.x + ray.vx * RAY_LENGTH_SECONDS,
      ray.origin.y + ray.vy * RAY_LENGTH_SECONDS,
    );
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawBossGauges(ctx, actor) {
  if (actor.parts)
    for (const [part, side] of [
      ['l', -1],
      ['r', 1],
    ]) {
      if (actor.parts[part] <= 0) continue;
      const x = actor.x + side * turretOffset(actor.shape) - 8,
        y = actor.y + hullHeight(actor.shape) / 2 + 3;
      ctx.fillStyle = '#3a2440';
      ctx.fillRect(x, y, 16, 2);
      ctx.fillStyle = '#ffcf8a';
      ctx.fillRect(x, y, (16 * actor.parts[part]) / actor.partMax, 2);
    }
  if (openCore(actor)) {
    ctx.strokeStyle = '#f2d9a7';
    ctx.lineWidth = 1;
    const core = hullHeight(actor.shape) / 2;
    ctx.strokeRect(actor.x - 8, actor.y + core - 18, 16, 15);
  }
}
function drawActor(ctx, actor, s) {
  const rows = ATLAS[actor.shape] ?? ATLAS.scout,
    w = Math.max(...rows.map((r) => r.length)),
    h = rows.length,
    pal = palette(actor);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < rows[y].length; x++) {
      const c = rows[y][x];
      if (c === '.' || (actor.parts && ['l', 'r'].includes(c) && actor.parts[c] <= 0)) continue;
      ctx.fillStyle = actor.flash > 0 ? '#f9ead2' : (pal[c] ?? pal.a);
      ctx.fillRect(Math.round(actor.x - w + x * 2), Math.round(actor.y - h + y * 2), 2, 2);
    }
  if (actor.id === 0) {
    ctx.fillStyle = '#ffb066';
    ctx.fillRect(actor.x - 8, actor.y + 14, 4, 5 + (Math.floor(s.elapsed * 20) % 4));
    ctx.fillRect(actor.x + 4, actor.y + 14, 4, 5 + (Math.floor(s.elapsed * 20) % 4));
    drawMuzzleHeat(ctx, s);
    if (actor.invincible > 0) {
      ctx.strokeStyle = '#ffe6c2';
      const b = bounds(actor);
      ctx.strokeRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
    }
  }
  if (actor.boss) drawBossGauges(ctx, actor);
  if (actor.tell > 0) drawTell(ctx, actor);
}
/** A strike zone: a growing tint and bright edges while warning, a white flash while it fires. */
function drawHazard(ctx, hazard, elapsed) {
  const armed = hazard.warn > 0,
    progress = 1 - hazard.warn / hazard.warnTotal,
    blink = armed && hazard.warn < 0.35 && Math.floor(elapsed * 16) % 2 === 0;
  for (const zone of hazard.rects) {
    ctx.globalAlpha = armed ? 0.16 + 0.22 * progress + (blink ? 0.2 : 0) : 0.9;
    ctx.fillStyle = armed ? '#ff9a52' : '#fff4d0';
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = armed ? '#ffc07a' : '#ffffff';
    if (zone.w >= 480) {
      ctx.fillRect(zone.x, zone.y, zone.w, 2);
      ctx.fillRect(zone.x, zone.y + zone.h - 2, zone.w, 2);
    } else {
      ctx.fillRect(zone.x, zone.y, 2, zone.h);
      ctx.fillRect(zone.x + zone.w - 2, zone.y, 2, zone.h);
    }
    if (armed)
      text(
        ctx,
        '!',
        Math.min(468, zone.x + zone.w / 2),
        Math.max(zone.y, 52),
        '#fff0c4',
        12,
        'center',
      );
  }
}
/** A spiked sphere with a blinking light; a lit fuse flashes white. Blasts are fading rings. */
function drawMine(ctx, mine, elapsed) {
  const lit = mine.fuse >= 0 && Math.floor(elapsed * 30) % 2 === 0;
  ctx.fillStyle = lit ? '#fff4d8' : '#d6c2e0';
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    ctx.fillRect(Math.round(mine.x + dx * 6 - 1), Math.round(mine.y + dy * 6 - 1), 3, 3);
  ctx.fillRect(Math.round(mine.x - 1), Math.round(mine.y - mine.r - 2), 3, 3);
  ctx.fillRect(Math.round(mine.x - 1), Math.round(mine.y + mine.r - 1), 3, 3);
  ctx.fillStyle = lit ? '#ffe2b0' : '#2a1a3a';
  ctx.beginPath();
  ctx.arc(mine.x, mine.y, mine.r - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = Math.floor(elapsed * 4) % 2 ? '#ff6a52' : '#8a3a3a';
  ctx.fillRect(Math.round(mine.x - 1), Math.round(mine.y - 1), 3, 3);
}
function drawBlast(ctx, blast) {
  const t = 1 - blast.life / blast.max;
  ctx.globalAlpha = 0.5 * (1 - t);
  ctx.fillStyle = '#ffcf8a';
  ctx.beginPath();
  ctx.arc(blast.x, blast.y, MINE.blast * (0.35 + 0.65 * t), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = '#fff0c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(blast.x, blast.y, MINE.blast * (0.5 + 0.5 * t), 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawPickup(ctx, p) {
  const look = { shield: ['#9ff0c8', '+'], charge: ['#bcd4ff', 'K'], power: ['#ffd27a', 'W'] }[
    p.kind
  ];
  ctx.fillStyle = INK.panel;
  ctx.fillRect(p.x - 8, p.y - 8, 16, 16);
  ctx.fillStyle = look[0];
  ctx.fillRect(p.x - 7, p.y - 7, 14, 14);
  text(ctx, look[1], p.x, p.y - 5, INK.panel, 10, 'center');
}
function drawBullet(ctx, b) {
  const ours = b.owner === 'player';
  ctx.strokeStyle = ours ? '#7fd4ff' : '#ff7a3c';
  ctx.lineWidth = 2;
  const speed = Math.hypot(b.vx, b.vy) || 1;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - (b.vx / speed) * 7, b.y - (b.vy / speed) * 7);
  ctx.stroke();
  if (!ours) {
    ctx.fillStyle = '#c8321e';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = ours ? '#e8fbff' : '#fff1b8';
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fill();
}
function drawHud(ctx, s, env, sector) {
  ctx.fillStyle = INK.panel;
  ctx.fillRect(0, 0, 480, 48);
  ctx.fillStyle = INK.rule;
  ctx.fillRect(0, 47, 480, 1);
  text(ctx, `${s.level}/${SECTOR_COUNT} ${env.t(sector.en, sector.zh)}`, 10, 8, INK.ivory, 11);
  text(ctx, `${env.t('SHIELDS', '护盾')} ${s.lives}/4`, 470, 8, INK.mint, 11, 'right');
  text(ctx, `${env.t('WEAPON', '武器')} ${s.player.power}`, 10, 28, INK.gold, 10);
  drawHeatGauge(ctx, s, env);
  text(ctx, `${env.t('CHARGES', '拦截弹')} ${s.pulses}`, 470, 28, INK.ice, 10, 'right');
  for (let n = 0; n < 4; n++) {
    ctx.fillStyle = n < s.lives ? INK.mint : INK.dim;
    ctx.fillRect(417 + n * 13, 22, 9, 2);
  }
  ctx.fillStyle = INK.panelSoft;
  ctx.fillRect(0, 304, 480, 16);
  text(ctx, env.t(sector.lesson.en, sector.lesson.zh), 240, 307, INK.haze, 9, 'center');
}
function drawBanners(ctx, s, env) {
  const boss = s.enemies.find((e) => e.boss && !e.dead);
  if (boss) {
    ctx.fillStyle = INK.panel;
    ctx.fillRect(130, 54, 220, 5);
    ctx.fillStyle = '#ff9d7a';
    ctx.fillRect(130, 54, (220 * boss.hp) / boss.maxHp, 5);
  }
  if (s.cleanup) {
    ctx.fillStyle = '#1f1230e8';
    ctx.fillRect(74, 279, 332, 22);
    text(
      ctx,
      env.t('CARRIER DOWN · INTERCEPT REMAINING FIRE', '航母击破 · 拦截剩余敌弹'),
      240,
      286,
      '#ffda9e',
      10,
      'center',
    );
  }
  if (s.transition > 0) {
    ctx.fillStyle = '#1f1230e8';
    ctx.fillRect(62, 133, 356, 53);
    text(
      ctx,
      env.t('SECTOR CLEAR · SHIELDS RECHARGING', '空域清空 · 护盾充能中'),
      240,
      151,
      '#ffe6c2',
      14,
      'center',
    );
  }
}
function drawFlight(ctx, s, env) {
  const sector = SECTORS[s.level - 1],
    shake = shakeOffset(s);
  if (shake) {
    ctx.fillStyle = INK.panel;
    ctx.fillRect(0, 0, 480, 320);
    ctx.save();
    ctx.translate(shake.x, shake.y);
  }
  drawScenery(ctx, s, sector);
  drawContrails(ctx, s);
  for (const p of s.pickups) drawPickup(ctx, p);
  for (const hazard of s.hazards) drawHazard(ctx, hazard, s.elapsed);
  for (const e of s.enemies)
    if (!e.dead && e.entryWarning) {
      ctx.fillStyle = '#f3cd8a';
      ctx.fillRect(e.x - 6, 53, 12, 3);
      ctx.fillRect(e.x - 4, 56, 8, 3);
      ctx.fillRect(e.x - 2, 59, 4, 3);
    }
  for (const mine of s.mines) drawMine(ctx, mine, s.elapsed);
  for (const e of s.enemies) if (!e.dead) drawActor(ctx, e, s);
  for (const flame of s.flames) drawFlame(ctx, flame, s.elapsed);
  drawActor(ctx, s.player, s);
  for (const blast of s.blasts) drawBlast(ctx, blast);
  for (const b of s.bullets) drawBullet(ctx, b);
  for (const w of s.waves) {
    ctx.strokeStyle = '#bfe9ffaa';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of s.particles) {
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
  }
  if (shake) ctx.restore();
  if (s.damageFlash > 0) {
    ctx.fillStyle = INK.alarm;
    ctx.fillRect(0, 48, 3, 256);
    ctx.fillRect(477, 48, 3, 256);
  }
  drawHud(ctx, s, env, sector);
  drawVentPrompt(ctx, s, env);
  drawBanners(ctx, s, env);
}
const TIER_NAME = {
  teach: { en: 'TRAINING', zh: '训练' },
  combo: { en: 'COMBINED', zh: '综合' },
  master: { en: 'MASTERY', zh: '精通' },
  mine: { en: 'MINEFIELD', zh: '雷区' },
};
const TIER_COLOR = { teach: '#c98a4a', combo: '#c8607a', master: '#8a5ab8', mine: '#d0503c' };
function cellLabel(n, unlocked, env) {
  if (n > unlocked) return env.t('LOCKED', '未解锁');
  if (n < unlocked) return env.t('CLEARED', '已通关');
  return n === SECTOR_COUNT ? env.t('FINAL', '最终') : env.t('NEXT', '下一关');
}
function drawMenu(ctx, menu, env) {
  ctx.fillStyle = '#1a1030';
  ctx.fillRect(0, 0, 480, 320);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#ff8f6b';
  ctx.fillRect(0, 0, 480, 26);
  ctx.globalAlpha = 1;
  text(ctx, env.t('CHOOSE A SECTOR', '选择空域'), 240, 8, INK.ivory, 14, 'center');
  for (let n = 1; n <= SECTOR_COUNT; n++) {
    const q = menuCell(n),
      sector = SECTORS[n - 1],
      open = n <= menu.unlocked;
    ctx.fillStyle = open ? TIER_COLOR[sector.tier] : '#33254a';
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = open ? dawnPalette(sector.palette)[0] : '#221636';
    ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, q.h - 4);
    text(ctx, String(n), q.x + q.w / 2, q.y + 4, open ? INK.ivory : '#6e5c84', 14, 'center');
    text(
      ctx,
      cellLabel(n, menu.unlocked, env),
      q.x + q.w / 2,
      q.y + 21,
      open ? '#ffd9b0' : '#6e5c84',
      9,
      'center',
    );
    if (n === menu.cursor) {
      ctx.strokeStyle = INK.hot;
      ctx.lineWidth = 2;
      ctx.strokeRect(q.x - 1, q.y - 1, q.w + 2, q.h + 2);
    }
  }
  const chosen = SECTORS[menu.cursor - 1],
    tier = TIER_NAME[chosen.tier],
    rows = Math.ceil(SECTOR_COUNT / MENU_COLUMNS),
    top = menuCell(rows * MENU_COLUMNS).y + menuCell(1).h + 8;
  text(
    ctx,
    `${menu.cursor}. ${env.t(chosen.en, chosen.zh)} · ${env.t(tier.en, tier.zh)}`,
    240,
    top,
    '#ffe0a0',
    12,
    'center',
  );
  text(ctx, env.t(chosen.lesson.en, chosen.lesson.zh), 240, top + 20, INK.haze, 9, 'center');
  text(
    ctx,
    env.t('Arrows or tap to choose · Fire to launch', '方向键或点按选择 · 射击键出发'),
    240,
    top + 38,
    '#b9a3c4',
    9,
    'center',
  );
}
export function drawSky(ctx, s, env, menu) {
  if (menu) drawMenu(ctx, menu, env);
  else drawFlight(ctx, s, env);
}
