// Rendering for Orbit Invaders: the moonbase scene, fleet, fire, craft, HUD, banners and level select.
import { drawPixelText, pixelSprite } from '../shared/utils.js';
import { BONUS, LINE, SHIP, SPRITES, body } from './orbit-invaders-sprites.js';
import {
  LEVEL_COUNT,
  LEVELS,
  SHIELD_REACH,
  TIER_NAME,
  bossPhase,
  levelOf,
} from './orbit-invaders-waves.js';
import { plate } from './orbit-invaders-physics.js';
import { returnShards } from './orbit-invaders-plate.js';
import { menuCell } from './orbit-invaders-menu.js';
import { TONE, afterglow, drawBunkers, drawScope, drawTube } from './orbit-invaders-scope.js';

/** Size of the lesson line on the deploy banner; the level tests check it fits 480 px. */
export const TIP_SIZE = 10;
const ROLE_COLOR = {
  diver: '#d6f25a',
  artillery: '#e9d75c',
  gunner: '#58d9c4',
  warden: '#c4ffcf',
  projector: TONE.screen,
};
const SCOUT_COLORS = ['#4fe37e', '#a6e84a', '#3fd9b0'];
const TIER_COLOR = { teach: '#2f9a50', combo: '#8fae3a', master: '#c9772f', shield: '#3aa6c0' };
const PLATE_GLOW = [TONE.mid, TONE.bright, TONE.hot];
const FAST = 45;
const levelName = (s, env) => {
  const name = levelOf(s.wave).name;
  return env.t(name.en, name.zh);
};
/** Projector links and the shimmering screen around every shielded ship. */
function drawScreens(ctx, s) {
  const projectors = s.enemies.filter((e) => e.role === 'projector'),
    pulse = 0.55 + 0.25 * Math.sin(s.time * 8);
  ctx.strokeStyle = TONE.screen;
  ctx.lineWidth = 1;
  ctx.globalAlpha = pulse * 0.6;
  for (const e of s.enemies)
    if (e.shielded)
      for (const p of projectors)
        if (Math.hypot(p.x - e.x, p.y - e.y) <= SHIELD_REACH) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 6);
          ctx.lineTo(e.x, e.y);
          ctx.stroke();
        }
  for (const e of s.enemies)
    if (e.shielded) {
      const size = body(e);
      ctx.globalAlpha = e.shieldHit > 0 ? 0.95 : pulse;
      ctx.strokeStyle = e.shieldHit > 0 ? '#ffffff' : TONE.screen;
      ctx.strokeRect(
        Math.round(e.x - size.w / 2) - 3,
        Math.round(e.y - size.h / 2) - 3,
        size.w + 6,
        size.h + 6,
      );
    }
  ctx.globalAlpha = 1;
}
function drawBlip(ctx, s, e, x, y, size) {
  const glow = afterglow(s.time, e.x, e.y);
  ctx.fillStyle = TONE.dim;
  ctx.globalAlpha = 0.1 + 0.5 * glow;
  ctx.fillRect(x - 4, y + 2, size.w + 8, size.h - 4);
  ctx.fillRect(x + 2, y - 4, size.w - 4, size.h + 8);
  ctx.globalAlpha = 1;
  if (glow < 0.8) return;
  ctx.fillStyle = TONE.hot;
  for (const [cx, cy] of [
    [x - 4, y - 4],
    [x + size.w + 2, y - 4],
    [x - 4, y + size.h + 2],
    [x + size.w + 2, y + size.h + 2],
  ])
    ctx.fillRect(cx, cy, 2, 2);
}
function drawCommander(ctx, e, x, y) {
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#2a8f4c';
  ctx.fillRect(x, y + 5, 68, 20);
  ctx.fillRect(x + 8, y, 52, 30);
  ctx.fillStyle = TONE.bright;
  ctx.fillRect(x + 6, y + 5, 56, 5);
  ctx.fillStyle = TONE.panel;
  ctx.fillRect(x + 18, y + 13, 32, 7);
  ctx.fillStyle = TONE.gold;
  ctx.fillRect(x + 26, y + 13, 16, 4);
  ctx.fillRect(x + 3, y + 24, 8, 6);
  ctx.fillRect(x + 57, y + 24, 8, 6);
  ctx.fillStyle = TONE.grid;
  ctx.fillRect(x, y - 8, 68, 4);
  ctx.fillStyle = [TONE.bright, TONE.amber, TONE.alarm][bossPhase(e)];
  ctx.fillRect(x, y - 8, (68 * Math.max(0, e.hp)) / e.maxHp, 4);
  ctx.fillStyle = TONE.hot;
  ctx.fillRect(x + 22, y - 9, 1, 6);
  ctx.fillRect(x + 45, y - 9, 1, 6);
}
function drawFleet(ctx, s) {
  drawScreens(ctx, s);
  for (const e of s.enemies) {
    const size = body(e),
      x = Math.round(e.x - size.w / 2),
      y = Math.round(e.y - size.h / 2);
    drawBlip(ctx, s, e, x, y, size);
    if (e.role === 'commander') drawCommander(ctx, e, x, y);
    else {
      const rows = SPRITES[e.role] || SPRITES.scout,
        color = e.flash > 0 ? '#ffffff' : (ROLE_COLOR[e.role] ?? SCOUT_COLORS[(e.type || 0) % 3]),
        palette = { a: color, b: TONE.panel, c: TONE.gold };
      if (Math.hypot(e.vx || 0, e.vy || 0) > FAST)
        for (const [lag, alpha] of [
          [0.14, 0.18],
          [0.07, 0.36],
        ]) {
          ctx.globalAlpha = alpha;
          pixelSprite(ctx, rows, x - e.vx * lag, y - e.vy * lag, 2, palette);
        }
      ctx.globalAlpha = 1;
      pixelSprite(ctx, rows, x, y, 2, palette);
      if (e.hp > 1) {
        ctx.fillStyle = TONE.gold;
        ctx.fillRect(e.x - 5, e.y - 2, 3, 3);
        ctx.fillRect(e.x + 2, e.y - 2, 3, 3);
      }
      if (e.mode !== 'formation') {
        ctx.fillStyle = TONE.amber;
        ctx.fillRect(e.x - 3, e.y - size.h / 2 - 4, 6, 4);
      } else if (Math.floor(s.time * 5) % 2) {
        ctx.fillStyle = TONE.void;
        ctx.fillRect(x + 3, y + size.h - 2, 3, 2);
      }
    }
    if (e.mode === 'windup') {
      ctx.strokeStyle = TONE.amber;
      ctx.strokeRect(e.x - size.w / 2 - 3, e.y - size.h / 2 - 3, size.w + 6, size.h + 6);
      ctx.fillStyle = TONE.amber;
      ctx.fillRect(e.targetX - 8, 208, 16, 2);
      ctx.fillRect(e.targetX - 1, 204, 2, 10);
    }
  }
}
function drawFire(ctx, s) {
  for (const w of s.warnings) {
    const emitter = s.enemies.find((e) => e.id === w.owner);
    if (!emitter) continue;
    ctx.strokeStyle = TONE.amber;
    ctx.strokeRect(w.x - 5, w.y - 5, 10, 10);
    ctx.fillStyle = TONE.amber;
    ctx.fillRect(w.x - 1, w.y + 7, 2, 5);
    if (w.aim) {
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.moveTo(w.x, w.y + 8);
      ctx.lineTo(w.targetX, s.ship.y - 15);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeRect(w.targetX - 5, s.ship.y - 21, 10, 7);
    }
  }
  for (const p of s.shots) {
    ctx.fillStyle = TONE.mid;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(p.x - p.w / 2, p.y + p.h / 2, p.w, 6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = TONE.hot;
    ctx.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
  }
  for (const p of s.bullets) {
    ctx.fillStyle = TONE.ember;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(p.x - p.vx * 0.04 - 1, p.y - p.vy * 0.04 - 3, 2, 6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.hp > 1 ? TONE.gold : TONE.ember;
    if (p.hp > 1) {
      ctx.fillRect(p.x - 3, p.y - 5, 6, 10);
      ctx.fillStyle = '#5a2a10';
      ctx.fillRect(p.x - 1, p.y - 2, 2, 4);
    } else {
      ctx.fillRect(p.x - 1.5, p.y - 4, 3, 8);
      ctx.fillRect(p.x - 3, p.y - 1, 6, 2);
    }
  }
  for (const p of s.volley) {
    ctx.fillStyle = TONE.phosphor;
    for (const [lag, alpha] of [
      [0.05, 0.22],
      [0.025, 0.45],
    ]) {
      ctx.globalAlpha = alpha;
      ctx.fillRect(p.x - p.vx * lag - 2, p.y - p.vy * lag - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = TONE.hot;
    ctx.fillRect(p.x - 1, p.y - 3, 2, 6);
    ctx.fillRect(p.x - 3, p.y - 1, 6, 2);
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
}
function drawPlate(ctx, s) {
  const g = plate(s),
    solid = s.barrierHp > 0,
    charge = solid ? s.barrierCharge : 0,
    shards = returnShards(charge);
  if (charge > 0) {
    ctx.fillStyle = TONE.phosphor;
    ctx.globalAlpha = 0.16 * charge + 0.1 * Math.sin(s.time * 20) ** 2;
    ctx.fillRect(g.x - 4, g.y - 5, g.w + 8, g.h + 10);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = solid ? PLATE_GLOW[charge] : TONE.ring;
  ctx.fillRect(g.x, g.y, g.w, g.h);
  ctx.fillStyle = TONE.dim;
  for (let x = g.x + 2; x < g.x + g.w; x += 6) ctx.fillRect(x, g.y, 2, g.h);
  ctx.strokeStyle = TONE.mid;
  ctx.beginPath();
  ctx.moveTo(s.ship.x - 8, 274);
  ctx.lineTo(g.x + 4, 270);
  ctx.moveTo(s.ship.x + 8, 274);
  ctx.lineTo(g.x + g.w - 4, 270);
  ctx.stroke();
  if (!solid) return;
  const slots = charge + s.barrierHp,
    left = g.x + g.w / 2 - slots * 4 + 1;
  for (let i = 0; i < slots; i++) {
    ctx.fillStyle = i < charge ? TONE.hot : TONE.mid;
    ctx.fillRect(left + i * 8, g.y - (i < charge ? 6 : 4), 6, i < charge ? 4 : 2);
  }
  if (shards) drawPixelText(ctx, '×' + shards, g.x + g.w + 4, g.y - 8, TONE.hot, 10);
}
function drawCraft(ctx, s) {
  pixelSprite(ctx, SHIP, Math.round(s.ship.x - 14), s.ship.y - 10, 2, {
    a: s.hitFlash > 0 ? '#ffffff' : '#c9ffd6',
    b: s.overheated ? TONE.ember : '#0f4a26',
  });
  ctx.fillStyle = TONE.mid;
  ctx.fillRect(s.ship.x - 13, 294, 7, 3);
  ctx.fillRect(s.ship.x + 6, 294, 7, 3);
  if (s.invulnerable > 0 || s.hitFlash > 0) {
    ctx.strokeStyle = s.hitFlash > 0 ? TONE.amber : TONE.phosphor;
    ctx.lineWidth = 1;
    ctx.strokeRect(s.ship.x - 15, s.ship.y - 11, 30, 22);
  }
  if (s.barrierWidth > 0) drawPlate(ctx, s);
  if (s.ufo) {
    const x = s.ufo.x - 20,
      y = s.ufo.y - 6;
    for (const [lag, alpha] of [
      [0.3, 0.18],
      [0.15, 0.36],
    ]) {
      ctx.globalAlpha = alpha;
      pixelSprite(ctx, BONUS, x - s.ufo.vx * lag, y, 3, { a: TONE.gold });
    }
    ctx.globalAlpha = 1;
    pixelSprite(ctx, BONUS, x, y, 3, { a: TONE.gold });
  }
  for (const p of s.particles) {
    ctx.fillStyle = p.color;
    const spread = (0.35 - p.life) * 28;
    ctx.fillRect(p.x - spread, p.y, 3, 2);
    ctx.fillRect(p.x + spread, p.y, 3, 2);
    ctx.fillRect(p.x, p.y - spread, 2, 3);
  }
}
function guardReadout(s, env) {
  if (s.barrier > 0) {
    const shards = returnShards(s.barrierCharge);
    return (
      `${s.barrierHp} · ${s.barrier.toFixed(1)}s · ` +
      env.t('RETURN ', '反击 ') +
      (shards ? '×' + shards : '–')
    );
  }
  if (s.barrierWidth > 0) return env.t('STOWING', '收起中');
  if (s.barrierCooldown > 0) return env.t('CHARGE ', '充能 ') + s.barrierCooldown.toFixed(1) + 's';
  return env.t('READY', '就绪');
}
function drawHud(ctx, s, env) {
  ctx.fillStyle = TONE.panel;
  ctx.fillRect(0, 0, 480, 33);
  ctx.fillStyle = TONE.dim;
  ctx.fillRect(0, 33, 480, 1);
  drawPixelText(ctx, env.t('WAVE ', '波次 ') + s.wave + '/' + LEVEL_COUNT, 12, 6, TONE.bright, 11);
  drawPixelText(
    ctx,
    env.t('HULL ', '船体 ') + s.lives,
    238,
    6,
    s.lives > 1 ? TONE.hot : TONE.amber,
    11,
    'center',
  );
  drawPixelText(
    ctx,
    Math.ceil(Math.max(0, s.waveTime)) + env.t('s TO BREACH', '秒后突破'),
    468,
    6,
    s.waveTime > 15 ? TONE.phosphor : TONE.amber,
    10,
    'right',
  );
  const gun =
    s.barrierWidth > 0
      ? env.t('GUN SAFE', '炮管锁定')
      : s.overheated
        ? env.t('GUN COOLING', '炮管冷却')
        : env.t('HEAT ', '热量 ') + Math.round(s.heat * 100) + '%';
  drawPixelText(ctx, gun, 12, 21, s.overheated ? TONE.amber : TONE.phosphor, 10);
  const charged = s.barrier > 0 && s.barrierCharge > 0;
  drawPixelText(
    ctx,
    env.t('GUARD ', '护板 ') + guardReadout(s, env),
    232,
    21,
    charged ? TONE.hot : TONE.bright,
    10,
    'center',
  );
  if (s.barrier > 0 || s.barrierCooldown <= 0)
    for (let i = 0; i < 2; i++) {
      const x = 322 + i * 11,
        lit = s.barrier > 0 && i < s.barrierCharge;
      ctx.fillStyle = s.barrier > 0 ? TONE.bright : TONE.dim;
      ctx.fillRect(x, 21, 8, 8);
      ctx.fillStyle = lit ? TONE.hot : TONE.panel;
      ctx.fillRect(x + 1, 22, 6, 6);
    }
  const cover = s.shields.reduce((n, b) => n + b.hp, 0);
  drawPixelText(ctx, env.t('COVER ', '掩体 ') + cover, 468, 21, TONE.phosphor, 10, 'right');
  const prompt = platePrompt(s, env);
  drawPixelText(
    ctx,
    prompt ? prompt.text : levelName(s, env),
    240,
    307,
    prompt ? prompt.color : TONE.mid,
    10,
    'center',
  );
}
function platePrompt(s, env) {
  if (s.phase !== 'playing') return null;
  if (s.barrier > 0) {
    const shards = returnShards(s.barrierCharge);
    if (shards)
      return {
        text: env.t(`GUARD AGAIN: RETURN FIRE ×${shards}`, `再按护板键（Shift）：反击 ×${shards}`),
        color: TONE.hot,
      };
    if (s.plateNote > 0)
      return {
        text: env.t('NOTHING CAUGHT YET: NO RETURN FIRE', '还没接到来弹：无法反击'),
        color: TONE.amber,
      };
    return {
      text: env.t('PLATE UP: CATCH ROUNDS TO CHARGE IT', '护板已展开：接住来弹为它充能'),
      color: TONE.bright,
    };
  }
  if (s.plateNote > 0 && s.plateNoteKind === 'recharging')
    return {
      text: env.t(
        `PLATE RECHARGING: ${s.barrierCooldown.toFixed(1)}s`,
        `护板充能中：${s.barrierCooldown.toFixed(1)}秒`,
      ),
      color: TONE.amber,
    };
  return null;
}
function plateLesson(s, level, env) {
  if (level.tier === 'shield')
    return env.t(
      'RETURN FIRE (GUARD, CATCH, GUARD AGAIN) GOES THROUGH PROJECTOR SCREENS',
      '护板反击（展开护板、接弹、再按一次）可以穿透护盾屏障',
    );
  if (s.plateLog.launches > 0) return '';
  return env.t(
    'GUARD (SHIFT) RAISES A PLATE · PRESS AGAIN TO THROW BACK WHAT IT CAUGHT',
    '护板键（Shift）展开护板 · 接住来弹后再按一次，把它们打回去',
  );
}
function drawBanner(ctx, s, env) {
  if (s.deploy > 0) {
    const level = levelOf(s.wave),
      tip = level.tip,
      lesson = plateLesson(s, level, env),
      height = 48 + (level.armor > 0 ? 14 : 0) + (lesson ? 14 : 0);
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = TONE.panel;
    ctx.fillRect(16, 168, 448, height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = TONE.dim;
    ctx.fillRect(16, 168, 448, 1);
    ctx.fillRect(16, 167 + height, 448, 1);
    drawPixelText(ctx, levelName(s, env), 240, 173, TONE.hot, 15, 'center');
    drawPixelText(ctx, env.t(tip.en, tip.zh), 240, 196, TONE.bright, TIP_SIZE, 'center');
    if (level.armor > 0)
      drawPixelText(
        ctx,
        env.t(
          `ARMORED SCOUTS AND DIVERS: ${level.armor + 1} HITS`,
          `装甲侦察机与俯冲机：需${level.armor + 1}发`,
        ),
        240,
        212,
        TONE.amber,
        10,
        'center',
      );
    if (lesson)
      drawPixelText(ctx, lesson, 240, level.armor > 0 ? 226 : 212, TONE.phosphor, 9, 'center');
  } else if (s.intermission > 0) {
    drawPixelText(
      ctx,
      env.t('CREW SERVICE • +1 HULL / REPAIR', '乘员整备 · 船体+1 / 修补掩体'),
      240,
      187,
      TONE.hot,
      13,
      'center',
    );
  } else if (!s.enemies.length && s.bullets.length) {
    drawPixelText(
      ctx,
      env.t('CLEAR THE STRAY FIRE', '清除残余来弹'),
      240,
      187,
      TONE.hot,
      13,
      'center',
    );
  }
}
function cellLabel(n, unlocked, env) {
  if (n > unlocked) return env.t('LOCKED', '未解锁');
  if (n < unlocked) return env.t('CLEARED', '已通关');
  return n === LEVEL_COUNT ? env.t('FINAL', '最终') : env.t('NEXT', '下一关');
}
function drawMenu(ctx, menu, env) {
  drawScope(ctx, { time: 0 });
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = TONE.void;
  ctx.fillRect(0, 0, 480, 320);
  ctx.globalAlpha = 1;
  drawPixelText(ctx, env.t('CHOOSE AN ENCOUNTER', '选择战斗'), 240, 8, TONE.hot, 14, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const q = menuCell(n),
      open = n <= menu.unlocked;
    ctx.fillStyle = open ? TIER_COLOR[LEVELS[n - 1].tier] : TONE.grid;
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = open ? TONE.panel : TONE.void;
    ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, q.h - 4);
    drawPixelText(ctx, String(n), q.x + q.w / 2, q.y + 4, open ? TONE.hot : TONE.mid, 14, 'center');
    drawPixelText(
      ctx,
      cellLabel(n, menu.unlocked, env),
      q.x + q.w / 2,
      q.y + 22,
      open ? TONE.bright : TONE.mid,
      9,
      'center',
    );
    if (n === menu.cursor) {
      ctx.strokeStyle = TONE.gold;
      ctx.lineWidth = 2;
      ctx.strokeRect(q.x - 1, q.y - 1, q.w + 2, q.h + 2);
    }
  }
  const chosen = LEVELS[menu.cursor - 1],
    tier = TIER_NAME[chosen.tier],
    top = menuCell(LEVEL_COUNT).y + menuCell(1).h + 14;
  drawPixelText(
    ctx,
    `${menu.cursor}. ${env.t(chosen.name.en, chosen.name.zh)} · ${env.t(tier.en, tier.zh)}`,
    240,
    top,
    TONE.gold,
    12,
    'center',
  );
  drawPixelText(
    ctx,
    env.t(chosen.tip.en, chosen.tip.zh),
    240,
    top + 20,
    TONE.bright,
    TIP_SIZE,
    'center',
  );
  drawPixelText(
    ctx,
    env.t('Arrows or tap to choose · Fire to launch', '方向键或点按选择 · 射击键出发'),
    240,
    top + 40,
    TONE.phosphor,
    9,
    'center',
  );
}
/** One frame: the level select when `menu` is set, otherwise the battle. */
export function drawInvaders(ctx, s, env, menu) {
  if (menu) {
    drawMenu(ctx, menu, env);
    return;
  }
  drawScope(ctx, s);
  drawBunkers(ctx, s);
  drawFleet(ctx, s);
  drawFire(ctx, s);
  drawCraft(ctx, s);
  drawTube(ctx, s);
  drawHud(ctx, s, env);
  drawBanner(ctx, s, env);
}
