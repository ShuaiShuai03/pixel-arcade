import { clamp } from '../shared/utils.js';
import { createCampaign, direction, nameList, PAD } from '../shared/campaign.js';
import { Sparks, TAU, curve, disc, glow, label, mix, rgba, roundRect } from '../shared/smooth.js';
import { LEVELS } from './shadow-stage-levels.js';
import { castShadow, openStage, propAt, stepStage } from './shadow-stage-world.js';

export const meta = {
  id: 'shadow-stage',
  art: 'smooth',
  name: { en: 'Shadow Stage', zh: '影子戏台' },
  description: {
    en: 'The hero is a shadow, and shadows are solid ground. Move the lamp to slide, stretch and lift the shadows of paper puppets, and carry your walker across the stage to the lit door.',
    zh: '主角是一个影子，影子就是坚实的地面。移动灯火，让纸偶的影子滑动、伸展、升降，把小人送过戏台，走进亮着灯的门。',
  },
  genre: 'puzzle',
  players: '1',
  keys: [
    { label: { en: 'Move the lamp', zh: '移动灯火' }, keys: 'WASD / Arrows / Drag' },
    { label: { en: 'Turn the walker around', zh: '让小人转身' }, keys: 'Space' },
  ],
  touch: true,
  touchControls: [...PAD, { code: 'Space', label: { en: 'Turn', zh: '转身' }, side: 'right' }],
  audio: {
    wave: 'triangle',
    pitch: 0.8,
    cues: {
      turn: [[500, 640, 0.07, 'sine']],
      moon: [
        [880, 880, 0.1, 'sine'],
        [1175, 1175, 0.1, 'sine', 0.08],
        [1760, 1760, 0.22, 'sine', 0.16],
      ],
      fall: [[420, 70, 0.45, 'sine']],
      door: [
        [294, 294, 0.16],
        [440, 440, 0.16, null, 0.12],
        [587, 587, 0.3, null, 0.24],
      ],
    },
  },
  signature: {
    name: { en: 'Solid Shadows', zh: '影子成路' },
    description: {
      en: 'Push the lamp left and shadows run right. Puppets near the lamp throw huge, fast shadows, puppets near the screen throw small, steady ones.',
      zh: '灯往左移，影子就往右跑。离灯近的纸偶影子又大又快，离幕布近的纸偶影子又小又稳。',
    },
  },
};
export const LEVEL_COUNT = LEVELS.length;
export const NAMES = nameList(
  'Curtain Up|开幕;Paper Boat|纸船;Two Puppets|两只纸偶;Moonlit|月下;Stepping Stones|踏石;Three Lanterns|三盏灯笼;Middle Pillar|中柱;The Swing|秋千;Two Moons|双月;Drifting Cloud|浮云;River Crossing|渡河;Puppet Parade|纸偶巡游;Restless Wind|不安的风;High Balcony|高台;Three Moons|三月;Twin Swings|双秋千;Pillar and Moon|柱与月;Full Company|全员登台;Second Act|第二幕;Curtain Call|谢幕',
);
const HINTS = {
  0: {
    en: 'Move the lamp until a shadow meets the ledge. The walker waits at every edge.',
    zh: '移动灯火，让影子接上平台。小人走到边缘会停下等待。',
  },
  1: {
    en: 'A shadow carries whoever stands on it. Use it as a ferry.',
    zh: '影子会带着站在上面的人移动，可以把它当渡船。',
  },
  3: { en: 'Collect every moon before the door will open.', zh: '收集所有月亮，门才会打开。' },
  5: { en: 'Space turns the walker around.', zh: '按空格可让小人转身。' },
  7: {
    en: 'Some puppets swing by themselves. Watch their rhythm.',
    zh: '有些纸偶会自己摆动，留意它们的节奏。',
  },
};
const COLORS = ['#d9483b', '#e79a34', '#3f8f86', '#4d6fb3', '#b45a8c'];
export function createScene(index, { random, sound }) {
  const level = LEVELS[index],
    state = openStage(level),
    sparks = new Sparks(80);
  let leaving = 0,
    stride = 0,
    fallFlash = 0;
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    update(dt, input) {
      sparks.update(dt, 10);
      fallFlash = Math.max(0, fallFlash - dt);
      if (leaving) {
        leaving += dt;
        if (leaving > 1) {
          stage.score =
            Math.max(100, 320 - state.falls * 30 - Math.floor(Math.max(0, state.time - 40))) +
            level.moons.length * 40;
          stage.outcome = 'clear';
        }
        return;
      }
      const move = direction(input);
      let { x, y } = move;
      if (!move.any && input.pointer.down) {
        const dx = input.pointer.x - state.lamp.x,
          dy = input.pointer.y - state.lamp.y,
          d = Math.hypot(dx, dy);
        if (d > 1.5) {
          x = (dx / d) * Math.min(1, d / 10);
          y = (dy / d) * Math.min(1, d / 10);
        }
      }
      const before = state.moons,
        events = stepStage(level, state, { x, y, turn: input.pressed('Space') }, dt);
      if (!state.resting && !state.airborne) stride += dt * 7.5;
      for (const event of events) {
        if (event === 'moon') {
          sound('moon');
          level.moons.forEach(([mx, my], i) => {
            if (state.moons & (1 << i) && !(before & (1 << i)))
              sparks.burst(random, mx, my, '#ffd36b', 18, 70, 0.8);
          });
        } else if (event === 'fall') {
          sound('fall');
          fallFlash = 1;
        } else if (event === 'turn') sound('turn');
        else if (event === 'land') sound('move');
        else if (event === 'door') {
          leaving = 0.01;
          sound('door');
          sparks.burst(random, level.door[0], level.door[1] - 18, '#ffe9b0', 26, 90, 1);
        }
      }
      const got = level.moons.filter((_, i) => state.moons & (1 << i)).length;
      stage.status = {
        en: `Moons ${got}/${level.moons.length} · Falls ${state.falls}${state.resting ? ' · Waiting' : ''}`,
        zh: `月亮 ${got}/${level.moons.length} · 跌落 ${state.falls}${state.resting ? ' · 等待中' : ''}`,
      };
    },
    draw,
    snapshot: () => ({
      time: state.time,
      lamp: { ...state.lamp },
      x: state.x,
      y: state.y,
      dir: state.dir,
      moons: state.moons,
      falls: state.falls,
      resting: state.resting,
      airborne: state.airborne,
      done: state.done,
      shadows: level.props.map((p) => castShadow(p, state.lamp, state.time)),
    }),
  };
  function draw(ctx) {
    drawScreen(ctx, state.lamp, state.time);
    level.moons.forEach(([x, y], i) => {
      if (state.moons & (1 << i)) return;
      const bob = Math.sin(state.time * 2 + i) * 2;
      glow(ctx, x, y + bob, 24, '#fff3c0', 0.9);
      disc(ctx, x, y + bob, 9, '#fffdf0');
      disc(ctx, x + 3.6, y - 2 + bob, 7.4, '#f4bf62');
    });
    const ready = state.moons === (1 << level.moons.length) - 1;
    drawDoor(ctx, ...level.door, ready, state.time);
    for (const [x0, x1, y] of level.ledges) drawLedge(ctx, x0, x1, y);
    level.props.forEach((p) => {
      const s = castShadow(p, state.lamp, state.time);
      ctx.fillStyle = rgba('#2b1420', 0.2);
      puppet(ctx, p.kind, s.x0 - 3, s.y - 2, s.x1 - s.x0 + 6, s.h + 5);
      ctx.fillStyle = rgba('#2b1420', 0.86);
      puppet(ctx, p.kind, s.x0, s.y, s.x1 - s.x0, s.h);
    });
    if (!leaving || leaving < 0.6) drawWalker(ctx, state, stride, leaving ? 1 - leaving / 0.6 : 1);
    if (fallFlash > 0) {
      ctx.fillStyle = rgba('#2b1420', fallFlash * 0.3);
      ctx.fillRect(0, 0, 480, 320);
    }
    [...level.props]
      .map((p, i) => ({ p: propAt(p, state.time), i }))
      .sort((a, b) => a.p.z - b.p.z)
      .forEach(({ p, i }) => {
        ctx.strokeStyle = rgba('#7a4a2a', 0.75);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + p.h / 2);
        ctx.lineTo(p.x, 306);
        ctx.stroke();
        const color = COLORS[i % COLORS.length];
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = color;
        puppet(ctx, p.kind, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = mix(color, '#fff2d8', 0.65);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x - p.w / 2 + 2, p.y - p.h / 2 + 1.4);
        ctx.lineTo(p.x + p.w / 2 - 2, p.y - p.h / 2 + 1.4);
        ctx.stroke();
      });
    drawLantern(ctx, state.lamp, state.time);
    drawFrame(ctx);
    sparks.draw(ctx);
    const got = level.moons.filter((_, i) => state.moons & (1 << i)).length;
    level.moons.forEach((_, i) =>
      disc(ctx, 32 + i * 18, 31, 6, i < got ? '#ffd36b' : rgba('#2b1420', 0.35)),
    );
    if (state.resting && !leaving && !state.airborne) {
      const y = state.y - 57 + Math.sin(state.time * 4) * 1.5;
      disc(ctx, state.x, y, 8, '#fff6df');
      label(ctx, '…', state.x, y - 2, { size: 13, align: 'center', color: '#2b1420', weight: 800 });
    }
  }
  return stage;
}
function puppet(ctx, kind, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  if (kind === 0) {
    ctx.quadraticCurveTo(x + w * 0.94, y + h, x + w * 0.7, y + h);
    ctx.lineTo(x + w * 0.3, y + h);
    ctx.quadraticCurveTo(x + w * 0.06, y + h, x, y);
  } else if (kind === 1) {
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w * 0.88, y + h);
    ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.1, x + w * 0.12, y + h);
    ctx.lineTo(x, y + h);
  } else if (kind === 2) {
    ctx.lineTo(x + w, y + h * 0.4);
    for (let i = 3; i >= 0; i--)
      ctx.arc(x + (w * (i + 0.5)) / 4, y + h * 0.4, w / 8, 0, Math.PI, false);
  } else if (kind === 3) {
    ctx.lineTo(x + w, y + h * 0.5);
    for (let i = 5; i >= 0; i--) {
      ctx.lineTo(x + (w * (i + 0.5)) / 6, y + h);
      ctx.lineTo(x + (w * i) / 6, y + h * 0.5);
    }
  } else {
    ctx.quadraticCurveTo(x + w * 1.02, y + h * 0.6, x + w * 0.62, y + h * 0.55);
    ctx.lineTo(x + w * 0.5, y + h);
    ctx.lineTo(x + w * 0.38, y + h * 0.55);
    ctx.quadraticCurveTo(x - w * 0.02, y + h * 0.6, x, y);
  }
  ctx.closePath();
  ctx.fill();
}
function drawScreen(ctx, lamp, time) {
  ctx.fillStyle = '#c7702f';
  ctx.fillRect(0, 0, 480, 320);
  const flicker = 1 + 0.015 * Math.sin(time * 11) + 0.01 * Math.sin(time * 17.3),
    g = ctx.createRadialGradient(lamp.x, lamp.y + 30, 12, lamp.x, lamp.y + 40, 330 * flicker);
  g.addColorStop(0, '#fff0c2');
  g.addColorStop(0.35, '#f8cb78');
  g.addColorStop(0.75, '#de8c40');
  g.addColorStop(1, '#a9502a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 320);
  ctx.strokeStyle = rgba('#8c3f22', 0.1);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    ctx.moveTo(i * 21, 0);
    ctx.quadraticCurveTo(i * 21 + 6, 160, i * 21 - 2, 320);
  }
  ctx.stroke();
  for (const [base, height, alpha, k] of [
    [286, 46, 0.13, 0.016],
    [304, 34, 0.2, 0.025],
  ]) {
    ctx.fillStyle = rgba('#7c3422', alpha);
    ctx.beginPath();
    ctx.moveTo(0, 320);
    for (let x = 0; x <= 480; x += 10)
      ctx.lineTo(
        x + (240 - lamp.x) * 0.06,
        base - height * Math.abs(Math.sin(x * k + base)) - 8 * Math.sin(x * k * 2.7),
      );
    ctx.lineTo(480, 320);
    ctx.fill();
  }
}
function drawLedge(ctx, x0, x1, y) {
  ctx.fillStyle = '#2b1420';
  const left = x0 <= 0 ? -4 : x0,
    right = x1 >= 480 ? 484 : x1;
  roundRect(ctx, left, y, right - left, 9, 2);
  ctx.fill();
  if (x0 > 0 && x1 < 480) {
    const cx = (x0 + x1) / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, y + 8);
    ctx.quadraticCurveTo(cx - 3, y + 40, cx - 9, 320);
    ctx.lineTo(cx + 9, 320);
    ctx.quadraticCurveTo(cx + 3, y + 40, cx + 8, y + 8);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(left, y + 6);
  const edge = x0 <= 0 ? right - 8 : left + 8,
    wall = x0 <= 0 ? -4 : 484;
  ctx.lineTo(edge, y + 6);
  ctx.quadraticCurveTo((edge + wall) / 2, y + 40, (edge * 2 + wall) / 3, 320);
  ctx.lineTo(wall, 320);
  ctx.lineTo(wall, y + 6);
  ctx.fill();
}
function drawDoor(ctx, x, y, ready, time) {
  if (ready) glow(ctx, x, y - 20, 44, '#fff3c8', 0.75 + 0.15 * Math.sin(time * 4));
  ctx.fillStyle = '#2b1420';
  ctx.beginPath();
  ctx.moveTo(x - 17, y);
  ctx.lineTo(x - 17, y - 26);
  ctx.arc(x, y - 26, 17, Math.PI, 0);
  ctx.lineTo(x + 17, y);
  ctx.fill();
  ctx.fillStyle = ready ? '#fff3c8' : '#7a3d2c';
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.lineTo(x - 12, y - 26);
  ctx.arc(x, y - 26, 12, Math.PI, 0);
  ctx.lineTo(x + 12, y);
  ctx.fill();
  ctx.strokeStyle = '#2b1420';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x, y - 38);
  ctx.lineTo(x, y);
  ctx.moveTo(x - 12, y - 24);
  ctx.lineTo(x + 12, y - 24);
  ctx.stroke();
}
function drawWalker(ctx, state, stride, alpha) {
  const swing = state.airborne ? 0.7 : state.resting ? 0 : Math.sin(stride);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(state.x, state.y);
  ctx.scale(state.dir, 1);
  ctx.strokeStyle = ctx.fillStyle = '#2b1420';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(swing * 6, 0);
  ctx.moveTo(0, -12);
  ctx.lineTo(-swing * 6, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4, -26);
  ctx.quadraticCurveTo(-9, -14, -9.5, -8);
  ctx.quadraticCurveTo(0, -5, 8, -8);
  ctx.quadraticCurveTo(6, -18, 4, -26);
  ctx.fill();
  disc(ctx, 0.8, -30, 5.8, '#2b1420');
  ctx.beginPath();
  ctx.moveTo(-10, -32);
  ctx.quadraticCurveTo(0, -46, 11, -32);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(3, -22);
  ctx.lineTo(11, -17 + swing * 1.6);
  ctx.lineTo(12, -34);
  ctx.moveTo(12, -17);
  ctx.lineTo(12, 0);
  ctx.stroke();
  disc(ctx, 2.8, -30.5, 1.2, '#ffe9b0');
  ctx.restore();
}
function drawLantern(ctx, { x, y }, time) {
  ctx.strokeStyle = rgba('#5a2a1c', 0.8);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, y - 14);
  ctx.stroke();
  glow(ctx, x, y, 58, '#fff6d6', 0.85);
  ctx.fillStyle = '#e8412f';
  ctx.beginPath();
  ctx.ellipse(x, y, 12.5, 14, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba('#fff3b8', 0.85);
  ctx.beginPath();
  ctx.ellipse(x, y, 6.5 + Math.sin(time * 9) * 0.4, 11, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5a2a1c';
  roundRect(ctx, x - 7, y - 16, 14, 4, 1.5);
  ctx.fill();
  roundRect(ctx, x - 7, y + 12, 14, 4, 1.5);
  ctx.fill();
}
function drawFrame(ctx) {
  ctx.fillStyle = '#5b1722';
  for (const side of [0, 1]) {
    const e = (v) => (side ? 480 - v : v);
    curve(
      ctx,
      [
        [e(-20), -20],
        [e(22), -20],
        [e(12), 90],
        [e(5), 200],
        [e(9), 345],
        [e(-20), 345],
      ],
      true,
    );
    ctx.fill();
  }
  ctx.fillStyle = '#7c2130';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(480, 0);
  ctx.lineTo(480, 10);
  for (let i = 7; i >= 0; i--) ctx.quadraticCurveTo(i * 60 + 30, 26, i * 60, 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e7a94a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(480, 10);
  for (let i = 7; i >= 0; i--) ctx.quadraticCurveTo(i * 60 + 30, 26, i * 60, 10);
  ctx.stroke();
}
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    dismissIntro: true,
    theme: {
      panel: '#3a1420',
      ink: '#ffefd0',
      accent: '#ffd36b',
      font: 'Georgia, "Songti SC", serif',
    },
    clearText: { en: 'Through the door', zh: '走进门中' },
    winText: { en: 'The lamp dims to applause.', zh: '灯火渐暗，掌声响起。' },
    backdrop: (ctx) => {
      drawScreen(ctx, { x: 240, y: 90 }, 0);
      drawFrame(ctx);
    },
    start: (index) => createScene(index, { random: env.random, sound: env.sound }),
  });
}
