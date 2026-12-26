import { clamp } from '../shared/utils.js';
import { createCampaign, nameList } from '../shared/campaign.js';
import {
  Sparks,
  TAU,
  curve,
  disc,
  glow,
  label,
  lerp,
  mix,
  rgba,
  roundRect,
} from '../shared/smooth.js';

export const meta = {
  id: 'molten',
  art: 'smooth',
  name: { en: 'Molten', zh: '熔光' },
  description: {
    en: 'Blow glass with fire and breath. Only the hot part of the glass moves, so paint it with heat, blow it wide, pinch it narrow and match the dashed outline before the furnace dies down.',
    zh: '用火与气息吹制玻璃。只有烧热的部分才会变形：用火焰给玻璃上热，吹大、夹细，在炉火熄灭前贴合虚线轮廓。',
  },
  genre: 'arcade',
  players: '1',
  keys: [
    { label: { en: 'Move the flame', zh: '移动火焰' }, keys: 'Left / Right, A / D or drag' },
    { label: { en: 'Blow (widens hot glass)', zh: '吹气（撑大热玻璃）' }, keys: 'Space' },
    { label: { en: 'Pinch at the flame', zh: '在火焰处夹细' }, keys: 'Down / S' },
    { label: { en: 'Chill at the flame', zh: '在火焰处冷却' }, keys: 'Up / W' },
    { label: { en: 'Finish the piece', zh: '完成作品' }, keys: 'Enter' },
  ],
  touch: true,
  touchControls: [
    { code: 'ArrowLeft', label: { en: '←', zh: '←' }, side: 'left' },
    { code: 'ArrowRight', label: { en: '→', zh: '→' }, side: 'left' },
    { code: 'ArrowUp', label: { en: 'Chill', zh: '冷却' }, side: 'left' },
    { code: 'ArrowDown', label: { en: 'Pinch', zh: '夹细' }, side: 'right' },
    { code: 'Space', label: { en: 'Blow', zh: '吹气' }, side: 'right' },
    { code: 'Enter', label: { en: 'Finish', zh: '完成' }, side: 'right' },
  ],
  audio: {
    wave: 'sine',
    pitch: 1.7,
    cues: {
      breath: [[180, 260, 0.3, 'triangle']],
      tongs: [[1900, 1500, 0.05, 'triangle']],
      hiss: [[2600, 1800, 0.12, 'sawtooth']],
      ring: [
        [1568, 1560, 0.4],
        [2349, 2340, 0.5, null, 0.1],
        [3136, 3130, 0.55, null, 0.2],
      ],
    },
  },
  signature: {
    name: { en: 'Paint with Heat', zh: '以热为笔' },
    description: {
      en: 'Your breath reaches the whole vessel but only soft, glowing glass gives way. Where you put the fire decides the shape.',
      zh: '气息会充满整个器皿，但只有柔软发光的玻璃才会让步。火放在哪里，形状就在哪里。',
    },
  },
};
export const LEVEL_COUNT = 20,
  RINGS = 45,
  START_X = 112,
  STEP = 6,
  AXIS = 158;
export const NAMES = nameList(
  'Round Bud|圆苞;Bell Jar|钟罩;Teardrop|泪滴;Water Flask|水瓶;Hourglass|沙漏;Oil Lamp|油灯;Tulip Cup|郁金香杯;Double Gourd|双葫芦;Perfume|香水瓶;Tall Carafe|高颈瓶;Beehive|蜂巢;Lighthouse|灯塔;Pagoda|宝塔;Seahorse|海马;Triple Pearl|三珠;Lotus Vase|莲花瓶;Bamboo|竹节;Chandelier Drop|吊灯坠;Dragon Spine|龙脊;The Masterpiece|传世之作',
);
const HINTS = {
  0: {
    en: 'Move the flame to the blue parts, let them glow, then hold Space to blow. Press Enter once the match is good.',
    zh: '把火焰移到蓝色部分，等玻璃发光后按住空格吹气。吻合度足够时按回车完成。',
  },
  2: {
    en: 'Red means too wide. Heat it, then hold Down to pinch.',
    zh: '红色表示太宽：加热后按住向下夹细。',
  },
  4: {
    en: 'Hold Up to chill a part you like, so your breath cannot move it.',
    zh: '对满意的部分按住向上冷却，吹气就不会再改变它。',
  },
};
export const DESIGNS = [
  [18, 26, 42, 52, 52, 42, 26, 14],
  [18, 22, 30, 40, 48, 54, 57, 50],
  [16, 17, 20, 27, 38, 50, 52, 34],
  [18, 17, 17, 24, 44, 56, 56, 40],
  [20, 40, 46, 28, 14, 28, 46, 38],
  [18, 38, 56, 58, 40, 20, 15, 13],
  [16, 24, 42, 48, 40, 36, 42, 50],
  [18, 32, 44, 30, 22, 44, 60, 44],
  [16, 13, 14, 26, 52, 58, 50, 30],
  [20, 14, 13, 14, 20, 42, 60, 48],
  [18, 40, 34, 52, 42, 58, 44, 50],
  [22, 58, 46, 36, 30, 24, 34, 18],
  [18, 56, 28, 50, 24, 44, 20, 34],
  [16, 28, 50, 34, 18, 34, 48, 22],
  [16, 42, 21, 48, 22, 54, 23, 32],
  [18, 16, 30, 56, 62, 44, 34, 54],
  [22, 40, 24, 42, 24, 44, 24, 40],
  [14, 18, 38, 25, 56, 42, 24, 16],
  [20, 50, 22, 58, 26, 62, 24, 46],
  [16, 48, 26, 40, 60, 36, 19, 42],
];
export function targetShape(index) {
  const knots = DESIGNS[index];
  return Array.from({ length: RINGS }, (_, i) => {
    const at = (i / (RINGS - 1)) * (knots.length - 1),
      k = Math.min(knots.length - 2, Math.floor(at)),
      f = at - k,
      s = (1 - Math.cos(f * Math.PI)) / 2;
    return lerp(knots[k], knots[k + 1], s);
  });
}
const blankShape = () =>
  Array.from({ length: RINGS }, (_, i) => 18 + 5 * Math.sin((i / (RINGS - 1)) * Math.PI));
export const pieceRules = (index) => ({
  time: 74 + index * 1.2,
  pass: 0.74 + index * 0.002,
});
const soft = (h) => {
  const t = clamp((h - 0.32) / 0.5, 0, 1);
  return t * t * (3 - 2 * t);
};
export function createPiece(index, { random, sound }) {
  const rules = pieceRules(index),
    target = targetShape(index),
    glass = blankShape(),
    heat = new Array(RINGS).fill(0.1),
    sparks = new Sparks(80),
    blank = glass.reduce((sum, r, i) => sum + Math.abs(r - target[i]), 0),
    tint = ['#6fc7d9', '#e58fb1', '#9fd18b', '#c79bea', '#f0b464'][index % 5];
  let flame = 10,
    time = 0,
    match = 0,
    breathing = 0,
    pinching = 0,
    chilling = 0,
    soundIn = 0,
    notice = 0,
    done = 0;
  const measure = () => {
    let gap = 0;
    for (let i = 0; i < RINGS; i++) gap += Math.abs(glass[i] - target[i]);
    return clamp(1 - gap / blank, 0, 1);
  };
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    failText: {
      en: 'The furnace went cold before the piece took shape.',
      zh: '炉火熄灭了，作品还没有成形。',
    },
    update(dt, input) {
      if (done > 0) {
        done -= dt;
        for (let i = 0; i < RINGS; i++) heat[i] *= Math.exp(-1.6 * dt);
        sparks.update(dt, 30);
        if (done <= 0) stage.outcome = 'clear';
        return;
      }
      time += dt;
      notice = Math.max(0, notice - dt);
      soundIn -= dt;
      const move =
        (input.held('ArrowRight', 'KeyD') ? 1 : 0) - (input.held('ArrowLeft', 'KeyA') ? 1 : 0);
      if (move) flame += move * 19 * dt;
      else if (input.pointer.down && input.pointer.y < 270)
        flame += clamp((input.pointer.x - START_X) / STEP - flame, -34 * dt, 34 * dt);
      flame = clamp(flame, 0, RINGS - 1);
      const blow = input.held('Space'),
        pinch = input.held('ArrowDown', 'KeyS'),
        chill = input.held('ArrowUp', 'KeyW');
      breathing = clamp(breathing + (blow ? dt * 6 : -dt * 6), 0, 1);
      pinching = clamp(pinching + (pinch ? dt * 8 : -dt * 8), 0, 1);
      chilling = clamp(chilling + (chill ? dt * 8 : -dt * 8), 0, 1);
      if (soundIn <= 0 && (blow || pinch || chill)) {
        sound(blow ? 'breath' : pinch ? 'tongs' : 'hiss');
        soundIn = 0.34;
      }
      const before = heat.slice(),
        shape = glass.slice();
      for (let i = 0; i < RINGS; i++) {
        const d = i - flame,
          left = before[Math.max(0, i - 1)],
          right = before[Math.min(RINGS - 1, i + 1)];
        let h = before[i] + (left + right - 2 * before[i]) * 1.5 * dt - 0.16 * before[i] * dt;
        if (chill) h -= 2.6 * Math.exp(-(d * d) / 14) * before[i] * dt;
        else h += 1.35 * Math.exp(-(d * d) / 9) * dt * (1.12 - before[i]);
        heat[i] = clamp(h, 0, 1.1);
        const give = soft(heat[i]);
        let r = shape[i];
        if (blow) r += 27 * give * (0.65 + r / 95) * dt;
        if (pinch) r -= 44 * give * Math.exp(-(d * d) / 6) * dt;
        const a = shape[Math.max(0, i - 1)],
          b = shape[Math.min(RINGS - 1, i + 1)];
        r += (a + b - 2 * shape[i]) * give * 0.9 * dt;
        glass[i] = clamp(r, 9, 80);
      }
      sparks.update(dt, -14);
      if (random() < dt * 14)
        sparks.burst(random, START_X + flame * STEP, AXIS + 98, '#ffb255', 1, 26, 0.8);
      match = measure();
      const left = Math.max(0, Math.ceil(rules.time - time)),
        ready = match >= rules.pass;
      stage.status = {
        en: `Match ${Math.floor(match * 100)}% / ${Math.ceil(rules.pass * 100)}% · ${left}s${ready ? ' · Enter to finish' : ''}`,
        zh: `吻合 ${Math.floor(match * 100)}% / ${Math.ceil(rules.pass * 100)}% · ${left} 秒${ready ? ' · 回车完成' : ''}`,
      };
      const button = input.pointer.clicked && input.pointer.x > 372 && input.pointer.y > 280;
      const asked = input.pressed('Enter') || button;
      if (asked && !ready) {
        notice = 1.5;
        sound('hit');
      }
      if ((asked && ready) || match >= 0.97 || (time >= rules.time && ready)) {
        stage.score = Math.floor(match * 500) + left * 3 + (match >= 0.9 ? 150 : 0);
        done = 1.1;
        sound('ring');
        for (let i = 3; i < RINGS; i += 6)
          sparks.burst(random, START_X + i * STEP, AXIS - glass[i], '#ffffff', 4, 60, 0.9);
      } else if (time >= rules.time) stage.outcome = 'fail';
    },
    draw(ctx) {
      drawFurnace(ctx, time, 1 - time / rules.time);
      const at = (i) => START_X + i * STEP;
      drawPipe(ctx, breathing);
      drawGlass(ctx, glass, heat, tint);
      if (!done) {
        ctx.lineWidth = 2.6;
        for (let i = 0; i < RINGS - 1; i++) {
          const off = glass[i] - target[i],
            k = clamp(Math.abs(off) / 14, 0, 1);
          ctx.strokeStyle = rgba(off > 0 ? '#ff6961' : '#6ec6ff', 0.3 + 0.7 * k);
          if (Math.abs(off) < 3) ctx.strokeStyle = rgba('#d8ffcf', 0.95);
          if (i % 2) continue;
          ctx.beginPath();
          for (const s of [-1, 1]) {
            ctx.moveTo(at(i), AXIS + s * target[i]);
            ctx.lineTo(at(i + 1), AXIS + s * target[i + 1]);
          }
          ctx.stroke();
        }
        drawFlame(ctx, at(flame), time, chilling);
        if (pinching > 0) {
          const ring = Math.round(flame),
            r = glass[ring] + 5 + (1 - pinching) * 10;
          ctx.strokeStyle = '#d5dbe3';
          ctx.lineWidth = 5;
          ctx.beginPath();
          for (const s of [-1, 1]) {
            ctx.moveTo(at(flame), AXIS + s * r);
            ctx.lineTo(at(flame) + 8, AXIS + s * (r + 32));
          }
          ctx.stroke();
        }
      }
      sparks.draw(ctx);
      drawGauge(ctx, match, rules.pass, notice > 0 && Math.sin(time * 30) > 0, match >= rules.pass);
    },
    snapshot: () => ({
      time,
      limit: rules.time,
      flame,
      match,
      pass: rules.pass,
      glass: glass.map((r) => Math.round(r * 100) / 100),
      target: target.map((r) => Math.round(r * 100) / 100),
      heat: heat.map((h) => Math.round(h * 1000) / 1000),
      finishing: done > 0,
    }),
  };
  return stage;
}
function drawFurnace(ctx, time, fuel) {
  const g = ctx.createRadialGradient(240, 330, 20, 240, 250, 330);
  g.addColorStop(0, mix('#3a1a1c', '#a8431c', clamp(fuel, 0, 1)));
  g.addColorStop(0.5, mix('#1e1418', '#4a1f1e', clamp(fuel, 0, 1)));
  g.addColorStop(1, '#140f16');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 320);
  ctx.strokeStyle = rgba('#ffb980', 0.07);
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(240, 340, 130 + i * 44, Math.PI, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const x = (i * 71 + time * (5 + (i % 4) * 3)) % 480,
      y = 300 - ((i * 53 + time * (12 + (i % 5) * 5)) % 290);
    disc(ctx, x, y, 0.9 + (i % 3) * 0.5, rgba('#ffb255', 0.28));
  }
}
function drawPipe(ctx, breathing) {
  const g = ctx.createLinearGradient(0, AXIS - 9, 0, AXIS + 9);
  g.addColorStop(0, '#aeb7c2');
  g.addColorStop(0.35, '#f1f4f7');
  g.addColorStop(1, '#4a525d');
  ctx.fillStyle = g;
  roundRect(ctx, -12, AXIS - 7, START_X + 18, 14, 6);
  ctx.fill();
  ctx.fillStyle = '#7b4a2d';
  roundRect(ctx, 14, AXIS - 9, 52, 18, 8);
  ctx.fill();
  if (breathing > 0)
    for (let i = 0; i < 4; i++)
      glow(ctx, 22 + i * 24 * breathing, AXIS, 13, '#d9f1ff', 0.3 * breathing);
}
function drawGlass(ctx, glass, heat, tint) {
  const at = (i) => START_X + i * STEP,
    end = at(RINGS - 1),
    outline = [
      [at(0), AXIS - 9],
      ...glass.map((r, i) => [at(i), AXIS - r]),
      [end + glass[RINGS - 1] * 0.32, AXIS - glass[RINGS - 1] * 0.55],
      [end + glass[RINGS - 1] * 0.4, AXIS],
      [end + glass[RINGS - 1] * 0.32, AXIS + glass[RINGS - 1] * 0.55],
      ...glass.map((r, i) => [at(i), AXIS + r]).reverse(),
      [at(0), AXIS + 9],
    ];
  ctx.save();
  curve(ctx, outline, true);
  const body = ctx.createLinearGradient(0, AXIS - 78, 0, AXIS + 78);
  body.addColorStop(0, rgba(mix(tint, '#ffffff', 0.55), 0.85));
  body.addColorStop(0.35, rgba(tint, 0.45));
  body.addColorStop(0.7, rgba(mix(tint, '#1b1030', 0.45), 0.6));
  body.addColorStop(1, rgba(mix(tint, '#ffffff', 0.3), 0.8));
  ctx.fillStyle = body;
  ctx.fill();
  ctx.clip();
  const melt = ctx.createLinearGradient(at(0), 0, end, 0);
  for (let i = 0; i < RINGS; i += 2) {
    const h = clamp(heat[i], 0, 1),
      color =
        h < 0.6 ? mix('#c22f12', '#ff8a24', h / 0.6) : mix('#ff8a24', '#fff0b0', (h - 0.6) / 0.4);
    melt.addColorStop(i / (RINGS - 1), rgba(color, clamp((h - 0.14) * 1.25, 0, 0.92)));
  }
  ctx.fillStyle = melt;
  ctx.fillRect(at(0) - 10, 0, end - at(0) + 60, 320);
  for (const [offset, width, alpha] of [
    [-0.62, 6, 0.5],
    [-0.4, 2.4, 0.35],
    [0.7, 3, 0.28],
  ]) {
    ctx.strokeStyle = rgba('#ffffff', alpha);
    ctx.lineWidth = width;
    curve(
      ctx,
      glass.slice(2, -2).map((r, i) => [at(i + 2), AXIS + r * offset]),
    );
    ctx.stroke();
  }
  ctx.restore();
  curve(ctx, outline, true);
  ctx.strokeStyle = rgba('#ffffff', 0.55);
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function drawFlame(ctx, x, time, chilling) {
  const cold = chilling > 0.5,
    base = 262,
    sway = Math.sin(time * 13) * 4;
  glow(ctx, x, 226, 46, cold ? '#8fdcff' : '#ff9a3c', 0.5);
  for (const [w, h, color] of cold
    ? [
        [13, 52, '#7fcdf5'],
        [7, 34, '#e6f8ff'],
      ]
    : [
        [15, 62, '#ff7a24'],
        [10, 46, '#ffc14a'],
        [5, 26, '#fff6cf'],
      ]) {
    ctx.fillStyle = rgba(color, 0.88);
    ctx.beginPath();
    ctx.moveTo(x - w, base);
    ctx.quadraticCurveTo(x - w * 0.9, base - h * 0.55, x + sway * (h / 62), base - h);
    ctx.quadraticCurveTo(x + w * 0.9, base - h * 0.55, x + w, base);
    ctx.quadraticCurveTo(x, base + 7, x - w, base);
    ctx.fill();
  }
  ctx.fillStyle = '#3c444f';
  roundRect(ctx, x - 13, 262, 26, 13, 4);
  ctx.fill();
  ctx.fillStyle = '#c98d3c';
  roundRect(ctx, x - 16, 260, 32, 5, 2.5);
  ctx.fill();
}
function drawGauge(ctx, match, pass, refuse, ready) {
  ctx.fillStyle = rgba('#0d0a10', 0.6);
  roundRect(ctx, 20, 294, 330, 12, 6);
  ctx.fill();
  if (match > 0.03) {
    ctx.fillStyle = refuse ? '#ff6961' : ready ? '#a6e88f' : '#ffb255';
    roundRect(ctx, 20, 294, 330 * match, 12, 6);
    ctx.fill();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20 + 330 * pass, 290);
  ctx.lineTo(20 + 330 * pass, 310);
  ctx.stroke();
  ctx.fillStyle = ready ? '#a6e88f' : rgba('#ffffff', 0.14);
  roundRect(ctx, 378, 286, 84, 27, 13);
  ctx.fill();
  label(ctx, `${Math.floor(match * 100)}%`, 420, 300, {
    size: 15,
    align: 'center',
    color: ready ? '#17240f' : '#ffe9d2',
    weight: 700,
  });
}
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    introBottom: 76,
    theme: {
      panel: '#1c1014',
      ink: '#ffe9d2',
      accent: '#ffb255',
      font: 'Georgia, "Songti SC", serif',
    },
    clearText: { en: 'A flawless ring', zh: '清音一声，大功告成' },
    winText: {
      en: 'Twenty pieces on the shelf, each one yours.',
      zh: '二十件作品陈列在架，件件出自你手。',
    },
    backdrop: (ctx) => {
      drawFurnace(ctx, 0, 1);
      drawGlass(ctx, targetShape(7), new Array(RINGS).fill(0.5), '#e58fb1');
    },
    start: (index) => createPiece(index, { random: env.random, sound: env.sound }),
  });
}
