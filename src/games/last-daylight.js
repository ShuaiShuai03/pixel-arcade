import { clamp } from '../shared/utils.js';
import { createCampaign, direction, nameList, PAD } from '../shared/campaign.js';
import { Sparks, TAU, disc, glow, label, mix, rgba, roundRect } from '../shared/smooth.js';

export const meta = {
  id: 'last-daylight',
  art: 'smooth',
  name: { en: 'Last Daylight', zh: '追日小行星' },
  description: {
    en: 'A tiny world turns under you, and night is always coming. Gather sun-drops on the day side, carry them into the dark and light every lamp before the cold catches you.',
    zh: '小小的星球在你脚下转动，黑夜总在逼近。在白昼一侧收集阳光滴，带进黑暗，在寒冷追上你之前点亮每一盏灯。',
  },
  genre: 'action',
  players: '1',
  keys: [
    { label: { en: 'Walk around the world', zh: '环绕星球行走' }, keys: 'WASD / Arrows / Drag' },
    { label: { en: 'Burst a sun-drop for warmth', zh: '引爆阳光滴取暖' }, keys: 'Space' },
  ],
  touch: true,
  touchControls: [
    ...PAD,
    { code: 'Space', label: { en: 'Sunburst', zh: '阳光爆发' }, side: 'right' },
  ],
  audio: {
    wave: 'triangle',
    pitch: 1,
    cues: {
      drop: [
        [660, 880, 0.09, 'sine'],
        [880, 1320, 0.12, 'sine', 0.07],
      ],
      lamp: [
        [523, 523, 0.14, 'sine'],
        [659, 659, 0.14, 'sine', 0.1],
        [784, 784, 0.14, 'sine', 0.2],
        [1047, 1047, 0.35, 'sine', 0.3],
      ],
      burst: [[200, 1400, 0.35, 'sine']],
      chill: [[320, 90, 0.35, 'sawtooth']],
    },
  },
  signature: {
    name: { en: 'Chase the Sunrise', zh: '追逐日出' },
    description: {
      en: 'The line between day and night sweeps the whole globe. Outrun it for warmth, or wait for it to bring the light to you.',
      zh: '昼夜分界线扫过整颗星球。你可以跑赢它来取暖，也可以等它把光带到身边。',
    },
  },
};
export const LEVEL_COUNT = 20;
export const NAMES = nameList(
  'Pebble|小石子;Clover|三叶草;Coral|珊瑚;Snowdrop|雪花莲;Ochre|赭石;Lagoon|泻湖;Bramble|荆棘;Frostling|小霜;Saffron|藏红花;Moss|苔藓;Tempest|风暴;Rosewood|红木;Glacier|冰川;Marigold|金盏花;Twilight|暮光;Cinder|余烬;Archipelago|群岛;Hollow|空谷;Umbra|本影;Homeworld|故乡星',
);
const HINTS = {
  0: {
    en: 'Pick up a golden sun-drop in the daylight, then carry it to an unlit lamp.',
    zh: '在阳光下捡起金色的阳光滴，再把它送到未点亮的灯旁。',
  },
  1: {
    en: 'Darkness drains your warmth. Lit lamps are safe places to rest.',
    zh: '黑暗会消耗体温，点亮的灯旁可以安全休息。',
  },
  2: {
    en: 'Shades hunt in the dark. Press Space to burst a sun-drop and scatter them.',
    zh: '暗影在黑夜中追猎。按空格引爆阳光滴，把它们驱散。',
  },
  8: { en: 'These lamps need two sun-drops each.', zh: '这里的灯每盏需要两颗阳光滴。' },
};
const BIOMES = [
  { sea: '#3aa7c4', low: '#e9d8a6', mid: '#83c167', high: '#f4f1e6', leaf: '#3f8f5b' },
  { sea: '#5a7fd6', low: '#f3c6a5', mid: '#e78f7a', high: '#fff0dd', leaf: '#b8485a' },
  { sea: '#6bb8d6', low: '#dcebf2', mid: '#b7d6e6', high: '#ffffff', leaf: '#5d9aa8' },
  { sea: '#2f8f8a', low: '#f0c566', mid: '#d99a4e', high: '#fbe7bd', leaf: '#8c6b2f' },
  { sea: '#7a68c9', low: '#e7c3e8', mid: '#b48bd4', high: '#f8eaff', leaf: '#6b4aa0' },
];
export const worldRules = (index) => ({
  lamps: index < 8 ? 2 + Math.floor((index + 1) / 2) : 3 + Math.floor((index - 8) / 3),
  drops: index < 8 ? 1 : 2,
  spin: 0.13 + index * 0.004,
  shades: index < 2 ? 0 : Math.min(7, 1 + Math.floor(index / 3)),
  drain: 6 + index * 0.18,
  shadeSpeed: 0.27 + index * 0.007,
  sea: 0.1 + (index % 6) * 0.05,
});
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const addScaled = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const arc = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));
export function stepToward(from, to, amount) {
  const d = arc(from, to);
  if (d < 1e-6) return from;
  const side = unit(addScaled(to, from, -dot(from, to))),
    k = Math.min(amount, d);
  return unit(
    addScaled(
      from.map((v) => v * Math.cos(k)),
      side,
      Math.sin(k),
    ),
  );
}
const randomPoint = (random) => {
  const z = random() * 2 - 1,
    a = random() * TAU,
    r = Math.sqrt(1 - z * z);
  return [Math.cos(a) * r, Math.sin(a) * r, z];
};
let sphere = null;
function getSphere() {
  if (sphere) return sphere;
  const t = (1 + Math.sqrt(5)) / 2,
    points = [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ].map(unit);
  let faces = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  for (let level = 0; level < 3; level++) {
    const seen = new Map(),
      middle = (a, b) => {
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        if (!seen.has(key)) {
          seen.set(key, points.length);
          points.push(unit(addScaled(points[a], points[b], 1)));
        }
        return seen.get(key);
      };
    faces = faces.flatMap(([a, b, c]) => {
      const d = middle(a, b),
        e = middle(b, c),
        f = middle(c, a);
      return [
        [a, d, f],
        [b, e, d],
        [c, f, e],
        [d, e, f],
      ];
    });
  }
  sphere = { points, faces };
  return sphere;
}
export function terrain(seed) {
  const s = seed * 2.399 + 0.7;
  return (p) =>
    0.5 * Math.sin(p[0] * 2.6 + s) * Math.cos(p[1] * 2.3 - s * 0.6) +
    0.32 * Math.sin(p[2] * 4.1 + s * 1.3 + p[0] * 1.7) +
    0.18 * Math.cos(p[1] * 6.7 + p[2] * 5.1 - s);
}
export function createWorld(index, { random, sound }) {
  const rules = worldRules(index),
    biome = BIOMES[index % BIOMES.length],
    heightAt = terrain(index + 1),
    waterLine = -0.42 + rules.sea,
    isWater = (p) => heightAt(p) < waterLine,
    sparks = new Sparks(90),
    lamps = [],
    drops = [],
    shades = [],
    trees = [],
    axis = unit([0.25, 0.94, 0.22]);
  let here = [0, 0, 1],
    up = [0, 1, 0],
    right = [1, 0, 0],
    sun = unit([0.45, 0.2, 0.87]),
    warmth = 100,
    carried = 0,
    time = 0,
    burst = 0,
    burstAge = 9,
    bursts = 0,
    safe = 2,
    points = 0,
    stride = 0,
    facing = 1,
    dropIn = 0;
  const land = (check) => {
    let p;
    for (let i = 0; i < 400; i++) {
      p = randomPoint(random);
      if ((i > 200 || !isWater(p)) && check(p)) return p;
    }
    return p;
  };
  for (let i = 0; i < rules.lamps; i++)
    lamps.push({
      p: land((q) => arc(q, here) > 0.55 && lamps.every((l) => arc(l.p, q) > 0.72)),
      need: rules.drops,
      has: 0,
      lit: 0,
    });
  for (let i = 0; i < 34; i++) {
    const p = land((q) => lamps.every((l) => arc(l.p, q) > 0.16) && arc(q, here) > 0.12);
    if (!isWater(p)) trees.push({ p, size: 0.7 + random() * 0.6 });
  }
  for (let i = 0; i < rules.shades; i++) shades.push({ p: addNight(), fade: 0, daze: 2 });
  function addNight() {
    const away = randomPoint(random);
    return unit(addScaled(addScaled([0, 0, 0], sun, -1), away, 0.7));
  }
  const nearLamp = (p) => lamps.some((l) => l.lit > 0 && arc(l.p, p) < 0.4),
    isDark = (p) => dot(p, sun) < 0.02;
  const { points: vertices, faces } = getSphere(),
    heights = vertices.map((p) => {
      const h = heightAt(p);
      return h < waterLine ? 1 : 1.012 + (h - waterLine) * 0.075;
    }),
    tones = faces.map(([a, b, c]) => {
      const centre = unit(addScaled(addScaled(vertices[a], vertices[b], 1), vertices[c], 1)),
        h = heightAt(centre) - waterLine,
        grain = 0.05 * Math.sin(a * 12.9 + b * 4.1);
      const color =
        h < 0
          ? mix(biome.sea, '#0d2b4a', clamp(-h * 0.5, 0, 0.4))
          : h < 0.12
            ? biome.low
            : h < 0.72
              ? mix(biome.mid, biome.low, clamp(0.3 - h * 0.4 + grain * 3, 0, 1))
              : biome.high;
      const base = mix(color, '#ffffff', clamp(0.06 + grain, 0, 1));
      return {
        centre,
        day: [0, 1, 2, 3, 4, 5].map((k) => mix(mix(base, '#151a44', 0.78), base, k / 5)),
      };
    });
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    failText: { en: 'The cold caught you on the night side.', zh: '你在黑夜一侧被寒冷追上了。' },
    update(dt, input) {
      time += dt;
      burstAge += dt;
      safe = Math.max(0, safe - dt);
      const turn = rules.spin * dt;
      sun = unit(
        addScaled(
          addScaled(
            sun.map((v) => v * Math.cos(turn)),
            cross(axis, sun),
            Math.sin(turn),
          ),
          axis,
          dot(axis, sun) * (1 - Math.cos(turn)),
        ),
      );
      const move = direction(input);
      let dx = move.x,
        dy = move.y;
      if (!move.any && input.pointer.down) {
        const px = input.pointer.x - 240,
          py = input.pointer.y - 218,
          d = Math.hypot(px, py);
        if (d > 8) {
          dx = px / d;
          dy = py / d;
        }
      }
      if (dx || dy) {
        const pace = (isWater(here) ? 0.38 : 0.6) * dt,
          way = unit(
            addScaled(
              right.map((v) => v * dx),
              up,
              -dy,
            ),
          );
        here = unit(addScaled(here, way, pace));
        up = unit(addScaled(up, here, -dot(up, here)));
        right = cross(up, here);
        stride += dt * 9;
        if (Math.abs(dx) > 0.2) facing = Math.sign(dx);
      }
      dropIn -= dt;
      if (drops.length < 3 && dropIn <= 0) {
        drops.push({ p: land((q) => dot(q, sun) > 0.35 && arc(q, here) > 0.3), age: 0 });
        dropIn = 1.6;
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.age += dt;
        if (carried < 2 && arc(d.p, here) < 0.12) {
          carried++;
          points += 20;
          drops.splice(i, 1);
          sound('drop');
          sparks.burst(random, 240, 210, '#ffd84d', 12, 70, 0.6);
        } else if (dot(d.p, sun) < -0.08) drops.splice(i, 1);
      }
      for (const l of lamps) {
        if (l.lit > 0) {
          l.lit = Math.min(1, l.lit + dt * 2);
          continue;
        }
        if (carried > 0 && arc(l.p, here) < 0.15) {
          const given = Math.min(carried, l.need - l.has);
          carried -= given;
          l.has += given;
          if (l.has >= l.need) {
            l.lit = 0.05;
            points += 150;
            sound('lamp');
            sparks.burst(random, 240, 200, '#ffe9a0', 26, 110, 0.9);
          } else sound('coin');
        }
      }
      if (input.pressed('Space') && carried > 0) {
        carried--;
        burstAge = 0;
        bursts++;
        warmth = Math.min(100, warmth + 40);
        safe = 1;
        sound('burst');
        for (const s of shades)
          if (arc(s.p, here) < 0.95) {
            s.p = addNight();
            s.fade = 0;
            s.daze = 3;
            points += 30;
          }
      }
      const warm = !isDark(here) || nearLamp(here);
      warmth = clamp(warmth + (warm ? 15 : -rules.drain) * dt, 0, 100);
      for (const s of shades) {
        const lit = !isDark(s.p) || nearLamp(s.p);
        s.daze = Math.max(0, s.daze - dt);
        s.fade = clamp(s.fade + (lit ? -dt * 1.6 : dt), 0, 1);
        if (lit && s.fade <= 0) {
          s.p = addNight();
          s.daze = 1;
          continue;
        }
        if (s.daze > 0) continue;
        const d = arc(s.p, here);
        s.p = stepToward(
          s.p,
          d < 1.25 && !warm ? here : unit(sun.map((v) => -v)),
          rules.shadeSpeed * (d < 1.25 && !warm ? 1 : 0.4) * dt,
        );
        if (d < 0.09 && s.fade > 0.5 && safe <= 0) {
          warmth = Math.max(0, warmth - 24);
          safe = 1.5;
          s.p = addNight();
          s.fade = 0;
          s.daze = 2;
          burst = 1;
          sound('chill');
          sparks.burst(random, 240, 210, '#8f7bff', 18, 90, 0.7);
        }
      }
      burst = Math.max(0, burst - dt * 2);
      sparks.update(dt);
      stage.score = points;
      const lit = lamps.filter((l) => l.lit > 0).length;
      stage.status = {
        en: `Lamps ${lit}/${lamps.length} · Drops ${carried}/2 · Warmth ${Math.ceil(warmth)}`,
        zh: `灯 ${lit}/${lamps.length} · 阳光 ${carried}/2 · 体温 ${Math.ceil(warmth)}`,
      };
      if (lit === lamps.length) {
        stage.score += Math.floor(warmth) * 2 + Math.max(0, Math.floor(160 - time)) * 2;
        stage.outcome = 'clear';
      } else if (warmth <= 0) stage.outcome = 'fail';
    },
    draw,
    snapshot: () => ({
      time,
      here: [...here],
      up: [...up],
      right: [...right],
      sun: [...sun],
      warmth,
      carried,
      bursts,
      dark: isDark(here),
      sheltered: nearLamp(here),
      lamps: lamps.map((l) => ({ p: [...l.p], lit: l.lit > 0, has: l.has, need: l.need })),
      drops: drops.map((d) => ({ p: [...d.p] })),
      shades: shades.map((s) => ({ p: [...s.p], fade: s.fade })),
    }),
  };
  function draw(ctx) {
    const R = 128,
      CX = 240,
      CY = 172,
      tilt = 0.36,
      c = Math.cos(tilt),
      s = Math.sin(tilt),
      eye = unit(
        addScaled(
          here.map((v) => v * c),
          up,
          s,
        ),
      ),
      top = unit(
        addScaled(
          up.map((v) => v * c),
          here,
          -s,
        ),
      ),
      project = (p, k = 1) => [CX + dot(p, right) * R * k, CY - dot(p, top) * R * k, dot(p, eye)];
    drawSpace(ctx, index, sun, right, top, eye);
    const xs = new Float32Array(vertices.length),
      ys = new Float32Array(vertices.length);
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i],
        k = R * heights[i];
      xs[i] = CX + dot(v, right) * k;
      ys[i] = CY - dot(v, top) * k;
    }
    ctx.lineWidth = 0.7;
    const lights = lamps.filter((l) => l.lit > 0),
      flare = burstAge < 1.2 ? 1 - burstAge / 1.2 : 0;
    for (let i = 0; i < faces.length; i++) {
      const tone = tones[i];
      if (dot(tone.centre, eye) < -0.08) continue;
      let light = clamp(0.5 + dot(tone.centre, sun) * 2.4, 0, 1);
      for (const l of lights)
        light = Math.max(light, l.lit * clamp(1.5 - arc(l.p, tone.centre) * 2.6, 0, 1));
      if (flare) light = Math.max(light, flare * clamp(1.9 - arc(here, tone.centre) * 1.8, 0, 1));
      const color = tone.day[Math.round(light * 5)];
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      const [a, b, d] = faces[i];
      ctx.beginPath();
      ctx.moveTo(xs[a], ys[a]);
      ctx.lineTo(xs[b], ys[b]);
      ctx.lineTo(xs[d], ys[d]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const items = [
      ...trees.map((t) => ({ kind: 'tree', p: t.p, t })),
      ...lamps.map((l) => ({ kind: 'lamp', p: l.p, l })),
      ...drops.map((d) => ({ kind: 'drop', p: d.p, d })),
      ...shades.map((q) => ({ kind: 'shade', p: q.p, q })),
      { kind: 'hero', p: here },
    ]
      .map((item) => ({ ...item, z: dot(item.p, eye) }))
      .filter((item) => item.z > 0.02)
      .sort((a, b) => dot(b.p, top) - dot(a.p, top));
    for (const item of items) {
      const foot = project(item.p, 1.02),
        light = dot(item.p, sun) > 0.02 || nearLamp(item.p) ? 1 : 0.35;
      if (item.kind === 'tree')
        drawTree(ctx, foot, project(item.p, 1.17), item.t.size, biome.leaf, light);
      else if (item.kind === 'lamp') drawLamp(ctx, foot, project(item.p, 1.24), item.l, time);
      else if (item.kind === 'drop') {
        const [x, y] = project(item.p, 1.08 + 0.015 * Math.sin(time * 4));
        glow(ctx, x, y, 20, '#ffd84d', 0.75);
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.moveTo(x, y - 9);
        ctx.quadraticCurveTo(x + 8, y + 1, x, y + 6);
        ctx.quadraticCurveTo(x - 8, y + 1, x, y - 9);
        ctx.fill();
      } else if (item.kind === 'shade') drawShade(ctx, project(item.p, 1.06), item.q.fade, time);
      else drawHero(ctx, project(here, 1.02), { stride, facing, carried, time, safe });
    }
    if (flare > 0) {
      const [x, y] = project(here, 1.05);
      glow(ctx, x, y, 40 + (1 - flare) * 130, '#ffe28a', flare * 0.7);
    }
    sparks.draw(ctx);
    drawPointer(ctx, project);
    const chill = clamp(1 - warmth / 45, 0, 1) * 0.5 + burst * 0.3;
    if (chill > 0) {
      const g = ctx.createRadialGradient(240, 170, 90, 240, 170, 300);
      g.addColorStop(0, rgba('#5b6cff', 0));
      g.addColorStop(1, rgba('#5b6cff', chill));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 480, 320);
    }
    ctx.fillStyle = rgba('#ffffff', 0.15);
    roundRect(ctx, 18, 18, 104, 10, 5);
    ctx.fill();
    if (warmth > 4) {
      ctx.fillStyle = mix('#6f83ff', '#ffb347', warmth / 100);
      roundRect(ctx, 18, 18, 1.04 * warmth, 10, 5);
      ctx.fill();
    }
    lamps.forEach((l, i) => {
      const x = 456 - i * 19;
      if (l.lit > 0) glow(ctx, x, 23, 12, '#ffd84d', 0.8);
      disc(ctx, x, 23, 5.5, l.lit > 0 ? '#fff0b0' : rgba('#ffffff', 0.22));
      if (!l.lit && l.has)
        label(ctx, String(l.need - l.has), x, 23.5, { size: 9, align: 'center' });
    });
  }
  function drawPointer(ctx, project) {
    const goals = (carried > 0 ? lamps.filter((l) => !l.lit) : drops).map((g) => g.p);
    if (!goals.length) return;
    const goal = goals.reduce((a, b) => (arc(a, here) < arc(b, here) ? a : b));
    if (arc(goal, here) < 0.5) return;
    const way = unit(addScaled(goal, here, -dot(goal, here))),
      a = Math.atan2(-dot(way, up), dot(way, right)),
      [x, y] = project(here, 1.02),
      px = x + Math.cos(a) * 40,
      py = y - 6 + Math.sin(a) * 34;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.fillStyle = carried > 0 ? '#ffffff' : '#ffd84d';
    ctx.strokeStyle = rgba('#1a1540', 0.7);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-5, 7);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, -7);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
  return stage;
}
function drawSpace(ctx, index, sun, right, top, eye) {
  const g = ctx.createRadialGradient(240, 170, 80, 240, 170, 330);
  g.addColorStop(0, ['#3b2f78', '#4a2b6b', '#24456f', '#4b2f55', '#2c2a6b'][index % 5]);
  g.addColorStop(1, '#0c0a24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 320);
  for (let i = 0; i < 46; i++)
    disc(
      ctx,
      (i * 137.5) % 480,
      (i * 89.3 + 17) % 320,
      0.6 + (i % 4) * 0.35,
      rgba('#ffffff', 0.25 + (i % 5) * 0.12),
    );
  const sx = 240 + dot(sun, right) * 205,
    sy = 172 - dot(sun, top) * 165,
    behind = dot(sun, eye);
  if (behind < 0.55) {
    glow(ctx, sx, sy, 100, '#ffcf6b', 0.7);
    disc(ctx, sx, sy, 19, '#fff3c4');
  }
  glow(ctx, 240 + dot(sun, right) * 16, 172 - dot(sun, top) * 16, 172, '#8fc9ff', 0.55);
}
function drawTree(ctx, foot, tip, size, leaf, light) {
  const dx = tip[0] - foot[0],
    dy = tip[1] - foot[1],
    l = Math.hypot(dx, dy) || 1,
    h = Math.max(7, l) * size,
    ux = l > 3 ? dx / l : 0,
    uy = l > 3 ? dy / l : -1,
    w = 6 * size;
  const color = mix(mix(leaf, '#151a44', 0.7), leaf, light);
  for (const [from, to, wide, shade] of [
    [0.1, 0.75, 1, 0],
    [0.45, 1.15, 0.72, 0.16],
  ]) {
    ctx.fillStyle = mix(color, '#ffffff', shade);
    ctx.beginPath();
    ctx.moveTo(foot[0] + ux * h * from - uy * w * wide, foot[1] + uy * h * from + ux * w * wide);
    ctx.lineTo(foot[0] + ux * h * to, foot[1] + uy * h * to);
    ctx.lineTo(foot[0] + ux * h * from + uy * w * wide, foot[1] + uy * h * from - ux * w * wide);
    ctx.closePath();
    ctx.fill();
  }
}
function drawLamp(ctx, foot, tip, lamp, time) {
  const on = lamp.lit > 0;
  if (on) glow(ctx, tip[0], tip[1], 46, '#ffd97a', 0.75 * lamp.lit);
  ctx.strokeStyle = '#2b2350';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(foot[0], foot[1]);
  ctx.lineTo(tip[0], tip[1]);
  ctx.stroke();
  disc(ctx, tip[0], tip[1], 7.5, '#2b2350');
  disc(ctx, tip[0], tip[1], 5.4, on ? '#fff4c4' : '#8b86b8');
  if (!on) {
    ctx.strokeStyle = rgba('#ffffff', 0.5 + 0.35 * Math.sin(time * 4));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 11.5, 0, TAU);
    ctx.stroke();
  }
}
function drawShade(ctx, [x, y], fade, time) {
  if (fade <= 0) return;
  glow(ctx, x, y, 20, '#7a5cff', 0.45 * fade);
  ctx.fillStyle = rgba('#1b1238', 0.92 * fade);
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 8);
  ctx.quadraticCurveTo(x - 10, y - 13, x, y - 13);
  ctx.quadraticCurveTo(x + 10, y - 13, x + 9, y + 8);
  for (let i = 0; i < 3; i++)
    ctx.quadraticCurveTo(x + 6 - i * 6, y + 3 + Math.sin(time * 6 + i) * 2, x + 3 - i * 6, y + 8);
  ctx.fill();
  disc(ctx, x - 3.3, y - 4, 1.9, rgba('#d9ccff', fade));
  disc(ctx, x + 3.3, y - 4, 1.9, rgba('#d9ccff', fade));
}
function drawHero(ctx, [x, y], { stride, facing, carried, time, safe }) {
  const hop = Math.abs(Math.sin(stride)) * 3;
  ctx.fillStyle = rgba('#141033', 0.35);
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 9, 3.6, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y - hop);
  ctx.scale(facing, 1);
  if (safe > 0 && Math.sin(time * 28) > 0.3) ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#e2503f';
  ctx.beginPath();
  ctx.moveTo(-3, -13);
  ctx.quadraticCurveTo(-13, -11 + Math.sin(time * 7) * 2, -17, -5 + Math.sin(time * 5) * 2);
  ctx.lineTo(-13, -4);
  ctx.quadraticCurveTo(-8, -9, 0, -9);
  ctx.fill();
  ctx.fillStyle = '#fbf3df';
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.quadraticCurveTo(-7, -13, 0, -13);
  ctx.quadraticCurveTo(7, -13, 7, 0);
  ctx.closePath();
  ctx.fill();
  disc(ctx, 0, -17, 7.4, '#fbf3df');
  ctx.fillStyle = '#33285c';
  ctx.beginPath();
  ctx.ellipse(2.2, -17, 4.6, 4, 0, 0, TAU);
  ctx.fill();
  disc(ctx, 4, -18.4, 1.2, '#ffffff');
  ctx.restore();
  for (let i = 0; i < carried; i++) {
    const a = time * 2.6 + i * Math.PI,
      ox = x + Math.cos(a) * 16,
      oy = y - 14 + Math.sin(a) * 6;
    glow(ctx, ox, oy, 11, '#ffd84d', 0.85);
    disc(ctx, ox, oy, 3.4, '#fff3b0');
  }
}
export function createGame(env) {
  return createCampaign({
    env,
    meta,
    count: LEVEL_COUNT,
    names: NAMES,
    hints: HINTS,
    theme: {
      panel: '#16113a',
      ink: '#f4edff',
      accent: '#ffd84d',
      font: 'system-ui, "PingFang SC", sans-serif',
    },
    clearText: { en: 'This world will keep its light', zh: '这颗星球不再黑暗' },
    winText: {
      en: 'Twenty little worlds glow in the dark. Time to go home.',
      zh: '二十颗小行星在黑暗中发光，该回家了。',
    },
    backdrop: (ctx) => drawSpace(ctx, 0, unit([0.7, 0.6, 0.2]), [1, 0, 0], [0, 1, 0], [0, 0, 1]),
    start: (index) => createWorld(index, { random: env.random, sound: env.sound }),
  });
}
