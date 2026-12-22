// Canvas rendering: canyon scene, landing preview, HUD strip and message bar.
import { drawPixelText as text } from '../shared/utils.js';
import { PHYSICS, G, R, anchorPose } from './grapnel-gorge-math.js';
import { LEVEL_COUNT } from './grapnel-gorge-levels.js';
import { REFORM_TIME, available, selected } from './grapnel-gorge-core.js';
import { landingPreview } from './grapnel-gorge-step.js';
import { wrapText } from './grapnel-gorge-menu.js';
import { pitonAim, plainSwing } from './grapnel-gorge-piton.js';
import { themeOf, drawBackdrop, drawShadows, drawSolid, drawDust } from './grapnel-gorge-scene.js';

const TOP_STRIP = 36;
const BOTTOM_STRIP = 304;
const TEXT_SIZE = 11;
const TEXT_LINE = 12;
const TEXT_WIDTH = 464;
const HINT_SECONDS = 20;
const STEEL = '#eaf6ff';
const STEEL_SHADE = '#18222d';
const LOAD_COLORS = ['#f6e7bd', '#ffd27a', '#ff9d4d', '#ff6038'];
const WHY = {
  range: ['NO ROCK IN RANGE', '范围内没有岩壁'],
  rail: ['STEEL RAIL', '钢轨挡住'],
  close: ['TOO CLOSE FOR A ROPE', '离岩壁太近'],
  low: ['TOO LOW', '位置太低'],
  line: ['ROPE WOULD BE CUT', '绳索会被切断'],
  crowded: ['TOO NEAR AN ANCHOR', '离锚点太近'],
};

const HITS = {
  rail: ['A RAIL', '钢轨'],
  overhang: ['HANGING ROCK', '悬岩'],
  stone: ['STONE', '岩壁'],
  water: ['WATER', '水面'],
};
const WARNING = '#ff7a5a';

const live = (s) => s.phase === 'playing' && !s.betweenRoutes;
function pitonHintShown(s) {
  return (
    live(s) &&
    s.piton.stock > 0 &&
    !s.pitonsDriven &&
    s.player.ground &&
    !s.rope &&
    s.routeTime < HINT_SECONDS &&
    pitonAim(s).valid
  );
}
function drawMarkers(ctx, s) {
  for (const pad of s.route.pads) {
    if (pad.exit) {
      ctx.fillStyle = '#2a1410';
      ctx.fillRect(pad.x + pad.w - 22, pad.y - 39, 4, 39);
      ctx.fillStyle = '#fff0c8';
      ctx.fillRect(pad.x + pad.w - 21, pad.y - 38, 2, 38);
      ctx.fillStyle = '#5cf0c0';
      ctx.beginPath();
      ctx.moveTo(pad.x + pad.w - 19, pad.y - 37);
      ctx.lineTo(pad.x + pad.w - 3, pad.y - 31);
      ctx.lineTo(pad.x + pad.w - 19, pad.y - 24);
      ctx.fill();
    } else {
      const x = pad.x + 18;
      if (s.visited.includes(pad.id)) {
        ctx.fillStyle = '#5cf0c0';
        ctx.fillRect(x - 7, pad.y - 16, 18, 2);
      }
      ctx.fillStyle = '#3a1a16';
      ctx.fillRect(x - 6, pad.y - 5, 16, 5);
      ctx.fillStyle = '#ffe2b0';
      ctx.fillRect(x - 5, pad.y - 4, 14, 4);
      ctx.fillRect(x - 3, pad.y - 8, 10, 4);
      ctx.fillRect(x, pad.y - 12, 5, 4);
      ctx.fillStyle = '#5cf0c0';
      ctx.fillRect(x + 3, pad.y - 10, 2, 2);
    }
  }
}
function drawPiton(ctx, a, s, chosen) {
  const { nx, ny } = s.piton;
  for (const [color, width] of [
    [STEEL_SHADE, 5],
    [STEEL, 2],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x - nx * 8, a.y - ny * 8);
    ctx.lineTo(a.x - nx * 2, a.y - ny * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = STEEL_SHADE;
  ctx.lineWidth = 4;
  ctx.strokeRect(a.x - 4, a.y - 4, 8, 8);
  ctx.strokeStyle = chosen ? '#fff2a8' : a.eligible ? STEEL : '#a39aa0';
  ctx.lineWidth = 2;
  ctx.strokeRect(a.x - 4, a.y - 4, 8, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(a.x - 4, a.y - 4, 2, 2);
}
function drawAnchors(ctx, s) {
  const target = selected(s),
    anchors = available(s);
  for (const a of anchors) {
    const source = s.route.anchors[a.id],
      chosen = a.id === target?.id;
    if (a.piton) drawPiton(ctx, a, s, chosen);
    else {
      ctx.strokeStyle = '#e8d8c0a0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, 55);
      ctx.lineTo(a.x, a.y - 8);
      ctx.stroke();
    }
    if (a.broken) {
      // A snapped brittle anchor: loose rubble that fills back in as it re-forms.
      const left = Math.max(0, (s.broken[a.id] - s.routeTime) / REFORM_TIME);
      ctx.fillStyle = '#7a5a4a';
      for (const [dx, dy] of [
        [-7, -4],
        [2, -7],
        [-2, 3],
        [5, 1],
      ])
        ctx.fillRect(a.x + dx, a.y + dy + Math.round(left * 6), 4, 4);
      ctx.strokeStyle = '#e0c8a8';
      ctx.lineWidth = 1;
      ctx.strokeRect(a.x - 8, a.y - 8, 16, 16 * (1 - left));
      continue;
    }
    if (!a.piton) {
      ctx.fillStyle = a.brittle ? '#4a2c26' : '#1f2c38';
      ctx.fillRect(a.x - 9, a.y - 9, 18, 18);
      ctx.strokeStyle = chosen ? '#fff2a8' : a.eligible ? '#b8f3ff' : '#9a8f96';
      ctx.lineWidth = chosen ? 2 : 1;
      ctx.strokeRect(a.x - 8, a.y - 8, 16, 16);
      ctx.fillStyle = a.brittle ? '#ffb38a' : '#ffe2b0';
      ctx.fillRect(a.x - 3, a.y - 3, 6, 6);
    }
    if (a.brittle) {
      // Cracks mark a brittle anchor; while it holds the rope a bar shows the time left.
      ctx.strokeStyle = '#ff9d6e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x - 8, a.y - 2);
      ctx.lineTo(a.x - 3, a.y + 1);
      ctx.lineTo(a.x - 5, a.y + 8);
      ctx.moveTo(a.x + 8, a.y - 6);
      ctx.lineTo(a.x + 3, a.y - 2);
      ctx.stroke();
      if (s.rope?.id === a.id && s.rope.snapAt !== undefined) {
        const share = Math.max(0, (s.rope.snapAt - s.routeTime) / a.brittle);
        ctx.fillStyle = '#2a1410';
        ctx.fillRect(a.x - 11, a.y + 20, 22, 5);
        ctx.fillStyle = share < 0.35 ? '#ff5d4a' : '#ffc08a';
        ctx.fillRect(a.x - 10, a.y + 21, Math.round(20 * share), 3);
      }
    }
    // Shape cues, so state never relies on colour alone: a pointer under the chosen
    // anchor, and a slash through an anchor that cannot be hooked from here.
    if (chosen) {
      ctx.fillStyle = '#fff2a8';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y + 11);
      ctx.lineTo(a.x - 5, a.y + 18);
      ctx.lineTo(a.x + 5, a.y + 18);
      ctx.fill();
    } else if (!a.eligible) {
      ctx.strokeStyle = '#ff7a5a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x - 8, a.y - 8);
      ctx.lineTo(a.x + 8, a.y + 8);
      ctx.stroke();
    }
    const tone = a.eligible ? '#fff6d8' : '#cfc2c0';
    if (a.piton) {
      const leftSide = a.x > 440;
      text(
        ctx,
        String(a.id + 1),
        a.x + (leftSide ? -9 : 9),
        a.y - 6,
        tone,
        12,
        leftSide ? 'right' : 'left',
      );
    } else text(ctx, String(a.id + 1), a.x, a.y - 26, tone, 16, 'center');
    if (a.moving) {
      text(
        ctx,
        source.amplitudeX ? (a.vx >= 0 ? '→' : '←') : a.vy >= 0 ? '↓' : '↑',
        a.x + 18,
        a.y - 6,
        '#b8f3ff',
        13,
        'center',
      );
    }
  }
}
function drawRelics(ctx, s) {
  for (const relic of s.route.relics)
    if (!s.collected.includes(relic.id)) {
      const bob = Math.round(Math.sin(s.time * 2.4 + relic.x) * 1.5),
        y = relic.y + bob;
      for (const [color, width] of [
        ['#2a1410', 5],
        ['#ffe08a', 2],
      ]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(relic.x, y - 9);
        ctx.lineTo(relic.x + 7, y);
        ctx.lineTo(relic.x, y + 9);
        ctx.lineTo(relic.x - 7, y);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.fillStyle = '#fff6d0';
      ctx.fillRect(relic.x - 2, y - 3, 4, 6);
    }
}
function drawPitonAim(ctx, s) {
  if (!live(s) || s.piton.stock <= 0) return;
  const aim = pitonAim(s),
    p = s.player,
    span = Math.hypot(aim.faceX - p.x, aim.faceY - p.y),
    strong = aim.sweeping,
    risky = !!plainSwing(s, aim).risk,
    tone = risky ? WARNING : STEEL;
  ctx.globalAlpha = strong ? 0.9 : 0.45;
  ctx.fillStyle = aim.valid ? tone : '#ff9a7a';
  for (let d = 16; d < span - 4; d += 9) {
    const x = p.x + ((aim.faceX - p.x) * d) / span,
      y = p.y + ((aim.faceY - p.y) * d) / span;
    ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
  ctx.globalAlpha = strong ? 1 : 0.6;
  if (aim.valid) {
    const x = Math.round(aim.x),
      y = Math.round(aim.y);
    ctx.fillStyle = STEEL_SHADE;
    ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillStyle = tone;
    for (const [dx, dy, w, h] of [
      [-5, -5, 4, 2],
      [1, -5, 4, 2],
      [-5, 3, 4, 2],
      [1, 3, 4, 2],
      [-5, -5, 2, 4],
      [3, -5, 2, 4],
      [-5, 1, 2, 4],
      [3, 1, 2, 4],
      [-1, -1, 2, 2],
    ])
      ctx.fillRect(x + dx, y + dy, w, h);
    if (risky) {
      ctx.strokeStyle = WARNING;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 8);
      ctx.lineTo(x + 8, y + 8);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = WARNING;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(aim.faceX - 4, aim.faceY - 4);
    ctx.lineTo(aim.faceX + 4, aim.faceY + 4);
    ctx.moveTo(aim.faceX - 4, aim.faceY + 4);
    ctx.lineTo(aim.faceX + 4, aim.faceY - 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function drawPitonBite(ctx, s, theme) {
  const flash = s.flash;
  if (!live(s) || flash?.type !== 'piton') return;
  const elapsed = 0.65 - flash.time,
    nx = flash.nx || 0,
    ny = flash.ny || 0;
  for (let i = 0; i < 9; i++) {
    const spread = (i - 4) * 0.34,
      dx = nx * Math.cos(spread) - ny * Math.sin(spread),
      dy = nx * Math.sin(spread) + ny * Math.cos(spread),
      speed = 70 + (i % 3) * 38,
      x = flash.x + dx * speed * elapsed,
      y = flash.y + dy * speed * elapsed + 160 * elapsed * elapsed;
    if (elapsed > 0.3 + (i % 4) * 0.08) continue;
    ctx.fillStyle = i % 2 ? '#fff6c8' : '#ffb347';
    ctx.fillRect(Math.round(x), Math.round(y), elapsed < 0.12 ? 2 : 1, elapsed < 0.12 ? 2 : 1);
  }
  for (let i = 0; i < 6; i++) {
    const side = (i - 2.5) * 16,
      x = flash.x + nx * (10 + i * 3) * elapsed * 4 - ny * side * elapsed,
      y = flash.y + ny * (10 + i * 3) * elapsed * 4 + nx * side * elapsed + 230 * elapsed * elapsed;
    ctx.fillStyle = i % 2 ? theme.rock.band : theme.rock.rim;
    ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
  if (elapsed < 0.14) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(flash.x + nx * 5 - 7, flash.y + ny * 5 - 7, 14, 14);
  }
}
function drawWorld(ctx, s) {
  const theme = themeOf(s.route);
  drawBackdrop(ctx, theme, s.time);
  drawShadows(ctx, theme, s.route.solids);
  for (const r of s.route.solids) drawSolid(ctx, theme, r);
  drawMarkers(ctx, s);
  drawAnchors(ctx, s);
  drawRelics(ctx, s);
  drawPitonAim(ctx, s);
  drawPitonBite(ctx, s, theme);
  drawDust(ctx, theme, s.time);
}
function drawLanding(ctx, s) {
  for (const p of landingPreview(s)) {
    if (p.blocked || p.water) {
      for (const [color, width] of [
        ['#2a1410', 5],
        [p.landing ? '#7dffc0' : '#ff6a4a', 2],
      ]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        if (p.landing) {
          ctx.moveTo(p.x - 4, p.y);
          ctx.lineTo(p.x - 1, p.y + 3);
          ctx.lineTo(p.x + 5, p.y - 4);
        } else {
          ctx.moveTo(p.x - 4, p.y - 4);
          ctx.lineTo(p.x + 4, p.y + 4);
          ctx.moveTo(p.x - 4, p.y + 4);
          ctx.lineTo(p.x + 4, p.y - 4);
        }
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#2a141080';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.fillStyle = '#fff3d0';
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  }
}
function drawRope(ctx, s) {
  if (!s.rope) return;
  const a = anchorPose(s.route.anchors[s.rope.id], s.routeTime),
    load = Math.max(0, s.rope.tension / G),
    hot = LOAD_COLORS[Math.min(LOAD_COLORS.length - 1, Math.floor(load))];
  for (const [color, width] of [
    ['#2a1410', 4],
    [s.rope.taut ? hot : '#d9cdb4', 2],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash?.(s.rope.taut ? [] : [3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    if (!s.rope.taut) {
      const slack = Math.max(0, s.rope.length - Math.hypot(s.player.x - a.x, s.player.y - a.y));
      ctx.quadraticCurveTo(
        (a.x + s.player.x) / 2,
        (a.y + s.player.y) / 2 + Math.min(26, 4 + slack / 3),
        s.player.x,
        s.player.y,
      );
    } else ctx.lineTo(s.player.x, s.player.y);
    ctx.stroke();
  }
  ctx.setLineDash?.([]);
}
function drawClimber(ctx, s) {
  const p = s.player,
    facing = s.facing < 0 ? -1 : 1,
    flutter = Math.round(Math.sin(s.time * 9) * 1.5);
  ctx.save();
  ctx.translate(Math.round(p.x), Math.round(p.y));
  ctx.fillStyle = '#1c2632';
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a8f0e0';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ff5a4a';
  ctx.fillRect(-facing * 9 - 2, -3 + flutter, 4, 2);
  ctx.fillRect(-facing * 6 - 1, -3, 3, 2);
  ctx.fillStyle = '#ffcf6a';
  ctx.fillRect(-5, -8, 10, 5);
  ctx.fillRect(-6, -5, 12, 2);
  ctx.fillStyle = '#ffe2c0';
  ctx.fillRect(-3, -2, 6, 4);
  ctx.fillStyle = '#1c2632';
  ctx.fillRect(facing > 0 ? 1 : -3, -1, 2, 2);
  ctx.fillStyle = '#4a86a0';
  ctx.fillRect(-5, 3, 4, 5);
  ctx.fillRect(1, 3, 4, 5);
  ctx.strokeStyle = '#a8f0e0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-5, 0);
  ctx.lineTo(s.rope ? -8 : -7, s.rope ? -8 : 4);
  ctx.moveTo(5, 0);
  ctx.lineTo(s.rope ? 7 : 8, s.rope ? -7 : 3);
  ctx.stroke();
  ctx.fillStyle = '#ff9d4d';
  ctx.fillRect(-5, 1, 10, 2);
  ctx.fillStyle = '#16202a';
  ctx.fillRect(-6, 7, 5, 2);
  ctx.fillRect(1, 7, 5, 2);
  ctx.restore();
}
function drawActors(ctx, s) {
  drawLanding(ctx, s);
  drawRope(ctx, s);
  drawClimber(ctx, s);
  if (s.flash && s.flash.type !== 'piton' && s.phase === 'playing') {
    ctx.strokeStyle = s.flash.type === 'cut' || s.flash.type === 'snap' ? '#ff7a5a' : '#d8ffd0';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        d = 9 + (0.65 - s.flash.time) * 20;
      ctx.beginPath();
      ctx.moveTo(s.flash.x + Math.cos(a) * d, s.flash.y + Math.sin(a) * d);
      ctx.lineTo(s.flash.x + Math.cos(a) * (d + 5), s.flash.y + Math.sin(a) * (d + 5));
      ctx.stroke();
    }
  }
}

function pitonPrompt(s, env) {
  if (!live(s) || s.piton.stock <= 0) return null;
  const aim = pitonAim(s),
    risk = plainSwing(s, aim).risk;
  if (!aim.sweeping) {
    if (!aim.valid) return null;
    return {
      suffix: risk
        ? env.t(' · C PITON (RISKY)', ' · C岩钉（有风险）')
        : env.t(' · C PITON', ' · C岩钉'),
    };
  }
  if (risk) {
    const [en, zh] = HITS[risk];
    return {
      line: env.t(
        `RISKY MARK · PLAIN SWING HITS ${en} · RELEASE C DRIVES IT`,
        `险标 · 直接摆荡会碰到${zh} · 松开C仍会打入`,
      ),
    };
  }
  if (aim.valid)
    return {
      line: env.t('PITON AIM · RELEASE C TO DRIVE IT AT THE MARK', '岩钉瞄准 · 松开C在标记处打入'),
    };
  const [en, zh] = WHY[aim.reason];
  return {
    line: env.t(
      `AIM · ${en} · RELEASE KEEPS IT, HOLD SLIDES ON`,
      `瞄准 · ${zh} · 松开保留岩钉，按住继续滑动`,
    ),
  };
}
function statusLine(s, env, target) {
  if (s.betweenRoutes)
    return env.t('ROUTE CROSSED · ENTER OR TAP: NEXT ROUTE', '本路线已通过 · 回车或点击：下一路线');
  if (s.recovering > 0) return env.t('RESCUED AT THE CAIRN', '已返回石台');
  const prompt = pitonPrompt(s, env),
    suffix = prompt?.suffix ?? '';
  if (prompt?.line) return prompt.line;
  if (s.rope) {
    const load = (s.rope.tension / G).toFixed(1);
    return (
      env.t(
        `${s.rope.taut ? 'TAUT' : 'SLACK'} ${Math.round(s.rope.length)} · LOAD ${load}g · ↑↓ WINCH · SPACE RELEASE`,
        `${s.rope.taut ? '受力' : '松弛'}${Math.round(s.rope.length)} · 张力${load}g · ↑↓收放 · 空格松开`,
      ) + suffix
    );
  }
  if (target) {
    const named = s.route.anchors[target.id].piton;
    return (
      env.t(
        `${named ? 'PITON' : `TARGET ${target.id + 1}`} · ${Math.round(target.distance)}/${PHYSICS.hookRange}px · SPACE HOOK · X SWITCH`,
        `${named ? '岩钉' : `锚点${target.id + 1}`} · ${Math.round(target.distance)}/${PHYSICS.hookRange} · 空格钩索 · X切换`,
      ) + suffix
    );
  }
  return env.t('NO CLEAR ANCHOR · WALK OR RESCUE (Z)', '暂无可用锚点 · 走动或按Z救援') + suffix;
}
function drawPitonPip(ctx, s, env) {
  const ready = s.piton.stock > 0,
    tone = ready ? STEEL : '#8f6f62',
    x = 212;
  ctx.fillStyle = tone;
  ctx.fillRect(x + 3, 6, 2, 7);
  ctx.fillRect(x + 2, 12, 4, 1);
  ctx.fillRect(x, 2, 8, 2);
  ctx.fillRect(x, 6, 8, 2);
  ctx.fillRect(x, 2, 2, 6);
  ctx.fillRect(x + 6, 2, 2, 6);
  text(ctx, env.t(`PITON ${s.piton.stock}`, `岩钉 ${s.piton.stock}`), x + 12, 1, tone, TEXT_SIZE);
}
function drawStrips(ctx, s, env) {
  const lang = env.t('en', 'zh'),
    winch = Math.ceil((s.charge / PHYSICS.battery) * 100);
  ctx.fillStyle = '#26110f';
  ctx.fillRect(0, 0, 480, TOP_STRIP);
  ctx.fillStyle = '#8a4526';
  ctx.fillRect(0, TOP_STRIP - 1, 480, 1);
  text(ctx, `${s.level}/${LEVEL_COUNT} ${s.route.name[lang]}`, 8, 1, '#ffd89a', TEXT_SIZE);
  drawPitonPip(ctx, s, env);
  text(ctx, env.t(`WINCH ${winch}%`, `绞盘${winch}%`), 330, 1, '#ffb86a', TEXT_SIZE, 'center');
  text(ctx, env.t(`LIVES ${s.lives}`, `生命 ${s.lives}`), 472, 1, '#ffe9c4', TEXT_SIZE, 'right');
  wrapText(s.notice[lang], TEXT_SIZE, TEXT_WIDTH)
    .slice(0, 2)
    .forEach((line, i) => text(ctx, line, 240, 13 + i * TEXT_LINE, '#f6e2c2', TEXT_SIZE, 'center'));
  ctx.fillStyle = '#1d0d14';
  ctx.fillRect(0, BOTTOM_STRIP, 480, 320 - BOTTOM_STRIP);
  text(ctx, statusLine(s, env, selected(s)), 240, BOTTOM_STRIP + 3, '#ffcf8a', TEXT_SIZE, 'center');
  if (!pitonHintShown(s)) return;
  const hints = [
    env.t(
      'C DRIVES YOUR ONE PITON AT THE STEEL MARK · HOLD C TO SLIDE IT AHEAD',
      '按C在钢色标记处打入唯一的岩钉 · 长按C让标记向前滑动',
    ),
    env.t(
      'A RED SLASHED MARK WARNS THAT A PLAIN SWING FROM THERE CUTS THE ROPE',
      '红色斜线标记表示：从那里直接摆荡，绳索会被切断',
    ),
  ];
  hints.forEach((hint, i) => {
    text(ctx, hint, 241, 280 + i * 11, '#2a1410', 10, 'center');
    text(ctx, hint, 240, 279 + i * 11, '#fff6d8', 10, 'center');
  });
}
export function draw(ctx, s, env) {
  drawWorld(ctx, s);
  drawStrips(ctx, s, env);
  drawActors(ctx, s);
}
