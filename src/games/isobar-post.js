import { clamp } from '../shared/utils.js';
import { createCampaign, direction, nameList, PAD } from '../shared/campaign.js';
import { Sparks, TAU, curve, disc, glow, label, mix, rgba, roundRect } from '../shared/smooth.js';
import { LEVELS } from './isobar-post-levels.js';
import { MAP_BOTTOM, REACH, advance, fly, launch, windAt } from './isobar-post-wind.js';

export const meta = {
  id: 'isobar-post',
  art: 'smooth',
  name: { en: 'Isobar Post', zh: '等压线邮局' },
  description: {
    en: 'The mail balloon has no engine. Place high and low pressure on the weather map, read the wind they make, and let the sky carry the post home.',
    zh: '邮政气球没有引擎。在天气图上放置高压和低压，读懂它们形成的风，让天空把邮件送到家。',
  },
  genre: 'puzzle',
  players: '1',
  keys: [
    { label: { en: 'Move a pressure system', zh: '移动气压系统' }, keys: 'Drag, or Arrows / WASD' },
    { label: { en: 'Choose a system', zh: '选择系统' }, keys: 'Q / E' },
    { label: { en: 'Launch or recall', zh: '放飞或召回' }, keys: 'Space' },
  ],
  touch: true,
  touchControls: [
    ...PAD,
    { code: 'KeyE', label: { en: 'Next', zh: '下一个' }, side: 'right' },
    { code: 'Space', label: { en: 'Launch', zh: '放飞' }, side: 'right' },
  ],
  audio: {
    wave: 'sine',
    pitch: 1.2,
    cues: {
      launch: [
        [260, 520, 0.3, 'triangle'],
        [520, 780, 0.3, 'sine', 0.2],
      ],
      post: [
        [988, 988, 0.09],
        [1319, 1319, 0.18, null, 0.08],
      ],
      sink: [[500, 160, 0.4, 'triangle']],
    },
  },
  signature: {
    name: { en: 'Make the Weather', zh: '呼风唤雨' },
    description: {
      en: 'Highs turn the wind clockwise and push outward. Lows turn it the other way and pull in. The dotted forecast shows how the flight begins.',
      zh: '高压让风顺时针旋转并向外推，低压让风反向旋转并向内吸。虚线预报会显示飞行的开头。',
    },
  },
};
export const LEVEL_COUNT = LEVELS.length;
export const NAMES = nameList(
  'Fair Weather|晴天;Low Tide Low|低压初现;Two Fronts|两道锋面;Hill Country|丘陵;Village Stop|村庄停靠;Trade Wind|信风;Twin Highs|双高压;Westerlies|西风带;Resident Low|常驻低压;Mountain Post|山间邮路;Three Systems|三个系统;Double Low|双低压;Two Villages|两座村庄;Crowded Sky|拥挤的天空;Headwind|逆风;Four Corners|四方;Express Mail|特快邮件;Jet Stream|急流;Alpine Round|阿尔卑斯巡回;The Long Letter|长长的信',
);
const HINTS = {
  0: {
    en: 'Drag the red High onto the map, watch the dotted path, then press Launch.',
    zh: '把红色高压拖到地图上，观察虚线路径，然后点“放飞”。',
  },
  1: { en: 'A blue Low spins the other way.', zh: '蓝色低压的旋转方向相反。' },
  3: {
    en: 'From here the forecast shows only the start of the flight. Read the wind arrows for the rest.',
    zh: '从这里开始，预报只显示飞行的开头，其余要靠风向箭头判断。',
  },
  4: {
    en: 'Fly through every village before the post office.',
    zh: '到达邮局前必须飞过每座村庄。',
  },
  5: {
    en: 'A steady wind now blows across the whole map.',
    zh: '现在有一股恒定的风吹过整张地图。',
  },
  8: { en: 'Grey systems belong to the sky and cannot move.', zh: '灰色系统属于天空，无法移动。' },
};
export const forecastTime = (index) => (index < 3 ? 25 : Math.max(3, 5.4 - index * 0.13));
const BUTTON = { x: 424, y: 298, w: 92, h: 30 };
const WORDS = {
  peak: ['The balloon met a mountain. Adjust and try again.', '气球撞上了山峰，调整后再试一次。'],
  lost: ['Blown off the map. Adjust and try again.', '气球被吹出地图，调整后再试一次。'],
  calm: ['The wind ran out of ideas. Try a new forecast.', '风停滞了，换个天气试试。'],
};
export function createChart(index, { random, sound }) {
  const level = LEVELS[index],
    kinds = [...level.systems],
    sparks = new Sparks(70),
    movable = kinds.map((kind, i) => ({ kind, x: 40 + i * 48, y: 298 }));
  let chosen = 0,
    dragging = false,
    balloon = null,
    trail = [],
    flights = 0,
    time = 0,
    forecast = null,
    notice = null,
    home = 0;
  const systems = () => [...level.fixed, ...movable];
  const refresh = () => {
    const result = fly(level, systems(), forecastTime(index));
    forecast = result.path.filter((_, i) => i % 5 === 0);
  };
  refresh();
  const toggle = () => {
    if (balloon) {
      balloon = null;
      notice = null;
      sound('move');
      return;
    }
    balloon = launch(level);
    trail = [];
    flights++;
    dragging = false;
    sound('launch');
  };
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    say: (en) => en,
    update(dt, input) {
      time += dt;
      sparks.update(dt, 20);
      if (notice && (notice.age += dt) > 3.4) notice = null;
      stage.status = {
        en: balloon
          ? 'In flight · Space recalls'
          : `Flights ${flights} · Set the weather, then launch`,
        zh: balloon ? '飞行中 · 空格召回' : `已飞 ${flights} 次 · 布置天气后放飞`,
      };
      if (home) {
        home += dt;
        if (home > 1.1) {
          stage.score = Math.max(80, 320 - (flights - 1) * 20) + level.posts.length * 40;
          stage.outcome = 'clear';
        }
        return;
      }
      const p = input.pointer,
        onButton =
          p.clicked &&
          Math.abs(p.x - BUTTON.x) < BUTTON.w / 2 + 6 &&
          Math.abs(p.y - BUTTON.y) < BUTTON.h / 2 + 6;
      if (input.pressed('Space', 'Enter') || onButton) return toggle();
      if (balloon) return flyOn(dt);
      if (input.pressed('KeyE')) chosen = (chosen + 1) % movable.length;
      if (input.pressed('KeyQ')) chosen = (chosen + movable.length - 1) % movable.length;
      if (p.clicked) {
        let best = 34;
        movable.forEach((s, i) => {
          const d = Math.hypot(p.x - s.x, p.y - s.y);
          if (d < best) {
            best = d;
            chosen = i;
            dragging = true;
          }
        });
        if (dragging) sound('move');
      }
      const current = movable[chosen],
        old = current.x * 1000 + current.y;
      if (!p.down) dragging = false;
      if (dragging) {
        current.x = clamp(p.x, 12, 468);
        current.y = clamp(p.y, 14, 304);
        if (current.y > MAP_BOTTOM - 8 && current.x > 366) current.y = MAP_BOTTOM - 8;
      }
      const move = direction(input);
      if (move.any) {
        if (current.y > MAP_BOTTOM - 8 && move.y < 0) current.y = MAP_BOTTOM - 8;
        current.x = clamp(current.x + move.x * 74 * dt, 12, 468);
        current.y = clamp(
          current.y + move.y * 74 * dt,
          14,
          current.y > MAP_BOTTOM ? 304 : MAP_BOTTOM - 8,
        );
      }
      if (old !== current.x * 1000 + current.y) refresh();
    },
    draw,
    snapshot: () => ({
      time,
      systems: movable.map(({ kind, x, y }) => ({ kind, x, y })),
      chosen,
      flights,
      flying: !!balloon,
      balloon: balloon && { x: balloon.x, y: balloon.y, visited: balloon.visited },
      notice: notice?.kind ?? null,
      home: home > 0,
      forecastEnd: forecast.at(-1),
    }),
  };
  function flyOn(dt) {
    const steps = Math.max(1, Math.round(dt * 120)),
      visited = balloon.visited;
    for (let i = 0; i < steps && !balloon.result; i++) advance(level, systems(), balloon);
    if (balloon.visited !== visited) {
      sound('post');
      sparks.burst(random, balloon.x, balloon.y, '#f2a541', 14, 60, 0.7);
    }
    const last = trail.at(-1);
    if (!last || Math.hypot(last[0] - balloon.x, last[1] - balloon.y) > 4)
      trail.push([balloon.x, balloon.y]);
    if (trail.length > 700) trail.shift();
    if (balloon.result === 'home') {
      home = 0.01;
      sound('post');
      sparks.burst(random, balloon.x, balloon.y, '#e4572e', 26, 100, 1);
    } else if (balloon.result) {
      notice = { kind: balloon.result, age: 0 };
      sound('sink');
      balloon = null;
    }
  }
  function draw(ctx) {
    drawMap(ctx, index);
    drawIsobars(ctx, systems());
    ctx.lineWidth = 1.5;
    for (let gy = 24; gy < MAP_BOTTOM; gy += 28)
      for (let gx = 20 + ((gy / 28) % 2) * 6; gx < 476; gx += 30) {
        const [u, v] = windAt(level, systems(), gx, gy),
          speed = Math.hypot(u, v);
        if (speed < 2) continue;
        const size = Math.min(11, 3 + speed * 0.16),
          drift = ((time * speed * 0.35 + gx * 7 + gy * 3) % 12) - 6,
          x = gx + (u / speed) * drift,
          y = gy + (v / speed) * drift,
          alpha = clamp(speed / 55, 0.12, 0.62) * (1 - Math.abs(drift) / 9);
        ctx.strokeStyle = rgba('#31597a', alpha);
        ctx.beginPath();
        ctx.moveTo(x - (u / speed) * size, y - (v / speed) * size);
        ctx.lineTo(x + (u / speed) * size, y + (v / speed) * size);
        ctx.lineTo(
          x + (u / speed) * (size - 4) - (v / speed) * 2.6,
          y + (v / speed) * (size - 4) + (u / speed) * 2.6,
        );
        ctx.stroke();
      }
    for (const [x, y, r] of level.peaks) drawPeak(ctx, x, y, r);
    level.posts.forEach(([x, y], i) =>
      drawVillage(ctx, x, y, balloon && balloon.visited & (1 << i), time),
    );
    drawOffice(ctx, ...level.goal, time);
    drawPad(ctx, ...level.start);
    if (!balloon && !home && forecast.length > 2) {
      ctx.strokeStyle = '#c2412d';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([2, 7]);
      curve(ctx, forecast);
      ctx.stroke();
      ctx.setLineDash([]);
      const [ex, ey] = forecast.at(-1);
      disc(ctx, ex, ey, 3.4, '#c2412d');
    }
    if (trail.length > 2) {
      ctx.strokeStyle = rgba('#c2412d', balloon || home ? 0.7 : 0.25);
      ctx.lineWidth = 2;
      curve(ctx, trail);
      ctx.stroke();
    }
    ctx.fillStyle = '#f6ecd6';
    ctx.fillRect(0, MAP_BOTTOM, 480, 320 - MAP_BOTTOM);
    ctx.strokeStyle = '#31597a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, MAP_BOTTOM);
    ctx.lineTo(480, MAP_BOTTOM);
    ctx.stroke();
    level.fixed.forEach((s) => drawSystem(ctx, s, false, true, time));
    movable.forEach((s, i) => drawSystem(ctx, s, i === chosen && !balloon, false, time));
    const at = balloon ?? { x: level.start[0], y: level.start[1] };
    if (!home) drawBalloon(ctx, at.x, at.y, time, balloon ? 1 : 0.85);
    else drawBalloon(ctx, level.goal[0], level.goal[1] - 8, time, 1 - home * 0.3);
    sparks.draw(ctx);
    ctx.fillStyle = balloon ? '#31597a' : '#c2412d';
    roundRect(ctx, BUTTON.x - BUTTON.w / 2, BUTTON.y - BUTTON.h / 2, BUTTON.w, BUTTON.h, 15);
    ctx.fill();
    label(
      ctx,
      balloon ? stage.say('Recall', '召回') : stage.say('Launch', '放飞'),
      BUTTON.x,
      BUTTON.y + 1,
      {
        size: 15,
        align: 'center',
        color: '#fff8e8',
        weight: 700,
        font: 'Georgia, "Songti SC", serif',
      },
    );
    if (notice)
      label(ctx, stage.say(...WORDS[notice.kind]), 40 + movable.length * 48, 298, {
        size: 11,
        color: rgba('#7d2a1c', clamp((3.4 - notice.age) * 2, 0, 1)),
      });
  }
  return stage;
}
function drawMap(ctx, index) {
  ctx.fillStyle = '#cfe3e6';
  ctx.fillRect(0, 0, 480, 320);
  const land = (cx, cy, rx, ry, seed, color) => {
    ctx.fillStyle = color;
    curve(
      ctx,
      Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * TAU,
          k = 1 + 0.18 * Math.sin(i * 2.3 + seed) + 0.1 * Math.cos(i * 4.1 + seed * 2);
        return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
      }),
      true,
    );
    ctx.fill();
  };
  const s = index * 1.7;
  land(120 + 30 * Math.sin(s), 130, 150, 104, s, '#eddfb8');
  land(368 + 20 * Math.cos(s), 172, 128, 92, s + 2, '#e6e3bd');
  land(120 + 30 * Math.sin(s), 130, 118, 76, s, '#e2d9a6');
  land(368 + 20 * Math.cos(s), 172, 92, 62, s + 2, '#d6dcab');
  ctx.strokeStyle = rgba('#31597a', 0.12);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    ctx.moveTo(i * 80, 0);
    ctx.quadraticCurveTo(i * 80 + (i - 3) * 9, 140, i * 80, 276);
    ctx.moveTo(0, i * 52);
    ctx.quadraticCurveTo(240, i * 52 + 14, 480, i * 52);
  }
  ctx.stroke();
}
function drawIsobars(ctx, systems) {
  for (const s of systems) {
    if (s.y > MAP_BOTTOM) continue;
    const color = s.kind === 'H' ? '#c2412d' : '#2867a8';
    glow(ctx, s.x, s.y, REACH * 1.5, color, 0.2);
    ctx.lineWidth = 1.3;
    for (let ring = 1; ring < 5; ring++) {
      ctx.strokeStyle = rgba(color, 0.55 - ring * 0.1);
      curve(
        ctx,
        Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * TAU;
          let pull = 0;
          for (const o of systems) {
            if (o === s || o.y > MAP_BOTTOM) continue;
            const dx = o.x - s.x,
              dy = o.y - s.y,
              d = Math.hypot(dx, dy) || 1;
            pull +=
              ((Math.cos(a) * dx + Math.sin(a) * dy) / d) *
              (o.kind === s.kind ? 0.22 : -0.22) *
              Math.min(1, 80 / d);
          }
          const r = ring * 22 * (1 + pull * ring * 0.3);
          return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * 0.94];
        }),
        true,
      );
      ctx.stroke();
    }
  }
}
function drawSystem(ctx, s, active, fixed, time) {
  const color = fixed ? '#77818a' : s.kind === 'H' ? '#c2412d' : '#2867a8',
    spin = (s.kind === 'H' ? 1 : -1) * time * 0.9;
  if (active) {
    ctx.strokeStyle = rgba('#1d2f3f', 0.55 + 0.3 * Math.sin(time * 5));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 22, 0, TAU);
    ctx.stroke();
  }
  disc(ctx, s.x, s.y + 2, 16, rgba('#1d2f3f', 0.2));
  disc(ctx, s.x, s.y, 16, color);
  ctx.strokeStyle = '#fff8e8';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 2; i++) {
    const a = spin + i * Math.PI,
      dir = s.kind === 'H' ? 1 : -1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 12.5, a, a + dir * 1.7, dir < 0);
    ctx.stroke();
    const e = a + dir * 1.7;
    disc(ctx, s.x + Math.cos(e) * 12.5, s.y + Math.sin(e) * 12.5, 2, '#fff8e8');
  }
  label(ctx, s.kind, s.x, s.y + 1, {
    size: 15,
    align: 'center',
    color: '#fff8e8',
    weight: 800,
    font: 'Georgia, serif',
  });
}
function drawPeak(ctx, x, y, r) {
  disc(ctx, x, y, r + 3, rgba('#8a6f4a', 0.2));
  for (const [ox, oy, k, tone] of [
    [-0.42, 0.5, 0.72, '#a58a60'],
    [0.4, 0.56, 0.78, '#94794f'],
    [0, 0.72, 1.12, '#7f6643'],
  ]) {
    const bx = x + ox * r,
      by = y + oy * r,
      h = r * 1.35 * k,
      w = r * 0.72 * k;
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(bx - w, by);
    ctx.lineTo(bx, by - h);
    ctx.lineTo(bx + w, by);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.34, by - h * 0.66);
    ctx.lineTo(bx, by - h);
    ctx.lineTo(bx + w * 0.34, by - h * 0.66);
    ctx.lineTo(bx + w * 0.1, by - h * 0.58);
    ctx.lineTo(bx - w * 0.08, by - h * 0.68);
    ctx.fill();
  }
}
function drawVillage(ctx, x, y, visited, time) {
  ctx.strokeStyle = visited ? '#4c8a4a' : rgba('#d98324', 0.7 + 0.3 * Math.sin(time * 3));
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, TAU);
  ctx.stroke();
  for (const [ox, oy, tone] of [
    [-6, 3, '#e8b04e'],
    [5, 5, '#d98324'],
    [0, -3, '#f0c877'],
  ]) {
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(x + ox - 4, y + oy - 2, 8, 6);
    ctx.fillStyle = visited ? '#4c8a4a' : tone;
    ctx.beginPath();
    ctx.moveTo(x + ox - 5.5, y + oy - 2);
    ctx.lineTo(x + ox, y + oy - 7);
    ctx.lineTo(x + ox + 5.5, y + oy - 2);
    ctx.fill();
  }
}
function drawOffice(ctx, x, y, time) {
  ctx.strokeStyle = rgba('#c2412d', 0.5 + 0.35 * Math.sin(time * 3));
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#fff8e8';
  roundRect(ctx, x - 11, y - 7, 22, 15, 2);
  ctx.fill();
  ctx.strokeStyle = '#c2412d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 6);
  ctx.lineTo(x, y + 2);
  ctx.lineTo(x + 10, y - 6);
  ctx.stroke();
}
function drawPad(ctx, x, y) {
  ctx.strokeStyle = '#1d2f3f';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
}
function drawBalloon(ctx, x, y, time, scale) {
  ctx.fillStyle = rgba('#1d2f3f', 0.18);
  ctx.beginPath();
  ctx.ellipse(x + 7, y + 15, 9, 4, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 2.2) * 1.4);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(-3.5, 8);
  ctx.bezierCurveTo(-18, -4, -13, -23, 0, -23);
  ctx.bezierCurveTo(13, -23, 18, -4, 3.5, 8);
  ctx.closePath();
  ctx.fillStyle = '#c2412d';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#fff1d0';
  for (const [a, w] of [
    [-9.5, 4.5],
    [-2.3, 4.6],
    [5, 4.5],
  ])
    ctx.fillRect(a, -24, w, 34);
  ctx.restore();
  ctx.strokeStyle = mix('#c2412d', '#1d2f3f', 0.5);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#7b4a2d';
  roundRect(ctx, -4, 10, 8, 6.5, 1.5);
  ctx.fill();
  ctx.restore();
}
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    dismissIntro: true,
    introBottom: 70,
    theme: {
      panel: '#24455f',
      ink: '#fdf3dc',
      accent: '#ffcf70',
      font: 'Georgia, "Songti SC", serif',
    },
    clearText: { en: 'Letter delivered', zh: '信件已送达' },
    winText: {
      en: 'Every letter found its door. The sky works for you now.',
      zh: '每封信都找到了家门，天空已听你调遣。',
    },
    backdrop: (ctx) => {
      drawMap(ctx, 3);
      drawIsobars(ctx, [
        { kind: 'H', x: 90, y: 110 },
        { kind: 'L', x: 392, y: 190 },
      ]);
    },
    start: (index) => {
      const stage = createChart(index, { random: env.random, sound: env.sound });
      stage.say = env.t;
      return stage;
    },
  });
}
