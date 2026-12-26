import { clamp } from '../shared/utils.js';
import { createCampaign, nameList } from '../shared/campaign.js';
import { Sparks, TAU, disc, label, rgba, roundRect } from '../shared/smooth.js';

export const meta = {
  id: 'tautline',
  art: 'smooth',
  name: { en: 'Tautline', zh: '绷弦对决' },
  description: {
    en: 'Two rivals hold one string with a bead riding on it. Pull your end down to load it, let go to whip a wave along the line, and surf the bead past your rival.',
    zh: '两人各执一根弦的两端，珠子在弦上滚动。把弦往下拉蓄力，松手甩出一道波浪，把珠子冲过对手那一侧。',
  },
  genre: 'sports',
  players: '1-2',
  keys: [
    {
      label: { en: 'Load and whip', zh: '蓄力甩波' },
      keys: { en: 'Hold S / Down, then release', zh: '按住 S / ↓，再松开' },
    },
    { label: { en: 'Brace high', zh: '抬高防守' }, keys: 'W / Up' },
    { label: { en: 'Player 1 (two players)', zh: '玩家一（双人）' }, keys: 'W / S' },
    { label: { en: 'Player 2 (two players)', zh: '玩家二（双人）' }, keys: 'Up / Down' },
  ],
  touch: true,
  touchControls: [
    { code: 'KeyW', label: { en: 'Brace ↑', zh: '抬高 ↑' }, side: 'left' },
    { code: 'KeyS', label: { en: 'Load ↓', zh: '蓄力 ↓' }, side: 'right' },
  ],
  multiplayerTouchControls: [
    { code: 'KeyW', label: { en: 'P1 ↑', zh: '一 ↑' }, side: 'left' },
    { code: 'KeyS', label: { en: 'P1 ↓', zh: '一 ↓' }, side: 'left' },
    { code: 'ArrowUp', label: { en: 'P2 ↑', zh: '二 ↑' }, side: 'right' },
    { code: 'ArrowDown', label: { en: 'P2 ↓', zh: '二 ↓' }, side: 'right' },
  ],
  audio: {
    wave: 'triangle',
    pitch: 0.7,
    cues: {
      whip: [
        [180, 520, 0.12],
        [520, 260, 0.18, null, 0.1],
      ],
      bounce: [[420, 300, 0.05, 'sine']],
      point: [
        [392, 392, 0.1],
        [523, 523, 0.1, null, 0.1],
        [784, 784, 0.2, null, 0.2],
      ],
    },
  },
  signature: {
    name: { en: 'Whip Wave', zh: '甩弦波' },
    description: {
      en: 'The deeper you load, the taller the wave you release. But while you load, the string tips toward you and the bead rolls your way.',
      zh: '拉得越深，松手甩出的波浪越高。但蓄力时弦会向你倾斜，珠子也会朝你滚来。',
    },
  },
};
export const LEVEL_COUNT = 20,
  LEFT = 44,
  RIGHT = 436,
  NODES = 99;
const DX = (RIGHT - LEFT) / (NODES - 1),
  BASE = 190,
  BEAD = 8;
export const NAMES = nameList(
  'Anni|安妮;Otto|奥托;Greta|格蕾塔;Two-Tone Tom|双色汤姆;Lotte|洛特;The Metronome|节拍器;Big Red|大红;Twin Beads|双珠赛;Marcel|马塞尔;Slack Jack|松弦杰克;Hanna|汉娜;The Triangle|三角先生;Heavy Paul|重手保罗;Quickstep|快步;Oskar|奥斯卡;Piano Wire|钢琴弦;Double Trouble|双重麻烦;Madame Circle|圆圈夫人;The Architect|建筑师;Maestro|大师',
);
const HINTS = {
  0: {
    en: 'Hold Down to load, release to whip. Send the bead past the right post.',
    zh: '按住向下蓄力，松开甩波，把珠子送过右侧立柱。',
  },
  1: {
    en: 'Hold Up to brace when the bead comes at you. Bracing tires you out.',
    zh: '珠子冲来时按住向上抬高防守，但会消耗体力。',
  },
  7: { en: 'Two beads. Every one that passes counts.', zh: '两颗珠子，每颗过线都算分。' },
  9: { en: 'A slack string carries slow, tall waves.', zh: '松弛的弦传播缓慢而高大的波。' },
  15: { en: 'A tight string answers instantly.', zh: '绷紧的弦反应极快。' },
};
export const rivalRules = (index) => ({
  tension: index === 9 ? 175 : index === 15 ? 380 : 250 + (index % 4) * 18,
  gravity: index === 12 ? 640 : 460,
  beads: index === 7 || index === 16 || index >= 18 ? 2 : 1,
  target: index < 4 ? 3 : index < 14 ? 4 : 5,
  skill: 0.05 + index * 0.044,
});
function makeEnd(side) {
  return { side, lift: 0, load: 0, loading: false, stamina: 1, whip: 0, power: 0 };
}
export function createRival(skill, random) {
  const full = 0.34 + skill * 0.56,
    near = 190 - skill * 95;
  let down = false,
    rest = 0.6,
    lapse = 0,
    up = false;
  return (dt, view) => {
    const bead = view.beads.reduce((a, b) => (b.distance < a.distance ? b : a));
    rest -= dt;
    lapse -= dt;
    if (lapse <= 0) {
      lapse = 0.4;
      up = random() < 0.25 + skill * 0.4 && bead.distance < 110 && bead.approach > 0;
    }
    if (down) {
      const strike = bead.distance < near && bead.approach > 15 && view.load > 0.3;
      if (view.load >= full || strike) {
        down = false;
        rest = Math.max(0, (1 - skill) * (0.45 + random() * 1.1));
      }
    } else if (rest <= 0) down = true;
    return { up: up && !down, down };
  };
}
export function createMatch(index, { random, sound, mode = 1 }) {
  const rules =
      mode === 2
        ? { tension: 270, gravity: 460, beads: 1, target: 5, skill: 0 }
        : rivalRules(index),
    height = new Float64Array(NODES),
    velocity = new Float64Array(NODES),
    ends = [makeEnd(1), makeEnd(-1)],
    scores = [0, 0],
    sparks = new Sparks(90),
    rival = mode === 2 ? null : createRival(rules.skill, random);
  let beads = [],
    serve = 1.1,
    rally = 0,
    time = 0,
    flash = [0, 0],
    whips = 0;
  const middle = (LEFT + RIGHT) / 2;
  const reset = () => {
    beads = Array.from({ length: rules.beads }, (_, i) => ({
      x: middle + (rules.beads > 1 ? (i ? 26 : -26) : (random() - 0.5) * 8),
      y: 92,
      vx: (random() - 0.5) * 14,
      vy: 0,
      touch: false,
    }));
    serve = 1;
    rally = 0;
  };
  reset();
  const surface = (x) => {
    const at = clamp((x - LEFT) / DX, 0, NODES - 1.001),
      i = Math.floor(at),
      f = at - i;
    return {
      y: height[i] * (1 - f) + height[i + 1] * f,
      v: velocity[i] * (1 - f) + velocity[i + 1] * f,
      slope: (height[i + 1] - height[i]) / DX,
    };
  };
  const drive = (end, control, dt) => {
    end.whip = Math.max(0, end.whip - dt);
    const wasLoading = end.loading;
    end.loading = control.down && end.whip <= 0;
    if (end.loading) end.load = Math.min(1, end.load + dt * 1.7);
    else if (wasLoading && end.load > 0.12) {
      end.whip = 0.3;
      end.power = end.load;
      end.load = 0;
      whips++;
      sound('whip');
    } else if (!end.loading) end.load = Math.max(0, end.load - dt * 5);
    const bracing = control.up && !end.loading && end.whip <= 0 && end.stamina > 0.02;
    end.stamina = clamp(end.stamina + (bracing ? -dt * 0.75 : dt * 0.42), 0, 1);
    let goal = 0,
      speed = 190;
    if (end.loading) {
      goal = -46 * end.load;
      speed = 260;
    } else if (end.whip > 0) {
      goal = end.whip > 0.12 ? 16 + 52 * end.power : 0;
      speed = 620;
    } else if (bracing) goal = 30;
    end.lift += clamp(goal - end.lift, -speed * dt, speed * dt);
  };
  const stepString = (dt) => {
    const k = (rules.tension * rules.tension) / (DX * DX);
    height[0] = ends[0].lift;
    height[NODES - 1] = ends[1].lift;
    velocity[0] = velocity[NODES - 1] = 0;
    for (let i = 1; i < NODES - 1; i++) {
      const rim = Math.min(i, NODES - 1 - i),
        loss = 0.55 + (rim < 9 ? (9 - rim) * 1.1 : 0);
      velocity[i] +=
        (k * (height[i - 1] + height[i + 1] - 2 * height[i]) - loss * velocity[i]) * dt;
    }
    for (let i = 1; i < NODES - 1; i++) height[i] += velocity[i] * dt;
  };
  const stepBead = (b, dt) => {
    b.vy -= rules.gravity * dt;
    b.vx += Math.sign(b.x - middle || 1) * Math.max(0, rally - 14) * 5 * dt;
    b.vx = clamp(b.vx * Math.exp(-0.22 * dt), -330, 330);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x <= LEFT || b.x >= RIGHT) return;
    const s = surface(b.x);
    if (b.y > s.y) {
      if (b.y > s.y + 3) b.touch = false;
      return;
    }
    b.y = s.y;
    const norm = Math.hypot(s.slope, 1),
      nx = -s.slope / norm,
      ny = 1 / norm,
      vn = b.vx * nx + (b.vy - s.v) * ny;
    if (vn < 0) {
      const bounce = vn < -90 ? 1.32 : 1;
      b.vx -= bounce * vn * nx;
      b.vy -= bounce * vn * ny;
      if (!b.touch && vn < -70) sound('bounce');
    }
    b.touch = true;
  };
  const view = (side) => ({
    load: ends[side].load,
    stamina: ends[side].stamina,
    beads: beads.map((b) => ({
      distance: side ? RIGHT - b.x : b.x - LEFT,
      approach: side ? b.vx : -b.vx,
    })),
  });
  const stage = {
    outcome: null,
    score: 0,
    status: null,
    failText: { en: 'Your rival holds the line.', zh: '对手守住了这根弦。' },
    winText: null,
    update(dt, input) {
      time += dt;
      flash = flash.map((f) => Math.max(0, f - dt * 1.5));
      const first =
          mode === 2
            ? { up: input.held('KeyW'), down: input.held('KeyS') }
            : {
                up: input.held('KeyW', 'ArrowUp'),
                down: input.held('KeyS', 'ArrowDown', 'Space') || input.pointer.down,
              },
        second =
          mode === 2
            ? { up: input.held('ArrowUp'), down: input.held('ArrowDown') }
            : rival(dt, view(1));
      drive(ends[0], first, dt);
      drive(ends[1], second, dt);
      serve = Math.max(0, serve - dt);
      if (serve <= 0) rally += dt;
      const steps = Math.max(1, Math.ceil(dt * 240 - 1e-6)),
        h = dt / steps;
      for (let i = 0; i < steps; i++) {
        stepString(h);
        if (serve <= 0) beads.forEach((b) => stepBead(b, h));
      }
      sparks.update(dt, 60);
      for (const b of beads) {
        if (b.x > LEFT && b.x < RIGHT) continue;
        const winner = b.x <= LEFT ? 1 : 0;
        scores[winner]++;
        flash[winner] = 1;
        b.gone = true;
        sound('point');
        sparks.burst(random, b.x, BASE - b.y, winner ? '#1f4fa3' : '#d8342b', 22, 150, 0.8);
      }
      beads = beads.filter((b) => !b.gone);
      if (!beads.length) reset();
      const [mine, theirs] = scores;
      stage.score = mode === 2 ? mine * 100 : Math.max(0, mine * 120 - theirs * 30);
      stage.status = {
        en: `${mine} : ${theirs} · first to ${rules.target}`,
        zh: `${mine} : ${theirs} · 先得 ${rules.target} 分`,
      };
      if (Math.max(mine, theirs) < rules.target) return;
      if (mode === 2) {
        stage.winText =
          mine > theirs
            ? { en: 'Player 1 takes the line.', zh: '玩家一赢下这根弦。' }
            : { en: 'Player 2 takes the line.', zh: '玩家二赢下这根弦。' };
        stage.outcome = 'clear';
      } else {
        if (mine > theirs) stage.score += (rules.target - theirs) * 40;
        stage.outcome = mine > theirs ? 'clear' : 'fail';
      }
    },
    draw(ctx) {
      drawPoster(ctx, index, time);
      for (let side = 0; side < 2; side++) {
        const x = side ? 372 : 108,
          color = side ? '#1f4fa3' : '#d8342b';
        label(ctx, String(scores[side]), x, 58, {
          size: 54 + flash[side] * 16,
          align: 'center',
          color,
          weight: 800,
        });
      }
      ends.forEach((end, side) => drawPlayer(ctx, end, side, time));
      ctx.strokeStyle = '#17130f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < NODES; i++) ctx.lineTo(LEFT + i * DX, BASE - height[i]);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#f7c531';
      ctx.stroke();
      for (const b of beads) {
        const y = BASE - b.y - BEAD - 1;
        ctx.fillStyle = rgba('#17130f', 0.14);
        ctx.beginPath();
        ctx.ellipse(b.x, 292, 9, 2.6, 0, 0, TAU);
        ctx.fill();
        disc(ctx, b.x, y, BEAD + 1.5, '#17130f');
        disc(ctx, b.x, y, BEAD - 0.6, '#f7c531');
        ctx.save();
        ctx.translate(b.x, y);
        ctx.rotate(b.x / BEAD);
        ctx.fillStyle = '#17130f';
        ctx.beginPath();
        ctx.arc(0, 0, BEAD - 0.6, 0, Math.PI);
        ctx.fill();
        ctx.restore();
      }
      sparks.draw(ctx);
      if (rally > 14 && Math.sin(time * 9) > 0)
        label(ctx, '◀  ▶', 240, 34, { size: 16, align: 'center', color: '#17130f' });
    },
    snapshot: () => ({
      time,
      scores: [...scores],
      target: rules.target,
      serve,
      rally,
      whips,
      beads: beads.map(({ x, y, vx, vy }) => ({ x, y, vx, vy })),
      ends: ends.map(({ lift, load, stamina, whip }) => ({ lift, load, stamina, whip })),
      string: Array.from(height, (h) => Math.round(h * 100) / 100),
      view: view(0),
    }),
  };
  return stage;
}
function drawPoster(ctx, index, time) {
  ctx.fillStyle = '#f1e6d0';
  ctx.fillRect(0, 0, 480, 320);
  const sway = Math.sin(time * 0.4) * 3,
    layout = index % 4;
  ctx.globalAlpha = 0.3;
  disc(ctx, layout % 2 ? 176 : 300, 112 + sway, 74, '#f7c531');
  ctx.fillStyle = '#d8342b';
  ctx.beginPath();
  ctx.moveTo(60 + layout * 34, 250);
  ctx.lineTo(178 + layout * 34, 250);
  ctx.lineTo(119 + layout * 34, 148 - sway);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1f4fa3';
  ctx.save();
  ctx.translate(352 - layout * 22, 202);
  ctx.rotate(0.2 + layout * 0.3 + sway * 0.006);
  ctx.fillRect(-36, -36, 72, 72);
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = rgba('#17130f', 0.16);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(-10, 30 + i * 9 + layout * 16);
    ctx.lineTo(490, 90 + i * 9 - layout * 9);
    ctx.stroke();
  }
  ctx.fillStyle = '#17130f';
  ctx.fillRect(0, 294, 480, 26);
  ctx.fillStyle = '#f1e6d0';
  for (let i = 0; i < 12; i++) disc(ctx, 20 + i * 40, 307, 3, i % 3 ? '#f1e6d0' : '#f7c531');
}
function drawPlayer(ctx, end, side, time) {
  const x = side ? RIGHT : LEFT,
    out = side ? 1 : -1,
    color = side ? '#1f4fa3' : '#d8342b',
    hand = BASE - end.lift,
    crouch = end.loading ? end.load * 12 : 0,
    bob = Math.sin(time * 3 + side) * 1.2;
  ctx.strokeStyle = '#17130f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, 294);
  ctx.lineTo(x, 150);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + out * 10, 294);
  ctx.lineTo(x + out * 38, 294);
  ctx.lineTo(x + out * 24, 206 + crouch + bob);
  ctx.closePath();
  ctx.fill();
  disc(ctx, x + out * 24, 196 + crouch + bob, 12, '#17130f');
  disc(ctx, x + out * 20, 194 + crouch + bob, 3.4, '#f1e6d0');
  ctx.strokeStyle = '#17130f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + out * 24, 222 + crouch);
  ctx.quadraticCurveTo(x + out * 22, hand + 8, x, hand);
  ctx.stroke();
  disc(ctx, x, hand, 6, color);
  disc(ctx, x, hand, 2.4, '#f1e6d0');
  const barX = x + out * 24 - 13;
  ctx.fillStyle = rgba('#17130f', 0.2);
  roundRect(ctx, barX, 172, 26, 5, 2.5);
  ctx.fill();
  const value = end.loading ? end.load : end.stamina;
  if (value > 0.06) {
    ctx.fillStyle = end.loading ? '#f08c1b' : color;
    roundRect(ctx, barX, 172, 26 * value, 5, 2.5);
    ctx.fill();
  }
}
export function createGame(env) {
  const two = env.mode === 2;
  return createCampaign({
    env: two ? { ...env, progress: undefined } : env,
    meta,
    count: two ? 1 : LEVEL_COUNT,
    names: two ? [{ en: 'Two-player duel', zh: '双人对决' }] : NAMES,
    hints: two
      ? {
          0: {
            en: 'P1: W and S. P2: Up and Down. First to five.',
            zh: '玩家一：W 和 S。玩家二：上和下。先得五分获胜。',
          },
        }
      : HINTS,
    theme: {
      panel: '#17130f',
      ink: '#f1e6d0',
      accent: '#f7c531',
      font: 'system-ui, "PingFang SC", sans-serif',
    },
    clearText: { en: 'Point, set, string', zh: '拿下这根弦' },
    winText: {
      en: 'Twenty rivals, one string, and it is yours.',
      zh: '二十位对手，一根弦，它属于你。',
    },
    backdrop: (ctx) => drawPoster(ctx, 1, 0),
    start: (index) => createMatch(index, { random: env.random, sound: env.sound, mode: env.mode }),
  });
}
