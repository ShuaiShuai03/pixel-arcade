// Chamber, actor and HUD drawing. The HUD strips sit on the outer wall rows, never over the floor.
import { background, drawPixelText as text, pixelSprite } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT } from './dungeon-dash-levels.js';
import { drawMenu } from './dungeon-dash-menu.js';
import { WARNING_HALF_ARC, enemyBlade } from './dungeon-dash-foes.js';
import { exitOpen, playerBlade } from './dungeon-dash-rules.js';
import { weaponSegment } from './dungeon-dash-world.js';
import { CRACKED, drawBlasts, drawCrack, drawKegs } from './dungeon-dash-kegs.js';
import {
  PETRIFY,
  baitCount,
  freezable,
  isStatue,
  keyHint,
  keySpot,
  luredCount,
  stoneCount,
} from './dungeon-dash-key.js';
import { drawDarkness, drawDust, drawTorches, lightsFor } from './dungeon-dash-light.js';

const HERO = [
  '..1111..',
  '.122221.',
  '.123321.',
  '..2222..',
  '.444444.',
  '44544544',
  '..4444..',
  '..5..5..',
];
const GUARD = [
  '..1111..',
  '.122221.',
  '.123321.',
  '..2222..',
  '.444444.',
  '44544544',
  '..4444..',
  '.55..55.',
];
const ARCHER = [
  '..11....',
  '.1221...',
  '123321..',
  '.1221...',
  '..44.5..',
  '.44455..',
  '..4..5..',
  '.6.6....',
];
const WARDEN = [
  '1..11..1',
  '11222211',
  '.233332.',
  '.223322.',
  '14444441',
  '14444441',
  '..4..4..',
  '.55..55.',
];
const SPRITES = { guard: GUARD, archer: ARCHER, warden: WARDEN };
const PALETTES = [
  { floor: '#3a2c1f', seam: '#4b3a28', wall: '#6b5238', cap: '#a3835a', joint: '#4a3826' },
  { floor: '#2d2e33', seam: '#3c3e45', wall: '#575b64', cap: '#8f949e', joint: '#3d4048' },
  { floor: '#27332a', seam: '#34443a', wall: '#4b604d', cap: '#829a7c', joint: '#344536' },
  { floor: '#3a2320', seam: '#4c2f2a', wall: '#7a4636', cap: '#b57255', joint: '#562f25' },
  { floor: '#2a2338', seam: '#382f4b', wall: '#574a72', cap: '#8d7cab', joint: '#3c3251' },
];
const VOID = '#0a0706';
const PANEL = '#120c09';
const BRASS = '#6b4f2a';
const SHADOW = '#0a0705';
const RIM = '#55483a';
const GOLD = '#f6cf62';
const ENEMY_COLOR = { guard: '#9cb2a1', archer: '#cfad73', warden: '#bd8fbc' };
const ARMOR_COLOR = '#7fa6d6';
const STONE = '#6b7472';
const STONE_PALETTE = {
  1: '#525a58',
  2: STONE,
  3: '#343b39',
  4: STONE,
  5: '#868f8b',
  6: '#5f6765',
};
const WARNING = '#ff9a4a';
const BASE_HINT = {
  en: 'Space: sword · K: dodge · E: use · H: heal',
  zh: '空格挥剑 · K闪避 · E使用 · H喝药',
};

const paletteOf = (level) => PALETTES[Math.min(4, Math.floor((level - 1) / 4))];
function keyTask(s) {
  if (s.hasKey) return { en: 'Key secured', zh: '已取得钥匙' };
  return s.keyDown
    ? { en: 'Key set down', zh: '钥匙已放下' }
    : { en: 'Find the key', zh: '寻找钥匙' };
}
export function objective(s) {
  if (s.levers.some((l) => !l.on && l.opens !== 'spikes'))
    return { en: 'E: pull the lever to open the gate', zh: '按E拉动拉杆，打开闸门' };
  const needsClear = LEVELS[s.level - 1].needsClear;
  if (needsClear && s.enemies.length) {
    const key = keyTask(s);
    return {
      en: `Defeat ${s.enemies.length} ${s.enemies.length === 1 ? 'guardian' : 'guardians'} · ${key.en}`,
      zh: `击败${s.enemies.length}名守卫 · ${key.zh}`,
    };
  }
  if (s.keyDown)
    return {
      en: 'Walk onto the key to lift it, then reach the exit door',
      zh: '走到钥匙上把它拿起，然后前往出口',
    };
  if (!s.hasKey)
    return { en: 'Find the gold key, then reach the exit door', zh: '寻找金色钥匙，然后前往出口' };
  return { en: 'Key in hand — enter the glowing exit', zh: '已有钥匙，进入发光的出口' };
}
function bladeDraw(ctx, blade, color) {
  if (!blade) return;
  for (const [style, width] of [
    ['#1c1410', 6],
    [color, blade.r * 2],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(blade.ax, blade.ay);
    ctx.lineTo(blade.bx, blade.by);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff2c8';
  ctx.fillRect(blade.bx - 1, blade.by - 1, 2, 2);
}
function drawTiles(ctx, s) {
  const tone = paletteOf(s.level);
  background(ctx, VOID);
  for (let y = 0; y < 14; y++)
    for (let x = 0; x < 22; x++) {
      const px = 20 + x * 20,
        py = 30 + y * 20,
        tile = s.tiles[y][x];
      ctx.fillStyle = tile ? (tile === 2 ? '#2b2622' : tone.wall) : tone.floor;
      ctx.fillRect(px, py, 20, 20);
      if (!tile) {
        ctx.fillStyle = tone.seam;
        ctx.fillRect(px + 2, py + 17, 16, 1);
        if ((x * 7 + y * 13) % 5 === 0) ctx.fillRect(px + 5 + ((x * 3) % 8), py + 6, 2, 2);
        if ((x * 11 + y * 5) % 7 === 0) ctx.fillRect(px + 1, py + 2, 1, 9);
        continue;
      }
      ctx.fillStyle = tile === 2 ? '#b6a16e' : tone.cap;
      ctx.fillRect(px, py, 20, 3);
      ctx.fillStyle = SHADOW;
      ctx.fillRect(px, py + 18, 20, 2);
      ctx.fillRect(px + 18, py + 3, 2, 15);
      if (tile === 2) {
        ctx.fillStyle =
          s.gates.find((g) => g.cx === x && g.cy === y).id === 'D' ? '#a5b4af' : '#d59756';
        for (let k = 3; k < 18; k += 5) ctx.fillRect(px + k, py + 3, 2, 15);
      } else {
        ctx.fillStyle = tone.joint;
        ctx.fillRect(px + 1, py + 10, 17, 1);
        ctx.fillRect(px + 9, py + 3, 1, 7);
        ctx.fillRect(px + 4, py + 11, 1, 7);
        ctx.fillRect(px + 14, py + 11, 1, 7);
        if (tile === CRACKED) drawCrack(ctx, px, py);
      }
    }
}
function drawWallRims(ctx, s) {
  ctx.fillStyle = RIM;
  for (let y = 0; y < 14; y++)
    for (let x = 0; x < 22; x++)
      if (s.tiles[y][x] && s.tiles[y + 1]?.[x] === 0)
        ctx.fillRect(20 + x * 20, 30 + y * 20 + 18, 20, 1);
      else if (s.tiles[y][x] && s.tiles[y - 1]?.[x] === 0)
        ctx.fillRect(20 + x * 20, 30 + y * 20, 20, 1);
}
function drawSpike(ctx, h) {
  ctx.fillStyle = h.disabled ? '#3d342a' : '#17100c';
  ctx.fillRect(h.x - 9, h.y - 9, 18, 18);
  if (h.state === 'active') {
    ctx.fillStyle = '#f3e2c2';
    for (const n of [-1, 0, 1]) {
      ctx.fillRect(h.x + n * 5 - 1, h.y - 8, 2, 16);
      ctx.fillRect(h.x + n * 5 - 2, h.y - 3, 4, 6);
    }
  } else if (h.state === 'warning') {
    ctx.fillStyle = WARNING;
    ctx.fillRect(h.x - 9, h.y - 9, 18, 2);
    ctx.fillRect(h.x - 9, h.y + 7, 18, 2);
    ctx.fillRect(h.x - 1, h.y - 4, 2, 6);
    ctx.fillRect(h.x - 1, h.y + 4, 2, 2);
  } else {
    ctx.fillStyle = h.disabled ? '#4a3f33' : '#5a4a38';
    ctx.fillRect(h.x - 9, h.y - 9, 18, 1);
    ctx.fillRect(h.x - 9, h.y + 8, 18, 1);
    ctx.fillStyle = '#7a6a55';
    for (const n of [-1, 0, 1]) ctx.fillRect(h.x + n * 5 - 1, h.y - 2, 2, 4);
  }
}
const flask = (ctx, x, y) => {
  ctx.fillStyle = '#d5e5cd';
  ctx.fillRect(x - 2, y - 6, 4, 4);
  ctx.fillStyle = '#d9786e';
  ctx.fillRect(x - 4, y - 2, 8, 7);
  ctx.fillStyle = '#f8c9a4';
  ctx.fillRect(x - 2, y - 1, 2, 4);
};
function keyShape(ctx, x, y, color, eye) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 6, y - 4, 7, 7);
  ctx.fillRect(x, y - 1, 8, 3);
  ctx.fillRect(x + 5, y + 1, 3, 3);
  ctx.fillStyle = eye;
  ctx.fillRect(x - 4, y - 2, 3, 3);
}
function drawFloorKey(ctx, s) {
  const { x, y } = s.key,
    beat = Math.floor(s.time * (s.keyDown ? 6 : 3)) % 6;
  if (s.keyDown) {
    ctx.fillStyle = SHADOW;
    ctx.fillRect(x - 7, y + 4, 16, 2);
  }
  keyShape(ctx, Math.round(x), Math.round(y), GOLD, '#4c4124');
  ctx.fillStyle = '#fffbe0';
  if (beat < 3) {
    const gx = Math.round(x) - 5 + beat * 5,
      gy = Math.round(y) - 4 + (beat === 1 ? 2 : 0);
    ctx.fillRect(gx, gy - 2, 1, 5);
    ctx.fillRect(gx - 2, gy, 5, 1);
  }
  if (s.keyDown && !s.keyArmed) {
    ctx.fillStyle = '#c9a85a';
    for (const [dx, dy] of [
      [-10, -8],
      [9, -8],
      [-10, 7],
      [9, 7],
    ])
      ctx.fillRect(Math.round(x) + dx, Math.round(y) + dy, 2, 2);
  }
}
function drawExit(ctx, s, ready) {
  const { x, y } = s.exit;
  ctx.fillStyle = ready ? '#f0d890' : '#6b5a44';
  ctx.fillRect(x - 9, y - 10, 18, 20);
  ctx.fillStyle = '#120b08';
  ctx.fillRect(x - 6, y - 7, 12, 17);
  if (ready) {
    ctx.fillStyle = Math.floor(s.time * 4) % 2 ? '#ffe9a8' : '#ffd277';
    ctx.fillRect(x - 4, y - 5, 8, 15);
    ctx.fillStyle = '#fff7d6';
    ctx.fillRect(x - 1, y - 3, 2, 11);
  } else {
    ctx.fillStyle = '#c9a85a';
    ctx.fillRect(x - 2, y - 1, 4, 5);
  }
}
function drawProps(ctx, s, ready) {
  s.hazards.forEach((h) => drawSpike(ctx, h));
  drawExit(ctx, s, ready);
  for (const p of s.treasures) {
    ctx.fillStyle = '#ac7742';
    ctx.fillRect(p.x - 5, p.y - 4, 10, 8);
    ctx.fillStyle = '#ffe2a0';
    ctx.fillRect(p.x - 2, p.y - 3, 4, 6);
  }
  s.potions.forEach((p) => flask(ctx, p.x, p.y));
  for (const c of s.chests) {
    ctx.fillStyle = c.opened ? '#4a3a2a' : '#ac864d';
    ctx.fillRect(c.x - 7, c.y - 6, 14, 12);
    ctx.fillStyle = c.opened ? '#8a7a5c' : '#ecd096';
    ctx.fillRect(c.x - 5, c.y - 1, 10, 2);
    ctx.fillRect(c.x - 1, c.y - 4, 2, 8);
  }
  for (const r of s.shrines) {
    ctx.fillStyle = r.used ? '#3f4a48' : '#6ea9aa';
    ctx.fillRect(r.x - 7, r.y - 7, 14, 14);
    ctx.fillStyle = r.used ? '#6f7a76' : '#d4efe0';
    ctx.fillRect(r.x - 1, r.y - 4, 2, 8);
    ctx.fillRect(r.x - 4, r.y - 1, 8, 2);
  }
  for (const p of s.levers) {
    ctx.fillStyle = p.opens === 'spikes' ? '#7a4a44' : p.opens === 'd' ? '#8a6a45' : '#67747a';
    ctx.fillRect(p.x - 7, p.y - 5, 14, 10);
    ctx.fillStyle = p.on ? '#9ec99d' : '#edbb73';
    ctx.fillRect(p.x + (p.on ? 1 : -5), p.y - 6, 4, 8);
  }
  if (!s.hasKey) drawFloorKey(ctx, s);
  for (const p of s.projectiles) {
    const speed = Math.hypot(p.vx, p.vy) || 1;
    ctx.strokeStyle = '#deb57b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - (p.vx / speed) * 8, p.y - (p.vy / speed) * 8);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = '#fff0c8';
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
}
function drawWarning(ctx, e) {
  const a = Math.atan2(e.aim.y, e.aim.x),
    range = e.type === 'warden' ? 54 : e.type === 'archer' ? 145 : 35;
  ctx.strokeStyle = WARNING;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (e.type === 'archer') {
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x + Math.cos(a) * range, e.y + Math.sin(a) * range);
  } else if (e.type === 'warden') ctx.arc(e.x, e.y, range, 0, Math.PI * 2);
  else ctx.arc(e.x, e.y, range, a - WARNING_HALF_ARC, a + WARNING_HALF_ARC);
  ctx.stroke();
  text(ctx, '!', e.x, e.y - 23, '#ffdda0', 13, 'center');
}
function drawPetrifying(ctx, s, e, index) {
  const done = 1 - s.petrify / PETRIFY,
    rows = Math.max(1, Math.ceil(done * 8)),
    sprite = SPRITES[e.type].map((row, n) => (n >= 8 - rows ? row : '........'));
  pixelSprite(ctx, sprite, e.x - 8, e.y - 8, 2, STONE_PALETTE);
  ctx.fillStyle = '#eef6ff';
  for (let n = 0; n < 3; n++) {
    const roll = Math.floor(s.time * 24) * 7 + n * 13 + index * 5;
    ctx.fillRect(e.x - 10 + ((roll * 37) % 20), e.y - 10 + ((roll * 53) % 20), 2, 1);
    ctx.fillRect(e.x - 10 + ((roll * 37) % 20), e.y - 11 + ((roll * 53) % 20), 1, 3);
  }
}
function drawGuardMark(ctx, s, e) {
  const dx = s.key.x - e.x,
    dy = s.key.y - e.y,
    span = Math.hypot(dx, dy) || 1,
    crawl = (s.time * 14) % 7;
  ctx.fillStyle = '#b8964a';
  for (let d = 12 + crawl; d < span - 8; d += 7)
    ctx.fillRect(Math.round(e.x + (dx / span) * d), Math.round(e.y + (dy / span) * d), 2, 2);
  ctx.fillStyle = PANEL;
  ctx.fillRect(e.x - 7, e.y - 26, 14, 9);
  keyShape(ctx, e.x - 1, e.y - 22, GOLD, PANEL);
}
function drawEnemy(ctx, s, e, index) {
  if (e.state === 'windup') drawWarning(ctx, e);
  const asleep = e.state === 'sleep',
    stone = asleep && isStatue(e),
    color = e.hit > 0 ? '#fff0c9' : stone ? STONE : e.armor ? ARMOR_COLOR : ENEMY_COLOR[e.type];
  ctx.fillStyle = SHADOW;
  ctx.fillRect(e.x - 8, e.y + 5, 16, 4);
  if (stone) {
    ctx.fillStyle = '#4d5553';
    ctx.fillRect(e.x - 9, e.y + 6, 18, 3);
  }
  pixelSprite(
    ctx,
    SPRITES[e.type],
    e.x - 8,
    e.y - 8,
    2,
    stone && e.hit === 0
      ? STONE_PALETTE
      : {
          1: '#74858b',
          2: color,
          3: isStatue(e) ? '#ff5a36' : '#20323a',
          4: color,
          5: '#acbab1',
          6: '#a99a72',
        },
  );
  if (stone) {
    ctx.fillStyle = '#3b4341';
    ctx.fillRect(e.x - 3, e.y - 1, 1, 5);
    ctx.fillRect(e.x - 2, e.y + 3, 2, 1);
    ctx.fillRect(e.x + 3, e.y + 1, 1, 4);
  } else if (s.keyDown && freezable(e)) drawPetrifying(ctx, s, e, index);
  if (asleep && !stone) text(ctx, 'z', e.x + 6, e.y - 20, '#d6c9a8', 11);
  if (e.guarding) drawGuardMark(ctx, s, e);
  for (let n = 0; n < e.hp; n++) {
    ctx.fillStyle = '#ef8f6c';
    ctx.fillRect(e.x - e.hp * 2 + n * 4, e.y - 13, 3, 2);
  }
  bladeDraw(ctx, enemyBlade(s, e), '#f1ab73');
}
function drawPlayer(ctx, s) {
  const { player } = s;
  if (s.dash > 0) {
    ctx.fillStyle = '#5f9a96';
    ctx.fillRect(player.x - 5 - s.dashDir.x * 9, player.y - 5 - s.dashDir.y * 9, 10, 10);
  }
  ctx.fillStyle = SHADOW;
  ctx.fillRect(player.x - 8, player.y + 5, 16, 4);
  const rows = [...HERO];
  if (Math.hypot(player.vx, player.vy) > 10)
    rows[7] = Math.floor(s.time * 10) % 2 ? '...5.5..' : '..5.5...';
  pixelSprite(ctx, rows, player.x - 8, player.y - 8, 2, {
    1: '#d5b77e',
    2: '#efd09b',
    3: '#233b44',
    4: s.invulnerable > 0 && Math.floor(s.invulnerable * 16) % 2 === 0 ? '#edc6a7' : '#7fd0c8',
    5: '#c4d4c0',
  });
  if (s.hasKey) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(player.x + 5, player.y - 1, 3, 3);
    ctx.fillRect(player.x + 8, player.y, 3, 1);
  }
  bladeDraw(ctx, playerBlade(s), '#fff0b5');
  if (s.swing && s.swing.elapsed < 0.07)
    bladeDraw(ctx, weaponSegment(s, player, s.swing.angle - 1.05, 25), '#9c8f76');
}
function drawKeyPrompt(ctx, s) {
  if (s.phase !== 'playing' || !s.hasKey || keySpot(s) !== 'ok') return;
  if (!s.enemies.some(freezable) && !baitCount(s)) return;
  const { x, y } = s.player,
    lift = Math.floor(s.time * 4) % 2;
  ctx.fillStyle = PANEL;
  ctx.fillRect(x - 7, y - 27 - lift, 14, 13);
  ctx.fillStyle = GOLD;
  ctx.fillRect(x - 7, y - 27 - lift, 14, 1);
  ctx.fillRect(x - 7, y - 15 - lift, 14, 1);
  text(ctx, 'Q', x, y - 25 - lift, GOLD, 10, 'center');
}
function keyChip(s, env) {
  const spot = keySpot(s),
    stone = stoneCount(s);
  if (spot === 'none')
    return { color: '#5f5140', label: env.t('NO KEY', '未得钥匙'), tone: '#8f7d5f' };
  if (spot === 'resting') {
    const lured = luredCount(s);
    return {
      color: GOLD,
      label: lured
        ? env.t(`BAIT ${lured}`, `诱敌${lured}`)
        : stone
          ? env.t(`STONE ${stone}`, `石化${stone}`)
          : env.t('SET DOWN', '已放下'),
      tone: lured ? '#f0b35c' : stone ? '#b9c4c0' : '#e6d3a8',
      floor: true,
      pips: lured ? stone : 0,
    };
  }
  return spot === 'ok'
    ? { color: GOLD, label: env.t('Q: SET', 'Q放下'), tone: '#f2dc9c' }
    : { color: '#a08a4c', label: env.t('NOT HERE', '此处不可'), tone: '#d98e6c' };
}
function drawHud(ctx, s, env) {
  const spec = LEVELS[s.level - 1];
  ctx.fillStyle = PANEL;
  ctx.fillRect(0, 0, 480, 30);
  ctx.fillRect(16, 292, 448, 28);
  ctx.fillStyle = BRASS;
  ctx.fillRect(0, 29, 480, 1);
  ctx.fillRect(16, 292, 448, 1);
  text(ctx, `${s.level}/${LEVEL_COUNT} ${env.t(spec.name.en, spec.name.zh)}`, 18, 8, '#e6d3a8', 10);
  text(ctx, `${s.health} ♥`, 257, 7, '#f08a70', 13, 'center');
  text(ctx, env.t('STAMINA', '体力'), env.lang === 'zh' ? 198 : 170, 19, '#c9b68c', 10);
  ctx.fillStyle = '#3a2d22';
  ctx.fillRect(224, 24, 66, 3);
  ctx.fillStyle = s.stamina < 18 ? '#d4664a' : '#d9b45a';
  ctx.fillRect(224, 24, s.stamina * 0.66, 3);
  flask(ctx, 350, 14);
  text(ctx, `${s.flasks}/3`, 362, 8, '#ead5aa', 12);
  const chip = keyChip(s, env);
  keyShape(ctx, 402, 14, chip.color, PANEL);
  if (chip.floor) {
    ctx.fillStyle = '#8a7a5a';
    ctx.fillRect(395, 19, 17, 1);
  }
  text(ctx, chip.label, 416, 9, chip.tone, 10);
  for (let n = 0; n < (chip.pips ?? 0); n++) {
    ctx.fillStyle = STONE;
    ctx.fillRect(417 + n * 6, 22, 4, 4);
  }
  const task = objective(s);
  text(ctx, env.t(task.en, task.zh), 240, 295, '#e0cfa0', 10, 'center');
  const idle = keyHint(s) ?? BASE_HINT,
    hint = s.toast.time > 0 ? env.t(s.toast.en, s.toast.zh) : env.t(idle.en, idle.zh);
  text(ctx, hint, 240, 308, '#b3a07a', 10, 'center');
}
const SPREAD = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
function drawParticles(ctx, s) {
  drawBlasts(ctx, s.particles);
  for (const p of s.particles) {
    if (p.kind === 'blast' || p.kind === 'rubble') continue;
    if (p.kind === 'dust') {
      const age = 0.4 - p.life;
      ctx.fillStyle = age < 0.2 ? '#aab3af' : '#6f7774';
      for (const [dx, dy] of SPREAD) {
        ctx.fillRect(p.x + dx * (6 + age * 26) - 1, p.y + dy * (4 + age * 14) - age * 20, 3, 3);
        ctx.fillRect(p.x + (dx - dy) * (3 + age * 16), p.y + (dx + dy) * (3 + age * 12) - 6, 2, 2);
      }
      continue;
    }
    if (p.kind === 'glint') {
      const age = 0.4 - p.life;
      ctx.fillStyle = age < 0.2 ? '#fffbe0' : GOLD;
      for (const [dx, dy] of SPREAD)
        ctx.fillRect(p.x + dx * (4 + age * 40), p.y + dy * (4 + age * 40), 2, 2);
      continue;
    }
    ctx.fillStyle = p.kind === 'hurt' ? '#ff8a70' : '#ffe2a0';
    const d = (0.25 - p.life) * 25;
    for (const [dx, dy] of SPREAD) ctx.fillRect(p.x + dx * d, p.y + dy * d, 2, 2);
  }
}
export function drawDungeon(ctx, s, env, menu) {
  if (menu) return drawMenu(ctx, menu, env);
  const ready = exitOpen(s),
    lights = lightsFor(s, ready);
  ctx.save();
  if (s.shake > 0 && s.phase === 'playing') {
    const k = s.shake * 8;
    ctx.translate(Math.round(Math.sin(s.time * 93) * k), Math.round(Math.cos(s.time * 71) * k));
  }
  drawTiles(ctx, s);
  drawDarkness(ctx, lights);
  drawWallRims(ctx, s);
  drawTorches(ctx, s);
  drawProps(ctx, s, ready);
  drawKegs(ctx, s);
  s.enemies.forEach((e, index) => drawEnemy(ctx, s, e, index));
  drawPlayer(ctx, s);
  drawParticles(ctx, s);
  drawDust(ctx, s, lights);
  drawKeyPrompt(ctx, s);
  ctx.restore();
  drawHud(ctx, s, env);
}
