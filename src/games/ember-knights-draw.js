import { drawPixelText, pixelSprite, background } from '../shared/utils.js';
import { FLOOR, isArmored, weaponPose } from './ember-knights-physics.js';
import { STAGES, STAGE_COUNT, TIER_LABEL, RULES, stageTags } from './ember-knights-stages.js';
import { drawArena, drawMenuEmbers } from './ember-knights-arenas.js';
import { menuCell } from './ember-knights-menu.js';
import { bannerText } from './ember-knights-text.js';
import { drawGrates } from './ember-knights-grates.js';

const BODY = [
  '....aaaa....',
  '...aaaaaa...',
  '..aaaaaaaa..',
  '..abbccbaa..',
  '..abbbbbaa..',
  '...aaaaaa...',
  '....dddd....',
  '..dddddddd..',
  '.dddeeedddd.',
  '.dddeeedddd.',
  '.dddeeedddd.',
  '..dddddddd..',
  '...dddddd...',
  '...dd..dd...',
  '...dd..dd...',
  '...dd..dd...',
  '...dd..dd...',
  '..fff..fff..',
  '..fff..fff..',
  '..fff..fff..',
];
const BLADE_HEAT = ['#b9c0c4', '#f2a35c', '#ff7a2e', '#fff1c7'];
const CORE_HEAT = ['#4a3b34', '#e0672f', '#ff8a3a', '#ffd27a'];
const heatOf = (f) => Math.max(f.embers, f.attack?.kindled ?? 0);

function drawFighter(ctx, f, index, time) {
  const x = Math.round(f.x),
    y = Math.round(f.y),
    palette = index === 0 ? '#efe2c8' : (f.accent ?? '#e9a166'),
    flashed = index === 0 ? '#ff8a4a' : '#fff5d8',
    heat = heatOf(f);
  ctx.fillStyle = '#06040388';
  ctx.fillRect(x - 14, FLOOR, 28, 4);
  if (heat > 0) {
    ctx.fillStyle = `#ff8a3a${['', '14', '1e', '2a'][heat]}`;
    ctx.fillRect(x - 16 - heat * 2, y - 44 - heat * 2, 32 + heat * 4, 46 + heat * 2);
    ctx.fillStyle = '#ff8a3a55';
    ctx.fillRect(x - 12 - heat * 2, FLOOR, 24 + heat * 4, 2);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f.face, 1);
  pixelSprite(ctx, BODY, -12, -40, 2, {
    a: f.flash > 0 ? '#fff5d8' : '#b3aaa2',
    b: '#1c1411',
    c: '#e6b985',
    d: f.flash > 0 ? flashed : palette,
    e: CORE_HEAT[heat],
    f: '#2b211d',
  });
  if (Math.abs(f.vx) > 12 && f.grounded) {
    ctx.fillStyle = '#2b211d';
    ctx.fillRect(Math.floor(time * 12) % 2 ? -8 : 2, -3, 6, 3);
  }
  if (!f.grounded) {
    ctx.fillStyle = palette;
    ctx.fillRect(-7, -9, 5, 3);
    ctx.fillRect(3, -13, 5, 3);
  }
  if (f.gear === 'crown') {
    ctx.fillStyle = '#efcb77';
    ctx.fillRect(-7, -42, 15, 3);
    for (let n = 0; n < 3; n++) ctx.fillRect(-6 + n * 5, -46, 3, 5);
  }
  if (f.gear === 'hammer') {
    ctx.fillStyle = isArmored(f) ? '#ddc9a2' : '#7b554e';
    ctx.fillRect(-12, -29, 6, 12);
    ctx.fillRect(7, -29, 5, 12);
  }
  if (f.gear === 'saber') {
    ctx.fillStyle = '#815769';
    ctx.fillRect(-11, -29, 4, 21);
    ctx.fillStyle = '#d9c0a6';
    ctx.fillRect(-5, -35, 10, 2);
  }
  if (f.gear === 'axe') {
    ctx.fillStyle = '#7b4a3d';
    ctx.fillRect(-11, -30, 5, 14);
    ctx.fillStyle = '#c9c3b5';
    ctx.fillRect(-13, -32, 4, 5);
  }
  if (f.gear === 'spear') {
    ctx.fillStyle = '#8c8f96';
    ctx.fillRect(-10, -31, 4, 11);
    ctx.fillRect(7, -31, 4, 11);
    ctx.fillStyle = '#e3d9c4';
    ctx.fillRect(-2, -40, 4, 4);
  }
  if (f.gear === 'shield') {
    ctx.fillStyle = '#e1bb76';
    ctx.fillRect(-5, -28, 10, 3);
    ctx.fillRect(-2, -29, 4, 12);
  }
  if (f.attack?.phase === 'windup') {
    ctx.fillStyle = palette;
    ctx.fillRect(7, -33, 4, 9);
  }
  if (f.attack?.phase === 'active') {
    ctx.fillStyle = palette;
    ctx.fillRect(6, -28, 6, 5);
  }
  if (f.attack?.phase === 'recovery' || (!f.attack && f.actionLock > 0)) {
    ctx.fillStyle = palette;
    ctx.fillRect(6, -24, 4, 11);
  }
  if (f.blocking) {
    ctx.fillStyle = f.parry > 0 ? '#ffffff' : '#c7953e';
    ctx.fillRect(7, -38, 5, 34);
    ctx.fillStyle = f.parry > 0 ? '#ffd27a' : '#4a3b34';
    ctx.fillRect(8, -35, 3, 27);
    ctx.fillStyle = '#dfcb9f';
    ctx.fillRect(7, -23, 5, 3);
  }
  ctx.restore();
  const pose = weaponPose(f);
  ctx.strokeStyle = palette;
  ctx.lineWidth = 4;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(f.x + f.face * 4, f.y - 29);
  ctx.lineTo(pose.base.x, pose.base.y);
  ctx.stroke();
  const kindled = f.attack?.kindled ?? 0;
  if (f.attack?.previousPose && pose.active) {
    ctx.strokeStyle = kindled ? '#ff6a2acc' : '#f5d79a66';
    ctx.lineWidth = kindled ? 11 + kindled * 2 : 7;
    ctx.beginPath();
    ctx.moveTo(f.attack.previousPose.tip.x, f.attack.previousPose.tip.y);
    ctx.lineTo(pose.tip.x, pose.tip.y);
    ctx.stroke();
  }
  if (heat > 0) {
    ctx.strokeStyle = kindled ? '#ff6a2a99' : `#ff7a2e${['', '44', '66', '88'][heat]}`;
    ctx.lineWidth = pose.radius * 2 + 2 + heat * 2 + (kindled ? 2 : 0);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pose.base.x, pose.base.y);
    ctx.lineTo(pose.tip.x, pose.tip.y);
    ctx.stroke();
  }
  ctx.strokeStyle = kindled ? '#fff6d8' : pose.active ? '#fff1c7' : BLADE_HEAT[heat];
  ctx.lineWidth = pose.radius * 2 + (kindled ? 1 : 0);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pose.base.x, pose.base.y);
  ctx.lineTo(pose.tip.x, pose.tip.y);
  ctx.stroke();
  for (let n = 0; n < heat * 3; n++) {
    const along = ((n * 37) % 100) / 100,
      rise = (time * (26 + n * 5) + n * 13 + index * 7) % 16;
    ctx.fillStyle = rise < 6 ? '#ffd27a' : rise < 11 ? '#ff8a3a' : '#a8402a';
    ctx.fillRect(
      Math.round(pose.base.x + (pose.tip.x - pose.base.x) * along + Math.sin(time * 6 + n) * 2),
      Math.round(pose.base.y + (pose.tip.y - pose.base.y) * along - rise),
      rise < 6 ? 2 : 1,
      rise < 6 ? 2 : 1,
    );
  }
  if (kindled && f.attack.phase === 'windup') {
    const charge = f.attack.age / f.attack.startup;
    ctx.fillStyle = '#ffb45a';
    for (let n = 0; n < 6; n++) {
      const angle = n * 1.05 + time * 5,
        radius = 22 * (1 - charge) + 3;
      ctx.fillRect(
        Math.round(pose.tip.x + Math.cos(angle) * radius),
        Math.round(pose.tip.y + Math.sin(angle) * radius),
        2,
        2,
      );
    }
  }
  if (f.gear === 'axe' && f.attack) {
    ctx.fillStyle = '#c9c3b5';
    ctx.fillRect(pose.tip.x - 4, pose.tip.y - 4, 8, 4);
  }
  if (f.gear === 'hammer' && f.attack) {
    ctx.fillStyle = '#b7c0c6';
    ctx.fillRect(pose.tip.x - 4, pose.tip.y - 3, 8, 6);
    ctx.fillStyle = '#e1d4ab';
    ctx.fillRect(pose.tip.x - 3, pose.tip.y - 3, 6, 2);
  }
  if (f.gear === 'spear' && f.attack) {
    ctx.fillStyle = '#e9e0ba';
    ctx.fillRect(pose.tip.x - 2, pose.tip.y - 2, 4, 4);
  }
  if (f.attack?.phase === 'windup') {
    ctx.fillStyle = kindled ? '#ff5a2a' : f.attack.type === 'heavy' ? '#ffba77' : '#efe0b3';
    ctx.fillRect(x - 2, y - 53, 4, 7);
    ctx.fillRect(x - 2, y - 44, 4, 2);
    if (kindled) {
      ctx.fillRect(x - 8, y - 53, 4, 7);
      ctx.fillRect(x - 8, y - 44, 4, 2);
      ctx.fillRect(x + 4, y - 53, 4, 7);
      ctx.fillRect(x + 4, y - 44, 4, 2);
    }
  }
  if (f.guardBreak > 0) drawPixelText(ctx, '!', x, y - 59, '#ffb18e', 14, 'center');
}

function drawEmberPips(ctx, f, x, time, env) {
  drawPixelText(ctx, env.t('EMBERS', '余烬'), x + 144, 9, '#c9a27a', 9, 'right');
  for (let n = 0; n < RULES.emberCap; n++) {
    const px = x + 149 + n * 11,
      lit = n < f.embers;
    ctx.fillStyle = lit ? '#e0672f' : '#3a2a22';
    ctx.fillRect(px + 2, 8, 4, 10);
    ctx.fillRect(px, 11, 8, 5);
    ctx.fillStyle = lit ? (Math.floor(time * 8 + n) % 3 ? '#ffd27a' : '#fff1c7') : '#1c1411';
    ctx.fillRect(px + 3, 10, 2, 7);
    ctx.fillRect(px + 2, 12, 4, 3);
  }
}

function actionLabel(f, env) {
  if (f.guardBreak > 0) return env.t('GUARD BROKEN', '防御破除');
  if (f.attack?.kindled) return env.t('KINDLED STRIKE', '燃刃一击');
  if (f.parry > 0) return env.t('PARRY READY', '可招架');
  if (isArmored(f)) return env.t('ARMORED SWING', '披甲挥击');
  if (f.attack?.phase === 'windup') return env.t('WINDUP', '攻击前摇');
  if (f.attack?.phase === 'active') return env.t('STRIKE', '挥击中');
  if (f.attack?.phase === 'recovery' || (!f.attack && f.actionLock > 0))
    return env.t('RECOVERY', '攻击收招');
  if (f.blocking) return env.t('GUARDING', '举盾防御');
  if (f.stamina < 12) return env.t('RECOVER STAMINA', '恢复体力');
  if (f.stamina < RULES.windedAt) return env.t('TIRED · SOFT SWINGS', '疲惫 · 挥击减弱');
  return env.t('READY', '准备');
}
function drawBars(ctx, f, i, env, champion, time) {
  const x = i === 0 ? 12 : 288;
  drawPixelText(
    ctx,
    i === 1 && env.mode !== 2
      ? env.t(champion.name.en, champion.name.zh)
      : env.t(`PLAYER ${i + 1}`, `玩家${i + 1}`),
    x,
    8,
    '#f0dfc0',
    11,
  );
  if (f.kindles) drawEmberPips(ctx, f, x, time, env);
  drawPixelText(ctx, `${env.t('HEALTH', '生命')} ${Math.ceil(f.health)}`, x, 22, '#e8d6b8', 10);
  drawPixelText(
    ctx,
    `${env.t('STAMINA', '体力')} ${Math.floor(f.stamina)}`,
    x + 180,
    22,
    '#c9b79c',
    10,
    'right',
  );
  ctx.fillStyle = '#2e221c';
  ctx.fillRect(x, 34, 180, 9);
  ctx.fillStyle = i === 0 ? '#ffc145' : '#e0672f';
  ctx.fillRect(x, 34, (180 * f.health) / f.maxHealth, 9);
  ctx.fillStyle = i === 0 ? '#fff1c7' : '#ffb08a';
  ctx.fillRect(x, 34, (180 * f.health) / f.maxHealth, 2);
  ctx.fillStyle = '#2e221c';
  ctx.fillRect(x, 47, 180, 5);
  ctx.fillStyle = f.guardBreak > 0 || f.stamina < RULES.windedAt ? '#d8412f' : '#b8a58c';
  ctx.fillRect(x, 47, (180 * f.stamina) / 100, 5);
  drawPixelText(ctx, actionLabel(f, env), x, 57, '#d8c4a8', 10);
}
function kindleHint(env) {
  return env.mode === 2
    ? env.t(
        'EMBER BANKED · HOLD GUARD + TAP HEAVY: KINDLED STRIKE CRUSHES GUARD',
        '余烬入刃 · 按住举盾再点重击：燃刃一击破防',
      )
    : env.t(
        'EMBER BANKED · HOLD GUARD (S) + TAP HEAVY (K): KINDLED STRIKE',
        '余烬入刃 · 按住举盾(S)再点重击(K)：燃刃一击',
      );
}
function drawHud(ctx, s, env) {
  ctx.fillStyle = '#120d0b';
  ctx.fillRect(0, 0, 480, 70);
  ctx.fillStyle = '#5c2418';
  ctx.fillRect(0, 69, 480, 1);
  s.fighters.forEach((f, i) => drawBars(ctx, f, i, env, s.champion, s.elapsed));
  drawPixelText(ctx, String(Math.ceil(s.remaining)), 240, 24, '#ffd27a', 20, 'center');
  drawPixelText(
    ctx,
    env.mode === 2 ? `${s.wins[0]} : ${s.wins[1]}` : `${s.stage}/${STAGE_COUNT}`,
    240,
    52,
    '#d8c4a8',
    11,
    'center',
  );
  if (env.mode !== 2) {
    const tags = [TIER_LABEL[s.champion.tier], ...stageTags(s.champion)]
      .map((tag) => env.t(tag.en, tag.zh))
      .join(' · ');
    drawPixelText(ctx, tags, 240, 74, '#e8c9a0', 10, 'center');
  }
  const teaching = s.hint > 0,
    snuffed = !teaching && s.notice > 0;
  ctx.fillStyle = teaching ? '#6e1f1af2' : snuffed ? '#2b211df2' : '#120d0be6';
  ctx.fillRect(0, 301, 480, 19);
  if (teaching || snuffed) {
    ctx.fillStyle = snuffed ? '#8f8780' : Math.floor(s.elapsed * 4) % 2 ? '#ffd27a' : '#ff8a3a';
    ctx.fillRect(0, 300, 480, 1);
  }
  drawPixelText(
    ctx,
    teaching
      ? kindleHint(env)
      : snuffed
        ? env.t(
            'EMBERS SNUFFED · BEING HIT, PARRIED OR BURNED PUTS THEM OUT',
            '余烬熄灭 · 被击中、被招架或被火烧都会熄灭',
          )
        : env.mode === 2
          ? env.t(
              'HOLD ATTACK · TAP GUARD TO PARRY · RELEASE TO RECOVER',
              '按住攻击 · 轻按举盾招架 · 松盾恢复体力',
            )
          : env.t(s.champion.lesson.en, s.champion.lesson.zh),
    240,
    305,
    teaching ? '#ffe9a8' : snuffed ? '#cfc4b8' : '#e0d2bc',
    10,
    'center',
  );
}
function drawBanner(ctx, s, env) {
  ctx.fillStyle = '#e0672f';
  ctx.fillRect(40, 123, 400, 65);
  ctx.fillStyle = '#150d0af4';
  ctx.fillRect(42, 125, 396, 61);
  drawPixelText(ctx, bannerText(s.banner, env), 240, 138, '#ffd27a', 16, 'center');
  drawPixelText(
    ctx,
    env.mode === 2 ? env.t('NEXT ROUND', '下一回合') : env.t('NEXT CHAMPION', '下一位冠军'),
    240,
    164,
    '#d8c4a8',
    10,
    'center',
  );
}

function drawMenu(ctx, s, env) {
  background(ctx, '#140e0c');
  drawMenuEmbers(ctx, s.elapsed);
  drawPixelText(
    ctx,
    env.t('EMBER KNIGHTS · CHOOSE A DUEL', '余烬骑士 · 选择决斗'),
    240,
    8,
    '#ffd27a',
    14,
    'center',
  );
  STAGES.forEach((stage, i) => {
    const n = i + 1,
      q = menuCell(n),
      open = n <= s.unlocked,
      chosen = n === s.menu.cursor;
    ctx.fillStyle = chosen ? '#ffd27a' : open ? '#5c3a2a' : '#2b211d';
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = open ? '#231814' : '#120d0b';
    ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, q.h - 4);
    ctx.fillStyle = open ? stage.accent : '#33251e';
    ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, 4);
    drawPixelText(
      ctx,
      String(n),
      q.x + q.w / 2,
      q.y + 9,
      open ? '#fff1c7' : '#5e4d42',
      14,
      'center',
    );
    if (n < s.unlocked)
      drawPixelText(ctx, env.t('CLEAR', '已通'), q.x + q.w / 2, q.y + 26, '#e8b85a', 9, 'center');
    else if (!open)
      drawPixelText(
        ctx,
        env.t('LOCKED', '未解锁'),
        q.x + q.w / 2,
        q.y + 26,
        '#5e4d42',
        9,
        'center',
      );
    else {
      // The saved record cannot say whether the last duel was won, so it is never called "next".
      const label = n === STAGE_COUNT ? env.t('FINAL', '最终战') : env.t('NEXT', '下一场');
      drawPixelText(ctx, label, q.x + q.w / 2, q.y + 26, '#ff8a3a', 9, 'center');
    }
  });
  const c = STAGES[s.menu.cursor - 1];
  ctx.fillStyle = '#0c0807';
  ctx.fillRect(0, 252, 480, 68);
  ctx.fillStyle = '#5c2418';
  ctx.fillRect(0, 252, 480, 1);
  const tier = TIER_LABEL[c.tier];
  drawPixelText(
    ctx,
    `${s.menu.cursor}. ${env.t(c.name.en, c.name.zh)} · ${env.t(tier.en, tier.zh)}`,
    12,
    256,
    '#ffd27a',
    12,
  );
  drawPixelText(ctx, env.t(c.lesson.en, c.lesson.zh), 240, 273, '#e0d2bc', 10, 'center');
  drawPixelText(
    ctx,
    env.t(
      'Parry to bank embers · hold guard + tap heavy: kindled strike',
      '招架积攒余烬 · 按住举盾再点重击：燃刃一击',
    ),
    240,
    287,
    '#ff9d5a',
    10,
    'center',
  );
  drawPixelText(
    ctx,
    env.t(
      'A D W S: pick · J / Space: start · or tap a duel',
      'A D W S 选择 · J / 空格 开始 · 或点按关卡',
    ),
    240,
    302,
    '#b8a58c',
    10,
    'center',
  );
}

const FLARE_ALPHA = ['00', '0c', '18', '26', '34', '44', '55'];

function drawHeat(ctx, fx, time) {
  const strength = Math.min(1, fx.flare / 0.3),
    level = Math.min(6, Math.ceil(strength * (3 + fx.heat)));
  ctx.fillStyle = `#ff7a2e${FLARE_ALPHA[level]}`;
  ctx.fillRect(0, 70, 480, 231);
  ctx.fillStyle = `#fff1c7${FLARE_ALPHA[Math.max(0, level - 2)]}`;
  ctx.fillRect(fx.x - 50, fx.y - 12, 100, 24);
  ctx.fillRect(fx.x - 12, fx.y - 50, 24, 100);
  ctx.fillRect(fx.x - 26, fx.y - 26, 52, 52);
  for (let n = 0; n < 7; n++) {
    const sway = Math.sin(time * 26 + n * 1.9) * 3,
      lift = (1 - strength) * 34;
    ctx.fillStyle = n % 2 ? '#ffb45a2e' : '#fff1c722';
    ctx.fillRect(Math.round(fx.x - 42 + n * 13 + sway), Math.round(fx.y - 58 - lift), 5, 96);
  }
}

export function drawScene(ctx, s, env) {
  if (s.menu) return drawMenu(ctx, s, env);
  const live = s.phase === 'playing';
  const quake = live && s.fx.shake > 0 ? Math.ceil(s.fx.shake * 12) : 0;
  ctx.save();
  if (quake)
    ctx.translate(
      Math.round(Math.sin(s.elapsed * 95) * quake),
      Math.round(Math.cos(s.elapsed * 71) * quake * 0.6),
    );
  drawArena(ctx, s.champion, s.elapsed);
  drawGrates(ctx, s.grates ?? [], s.elapsed);
  s.fighters.forEach((f, i) => drawFighter(ctx, f, i, s.elapsed));
  if (live && s.fx.flare > 0) drawHeat(ctx, s.fx, s.elapsed);
  for (const p of s.sparks) {
    const size = p.ember ? (p.life > 0.3 ? 3 : 2) : 3;
    ctx.fillStyle = p.ember
      ? p.life > 0.45
        ? '#fff1c7'
        : p.life > 0.2
          ? '#ff8a3a'
          : '#a8402a'
      : p.blocked
        ? '#efe6d8'
        : '#ff9a3c';
    ctx.fillRect(Math.round(p.x), Math.round(p.y), size, size);
  }
  ctx.restore();
  drawHud(ctx, s, env);
  if (s.roundPause > 0) drawBanner(ctx, s, env);
}
