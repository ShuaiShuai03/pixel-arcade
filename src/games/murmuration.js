import { clamp } from '../shared/utils.js';
import {
  createCampaign,
  createPointerFocus,
  direction,
  nameList,
  PAD,
} from '../shared/campaign.js';
import { Sparks, TAU, disc, glow, label, lerp, mix, rgba, vertical } from '../shared/smooth.js';

export const meta = {
  id: 'murmuration',
  art: 'smooth',
  name: { en: 'Murmuration', zh: '椋鸟之舞' },
  description: {
    en: 'Steer a living cloud of starlings across the evening sky. Spread wide to sweep up drifting gnats, then pull tight when a hawk marks its dive. Feed the flock before the sun is gone.',
    zh: '指挥一群椋鸟掠过黄昏的天空。散开可以扫过飘动的飞虫，老鹰锁定俯冲时要立刻收拢。在太阳落山前喂饱鸟群。',
  },
  genre: 'arcade',
  players: '1',
  keys: [
    { label: { en: 'Fly', zh: '飞行' }, keys: 'WASD / Arrows / Drag' },
    { label: { en: 'Pull the flock tight', zh: '收拢鸟群' }, keys: 'Space' },
  ],
  touch: true,
  touchControls: [
    ...PAD,
    { code: 'Space', label: { en: 'Pull tight', zh: '收拢' }, side: 'right' },
  ],
  audio: {
    wave: 'sine',
    pitch: 1.3,
    cues: {
      gnat: [[1250, 1700, 0.05]],
      screech: [
        [1500, 900, 0.22, 'triangle'],
        [1300, 700, 0.2, 'triangle', 0.18],
      ],
      dazzle: [
        [520, 780, 0.1],
        [780, 1170, 0.1, null, 0.08],
        [1170, 1560, 0.16, null, 0.16],
      ],
    },
  },
  signature: {
    name: { en: 'Dark Ball', zh: '黑云团' },
    description: {
      en: 'A flock held tight is too dense to single out. Let the hawk dive into it and it veers away dazzled, leaving a bonus and every bird safe.',
      zh: '收紧的鸟群密得让老鹰无从下手。让它扑进来，它会眼花而逃，你能拿到奖励，也不会损失一只鸟。',
    },
  },
};

export const LEVEL_COUNT = 20;
export const NAMES = nameList(
  'Reed Bed|芦苇荡;Low Tide|退潮;Mill Pond|磨坊池塘;Chimney Row|烟囱街;First Hawk Moon|鹰月初升;Salt Marsh|盐沼;Two Shadows|双影;Pylon Field|铁塔田野;Harvest Sky|收获之空;Long Pier|长栈桥;West Wind|西风;Red Barn|红谷仓;Cathedral|大教堂;Gale Warning|大风警报;Estuary|河口;Hawk Parliament|群鹰议会;Fen Fire|沼泽晚霞;Last Swallows|最后的燕子;Storm Light|风暴之光;The Great Roost|万鸟归巢',
);
const HINTS = {
  0: {
    en: 'Sweep the wide flock through the gnats. The setting sun is your clock.',
    zh: '用散开的鸟群扫过飞虫。落日就是你的倒计时。',
  },
  1: {
    en: 'A red line marks a hawk. Hold Space to pull tight and dazzle it.',
    zh: '红线表示老鹰来袭。按住空格收拢，让它眼花。',
  },
  4: {
    en: 'Lone birds on the wire will join if you pass close.',
    zh: '靠近电线上的孤鸟，它们就会加入。',
  },
  6: { en: 'Two hawks now hunt together.', zh: '现在会有两只老鹰同时捕猎。' },
  10: { en: 'Gusts push the flock. Lean against them.', zh: '阵风会吹偏鸟群，要顶风飞行。' },
};
export function eveningRules(index) {
  return {
    quota: 100 + index * 9,
    time: 62 + index * 1.4,
    birds: 64,
    minimum: 18,
    hawkEvery: index === 0 ? Infinity : Math.max(5.2, 10 - index * 0.28),
    hawks: index >= 6 ? 2 : 1,
    grab: 3 + Math.floor(index / 5),
    wind: index >= 10 ? 14 + index * 1.4 : 0,
    strays: index >= 4,
  };
}
const FAIL_NIGHT = {
    en: 'Night fell before the flock was fed.',
    zh: '夜幕降临，鸟群还没有吃饱。',
  },
  FAIL_BIRDS = { en: 'Too few birds are left to dance.', zh: '剩下的鸟太少，无法起舞。' };

export function createEvening(index, { random, sound }) {
  const rules = eveningRules(index),
    sparks = new Sparks(90),
    birds = [],
    swarms = [],
    hawks = [];
  const followPointer = createPointerFocus();
  let cx = 240,
    cy = 130,
    vx = 0,
    vy = 0,
    tight = 0,
    time = 0,
    eaten = 0,
    dazzled = 0,
    lost = 0,
    hawkIn = index === 1 ? 6 : rules.hawkEvery,
    stray = null,
    strayIn = 9,
    gust = 0,
    bonus = 0;
  const addBird = (x, y) =>
    birds.push({
      x,
      y,
      a: random() * TAU,
      r: Math.sqrt(random()),
      spin: 0.7 + random() * 0.8,
      lag: 3 + random() * 5,
      flap: random() * TAU,
    });
  for (let i = 0; i < rules.birds; i++)
    addBird(240 + (random() - 0.5) * 120, 130 + (random() - 0.5) * 70);
  const addSwarm = () => {
    let x, y;
    do {
      x = 50 + random() * 380;
      y = 45 + random() * 165;
    } while (Math.hypot(x - cx, y - cy) < 95);
    const drift = random() * TAU;
    swarms.push({
      x,
      y,
      vx: Math.cos(drift) * 9,
      vy: Math.sin(drift) * 5,
      gnats: Array.from({ length: 12 }, () => {
        const a = random() * TAU,
          r = 12 + random() * 40;
        return { dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.7, p: random() * TAU };
      }),
    });
  };
  for (let i = 0; i < 3; i++) addSwarm();
  const addHawk = (delay) => {
    const left = random() < 0.5;
    hawks.push({
      x: left ? -16 : 496,
      y: 20 + random() * 50,
      state: 'warn',
      wait: 1.35 + delay,
      aimX: cx,
      aimY: cy,
      vx: 0,
      vy: 0,
      taken: 0,
    });
  };
  const stage = {
    outcome: null,
    failText: null,
    score: 0,
    status: null,
    update(dt, input) {
      time += dt;
      const move = direction(input),
        pointer = input.pointer;
      let dx = move.x,
        dy = move.y;
      if (followPointer(pointer, move.any)) {
        const px = pointer.x - cx,
          py = pointer.y - cy,
          d = Math.hypot(px, py);
        if (d > 5) {
          dx = (px / d) * Math.min(1, d / 40);
          dy = (py / d) * Math.min(1, d / 40);
        }
      }
      const pull = input.held('Space');
      tight = clamp(tight + (pull ? dt * 3.6 : -dt * 2.4), 0, 1);
      gust = rules.wind * Math.sin(time * 0.55) * (0.6 + 0.4 * Math.sin(time * 1.7));
      const speed = lerp(158, 112, tight);
      vx += (dx * speed - vx) * Math.min(1, dt * 5);
      vy += (dy * speed - vy) * Math.min(1, dt * 5);
      cx = clamp(cx + (vx + gust) * dt, 22, 458);
      cy = clamp(cy + vy * dt, 24, 234);
      const spread = lerp(66, 19, tight);
      for (const b of birds) {
        b.a += b.spin * dt * (1 + tight);
        b.flap += dt * (14 + b.spin * 6);
        const shape = 1 + 0.3 * Math.sin(b.a * 2 + time * 1.3) * (1 - tight),
          tx = cx + Math.cos(b.a) * b.r * spread * shape,
          ty = cy + Math.sin(b.a) * b.r * spread * 0.68 * shape,
          k = Math.min(1, b.lag * dt * (1 + tight));
        b.x += (tx - b.x) * k;
        b.y += (ty - b.y) * k;
      }
      for (const s of swarms) {
        s.x += (s.vx + gust * 0.4) * dt;
        s.y += s.vy * dt;
        if (s.x < 45 || s.x > 435) s.vx = Math.abs(s.vx) * (s.x < 45 ? 1 : -1);
        if (s.y < 45 || s.y > 215) s.vy = Math.abs(s.vy) * (s.y < 45 ? 1 : -1);
        s.x = clamp(s.x, 40, 440);
        s.gnats = s.gnats.filter((g) => {
          const gx = s.x + g.dx + Math.sin(time * 2 + g.p) * 4,
            gy = s.y + g.dy + Math.cos(time * 2.6 + g.p) * 4;
          for (const b of birds)
            if (Math.abs(b.x - gx) < 7 && Math.abs(b.y - gy) < 7) {
              eaten++;
              if (eaten % 3 === 0) sound('gnat');
              sparks.burst(random, gx, gy, '#ffe9a8', 2, 22, 0.4);
              return false;
            }
          return true;
        });
      }
      for (let i = swarms.length - 1; i >= 0; i--)
        if (swarms[i].gnats.length < 2) swarms.splice(i, 1);
      while (swarms.length < 3) addSwarm();
      hawkIn -= dt;
      if (hawkIn <= 0) {
        for (let i = 0; i < rules.hawks; i++) addHawk(i * 0.75);
        hawkIn = rules.hawkEvery;
        sound('screech');
      }
      for (const h of hawks) updateHawk(h, dt);
      for (let i = hawks.length - 1; i >= 0; i--) if (hawks[i].state === 'gone') hawks.splice(i, 1);
      updateStrays(dt);
      sparks.update(dt, 20);
      const left = Math.max(0, Math.ceil(rules.time - time));
      stage.score = eaten * 10 + bonus;
      stage.status = {
        en: `Fed ${Math.min(eaten, rules.quota)}/${rules.quota} · ${birds.length} birds · ${left}s`,
        zh: `进食 ${Math.min(eaten, rules.quota)}/${rules.quota} · ${birds.length} 只 · ${left} 秒`,
      };
      if (eaten >= rules.quota) {
        stage.score += birds.length * 5 + left * 4;
        stage.outcome = 'clear';
      } else if (birds.length < rules.minimum) {
        stage.outcome = 'fail';
        stage.failText = FAIL_BIRDS;
      } else if (time >= rules.time) {
        stage.outcome = 'fail';
        stage.failText = FAIL_NIGHT;
      }
    },
    draw,
    snapshot: () => ({
      time,
      eaten,
      quota: rules.quota,
      limit: rules.time,
      birds: birds.length,
      minimum: rules.minimum,
      tight,
      flock: { x: cx, y: cy },
      dazzled,
      lost,
      hawks: hawks.map(({ x, y, state, wait }) => ({ x, y, state, wait })),
      swarms: swarms.map((s) => ({ x: s.x, y: s.y, left: s.gnats.length })),
      stray: stray && { x: stray.x, y: stray.y },
    }),
  };
  function updateHawk(h, dt) {
    if (h.state === 'warn') {
      h.wait -= dt;
      if (h.wait > 0.3) {
        h.aimX = cx;
        h.aimY = cy;
      }
      if (h.wait <= 0) {
        const d = Math.hypot(h.aimX - h.x, h.aimY - h.y) || 1;
        h.vx = ((h.aimX - h.x) / d) * 410;
        h.vy = ((h.aimY - h.y) / d) * 410;
        h.state = 'dive';
      }
      return;
    }
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    if (h.state === 'dive') {
      if (tight > 0.7 && Math.hypot(h.x - cx, h.y - cy) < 38) {
        h.state = 'dazzled';
        h.vx *= 0.35;
        h.vy = -190;
        dazzled++;
        bonus += 60;
        sound('dazzle');
        sparks.burst(random, h.x, h.y, '#fff3c9', 16, 95, 0.6);
        return;
      }
      for (let i = birds.length - 1; i >= 0 && h.taken < rules.grab; i--)
        if (Math.hypot(birds[i].x - h.x, birds[i].y - h.y) < 12) {
          sparks.burst(random, birds[i].x, birds[i].y, '#2b2036', 5, 40, 0.8);
          birds.splice(i, 1);
          h.taken++;
          lost++;
          sound('hit');
        }
    }
    if (h.x < -30 || h.x > 510 || h.y < -40 || h.y > 262) h.state = 'gone';
  }
  function updateStrays(dt) {
    if (!rules.strays) return;
    if (!stray) {
      strayIn -= dt;
      if (strayIn <= 0) stray = { x: 70 + random() * 340, y: 206, count: 4 };
      return;
    }
    if (Math.hypot(stray.x - cx, stray.y - cy) < 48) {
      for (let i = 0; i < stray.count && birds.length < 90; i++)
        addBird(stray.x + i * 7 - 10, stray.y);
      sound('coin');
      stray = null;
      strayIn = 14;
    }
  }
  function draw(ctx) {
    const dusk = clamp(time / rules.time, 0, 1);
    drawSky(ctx, dusk, index);
    for (const s of swarms) {
      glow(ctx, s.x, s.y, 52, '#ffe3a0', 0.13);
      for (const g of s.gnats)
        disc(
          ctx,
          s.x + g.dx + Math.sin(time * 2 + g.p) * 4,
          s.y + g.dy + Math.cos(time * 2.6 + g.p) * 4,
          1.7,
          '#fff2c4',
        );
    }
    if (stray) {
      for (let i = 0; i < stray.count; i++) {
        const x = stray.x + i * 8 - 12,
          y = 208 + Math.sin(((x - 0) / 480) * Math.PI) * 7;
        ctx.fillStyle = '#181225';
        ctx.beginPath();
        ctx.ellipse(x, y - 4, 2.4, 4, 0.25, 0, TAU);
        ctx.fill();
        disc(ctx, x + 0.8, y - 8, 1.9, '#181225');
      }
      ctx.strokeStyle = rgba('#fff3c9', 0.5 + 0.3 * Math.sin(time * 5));
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(stray.x, 206, 24, 0, TAU);
      ctx.stroke();
    }
    ctx.strokeStyle = '#150f22';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (const b of birds) {
      const w = 4.2,
        lift = Math.sin(b.flap) * 3;
      ctx.moveTo(b.x - w, b.y - lift);
      ctx.quadraticCurveTo(b.x - w * 0.4, b.y - 1.6, b.x, b.y + 0.6);
      ctx.quadraticCurveTo(b.x + w * 0.4, b.y - 1.6, b.x + w, b.y - lift);
    }
    ctx.stroke();
    if (tight > 0.7) glow(ctx, cx, cy, 44, '#fff0d0', 0.14 + 0.05 * Math.sin(time * 9));
    for (const h of hawks) {
      if (h.state === 'warn' && h.wait < 1.35) {
        const pulse = 0.35 + 0.35 * Math.sin(time * 16);
        ctx.strokeStyle = rgba('#ff4b3e', pulse + 0.2);
        ctx.lineWidth = h.wait < 0.3 ? 3.4 : 1.8;
        ctx.setLineDash([9, 7]);
        ctx.beginPath();
        ctx.moveTo(clamp(h.x, 8, 472), h.y);
        ctx.lineTo(h.aimX, h.aimY);
        ctx.stroke();
        ctx.setLineDash([]);
        const ex = clamp(h.x, 16, 464);
        disc(ctx, ex, h.y, 9, '#d63a31');
        label(ctx, '!', ex, h.y + 0.5, { size: 13, align: 'center', weight: 800 });
      } else if (h.state !== 'warn') drawHawk(ctx, h);
    }
    sparks.draw(ctx);
    const k = clamp(eaten / rules.quota, 0, 1);
    ctx.lineWidth = 5;
    ctx.strokeStyle = rgba('#160f24', 0.45);
    ctx.beginPath();
    ctx.moveTo(18, 16);
    ctx.lineTo(148, 16);
    ctx.stroke();
    if (k > 0) {
      ctx.strokeStyle = '#ffe7ae';
      ctx.beginPath();
      ctx.moveTo(18, 16);
      ctx.lineTo(18 + 130 * k, 16);
      ctx.stroke();
    }
  }
  return stage;
}
function drawHawk(ctx, h) {
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(Math.atan2(h.vy, h.vx));
  ctx.fillStyle = h.state === 'dazzled' ? '#8a4b3c' : '#3a1620';
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.quadraticCurveTo(6, -4, 1, -5);
  ctx.quadraticCurveTo(-9, -21, -17, -19);
  ctx.quadraticCurveTo(-9, -9, -9, -3);
  ctx.lineTo(-20, -5);
  ctx.lineTo(-17, 0);
  ctx.lineTo(-20, 5);
  ctx.lineTo(-9, 3);
  ctx.quadraticCurveTo(-9, 9, -17, 19);
  ctx.quadraticCurveTo(-9, 21, 1, 5);
  ctx.quadraticCurveTo(6, 4, 17, 0);
  ctx.fill();
  ctx.restore();
}
const SKIES = [
  ['#4a78a8', '#e9a86b', '#ffd79a'],
  ['#3f6f9e', '#ee8f6a', '#ffc27d'],
  ['#5b5f9b', '#f0837d', '#ffcf94'],
  ['#386a86', '#e0a45e', '#ffe0a0'],
];
function drawSky(ctx, dusk, index) {
  const [top, middle, low] = SKIES[index % SKIES.length],
    dark = ease2(dusk);
  ctx.fillStyle = vertical(ctx, 0, 236, [
    [0, mix(top, '#171536', dark * 0.92)],
    [0.62, mix(middle, '#4c2c5c', dark * 0.85)],
    [1, mix(low, '#a2435a', dark * 0.8)],
  ]);
  ctx.fillRect(0, 0, 480, 320);
  const sunX = 330 - (index % 5) * 45,
    sunY = lerp(96, 246, dusk);
  glow(ctx, sunX, sunY, 120, '#ffdc9c', 0.65);
  disc(ctx, sunX, sunY, 23, mix('#fff4cf', '#ff7a52', dusk));
  ridge(ctx, 214, 13, 0.013, index, mix('#8b5a72', '#2d2145', dark));
  ridge(ctx, 226, 9, 0.021, index + 4, mix('#5a3f5e', '#211838', dark));
  ctx.fillStyle = vertical(ctx, 236, 320, [
    [0, mix('#c98a72', '#5b2f55', dark)],
    [1, mix('#4a4868', '#14122c', dark)],
  ]);
  ctx.fillRect(0, 238, 480, 82);
  ctx.fillStyle = rgba('#ffe2b0', 0.32 * (1 - dusk * 0.6));
  for (let i = 0; i < 9; i++) {
    const w = 46 - i * 4;
    ctx.beginPath();
    ctx.ellipse(sunX + Math.sin(i * 2.1) * 6, 243 + i * 8, w, 1.3, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#1b1429';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 208);
  ctx.quadraticCurveTo(240, 222, 480, 208);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (const x of [0, 480]) {
    ctx.beginPath();
    ctx.moveTo(x, 196);
    ctx.lineTo(x, 320);
    ctx.stroke();
  }
  for (let i = 0; i < 58; i++) {
    const x = i * 8.6 + Math.sin(i * 7.3) * 5,
      h = 16 + 14 * Math.abs(Math.sin(i * 3.7 + index)),
      lean = Math.sin(i * 1.9) * 5;
    ctx.strokeStyle = i % 3 ? '#1a1328' : '#291c37';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 322);
    ctx.quadraticCurveTo(x, 322 - h * 0.6, x + lean, 320 - h);
    ctx.stroke();
    if (i % 4 === 0) {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + lean * 0.9, 322 - h);
      ctx.lineTo(x + lean, 313 - h);
      ctx.stroke();
    }
  }
}
const ease2 = (t) => t * t;
function ridge(ctx, base, height, frequency, seed, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 240);
  for (let x = 0; x <= 480; x += 8)
    ctx.lineTo(
      x,
      base -
        height * Math.sin(x * frequency + seed * 1.7) -
        height * 0.5 * Math.sin(x * frequency * 2.7 + seed),
    );
  ctx.lineTo(480, 240);
  ctx.closePath();
  ctx.fill();
}
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    theme: {
      panel: '#1d1533',
      ink: '#fdeed3',
      accent: '#ffc27d',
      font: 'Georgia, "Songti SC", serif',
    },
    clearText: { en: 'The flock is fed', zh: '鸟群吃饱了' },
    winText: {
      en: 'Every evening danced. The great roost is full.',
      zh: '每个黄昏都已起舞，万鸟归巢。',
    },
    backdrop: (ctx) => drawSky(ctx, 0.35, 1),
    start: (index) => createEvening(index, { random: env.random, sound: env.sound }),
  });
}
