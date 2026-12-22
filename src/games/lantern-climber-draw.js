import { clamp, drawPixelText as text, pixelSprite } from '../shared/utils.js';
import { CHAIN_WINDOW, SECTIONS, medalFor, stepHint } from './lantern-climber-layout.js';
import {
  HANG_FLOOR,
  HANG_REASONS,
  HUNG_GLOW,
  HUNG_REACH,
  anchorOf,
  hungHere,
} from './lantern-climber-hang.js';
import {
  drawFlash,
  drawGloom,
  drawRain,
  drawSky,
  drawSparks,
  noise,
  stormAt,
  warmPool,
} from './lantern-climber-storm.js';
const PACE_COLORS = { gold: '#f2d16b', silver: '#d0d6dc', bronze: '#d89c6c' };
const INK = '#070b12',
  AMBER = '#ffd98a',
  ALERT = '#ff9a7a',
  IRON = '#2c3646';
const LAMP_POOL = [
  [1, '#f0b45a10'],
  [0.76, '#f0b45a14'],
  [0.5, '#f4c06a1a'],
  [0.24, '#ffd98a26'],
];
const HUNG_POOL = [
  [1, '#f0b45a14'],
  [0.6, '#f4c06a20'],
  [0.3, '#ffd98a2c'],
];
const FIRE_POOL = [
  [1, '#e8873a10'],
  [0.55, '#f0a04a1c'],
];
const nearest = (x, y, l) => Math.hypot(x - clamp(x, l.x, l.x + l.w), y - clamp(y, l.y, l.y + l.h));
export const hungLamp = (s) => {
  const l = s.hung ? s.ledges[s.hung.ledge] : null;
  return l ? { x: s.hung.x, y: l.y - 22, r: HUNG_GLOW + s.hung.fuel * HUNG_REACH } : null;
};
export function revealed(s, l) {
  const x = s.player.x + s.player.w / 2,
    y = s.player.y + 10;
  if (l.lit || nearest(x, y, l) <= 60 + s.light * 0.7) return true;
  const hung = hungLamp(s);
  return Boolean(hung && nearest(hung.x, hung.y, l) <= hung.r);
}
function drawRails(ctx, s, lamp) {
  for (const r of s.rails) {
    const y = r.y - s.camera;
    ctx.fillStyle = '#4e5a6a';
    ctx.fillRect(r.x - 2, y, 4, r.h);
    ctx.fillStyle = '#28323f';
    ctx.fillRect(r.x + 1, y, 1, r.h);
    for (let h = 0; h < r.h; h += 15) {
      const warm = lamp && Math.hypot(r.x - lamp.x, y + h - lamp.y) <= lamp.r;
      ctx.fillStyle = warm ? '#f0d49a' : '#a9b8c6';
      ctx.fillRect(r.x - 10, y + h, 20, 3);
      ctx.fillStyle = '#3c4656';
      ctx.fillRect(r.x - 8, y + h + 3, 2, 3);
      ctx.fillRect(r.x + 6, y + h + 3, 2, 3);
    }
    text(ctx, '↕', r.x, y - 14, '#cfe0ee', 14, 'center');
  }
}
function drawFlame(ctx, s, bx, y, lean, big) {
  const flick = Math.floor(s.time * 8) % 2;
  if (big) {
    ctx.fillStyle = '#e8873a';
    ctx.fillRect(bx - 5, y - 21, 10, 6);
    ctx.fillStyle = '#f4b860';
    ctx.fillRect(bx - 3 + lean, y - 25, 6, 6);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(bx - 1 + lean, y - 27 - flick, 2, 7);
    return;
  }
  ctx.fillStyle = IRON;
  ctx.fillRect(bx - 4, y - 21, 8, 2);
  ctx.fillStyle = '#e8b45a';
  ctx.fillRect(bx - 3, y - 19, 6, 9);
  ctx.fillStyle = '#fff0b8';
  ctx.fillRect(bx - 1, y - 17 - flick, 2, 6);
}
function drawLedges(ctx, s, storm, section) {
  const lean = Math.round(storm.wind * 5),
    flashed = storm.power > 0.5;
  for (const l of s.ledges) {
    const y = l.y - s.camera;
    if (y < 40 || y > 326) continue;
    const visible = revealed(s, l),
      bx = l.x + l.w / 2;
    if (l.moving) {
      ctx.strokeStyle = '#3d5262';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(l.home - 35, y - 12);
      ctx.lineTo(l.home + l.w + 35, y - 12);
      ctx.stroke();
      ctx.fillStyle = '#6f8f9c';
      ctx.fillRect(l.x + 5, y - 12, 2, 12);
      ctx.fillRect(l.x + l.w - 7, y - 12, 2, 12);
    }
    ctx.fillStyle = visible ? section.stone : '#1d2838';
    ctx.fillRect(l.x, y, l.w, l.h);
    ctx.fillStyle = visible ? '#f0d49a' : flashed ? '#9fb2d0' : '#40536a';
    ctx.fillRect(l.x, y, l.w, 2);
    ctx.fillStyle = '#121a26';
    ctx.fillRect(l.x + 3, y + 5, l.w - 6, 3);
    ctx.fillStyle = visible ? '#3d4452' : '#263142';
    for (let x = l.x + 13; x < l.x + l.w - 2; x += 22) ctx.fillRect(x, y + 3, 2, 4);
    ctx.fillStyle = visible ? '#7d8a66' : '#2c3d42';
    for (let x = l.x + 7; x + 5 <= l.x + l.w; x += 17) ctx.fillRect(x, y + 2, 5, 2);
    ctx.fillStyle = '#c4d6ea';
    for (let n = 0; n < 3; n++) {
      const beat = Math.floor(s.time * 9 + n * 3 + l.id);
      if (beat % 4 === 0)
        ctx.fillRect(Math.round(l.x + 2 + noise(l.id * 5 + n + beat) * (l.w - 4)), y - 2, 1, 2);
    }
    if (l.shrine) {
      ctx.fillStyle = '#3e4654';
      ctx.fillRect(bx - 7, y - 13, 14, 13);
      ctx.fillStyle = '#9aa2ae';
      ctx.fillRect(bx - 9, y - 15, 18, 3);
      ctx.fillStyle = '#7f9a8c';
      ctx.fillRect(l.x + 3, y - 4, 4, 4);
      drawFlame(ctx, s, bx, y, lean, true);
      drawSparks(ctx, s.time, bx, y - 27, 3, storm.wind);
      if (visible) text(ctx, 'X', bx, y - 42, AMBER, 12, 'center');
    } else {
      ctx.fillStyle = '#34445a';
      ctx.fillRect(bx - 3, y - 10, 6, 10);
      if (l.lit) drawFlame(ctx, s, bx, y, lean, false);
    }
    if (l.beacon) {
      if (l.lit) {
        ctx.fillStyle = '#f0a04a1c';
        ctx.fillRect(bx - 4, 59, 8, Math.max(0, y - 86));
        ctx.fillStyle = '#ffd98a40';
        ctx.fillRect(bx - 1, 59, 2, Math.max(0, y - 86));
      }
      text(ctx, String(l.id / 6), l.x + l.w - 11, y - 16, '#e9d3a0', 12, 'center');
    }
  }
}
function drawHung(ctx, s, env, storm) {
  const hung = s.hung,
    l = s.ledges[hung.ledge],
    y = l.y - s.camera,
    x = Math.round(hung.x);
  if (y < 40 || y > 360) return;
  const sway = Math.round(Math.sin(s.time * 2.6) * 2 + storm.wind * 6),
    flick = Math.floor(s.time * 8) % 2,
    bob = Math.floor(s.time * 3) % 2,
    lx = x + 5 + sway,
    ly = y - 28;
  ctx.fillStyle = IRON;
  ctx.fillRect(x - 1, y - 36, 2, 36);
  ctx.fillRect(x - 1, y - 36, 10, 2);
  ctx.fillRect(x + 7, y - 36, 2, 4);
  ctx.fillStyle = '#8c97a6';
  ctx.fillRect(x + 7 + Math.round(sway / 2), y - 32, 1, 4);
  ctx.fillStyle = IRON;
  ctx.fillRect(lx - 1, ly, 8, 2);
  ctx.fillRect(lx - 1, ly + 10, 8, 2);
  ctx.fillStyle = '#e8b45a';
  ctx.fillRect(lx, ly + 2, 6, 8);
  ctx.fillStyle = '#fff0b8';
  ctx.fillRect(lx + 2, ly + 3 + flick, 2, 6);
  drawSparks(ctx, s.time, lx + 3, ly, 2, storm.wind);
  if (hungHere(s) !== hung) return;
  ctx.fillStyle = AMBER;
  ctx.fillRect(x - 4, y - 48 - bob, 9, 2);
  ctx.fillRect(x - 2, y - 46 - bob, 5, 2);
  ctx.fillRect(x, y - 44 - bob, 1, 2);
  text(ctx, env.t('CHECKPOINT', '重生点'), clamp(x, 60, 420), y - 62, AMBER, 12, 'center');
}
function drawEmbers(ctx, s) {
  for (const e of s.embers) {
    const y = e.y - s.camera;
    if (e.taken || y < 52 || y > 300) continue;
    const bob = Math.round(Math.sin(s.time * 4 + e.id) * 2),
      flick = Math.floor(s.time * 10 + e.id) % 2;
    ctx.fillStyle = '#f0a04a22';
    ctx.fillRect(e.x - 9, y - 9 + bob, 18, 18);
    ctx.fillStyle = '#e8873a';
    ctx.fillRect(e.x - 4, y - 2 + bob, 8, 5);
    ctx.fillRect(e.x - 2, y - 5 + bob, 4, 10);
    ctx.fillStyle = AMBER;
    ctx.fillRect(e.x - 1, y - 6 - flick + bob, 2, 7);
    drawSparks(ctx, s.time + e.id, e.x, y - 8 + bob, 2, 0);
  }
}
const CLIMBER_GRIP = [
  '..hhhhh',
  '..hsssh',
  '..ss.ss',
  'a.ccc.a',
  'a.ccc.a',
  '..ccc..',
  '..ccc..',
  '..bbb..',
  '..b.b..',
  '..b.b..',
  'kk...kk',
];
const CLIMBER_WALK = [
  '..hhh..',
  '.hhhhh.',
  '..sss..',
  '..s.s..',
  '..ccc..',
  '.accca.',
  '.acccl.',
  '..bbb..',
  '..b.b..',
  '.kb.bk.',
  'kk...kk',
];
function popup(s, env) {
  const f = s.feedback;
  if (!f || f.life <= 0) return null;
  if (f.type === 'ember') return [env.t('LAMP +20', '灯油+20'), '#f0a04a'];
  if (f.type === 'lantern') return [`+${100 * f.chain}`, '#fff0b8'];
  if (f.type === 'relight') return [env.t('LAMP FULL', '灯油已满'), AMBER];
  if (f.type === 'hang' && s.hung) {
    const oil = Math.round(s.hung.fuel);
    return [env.t(`LAMP HUNG · OIL -${oil}`, `已挂灯 · 灯油-${oil}`), AMBER];
  }
  return null;
}
function drawClimber(ctx, s, env, guttering) {
  const p = s.player,
    py = p.y - s.camera,
    grip = p.grip !== null,
    cx = p.x + p.w / 2;
  ctx.fillStyle = '#00000066';
  ctx.fillRect(p.x - 2, py + p.h - 2, p.w + 4, 3);
  pixelSprite(ctx, grip ? CLIMBER_GRIP : CLIMBER_WALK, Math.round(p.x), Math.round(py), 2, {
    h: '#c0a275',
    s: '#edd3ab',
    a: '#e0c69c',
    c: grip ? '#e0c69c' : '#b5523a',
    b: '#4a566c',
    k: '#141c28',
    l: '#ffe9a8',
  });
  ctx.fillStyle = IRON;
  ctx.fillRect(p.x + p.w - 1, py + 9, 6, 1);
  ctx.fillStyle = guttering ? '#8a5f26' : '#e8b45a';
  ctx.fillRect(p.x + p.w, py + 10, 4, 7);
  ctx.fillStyle = guttering ? '#c98a4a' : '#fff0b8';
  ctx.fillRect(p.x + p.w + 1, py + 11, 2, 4);
  if (grip) {
    ctx.strokeStyle = '#cfe0ee';
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x - 2, py - 2, p.w + 4, p.h + 4);
  }
  if (s.chain > 1 && s.chainTimer > 0) {
    text(ctx, `×${s.chain}`, cx, py - 26, AMBER, 12, 'center');
    ctx.fillStyle = AMBER;
    ctx.fillRect(cx - 10, py - 12, Math.round((20 * s.chainTimer) / CHAIN_WINDOW), 2);
  }
  const note = popup(s, env);
  if (note) text(ctx, note[0], clamp(cx, 76, 404), py - 40, note[1], 12, 'center');
}
function drawReturn(ctx, s) {
  const l = s.ledges[anchorOf(s)],
    hung = hungHere(s),
    x = Math.round(hung ? clamp(hung.x - 7, l.x, l.x + l.w - 14) : l.x + l.w / 2 - 7),
    y = l.y - s.camera - 22;
  if (y < 44 || y > 300 || Math.floor(s.time * 10) % 2) return;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 2, y - 2, 18, 26);
}
function hookBadge(s, env, view) {
  if (s.hung) {
    const oil = Math.ceil(s.hung.fuel);
    return [env.t(`HUNG ${oil}`, `已挂 ${oil}`), AMBER, null];
  }
  if (!s.hookReady) return [env.t('HOOK ×0', '挂钩×0'), '#6a7686', '#56606e'];
  if (view.block === null)
    return [env.t('C: HANG', 'C：挂灯'), Math.floor(s.time * 4) % 2 ? AMBER : '#fff0b8', AMBER];
  return [env.t('HOOK ×1', '挂钩×1'), '#9fb4cc', '#e8b45a'];
}
function statusLine(s, env, view) {
  const refused =
    s.feedback?.type === 'refuse' && s.feedback.life > 0 ? HANG_REASONS[s.feedback.reason] : null;
  if (s.respawn > 0) {
    const out = s.lastCause === 'light',
      home = hungHere(s);
    return [
      env.t(
        `${out ? 'LAMP OUT' : 'FELL'} · BACK TO ${home ? 'YOUR HUNG LANTERN' : 'THE LAST BRAZIER'}`,
        `${out ? '灯灭' : '坠落'} · 返回${home ? '你的挂灯处' : '上一座火盆'}`,
      ),
      ALERT,
    ];
  }
  if (s.phase === 'lost')
    return [
      env.t(
        s.lastCause === 'light'
          ? 'THE LAMP IS OUT · THE WATCH ENDS'
          : 'A LAST FALL · THE WATCH ENDS',
        s.lastCause === 'light' ? '灯灭了 · 守灯之旅结束' : '最后一次坠落 · 守灯之旅结束',
      ),
      ALERT,
    ];
  if (s.phase === 'won')
    return [
      env.t(
        `THREE BEACONS LIT${s.medal ? ` · ${s.medal.name.en.toUpperCase()}` : ''}`,
        `三座信标已点亮${s.medal ? ` · ${s.medal.name.zh}` : ''}`,
      ),
      AMBER,
    ];
  if (refused) return [env.t(refused.en, refused.zh), ALERT];
  if (s.player.grip !== null)
    return [env.t('GRIP · ↑/↓ CLIMB · SPACE JUMP', '抓握中 · 上下攀爬 · SPACE蹬跳'), '#d2d4bf'];
  if (s.light < 20) return [env.t('LOW LAMP · X AT A BRAZIER', '灯油不足 · 火盆旁按X补油'), ALERT];
  if (view.block === null)
    return [
      env.t(
        'RESTING · C HANGS THE LAMP HERE (HALF YOUR OIL)',
        '休息中 · 按C在此挂灯（留下一半灯油）',
      ),
      AMBER,
    ];
  if (view.ledge?.shrine && view.rest)
    return [env.t('RESTING · X REFILLS THE LAMP', '休息中 · X补充灯油'), '#d2d4bf'];
  return [env.t('SPACE JUMP · HOLD Z AT RAILS', 'SPACE跳跃 · 扶轨旁按住Z抓握'), '#d2d4bf'];
}
function drawHud(ctx, s, env, view) {
  const section = SECTIONS[s.level - 1];
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, 480, 43);
  ctx.fillStyle = '#3a2c18';
  ctx.fillRect(0, 42, 480, 1);
  text(ctx, `${s.level}/3 ${env.t(section.en, section.zh)}`, 10, 5, '#e9d3a0', 14);
  text(ctx, `${env.t('LIVES', '生命')} ${s.lives}`, 470, 5, '#cfd9e6', 14, 'right');
  const pace = medalFor(s.time);
  text(ctx, `${s.time.toFixed(1)}s`, 318, 5, PACE_COLORS[pace?.id] ?? '#8c8f9e', 14, 'center');
  const [label, color, lampColor] = hookBadge(s, env, view);
  ctx.fillStyle = '#8c97a6';
  ctx.fillRect(176, 6, 2, 13);
  ctx.fillRect(176, 6, 9, 2);
  ctx.fillRect(183, 6, 2, 3);
  if (lampColor) {
    ctx.fillStyle = lampColor;
    ctx.fillRect(181, 10, 6, 7);
  }
  text(ctx, label, 192, 6, color, 12);
  for (const [x, value, name, color, floor] of [
    [10, s.stamina, env.t('GRIP', '体力'), s.stamina < 25 ? '#d9a0b4' : '#9fb4cc', 0],
    [246, s.light, env.t('LAMP', '灯油'), s.light < 20 ? '#ff8a5a' : '#f0b860', HANG_FLOOR],
  ]) {
    text(ctx, `${name} ${Math.ceil(value)}`, x, 24, color, 14);
    ctx.fillStyle = '#1c2636';
    ctx.fillRect(x + 92, 28, 112, 5);
    ctx.fillStyle = color;
    ctx.fillRect(x + 92, 28, (112 * value) / 100, 5);
    if (floor && s.hookReady) {
      ctx.fillStyle = '#e9d3a0';
      ctx.fillRect(x + 92 + (112 * floor) / 100, 25, 1, 2);
      ctx.fillRect(x + 92 + (112 * floor) / 100, 34, 1, 2);
    }
  }
  const tip = stepHint(s, view.block === null || view.block === 'moving');
  ctx.fillStyle = `${INK}c8`;
  ctx.fillRect(0, 43, 480, 16);
  text(ctx, env.t(tip.en, tip.zh), 240, 45, '#e5d4a7', 12, 'center');
  ctx.fillStyle = `${INK}f0`;
  ctx.fillRect(0, 300, 480, 20);
  ctx.fillStyle = '#3a2c18';
  ctx.fillRect(0, 300, 480, 1);
  const [status, tone] = statusLine(s, env, view);
  text(ctx, status, 240, 303, tone, 14, 'center');
}
export function drawClimb(ctx, s, env, view) {
  const section = SECTIONS[s.level - 1],
    p = s.player,
    playing = s.phase === 'playing',
    storm = stormAt(s.time, playing),
    alive = s.respawn === 0,
    guttering = s.light < 20 && Math.floor(s.time * 12) % 3 === 0,
    radius = (60 + s.light * 0.7) * (guttering ? 0.86 : 1),
    lamp = alive ? { x: p.x + p.w / 2, y: p.y - s.camera + 10, r: radius } : null,
    hung = hungLamp(s),
    jolt =
      playing && s.respawn > 0.42 && s.lastCause === 'fall'
        ? Math.floor(s.time * 40) % 2
          ? 2
          : -2
        : 0;
  ctx.save();
  ctx.translate(jolt, 0);
  drawSky(ctx, s, storm, section.sky);
  drawGloom(ctx, storm, lamp);
  if (lamp) warmPool(ctx, lamp.x, lamp.y, lamp.r, LAMP_POOL);
  if (hung) warmPool(ctx, hung.x + 8, hung.y - s.camera, hung.r, HUNG_POOL);
  for (const l of s.ledges) {
    const y = l.y - s.camera;
    if (l.shrine && y > 40 && y < 340) warmPool(ctx, l.x + l.w / 2, y - 18, 34, FIRE_POOL);
  }
  drawFlash(ctx, storm);
  drawRails(ctx, s, lamp);
  drawLedges(ctx, s, storm, section);
  if (s.hung) drawHung(ctx, s, env, storm);
  drawEmbers(ctx, s);
  if (alive) drawClimber(ctx, s, env, guttering);
  else if (playing) drawReturn(ctx, s);
  drawRain(ctx, s, storm);
  ctx.restore();
  drawHud(ctx, s, env, view);
}
