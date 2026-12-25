import { clamp } from '../shared/utils.js';
import { createCampaign, createPointerFocus, nameList } from '../shared/campaign.js';
import { Sparks, TAU, disc, glow, label, mix, rgba, vertical } from '../shared/smooth.js';

export const meta = {
  id: 'beacon-bay',
  art: 'smooth',
  name: { en: 'Beacon Bay', zh: '灯塔湾' },
  description: {
    en: 'Ships cannot see dark rocks. Sweep your lighthouse beam across the reef: every rock you touch keeps glowing for a few seconds, and captains steer around what they can see.',
    zh: '船只看不见黑暗中的礁石。用灯塔光束扫过礁群，被照到的礁石会继续发光几秒，船长会绕开看得见的礁石。',
  },
  genre: 'arcade',
  players: '1',
  keys: [
    {
      label: { en: 'Turn the beam', zh: '转动光束' },
      keys: { en: 'Left / Right, A / D or point', zh: '← / →、A / D 或指向目标' },
    },
    {
      label: { en: 'Focus: narrow and far', zh: '聚焦：又窄又远' },
      keys: { en: 'Hold Space', zh: '按住空格' },
    },
  ],
  touch: true,
  touchControls: [
    { code: 'ArrowLeft', label: { en: '⟲ Turn', zh: '⟲ 转' }, side: 'left' },
    { code: 'ArrowRight', label: { en: 'Turn ⟳', zh: '转 ⟳' }, side: 'left' },
    { code: 'Space', label: { en: 'Focus', zh: '聚焦' }, side: 'right' },
  ],
  audio: {
    wave: 'sine',
    pitch: 0.9,
    cues: {
      bell: [
        [784, 780, 0.25],
        [1175, 1170, 0.3, null, 0.12],
      ],
      wreck: [
        [160, 50, 0.4, 'sawtooth'],
        [90, 40, 0.4, 'triangle', 0.15],
      ],
      banish: [[700, 180, 0.4, 'triangle']],
    },
  },
  signature: {
    name: { en: 'Afterglow', zh: '余辉' },
    description: {
      en: 'Lit rocks hold their glow after the beam moves on. Read which ship needs which rock next and keep the whole reef alive.',
      zh: '光束离开后，礁石仍会保留余辉。判断哪艘船接下来需要哪块礁石，让整片礁群保持明亮。',
    },
  },
};
export const LEVEL_COUNT = 20,
  TOWER = { x: 240, y: 164 };
export const NAMES = nameList(
  'First Watch|初次值夜;Herring Run|鲱鱼汛;The Narrows|窄水道;Mail Boats|邮船;Half Moon|半月;The Pale Ship|苍白之船;Regatta|帆船赛;Black Teeth|黑牙礁;Spring Tide|大潮;Smugglers|走私客;Sea Fog|海雾;Long Night|长夜;Ferry Strike|渡轮罢工;Drowned Bell|沉钟;Two Phantoms|双幽灵;Whale Road|鲸路;Equinox|昼夜平分;Wreckers|劫船者;Winter Convoy|冬季船队;Dawn at Last|终见黎明',
);
const HINTS = {
  0: {
    en: 'Light the rocks ahead of each ship. A lit rock keeps glowing for a while.',
    zh: '照亮船只前方的礁石，被照过的礁石会亮一阵子。',
  },
  1: {
    en: 'Hold Space to focus the beam and reach far rocks.',
    zh: '按住空格聚焦光束，照到远处的礁石。',
  },
  5: {
    en: 'Phantoms hunt ships. Hold the beam on one until it fades.',
    zh: '幽灵船会追捕船只，用光束持续照射直到它消散。',
  },
  10: { en: 'Fog drinks the glow twice as fast.', zh: '雾气会让余辉消退得更快。' },
};
export const nightRules = (index) => ({
  rocks: Math.min(12, 5 + Math.floor(index * 0.42)),
  ships: 7 + Math.floor(index * 0.65),
  every: Math.max(3.7, 6.4 - index * 0.14),
  speed: 25 + index * 0.55,
  glow: Math.max(4.6, 7 - index * 0.12),
  phantomEvery: index >= 5 ? Math.max(11, 20 - index * 0.5) : Infinity,
  fog: index >= 10 ? 2 : 0,
  hulls: 3,
});
export const beamShape = (focus) => ({
  half: 0.4 - focus * 0.27,
  reach: 152 + focus * 158,
});
const angleGap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const inBeam = (x, y, angle, focus) => {
  const { half, reach } = beamShape(focus),
    dx = x - TOWER.x,
    dy = y - TOWER.y;
  return Math.hypot(dx, dy) < reach && Math.abs(angleGap(Math.atan2(dy, dx), angle)) < half + 0.02;
};
export function createNight(index, { random, sound }) {
  const rules = nightRules(index),
    rocks = [],
    ships = [],
    phantoms = [],
    fog = [],
    sparks = new Sparks(90);
  for (let tries = 0; rocks.length < rules.rocks && tries < 4000; tries++) {
    const x = 60 + random() * 360,
      y = 38 + random() * 246,
      room = tries < 2000 ? 62 : 48;
    if (Math.hypot(x - TOWER.x, y - TOWER.y) < 68) continue;
    if (rocks.some((r) => Math.hypot(r.x - x, r.y - y) < room)) continue;
    rocks.push({
      x,
      y,
      glow: 0,
      r: 10 + random() * 3,
      points: Array.from({ length: 9 }, () => 0.78 + random() * 0.4),
    });
  }
  for (let i = 0; i < rules.fog; i++)
    fog.push({ x: 120 + random() * 240, y: 70 + random() * 180, r: 62, vx: 7 + random() * 5 });
  const followPointer = createPointerFocus();
  let angle = -Math.PI / 2,
    focus = 0,
    time = 0,
    spawnIn = 1.2,
    spawned = 0,
    saved = 0,
    wrecks = 0,
    banished = 0,
    phantomIn = rules.phantomEvery * 0.55;
  const spawnShip = () => {
    const target = rocks[Math.floor(random() * rocks.length)],
      left = random() < 0.5;
    let y0 = 30 + random() * 260;
    const x0 = left ? -14 : 494,
      far = left ? 520 : -40,
      slope = (target.y + (random() - 0.5) * 8 - y0) / (target.x - x0);
    let goalY = y0 + slope * (far - x0);
    if (goalY < 26 || goalY > 294) {
      goalY = clamp(goalY, 26, 294);
      y0 = clamp(goalY - ((goalY - target.y) / (far - target.x)) * (far - x0), 26, 294);
    }
    ships.push({
      x: x0,
      y: y0,
      goalX: far,
      goalY,
      heading: Math.atan2(target.y - y0, target.x - x0),
      speed: rules.speed * (0.88 + random() * 0.24),
      hue: ['#f6b35c', '#e8705a', '#7fd1c7', '#f3e3b3'][spawned % 4],
      alarm: 0,
    });
    spawned++;
  };
  const sink = (ship) => {
    if (ship.done) return;
    ship.done = true;
    wrecks++;
    sound('wreck');
    sparks.burst(random, ship.x, ship.y, '#ffb37a', 20, 80, 1);
  };
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    failText: {
      en: 'Three hulls on the rocks. The bay goes quiet.',
      zh: '三艘船触礁，海湾陷入沉寂。',
    },
    update(dt, input) {
      time += dt;
      const turn =
        (input.held('ArrowRight', 'KeyD') ? 1 : 0) - (input.held('ArrowLeft', 'KeyA') ? 1 : 0);
      focus = clamp(focus + (input.held('Space') ? dt * 5 : -dt * 5), 0, 1);
      const rate = 3.6 - focus * 1.1;
      const aimed = followPointer(input.pointer, turn !== 0);
      if (turn) angle += turn * rate * dt;
      else if (aimed) {
        const dx = input.pointer.x - TOWER.x,
          dy = input.pointer.y - TOWER.y;
        if (Math.hypot(dx, dy) > 12)
          angle += clamp(angleGap(Math.atan2(dy, dx), angle), -rate * 1.5 * dt, rate * 1.5 * dt);
      }
      angle = angleGap(angle, 0);
      for (const f of fog) {
        f.x += f.vx * dt;
        if (f.x > 540) f.x = -60;
      }
      for (const r of rocks) {
        const foggy = fog.some((f) => Math.hypot(f.x - r.x, f.y - r.y) < f.r);
        if (inBeam(r.x, r.y, angle, focus)) r.glow = 1;
        else r.glow = Math.max(0, r.glow - (dt / rules.glow) * (foggy ? 1.9 : 1));
      }
      spawnIn -= dt;
      if (spawnIn <= 0 && spawned < rules.ships) {
        spawnShip();
        spawnIn = rules.every * (0.8 + random() * 0.4);
      }
      for (const s of ships) moveShip(s, dt);
      movePhantoms(dt);
      for (let i = ships.length - 1; i >= 0; i--) if (ships[i].done) ships.splice(i, 1);
      sparks.update(dt);
      stage.score = saved * 100 + banished * 50;
      stage.status = {
        en: `Safe ${saved}/${rules.ships} · Hulls left ${Math.max(0, rules.hulls - wrecks)}`,
        zh: `安全 ${saved}/${rules.ships} · 剩余机会 ${Math.max(0, rules.hulls - wrecks)}`,
      };
      if (wrecks >= rules.hulls) stage.outcome = 'fail';
      else if (saved + wrecks >= rules.ships) {
        stage.score += (rules.hulls - wrecks) * 80;
        stage.outcome = 'clear';
      }
    },
    draw(ctx) {
      drawSea(ctx, time, index);
      drawBeam(ctx, angle, focus);
      for (const r of rocks) drawRock(ctx, r);
      for (const s of ships) drawShip(ctx, s, time);
      for (const p of phantoms) drawPhantom(ctx, p, time);
      for (const f of fog) glow(ctx, f.x, f.y, f.r * 1.35, '#b7c7dd', 0.34);
      drawTower(ctx, angle, focus);
      sparks.draw(ctx);
      for (let i = 0; i < rules.hulls; i++) {
        ctx.save();
        ctx.translate(26 + i * 24, 24);
        ctx.globalAlpha = i < rules.hulls - wrecks ? 1 : 0.2;
        ctx.fillStyle = '#ffe2a6';
        ctx.beginPath();
        ctx.moveTo(-9, 1);
        ctx.quadraticCurveTo(0, 9, 9, 1);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(7, -1);
        ctx.lineTo(0, -1);
        ctx.fill();
        ctx.restore();
      }
      label(ctx, `${saved} / ${rules.ships}`, 456, 24, {
        size: 16,
        align: 'right',
        color: '#ffe2a6',
        font: 'Georgia, "Songti SC", serif',
      });
    },
    snapshot: () => ({
      time,
      angle,
      focus,
      saved,
      wrecks,
      spawned,
      total: rules.ships,
      banished,
      glowTime: rules.glow,
      rocks: rocks.map(({ x, y, glow: g, r }) => ({ x, y, glow: g, r })),
      ships: ships.map(({ x, y, heading, speed, alarm }) => ({ x, y, heading, speed, alarm })),
      phantoms: phantoms.map(({ x, y, burn }) => ({ x, y, burn })),
    }),
  };
  function moveShip(s, dt) {
    let wish = Math.atan2(s.goalY - s.y, s.goalX - s.x),
      push = 0;
    s.alarm = 0;
    const avoid = (ox, oy, size) => {
      const dx = ox - s.x,
        dy = oy - s.y,
        d = Math.hypot(dx, dy),
        ahead = angleGap(Math.atan2(dy, dx), wish),
        clear = size + 15;
      if (d > 84 + size || Math.cos(ahead) < -0.1) return;
      const miss = Math.asin(clamp(clear / Math.max(d, clear), 0, 1));
      if (Math.abs(ahead) < miss) {
        const side = ahead > 0 ? -1 : 1,
          need = side * (miss - Math.abs(ahead));
        if (Math.abs(need) > Math.abs(push)) push = need;
      }
    };
    avoid(TOWER.x, TOWER.y, 25);
    for (const r of rocks) {
      const dx = r.x - s.x,
        dy = r.y - s.y,
        d = Math.hypot(dx, dy);
      if (r.glow > 0) avoid(r.x, r.y, r.r);
      else if (
        d < 95 &&
        Math.abs(angleGap(Math.atan2(dy, dx), s.heading)) < Math.asin(clamp((r.r + 8) / d, 0, 1))
      )
        s.alarm = 1 - d / 110;
      if (d < r.r + 5) sink(s);
    }
    wish += push * 1.25;
    s.heading += clamp(angleGap(wish, s.heading), -1.7 * dt, 1.7 * dt);
    s.x += Math.cos(s.heading) * s.speed * dt;
    s.y = clamp(s.y + Math.sin(s.heading) * s.speed * dt, 14, 306);
    if (!s.done && ((s.goalX > 240 && s.x > 492) || (s.goalX < 240 && s.x < -12))) {
      s.done = true;
      saved++;
      sound('bell');
    }
  }
  function movePhantoms(dt) {
    phantomIn -= dt;
    if (phantomIn <= 0 && ships.length) {
      const count = index >= 14 ? 2 : 1;
      for (let i = 0; i < count; i++)
        phantoms.push({
          x: 80 + random() * 320,
          y: random() < 0.5 ? -16 : 336,
          burn: 0,
          fade: 0,
        });
      phantomIn = rules.phantomEvery;
    }
    for (const p of phantoms) {
      p.fade = Math.min(1, p.fade + dt);
      let near = null,
        best = Infinity;
      for (const s of ships) {
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if (!s.done && d < best) {
          best = d;
          near = s;
        }
      }
      const lit = inBeam(p.x, p.y, angle, focus);
      p.burn = clamp(p.burn + (lit ? dt * (1.3 + focus) : -dt * 0.3), 0, 1);
      if (near) {
        const v = lit ? 6 : 19;
        p.x += ((near.x - p.x) / best) * v * dt;
        p.y += ((near.y - p.y) / best) * v * dt;
        if (best < 12) {
          sink(near);
          p.done = true;
        }
      } else p.y -= 8 * dt;
      if (p.burn >= 1) {
        p.done = true;
        banished++;
        sound('banish');
        sparks.burst(random, p.x, p.y, '#c7f5e6', 18, 60, 1);
      }
      if (p.y < -60) p.done = true;
    }
    for (let i = phantoms.length - 1; i >= 0; i--) if (phantoms[i].done) phantoms.splice(i, 1);
  }
  return stage;
}
function drawSea(ctx, time, index) {
  const tone = ['#123a5c', '#1b2f5e', '#0f4354', '#2a2a5a'][index % 4];
  ctx.fillStyle = vertical(ctx, 0, 320, [
    [0, mix(tone, '#050b1c', 0.45)],
    [0.5, tone],
    [1, mix(tone, '#050b1c', 0.6)],
  ]);
  ctx.fillRect(0, 0, 480, 320);
  ctx.lineWidth = 1.3;
  for (let row = 0; row < 13; row++) {
    ctx.strokeStyle = rgba('#8cc8e8', 0.1 + 0.05 * (row % 2));
    ctx.beginPath();
    for (let x = -30; x < 520; x += 30) {
      const px = x + (row % 2) * 15 + Math.sin(time * 0.5 + row) * 6,
        y = 14 + row * 25;
      ctx.moveTo(px, y);
      ctx.quadraticCurveTo(px + 7.5, y - 6, px + 15, y);
    }
    ctx.stroke();
  }
}
function drawBeam(ctx, angle, focus) {
  const { half, reach } = beamShape(focus),
    g = ctx.createRadialGradient(TOWER.x, TOWER.y, 8, TOWER.x, TOWER.y, reach);
  g.addColorStop(0, rgba('#fff2bd', 0.85));
  g.addColorStop(0.55, rgba('#ffe08a', 0.3));
  g.addColorStop(1, rgba('#ffe08a', 0.04));
  for (const spread of [1, 0.55]) {
    ctx.fillStyle = g;
    ctx.globalAlpha = spread === 1 ? 0.75 : 0.5;
    ctx.beginPath();
    ctx.moveTo(TOWER.x, TOWER.y);
    ctx.arc(TOWER.x, TOWER.y, reach, angle - half * spread, angle + half * spread);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawRock(ctx, r) {
  if (r.glow > 0) glow(ctx, r.x, r.y, 34, '#ffd97a', 0.65 * r.glow);
  const outline = (scale, oy) => {
    ctx.beginPath();
    r.points.forEach((p, i) => {
      const a = (i / r.points.length) * TAU;
      ctx.lineTo(
        r.x + Math.cos(a) * r.r * p * scale,
        r.y + oy + Math.sin(a) * r.r * p * scale * 0.86,
      );
    });
    ctx.closePath();
  };
  ctx.fillStyle = mix('#0b1a30', '#7b5a3a', r.glow);
  outline(1.12, 2);
  ctx.fill();
  ctx.fillStyle = mix('#1d3552', '#ffdf94', r.glow);
  outline(0.86, -2);
  ctx.fill();
  ctx.strokeStyle = rgba('#d9efff', 0.2 + r.glow * 0.4);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(r.x, r.y + 4, r.r * 1.5, r.r * 1.05, 0, 0.2, Math.PI - 0.2);
  ctx.stroke();
  if (r.glow > 0) {
    ctx.strokeStyle = '#fff4c8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r + 7, -Math.PI / 2, -Math.PI / 2 + TAU * r.glow);
    ctx.stroke();
  }
}
function drawShip(ctx, s, time) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.strokeStyle = rgba('#d9efff', 0.35);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-Math.cos(s.heading) * 8, -Math.sin(s.heading) * 8);
  ctx.lineTo(-Math.cos(s.heading) * 26, -Math.sin(s.heading) * 26);
  ctx.stroke();
  ctx.scale(Math.cos(s.heading) < 0 ? -1 : 1, 1);
  ctx.rotate(Math.sin(time * 2 + s.goalY) * 0.06);
  ctx.fillStyle = '#f7ead0';
  ctx.beginPath();
  ctx.moveTo(-12, 1);
  ctx.quadraticCurveTo(-8, 9, 0, 9);
  ctx.quadraticCurveTo(9, 8, 14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = s.hue;
  ctx.beginPath();
  ctx.moveTo(1, -16);
  ctx.quadraticCurveTo(13, -7, 11, -1);
  ctx.lineTo(1, -1);
  ctx.fill();
  ctx.fillStyle = mix(s.hue, '#ffffff', 0.4);
  ctx.beginPath();
  ctx.moveTo(-1, -14);
  ctx.quadraticCurveTo(-9, -6, -10, -1);
  ctx.lineTo(-1, -1);
  ctx.fill();
  ctx.restore();
  if (s.alarm > 0) {
    disc(ctx, s.x, s.y - 26, 7.5 + Math.sin(time * 12), '#e5484d');
    label(ctx, '!', s.x, s.y - 25.5, { size: 12, align: 'center', weight: 800 });
  }
}
function drawPhantom(ctx, p, time) {
  const a = p.fade * (1 - p.burn * 0.6);
  glow(ctx, p.x, p.y, 30, '#8ff0d2', 0.35 * a);
  ctx.save();
  ctx.translate(p.x, p.y + Math.sin(time * 2.4) * 2);
  ctx.fillStyle = rgba('#a8ffe4', 0.75 * a);
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(0, 15, 14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba('#d8fff2', a);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const x of [-6, 4]) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, -17);
    ctx.quadraticCurveTo(x + 9, -10, x + 1, -4);
  }
  ctx.stroke();
  if (p.burn > 0) {
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -3, 21, -Math.PI / 2, -Math.PI / 2 + TAU * p.burn);
    ctx.stroke();
  }
  ctx.restore();
}
function drawTower(ctx, angle, focus) {
  const { x, y } = TOWER;
  ctx.fillStyle = '#2b4a5a';
  ctx.beginPath();
  ctx.ellipse(x, y + 9, 27, 17, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#7da37a';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 22, 12.5, 0, 0, TAU);
  ctx.fill();
  disc(ctx, x, y, 11, '#f7ead0');
  disc(ctx, x, y, 8.4, '#d3493f');
  disc(ctx, x, y, 5.8, '#f7ead0');
  glow(ctx, x, y, 24, '#fff2bd', 0.9);
  disc(ctx, x, y, 4 + focus, '#fffbe6');
  ctx.strokeStyle = '#3a2430';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 7.4, angle + 0.8, angle + TAU - 0.8);
  ctx.stroke();
}
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    theme: {
      panel: '#0a1a30',
      ink: '#f7ead0',
      accent: '#ffd97a',
      font: 'Georgia, "Songti SC", serif',
    },
    clearText: { en: 'Safe through the night', zh: '一夜平安' },
    winText: {
      en: 'Dawn breaks, and every captain knows your light.',
      zh: '黎明到来，每位船长都记得你的灯光。',
    },
    backdrop: (ctx) => {
      drawSea(ctx, 0, 0);
      drawBeam(ctx, -0.6, 0.5);
      drawTower(ctx, -0.6, 0);
    },
    start: (index) => createNight(index, { random: env.random, sound: env.sound }),
  });
}
