import { EPS, LEFT, R, ROOF, ROW_H, goalMet } from './bubble-pop-rules.js';

export const TANK_FULL = 8;
export const BLOW_TIME = 0.5;
export const BLOW_KEY = 'KeyB';
export const TANK_NOTE_TIME = 2.2;
export const TANK_AT = { x: 8, y: 140, w: 74, h: 82 };
export const SPRAY_LIMIT = 48;
export const CUE_LIMIT = 4;
const SPRAY_COUNT = 36;

export const onTank = (p) =>
  p.x >= TANK_AT.x &&
  p.x < TANK_AT.x + TANK_AT.w &&
  p.y >= TANK_AT.y &&
  p.y < TANK_AT.y + TANK_AT.h;

export const pusherWarned = (s) =>
  Boolean(s.ceilingMotion) && s.pressureWarning > 0 && s.ceilingMotion.time === 0;

export function tankRefusal(s) {
  if (s.blow) return 'wait';
  if (s.air < TANK_FULL) return 'low';
  if (s.transition > 0 || goalMet(s) || (s.shotBudget && s.shotsLeft <= 0)) return 'wait';
  if (pusherWarned(s)) return null;
  if (s.ceiling <= s.ceilingStart + EPS) return 'home';
  if (s.shot || s.capture || s.ceilingMotion) return 'wait';
  return null;
}

function note(s, kind) {
  s.tankNote = kind;
  s.tankNoteTime = TANK_NOTE_TIME;
}

function queueCue(s, name, delay) {
  if (s.cues.length < CUE_LIMIT) s.cues.push({ name, delay });
}

export function bankAir(s) {
  const dropped = s.lastDrop;
  if (!dropped) return 0;
  const gain = Math.min(dropped, TANK_FULL - s.air);
  s.air += gain;
  s.airWasted += dropped - gain;
  s.tankGain = gain;
  note(s, gain ? (s.air >= TANK_FULL ? 'full' : 'gain') : 'spill');
  queueCue(s, 'plink', 0.12);
  if (gain && s.air >= TANK_FULL) queueCue(s, 'tankFull', 0.42);
  return gain;
}

function spawnSpray(s) {
  const top = ROOF - R + s.ceiling;
  for (let n = 0; n < SPRAY_COUNT; n++) {
    const wave = Math.sin(n * 12.9898 + (s.blowBacks + s.holdBacks) * 78.233) * 43758.5453,
      f = wave - Math.floor(wave);
    s.spray.push({
      x: LEFT - R + 4 + n * 8 + f * 6,
      y: top + 2 + f * 12,
      vx: (f - 0.5) * 44,
      vy: 34 + f * 70,
      life: 0.5 + f * 0.6,
      size: f > 0.6 ? 3 : 2,
    });
  }
  s.spray = s.spray.slice(-SPRAY_LIMIT);
}

export function releaseTank(s, env) {
  const refusal = tankRefusal(s);
  if (refusal) {
    note(s, refusal);
    env.sound('refuse');
    return false;
  }
  if (pusherWarned(s)) {
    s.ceilingMotion = null;
    s.pressureWarning = 0;
    s.holdBacks++;
    note(s, 'hold');
  } else {
    const to = s.ceiling - ROW_H;
    s.blow = {
      from: s.ceiling,
      to: to < s.ceilingStart + EPS ? s.ceilingStart : to,
      time: 0,
      duration: BLOW_TIME,
    };
    s.blowBacks++;
    note(s, 'blow');
  }
  s.air = 0;
  s.shake = 0.3;
  spawnSpray(s);
  env.sound('blow');
  return true;
}

export function blowAdvance(s, limit) {
  const m = s.blow,
    time = Math.min(limit, m.duration - m.time),
    t = Math.min(1, (m.time + time) / m.duration);
  m.time += time;
  s.ceiling = m.from + (m.to - m.from) * (3 * t * t - 2 * t * t * t);
  if (m.time >= m.duration - EPS) {
    s.ceiling = m.to;
    s.blow = null;
  }
  return time;
}

export function tankTime(s, dt) {
  s.tankNoteTime = Math.max(0, s.tankNoteTime - dt);
  s.shake = Math.max(0, s.shake - dt);
  if (!s.spray.length) return;
  for (const p of s.spray) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= 230 * dt;
  }
  s.spray = s.spray.filter((p) => p.life > 0);
}

export function playCues(s, dt, env) {
  if (!s.cues.length) return;
  for (const cue of s.cues) cue.delay -= dt;
  for (const cue of s.cues) if (cue.delay <= 0) env.sound(cue.name);
  s.cues = s.cues.filter((cue) => cue.delay > 0);
}

export function tankNoteText(s) {
  const tank = `${s.air}/${TANK_FULL}`;
  switch (s.tankNoteTime > 0 ? s.tankNote : '') {
    case 'gain':
      return { en: `+${s.tankGain} AIR · TANK ${tank}`, zh: `充气 +${s.tankGain} · 气罐 ${tank}` };
    case 'full':
      return s.ceiling <= s.ceilingStart + EPS
        ? {
            en: `+${s.tankGain} AIR · TANK FULL · B STOPS A PUSHER WARNING`,
            zh: `充气 +${s.tankGain} · 气罐已满 · 推板警告时按 B`,
          }
        : {
            en: `+${s.tankGain} AIR · TANK FULL · B BLOWS THE PUSHER BACK`,
            zh: `充气 +${s.tankGain} · 气罐已满 · 按 B 顶回推板`,
          };
    case 'spill':
      return {
        en: `TANK ALREADY FULL · ${s.lastDrop} DROPPED FOR NO AIR`,
        zh: `气罐已满 · 这 ${s.lastDrop} 个掉落没有充气`,
      };
    case 'blow':
      return {
        en: 'BLOW-BACK! THE PUSHER IS SHOVED UP A ROW',
        zh: '回气！推板被顶回一排',
      };
    case 'hold':
      return {
        en: 'BLOW-BACK! THE PUSHER IS HELD WHERE IT WAS',
        zh: '回气！推板被顶住，没有下压',
      };
    case 'low':
      return {
        en: `TANK ${tank} · CUT AN ANCHOR SO CAPSULES DROP`,
        zh: `气罐 ${tank} · 切断锚点让泡泡掉落来充气`,
      };
    case 'home':
      return {
        en: 'PUSHER AT ITS START · SAVE IT FOR A WARNING',
        zh: '推板已在起点 · 留到推板警告时再用',
      };
    case 'wait':
      return { en: 'THE TANK WAITS FOR THE TABLE TO SETTLE', zh: '等台面稳定后再回气' };
    default:
      return null;
  }
}

export function tankPrompt(s) {
  const refusal = tankRefusal(s);
  if (!refusal)
    return pusherWarned(s)
      ? { en: 'PUSHER WARNING · B BLOWS IT BACK NOW', zh: '推板即将移动 · 立刻按 B 顶住' }
      : {
          en: 'TANK FULL · B OR TAP THE TANK BLOWS BACK A ROW',
          zh: '气罐已满 · 按 B 或点按气罐，推板顶回一排',
        };
  if (refusal === 'home')
    return {
      en: 'TANK FULL · B STOPS THE PUSHER WHEN IT WARNS',
      zh: '气罐已满 · 推板警告时按 B 可顶住推板',
    };
  return null;
}

export function tankStatus(s) {
  if (s.blow) return { en: 'Blowing the pusher back', zh: '正在顶回推板' };
  const refusal = tankRefusal(s);
  if (!refusal)
    return pusherWarned(s)
      ? { en: 'Tank full: B stops the pusher now', zh: '气罐已满：立刻按 B 顶住推板' }
      : { en: 'Tank full: B blows the pusher back', zh: '气罐已满：按 B 顶回推板' };
  if (s.air >= TANK_FULL)
    return refusal === 'home'
      ? { en: 'Tank full, kept for a pusher warning', zh: '气罐已满，留待推板警告' }
      : { en: 'Tank full, table busy', zh: '气罐已满，台面未稳定' };
  return { en: `Air ${s.air}/${TANK_FULL}`, zh: `气罐 ${s.air}/${TANK_FULL}` };
}
