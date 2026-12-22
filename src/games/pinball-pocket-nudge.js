export const NUDGE_KEYS = Object.freeze(['ArrowUp', 'KeyW']);
export const NUDGE_UP = 150;
export const NUDGE_SIDE = 80;
export const NUDGE_COST = 40;
export const TILT_LIMIT = 100;
export const TILT_DANGER = TILT_LIMIT - NUDGE_COST;
export const TILT_DECAY = 10;
export const JOLT_SECONDS = 0.28;
export const NOTE_SECONDS = 1.4;
export const NUDGE_HINT_SECONDS = 10;
const REFUSE_QUIET = 0.3;

export const NUDGE_NOTES = Object.freeze({
  noBall: Object.freeze({ en: 'NO BALL ON THE TABLE TO NUDGE', zh: '台面上还没有球可晃' }),
  dead: Object.freeze({ en: 'TILTED · THE TABLE IS DEAD', zh: '已倾斜 · 球台已断电' }),
  danger: Object.freeze({ en: 'EASY! ONE MORE NUDGE TILTS', zh: '小心！再晃一次就倾斜' }),
  tilt: Object.freeze({ en: 'TILT! FLIPPERS DEAD · NO SCORE', zh: '倾斜！挡板失效 · 不再计分' }),
});

export function createNudgeState() {
  return {
    tiltGauge: 0,
    tilted: false,
    tilts: 0,
    nudges: 0,
    nudgeRefusals: 0,
    nudgeWork: 0,
    nudgeNote: '',
    nudgeNoteTime: 0,
    nudgeHint: 0,
    jolt: { x: 0, y: 0, life: 0 },
  };
}

export const nudgeWouldTilt = (s) => s.tiltGauge + NUDGE_COST >= TILT_LIMIT;
export const ballOnTable = (s) => s.phase === 'playing' && !s.ready && !s.launchLane;
export const tiltPercent = (s) => Math.min(100, Math.floor((s.tiltGauge / TILT_LIMIT) * 100));

export function coolNudge(s, dt) {
  s.tiltGauge = Math.max(0, s.tiltGauge - TILT_DECAY * dt);
  s.jolt.life = Math.max(0, s.jolt.life - dt);
  s.nudgeNoteTime = Math.max(0, s.nudgeNoteTime - dt);
  if (s.nudgeNoteTime === 0) s.nudgeNote = '';
  if (ballOnTable(s) && s.nudges === 0)
    s.nudgeHint = Math.min(NUDGE_HINT_SECONDS, s.nudgeHint + dt);
}

function note(s, kind) {
  s.nudgeNote = kind;
  s.nudgeNoteTime = NOTE_SECONDS;
}

function refuse(s, kind, env) {
  const quiet = s.nudgeNote === kind && s.nudgeNoteTime > NOTE_SECONDS - REFUSE_QUIET;
  s.nudgeRefusals++;
  if (quiet) return;
  note(s, kind);
  env.sound('refuse');
}

export function nudgeTable(s, env) {
  if (s.tilted) return refuse(s, 'dead', env);
  if (!ballOnTable(s)) return refuse(s, 'noBall', env);
  const b = s.ball,
    side = s.left === s.right ? 0 : s.left ? -1 : 1,
    before = (b.vx * b.vx + b.vy * b.vy) / 2;
  b.vx += side * NUDGE_SIDE;
  b.vy -= NUDGE_UP;
  s.nudgeWork += (b.vx * b.vx + b.vy * b.vy) / 2 - before;
  s.nudges++;
  s.jolt = { x: side * 3, y: -4, life: JOLT_SECONDS };
  s.tiltGauge = Math.min(TILT_LIMIT, s.tiltGauge + NUDGE_COST);
  if (s.tiltGauge >= TILT_LIMIT) {
    s.tilted = true;
    s.tilts++;
    s.saveTimer = 0;
    s.combo = 0;
    s.comboTimer = 0;
    s.missionCount = 0;
    s.flash = 0.4;
    note(s, 'tilt');
    env.sound('tilt');
  } else if (nudgeWouldTilt(s)) {
    note(s, 'danger');
    env.sound('warning');
  } else env.sound('nudge');
}

export function clearTilt(s) {
  s.tilted = false;
  s.tiltGauge = 0;
  if (s.nudgeNote === 'tilt' || s.nudgeNote === 'danger' || s.nudgeNote === 'dead') {
    s.nudgeNote = '';
    s.nudgeNoteTime = 0;
  }
}

export function nudgeStatus(s) {
  const percent = tiltPercent(s);
  if (s.tilted)
    return {
      en: 'TILT: flippers dead until the ball drains',
      zh: '已倾斜：此球落袋前挡板失效',
    };
  if (!ballOnTable(s)) return { en: 'Nudge needs a ball on the table', zh: '晃台需要台面上有球' };
  if (nudgeWouldTilt(s))
    return { en: `Tilt ${percent}%: the next nudge tilts`, zh: `倾斜 ${percent}%：再晃就倾斜` };
  return { en: `Nudge ready · tilt ${percent}%`, zh: `可晃台 · 倾斜 ${percent}%` };
}
