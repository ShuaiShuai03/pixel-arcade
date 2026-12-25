import { clamp } from '../shared/utils.js';
import { createCampaign, direction, nameList, PAD } from '../shared/campaign.js';
import { Sparks, TAU, disc, glow, lerp, mix, rgba } from '../shared/smooth.js';

export const meta = {
  id: 'kaleido-heart',
  art: 'smooth',
  name: { en: 'Kaleido Heart', zh: '万花之心' },
  description: {
    en: 'You are a spark inside a kaleidoscope, and every reflection of you is real. Reflections gather twice the light but can also be cut. Fold them away to slip through the glass.',
    zh: '你是万花筒中的一点火花，每个倒影都是真实的你。倒影收集的光加倍，但也会被划伤。把它们收起，就能从碎玻璃间穿过。',
  },
  genre: 'action',
  players: '1',
  keys: [
    { label: { en: 'Move', zh: '移动' }, keys: 'WASD / Arrows / Drag' },
    { label: { en: 'Fold reflections away', zh: '收起倒影' }, keys: 'Space' },
  ],
  touch: true,
  touchControls: [...PAD, { code: 'Space', label: { en: 'Fold away', zh: '收起' }, side: 'right' }],
  audio: {
    wave: 'triangle',
    pitch: 2,
    cues: {
      petal: [
        [990, 1480, 0.08, 'sine'],
        [1480, 1980, 0.1, 'sine', 0.05],
      ],
      fold: [[900, 360, 0.09, 'sine']],
      unfold: [[360, 900, 0.09, 'sine']],
      crack: [
        [2400, 500, 0.12],
        [1700, 240, 0.2, null, 0.05],
      ],
    },
  },
  signature: {
    name: { en: 'Many Selves', zh: '千面之身' },
    description: {
      en: 'Up to ten mirrored sparks move as one. Unfolded they gather double light, folded only the real spark can be hit.',
      zh: '最多十个镜像火花同步移动。展开时收集双倍的光，收起时只有真身会被击中。',
    },
  },
};
export const LEVEL_COUNT = 20,
  RADIUS = 146;
export const NAMES = nameList(
  'Two Mirrors|双镜;Rose Window|玫瑰窗;Paper Lantern|纸灯笼;Glass Moth|玻璃蛾;Amber Room|琥珀厅;Three Mirrors|三镜;Snow Lotus|雪莲;Peacock|孔雀;Tide Pool|潮池;Bee Garden|蜂园;Four Mirrors|四镜;Night Market|夜市;Coral Crown|珊瑚冠;Opal Rain|蛋白石雨;Silk Road|丝绸之路;Five Mirrors|五镜;Comet Lace|彗星蕾丝;Phoenix|凤凰;Cathedral|穹顶;The Heart|万花之心',
);
const HINTS = {
  0: {
    en: 'Touch the petals with yourself or any reflection. Dodge the glass.',
    zh: '用真身或任意倒影触碰花瓣，躲开碎玻璃。',
  },
  1: {
    en: 'Hold Space to fold your reflections away while glass flies past.',
    zh: '碎玻璃飞过时按住空格，把倒影收起来。',
  },
  5: { en: 'Another mirror: six of you now.', zh: '又多了一面镜子，现在有六个你。' },
  7: { en: 'Some glass now flies in a curve.', zh: '有些碎玻璃会沿弧线飞行。' },
};
const PALETTES = [
  ['#ff5d8f', '#ffb347', '#7de2d1', '#5b5bd6', '#f7f0c6'],
  ['#ff7a59', '#ffd166', '#3bc9db', '#9b5de5', '#fef9ef'],
  ['#e84a8a', '#38d9a9', '#ffe066', '#4263eb', '#fff0f6'],
  ['#fa5252', '#fcc419', '#20c997', '#7950f2', '#e3fafc'],
];
export const patternRules = (index) => ({
  mirrors: 2 + Math.floor(index / 5),
  quota: 40 + index * 3,
  every: Math.max(0.62, 1.75 - index * 0.042),
  speed: 62 + index * 2.4,
  curve: index >= 7 ? 0.35 : 0,
});
export function reflections(x, y, mirrors) {
  const angle = Math.atan2(y, x),
    r = Math.hypot(x, y),
    result = [];
  for (let k = 0; k < mirrors; k++)
    for (const side of [1, -1]) {
      const a = side * angle + (k * TAU) / mirrors;
      result.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
  return result;
}
export function createPattern(index, { random, sound }) {
  const rules = patternRules(index),
    palette = PALETTES[index % PALETTES.length],
    sparks = new Sparks(110),
    petals = [],
    shards = [],
    tiles = Array.from({ length: 16 }, (_, i) => ({
      r: 14 + i * 8.6,
      a: random(),
      size: 14 + random() * 22,
      spin: (random() - 0.5) * 0.7,
      phase: random() * TAU,
      color: palette[i % palette.length],
    }));
  let x = 46,
    y = 22,
    vx = 0,
    vy = 0,
    open = 1,
    folded = false,
    lives = 4,
    safe = 1.5,
    light = 0,
    time = 0,
    shardIn = 2.4,
    cuts = 0,
    combo = 0,
    comboLeft = 0,
    points = 0,
    shake = 0;
  const bodies = () => (folded ? [{ x, y }] : reflections(x, y, rules.mirrors));
  const addPetal = () => {
    const all = bodies();
    let px, py;
    for (let tries = 0; tries < 30; tries++) {
      const a = random() * TAU,
        r = 28 + Math.sqrt(random()) * 98;
      px = Math.cos(a) * r;
      py = Math.sin(a) * r;
      if (all.every((b) => Math.hypot(b.x - px, b.y - py) > 34)) break;
    }
    petals.push({
      x: px,
      y: py,
      age: 0,
      life: 10,
      turn: random() * TAU,
      color: palette[Math.floor(random() * 3)],
    });
  };
  const addShard = () => {
    const a = random() * TAU,
      offset = (random() - 0.5) * 170,
      nx = -Math.cos(a),
      ny = -Math.sin(a),
      sx = -nx * RADIUS + -ny * offset * 0.4,
      sy = -ny * RADIUS + nx * offset * 0.4,
      tx = -ny * offset,
      ty = nx * offset,
      d = Math.hypot(tx - sx, ty - sy);
    shards.push({
      x: sx,
      y: sy,
      dx: (tx - sx) / d,
      dy: (ty - sy) / d,
      wait: 0.95,
      speed: rules.speed * (0.85 + random() * 0.4),
      bend: random() < 0.5 ? rules.curve * (random() < 0.5 ? 1 : -1) : 0,
      turn: random() * TAU,
      size: 8 + random() * 3,
    });
  };
  for (let i = 0; i < 3; i++) addPetal();
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    failText: {
      en: 'The last mirror broke. The pattern scatters.',
      zh: '最后一面镜子碎了，图案四散。',
    },
    update(dt, input) {
      time += dt;
      safe = Math.max(0, safe - dt);
      shake = Math.max(0, shake - dt * 3);
      comboLeft -= dt;
      if (comboLeft <= 0) combo = 0;
      const move = direction(input);
      let dx = move.x,
        dy = move.y;
      if (!move.any && input.pointer.down) {
        const px = input.pointer.x - 240 - x,
          py = input.pointer.y - 160 - y,
          d = Math.hypot(px, py);
        if (d > 3) {
          dx = (px / d) * Math.min(1, d / 18);
          dy = (py / d) * Math.min(1, d / 18);
        }
      }
      const speed = 138,
        grip = Math.min(1, dt * 11);
      vx += (dx * speed - vx) * grip;
      vy += (dy * speed - vy) * grip;
      x += vx * dt;
      y += vy * dt;
      const r = Math.hypot(x, y),
        limit = RADIUS - 9;
      if (r > limit) {
        x *= limit / r;
        y *= limit / r;
      }
      const want = input.held('Space');
      if (want !== folded) {
        folded = want;
        sound(want ? 'fold' : 'unfold');
      }
      open = clamp(open + (folded ? -dt * 9 : dt * 9), 0, 1);
      const all = bodies();
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        p.age += dt;
        p.turn += dt * 0.8;
        const hit = p.age > 0.5 && all.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < 13);
        if (hit) {
          light += folded ? 1 : 2;
          combo++;
          comboLeft = 2.2;
          points += (folded ? 10 : 20) + Math.min(combo, 10) * 2;
          sparks.burst(random, p.x, p.y, p.color, 9, 70, 0.6);
          sound('petal');
        }
        if (hit || p.age > p.life) petals.splice(i, 1);
      }
      while (petals.length < 3) addPetal();
      shardIn -= dt;
      if (shardIn <= 0) {
        addShard();
        shardIn = rules.every * (0.75 + random() * 0.5);
      }
      for (const s of shards) {
        s.turn += dt * 2.4;
        if (s.wait > 0) {
          s.wait -= dt;
          continue;
        }
        const c = Math.cos(s.bend * dt),
          q = Math.sin(s.bend * dt),
          ndx = s.dx * c - s.dy * q;
        s.dy = s.dx * q + s.dy * c;
        s.dx = ndx;
        s.x += s.dx * s.speed * dt;
        s.y += s.dy * s.speed * dt;
        if (safe <= 0 && all.some((b) => Math.hypot(b.x - s.x, b.y - s.y) < s.size + 3.5)) {
          lives--;
          cuts++;
          safe = 1.6;
          shake = 1;
          combo = 0;
          s.dead = true;
          sparks.burst(random, s.x, s.y, '#e9f7ff', 20, 120, 0.7);
          sound('crack');
        }
        if (Math.hypot(s.x, s.y) > RADIUS + 14) s.dead = true;
      }
      for (let i = shards.length - 1; i >= 0; i--) if (shards[i].dead) shards.splice(i, 1);
      sparks.update(dt);
      stage.score = points;
      stage.status = {
        en: `Light ${Math.min(light, rules.quota)}/${rules.quota} · Mirrors ${Math.max(lives, 0)}`,
        zh: `光 ${Math.min(light, rules.quota)}/${rules.quota} · 镜子 ${Math.max(lives, 0)}`,
      };
      if (lives <= 0) stage.outcome = 'fail';
      else if (light >= rules.quota) {
        stage.score += lives * 100;
        stage.outcome = 'clear';
      }
    },
    draw(ctx) {
      drawScope(ctx, tiles, rules.mirrors, time, clamp(light / rules.quota, 0, 1), palette);
      ctx.save();
      ctx.translate(240 + Math.sin(time * 70) * shake * 4, 160 + Math.cos(time * 83) * shake * 3);
      for (const p of petals) {
        const grow = Math.min(1, p.age * 3) * Math.min(1, (p.life - p.age) * 1.2);
        glow(ctx, p.x, p.y, 17, p.color, 0.45 * grow);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.turn);
        ctx.scale(grow, grow);
        ctx.fillStyle = mix(p.color, '#ffffff', 0.35);
        for (let k = 0; k < 5; k++) {
          ctx.rotate(TAU / 5);
          ctx.beginPath();
          ctx.ellipse(0, -5, 2.9, 4.8, 0, 0, TAU);
          ctx.fill();
        }
        disc(ctx, 0, 0, 2.5, '#fffbe0');
        ctx.restore();
      }
      for (const s of shards) {
        if (s.wait > 0) {
          ctx.strokeStyle = rgba('#ff6b6b', 0.25 + 0.3 * Math.sin(time * 15) ** 2);
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x + s.dx * 70, s.y + s.dy * 70);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.turn);
        ctx.fillStyle = rgba('#e6f6ff', s.wait > 0 ? 0.45 : 0.92);
        ctx.strokeStyle = '#ff5964';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.size * 1.35, 0);
        ctx.lineTo(-s.size * 0.7, s.size * 0.85);
        ctx.lineTo(-s.size * 0.35, -s.size * 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      const blink = safe > 0 && Math.sin(time * 26) < -0.2;
      if (open > 0.02 && !blink)
        for (const b of reflections(x, y, rules.mirrors)) {
          const bx = lerp(x, b.x, open),
            by = lerp(y, b.y, open);
          glow(ctx, bx, by, 15, '#bfe9ff', 0.5 * open);
          disc(ctx, bx, by, 4.6, rgba('#e8f8ff', open));
        }
      if (!blink) {
        glow(ctx, x, y, 21, '#fff1b8', 0.9);
        disc(ctx, x, y, 5.8, '#ffffff');
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(x, y, 8.5, 0, TAU);
        ctx.stroke();
      }
      sparks.draw(ctx);
      ctx.restore();
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(28, 100 + i * 32);
        ctx.fillStyle = i < lives ? mix(palette[i], '#ffffff', 0.25) : rgba('#ffffff', 0.1);
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.quadraticCurveTo(10, 0, 0, 12);
        ctx.quadraticCurveTo(-10, 0, 0, -12);
        ctx.fill();
        ctx.restore();
      }
    },
    snapshot: () => ({
      time,
      x,
      y,
      light,
      quota: rules.quota,
      lives,
      mirrors: rules.mirrors,
      folded,
      cuts,
      safe,
      petals: petals.map((p) => ({ x: p.x, y: p.y, age: p.age })),
      shards: shards.map((s) => ({
        x: s.x,
        y: s.y,
        dx: s.dx,
        dy: s.dy,
        speed: s.speed,
        size: s.size,
        wait: s.wait,
      })),
    }),
  };
  return stage;
}
function drawScope(ctx, tiles, mirrors, time, bloom, palette) {
  const g = ctx.createRadialGradient(240, 160, 30, 240, 160, 300);
  g.addColorStop(0, '#2a1845');
  g.addColorStop(1, '#0b0718');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 320);
  ctx.save();
  ctx.translate(240, 160);
  ctx.beginPath();
  ctx.arc(0, 0, RADIUS, 0, TAU);
  ctx.fillStyle = '#160d2b';
  ctx.fill();
  ctx.clip();
  const wedge = Math.PI / mirrors;
  for (let k = 0; k < mirrors * 2; k++) {
    ctx.save();
    ctx.rotate(Math.floor((k + 1) / 2) * 2 * wedge);
    if (k % 2) ctx.scale(1, -1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, RADIUS, 0, wedge);
    ctx.closePath();
    ctx.clip();
    for (const t of tiles) {
      const a = (t.a + 0.12 * Math.sin(time * 0.4 + t.phase)) * wedge,
        spin = t.phase + time * t.spin;
      ctx.fillStyle = rgba(t.color, 0.09 + 0.3 * bloom);
      ctx.strokeStyle = rgba('#ffffff', 0.05 + 0.15 * bloom);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let v = 0; v < 3; v++) {
        const q = spin + (v * TAU) / 3;
        ctx.lineTo(
          Math.cos(a) * t.r + Math.cos(q) * t.size,
          Math.sin(a) * t.r + Math.sin(q) * t.size,
        );
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#3b2660';
  ctx.beginPath();
  ctx.arc(240, 160, RADIUS + 5, 0, TAU);
  ctx.stroke();
  if (bloom > 0) {
    ctx.strokeStyle = mix(palette[1], '#ffffff', 0.25);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(240, 160, RADIUS + 5, -Math.PI / 2, -Math.PI / 2 + TAU * bloom);
    ctx.stroke();
  }
}
const SELECT_TILES = Array.from({ length: 16 }, (_, i) => ({
  r: 14 + i * 8.6,
  a: (i * 0.37) % 1,
  size: 16 + ((i * 7) % 20),
  spin: 0,
  phase: i,
  color: PALETTES[0][i % 5],
}));
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    theme: {
      panel: '#170c2c',
      ink: '#f4ecff',
      accent: '#ffd166',
      font: 'system-ui, "PingFang SC", sans-serif',
    },
    clearText: { en: 'The pattern blooms', zh: '图案绽放' },
    winText: {
      en: 'Every pattern blooms. You found the heart of the glass.',
      zh: '所有图案都已绽放，你找到了万花之心。',
    },
    backdrop: (ctx) => drawScope(ctx, SELECT_TILES, 5, 0, 1, PALETTES[0]),
    start: (index) => createPattern(index, { random: env.random, sound: env.sound }),
  });
}
