import { clamp } from '../shared/utils.js';
import { createCampaign, nameList } from '../shared/campaign.js';
import { Sparks, TAU, disc, glow, label, mix, rgba } from '../shared/smooth.js';

export const meta = {
  id: 'carrier-wave',
  art: 'smooth',
  name: { en: 'Carrier Wave', zh: '载波穿行' },
  description: {
    en: 'You do not steer the signal, you tune it. Raise or lower the wave, stretch or squeeze it, and thread its glowing forecast through every gate on the oscilloscope.',
    zh: '你不是在驾驶信号，而是在调谐它。升高或压低波幅，拉长或压缩波形，让发光的预测轨迹穿过示波器上的每一道门。',
  },
  genre: 'arcade',
  players: '1',
  keys: [
    { label: { en: 'Taller / flatter wave', zh: '波幅增大 / 减小' }, keys: 'Up / Down or W / S' },
    {
      label: { en: 'Longer / shorter wave', zh: '波形拉长 / 压缩' },
      keys: 'Left / Right or A / D',
    },
    { label: { en: 'Flip the wave', zh: '翻转波形' }, keys: 'Space' },
  ],
  touch: true,
  touchControls: [
    { code: 'ArrowUp', label: { en: 'Taller', zh: '增幅' }, side: 'left' },
    { code: 'ArrowDown', label: { en: 'Flatter', zh: '减幅' }, side: 'left' },
    { code: 'ArrowLeft', label: { en: 'Longer', zh: '拉长' }, side: 'right' },
    { code: 'ArrowRight', label: { en: 'Shorter', zh: '压缩' }, side: 'right' },
    { code: 'Space', label: { en: 'Flip', zh: '翻转' }, side: 'right' },
  ],
  audio: {
    wave: 'sine',
    pitch: 0.6,
    cues: {
      gate: [[440, 660, 0.08]],
      clean: [
        [660, 990, 0.08],
        [990, 1320, 0.12, null, 0.06],
      ],
      flip: [[300, 900, 0.12, 'triangle']],
      static: [
        [140, 60, 0.2, 'sawtooth'],
        [90, 40, 0.2, 'sawtooth', 0.08],
      ],
    },
  },
  signature: {
    name: { en: 'Live Forecast', zh: '实时预测' },
    description: {
      en: 'The faint line ahead shows exactly where the signal goes if you touch nothing. Shape the future until it fits.',
      zh: '前方的淡线精确显示不做任何操作时信号的走向。调整未来，直到它刚好合适。',
    },
  },
};
export const LEVEL_COUNT = 20,
  HEAD = 104,
  MID = 160,
  LIMITS = { amp: [14, 112], freq: [0.16, 0.85], ampRate: 78, freqRate: 0.36 };
export const NAMES = nameList(
  'Test Tone|测试音;Shortwave|短波;Night Ferry|夜航渡轮;Skip Zone|跳跃区;Flip Side|反相;Low Ceiling|低顶;Aurora Static|极光杂音;Relay Nine|九号中继;Sea Cable|海底电缆;Numbers Station|数字电台;Drifting Dial|漂移刻度;Solar Wind|太阳风;Lighthouse Hum|灯塔低鸣;Moon Bounce|月面反射;Deep Field|深空;Ghost Channel|幽灵频道;Whistlers|哨声波;Polar Night|极夜;Last Repeater|末端中继;Hello, World|你好，世界',
);
const HINTS = {
  0: {
    en: 'Bend the faint forecast through the gaps: Up and Down change height, Left and Right change length.',
    zh: '让淡色预测线穿过缺口：上下改变高度，左右改变长度。',
  },
  3: {
    en: 'Space flips the wave upside down in an instant.',
    zh: '按空格可瞬间把波形上下翻转。',
  },
  5: { en: 'Flatten the wave before the long tunnels.', zh: '进入长隧道前先把波压平。' },
  10: {
    en: 'Some gates drift. The bright ring marks where the gap will be when you arrive.',
    zh: '有些门会漂移。亮环标出你到达时缺口的位置。',
  },
};
export const stationRules = (index) => ({
  speed: 92 + index * 2,
  gates: 11 + Math.floor(index * 0.65),
  spacing: 172 - index * 2.4,
  gap: 31 - index * 0.62,
  flips: index >= 3,
  tunnels: index >= 5,
  drift: index >= 10 ? 18 + index : 0,
});
const wave = (s) => MID + s.sign * s.amp * Math.sin(s.phase);
export function buildStation(index, random) {
  const rules = stationRules(index),
    gates = [],
    ref = { amp: 46, freq: 0.34, phase: 0, sign: 1 },
    step = 1 / 60;
  let x = 0,
    next = 330;
  for (let i = 0; i < rules.gates; i++) {
    const tunnel = rules.tunnels && i % 6 === 4,
      targetAmp = tunnel ? 15 : 24 + random() * 80,
      targetFreq = 0.22 + random() * 0.4,
      flipAt = rules.flips && !tunnel && random() < 0.4 ? next - rules.speed * 1.1 : null;
    if (tunnel) next += 60;
    let flipped = false;
    while (x < next) {
      const da = LIMITS.ampRate * 0.6 * step,
        df = LIMITS.freqRate * 0.5 * step;
      ref.amp += clamp(targetAmp - ref.amp, -da, da);
      ref.freq += clamp(targetFreq - ref.freq, -df, df);
      ref.phase += ref.freq * TAU * step;
      x += rules.speed * step;
      if (flipAt !== null && !flipped && x > flipAt) {
        ref.sign *= -1;
        flipped = true;
      }
    }
    gates.push({
      x: next,
      y: tunnel ? MID : clamp(wave(ref), 50, 270),
      gap: tunnel ? 30 : rules.gap,
      length: tunnel ? 92 : 12,
      drift: !tunnel && rules.drift && i % 2 ? rules.drift : 0,
      rate: 1.2 + random(),
      passed: false,
      hit: false,
    });
    next += rules.spacing + (tunnel ? 92 : 0);
  }
  return { rules, gates, length: gates.at(-1).x + 150 };
}
export function gateCentre(gate, travelled, speed) {
  return gate.y + gate.drift * Math.sin((gate.rate * (travelled - gate.x)) / speed);
}
export function createStation(index, { random, sound }) {
  const { rules, gates, length } = buildStation(index, random),
    sparks = new Sparks(80),
    signal = { amp: 46, freq: 0.34, phase: 0, sign: 1 },
    trail = [];
  let travelled = 0,
    time = 0,
    shown = 1,
    cooldown = 0,
    integrity = 5,
    clean = 0,
    streak = 0,
    points = 0,
    flash = 0,
    y = MID;
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    failText: { en: 'Signal lost in the static.', zh: '信号淹没在杂音中。' },
    update(dt, input) {
      time += dt;
      flash = Math.max(0, flash - dt * 2.4);
      cooldown = Math.max(0, cooldown - dt);
      const taller =
          (input.held('ArrowUp', 'KeyW') ? 1 : 0) - (input.held('ArrowDown', 'KeyS') ? 1 : 0),
        faster =
          (input.held('ArrowRight', 'KeyD') ? 1 : 0) - (input.held('ArrowLeft', 'KeyA') ? 1 : 0);
      signal.amp = clamp(signal.amp + taller * LIMITS.ampRate * dt, ...LIMITS.amp);
      signal.freq = clamp(signal.freq + faster * LIMITS.freqRate * dt, ...LIMITS.freq);
      if ((input.pressed('Space') || input.pointer.clicked) && cooldown <= 0) {
        signal.sign *= -1;
        cooldown = 0.45;
        sound('flip');
      }
      shown += clamp(signal.sign - shown, -dt * 16, dt * 16);
      signal.phase += signal.freq * TAU * dt;
      travelled += rules.speed * dt;
      y = MID + shown * signal.amp * Math.sin(signal.phase);
      trail.push({ x: travelled, y });
      if (trail.length > 160) trail.shift();
      for (const g of gates) {
        if (g.passed || travelled < g.x) continue;
        const off = Math.abs(y - gateCentre(g, travelled, rules.speed));
        if (off > g.gap && !g.hit) {
          g.hit = true;
          integrity--;
          streak = 0;
          flash = 1;
          sparks.burst(random, HEAD, y, '#ff6b81', 18, 130, 0.6);
          sound('static');
        }
        if (travelled >= g.x + g.length - 11) {
          g.passed = true;
          if (g.hit) continue;
          const exact = g.length < 20 && off < g.gap * 0.34;
          if (exact) clean++;
          streak++;
          points += (exact ? 80 : 40) + Math.min(streak, 10) * 5;
          sparks.burst(random, HEAD, y, exact ? '#fff3b0' : '#7cf7d4', exact ? 16 : 7, 80, 0.5);
          sound(exact ? 'clean' : 'gate');
        }
      }
      sparks.update(dt);
      stage.score = points;
      const left = gates.filter((g) => !g.passed).length;
      stage.status = {
        en: `Gates left ${left} · Signal ${Math.max(0, integrity)}/5`,
        zh: `剩余 ${left} 道门 · 信号 ${Math.max(0, integrity)}/5`,
      };
      if (integrity <= 0) stage.outcome = 'fail';
      else if (travelled >= length) {
        stage.score += integrity * 60;
        stage.outcome = 'clear';
      }
    },
    draw(ctx) {
      drawScreen(ctx, travelled, index);
      const screen = (x) => HEAD + x - travelled;
      for (const g of gates) {
        const gx = screen(g.x);
        if (gx < -120 || gx > 500) continue;
        const c = gateCentre(g, travelled, rules.speed),
          color = g.hit ? '#ff5d73' : g.passed ? '#4f7f9b' : '#5aa9ff';
        for (const [top, bottom] of [
          [12, c - g.gap],
          [c + g.gap, 308],
        ]) {
          if (bottom - top < 1) continue;
          ctx.fillStyle = rgba(color, 0.13);
          ctx.fillRect(gx, top, g.length, bottom - top);
          ctx.strokeStyle = rgba(color, 0.85);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(gx, top);
          ctx.lineTo(gx, bottom);
          ctx.moveTo(gx + g.length, top);
          ctx.lineTo(gx + g.length, bottom);
          ctx.stroke();
          const edge = top === 12 ? bottom : top;
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.moveTo(gx - 1, edge);
          ctx.lineTo(gx + g.length + 1, edge);
          ctx.stroke();
        }
        if (g.drift && !g.passed) {
          ctx.strokeStyle = rgba('#ffe28a', 0.8);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(gx + 6, g.y, 7, 0, TAU);
          ctx.stroke();
        }
      }
      const forecast = (color, width) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let x = HEAD; x <= 480; x += 4) {
          const t = (x - HEAD) / rules.speed,
            py = MID + signal.sign * signal.amp * Math.sin(signal.phase + signal.freq * TAU * t);
          if (x === HEAD) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
      };
      forecast(rgba('#8dffe0', 0.12), 9);
      ctx.setLineDash([7, 6]);
      forecast(rgba('#b6ffec', 0.75), 1.8);
      ctx.setLineDash([]);
      const main = mix('#6dffd5', '#ff6b81', flash);
      if (trail.length > 1)
        for (const [width, alpha] of [
          [12, 0.1],
          [6, 0.22],
          [2.6, 1],
        ]) {
          ctx.strokeStyle = rgba(main, alpha);
          ctx.lineWidth = width;
          ctx.beginPath();
          trail.forEach((p, i) =>
            i ? ctx.lineTo(screen(p.x), p.y) : ctx.moveTo(screen(p.x), p.y),
          );
          ctx.stroke();
        }
      glow(ctx, HEAD, y, 26, main, 0.8);
      disc(ctx, HEAD, y, 5, '#ffffff');
      sparks.draw(ctx);
      if (flash > 0) {
        ctx.fillStyle = rgba('#ff5d73', flash * 0.12);
        ctx.fillRect(0, 0, 480, 320);
      }
      for (let i = 0; i < 5; i++) {
        ctx.strokeStyle = i < integrity ? '#6dffd5' : rgba('#6dffd5', 0.15);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(20 + i * 9, 30);
        ctx.lineTo(20 + i * 9, 26 - i * 2.4);
        ctx.stroke();
      }
      if (streak > 2) label(ctx, `×${streak}`, 72, 25, { size: 14, color: '#ffe28a', weight: 700 });
      const k = clamp(travelled / length, 0, 1);
      ctx.strokeStyle = rgba('#6dffd5', 0.2);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(360, 24);
      ctx.lineTo(462, 24);
      ctx.stroke();
      disc(ctx, 360 + 102 * k, 24, 4.5, '#ffe28a');
    },
    snapshot: () => ({
      time,
      travelled,
      length,
      y,
      amp: signal.amp,
      freq: signal.freq,
      phase: signal.phase,
      sign: signal.sign,
      cooldown,
      integrity,
      clean,
      streak,
      speed: rules.speed,
      gates: gates.map((g) => ({
        x: g.x,
        y: g.y,
        gap: g.gap,
        length: g.length,
        drift: g.drift,
        rate: g.rate,
        passed: g.passed,
        hit: g.hit,
      })),
    }),
  };
  return stage;
}
function drawScreen(ctx, travelled, index) {
  const g = ctx.createRadialGradient(240, 160, 20, 240, 160, 320);
  g.addColorStop(0, ['#0d2b3e', '#1a2148', '#0f3038', '#2a1a40'][index % 4]);
  g.addColorStop(1, '#040a14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 320);
  ctx.strokeStyle = rgba('#7fd8ff', 0.08);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40 - (travelled % 40); x < 480; x += 40) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 320);
  }
  for (let y = 0; y <= 320; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(480, y);
  }
  ctx.stroke();
  ctx.strokeStyle = rgba('#7fd8ff', 0.22);
  ctx.beginPath();
  ctx.moveTo(0, MID);
  ctx.lineTo(480, MID);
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
      panel: '#061522',
      ink: '#d9fff4',
      accent: '#6dffd5',
      font: 'system-ui, "PingFang SC", sans-serif',
    },
    clearText: { en: 'Signal received', zh: '信号已接收' },
    winText: {
      en: 'Every station answered. The message got through.',
      zh: '所有电台都有了回应，讯息送达了。',
    },
    backdrop: (ctx) => {
      drawScreen(ctx, 0, 1);
      ctx.strokeStyle = rgba('#6dffd5', 0.6);
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= 480; x += 4) ctx.lineTo(x, MID + 130 * Math.sin(x / 38));
      ctx.stroke();
    },
    start: (index) => createStation(index, { random: env.random, sound: env.sound }),
  });
}
